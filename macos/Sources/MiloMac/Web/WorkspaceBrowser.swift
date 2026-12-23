// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import AppKit
import Foundation
import Combine
import UserNotifications
import WebKit

@MainActor
final class WorkspaceBrowser: NSObject, ObservableObject {
    enum Connection: Equatable {
        case connecting
        case ready
        case failed(String)
    }

    static let defaultPort = 4317
    let baseURL: URL
    let view: WKWebView
    @Published private(set) var connection = Connection.connecting
    @Published private(set) var canGoBack = false
    @Published private(set) var canGoForward = false
    @Published private(set) var appearance: MacAppearance?
    @Published private(set) var artwork: ThemeArtwork?
    @Published var showingNativeJourney = false

    private let engine: LocalEngine?
    private var startup: Task<Void, Never>?
    private var history: [NSKeyValueObservation] = []
    private var downloads: [WKDownload: Download] = [:]
    private var pendingSaves: [Download] = []
    private var saving = false
    private var evidencePreview: NSWindow?
    private var previewRequest: Task<Void, Never>?
    private var artworkRequest: Task<Void, Never>?
    private let artworkRenderer = ThemeArtworkRenderer()
    private let openExternal: (URL) -> Bool
    private let clipboard: NSPasteboard
    private let chooseSaveURL: (String) async -> URL?

    init(port: Int, engine: LocalEngine? = nil, persistent: Bool = true,
         openExternal: @escaping (URL) -> Bool = { NSWorkspace.shared.open($0) },
         clipboard: NSPasteboard = .general,
         chooseSaveURL: @escaping (String) async -> URL? = WorkspaceBrowser.savePanel) {
        self.engine = engine
        self.openExternal = openExternal
        self.clipboard = clipboard
        self.chooseSaveURL = chooseSaveURL
        baseURL = URL(string: "http://127.0.0.1:\(port)")!
        let config = WKWebViewConfiguration()
        config.websiteDataStore = persistent ? .default() : .nonPersistent()
        config.applicationNameForUserAgent = "MiloMac/0.1"
        view = WKWebView(frame: .zero, configuration: config)
        super.init()

        let bridge = MessageBridge(owner: self)
        config.userContentController.add(bridge, name: "milo")
        config.userContentController.add(bridge, name: "miloTestingDownloads")
        config.userContentController.add(bridge, name: "miloJourney")
        config.userContentController.add(bridge, name: "miloAppearance")
        config.userContentController.addUserScript(WKUserScript(
            source: Self.appearanceScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true
        ))
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "miloClipboard")
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = true

