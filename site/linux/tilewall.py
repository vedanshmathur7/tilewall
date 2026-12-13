#!/usr/bin/env python3
"""Tilewall for Linux: puts your Tilewall link on the desktop.

  tilewall link 'URL'          set your link (make one at the setup page)
  tilewall link 2 'URL'        a different link for your second screen (tilewall link 2 off: same as screen 1)
  tilewall mode auto|live|image
        live  = an animated window under everything (X11; covers desktop icons)
        image = a fresh picture of it set as your wallpaper every minute (works on Wayland, keeps icons)
        auto  = live on X11, image on Wayland (default)
  tilewall start | stop | restart | status
  tilewall uninstall
  tilewall screens             list your screens (screen 1 = your main one)
  tilewall snapshot out.png [WIDTHxHEIGHT]    render one picture and exit

Needs Python 3, PyGObject and WebKitGTK (gir1.2-webkit2-4.1 on Debian/Ubuntu/Mint).
"""
import json
import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

HOME = Path.home()
CONF = Path(os.environ.get('XDG_CONFIG_HOME', HOME / '.config')) / 'tilewall' / 'config.json'
STATE = Path(os.environ.get('XDG_STATE_HOME', HOME / '.local/state')) / 'tilewall'
PIDFILE = STATE / 'pid'
APPDIR = HOME / '.local/share/tilewall'
BIN = HOME / '.local/bin/tilewall'
AUTOSTART = Path(os.environ.get('XDG_CONFIG_HOME', HOME / '.config')) / 'autostart' / 'tilewall.desktop'
DEFAULT_URL = 'https://tilewall-app.vercel.app' + '/wall/'          # replaced by build.sh


def load():
    try:
        return {'url': DEFAULT_URL, 'mode': 'auto', **json.loads(CONF.read_text())}
    except Exception:
        return {'url': DEFAULT_URL, 'mode': 'auto'}


def save(cfg):
    CONF.parent.mkdir(parents=True, exist_ok=True)
    CONF.write_text(json.dumps(cfg, indent=2))
    CONF.chmod(0o600)                       # the link may hold a calendar secret


def wayland():
    return os.environ.get('XDG_SESSION_TYPE') == 'wayland' or bool(os.environ.get('WAYLAND_DISPLAY'))


def real_mode(cfg):
    m = cfg.get('mode', 'auto')
    return ('image' if wayland() else 'live') if m == 'auto' else m


def with_param(url, kv):
    return url + ('&' if '#' in url else '#') + kv


def running_pid():
    try:
        pid = int(PIDFILE.read_text())
        os.kill(pid, 0)
        return pid
    except Exception:
        return None


# ---------------- wallpaper setters (image mode) ----------------
def desktop():
    return (os.environ.get('XDG_CURRENT_DESKTOP') or os.environ.get('DESKTOP_SESSION') or '').lower()


def sh(*a):
    return subprocess.run(a, capture_output=True, text=True)


def get_wallpaper():
    d = desktop()
    if 'cinnamon' in d:
        return {'kind': 'cinnamon', 'uri': sh('gsettings', 'get', 'org.cinnamon.desktop.background', 'picture-uri').stdout.strip(),
                'opt': sh('gsettings', 'get', 'org.cinnamon.desktop.background', 'picture-options').stdout.strip()}
    if 'mate' in d:
        return {'kind': 'mate', 'file': sh('gsettings', 'get', 'org.mate.background', 'picture-filename').stdout.strip(),
                'opt': sh('gsettings', 'get', 'org.mate.background', 'picture-options').stdout.strip()}
    if 'xfce' in d:
        props = [p for p in sh('xfconf-query', '-c', 'xfce4-desktop', '-l').stdout.split() if p.endswith('last-image')]
        return {'kind': 'xfce', 'props': {p: sh('xfconf-query', '-c', 'xfce4-desktop', '-p', p).stdout.strip() for p in props}}
    if 'kde' in d or 'plasma' in d:
        return {'kind': 'kde'}
    return {'kind': 'gnome',
            'uri': sh('gsettings', 'get', 'org.gnome.desktop.background', 'picture-uri').stdout.strip(),
            'dark': sh('gsettings', 'get', 'org.gnome.desktop.background', 'picture-uri-dark').stdout.strip(),
            'opt': sh('gsettings', 'get', 'org.gnome.desktop.background', 'picture-options').stdout.strip()}


def can_span():
    """desktops where one wide picture can cover all screens"""
    d = desktop()
    return 'cinnamon' in d or 'mate' in d or ('kde' not in d and 'plasma' not in d and 'xfce' not in d
                                              and shutil.which('gsettings') and 'gnome' in sh('gsettings', 'list-schemas').stdout)


