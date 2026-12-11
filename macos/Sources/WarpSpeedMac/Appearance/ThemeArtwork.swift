// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

struct MacAppearance: Hashable, Sendable {
    enum Mode: String, Sendable { case light, dark }
    enum Style: String, Sendable { case normal, aura, crayon, game }

    let mode: Mode
    let style: Style

    var dark: Bool { mode == .dark }
    var key: String { "\(mode.rawValue)/\(style.rawValue)" }

    var backgroundRGB: UInt32 {
        switch style {
        case .normal: dark ? 0x0b0d14 : 0xf6f5fb
        case .aura: dark ? 0x111113 : 0xf4f4f6
        case .crayon: dark ? 0x1c3a2f : 0xfbf6ea
        case .game: dark ? 0x120e24 : 0xf1eeff
        }
    }
}

struct ThemeArtwork: Sendable {
    let appearance: MacAppearance
    let image: CGImage
    let dataURL: String

    static func render(_ appearance: MacAppearance) -> Self? {
        let painter = ThemePainter(appearance: appearance)
        guard let image = painter.makeImage() else { return nil }
        let data = NSMutableData()
        guard let encoder = CGImageDestinationCreateWithData(data, UTType.png.identifier as CFString, 1, nil) else {
            return nil
        }
        CGImageDestinationAddImage(encoder, image, nil)
        guard CGImageDestinationFinalize(encoder) else { return nil }
        return ThemeArtwork(appearance: appearance, image: image,
                            dataURL: "data:image/png;base64," + data.base64EncodedString())
    }
}

actor ThemeArtworkRenderer {
    private var cache: [MacAppearance: ThemeArtwork] = [:]

    func artwork(for appearance: MacAppearance) -> ThemeArtwork? {
        guard !Task.isCancelled else { return nil }
        if let saved = cache[appearance] { return saved }
        let art = ThemeArtwork.render(appearance)
        cache[appearance] = art
        return art
    }
}

private struct ThemePainter {
    let appearance: MacAppearance
    private let bounds = CGRect(x: 0, y: 0, width: 1440, height: 960)
    private let space = CGColorSpace(name: CGColorSpace.sRGB)!
    private var dark: Bool { appearance.dark }

    func makeImage() -> CGImage? {
        guard let context = CGContext(
            data: nil, width: Int(bounds.width), height: Int(bounds.height),
            bitsPerComponent: 8, bytesPerRow: 0, space: space,
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
        ) else { return nil }
        context.translateBy(x: 0, y: bounds.height)
        context.scaleBy(x: 1, y: -1)
        fill(context, appearance.backgroundRGB)
        switch appearance.style {
        case .normal:
            glow(context, x: 145, y: -82, width: 820, height: 380,
                 color: dark ? 0x30245b : 0xddd1ff, opacity: dark ? 0.60 : 0.62)
            glow(context, x: 1530, y: 15, width: 560, height: 300, color: 0x10b981, opacity: 0.11)
        case .aura:
            glow(context, x: 38, y: -62, width: 700, height: 430,
                 color: dark ? 0x1c7a55 : 0xb6efd0, opacity: dark ? 0.54 : 0.80)
            glow(context, x: 1460, y: 30, width: 640, height: 520,
                 color: dark ? 0x8a4422 : 0xffd0b5, opacity: dark ? 0.44 : 0.77)
            glow(context, x: 1000, y: 1025, width: 920, height: 580,
                 color: dark ? 0x5240a6 : 0xd4c6ff, opacity: dark ? 0.47 : 0.74)
        case .crayon:
            drawCrayon(context)
        case .game:
            glow(context, x: 720, y: -100, width: 1100, height: 440,
                 color: dark ? 0x443582 : 0xd0bcff, opacity: 0.64)
            glow(context, x: 1440, y: 940, width: 660, height: 470, color: 0x36c9cc, opacity: 0.10)
            grid(context, pitch: 24, ink: dark ? 0xab95ff : 0x7c3aed, opacity: 0.10, vertical: true)
        }
        return context.makeImage()
    }

    private func drawCrayon(_ context: CGContext) {
        if dark {
            glow(context, x: 570, y: 330, width: 1100, height: 620, color: 0x497d65, opacity: 0.26)
            for (x, y, width) in [(260.0, 130.0, 580.0), (1030, 370, 525), (560, 795, 760)] {
                glow(context, x: x, y: y, width: width, height: 125, color: 0xe2f6e6, opacity: 0.09)
            }
            grain(context, ink: 0xd7ecdb, opacity: 0.15)
        } else {
            glow(context, x: 95, y: -52, width: 720, height: 450, color: 0xffd867, opacity: 0.37)
            glow(context, x: 1380, y: 80, width: 540, height: 420, color: 0x8cbbf4, opacity: 0.23)
            grid(context, pitch: 30, ink: 0x4895ef, opacity: 0.18, vertical: false)
            context.setFillColor(color(0xe63946, opacity: 0.22))
            context.fill(CGRect(x: 15, y: 0, width: 2, height: bounds.height))
            grain(context, ink: 0xb59971, opacity: 0.09)
        }
    }

    private func color(_ rgb: UInt32, opacity: CGFloat = 1) -> CGColor {
        CGColor(srgbRed: CGFloat((rgb >> 16) & 255) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
                blue: CGFloat(rgb & 255) / 255, alpha: opacity)
    }

    private func fill(_ context: CGContext, _ rgb: UInt32) {
        context.setFillColor(color(rgb))
        context.fill(bounds)
    }

    private func glow(_ context: CGContext, x: CGFloat, y: CGFloat, width: CGFloat, height: CGFloat,
                      color rgb: UInt32, opacity: CGFloat) {
        guard let gradient = CGGradient(colorsSpace: space, colors: [
            color(rgb, opacity: opacity), color(rgb, opacity: opacity * 0.36), color(rgb, opacity: 0)
        ] as CFArray, locations: [0, 0.53, 1]) else { return }
        context.saveGState()
        context.translateBy(x: x, y: y)
        context.scaleBy(x: width, y: height)
        context.drawRadialGradient(gradient, startCenter: .zero, startRadius: 0,
                                   endCenter: .zero, endRadius: 1, options: [])
        context.restoreGState()
    }

    private func grid(_ context: CGContext, pitch: CGFloat, ink: UInt32, opacity: CGFloat, vertical: Bool) {
        let lines = CGMutablePath()
        for y in stride(from: pitch, to: bounds.height, by: pitch) {
            lines.addRect(CGRect(x: 0, y: y, width: bounds.width, height: 1))
        }
        if vertical {
            for x in stride(from: pitch, to: bounds.width, by: pitch) {
                lines.addRect(CGRect(x: x, y: 0, width: 1, height: bounds.height))
            }
        }
        context.setFillColor(color(ink, opacity: opacity))
        context.addPath(lines)
        context.fillPath()
    }

    private func grain(_ context: CGContext, ink: UInt32, opacity: CGFloat) {
        var seed: UInt32 = 0x8a32a941
        func next() -> CGFloat {
            seed = seed &* 1_664_525 &+ 1_013_904_223
            return CGFloat(seed >> 8) / 16_777_216
        }
        let flecks = CGMutablePath()
        for _ in 0..<26_000 {
            let x = next() * bounds.width, y = next() * bounds.height
            flecks.addRect(CGRect(x: floor(x), y: floor(y), width: 1, height: 1))
        }
        context.setFillColor(color(ink, opacity: opacity))
        context.addPath(flecks)
        context.fillPath()
    }
}