        history = [
            view.observe(\.canGoBack, options: [.new]) { [weak self] _, _ in
                Task { @MainActor in self?.updateHistory() }
            },
            view.observe(\.canGoForward, options: [.new]) { [weak self] _, _ in
                Task { @MainActor in self?.updateHistory() }
            }
        ]
        engine?.onExit = { [weak self] in
            guard let self, self.connection == .ready else { return }
            self.connection = .failed("The local engine stopped. Retry to start it again.")
        }
        connect()
    }

    private func updateHistory() {
        canGoBack = view.canGoBack
        canGoForward = view.canGoForward
    }

    func connect() {
        connection = .connecting
        startup?.cancel()
        startup = Task {
            do {
                try await engine?.prepare(at: baseURL)
                try Task.checkCancellation()
                view.load(URLRequest(url: baseURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12))
            } catch {
                if !Task.isCancelled { connection = .failed(error.localizedDescription) }
            }
        }
    }

    func reload() {
        if connection == .ready { view.reload() }
        else { connect() }
    }

    func back() { view.goBack() }
    func forward() { view.goForward() }

    func openInBrowser() {
        _ = openExternal(view.url ?? baseURL)
    }

    func navigate(_ page: String) {
        Task {
            guard connection == .ready else { return }
            // The route remains usable with server versions predating the desktop bridge.
            do {
                let usedBridge = try await javascript(
                    "if (!window.miloDesktop) return false; window.miloDesktop.navigate(page); return true;",
                    ["page": page]
                ) as? Bool
                if usedBridge == true { return }
            } catch { return }
            var route = URLComponents(url: baseURL, resolvingAgainstBaseURL: false)
            route?.queryItems = [URLQueryItem(name: "page", value: page)]
            if let url = route?.url { view.load(URLRequest(url: url)) }
        }
    }

    func setTheme(_ mode: String) {
        Task { _ = try? await javascript("window.miloDesktop?.setTheme(mode);", ["mode": mode]) }
    }

    func setStyle(_ style: String) {
        Task { _ = try? await javascript("window.miloDesktop?.setStyle(style);", ["style": style]) }
    }

    private static let appearanceScript = """
        (() => {
            const root = document.documentElement;
            if (!document.getElementById('app') || !root.dataset.theme) return;
            root.dataset.macWindow = '';
            const css = document.createElement('style');
            css.textContent = `
                html[data-mac-artwork] { background: var(--bg) !important; }
                html[data-mac-artwork] body {
                    background: var(--mac-artwork) left top / 100% 100% no-repeat fixed var(--bg) !important;
                }
                @media (min-width: 1024px) {
                    html[data-mac-window] .page,
                    html[data-mac-window] .page:has(~ .bottom-nav:is(:hover, :focus-within, .held)) {
                        padding-left: calc(var(--rail) + 32px);
                        transition: none;
                    }
                }
            `;
            document.head.append(css);
            const publish = () => {
                const { theme, style = 'normal' } = root.dataset;
                if (root.dataset.macArtwork !== theme + '/' + style) {
                    delete root.dataset.macArtwork;
                    root.style.removeProperty('--mac-artwork');
                }
                window.webkit.messageHandlers.miloAppearance.postMessage({theme, style});
            };
            new MutationObserver(publish).observe(root, {attributeFilter: ['data-theme', 'data-style']});
            publish();
        })();
        """

    private func receiveAppearance(_ data: [String: String]) {
        guard let theme = data["theme"].flatMap(MacAppearance.Mode.init(rawValue:)),
              let style = data["style"].flatMap(MacAppearance.Style.init(rawValue:)) else { return }
        let next = MacAppearance(mode: theme, style: style)
        if appearance != next {
            appearance = next
            let color = next.backgroundRGB
            view.underPageBackgroundColor = NSColor(
                srgbRed: CGFloat((color >> 16) & 255) / 255, green: CGFloat((color >> 8) & 255) / 255,
                blue: CGFloat(color & 255) / 255, alpha: 1
            )
            artworkRequest?.cancel()
        } else if artworkRequest != nil {
            return
        }
        artworkRequest = Task {
            let rendered = await artworkRenderer.artwork(for: next)
            guard !Task.isCancelled else { return }
            artworkRequest = nil
            if let rendered { await installArtwork(rendered) }
        }
    }

    private func installArtwork(_ art: ThemeArtwork) async {
        guard !Task.isCancelled, appearance == art.appearance, let url = view.url, isLocal(url) else { return }
        if artwork?.appearance != art.appearance { artwork = art }
        _ = try? await view.callAsyncJavaScript("""
            const root = document.documentElement;
            if (root.dataset.theme + '/' + (root.dataset.style || 'normal') !== key ||
                root.dataset.macArtwork === key || !document.getElementById('app')) return;
            const image = new Image();
            image.src = url;
            await image.decode();
            if (root.dataset.theme + '/' + (root.dataset.style || 'normal') !== key) return;
            root.style.setProperty('--mac-artwork', 'url("' + url + '")');
            root.dataset.macArtwork = key;
            """, arguments: ["key": art.appearance.key, "url": art.dataURL], in: nil, contentWorld: .page)
    }

    func journey(project: String?, selection: String?) async throws -> JourneySnapshot? {
        guard connection == .ready else { return nil }
        let payload = try await javascript(
            "return window.miloDesktop ? JSON.stringify(window.miloDesktop.journey(project, selection)) : null;",
            ["project": project as Any? ?? NSNull(), "selection": selection as Any? ?? NSNull()]
        )
        guard let json = payload as? String else { return nil }
        let snapshot = try JSONDecoder().decode(JourneySnapshot.self, from: Data(json.utf8))
        guard snapshot.version == 1 else { throw BrowserError.bridgeVersion }
        return snapshot
    }

    func openJourney(project: String, id: String, station: Int? = nil) async throws {
        _ = try await javascript(
            "window.miloDesktop.openJourney(project, id, station);",
            ["project": project, "id": id, "station": station as Any? ?? NSNull()]
        )
    }

    func javascript(_ body: String, _ arguments: [String: Any] = [:]) async throws -> Any? {
        guard let url = view.url, isLocal(url), connection == .ready else { throw BrowserError.noConnection }
        return try await view.callAsyncJavaScript(body, arguments: arguments, in: nil, contentWorld: .page)
    }

    private func isLocal(_ url: URL) -> Bool {
        url.scheme == baseURL.scheme && url.host == baseURL.host && url.port == baseURL.port
            && url.user == nil && url.password == nil
    }

    private func handOff(_ url: URL) {
        switch url.scheme?.lowercased() {
        case "https", "http", "mailto":
            _ = openExternal(url)
        case "cursor":
            // Milo links only to local folders. Reject any other Cursor command.
            let path = url.path(percentEncoded: false)
            guard url.host == "file", url.port == nil, url.user == nil, url.password == nil,
                  url.query == nil, url.fragment == nil, path.hasPrefix("/"), path.count > 1,
                  !path.unicodeScalars.contains(where: CharacterSet.controlCharacters.contains) else { return }
            if !openExternal(url) { NSApp.presentError(BrowserError.cursorUnavailable) }
        default:
            break
        }
    }

    private func localMessage(_ message: WKScriptMessage) -> [String: String]? {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url, isLocal(url)
        else { return nil }
        return message.body as? [String: String]
    }

    fileprivate func writeClipboard(_ message: WKScriptMessage) -> String? {
        guard let payload = localMessage(message), payload.count == 1 else { return "Invalid clipboard request." }
        if let text = payload["text"], text.utf8.count <= 4 * 1024 * 1024 {
            clipboard.clearContents()
            return clipboard.setString(text, forType: .string) ? nil : "Could not copy text."
        }
        let signature = Data([137, 80, 78, 71, 13, 10, 26, 10])
        if let png = payload["png"], png.utf8.count <= 44 * 1024 * 1024,
           let data = Data(base64Encoded: png), data.starts(with: signature) {
            clipboard.clearContents()
            return clipboard.setData(data, forType: .png) ? nil : "Could not copy the image."
        }
        return "This item could not be copied."
    }

    private func isTestingImage(_ url: URL) -> Bool {
        isLocal(url) && url.fragment == nil &&
            url.path.range(of: #"^/api/prs/[\w-]+/testing/[\w.-]+\.(png|jpe?g|webp|gif)$"#,
                           options: [.regularExpression, .caseInsensitive]) != nil
    }

    private func showTestingImage(_ url: URL) {
        previewRequest?.cancel()
        previewRequest = Task {
            do {
                let (data, response) = try await URLSession.shared.data(from: url)
                try Task.checkCancellation()
                guard (response as? HTTPURLResponse)?.statusCode == 200, let image = NSImage(data: data) else {
                    throw BrowserError.evidenceUnavailable
                }
                let preview = evidencePreview ?? NSWindow(
                    contentRect: CGRect(x: 0, y: 0, width: 900, height: 650),
                    styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false
                )
                if evidencePreview == nil { preview.center() }
                preview.isReleasedWhenClosed = false
                preview.title = url.lastPathComponent
                let imageView = NSImageView(image: image)
                imageView.imageScaling = .scaleProportionallyUpOrDown
                imageView.setAccessibilityLabel(url.lastPathComponent)
                preview.contentView = imageView
                evidencePreview = preview
                preview.makeKeyAndOrderFront(nil)
            } catch {
                if !Task.isCancelled { NSApp.presentError(error) }
            }
        }
    }

    private func downloadTesting(_ paths: [String]) {
        Task {
            for path in paths {
                guard let url = URL(string: path, relativeTo: baseURL)?.absoluteURL,
                      isTestingImage(url), url.query == "download" else { continue }
                let download = await view.startDownload(using: URLRequest(url: url))
                download.delegate = self
            }
        }
    }

    fileprivate func received(_ message: WKScriptMessage) {
        guard let data = localMessage(message) else { return }
        if message.name == "miloAppearance" {
            receiveAppearance(data)
            return
        }
        if message.name == "miloJourney" {
            if connection == .ready && data["action"] == "open" { showingNativeJourney = true }
            return
        }
        if message.name == "miloTestingDownloads" {
            guard let urls = data["urls"], urls.utf8.count < 16 * 1024,
                  let paths = try? JSONDecoder().decode([String].self, from: Data(urls.utf8)) else { return }
            downloadTesting(paths)
            return
        }
        let center = UNUserNotificationCenter.current()
        switch data["type"] {
        case "notificationPermission":
            center.requestAuthorization(options: [.alert, .sound]) { _, _ in }
        case "review":
            guard !NSApp.isActive, let title = data["title"], let body = data["body"], let tag = data["tag"] else { return }
            let content = UNMutableNotificationContent()
            content.title = String(title.prefix(120))
            content.body = String(body.prefix(600))
            center.add(UNNotificationRequest(identifier: String(tag.prefix(256)), content: content, trigger: nil))
        default:
            break
        }
    }
}

