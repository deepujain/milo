#!/bin/bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

set -euo pipefail

mac_root="$(cd "$(dirname "$0")" && pwd)"
dist="$mac_root/dist"
mkdir -p "$dist"
stage="$(mktemp -d "$dist/.stage.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
app="$stage/Milo.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"

# Build both slices even with just the Command Line Tools installed.
export CLANG_MODULE_CACHE_PATH="${CLANG_MODULE_CACHE_PATH:-$mac_root/.build/modules}"
mkdir -p "$CLANG_MODULE_CACHE_PATH"
for arch in arm64 x86_64; do
    swiftc -O -parse-as-library -swift-version 6 -target "$arch-apple-macosx14.0" \
        -module-cache-path "$CLANG_MODULE_CACHE_PATH" "$mac_root"/Sources/MiloMac/*/*.swift \
        "$@" -o "$stage/MiloMac-$arch"
done
lipo -create "$stage/MiloMac-arm64" "$stage/MiloMac-x86_64" -output "$app/Contents/MacOS/MiloMac"
bash "$mac_root/Scripts/bundle-engine.sh" "$app"
install -m 644 "$mac_root/Resources/Info.plist" "$app/Contents/Info.plist"
swift "$mac_root/Scripts/DrawIcon.swift" "$app/Contents/Resources/Milo.icns" "$mac_root/Resources/Hyperspace.png"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"

if [[ -e "$dist/Milo.app" ]]; then
    mv "$dist/Milo.app" "$stage/previous.app"
fi
if ! mv "$app" "$dist/Milo.app"; then
    if [[ -e "$stage/previous.app" ]]; then mv "$stage/previous.app" "$dist/Milo.app"; fi
    exit 1
fi
printf '%s\n' "$dist/Milo.app"
