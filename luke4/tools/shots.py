# Contact sheet of looks: every leg at a few places (frozen view with traffic), plus a few HUD/menu shots.
# usage: (python3 -m http.server $L4_PORT in repo root, default 8107) python3 luke4/tools/shots.py [outdir] [WxH@dpr]
import asyncio, sys, os
from playwright.async_api import async_playwright
from PIL import Image
PORT = os.environ.get('L4_PORT', '8107')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l4_shots'
VIEW = sys.argv[2] if len(sys.argv) > 2 else '1280x800@1'
os.makedirs(OUT, exist_ok=True)
w, rest = VIEW.split('x'); h, dpr = rest.split('@'); w, h, dpr = int(w), int(h), float(dpr)
SPOTS = [('oslo', 0.01), ('oslo', 0.2), ('oslo', 0.38), ('oslo', 0.67), ('mjosa', 0.2), ('mjosa', 0.57), ('mjosa', 0.88), ('gudbrandsdal', 0.25),
         ('gudbrandsdal', 0.37), ('gudbrandsdal', 0.59), ('dovre', 0.17), ('dovre', 0.47), ('dovre', 0.6), ('glomma', 0.19), ('glomma', 0.5),
         ('osterdal', 0.28), ('osterdal', 0.6), ('kvikne', 0.38), ('kvikne', 0.6), ('trondheim', 0.25), ('trondheim', 0.68), ('trondheim', 0.8), ('trondheim', 0.93), ('trondheim', 1.0)]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=dpr)
        files = []
        for i, (leg, at) in enumerate(SPOTS):
            car = ['jerv', 'falk', 'orn', 'stille'][i % 4]
            await pg.goto(f'http://127.0.0.1:{PORT}/luke4/index.html?scene=view&leg={leg}&at={at}&v=150&frozen=1&car={car}&seed={i}')
            await pg.wait_for_timeout(700)
            f = f'{OUT}/{i:02d}_{leg}_{at}.png'
            await pg.screenshot(path=f)
            files.append(f)
        await b.close()
    ims = [Image.open(f).resize((480, int(480 * h / w))) for f in files]
    cols = 4; rows = (len(ims) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * 480, rows * ims[0].height))
    for k, im in enumerate(ims): sheet.paste(im, ((k % cols) * 480, (k // cols) * im.height))
    sheet.save(f'{OUT}/sheet.png')
    print('sheet', f'{OUT}/sheet.png')
asyncio.run(main())