private enum BrowserError: LocalizedError {
    case noConnection
    case bridgeVersion
    case cursorUnavailable
    case downloadFailed(Int)
    case evidenceUnavailable

    var errorDescription: String? {
        switch self {
        case .noConnection: "Milo is connecting to its local engine."
        case .bridgeVersion: "This version of the Mac app needs a matching Agent Graph interface from the local engine."
        case .cursorUnavailable: "Cursor could not open this worktree. Check that Cursor is installed."
        case .downloadFailed(let code): "The export failed. The Milo engine returned HTTP \(code)."
        case .evidenceUnavailable: "Milo could not open the testing image."
        }
    }
}

// WKUserContentController retains its handlers. The bridge must not retain the browser.
@MainActor
private final class MessageBridge: NSObject, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    weak var owner: WorkspaceBrowser?
    init(owner: WorkspaceBrowser) { self.owner = owner }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.received(message)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor (Any?, String?) -> Void) {
        guard let owner else {
            replyHandler(nil, "Workspace is closed.")
            return
        }
        let error = owner.writeClipboard(message)
        replyHandler(error == nil ? true : nil, error)
    }
}

extension WorkspaceBrowser: WKNavigationDelegate, WKUIDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if action.shouldPerformDownload {
            return isLocal(url) || (url.scheme == "blob" && isLocal(action.sourceFrame.request.url ?? baseURL))
                ? .download : .cancel
        }
        if url.scheme == "blob", isLocal(action.sourceFrame.request.url ?? baseURL) { return .allow }
        if isLocal(url) {
            if action.targetFrame == nil {
                if action.navigationType == .linkActivated, isTestingImage(url), url.query == nil {
                    showTestingImage(url)
                } else {
                    webView.load(action.request)
                }
                return .cancel
            }
            return .allow
        }
        if action.navigationType == .linkActivated, action.sourceFrame.isMainFrame,
           let origin = action.sourceFrame.request.url, isLocal(origin) { handOff(url) }
        return .cancel
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        guard let url = response.response.url else { return .cancel }
        if isLocal(url) || url.scheme == "blob" {
            let http = response.response as? HTTPURLResponse
            if http?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased().hasPrefix("attachment") == true
                || !response.canShowMIMEType { return .download }
            if response.isForMainFrame, let status = http?.statusCode, status >= 400 {
                connection = .failed("The local engine returned HTTP \(status).")
                return .cancel
            }
            return .allow
        }
        return .cancel
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // A recording can open a blob for preview without replacing the workspace.
        if let url = webView.url, isLocal(url) { connection = .ready }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleNavigationError(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleNavigationError(error)
    }

    private func handleNavigationError(_ error: Error) {
        if (error as? URLError)?.code == .cancelled { return }
        // WebKit reports policy-change cancellation when a navigation becomes a download.
        if (error as NSError).domain == "WebKitErrorDomain", (error as NSError).code == 102 { return }
        connection = .failed(error.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        connection = .failed("The workspace view closed unexpectedly.")
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        guard let url = frame.request.url, isLocal(url) else { return nil }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = !parameters.allowsDirectories
        let result = await panel.begin()
        return result == .OK ? panel.urls : nil
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }
}