def set_wallpaper(path, span=False):
    uri = 'file://' + str(path)
    d = desktop()
    opt = 'spanned' if span else 'zoom'
    if 'cinnamon' in d:
        sh('gsettings', 'set', 'org.cinnamon.desktop.background', 'picture-options', opt)
        sh('gsettings', 'set', 'org.cinnamon.desktop.background', 'picture-uri', uri)
    elif 'mate' in d:
        sh('gsettings', 'set', 'org.mate.background', 'picture-options', opt)
        sh('gsettings', 'set', 'org.mate.background', 'picture-filename', str(path))
    elif 'xfce' in d:
        for p in [p for p in sh('xfconf-query', '-c', 'xfce4-desktop', '-l').stdout.split() if p.endswith('last-image')]:
            sh('xfconf-query', '-c', 'xfce4-desktop', '-p', p, '-s', str(path))
    elif 'kde' in d or 'plasma' in d:
        sh('plasma-apply-wallpaperimage', str(path))
    elif shutil.which('gsettings') and 'gnome' in sh('gsettings', 'list-schemas').stdout:
        sh('gsettings', 'set', 'org.gnome.desktop.background', 'picture-options', opt)
        sh('gsettings', 'set', 'org.gnome.desktop.background', 'picture-uri', uri)
        sh('gsettings', 'set', 'org.gnome.desktop.background', 'picture-uri-dark', uri)
    elif shutil.which('feh'):
        sh('feh', '--bg-fill', str(path))


def restore_wallpaper():
    f = STATE / 'previous-wallpaper.json'
    if not f.exists():
        return
    w = json.loads(f.read_text())
    strip = lambda s: s.strip("'")
    schema = {'cinnamon': 'org.cinnamon.desktop.background', 'mate': 'org.mate.background', 'gnome': 'org.gnome.desktop.background'}
    if w.get('opt') and w['kind'] in schema:
        sh('gsettings', 'set', schema[w['kind']], 'picture-options', strip(w['opt']))
    if w['kind'] == 'cinnamon' and w.get('uri'):
        sh('gsettings', 'set', 'org.cinnamon.desktop.background', 'picture-uri', strip(w['uri']))
    elif w['kind'] == 'mate' and w.get('file'):
        sh('gsettings', 'set', 'org.mate.background', 'picture-filename', strip(w['file']))
    elif w['kind'] == 'xfce':
        for p, v in w.get('props', {}).items():
            if v:
                sh('xfconf-query', '-c', 'xfce4-desktop', '-p', p, '-s', v)
    elif w['kind'] == 'gnome' and w.get('uri'):
        sh('gsettings', 'set', 'org.gnome.desktop.background', 'picture-uri', strip(w['uri']))
        if w.get('dark'):
            sh('gsettings', 'set', 'org.gnome.desktop.background', 'picture-uri-dark', strip(w['dark']))
    f.unlink()


# ---------------- the GTK side ----------------
def gtk():
    import gi
    gi.require_version('Gtk', '3.0')
    gi.require_version('Gdk', '3.0')
    for v in ('4.1', '4.0'):
        try:
            gi.require_version('WebKit2', v)
            break
        except ValueError:
            continue
    from gi.repository import Gtk, Gdk, GLib, WebKit2
    return Gtk, Gdk, GLib, WebKit2


def make_view(WebKit2, url):
    view = WebKit2.WebView()
    s = view.get_settings()
    s.set_enable_developer_extras(False)
    s.set_enable_write_console_messages_to_stdout(False)
    view.load_uri(url)
    return view


def screens(Gdk):
    """[(monitor, geometry, scale)] with your main screen first, then the rest left to right"""
    display = Gdk.Display.get_default()
    mons = [display.get_monitor(i) for i in range(display.get_n_monitors())]
    prim = display.get_primary_monitor() or (mons[0] if mons else None)
    mons.sort(key=lambda m: (m != prim, m.get_geometry().x, m.get_geometry().y))
    return [(m, m.get_geometry(), m.get_scale_factor()) for m in mons]


def url_for(cfg, n):
    """screen 1 gets 'url'; every other screen gets 'url2' if you set one"""
    return cfg.get('url2') or cfg['url'] if n > 0 else cfg['url']


