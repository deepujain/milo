// swift-tools-version: 6.0
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import PackageDescription

let package = Package(
    name: "MiloMac",
    platforms: [.macOS(.v14)],
    products: [.executable(name: "MiloMac", targets: ["MiloMac"])],
    targets: [
        .executableTarget(name: "MiloMac")
    ]
)
