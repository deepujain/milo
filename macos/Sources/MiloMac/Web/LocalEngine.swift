// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import AppKit
import Foundation

@MainActor
final class LocalEngine {
    static let shared = LocalEngine()
    private var child: Process?
    private let session = URLSession(configuration: .ephemeral, delegate: LoopbackOnly(), delegateQueue: nil)
    var onExit: (() -> Void)?
    private(set) var logURL: URL?

    private var support: URL {
        URL.applicationSupportDirectory.appendingPathComponent("Milo", isDirectory: true)
    }

    private var selection: URL { support.appendingPathComponent("existing-installation.txt") }

    private func validate(_ folder: URL) throws {
        let files = FileManager.default
        guard let package = try? Data(contentsOf: folder.appendingPathComponent("package.json")),
              let metadata = try? JSONSerialization.jsonObject(with: package) as? [String: Any],
              metadata["name"] as? String == "milo",
              files.isReadableFile(atPath: folder.appendingPathComponent("server.js").path),
              files.isReadableFile(atPath: folder.appendingPathComponent(".milo/state.json").path) else {
            throw StartupError("Could not find a configured Milo installation at \(folder.path). Choose an existing installation or the bundled engine in the Workspace menu.")
        }
    }

    func selectInstallation(bundled: Bool) {
        do {
            if bundled {
                if FileManager.default.fileExists(atPath: selection.path) {
                    try FileManager.default.removeItem(at: selection)
                }
            } else {
                let panel = NSOpenPanel()
                panel.canChooseFiles = false
                panel.canChooseDirectories = true
                panel.allowsMultipleSelection = false
                panel.message = "Select a trusted Milo checkout containing server.js and .milo. Milo will run its code and use its saved projects."
                guard panel.runModal() == .OK, let folder = panel.url else { return }
                try validate(folder)
                try FileManager.default.createDirectory(at: support, withIntermediateDirectories: true)
                try folder.path.write(to: selection, atomically: true, encoding: .utf8)
            }
            let alert = NSAlert()
            alert.messageText = "Milo setup saved"
            alert.informativeText = "Quit and reopen Milo when your work is finished. If a server is already running, Milo will use it first."
            alert.runModal()
        } catch { NSApp.presentError(error) }
    }

    private enum Status { case ready, starting, offline }

    private func status(at url: URL) async throws -> Status {
        let request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2)
        do {
            let (data, response) = try await session.data(for: request)
            let code = (response as? HTTPURLResponse)?.statusCode
            let text = String(decoding: data, as: UTF8.self)
            if code == 503 && text == "Milo is starting." { return .starting }
            guard code == 200, text.contains("<title>Milo"), text.contains("src=\"/app.js\""),
                  text.contains("id=\"app\"") else {
                throw StartupError("Another service is using port \(url.port!). Close it and retry.")
            }
            return .ready
        } catch let error as URLError where error.code == .cannotConnectToHost {
            return .offline
        }
    }

    func prepare(at url: URL) async throws {
        guard let port = url.port else { throw StartupError("Missing local port.") }
        let deadline = ContinuousClock.now + .seconds(45)
        var launched = false
        while ContinuousClock.now < deadline {
            let current = try await status(at: url)
            try Task.checkCancellation()
            switch current {
            case .ready: return
            case .starting: break
            case .offline:
                if child?.isRunning != true {
                    guard !launched else {
                        throw StartupError("Milo stopped during startup. See the engine.log file in Application Support/Milo.")
                    }
                    try launch(port: port)
                    launched = true
                }
            }
            try await Task.sleep(for: .milliseconds(180))
        }
        throw StartupError("Milo is taking longer than expected to start. Retry in a moment.")
    }

    private func launch(port: Int) throws {
        let files = FileManager.default
        let helpers = Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers")
        let node = helpers.appendingPathComponent("node")
        guard files.isExecutableFile(atPath: node.path),
              let start = Bundle.main.url(forResource: "start", withExtension: "mjs") else {
            throw StartupError("The local engine is missing. Reinstall Milo.")
        }
        let name = port == WorkspaceBrowser.defaultPort ? "engine" : "engine-\(port)"
        let existing = port == WorkspaceBrowser.defaultPort && files.fileExists(atPath: selection.path)
        let root: URL
        if existing {
            let selected = try String(contentsOf: selection, encoding: .utf8).trimmingCharacters(in: .newlines)
            guard selected.hasPrefix("/") else { throw StartupError("Choose a Milo installation in the Workspace menu.") }
            root = URL(fileURLWithPath: selected, isDirectory: true)
            try validate(root)
        } else {
            root = support.appendingPathComponent(name, isDirectory: true)
            try files.createDirectory(at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        }
        let log = support.appendingPathComponent("\(name).log")
        if !files.fileExists(atPath: log.path) {
            files.createFile(atPath: log.path, contents: nil, attributes: [.posixPermissions: 0o600])
        }
        let output = try FileHandle(forWritingTo: log)
        defer { try? output.close() }
        try output.truncate(atOffset: 0)
        var env = ProcessInfo.processInfo.environment
        let home = files.homeDirectoryForCurrentUser.path
        env["PATH"] = [helpers.path, "\(home)/.local/bin", "/opt/homebrew/bin", "/usr/local/bin",
                       env["PATH"] ?? "/usr/bin:/bin:/usr/sbin:/sbin"].joined(separator: ":")
        env["PORT"] = String(port)
        env["UV_THREADPOOL_SIZE"] = env["UV_THREADPOOL_SIZE"] ?? "32"
        for key in ["NODE_OPTIONS", "NODE_PATH", "MILO_DATA_DIR", "MILO_DEV", "MILO_SETUP", "MILO_FACTORY_DIR"] {
            env.removeValue(forKey: key)
        }
        let process = Process()
        process.executableURL = node
        process.arguments = existing ? [start.path, "--existing"] : [start.path]
        process.currentDirectoryURL = root
        process.environment = env
        process.standardInput = FileHandle.nullDevice
        process.standardOutput = output
        process.standardError = output
        process.terminationHandler = { [weak self] finished in
            Task { @MainActor in
                guard let self, self.child === finished else { return }
                self.child = nil
                self.onExit?()
            }
        }
        logURL = log
        try process.run()
        child = process
    }

    func stop() {
        if let child, child.isRunning { child.terminate() }
        child = nil
    }

    private struct StartupError: LocalizedError {
        let message: String
        init(_ message: String) { self.message = message }
        var errorDescription: String? { message }
    }

    private final class LoopbackOnly: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask,
                        willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest) async -> URLRequest? { nil }
    }
}
