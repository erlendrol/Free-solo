# The calendar picture (560x420 webp) from a real frame: Dovrefjell under the aurora with the logo.
# usage: (python3 -m http.server $L4_PORT in repo root, default 8107) python3 luke4/tools/thumb.py [out=kalender/img/luke4.webp] [leg] [at] [car]
import asyncio, sys, os
from playwright.async_api import async_playwright
from PIL import Image
PORT = os.environ.get('L4_PORT', '8107')
OUT = sys.argv[1] if len(sys.argv) > 1 else 'kalender/img/luke4.webp'
LEG = sys.argv[2] if len(sys.argv) > 2 else 'dovre'
AT = sys.argv[3] if len(sys.argv) > 3 else '0.3'
CAR = sys.argv[4] if len(sys.argv) > 4 else 'jerv'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 800, 'height': 600}, device_scale_factor=2)
        await pg.goto(f'http://127.0.0.1:{PORT}/luke4/index.html?scene=view&leg={LEG}&at={AT}&v=160&frozen=1&car={CAR}&logo=0.8&seed=4')
        await pg.wait_for_timeout(800)
        await pg.evaluate("G.settings.quality='high'; G.applyQuality(true); G.watchPerf=()=>{}")
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/tmp/l4_thumb_full.png')
        await b.close()
    im = Image.open('/tmp/l4_thumb_full.png').convert('RGB').resize((560, 420), Image.LANCZOS)
    im.save(OUT, 'WEBP', quality=88, method=6)
    im.save('/tmp/l4_thumb.png')
    print('wrote', OUT, os.path.getsize(OUT), 'bytes')
asyncio.run(main())
