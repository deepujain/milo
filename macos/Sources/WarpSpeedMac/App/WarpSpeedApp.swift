// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import AppKit
import SwiftUI
import WebKit

@main
struct WarpSpeedApp: App {
    @NSApplicationDelegateAdaptor(AppLifecycle.self) private var lifecycle
    @StateObject private var browser: WorkspaceBrowser

    init() {
        let value = ProcessInfo.processInfo.environment["WARPSPEED_MAC_PORT"].flatMap(Int.init)
        let port = value.flatMap { (1...65535).contains($0) ? $0 : nil } ?? WorkspaceBrowser.defaultPort
        _browser = StateObject(wrappedValue: WorkspaceBrowser(port: port))
    }

    var body: some Scene {
        Window("Warp Speed", id: "workspace") {
            ZStack {
                WebWorkspace(view: browser.view)
                    .opacity(browser.connection == .ready ? 1 : 0)
                    .allowsHitTesting(browser.connection == .ready)
                    .accessibilityHidden(browser.connection != .ready)
                if browser.connection != .ready { connectionView }
            }
            .frame(minWidth: 760, minHeight: 540)
            .preferredColorScheme(browser.appearance.map { $0.dark ? .dark : .light })
            .sheet(isPresented: $browser.showingNativeJourney) {
                VStack(spacing: 0) {
                    HStack {
                        Spacer()
                        Button("Done") { browser.showingNativeJourney = false }
                            .keyboardShortcut(.cancelAction)
                    }
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    Divider()
                    JourneyView(browser: browser) { browser.showingNativeJourney = false }
                }
                .frame(minWidth: 720, idealWidth: 1060, minHeight: 520, idealHeight: 720)
            }
            .toolbar {
                ToolbarItemGroup(placement: .navigation) {
                    Button(action: browser.back) { Label("Back", systemImage: "chevron.left") }
                        .disabled(!browser.canGoBack)
                        .keyboardShortcut("[", modifiers: .command)
                    Button(action: browser.forward) { Label("Forward", systemImage: "chevron.right") }
                        .disabled(!browser.canGoForward)
                        .keyboardShortcut("]", modifiers: .command)
                }
                ToolbarItemGroup(placement: .primaryAction) {
                    Menu {
                        ForEach(Self.themes, id: \.id) { theme in
                            Button(theme.label) { browser.setTheme(theme.id) }
                        }
                        Divider()
                        ForEach(Self.styles, id: \.id) { style in
                            Button(style.label) { browser.setStyle(style.id) }
                        }
                    } label: { Label("Appearance", systemImage: "circle.lefthalf.filled") }
                    .help("Appearance")
                    .disabled(browser.connection != .ready)
                    Button(action: browser.reload) { Label("Reload", systemImage: "arrow.clockwise") }
                        .help("Reload")
                        .keyboardShortcut("r", modifiers: .command)
                }
            }
        }
        .defaultSize(width: 1360, height: 920)
        .windowToolbarStyle(.unified)
        .commands {
            CommandMenu("Workspace") {
                ForEach(Array(Self.pages.enumerated()), id: \.element.id) { index, page in
                    Button(page.label) { browser.navigate(page.id) }
                        .keyboardShortcut(KeyEquivalent(Character(String(index + 1))), modifiers: .command)
                        .disabled(browser.connection != .ready)
                }
                Divider()
                Button("Open in Browser", action: browser.openInBrowser)
                    .disabled(browser.connection != .ready)
            }
            CommandGroup(after: .appSettings) {
                Button("Warp Speed Settings…") { browser.navigate("settings") }
                    .keyboardShortcut(",", modifiers: .command)
                    .disabled(browser.connection != .ready)
            }
            CommandGroup(replacing: .help) {
                Button("Warp Speed Guide") { browser.navigate("guide") }
                    .disabled(browser.connection != .ready)
            }
        }
    }

    private var connectionView: some View {
        VStack(spacing: 18) {
            Image(systemName: "sparkle")
                .font(.system(size: 48, weight: .semibold))
                .foregroundStyle(.purple)
            switch browser.connection {
            case .ready: EmptyView()
            case .connecting:
                ProgressView("Connecting to Warp Speed…").controlSize(.small)
            case .failed(let reason):
                Text("Warp Speed can’t connect").font(.title2.bold())
                Text("Start the Warp Speed server, then reconnect.")
                    .foregroundStyle(.secondary)
                Text(reason).font(.caption).foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                Button("Reconnect", action: browser.connect)
                    .buttonStyle(.borderedProminent)
                    .keyboardShortcut(.defaultAction)
            }
        }
        .padding(36)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.background)
    }

    private static let pages = [
        (id: "projects", label: "Projects"), (id: "workspace", label: "Workspace"),
        (id: "prs", label: "Pull requests"), (id: "activity", label: "Activity"),
        (id: "nudge", label: "Shepherd"), (id: "factory", label: "Tokenomics"),
        (id: "improve", label: "Self-improvement"), (id: "settings", label: "Settings"),
        (id: "skills", label: "Skills")
    ]
    private static let themes = [(id: "auto", label: "Auto"), (id: "light", label: "Light"), (id: "dark", label: "Dark")]
    private static let styles = [
        (id: "normal", label: "Normal"), (id: "aura", label: "Aura"),
        (id: "crayon", label: "Crayon"), (id: "game", label: "Whiskers")
    ]
}

private struct WebWorkspace: NSViewRepresentable {
    let view: WKWebView
    func makeNSView(context: Context) -> WKWebView { view }
    func updateNSView(_ view: WKWebView, context: Context) {}
}

@MainActor
private final class AppLifecycle: NSObject, NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
