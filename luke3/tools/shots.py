# Screenshots for looking at the art: title, a bot riding, a few forced situations.
# usage: (python3 -m http.server $L3_PORT in repo root, default 8103) python3 luke3/tools/shots.py [outdir] [WxH@dpr ...]
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L3_PORT', '8103')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l3'
os.makedirs(OUT, exist_ok=True)
VIEWS = sys.argv[2:] or ['1280x800@2']
URL = f'http://127.0.0.1:{PORT}' + os.environ.get('L3_ROOT', '') + '/luke3/index.html'

async def run(b, spec):
    wh, dpr = spec.split('@')
    w, h = map(int, wh.split('x'))
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=float(dpr), has_touch=True, is_mobile=True)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(2500)
    name = f'{w}x{h}'
    await page.screenshot(path=f'{OUT}/{name}_title.png')
    await page.evaluate("G.setScene('game',{seed:12345}); window.__bot=new G.Bot(G.scene.world,{flips:true}); window.__bi=setInterval(()=>{ if(G.sceneName==='game'&&!G.scene.paused) window.__bot.update(1/60); },16)")
    for i, t in enumerate([1500, 2500, 3000, 3000, 3000]):
        await page.wait_for_timeout(t)
        await page.screenshot(path=f'{OUT}/{name}_play{i}.png')
    print(spec, 'errors', errs[:5])
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for v in VIEWS:
            await run(b, v)
        await b.close()
asyncio.run(main())
