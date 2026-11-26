// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "WarpSpeedMac",
    platforms: [.macOS(.v14)],
    products: [.executable(name: "WarpSpeedMac", targets: ["WarpSpeedMac"])],
    targets: [
        .executableTarget(name: "WarpSpeedMac")
    ]
)
