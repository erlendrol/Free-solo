# Frame time while a bot drives (trip, leg 1 with traffic), with CPU throttling via CDP.
# usage: (python3 -m http.server $L4_PORT in repo root, default 8107) python3 luke4/tools/perf.py [throttle=4] [mode=fixed|auto|cpu] [views...]
# mode cpu: the canvases are shrunk to a few pixels so rasterisation drops out and what is left is JavaScript +
# WebGL command cost per frame (what a tablet's CPU pays when its GPU does the pixels).
# Env: L4_Q=high|medium|low (GRAPHICS for 'fixed'), L4_LEG=oslo|dovre|... (where the bot drives).
# Note: WebGL here runs on SwiftShader/llvmpipe (pixels on the CPU), so frame intervals at full size are pessimistic.
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L4_PORT', '8107')
THR = float(sys.argv[1]) if len(sys.argv) > 1 else 4
MODE = sys.argv[2] if len(sys.argv) > 2 else 'fixed'
ALL = {'tablet_land': (1280, 800, 2), 'tablet_port': (800, 1280, 2), 'phone_land': (915, 412, 2.625), 'phone_port': (412, 915, 2.625)}
PICK = sys.argv[3:] or list(ALL)
LEG = os.environ.get('L4_LEG', 'oslo')
async def run(b, name):
    w, h, dpr = ALL[name]
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True)
    await ctx.add_init_script("(() => { const raf = window.requestAnimationFrame.bind(window); let last = 0; window.__iv = []; window.requestAnimationFrame = (cb) => raf((ts) => { if (last) { window.__iv.push(ts - last); if (window.__iv.length > 600) window.__iv.shift(); } last = ts; cb(ts); }); })();")
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto(f'http://127.0.0.1:{PORT}/luke4/index.html?fresh=1')
    await page.wait_for_timeout(1000)
    q = os.environ.get('L4_Q', 'high')
    await page.evaluate("q => { G.settings.quality = q; G.applyQuality(true); }", 'auto' if MODE == 'auto' else q)
    if MODE != 'auto': await page.evaluate("G.watchPerf = () => {}")
    if MODE == 'cpu': await page.evaluate("G.MAX_PX = 2e4; G.resize(true)")
    await page.evaluate("leg => { G.setScene('drive', {mode:'free', leg}); const d=G.scene.d; d.count=0.01; window.__bot=new G.Bot(d,{skill:'good'}); window.__bi=setInterval(()=>{ if (G.sceneName==='drive') window.__bot.update(1/60); }, 16); }", LEG)
    await page.wait_for_timeout(1500)
    cdp = await ctx.new_cdp_session(page)
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': THR})
    await page.evaluate("G.frameMs.length=0; window.__iv.length=0")
    await page.wait_for_timeout(8000)
    res = await page.evaluate("""(()=>{
      const st = (a)=>{ a=a.slice().sort((x,y)=>x-y); return {p50:+a[Math.floor(a.length*0.5)].toFixed(2), p95:+a[Math.floor(a.length*0.95)].toFixed(2)}; };
      const i = window.__iv.slice(-400);
      return {js: st(G.frameMs), interval: st(i), canvas: G.glCanvas.width+'x'+G.glCanvas.height, q: G.q().id, quads: G.gl.frameQuads, draws: G.gl.draws, steps: G.perf.log, z: Math.round(G.scene.d.p.z), parts: G.render.parts.length};
    })()""")
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    print(f"{name:12s} x{THR} {MODE}: js/frame p50 {res['js']['p50']} p95 {res['js']['p95']} ms | interval p50 {res['interval']['p50']} p95 {res['interval']['p95']} ms | {res['canvas']} {res['q']} | {res['quads']} quads in {res['draws']} draws | steps {res['steps']} errors {errs[:2]}")
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for v in PICK: await run(b, v)
        await b.close()
asyncio.run(main())
