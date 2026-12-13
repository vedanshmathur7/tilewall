#!/usr/bin/env bash
# Builds the helper for every OS into site/downloads/.   helper/build.sh
set -euo pipefail
cd "$(dirname "$0")"
node ../dev/build_ics.js
rm -rf web && mkdir web
# the pages it serves: wallpaper, setup, assets, the Linux installer + app (no server functions, no downloads)
cp -r ../site/wall ../site/setup ../site/assets web/
mkdir -p web/linux && cp ../site/linux/tilewall.py web/linux/ && cp ../site/install.sh web/
OUT=../site/downloads; mkdir -p "$OUT"
build() { GOOS=$1 GOARCH=$2 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w $3" -o "$OUT/$4" .; echo "  $4 $(du -h "$OUT/$4" | cut -f1)"; }
build windows amd64 "-H=windowsgui" tilewall-helper-windows.exe
build darwin  arm64 "" tilewall-helper-mac-arm64
build darwin  amd64 "" tilewall-helper-mac-intel
build linux   amd64 "" tilewall-helper-linux
build linux   arm64 "" tilewall-helper-linux-arm64
