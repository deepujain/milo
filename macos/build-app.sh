#!/bin/bash
set -euo pipefail

mac_root="$(cd "$(dirname "$0")" && pwd)"
dist="$mac_root/dist"
mkdir -p "$dist"
stage="$(mktemp -d "$dist/.stage.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
app="$stage/Starfighter.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$stage/Starfighter.iconset"

swift build --package-path "$mac_root" --configuration release "$@"
bin="$(swift build --package-path "$mac_root" --configuration release --show-bin-path "$@")"
install -m 755 "$bin/StarfighterMac" "$app/Contents/MacOS/StarfighterMac"
install -m 644 "$mac_root/Resources/Info.plist" "$app/Contents/Info.plist"
swift "$mac_root/Scripts/DrawIcon.swift" "$stage/Starfighter.iconset" "$mac_root/Resources/Hyperspace.png"
iconutil --convert icns --output "$app/Contents/Resources/Starfighter.icns" "$stage/Starfighter.iconset"
codesign --force --sign - "$app"
codesign --verify --strict "$app"

if [[ -e "$dist/Starfighter.app" ]]; then
    mv "$dist/Starfighter.app" "$stage/previous.app"
fi
if ! mv "$app" "$dist/Starfighter.app"; then
    if [[ -e "$stage/previous.app" ]]; then mv "$stage/previous.app" "$dist/Starfighter.app"; fi
    exit 1
fi
printf '%s\n' "$dist/Starfighter.app"
