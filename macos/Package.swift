// swift-tools-version: 6.0
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import PackageDescription

let package = Package(
    name: "WarpSpeedMac",
    platforms: [.macOS(.v14)],
    products: [.executable(name: "WarpSpeedMac", targets: ["WarpSpeedMac"])],
    targets: [
        .executableTarget(name: "WarpSpeedMac")
    ]
)
