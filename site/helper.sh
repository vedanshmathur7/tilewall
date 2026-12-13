#!/usr/bin/env bash
# Tilewall helper (private mode) for macOS and Linux:  curl -fsSL https://SITE/helper.sh | bash
# Downloads the helper for this machine; it installs itself in your user folder (no sudo), starts at
# login, and opens the setup page at http://127.0.0.1:47811. Remove: ~/.config/tilewall/tilewall-helper --uninstall
# (macOS: ~/Library/Application\ Support/tilewall/tilewall-helper --uninstall)
set -euo pipefail
DL='https://github.com/vedanshmathur7/tilewall/releases/latest/download'   # release downloads
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) f=tilewall-helper-mac-arm64 ;;
  Darwin-x86_64) f=tilewall-helper-mac-intel ;;
  Linux-x86_64) f=tilewall-helper-linux ;;
  Linux-aarch64|Linux-arm64) f=tilewall-helper-linux-arm64 ;;
  *) echo "Sorry, no helper for $(uname -s) $(uname -m) yet." >&2; exit 1 ;;
esac
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
echo "Downloading $f ..."
curl -fL --progress-bar "$DL/$f" -o "$tmp/tilewall-helper"
chmod +x "$tmp/tilewall-helper"
"$tmp/tilewall-helper"
