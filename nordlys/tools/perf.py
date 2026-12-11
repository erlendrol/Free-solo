# Frame-time measurement with CPU throttling (CDP Emulation.setCPUThrottlingRate).
# usage: (python3 -m http.server 8092 in repo root) python3 nordlys/tools/perf.py [throttle=4] [graphics=modern|1992] [adaptive=1]
# Reports JS time per frame (G.frameMs) and real frame intervals (G.frameDt) while a bot plays, plus the
# resolution steps the adaptive quality took. Note: headless Chrome here rasterises on the CPU (SwiftShader),
# so the intervals are pessimistic compared with a phone/tablet GPU.
import asyncio, sys, json, os
from playwright.async_api import async_playwright
URL = 'http://localhost:' + os.environ.get('NORDLYS_PORT', '8092') + os.environ.get('NORDLYS_PATH', '/nordlys/index.html')
THR = float(sys.argv[1]) if len(sys.argv) > 1 else 4
GFX = sys.argv[2] if len(sys.argv) > 2 else 'modern'
ADAPT = (sys.argv[3] if len(sys.argv) > 3 else '1') == '1'
VIEWS = [(1280, 800, 2, 'tablet_land'), (800, 1280, 2, 'tablet_port'), (412, 915, 2.625, 'phone_port')]
if len(sys.argv) > 4: VIEWS = [v for v in VIEWS if v[3] in sys.argv[4].split(',')]

async def run(b, w, h, dpr, name):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(500)
    await page.evaluate(f"G.settings.graphics='{GFX}'; G.saveSettings(); G.resize(true);")
    if not ADAPT:
        await page.evaluate("G.watchPerf = () => {}")
    await page.evaluate("G.setScene('game',{mode:'normal'}); window.__bot = new G.Bot(G.scene.g, 0.95); window.__bi = setInterval(()=>{ if (G.sceneName==='game' && !G.scene.paused) window.__bot.update(1/60); }, 16)")
    cdp = await ctx.new_cdp_session(page)
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': THR})
    await page.wait_for_timeout(2500)
    # force some action: multiball for a busy screen
    await page.evaluate("(()=>{const g=G.scene.g; g.lockLit=true; g.locked=1; const b=g.w.balls.find(b=>b.mode==='play'); if(b){b.x=76;b.y=207;b.vx=0;b.vy=0;}})()")
    await page.wait_for_timeout(9000)
    res = await page.evaluate("""(()=>{
      const st = (a)=>{ a=a.slice().sort((x,y)=>x-y); return {avg:+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2), p50:+a[Math.floor(a.length*0.5)].toFixed(2), p95:+a[Math.floor(a.length*0.95)].toFixed(2), max:+a[a.length-1].toFixed(2)}; };
      return {js: st(G.frameMs), interval: st(G.frameDt), k: G.k, scale: G.scale, quality: G.quality, steps: G.perf.log, balls: G.scene.g.w.balls.length, mb: G.scene.g.mb, canvas: G.canvas.width+'x'+G.canvas.height, art: G.art.built.ms};
    })()""")
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    print(f"{name:12s} {GFX} x{THR}: js/frame {res['js']}  interval {res['interval']}  canvas {res['canvas']} k={res['k']}/{res['scale']} quality {res['quality']} steps {res['steps']} balls {res['balls']} mb {res['mb']} art {res['art']}ms errors {errs}")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for v in VIEWS:
            await run(b, *v)
        await b.close()
asyncio.run(main())
