# The calendar picture (560x420 webp) from a real frame: the jumper in flight over the hill under the aurora,
# with the logo. usage: (python3 -m http.server $L5_PORT in repo root, default 8108)
#   python3 luke5/tools/thumb.py [out=kalender/img/luke5.webp] [ev=hopp] [t=2.0] [seed=4]
import asyncio, sys, os
from playwright.async_api import async_playwright
from PIL import Image
PORT = os.environ.get('L5_PORT', '8108')
OUT = sys.argv[1] if len(sys.argv) > 1 else 'kalender/img/luke5.webp'
EV = sys.argv[2] if len(sys.argv) > 2 else 'hopp'
T = sys.argv[3] if len(sys.argv) > 3 else '2.0'
SEED = sys.argv[4] if len(sys.argv) > 4 else '4'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 800, 'height': 600}, device_scale_factor=2)
        await pg.goto(f'http://127.0.0.1:{PORT}/luke5/index.html?scene=view&ev={EV}&t={T}&seed={SEED}&demo=1&freeze=1&nohud=1&logo=0.9&logoy=0.8&zoom=' + os.environ.get('L5_ZOOM', '1.7'))
        await pg.wait_for_timeout(600)
        await pg.evaluate("G.settings.quality='high'; G.applyQuality(true); G.watchPerf=()=>{}")
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/tmp/l5_thumb_full.png')
        await b.close()
    im = Image.open('/tmp/l5_thumb_full.png').convert('RGB').resize((560, 420), Image.LANCZOS)
    im.save(OUT, 'WEBP', quality=88, method=6)
    im.save('/tmp/l5_thumb.png')
    print('wrote', OUT, os.path.getsize(OUT), 'bytes')
asyncio.run(main())
