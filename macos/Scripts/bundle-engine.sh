#!/bin/bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

set -euo pipefail
mac_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$mac_root/.."
app="$1"
stage="$(dirname "$app")"
resources="$app/Contents/Resources"
bin="$app/Contents/Helpers"
cache="$mac_root/.build/node"
mkdir -p "$cache" "$bin" "$resources/Engine"
# The working checkout also contains private state, worktrees and agent logs.
# Ship only tracked runtime files, including any current source edits.
git ls-files -z -- server.js brand.json package.json lib public library factory scripts docs SKILL.md README.md |
    COPYFILE_DISABLE=1 tar -cf - --null -T - | tar -xf - -C "$resources/Engine"
install -m 644 LICENSE NOTICE THIRD-PARTY-NOTICES.md "$mac_root/Resources/start.mjs" "$resources/"
test -f "$resources/Engine/server.js"
test -f "$resources/Engine/public/app.js"

fetch() {
    local url="$1" sha="$2" file
    file="$cache/${url##*/}"
    if [[ ! -f "$file" ]] || [[ "$(shasum -a 256 "$file" | cut -d' ' -f1)" != "$sha" ]]; then
        curl -fLsS --retry 3 --proto '=https' --proto-redir '=https' "$url" -o "$file.part"
        echo "$sha  $file.part" | shasum -a 256 -c -
        mv "$file.part" "$file"
    fi
}

node_version=24.24.0
gh_version=2.108.0
node_url="https://nodejs.org/dist/v$node_version/node-v$node_version-darwin"
gh_url="https://github.com/cli/cli/releases/download/v$gh_version/gh_${gh_version}_macOS"
fetch "$node_url-arm64.tar.gz" a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
fetch "$node_url-x64.tar.gz" 584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272
fetch "${gh_url}_arm64.zip" 1d64e18a3b08c9c22109179b4c7e71efee59851afdcf36a67f0dbedbb77dc509
fetch "${gh_url}_amd64.zip" 6cbee34b495083414c5d24539741b1cd0628ac96f8ee1007ca205f1a4a3f50c4

for arch in arm64 x64; do
    name="node-v$node_version-darwin-$arch"
    tar -xzf "$cache/$name.tar.gz" -C "$stage" "$name/bin/node" "$name/LICENSE"
    mv "$stage/$name/bin/node" "$stage/node-$arch"
    install -m 644 "$stage/$name/LICENSE" "$resources/Node-LICENSE.txt"
    name="gh_${gh_version}_macOS_${arch/x64/amd64}"
    unzip -p "$cache/$name.zip" "$name/bin/gh" > "$stage/gh-$arch"
    unzip -p "$cache/$name.zip" "$name/LICENSE" > "$resources/GitHub-CLI-LICENSE.txt"
done

for tool in node gh; do
    lipo -create "$stage/$tool-arm64" "$stage/$tool-x64" -output "$bin/$tool"
    chmod 755 "$bin/$tool"
    codesign --force --sign - "$bin/$tool"
done
