// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import SwiftUI

struct FlightTrack: View {
    let stations: [JourneySnapshot.Station]
    let current: Int
    @Binding var inspected: Int?
    let palette: JourneyPalette
    let flying: Bool
    let reduceMotion: Bool

    private let lineY = 99.0
    private let height = 178.0

    var body: some View {
        GeometryReader { geometry in
            let width = max(geometry.size.width, Double(stations.count) * 81)
            ScrollView(.horizontal) {
                ZStack(alignment: .topLeading) {
                    flightBackdrop
                    let currentIndex = stations.firstIndex { $0.id == current } ?? 0
                    let offset = position(currentIndex, width)
                    Capsule()
                        .fill(palette.accent.opacity(0.7).gradient)
                        .frame(width: max(0, offset - position(0, width)), height: 2)
                        .position(x: (position(0, width) + offset) / 2, y: lineY)
                        .animation(reduceMotion ? nil : .easeInOut(duration: 0.62), value: offset)
                        .accessibilityHidden(true)
                    ForEach(Array(stations.enumerated()), id: \.element.id) { index, station in
                        stationButton(station)
                            .position(x: position(index, width), y: lineY)
                    }
                    vehicle
                        .position(x: offset, y: lineY - 43)
                        .animation(reduceMotion ? nil : .spring(response: 0.68, dampingFraction: 0.75), value: offset)
                        .accessibilityHidden(true)
                        .allowsHitTesting(false)
                }
                .frame(width: width, height: height)
            }
            .defaultScrollAnchor(.leading)
            .scrollIndicators(.automatic)
        }
        .frame(height: height)
        .clipShape(UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22))
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Agent Graph stations")
    }

    private func position(_ index: Int, _ width: Double) -> Double {
        width * (Double(index) + 0.5) / Double(max(stations.count, 1))
    }

    private var flightBackdrop: some View {
        ZStack(alignment: .topLeading) {
            LinearGradient(colors: [palette.glow, palette.surface], startPoint: .top, endPoint: .bottom)
            Canvas(rendersAsynchronously: true) { context, size in
                drawSky(context, size: size)
                let track = Path { path in
                    path.move(to: CGPoint(x: position(0, size.width), y: lineY))
                    path.addLine(to: CGPoint(x: position(stations.count - 1, size.width), y: lineY))
                }
                let ink = palette.style == .crayon
                context.stroke(track, with: .color(ink ? palette.muted.opacity(0.45) : palette.line),
                               style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: ink ? [4, 5] : []))
            }
            .accessibilityHidden(true)
        }
    }

    private func drawSky(_ context: GraphicsContext, size: CGSize) {
        switch palette.style {
        case .normal:
            var stars = Path()
            for index in 0..<56 {
                let x = size.width * Double((index * 31 + 11) % 107) / 107
                let y = 12 + Double((index * 19) % 67)
                let diameter = index.isMultiple(of: 7) ? 2.6 : 1.2
                stars.addEllipse(in: CGRect(x: x, y: y, width: diameter, height: diameter))
            }
            context.fill(stars, with: .color(palette.accent.opacity(palette.dark ? 0.35 : 0.19)))
        case .aura:
            let full = Path(CGRect(origin: .zero, size: size))
            for (position, hue) in [(0.14, Color.mint), (0.55, Color.pink), (0.92, Color.indigo)] {
                context.fill(full, with: .radialGradient(
                    Gradient(colors: [hue.opacity(palette.dark ? 0.21 : 0.28), .clear]),
                    center: CGPoint(x: size.width * position, y: -7), startRadius: 0, endRadius: 225
                ))
            }
        case .crayon, .game:
            let game = palette.style == .game
            let pitch = game ? 20.0 : 23.0
            let texture = Path { path in
                for y in stride(from: pitch, to: size.height, by: pitch) {
                    path.move(to: CGPoint(x: 0, y: y))
                    path.addLine(to: CGPoint(x: size.width, y: y))
                }
                if game {
                    for x in stride(from: pitch, to: size.width, by: pitch) {
                        path.move(to: CGPoint(x: x, y: 0))
                        path.addLine(to: CGPoint(x: x, y: size.height))
                    }
                }
            }
            context.stroke(texture, with: .color(palette.accent.opacity(game ? 0.17 : 0.13)),
                           style: StrokeStyle(lineWidth: 1))
        }
    }

    private var vehicle: some View {
        ZStack {
            Circle().fill(palette.accent.opacity(0.22)).frame(width: 39, height: 39).blur(radius: 8)
            Circle().fill(palette.surface).frame(width: 28, height: 28)
            Circle().strokeBorder(palette.accent.opacity(0.45)).frame(width: 28, height: 28)
            Image(systemName: "paperplane.fill")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(palette.accent)
                .rotationEffect(.degrees(15))
            if flying && !reduceMotion {
                Circle().strokeBorder(palette.accent.opacity(0.4)).frame(width: 37, height: 37)
                    .phaseAnimator([0, 1]) { view, phase in
                        view.scaleEffect(phase == 0 ? 0.82 : 1.35).opacity(phase == 0 ? 0.9 : 0.08)
                    } animation: { _ in .easeInOut(duration: 1.15) }
            }
        }
    }

    private func stationButton(_ station: JourneySnapshot.Station) -> some View {
        let active = station.id == current
        let selected = station.id == (inspected ?? current)
        let tone = palette.tone(station.tone.isEmpty && active ? "amethyst" : station.tone)
        return Button {
            inspected = station.id
        } label: {
            Image(systemName: station.symbol)
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(tone)
                .frame(width: 34, height: 34)
                .background(palette.surface, in: RoundedRectangle(cornerRadius: 12))
                .overlay {
                    RoundedRectangle(cornerRadius: 12).strokeBorder(
                        selected ? palette.accent : tone.opacity(0.36), lineWidth: selected ? 2 : 1
                    )
                }
                .overlay(alignment: .bottom) {
                    Text(station.label)
                        .font(.system(size: 10, weight: active ? .bold : .medium))
                        .foregroundStyle(active ? palette.ink : palette.muted)
                        .fixedSize()
                        .offset(y: 20)
                        .allowsHitTesting(false)
                }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(station.label)
        .accessibilityValue([active ? "Current station" : "", station.status].filter { !$0.isEmpty }.joined(separator: ", "))
        .accessibilityAddTraits(selected ? [.isSelected] : [])
        .help(station.status.isEmpty ? station.label : "\(station.label) · \(station.status)")
    }
}
