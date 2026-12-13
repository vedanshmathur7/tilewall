#!/usr/bin/env bash
# Tilewall for Linux.
#   curl -fsSL https://tilewall-app.vercel.app/install.sh | bash -s -- 'YOUR-LINK' ['SECOND-SCREEN-LINK']
# What it does (all in your home folder, no root, except the optional WebKitGTK install):
#   ~/.local/share/tilewall/tilewall.py   the app
#   ~/.local/bin/tilewall                 the command
#   ~/.config/tilewall/config.json        your link + mode
#   ~/.config/autostart/tilewall.desktop  start at login
# Remove everything with: tilewall uninstall
set -euo pipefail
SITE="${TILEWALL_SITE:-https://tilewall-app.vercel.app}"      # replaced by build.sh
LINK="${1:-$SITE/wall/}"
LINK2="${2:-}"
G=$'\e[38;2;118;185;0m'; D=$'\e[2m'; R=$'\e[0m'
say() { printf '%s▌%s %s\n' "$G" "$R" "$*"; }
ask() { local a; if [ -r /dev/tty ]; then read -r -p "$1 [Y/n] " a </dev/tty || a=n; else a=n; fi; [[ -z "$a" || "$a" =~ ^[Yy] ]]; }

say "tilewall installer"
command -v python3 >/dev/null || { echo "python3 is missing. Install it with your package manager, then run this again."; exit 1; }

have_webkit() {
  python3 - <<'PY' 2>/dev/null
import gi
gi.require_version('Gtk', '3.0')
for v in ('4.1', '4.0'):
    try:
        gi.require_version('WebKit2', v); break
    except ValueError: pass
else: raise SystemExit(1)
from gi.repository import Gtk, WebKit2
PY
}

if ! have_webkit; then
  if command -v apt-get >/dev/null; then
    if apt-cache show gir1.2-webkit2-4.1 >/dev/null 2>&1; then PKG="python3-gi gir1.2-webkit2-4.1"; else PKG="python3-gi gir1.2-webkit2-4.0"; fi
    CMD="sudo apt-get install -y $PKG"
  elif command -v dnf >/dev/null; then CMD="sudo dnf install -y python3-gobject webkit2gtk4.1"
  elif command -v pacman >/dev/null; then CMD="sudo pacman -S --needed --noconfirm python-gobject webkit2gtk-4.1"
  elif command -v zypper >/dev/null; then CMD="sudo zypper install -y python3-gobject typelib-1_0-WebKit2-4_1"
  else echo "Please install PyGObject + WebKitGTK (webkit2gtk 4.1) with your package manager, then run this again."; exit 1; fi
  say "tilewall needs WebKitGTK (a small web engine). Command:"
  echo "    $CMD"
  if ask "Run it now? (asks for your password)"; then $CMD; else echo "Run it yourself, then this installer again."; exit 1; fi
  have_webkit || { echo "WebKitGTK still not found. Tell us your distro on GitHub."; exit 1; }
fi

mkdir -p "$HOME/.local/share/tilewall" "$HOME/.local/bin"
curl -fsSL "$SITE/linux/tilewall.py" -o "$HOME/.local/share/tilewall/tilewall.py"
chmod +x "$HOME/.local/share/tilewall/tilewall.py"
ln -sf "$HOME/.local/share/tilewall/tilewall.py" "$HOME/.local/bin/tilewall"
T="$HOME/.local/bin/tilewall"

"$T" stop >/dev/null 2>&1 || true
"$T" link "$LINK" >/dev/null
if [ -n "$LINK2" ]; then "$T" link 2 "$LINK2" >/dev/null; else "$T" link 2 off >/dev/null; fi
"$T" autostart
"$T" start

echo
if [ "${XDG_SESSION_TYPE:-}" = "wayland" ]; then
  say "Wayland: your wallpaper image refreshes every minute (first one in ~10 s). Desktop icons stay."
else
  say "X11: running live. It sits over desktop icons; prefer icons? ${D}tilewall mode image${R}"
fi
[ -n "$LINK2" ] && say "two screens: link 1 on your main screen, link 2 on the other one. ${D}tilewall screens${R}"
say "starts by itself at login."
echo "  ${D}change link:${R} tilewall link 'NEW-LINK'   ${D}stop:${R} tilewall stop   ${D}remove:${R} tilewall uninstall"
case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo "  ${D}(open a new terminal for the 'tilewall' command, or use $T)${R}";; esac
