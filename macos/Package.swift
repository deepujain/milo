// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "StarfighterMac",
    platforms: [.macOS(.v14)],
    products: [.executable(name: "StarfighterMac", targets: ["StarfighterMac"])],
    targets: [
        .executableTarget(name: "StarfighterMac")
    ]
)
