"""Frame-exact render of promo/film.html. Needs the dev server (node dev/server.js, :5177).
   python3 promo/render.py [W H] [--from S --to S] [--fps 60] [--dsf 2] [--site tilewall-app.vercel.app]
A virtual clock (vt.js) drives every page and iframe: each frame advances it by 1/fps, then captures."""
import argparse, base64, os, shutil, subprocess, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('w', nargs='?', type=int, default=1080); ap.add_argument('h', nargs='?', type=int, default=1350)
ap.add_argument('--from', dest='t0', type=float, default=0); ap.add_argument('--to', dest='t1', type=float, default=46)
ap.add_argument('--fps', type=int, default=60); ap.add_argument('--dsf', type=float, default=2)
ap.add_argument('--site', default='tilewall-app.vercel.app'); ap.add_argument('--out', default=None)
a = ap.parse_args()
HERE = Path(__file__).resolve().parent
FR = HERE / 'out' / f'frames-{a.w}x{a.h}'; shutil.rmtree(FR, ignore_errors=True); FR.mkdir(parents=True)
out = Path(a.out) if a.out else HERE / 'out' / f'tilewall-{a.w}x{a.h}.mp4'
epoch = "Date.parse('2026-12-14T10:08:50')"     # the minute flips 10s in, during the GEMM clock shot

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
                          args=['--disable-background-timer-throttling', '--disable-renderer-backgrounding'])
    ctx = b.new_context(viewport={'width': a.w, 'height': a.h}, device_scale_factor=a.dsf)
    ctx.add_init_script(f'window.__VT_EPOCH__ = {epoch};')
    ctx.add_init_script(path=str(HERE / 'vt.js'))
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:5177/promo/film.html?w={a.w}&h={a.h}&site={a.site}')
    # real time for loading (fonts, 9 iframes); the virtual clock stands still meanwhile
    for _ in range(60):
        time.sleep(0.25)
        if pg.evaluate('window.__ready === true') and pg.evaluate("[...document.querySelectorAll('iframe')].every(f => f.contentWindow && f.contentWindow.document.readyState === 'complete')"):
            break
    time.sleep(2.0)
    pg.evaluate('__VT.advance(20)'); time.sleep(1.0)                 # let every wallpaper boot (fonts → start)
    cdp = ctx.new_cdp_session(pg)
    step = 1000 / a.fps
    if a.t0 > 0:                                                      # fast-forward without capturing
        n = int(a.t0 * a.fps)
        for _ in range(n): pg.evaluate(f'__VT.advance({step})')
    n = int(round((a.t1 - a.t0) * a.fps)); t_start = time.time()
    for i in range(n):
        pg.evaluate(f'__VT.advance({step})')
        shot = cdp.send('Page.captureScreenshot', {'format': 'jpeg', 'quality': 93})
        (FR / f'{i:05d}.jpg').write_bytes(base64.b64decode(shot['data']))
        if i % 120 == 0:
            el = time.time() - t_start
            print(f'frame {i}/{n}  {el:.0f}s elapsed  ~{el / max(1, i) * (n - i):.0f}s left', flush=True)
    print('errors:', errs[:5] or 'none')
    b.close()

score = HERE / 'out' / 'score.wav'
if not score.exists(): subprocess.run(['python3', str(HERE / 'music.py')], check=True)
audio = ['-ss', str(a.t0), '-i', str(score)]
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(a.fps), '-i', str(FR / '%05d.jpg'), *audio,
                '-vf', f'scale={a.w}:{a.h}:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
                '-pix_fmt', 'yuv420p', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
                '-shortest', '-movflags', '+faststart', str(out)], check=True)
shutil.rmtree(FR, ignore_errors=True)
print('wrote', out)
