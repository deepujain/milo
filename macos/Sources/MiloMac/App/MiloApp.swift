// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import AppKit
import SwiftUI
import WebKit

@main
struct MiloApp: App {
    @NSApplicationDelegateAdaptor(AppLifecycle.self) private var lifecycle
    @StateObject private var browser: WorkspaceBrowser

    init() {
        let value = ProcessInfo.processInfo.environment["MILO_MAC_PORT"].flatMap(Int.init)
        let port = value.flatMap { (1...65535).contains($0) ? $0 : nil } ?? WorkspaceBrowser.defaultPort
        _browser = StateObject(wrappedValue: WorkspaceBrowser(port: port, engine: .shared))
    }

    var body: some Scene {
        Window("Milo", id: "workspace") {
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
                    let action = Button(page.label) { browser.navigate(page.id) }
                        .disabled(browser.connection != .ready)
                    if index < 9 {
                        action.keyboardShortcut(KeyEquivalent(Character(String(index + 1))), modifiers: .command)
                    } else {
                        action
                    }
                }
                Divider()
                Button("Use Existing Milo Setup…") { LocalEngine.shared.selectInstallation(bundled: false) }
                Button("Use Bundled Setup") { LocalEngine.shared.selectInstallation(bundled: true) }
                Divider()
                Button("Open in Browser", action: browser.openInBrowser)
                    .disabled(browser.connection != .ready)
            }
            CommandGroup(after: .appSettings) {
                Button("Milo Settings…") { browser.navigate("settings") }
                    .keyboardShortcut(",", modifiers: .command)
                    .disabled(browser.connection != .ready)
            }
            CommandGroup(replacing: .help) {
                Button("Milo Guide") { browser.navigate("guide") }
                    .disabled(browser.connection != .ready)
            }
        }
    }

    private var connectionView: some View {
        VStack(spacing: 18) {
            Image(nsImage: NSApplication.shared.applicationIconImage)
                .resizable().interpolation(.high).frame(width: 88, height: 88)
            switch browser.connection {
            case .ready: EmptyView()
            case .connecting:
                ProgressView("Opening Milo…").controlSize(.small)
            case .failed(let reason):
                Text("Milo can’t connect").font(.title2.bold())
                Text(reason).font(.caption).foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                Button("Retry", action: browser.connect)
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
        (id: "improve", label: "RSI"), (id: "settings", label: "Settings"),
        (id: "skills", label: "Skills"),
        (id: "mission", label: "Mission Control"), (id: "resources", label: "Resources")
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
    private var shortcut: Any?
    private let console = ServerConsole()
    func applicationDidFinishLaunching(_ notification: Notification) {
        shortcut = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard event.modifierFlags.intersection([.command, .option, .control, .shift]) == [.command, .option],
                  event.charactersIgnoringModifiers?.lowercased() == "l" else { return event }
            if !event.isARepeat { self?.console.toggle() }
            return nil
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let shortcut { NSEvent.removeMonitor(shortcut) }
        LocalEngine.shared.stop()
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
