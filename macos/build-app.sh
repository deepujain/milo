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
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$stage/Milo.iconset"

swift build --package-path "$mac_root" --configuration release "$@"
bin="$(swift build --package-path "$mac_root" --configuration release --show-bin-path "$@")"
install -m 755 "$bin/MiloMac" "$app/Contents/MacOS/MiloMac"
install -m 644 "$mac_root/Resources/Info.plist" "$app/Contents/Info.plist"
swift "$mac_root/Scripts/DrawIcon.swift" "$stage/Milo.iconset" "$mac_root/Resources/Hyperspace.png"
iconutil --convert icns --output "$app/Contents/Resources/Milo.icns" "$stage/Milo.iconset"
codesign --force --sign - "$app"
codesign --verify --strict "$app"

if [[ -e "$dist/Milo.app" ]]; then
    mv "$dist/Milo.app" "$stage/previous.app"
fi
if ! mv "$app" "$dist/Milo.app"; then
    if [[ -e "$stage/previous.app" ]]; then mv "$stage/previous.app" "$dist/Milo.app"; fi
    exit 1
fi
printf '%s\n' "$dist/Milo.app"
