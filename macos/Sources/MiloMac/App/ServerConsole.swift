// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import AppKit
import SwiftUI

// Keep logs local to the Mac, out of the browser and the HTTP API.
@MainActor
final class ServerConsole: NSObject, NSWindowDelegate {
    private var window: NSWindow?

    func toggle() {
        if let window {
            if window.isKeyWindow { window.close() }
            else { window.makeKeyAndOrderFront(nil) }
            return
        }
        let view = LogPage()
        let panel = NSWindow(contentViewController: NSHostingController(rootView: view))
        panel.title = "Milo · Server Console"
        panel.setContentSize(NSSize(width: 880, height: 540))
        panel.center()
        panel.isReleasedWhenClosed = false
        panel.delegate = self
        window = panel
        panel.makeKeyAndOrderFront(nil)
    }

    func windowWillClose(_ notification: Notification) { window = nil }
}

private struct LogPage: View {
    @MainActor private final class Output: ObservableObject {
        @Published var text = ""
        @Published var following = true
    }
    @StateObject private var output = Output()

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Label("Server output", systemImage: "terminal").font(.headline)
                Spacer()
                Toggle("Follow", isOn: $output.following).toggleStyle(.switch).controlSize(.small)
                Button("Copy") {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(output.text, forType: .string)
                }
                Button("Close") { NSApp.keyWindow?.close() }.keyboardShortcut(.cancelAction)
            }.padding(14)
            Divider()
            ScrollViewReader { scroll in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(verbatim: output.text)
                            .font(.system(size: 12, design: .monospaced))
                            .foregroundStyle(Color(white: 0.92))
                            .textSelection(.enabled)
                            .frame(maxWidth: .infinity, alignment: .topLeading)
                        Color.clear.frame(height: 1).id("end")
                    }.padding(16)
                }
                .background(Color(red: 0.035, green: 0.047, blue: 0.075))
                .onChange(of: output.text) { if output.following { scroll.scrollTo("end", anchor: .bottom) } }
                .onChange(of: output.following) { if output.following { scroll.scrollTo("end", anchor: .bottom) } }
            }
        }
        .frame(minWidth: 500, minHeight: 280)
        .task {
            // Bound memory and pause updates while the user selects or reads older output.
            while !Task.isCancelled {
                if output.following || output.text.isEmpty {
                    let current = tail()
                    if current != output.text { output.text = current }
                }
                try? await Task.sleep(for: .milliseconds(600))
            }
        }
    }

    private func tail() -> String {
        guard let url = LocalEngine.shared.logURL else {
            return "Milo is using an external engine. Its output is in the Terminal session that started it."
        }
        do {
            let file = try FileHandle(forReadingFrom: url)
            defer { try? file.close() }
            let end = try file.seekToEnd()
            let limit: UInt64 = 128 * 1024
            try file.seek(toOffset: end > limit ? end - limit : 0)
            let bytes = try file.read(upToCount: Int(limit)) ?? Data()
            if bytes.isEmpty { return "Waiting for server output…" }
            let lines = String(decoding: bytes, as: UTF8.self)
            return lines.replacingOccurrences(of: #"\x1B\[[0-9;]*m"#, with: "", options: .regularExpression)
        } catch { return error.localizedDescription }
    }
}
