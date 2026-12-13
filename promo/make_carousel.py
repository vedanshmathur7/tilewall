"""LinkedIn carousel: promo/out/tilewall-carousel.pdf (+ PNGs). Needs the dev server on :5177.
python3 promo/make_carousel.py [site]"""
import sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
OUT = Path(__file__).resolve().parent / 'out'; OUT.mkdir(exist_ok=True)
site = sys.argv[1] if len(sys.argv) > 1 else 'tilewall-app.vercel.app'
paths = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    pg = b.new_page(viewport={'width': 1080, 'height': 1400}, device_scale_factor=1)
    pg.goto(f'http://localhost:5177/promo/carousel.html?site={site}'); pg.wait_for_timeout(3500)
    for i, el in enumerate(pg.query_selector_all('section.s'), 1):
        path = OUT / f'carousel-{i}.png'; el.screenshot(path=str(path)); paths.append(path)
    b.close()
ims = [Image.open(x).convert('RGB') for x in paths]
ims[0].save(OUT / 'tilewall-carousel.pdf', save_all=True, append_images=ims[1:], resolution=72)
sheet = Image.new('RGB', (270 * 4, 338 * 2), (0, 0, 0))
for i, im in enumerate(ims): sheet.paste(im.resize((270, 338), Image.LANCZOS), ((i % 4) * 270, (i // 4) * 338))
sheet.save(OUT / 'carousel-sheet.png')
print('ok', OUT / 'tilewall-carousel.pdf')
