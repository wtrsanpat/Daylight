// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Daylight",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "Daylight", targets: ["Daylight"])
    ],
    targets: [
        .executableTarget(name: "Daylight", path: "Sources/Daylight")
    ]
)
