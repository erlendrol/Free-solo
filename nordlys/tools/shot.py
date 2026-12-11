# Quick screenshot helper: python3 tools/shot.py WxH[,touch] out.png [js-to-run-after-load] [wait-ms]
import asyncio, sys, os
from playwright.async_api import async_playwright
async def main():
    size, out = sys.argv[1], sys.argv[2]
    js = sys.argv[3] if len(sys.argv) > 3 else ''
    wait = int(sys.argv[4]) if len(sys.argv) > 4 else 800
    parts = size.split(',')
    w, h = map(int, parts[0].split('x'))
    dpr = float(parts[2]) if len(parts) > 2 else 1
    touch = len(parts) > 1 and parts[1] == 'touch'
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch)
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        await page.goto('http://localhost:' + os.environ.get('NORDLYS_PORT', '8092') + '/nordlys/index.html')
        await page.wait_for_timeout(600)
        if js:
            r = await page.evaluate(js)
            if r is not None: print('js:', r)
        await page.wait_for_timeout(wait)
        await page.screenshot(path=out)
        print('G:', await page.evaluate("({W:G.W,H:G.H,scale:G.scale,portrait:G.portrait,scene:G.sceneName})"))
        print('errors:', errs)
        await b.close()
asyncio.run(main())