def run_live(cfg):
    Gtk, Gdk, GLib, WebKit2 = gtk()
    display = Gdk.Display.get_default()
    windows = []

    def build(*_):
        for w in windows:
            w.destroy()
        windows.clear()
        for n, (_, g, _) in enumerate(screens(Gdk)):
            w = Gtk.Window(title='tilewall')
            w.set_type_hint(Gdk.WindowTypeHint.DESKTOP)
            w.set_decorated(False)
            w.set_skip_taskbar_hint(True)
            w.set_skip_pager_hint(True)
            w.set_keep_below(True)
            w.set_accept_focus(False)
            w.stick()
            w.move(g.x, g.y)
            w.set_default_size(g.width, g.height)
            w.add(make_view(WebKit2, url_for(cfg, n)))
            w.show_all()
            w.move(g.x, g.y)
            w.resize(g.width, g.height)
            windows.append(w)

    pending = []

    def later(*_):                      # monitors change in bursts: rebuild once things settle
        if not pending:
            pending.append(GLib.timeout_add(1500, lambda: (pending.clear(), build(), False)[2]))

    display.connect('monitor-added', later)
    display.connect('monitor-removed', later)
    build()
    Gtk.main()


def snapshot_loop(cfg, out=None, size=None):
    """image mode: render the page off-screen and set it as the wallpaper every minute.
    Two different links + a desktop that can span: one wide picture with each screen's own wallpaper.
    With out=, render once to that file and quit."""
    Gtk, Gdk, GLib, WebKit2 = gtk()
    parts = []                                   # (url, (w, h) in pixels, (x, y) offset in pixels)
    scr = screens(Gdk)
    if size or out:
        parts.append((cfg['url'], size or (1920, 1080), (0, 0)))
    elif cfg.get('url2') and len(scr) > 1 and can_span():
        x0, y0 = min(g.x for _, g, _ in scr), min(g.y for _, g, _ in scr)
        for n, (_, g, k) in enumerate(scr):
            parts.append((url_for(cfg, n), (g.width * k, g.height * k), ((g.x - x0) * k, (g.y - y0) * k)))
    else:
        _, g, k = scr[0]
        parts.append((cfg['url'], (g.width * k, g.height * k), (0, 0)))
    views = []
    for url, (w, h), _ in parts:
        win = Gtk.OffscreenWindow()
        win.set_default_size(w, h)
        view = make_view(WebKit2, with_param(url, 'snap=1'))
        view.set_size_request(w, h)
        win.add(view)
        win.show_all()
        views.append(view)
    STATE.mkdir(parents=True, exist_ok=True)
    flip = [0]

    def save(surfs):
        if out:
            surfs[0].write_to_png(out)
            Gtk.main_quit()
            return
        flip[0] ^= 1                          # alternate names so the desktop notices the change
        path = STATE / f'wallpaper-{flip[0]}.png'
        if len(surfs) == 1:
            surfs[0].write_to_png(str(path))
            set_wallpaper(path)
            return
        import cairo
        W = max(o[0] + sz[0] for _, sz, o in parts); H = max(o[1] + sz[1] for _, sz, o in parts)
        img = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H)
        cr = cairo.Context(img)
        cr.set_source_rgb(0.04, 0.06, 0.05); cr.paint()
        for surf, (_, _, (x, y)) in zip(surfs, parts):
            cr.set_source_surface(surf, x, y); cr.paint()
        img.write_to_png(str(path))
        set_wallpaper(path, span=True)

    def shoot():
        got = [None] * len(views)

        def done(v, res, i):
            try:
                got[i] = v.get_snapshot_finish(res)
            except Exception as e:
                print('snapshot failed:', e, file=sys.stderr)
                got[i] = False
            if all(x is not None for x in got) and all(got):
                save(got)
        for i, v in enumerate(views):
            v.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, done, i)

    def tick():
        shoot()
        GLib.timeout_add(int((60 - time.time() % 60 + 1.5) * 1000), tick)   # just after each minute
        return False

    GLib.timeout_add(6000 if out else 8000, tick)     # let fonts, weather and agenda load
    Gtk.main()


# ---------------- commands ----------------
def cmd_start(cfg, foreground=False):
    if running_pid():
        print('tilewall is already running (tilewall restart to reload).')
        return
    if not foreground:
        subprocess.Popen([sys.executable, str(Path(__file__).resolve()), 'run'], start_new_session=True,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)
        mode = real_mode(cfg)
        if not running_pid():
            print('tilewall could not start. Run "tilewall run" to see the error.')
            return
        print(f'tilewall started ({mode} mode).')
        if mode == 'live' and wayland():
            print('note: live mode needs X11; on Wayland use: tilewall mode image')
        return


