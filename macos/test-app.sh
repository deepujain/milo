#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
mkdir -p .build/smoke
swiftc -parse-as-library -swift-version 6 -target "$(uname -m)-apple-macosx14.0" \
    -module-cache-path "$PWD/.build/smoke" \
    Sources/StarfighterMac/Appearance/*.swift Sources/StarfighterMac/Web/*.swift \
    Sources/StarfighterMac/Journey/*.swift Tests/DesktopSmoke.swift \
    -o .build/smoke/DesktopSmoke
node Tests/fixture.mjs "$PWD/.build/smoke/DesktopSmoke" "$@"

mkdir -p dist
node Tests/feature-inventory.mjs > "dist/Feature Inventory.md"