extension WorkspaceBrowser: WKDownloadDelegate {
    private struct Download {
        let folder: URL
        let file: URL
        let name: String
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        if let response = response as? HTTPURLResponse, !(200..<300).contains(response.statusCode) {
            NSApp.presentError(BrowserError.downloadFailed(response.statusCode))
            return nil
        }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let name = NSString(string: suggestedFilename).lastPathComponent
        let file = folder.appendingPathComponent("Download")
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
            downloads[download] = Download(folder: folder, file: file, name: name.isEmpty ? "Milo export" : name)
            return file
        } catch {
            NSApp.presentError(error)
            return nil
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let finished = downloads.removeValue(forKey: download) else { return }
        pendingSaves.append(finished)
        guard !saving else { return }
        saving = true
        Task {
            while !pendingSaves.isEmpty { await save(pendingSaves.removeFirst()) }
            saving = false
        }
    }

    private static func savePanel(_ name: String) async -> URL? {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        return await panel.begin() == .OK ? panel.url : nil
    }

    private func save(_ saved: Download) async {
        let files = FileManager.default
        defer { try? files.removeItem(at: saved.folder) }
        guard let target = await chooseSaveURL(saved.name) else { return }
        do {
            if files.fileExists(atPath: target.path) {
                let folder = try files.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: target, create: true)
                defer { try? files.removeItem(at: folder) }
                let replacement = folder.appendingPathComponent("Download")
                try files.copyItem(at: saved.file, to: replacement)
                _ = try files.replaceItemAt(target, withItemAt: replacement)
            } else {
                try files.moveItem(at: saved.file, to: target)
            }
        } catch {
            NSApp.presentError(error)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let saved = downloads.removeValue(forKey: download) {
            try? FileManager.default.removeItem(at: saved.folder)
        }
        if (error as? URLError)?.code != .cancelled { NSApp.presentError(error) }
    }
}
