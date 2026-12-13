#!/usr/bin/env bash
# Build: bake the site URL (+ GitHub URL) into the files that need it, make the Lively zip and thumbnail.
#   ./build.sh https://your-site.vercel.app [https://github.com/you/tilewall]
set -euo pipefail
cd "$(dirname "$0")"
SITE="${1:?usage: ./build.sh https://your-site [github-url]}"; SITE="${SITE%/}"
GH="${2:-}"
# lines marked "replaced by build.sh" get the new URL
sed -i -E "/replaced by build\.sh/ s#https?://[^'\"/}]+#${SITE}#" site/wall/core.js site/linux/tilewall.py site/install.sh site/setup/index.html
sed -i -E "s#https://[a-z0-9.-]+/install\.sh#${SITE}/install.sh#" site/install.sh
if [ -n "$GH" ]; then sed -i -E "s#href=\"https://github\.com/[^\"]*\"( class=\"gh\"| id=\"gh\")#href=\"${GH}\"\1#g" site/index.html site/setup/index.html; fi
# the private-mode helper, for every OS (needs Go)
if command -v go >/dev/null; then helper/build.sh; else echo "no Go: skipping the helper build"; fi
# Lively package (offline copy with the Customise panel)
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp site/wall/index.html site/wall/core.js site/wall/ical-local.js "$TMP/"; cp -r site/wall/fonts site/wall/themes "$TMP/"; cp lively/LivelyInfo.json lively/LivelyProperties.json "$TMP/"
cp fonts-OFL.txt "$TMP/fonts/OFL.txt"
python3 -c "from PIL import Image; Image.open('promo/shots/hero-1920.png').convert('RGB').resize((640,360), Image.LANCZOS).save('$TMP/thumbnail.jpg', quality=88)"
rm -f site/downloads/tilewall-lively.zip
(cd "$TMP" && zip -q -r -X "$OLDPWD/site/downloads/tilewall-lively.zip" .)
echo "built for $SITE"; grep -n "replaced by build.sh" site/wall/core.js site/linux/tilewall.py site/install.sh
