// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import Charts
import SwiftUI

struct JourneyView: View {
    @ObservedObject var browser: WorkspaceBrowser
    let showWorkspace: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @StateObject private var model = ViewState()

    private struct Request: Equatable {
        var project: String?
        var selection: String?
    }

    @MainActor
    private final class ViewState: ObservableObject {
        @Published var snapshot: JourneySnapshot?
        @Published var request = Request()
        @Published var inspectedStation: Int?
        @Published var problem: String?

        var available: Bool { snapshot?.connected == true && problem == nil }

        func report(_ message: String?) {
            if problem != message { problem = message }
        }
    }

    var body: some View {
        Group {
            if let snapshot = model.snapshot, snapshot.loaded { dashboard(snapshot) }
            else if let problem = model.problem {
                ContentUnavailableView("Agent Graph unavailable", systemImage: "point.3.connected.trianglepath.dotted", description: Text(problem))
            } else {
                ProgressView("Reading your PRs…")
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task(id: model.request) { await follow(model.request) }
    }

    private func follow(_ request: Request) async {
        while !Task.isCancelled {
            do {
                let update = try await browser.journey(project: request.project, selection: request.selection)
                try Task.checkCancellation()
                if let update {
                    if model.snapshot != update { model.snapshot = update }
                    model.report(update.connected ? nil : "Reconnecting to Milo. Showing the last received state.")
                } else {
                    model.report("This engine serves the full Workspace. Update it to use the native Agent Graph.")
                }
            } catch is CancellationError {
                return
            } catch {
                guard !Task.isCancelled else { return }
                model.report(error.localizedDescription)
            }
            try? await Task.sleep(for: .seconds(2))
        }
    }

    private func dashboard(_ data: JourneySnapshot) -> some View {
        let palette = JourneyPalette(snapshot: data)
        return ScrollView {
            VStack(alignment: .leading, spacing: 23) {
                header(data, palette)
                if let problem = model.problem {
                    Label(problem, systemImage: "exclamationmark.triangle").font(.callout).foregroundStyle(palette.muted)
                }
                if let entry = data.current {
                    VStack(alignment: .leading, spacing: 18) {
                        FlightTrack(stations: data.stations, current: entry.station,
                                    inspected: $model.inspectedStation, palette: palette,
                                    flying: entry.running, reduceMotion: reduceMotion)
                        stationDetail(data, palette)
                    }
                    .padding(.bottom, 20)
                    .background(palette.surface, in: RoundedRectangle(cornerRadius: 22))
                    .overlay {
                        RoundedRectangle(cornerRadius: 22).strokeBorder(palette.line).allowsHitTesting(false)
                    }
                    workList(data, palette)
                    distribution(data, palette)
                } else {
                    ContentUnavailableView("No active work to show", systemImage: "point.3.connected.trianglepath.dotted",
                                           description: Text("Open pull requests and active launches appear here."))
                        .frame(minHeight: 240)
                }
            }
            .frame(maxWidth: 1450)
            .padding(.horizontal, 32)
            .padding(.vertical, 26)
            .frame(maxWidth: .infinity)
        }
        .background {
            GeometryReader { geometry in
                if let artwork = browser.artwork, artwork.appearance.mode.rawValue == data.theme,
                   artwork.appearance.style.rawValue == data.style {
                    Image(decorative: artwork.image, scale: 1, orientation: .up)
                        .resizable()
                        .frame(width: geometry.size.width, height: geometry.size.height)
                } else {
                    palette.background
                }
            }.ignoresSafeArea()
        }
        .foregroundStyle(palette.ink)
        .tint(palette.accent)
        .environment(\.colorScheme, palette.dark ? .dark : .light)
    }

    private func header(_ data: JourneySnapshot, _ palette: JourneyPalette) -> some View {
        HStack(alignment: .top, spacing: 16) {
            VStack(alignment: .leading, spacing: 7) {
                Text("Agent Graph").font(.system(.largeTitle, design: .rounded, weight: .bold))
                if let entry = data.current {
                    Text(entry.title).font(.title3.weight(.medium)).lineLimit(2)
                    HStack(spacing: 7) {
                        Text("\(entry.repo) #\(entry.number)").monospacedDigit()
                        Text("·")
                        Text(entry.status).foregroundStyle(palette.ink)
                    }
                    .font(.callout)
                    .foregroundStyle(palette.muted)
                    if data.connectionSlow {
                        Label("GitHub rate limit low", systemImage: "clock").font(.caption)
                            .foregroundStyle(palette.muted)
                    }
                }
            }
            Spacer(minLength: 12)
            VStack(alignment: .trailing, spacing: 9) {
                Picker("Project", selection: Binding(
                    get: { model.request.project ?? data.projectID },
                    set: { model.request = Request(project: $0); model.inspectedStation = nil }
                )) {
                    Text("All projects").tag("")
                    ForEach(data.projects) { Text($0.name).tag($0.id) }
                }
                .labelsHidden()
                .frame(maxWidth: 232)
                .accessibilityLabel("Agent Graph project")
                Button {
                    open(data, station: nil)
                } label: {
                    Label("Open workflow", systemImage: "arrow.up.right.square")
                }
                .disabled(!model.available)
                .help("Open the full Agent Graph with actions, timelines, and replay")
            }
        }
    }

    private func stationDetail(_ data: JourneySnapshot, _ palette: JourneyPalette) -> some View {
        let station = data.stations.first { $0.id == (model.inspectedStation ?? data.current?.station) }
        return VStack(alignment: .leading, spacing: 7) {
            HStack(alignment: .firstTextBaseline) {
                Text(station?.label ?? "Current station").font(.headline)
                if let status = station?.status, !status.isEmpty {
                    Text(status).font(.callout).foregroundStyle(palette.muted)
                }
                Spacer()
                if !data.next.isEmpty {
                    Button(data.next) { open(data, station: nil) }
                        .disabled(!model.available)
                }
            }
            if let station, station.id != data.current?.station {
                if !station.detail.isEmpty {
                    Text(station.detail).fixedSize(horizontal: false, vertical: true)
                }
            } else if !data.caption.isEmpty {
                Text(data.caption).fixedSize(horizontal: false, vertical: true)
            }
            if let station, !station.lanes.isEmpty {
                ForEach(station.lanes.indices, id: \.self) { index in
                    let lane = station.lanes[index]
                    HStack(spacing: 7) {
                        Circle().fill(palette.tone(lane.state)).frame(width: 7, height: 7)
                        Text(lane.label)
                        Spacer()
                        Text([lane.detail, lane.stale ? "Earlier result" : ""].filter { !$0.isEmpty }.joined(separator: " · "))
                            .foregroundStyle(palette.muted)
                    }
                    .font(.caption)
                }
                Button("See checks in Workspace") { open(data, station: station.id) }
                    .buttonStyle(.link)
                    .disabled(!model.available)
            }
        }
        .padding(.horizontal, 20)
    }

    private func workList(_ data: JourneySnapshot, _ palette: JourneyPalette) -> some View {
        VStack(alignment: .leading, spacing: 9) {
            HStack {
                Text("Pull requests and launches").font(.title3.bold())
                Text(data.rows.count.formatted()).font(.callout.monospacedDigit()).foregroundStyle(palette.muted)
            }
            ScrollView(.horizontal) {
                LazyHStack(spacing: 8) {
                    ForEach(data.rows) { row in
                        Button {
                            model.inspectedStation = nil
                            model.request.selection = row.id
                        } label: {
                            HStack(spacing: 7) {
                                Circle().fill(palette.tone(row.tone)).frame(width: 7, height: 7)
                                Text("#\(row.number)").fontWeight(.semibold).monospacedDigit()
                                Text(row.status).foregroundStyle(palette.muted)
                                if row.watching { Image(systemName: "eye") }
                            }
                            .font(.callout)
                            .padding(.horizontal, 11)
                            .padding(.vertical, 7)
                            .background(row.id == data.selected ? palette.accent.opacity(0.16) : palette.surface,
                                        in: RoundedRectangle(cornerRadius: 9))
                            .overlay {
                                RoundedRectangle(cornerRadius: 9).strokeBorder(
                                    row.id == data.selected ? palette.accent : palette.line
                                )
                            }
                        }
                        .buttonStyle(.plain)
                        .help(row.title)
                        .accessibilityHint(row.title)
                        .accessibilityAddTraits(row.id == data.selected ? [.isSelected] : [])
                    }
                }
                .padding(.vertical, 3)
            }
        }
    }

    private func distribution(_ data: JourneySnapshot, _ palette: JourneyPalette) -> some View {
        let counts = Dictionary(grouping: data.rows.filter { $0.kind == "open" || $0.kind == "issue" }, by: \.station)
        let active = counts.keys.sorted().compactMap { station -> (Int, String, Int)? in
            guard let entries = counts[station], let first = entries.first else { return nil }
            return (station, first.stationLabel, entries.count)
        }
        return VStack(alignment: .leading, spacing: 12) {
            Text("Open work by station").font(.title3.bold())
            if active.isEmpty {
                Text("No open work in this view.").foregroundStyle(palette.muted)
            } else {
                Chart(active, id: \.0) { station in
                    BarMark(x: .value("Open items", station.2), y: .value("Station", station.1))
                        .foregroundStyle(palette.accent.gradient)
                        .cornerRadius(5)
                        .annotation(position: .trailing) {
                            Text(station.2.formatted()).font(.caption.monospacedDigit())
                        }
                }
                .chartXScale(domain: 0...max(2, (active.map(\.2).max() ?? 0) + 1))
                .chartXAxis(.hidden)
                .chartYAxis { AxisMarks(position: .leading) { AxisValueLabel() } }
                .frame(height: CGFloat(active.count * 29 + 14))
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(palette.surface, in: RoundedRectangle(cornerRadius: 16))
        .overlay { RoundedRectangle(cornerRadius: 16).strokeBorder(palette.line).allowsHitTesting(false) }
    }

    private func open(_ data: JourneySnapshot, station: Int?) {
        Task {
            do {
                try await browser.openJourney(project: data.projectID, id: data.selected, station: station)
                showWorkspace()
            } catch {
                model.problem = error.localizedDescription
            }
        }
    }
}
