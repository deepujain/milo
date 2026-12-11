// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import AppKit
import Foundation
import SwiftUI
import WebKit

@main
struct DesktopSmoke {
    @MainActor
    static func main() {
        let app = NSApplication.shared
        let performance = CommandLine.arguments.contains("--performance")
        app.setActivationPolicy(performance ? .regular : .accessory)
        let port = Int(CommandLine.arguments[1])!
        let exportFolder = URL(fileURLWithPath: CommandLine.arguments[3], isDirectory: true)
        let system = FixtureSystem(exportFolder: exportFolder)
        let browser = WorkspaceBrowser(port: port, persistent: false, openExternal: system.open,
                                       clipboard: system.clipboard, chooseSaveURL: system.saveURL)
        let window = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 1160, height: 760),
                              styleMask: [.titled, .closable], backing: .buffered, defer: false)
        window.title = "Warp Speed · Fixture"
        window.contentView = browser.view
        if performance {
            window.makeKeyAndOrderFront(nil)
            app.activate()
        } else {
            window.orderFront(nil)
        }

        Task {
            do {
                if let output = ProcessInfo.processInfo.environment["WARPSPEED_MAC_HYPERSPACE_IMAGE"] {
                    try await captureHyperspace(browser, output: output)
                    exit(0)
                }
                if performance {
                    try await measureWorkspace(browser)
                    exit(0)
                }
                try await run(browser, window: window, system: system)
                print("Mac smoke passed: 10 pages, 10 Workspace tabs, Journey, themes, PR handoff, clipboard, links, exports, canvas recording, settings and reconnect.")
                exit(0)
            } catch {
                FileHandle.standardError.write(Data("\(error)\n".utf8))
                exit(1)
            }
        }
        app.run()
    }

    @MainActor
    private static func captureHyperspace(_ browser: WorkspaceBrowser, output: String) async throws {
        try await eventually("The header hyperspace animation is available") {
            (try? await browser.javascript("return Boolean(document.querySelector('svg.brand-mark.warpspeed'));")) as? Bool == true
        }
        let rendered = try await browser.javascript("""
            const original = document.querySelector('svg.brand-mark.warpspeed');
            const liveFrame = original.getAnimations({subtree: true}).map(animation => animation.currentTime);
            const mark = original.cloneNode(true);
            Object.assign(mark.style, {width:'100%', height:'100%', display:'block'});
            const stage = document.createElement('div');
            Object.assign(stage.style, {
                position:'fixed', inset:'0 auto auto 0', width:'576px', height:'576px',
                zIndex:'2147483647', background:'#020617', overflow:'hidden',
            });
            stage.append(mark);
            document.body.append(stage);
            const animations = mark.getAnimations({subtree: true});
            animations.forEach((animation, index) => {
                animation.pause();
                animation.currentTime = liveFrame[index] ?? 0;
            });
            return animations.length;
            """)
        try require((rendered as? Int ?? 0) > 0, "Hyperspace must have a live animation to capture")
        let config = WKSnapshotConfiguration()
        config.rect = CGRect(x: 0, y: 0, width: 576, height: 576)
        config.snapshotWidth = 1024
        config.afterScreenUpdates = true
        let frame = try await browser.view.takeSnapshot(configuration: config)
        guard let tiff = frame.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff),
              let png = bitmap.representation(using: .png, properties: [:]) else {
            throw Failure("WebKit did not produce a PNG for the captured frame")
        }
        try png.write(to: URL(fileURLWithPath: output), options: .atomic)
        print("Captured a hyperspace animation frame at \(bitmap.pixelsWide) × \(bitmap.pixelsHigh).")
    }

    @MainActor
    private static func measureWorkspace(_ browser: WorkspaceBrowser) async throws {
        try await eventually("Workspace loads the scaled fixture") {
            guard browser.connection == .ready else { return false }
            let ready = try? await browser.javascript("return Boolean(document.querySelector('.page-projects .project-grid'));")
            return ready as? Bool == true
        }
        let measurements = try await browser.javascript("""
            const tick = () => new Promise(resolve => {
                const frame = requestAnimationFrame(() => { clearTimeout(timer); resolve(true); });
                const timer = setTimeout(() => { cancelAnimationFrame(frame); resolve(false); }, 250);
            });
            const frameAvailable = await tick();
            const latency = async (control, shown) => {
                if (frameAvailable) await tick();
                const button = control();
                if (!button) throw Error('Missing navigation button for ' + shown);
                const t = performance.now();
                button.click();
                if (!document.querySelector(shown)) throw Error('Did not navigate to ' + shown + ' from ' + location.href);
                const click = performance.now() - t;
                const drewFrame = frameAvailable && await tick();
                return {click,frame:drewFrame ? performance.now()-t : null};
            };
            const nav = page => document.querySelector('[data-do=nav][data-page=' + page + ']');
            const tab = key => document.getElementById('tab-' + key);
            const samples = {};
            const take = async (name, button, shown) => (samples[name] ??= []).push(await latency(button, shown));
            for (let i = 0; i < 3; i++){
                await take('All projects Workspace',()=>nav('workspace'),'.page-workspace #workspace-panel');
                await take('Pull requests page',()=>nav('prs'),'.page-prs .pr-table');
                await take('Projects page',()=>nav('projects'),'.page-projects .project-grid');
            }
            window.warpspeedDesktop.openJourney('example--relay','fixture-7',null);
            for (let i = 0; i < 3; i++){
                await take('Project PR tab',()=>tab('prs'),'#workspace-panel[aria-labelledby=tab-prs]');
                await take('Project Triage tab',()=>tab('triage'),'#workspace-panel[aria-labelledby=tab-triage]');
                await take('Project Journey tab',()=>tab('live'),'#journey-live');
            }
            const stats = values => {
                const measured = values.filter(value => value !== null).sort((a,b)=>a-b);
                if (!measured.length) return {median:null,max:null,samples:0};
                return {median:Number(measured[Math.floor(measured.length/2)].toFixed(1)),
                        max:Number(measured.at(-1).toFixed(1)),samples:measured.length};
            };
            return JSON.stringify(Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,{
                handlerMs:stats(v.map(s=>s.click)),nextFrameMs:stats(v.map(s=>s.frame))
            }])));
            """)
        print(measurements as? String ?? "Missing performance measurements")
    }

    @MainActor
    private static func run(_ browser: WorkspaceBrowser, window: NSWindow, system: FixtureSystem) async throws {
        try await eventually("WKWebView loads the local application") { browser.connection == .ready }
        try await eventually("The shared state has arrived") {
            (try? await browser.journey(project: nil, selection: nil)?.loaded) == true
        }
        let project = "example--relay"
        guard let data = try await browser.journey(project: project, selection: "fixture-7") else {
            throw Failure("Native Journey received no snapshot")
        }
        try await eventually("Journey is following the engine event stream") {
            (try? await browser.journey(project: project, selection: nil)?.connected) == true
        }
        try require(data.projects.contains { $0.id == project }, "Fixture project was missing")
        try require(Set(data.rows.map(\.id)) == ["fixture-7", "fixture-17"], "Journey must include open PRs and only one week of closed history")
        try require(data.current?.title == "Keep the relay connected", "Wrong PR was selected")
        try require(data.stations.contains { $0.id == data.current?.station }, "The selected PR has no current station")
        let all = try await browser.journey(project: "", selection: "fixture-8")
        try require(all?.rows.count == 3 && all?.current?.id == "fixture-8", "All projects or PR selection is wrong")
        try require(all?.current?.stationLabel == "CI", "A failing GitHub check did not put the PR at CI")

        try await verifyWorkspaceScope(browser, window: window)
        try await verifyNativeArtwork(browser)

        for page in ["workspace", "prs", "activity", "nudge", "factory", "improve", "skills", "guide", "settings", "projects"] {
            browser.navigate(page)
            try await eventually("Workspace exposes the \(page) page") {
                let value = try? await browser.javascript("return Boolean(document.querySelector('.page-' + page));", ["page": page])
                return (value as? Bool) == true
            }
        }
        browser.setTheme("dark")
        browser.setStyle("crayon")
        try await eventually("Appearance changes reach native Journey") {
            guard let data = try? await browser.journey(project: project, selection: nil) else { return false }
            return data.theme == "dark" && data.style == "crayon" && data.palette["bg"] == "#1c3a2f"
        }
        for style in ["aura", "game"] {
            browser.setStyle(style)
            try await eventually("The native palette resolves \(style) colors") {
                guard let data = try? await browser.journey(project: project, selection: nil) else { return false }
                return data.style == style && data.palette["bg"]?.first == "#" && data.palette["ink"]?.first == "#"
            }
        }
        browser.setStyle("normal")
        try await eventually("Normal appearance is restored") {
            (try? await browser.journey(project: project, selection: nil)?.style) == "normal"
        }

        let hosting = NSHostingView(rootView: JourneyView(browser: browser, showWorkspace: {}))
        let split = NSView(frame: window.contentView!.bounds)
        browser.view.frame = split.bounds
        hosting.frame = split.bounds
        split.addSubview(browser.view)
        split.addSubview(hosting)
        window.contentView = split
        await Task.yield()
        try await Task.sleep(for: .seconds(1))
        if let path = ProcessInfo.processInfo.environment["WARPSPEED_MAC_SMOKE_IMAGE"],
           let bitmap = hosting.bitmapImageRepForCachingDisplay(in: hosting.bounds) {
            hosting.cacheDisplay(in: hosting.bounds, to: bitmap)
            try bitmap.representation(using: .png, properties: [:])?
                .write(to: URL(fileURLWithPath: path))
        }

        try await browser.openJourney(project: project, id: "fixture-7")
        try await eventually("Native Journey opens the exact PR in Workspace") {
            let value = try? await browser.javascript("""
                const q = new URLSearchParams(location.search);
                return q.get('tab') === 'live' && q.get('pr') === '7' &&
                    q.get('project') === 'example/relay' && Boolean(document.querySelector('#journey-live'));
                """)
            return (value as? Bool) == true
        }
        _ = try await browser.javascript("document.querySelector('#journey-live [data-do=nativeJourney]').click();")
        try await eventually("Native Journey opens from its Workspace tab") { browser.showingNativeJourney }
        browser.showingNativeJourney = false

        try await browser.openJourney(project: "", id: "fixture-8")
        let focused = try await browser.javascript("""
            const q = new URLSearchParams(location.search);
            return q.get('project') === 'example/atlas' && q.get('pr') === '8';
            """)
        try require((focused as? Bool) == true, "Opening a PR from All projects lost the project and PR deep link")

        try await verifyWorkspaceTabs(browser)
        try await verifyTableScreenshot(browser, clipboard: system.clipboard)
        try await verifyBrowserHandoffs(browser, system: system)

        browser.navigate("settings")
        try await eventually("Codex model settings are available") {
            (try? await browser.javascript("return Boolean(document.querySelector('#codex-model-triage'));")) as? Bool == true
        }
        _ = try await browser.javascript("""
            const input = document.querySelector('#codex-model-triage');
            input.value = 'gpt-6.2-sol';
            input.dispatchEvent(new Event('change', {bubbles:true}));
            """)
        try await eventually("Changing the Triage model in the Mac settings persists in the engine") {
            (try? await browser.javascript("""
                return (await (await fetch('/api/state')).json()).settings.codexModels?.triage;
                """)) as? String == "gpt-6.2-sol"
        }
        let capture = try await browser.javascript("return typeof navigator.mediaDevices?.getDisplayMedia === 'function';")
        print("WKWebView display capture API: \(capture as? Bool == true ? "available" : "unavailable")")

        let offlinePort = Int(CommandLine.arguments[2])!
        let offline = WorkspaceBrowser(port: offlinePort, persistent: false)
        try await eventually("Offline engine surfaces connection failure") {
            if case .failed = offline.connection { return true }
            return false
        }
    }

    @MainActor
    private static func verifyNativeArtwork(_ browser: WorkspaceBrowser) async throws {
        var rendered = Set<String>()
        for mode in ["light", "dark"] {
            browser.setTheme(mode)
            for style in ["normal", "aura", "crayon", "game"] {
                let key = "\(mode)/\(style)"
                browser.setStyle(style)
                try await eventually("The native \(key) artwork is painted in Workspace") {
                    guard browser.artwork?.appearance.key == key else { return false }
                    let installed = try? await browser.javascript("""
                        const root = document.documentElement;
                        return root.dataset.macArtwork === key &&
                            getComputedStyle(document.body).backgroundImage.startsWith('url("data:image/png;base64,');
                        """, ["key": key])
                    return installed as? Bool == true
                }
                guard let art = browser.artwork else { throw Failure("Missing native artwork for \(key)") }
                try require(art.image.width == 1440 && art.image.height == 960, "Wrong artwork dimensions for \(key)")
                rendered.insert(art.dataURL)
            }
        }
        try require(rendered.count == 8, "Each theme and mode needs distinct Core Graphics artwork")
        let previousOrigin = try await browser.javascript("return performance.timeOrigin;") as? Double
        browser.reload()
        try await eventually("A saved appearance reinstalls its cached artwork after reload") {
            let restored = try? await browser.javascript("""
                return performance.timeOrigin !== previous &&
                    document.documentElement.dataset.macArtwork === 'dark/game';
                """, ["previous": previousOrigin ?? 0])
            return restored as? Bool == true
        }
        try await eventually("The reloaded Workspace has its header") {
            (try? await browser.javascript("return Boolean(document.querySelector('[data-brand]'));")) as? Bool == true
        }
        let branded = try await browser.javascript("""
            const banner = document.querySelector('[data-brand]');
            const mark = banner?.querySelector('svg.brand-mark.warpspeed .warpspeed-streak');
            return banner?.querySelector('.brand-tag')?.textContent === 'Software Factory' &&
                Boolean(mark);
            """)
        try require(branded as? Bool == true, "The Software Factory subtitle or original hyperspace logo is missing")
        browser.setStyle("normal")
    }

    @MainActor
    private static func verifyWorkspaceScope(_ browser: WorkspaceBrowser, window: NSWindow) async throws {
        func select(_ scope: String) async throws {
            _ = try await browser.javascript("""
                document.getElementById('scope-select').click();
                document.querySelector('#scope-select-menu [data-value="' + scope + '"]').click();
                """, ["scope": scope])
        }
        func exists(_ selector: String) async -> Bool {
            (try? await browser.javascript("return Boolean(document.querySelector(selector));", ["selector": selector])) as? Bool == true
        }
        func header(_ page: WKWebView) async throws -> String? {
            try await page.callAsyncJavaScript("""
                const meter = document.querySelector('.api-meter');
                if (!meter) return null;
                const tabs = [...document.querySelectorAll('.tabs [role=tab]')].map(tab => [tab.id,tab.textContent.trim()]);
                return JSON.stringify([document.querySelector('.ws-header h1').textContent.trim(),
                    meter.querySelector('b').textContent,meter.querySelector('.api-meter-reset')?.textContent.trim(),
                    meter.querySelectorAll('.api-ring-fill').length,tabs]);
                """, arguments: [:], in: nil, contentWorld: .page) as? String
        }

        browser.navigate("workspace")
        try await eventually("All projects shows the account-wide GitHub meter") {
            await exists(".ws-header .api-meter .api-meter-reset")
        }
        let all = try await header(browser.view)
        try require(all?.contains("All projects") == true && all?.contains("1,676") == true &&
                    all?.contains("tab-triage") == false && all?.contains("tab-live") == true,
                    "All projects uses the wrong tab set or account allowance")
        let batchTitle = try await browser.javascript("return document.querySelector('#workspace-panel h3').textContent.trim();")
        try require(batchTitle as? String == "Projects", "An old batch was shown in the default Workspace")
        try await select("example--relay")
        try await eventually("Selecting a project exposes the full tab set") { await exists("#tab-review") }
        let project = try await header(browser.view)
        try require(project?.contains("Relay") == true && project?.contains("1,676") == true &&
                    project?.contains("tab-settings") == true && project?.contains("tab-triage") == true,
                    "Project Workspace lost tools or the GitHub allowance")
        let stableNavigation = try await browser.javascript("""
            const rail = document.querySelector('.bottom-nav'), page = document.getElementById('main');
            const header = document.querySelector('.ws-header');
            const tab = document.getElementById('tab-triage');
            const oldInset = getComputedStyle(page).paddingLeft;
            const held = rail.classList.contains('held');
            rail.classList.add('held');
            const stableInset = getComputedStyle(page).paddingLeft === oldInset;
            if (!held) rail.classList.remove('held');
            tab.click();
            const stable = stableInset && header === document.querySelector('.ws-header') &&
                tab === document.getElementById('tab-triage') && tab === document.activeElement &&
                tab.getAttribute('aria-selected') === 'true';
            document.getElementById('tab-prs').click();
            return stable;
            """)
        try require(stableNavigation as? Bool == true, "Workspace navigation should preserve layout, the header and tab focus")

        // Compare the native container with a plain browser context, on the same engine and scope.
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let web = WKWebView(frame: browser.view.bounds, configuration: config)
        web.load(URLRequest(url: browser.baseURL.appending(queryItems: [
            URLQueryItem(name: "page", value: "workspace"),
            URLQueryItem(name: "project", value: "example/relay"),
        ])))
        try await eventually("Plain browser Workspace receives the fixture") {
            (try? await header(web)) != nil
        }
        do {
            try await eventually("Project tabs, counters and the GitHub meter match browser and Mac") {
                guard let expected = try? await header(web) else { return false }
                return (try? await header(browser.view)) == expected
            }
        } catch {
            let macHeader = try await header(browser.view) ?? "missing"
            let webHeader = try await header(web) ?? "missing"
            throw Failure("Same-scope headers differ. Mac \(macHeader) / browser \(webHeader)")
        }

        let size = window.contentView!.bounds.size
        window.setContentSize(CGSize(width: 780, height: size.height))
        defer { window.setContentSize(size) }
        try await eventually("Every project tab is visible in a narrow Mac window") {
            let value = try? await browser.javascript("""
                const bar = document.querySelector('.page-workspace .tabs');
                const bounds = bar.getBoundingClientRect();
                const tabs = [...bar.querySelectorAll('[role=tab]')];
                return innerWidth <= 800 && tabs.length === 10 && tabs.every(tab => {
                  const r = tab.getBoundingClientRect();
                  return r.left >= bounds.left - 1 && r.right <= bounds.right + 1;
                });
                """)
            return value as? Bool == true
        }

        _ = try await browser.javascript("document.querySelector('[data-do=prFilter][data-value=closed]').click();")
        let recent = try await browser.javascript("return document.getElementById('workspace-panel').textContent;") as? String
        try require(recent?.contains("Last 1 week") == true && recent?.contains("Closed fixture 17") == true &&
                    recent?.contains("Closed fixture 18") == false, "Recently closed did not default to one week")
        _ = try await browser.javascript("document.querySelector('[data-do=olderClosed]').click();")
        let expanded = try await browser.javascript("return document.getElementById('workspace-panel').textContent;") as? String
        try require(expanded?.contains("Closed fixture 18") == true, "Explicit Show last 2 weeks lost older history")

        let redraw = try await browser.javascript("""
            const style = document.createElement('style');
            style.textContent = '#workspace-panel .pr-list { max-height:24px; overflow:auto; }';
            document.head.append(style);
            const list = () => document.querySelector('#workspace-panel .pr-list');
            const header = document.querySelector('[data-topbar]');
            const old = list();
            try {
                old.scrollTop = 12;
                old.dispatchEvent(new Event('scroll'));
                const before = old.scrollTop;
                document.getElementById('tab-prs').click();
                return before > 0 && old !== list() && list().scrollTop === before &&
                    document.querySelector('[data-topbar]') === header;
            } finally {
                style.remove();
            }
            """)
        try require(redraw as? Bool == true, "A Workspace redraw lost scroll position or replaced the unchanged header")

        _ = try await browser.javascript("document.getElementById('tab-map').click();")
        try await select("all")
        try await eventually("Switching from a project-only tab to All projects opens the PR queue") {
            let value = try? await browser.javascript("return document.querySelector('#workspace-panel')?.getAttribute('aria-labelledby');")
            return value as? String == "tab-prs"
        }
        try await select("example--relay")
        _ = try await browser.javascript("document.querySelector('[data-do=prFilter][data-value=closed]').click();")
        let reset = try await browser.javascript("return document.getElementById('workspace-panel').textContent;") as? String
        try require(reset?.contains("Closed fixture 17") == true && reset?.contains("Closed fixture 18") == false,
                    "Expanded history carried over after switching scopes")
        browser.connect()
        try await eventually("The home window reconnects") { await exists(".page-projects .project-grid") }
        browser.navigate("workspace")
        try await eventually("Workspace remembers the saved project after opening a fresh home window") {
            await exists("#tab-triage")
        }
        let remembered = try await browser.javascript("return document.querySelector('.ws-header h1').textContent;")
        try require(remembered as? String == "Relay", "Workspace reopened in All projects instead of the saved project")
    }

    @MainActor
    private static func verifyWorkspaceTabs(_ browser: WorkspaceBrowser) async throws {
        for tab in ["assigned", "triage", "issues", "prs", "live", "map", "review", "schedules", "receipt", "settings"] {
            _ = try await browser.javascript("document.getElementById('tab-' + tab)?.click();", ["tab": tab])
            try await eventually("Project Workspace exposes the \(tab) controls") {
                let value = try? await browser.javascript("""
                    const tabID = 'tab-' + tab;
                    return document.querySelector('#' + tabID)?.getAttribute('aria-selected') === 'true' &&
                        document.getElementById('workspace-panel')?.getAttribute('aria-labelledby') === tabID;
                    """, ["tab": tab])
                return (value as? Bool) == true
            }
        }
        _ = try await browser.javascript("""
            document.querySelector('[data-do="nav"][data-page="projects"]').click();
            document.querySelector('[data-do="onboardingOpen"]').click();
            """)
        let opened = try await browser.javascript("return Boolean(document.querySelector('dialog[open] #onboarding-form'));")
        try require(opened as? Bool == true, "Add project did not open its native WebKit dialog")
        _ = try await browser.javascript("document.querySelector('dialog').close();")
    }

    @MainActor
    private static func verifyTableScreenshot(_ browser: WorkspaceBrowser, clipboard: NSPasteboard) async throws {
        browser.navigate("workspace")
        try await eventually("The project Pull requests tab is available") {
            (try? await browser.javascript("return Boolean(document.getElementById('tab-prs'));")) as? Bool == true
        }
        clipboard.clearContents()
        let clicked = try await browser.javascript("""
            document.getElementById('tab-prs').click();
            const button = document.querySelector('[data-do=tableShot]');
            button?.click();
            return Boolean(button);
            """)
        try require(clicked as? Bool == true, "The Workspace PR table has no Screenshot button")
        do {
            try await eventually("The PR Screenshot button copies a rendered PNG to the Mac pasteboard") {
                clipboard.data(forType: .png) != nil
            }
        } catch {
            let message = try? await browser.javascript("return document.querySelector('#toast')?.textContent;")
            throw Failure("\(error): \(message as? String ?? "No screenshot message")")
        }
        guard let png = clipboard.data(forType: .png), let image = NSBitmapImageRep(data: png) else {
            throw Failure("The PR screenshot was not a PNG")
        }
        try require(image.pixelsWide > 300 && image.pixelsHigh > 100, "The screenshot did not capture the table")
        var shades = Set<Int>()
        for y in stride(from: 5, to: image.pixelsHigh, by: 9) {
            for x in stride(from: 5, to: image.pixelsWide, by: 11) {
                if let color = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) {
                    shades.insert(Int(color.redComponent * 255))
                }
            }
        }
        try require(shades.count > 12, "The PR screenshot was blank or did not render text and styles")
        if let path = ProcessInfo.processInfo.environment["WARPSPEED_MAC_TABLE_SHOT"] {
            try png.write(to: URL(fileURLWithPath: path))
        }
    }

    @MainActor
    private static func verifyBrowserHandoffs(_ browser: WorkspaceBrowser, system: FixtureSystem) async throws {
        let copied = "Fixture review\nA formatted line with Unicode ✓"
        _ = try await browser.javascript("""
            const button = Object.assign(document.createElement('button'), {textContent:'Copy fixture'});
            button.dataset.do = 'copy'; button.dataset.text = text;
            document.body.append(button); button.click(); button.remove();
            """, ["text": copied])
        try await eventually("A Workspace copy control writes to the Mac pasteboard") {
            system.clipboard.string(forType: .string) == copied
        }
        let imageData = try await browser.javascript("""
            const canvas = Object.assign(document.createElement('canvas'), {width:8,height:8});
            const ctx = canvas.getContext('2d'); ctx.fillStyle = '#7865dc'; ctx.fillRect(0,0,8,8);
            const png = canvas.toDataURL('image/png').split(',')[1];
            await window.webkit.messageHandlers.warpspeedClipboard.postMessage({png});
            return png;
            """)
        let expectedPNG = (imageData as? String).flatMap { Data(base64Encoded: $0) }
        try require(expectedPNG != nil && system.clipboard.data(forType: .png) == expectedPNG, "The image clipboard changed PNG bytes")
        let rejected = try await browser.javascript("""
            try { await window.webkit.messageHandlers.warpspeedClipboard.postMessage({png:'bad'}); return false; }
            catch { return true; }
            """)
        try require(rejected as? Bool == true && system.clipboard.data(forType: .png) == expectedPNG,
                    "Bad clipboard input replaced the previous item")

        _ = try await browser.javascript("""
            for (const href of ['https://github.com/example/relay/pull/7',
                                'cursor://file/tmp/demo%20folder/a%23b%3Fc', 'cursor://settings/test']) {
                const link = Object.assign(document.createElement('a'), {href, target:'_blank'});
                document.body.append(link); link.click(); link.remove();
            }
            """)
        try await eventually("GitHub and local Cursor links reach the system handoff") {
            system.opened.count == 2
        }
        try require(system.opened.contains { $0.host == "github.com" } &&
                    system.opened.contains { $0.scheme == "cursor" && $0.path(percentEncoded: false) == "/tmp/demo folder/a#b?c" },
                    "An external link changed its destination")

        let recorded = try await browser.javascript("""
            const canvas = Object.assign(document.createElement('canvas'), {width:64,height:64});
            const ctx = canvas.getContext('2d');
            const stream = canvas.captureStream(12);
            try {
                const recorder = new MediaRecorder(stream);
                const chunks = [];
                recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
                const stopped = new Promise(resolve => { recorder.onstop = resolve; });
                recorder.start();
                for (let i=0;i<8;i++){
                    ctx.fillStyle = i % 2 ? 'black' : 'white'; ctx.fillRect(0,0,64,64);
                    await new Promise(resolve => setTimeout(resolve,80));
                }
                recorder.stop();
                await stopped;
                const clip = new Blob(chunks,{type:recorder.mimeType});
                const videoURL = URL.createObjectURL(clip);
                const video = Object.assign(document.createElement('a'), {href:videoURL,download:'fixture-recording'});
                const report = Object.assign(document.createElement('a'), {href:'/api/runs/fixture-run/report.txt',download:''});
                document.body.append(video); video.click(); video.remove();
                setTimeout(()=>{document.body.append(report);report.click();report.remove();},1500);
                setTimeout(() => URL.revokeObjectURL(videoURL), 5000);
                return clip.size;
            } finally { stream.getTracks().forEach(track => track.stop()); }
            """)
        let expectedSize = (recorded as? NSNumber)?.intValue ?? 0
        try require(expectedSize > 0, "WebKit produced no frames for canvas recording")
        try await eventually("The HTTP report and blob recording were both exported") {
            system.savedNames.count == 2 && system.savedNames.allSatisfy {
                FileManager.default.fileExists(atPath: system.exportFolder.appendingPathComponent($0).path)
            }
        }
        try require(!system.overlapped, "Two Save dialogs can open at the same time")
        guard let name = system.savedNames.first(where: { $0.hasPrefix("fixture-recording") }),
              let report = system.savedNames.first(where: { $0.contains("agent-report") }) else {
            throw Failure("WebKit discarded the filenames")
        }
        let clip = try Data(contentsOf: system.exportFolder.appendingPathComponent(name))
        let text = try String(contentsOf: system.exportFolder.appendingPathComponent(report), encoding: .utf8)
        try require(clip.count == expectedSize && text.contains("The fixture report."), "The exported files lost data")

        _ = try await browser.javascript("""
            const button = document.createElement('button');
            button.dataset.do = 'openTesting'; button.dataset.id = 'fixture-7';
            document.body.append(button); button.click(); button.remove();
            """)
        try await eventually("The testing dialog offers both saved images") {
            (try? await browser.javascript("return Boolean(document.querySelector('dialog[open] [data-do=downloadTesting]'));")) as? Bool == true
        }
        _ = try await browser.javascript("document.querySelector('dialog [data-do=downloadTesting]').click();")
        try await eventually("Download all preserves both testing files") {
            ["7-before.png", "7-after.png"].allSatisfy {
                FileManager.default.fileExists(atPath: system.exportFolder.appendingPathComponent($0).path)
            }
        }
        try require(!system.overlapped, "Evidence downloads presented overlapping Save dialogs")
        _ = try await browser.javascript("document.querySelector('dialog .testing-shot a[target=_blank]').click();")
        try await eventually("An evidence link opens a separate native image preview") {
            NSApp.windows.contains { $0.isVisible && $0.title == "7-before.png" && $0.contentView is NSImageView }
        }
        let dialog = try await browser.javascript("return Boolean(document.querySelector('dialog[open] [data-do=downloadTesting]'));")
        try require(dialog as? Bool == true, "Previewing evidence replaced the testing dialog")
        NSApp.windows.first { $0.title == "7-before.png" }?.close()
        _ = try await browser.javascript("document.querySelector('dialog').close();")
    }

    @MainActor
    private final class FixtureSystem {
        let clipboard = NSPasteboard.withUniqueName()
        let exportFolder: URL
        private(set) var opened: [URL] = []
        private(set) var savedNames: [String] = []
        private(set) var overlapped = false
        private var saving = false

        init(exportFolder: URL) { self.exportFolder = exportFolder }

        func open(_ url: URL) -> Bool {
            opened.append(url)
            return true
        }

        func saveURL(_ name: String) async -> URL? {
            if saving { overlapped = true }
            saving = true
            try? await Task.sleep(for: .milliseconds(150))
            savedNames.append(name)
            saving = false
            return exportFolder.appendingPathComponent(name)
        }
    }

    private struct Failure: Error, CustomStringConvertible {
        let description: String
        init(_ description: String) { self.description = description }
    }

    private static func require(_ condition: Bool, _ message: String) throws {
        if !condition { throw Failure(message) }
    }

    @MainActor
    private static func eventually(_ message: String, _ check: () async -> Bool) async throws {
        let until = ContinuousClock.now.advanced(by: .seconds(12))
        repeat {
            if await check() { return }
            try await Task.sleep(for: .milliseconds(100))
        } while ContinuousClock.now < until
        throw Failure(message)
    }
}
