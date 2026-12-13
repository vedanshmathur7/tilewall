"""Render the site's feature images + og image from the live page (demo data). Needs dev server on :5177.
python3 promo/gen_assets.py"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
OUT = Path(__file__).resolve().parent.parent / 'site' / 'assets'
SHOTS = Path(__file__).resolve().parent / 'shots'; SHOTS.mkdir(exist_ok=True)
BASE = 'http://localhost:5177/wall/?at=2026-12-14T10:08:20#demo=1&city=bengaluru'
BG = (11, 15, 12)

def render(pg, frag, name, w=1920, h=1080, wait=4500):
    pg.set_viewport_size({'width': w, 'height': h})
    pg.goto(BASE + frag); pg.wait_for_timeout(wait)
    p = SHOTS / f'{name}.png'; pg.screenshot(path=str(p)); return Image.open(p).convert('RGB')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    pg = b.new_page(device_scale_factor=2)
    full = render(pg, '', 'full')                      # 3840x2160
    s = 2
    crop = lambda im, x0, y0, x1, y1: im.crop((x0 * s, y0 * s, x1 * s, y1 * s))
    crop(full, 56, 330, 1036, 881).resize((1280, 720), Image.LANCZOS).save(OUT / 'feat-matrix.png', optimize=True)
    render(pg, '&view=clock', 'clock', 1600, 900).resize((1280, 720), Image.LANCZOS).save(OUT / 'feat-clock.png', optimize=True)
    # agenda (top-left) + tasks (bottom) side by side
    ag, tk = crop(full, 66, 62, 352, 300), crop(full, 616, 896, 1020, 1024)
    card = Image.new('RGB', (1280 * 2, 720 * 2), BG)
    k = 1.75
    ag = ag.resize((int(ag.width * k), int(ag.height * k)), Image.LANCZOS)
    tk = tk.resize((int(tk.width * k), int(tk.height * k)), Image.LANCZOS)
    card.paste(ag, (150, (card.height - ag.height) // 2 - 40))
    card.paste(tk, (card.width - tk.width - 140, (card.height - tk.height) // 2 - 40))
    card.resize((1280, 720), Image.LANCZOS).save(OUT / 'feat-agenda.png', optimize=True)
    pg2 = b.new_page(device_scale_factor=1)
    tiles = [render(pg2, f'&accent={c}', f'acc-{c}', wait=3500) for c in ('00b4ff', 'ffb000', 'ff4fd8', 'e6eae4')]
    grid = Image.new('RGB', (1920, 1080), BG)
    for i, im in enumerate(tiles):
        grid.paste(im.resize((952, 535), Image.LANCZOS), ((i % 2) * 968, (i // 2) * 545))
    grid.resize((1280, 720), Image.LANCZOS).save(OUT / 'feat-colors.png', optimize=True)
    full.resize((1200, 675), Image.LANCZOS).crop((0, 22, 1200, 652)).save(OUT / 'og.png', optimize=True)
    full.resize((1920, 1080), Image.LANCZOS).save(SHOTS / 'hero-1920.png', optimize=True)
    b.close()
print('ok', sorted(x.name for x in OUT.iterdir()))
