"""Theme thumbnails for the setup page (site/assets/theme-<name>.png). Needs the dev server on :5177.
python3 promo/gen_themes.py [names...]"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
OUT = Path(__file__).resolve().parent.parent / 'site' / 'assets'
names = sys.argv[1:] or ['gemm', 'attn', 'die', 'descent']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    pg = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=0.5)
    for n in names:
        pg.goto(f'http://localhost:5177/wall/?at=2026-12-14T10:08:20#demo=1&city=bengaluru&theme={n}')
        pg.wait_for_timeout(4500)
        pg.screenshot(path=str(OUT / f'theme-{n}.png'))
        print('ok', n)
    b.close()
