// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import Foundation
import SwiftUI

struct JourneySnapshot: Decodable, Equatable {
    struct Project: Decodable, Equatable, Identifiable {
        let id: String
        let name: String
    }

    struct Entry: Decodable, Equatable, Identifiable {
        let id: String
        let number: String
        let title: String
        let repo: String
        let station: Int
        let stationLabel: String
        let status: String
        let tone: String
        let kind: String
        let running: Bool
        let watching: Bool
    }

    struct Station: Decodable, Equatable, Identifiable {
        struct Lane: Decodable, Equatable {
            let label: String
            let state: String
            let detail: String
            let stale: Bool
        }

        let id: Int
        let icon: String
        let label: String
        let tone: String
        let status: String
        let detail: String
        let lanes: [Lane]

        var symbol: String {
            switch icon {
            case "search": "magnifyingglass"
            case "wrench": "wrench.and.screwdriver"
            case "commit": "point.topleft.down.to.point.bottomright.curvepath"
            case "up": "arrow.up"
            case "github": "checkmark.seal"
            case "layers": "square.stack.3d.up"
            case "eye": "eye"
            case "pr": "arrow.triangle.branch"
            case "scan": "text.magnifyingglass"
            case "rocket": "paperplane"
            case "user": "person.crop.circle.badge.checkmark"
            case "merge": "flag.checkered"
            default: "circle"
            }
        }
    }

    let version: Int
    let loaded: Bool
    let connected: Bool
    let theme: String
    let style: String
    let palette: [String: String]
    let projects: [Project]
    let projectID: String
    let rows: [Entry]
    let stations: [Station]
    let selected: String
    let caption: String
    let next: String
    let connectionSlow: Bool
    let observedAt: String

    var current: Entry? { rows.first { $0.id == selected } }
}

struct JourneyPalette {
    let snapshot: JourneySnapshot

    var dark: Bool { snapshot.theme == "dark" }
    var style: MacAppearance.Style { MacAppearance.Style(rawValue: snapshot.style) ?? .normal }
    var background: Color { color("bg", fallback: dark ? 0x0b0d14 : 0xf6f5fb) }
    var glow: Color { color("bg-glow", fallback: dark ? 0x1a1433 : 0xede9fe) }
    var surface: Color { color("surface", fallback: dark ? 0x131623 : 0xffffff) }
    var ink: Color { color("ink", fallback: dark ? 0xeef0f8 : 0x17142a) }
    var muted: Color { color("muted", fallback: dark ? 0x8e94ab : 0x6f6b85) }
    var line: Color { color("line", fallback: dark ? 0x252a3d : 0xe7e4f0) }
    var accent: Color { color("accent", fallback: 0x8b5cf6) }

    func tone(_ name: String) -> Color {
        switch name {
        case "pass", "emerald": color("emerald", fallback: 0x10b981)
        case "fail", "ruby": color("ruby", fallback: 0xef4444)
        case "warn", "wait", "topaz": color("topaz", fallback: 0xf59e0b)
        case "run", "amethyst": accent
        case "sapphire": color("sapphire", fallback: 0x3b82f6)
        default: muted
        }
    }

    private func color(_ token: String, fallback: UInt32) -> Color {
        let css = snapshot.palette[token] ?? ""
        let valid = css.first == "#" ? UInt32(css.dropFirst(), radix: 16) : nil
        let rgba = css.count == 9 ? valid : nil
        let rgb = rgba.map { $0 >> 8 } ?? (css.count == 7 ? valid : nil) ?? fallback
        return Color(
            red: Double((rgb >> 16) & 255) / 255,
            green: Double((rgb >> 8) & 255) / 255,
            blue: Double(rgb & 255) / 255,
            opacity: rgba.map { Double($0 & 255) / 255 } ?? 1
        )
    }
}
