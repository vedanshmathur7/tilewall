"""Hi-res stills of every theme at 10:08 (sample weather), plus crops for the carousel. Needs the dev server.
python3 promo/gen_shots.py  ->  promo/shots/th-<theme>.png, th-<theme>-<crop>.png"""
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
OUT = Path(__file__).resolve().parent / 'shots'; OUT.mkdir(exist_ok=True)
AT = '2026-12-14T10:08:41'
SHOTS = {   # theme: extra params, {crop name: (x, y, w, h) in 1920x1080 design px}
    'gemm': ('', {'matrix': (20, 60, 1000, 980), 'clock': (1010, 46, 900, 900)}),
    'attn': ('', {'map': (30, 60, 860, 980), 'arcs': (900, 560, 980, 480)}),
    'die': ('', {'clk': (1150, 96, 670, 820), 'macros': (100, 96, 1010, 820)}),
    'descent': ('', {'terrain': (160, 380, 1600, 700), 'loss': (1380, 60, 520, 560)}),
    'die-clock': ('&view=clock&ag=0&tk=0', {}),
}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    pg = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=2)
    for name, (extra, crops) in SHOTS.items():
        th = name.split('-')[0]
        pg.goto(f'http://127.0.0.1:5177/wall/?at={AT}#demo=1&wxfake=1&city=bengaluru&theme={th}{extra}&snap=1')
        pg.wait_for_timeout(3500)
        full = OUT / f'th-{name}.png'; pg.screenshot(path=str(full))
        im = Image.open(full)
        im.resize((1920, 1080), Image.LANCZOS).save(OUT / f'th-{name}-1920.png')
        for c, (x, y, w, h) in crops.items():
            im.crop((2 * x, 2 * y, 2 * (x + w), 2 * (y + h))).save(OUT / f'th-{name}-{c}.png')
        print('ok', name)
    b.close()
