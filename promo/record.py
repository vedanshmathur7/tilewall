"""Record promo.html (1080x1350) to an mp4 via Chrome's screencast. Needs the dev server on :5177.
python3 promo/record.py [site-shown-at-the-end]  ->  promo/out/tilewall-linkedin.mp4"""
import base64
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
OUT = HERE / 'out'
FR = OUT / 'frames'
SITE = sys.argv[1] if len(sys.argv) > 1 else 'tilewall-app.vercel.app'
FPS = 30

for f in FR.glob('*.jpg'):
    f.unlink()
FR.mkdir(parents=True, exist_ok=True)
frames = []          # (timestamp, path)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
                          args=['--enable-gpu-rasterization', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1080, 'height': 1350}, device_scale_factor=1.5)
    # real time (so the live weather matches), seconds set so the minute flips during the clock scene
    at = datetime.now().replace(second=44).strftime('%Y-%m-%dT%H:%M:%S')
    pg.goto(f'http://localhost:5177/promo/promo.html?site={SITE}&at={at}')
    pg.wait_for_timeout(5000)                         # fonts, weather, first frames
    cdp = pg.context.new_cdp_session(pg)

    def on_frame(ev):
        n = len(frames)
        path = FR / f'{n:05d}.jpg'
        path.write_bytes(base64.b64decode(ev['data']))
        frames.append((ev['metadata']['timestamp'], path))
        cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']})

    cdp.on('Page.screencastFrame', on_frame)
    cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 1080, 'maxHeight': 1350, 'everyNthFrame': 1})
    pg.evaluate('start()')
    t0 = time.time()
    while not pg.evaluate('!!window.__done') and time.time() - t0 < 60:
        pg.wait_for_timeout(200)
    cdp.send('Page.stopScreencast')
    b.close()

# constant-rate video: for every 1/FPS step, repeat the latest frame
ts0 = frames[0][0]
dur = frames[-1][0] - ts0
lst = OUT / 'frames.txt'
lines, j = [], 0
for k in range(int(dur * FPS)):
    t = ts0 + k / FPS
    while j + 1 < len(frames) and frames[j + 1][0] <= t:
        j += 1
    lines.append(f"file '{frames[j][1]}'\nduration {1 / FPS:.6f}")
lst.write_text('\n'.join(lines) + f"\nfile '{frames[j][1]}'\n")
out = OUT / 'tilewall-linkedin.mp4'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(lst),
                '-vf', 'scale=1080:1350:flags=lanczos,format=yuv420p', '-r', str(FPS),
                '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', str(out)], check=True)
print(f'{len(frames)} frames over {dur:.1f}s ({len(frames) / dur:.1f} fps captured) -> {out}')