def cmd_run(cfg):
    STATE.mkdir(parents=True, exist_ok=True)
    if running_pid() and running_pid() != os.getpid():
        return
    PIDFILE.write_text(str(os.getpid()))
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    mode = real_mode(cfg)
    try:
        if mode == 'image':
            prev = STATE / 'previous-wallpaper.json'
            if not prev.exists():
                prev.write_text(json.dumps(get_wallpaper()))
            snapshot_loop(cfg)
        else:
            run_live(cfg)
    finally:
        try:
            if PIDFILE.read_text() == str(os.getpid()):
                PIDFILE.unlink()
        except Exception:
            pass


def cmd_stop(restore=True):
    pid = running_pid()
    if pid:
        os.kill(pid, signal.SIGTERM)
        for _ in range(30):
            if not running_pid():
                break
            time.sleep(0.1)
        print('tilewall stopped.')
    else:
        print('tilewall is not running.')
    if restore:
        restore_wallpaper()


def write_autostart():
    AUTOSTART.parent.mkdir(parents=True, exist_ok=True)
    AUTOSTART.write_text('[Desktop Entry]\nType=Application\nName=Tilewall\nComment=Live wallpaper\n'
                         f'Exec={BIN} run\nX-GNOME-Autostart-enabled=true\nX-GNOME-Autostart-Delay=5\nNoDisplay=false\n')


def main():
    a = sys.argv[1:]
    cfg = load()
    c = a[0] if a else 'start'
    if c == 'link' and len(a) > 2 and a[1] == '2':
        if a[2] in ('off', 'none', '-'):
            cfg.pop('url2', None)
        elif a[2].startswith(('https://', 'http://')):
            cfg['url2'] = a[2]
        else:
            sys.exit('that does not look like a link (it should start with https://)')
        save(cfg)
        print('second screen: ' + ('same as screen 1.' if 'url2' not in cfg else 'link saved.'))
        if running_pid():
            cmd_stop(restore=False)
            cmd_start(cfg)
    elif c == 'link' and len(a) > 1:
        if not a[1].startswith(('https://', 'http://')):
            sys.exit('that does not look like a link (it should start with https://)')
        cfg['url'] = a[1]
        save(cfg)
        print('link saved.')
        if running_pid():
            cmd_stop(restore=False)
            cmd_start(cfg)
    elif c == 'mode' and len(a) > 1 and a[1] in ('auto', 'live', 'image'):
        was = running_pid()
        if was:
            cmd_stop()
        cfg['mode'] = a[1]
        save(cfg)
        print(f'mode: {a[1]} ({real_mode(cfg)} here).')
        if was:
            cmd_start(cfg)
    elif c == 'start':
        cmd_start(cfg)
    elif c == 'run':
        cmd_run(cfg)
    elif c == 'stop':
        cmd_stop()
    elif c == 'restart':
        cmd_stop(restore=False)
        cmd_start(cfg)
    elif c == 'status':
        pid = running_pid()
        short = lambda u: u[:60] + ('…' if len(u) > 60 else '')
        print(f"{'running' if pid else 'stopped'} · mode {cfg['mode']} ({real_mode(cfg)}) · link {short(cfg['url'])}")
        if cfg.get('url2'):
            print(f"second screen · link {short(cfg['url2'])}")
    elif c == 'screens':
        Gtk, Gdk, GLib, WebKit2 = gtk()
        for n, (m, g, k) in enumerate(screens(Gdk)):
            name = (m.get_model() or 'screen').strip()
            print(f"screen {n + 1}: {name} {g.width * k}x{g.height * k}{' (main)' if n == 0 else ''} · {'link 2' if n and cfg.get('url2') else 'link 1'}")
        if cfg.get('url2') and real_mode(cfg) == 'image' and not can_span():
            print('note: on this desktop image mode shows link 1 on every screen.')
    elif c == 'autostart':
        write_autostart()
    elif c == 'snapshot' and len(a) > 1:
        size = tuple(int(x) for x in a[2].split('x')) if len(a) > 2 else (1920, 1080)
        snapshot_loop(cfg, out=a[1], size=size)
        print(a[1])
    elif c == 'uninstall':
        cmd_stop()
        for p in (AUTOSTART, BIN, CONF):
            p.unlink(missing_ok=True)
        shutil.rmtree(APPDIR, ignore_errors=True)
        shutil.rmtree(STATE, ignore_errors=True)
        print('tilewall removed. (WebKitGTK stays installed; other apps use it too.)')
    else:
        print(__doc__)


if __name__ == '__main__':
    main()
