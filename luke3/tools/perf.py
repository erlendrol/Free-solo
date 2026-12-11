# Frame-time measurement with CPU throttling (CDP Emulation.setCPUThrottlingRate) while a bot rides.
# usage: (python3 -m http.server $L3_PORT in repo root, default 8103) python3 luke3/tools/perf.py [throttle=4] [adaptive=1|0|cpu] [views...]
# adaptive=cpu: shrinks the canvas to a few pixels so CPU rasterisation drops out and what is left is the
# JavaScript + canvas command cost per frame (what a phone/tablet CPU pays when the GPU does the raster).
# Reports JS time per frame (G.frameMs) and real frame intervals (G.frameDt) plus adaptive quality steps.
# Note: headless Chrome here rasterises the canvas on the CPU, so intervals are pessimistic vs a tablet GPU.
# Env: L3_Q=auto|high|medium|low picks the GRAPHICS setting; L3_ROOT=/path serves another copy (before/after);
# L3_GPU=1 uses SwiftShader with an accelerated canvas (the GPU code path; absolute times are meaningless).
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L3_PORT', '8103')
URL = f'http://127.0.0.1:{PORT}' + os.environ.get('L3_ROOT', '') + '/luke3/index.html'
THR = float(sys.argv[1]) if len(sys.argv) > 1 else 4
MODE = sys.argv[2] if len(sys.argv) > 2 else '1'
ADAPT = MODE == '1'
ALL = {'tablet_land': (1280, 800, 2), 'tablet_port': (800, 1280, 2), 'phone_land': (915, 412, 2.625), 'phone_port': (412, 915, 2.625)}
PICK = sys.argv[3:] or list(ALL)

async def run(b, name):
    w, h, dpr = ALL[name]
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True)
    # real frame intervals, measured outside the game (the same for any version)
    await ctx.add_init_script("(() => { const raf = window.requestAnimationFrame.bind(window); let last = 0; window.__iv = []; window.requestAnimationFrame = (cb) => raf((ts) => { if (last) { window.__iv.push(ts - last); if (window.__iv.length > 600) window.__iv.shift(); } last = ts; cb(ts); }); })();")
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(600)
    if os.environ.get('L3_Q'):
        await page.evaluate("q => { G.settings.quality = q; if (G.applyQuality) G.applyQuality(true); else { G.quality = 0; G.resize(true); } }", os.environ['L3_Q'])
    if not ADAPT:
        await page.evaluate("G.watchPerf = () => {}")
    if MODE == 'cpu':
        await page.evaluate("G.MAX_PX = 2e4; G.resize(true)")
    await page.evaluate("G.setScene('game',{seed:2024}); G.progress.d.howto=true; G.scene.tut=null; window.__bot=new G.Bot(G.scene.world,{flips:true}); window.__bi=setInterval(()=>{ if (G.sceneName==='game' && G.scene.state==='play') window.__bot.update(1/60); }, 16)")
    cdp = await ctx.new_cdp_session(page)
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': THR})
    await page.wait_for_timeout(9000)
    res = await page.evaluate("""(()=>{
      const st = (a)=>{ a=a.slice().sort((x,y)=>x-y); return {avg:+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2), p50:+a[Math.floor(a.length*0.5)].toFixed(2), p95:+a[Math.floor(a.length*0.95)].toFixed(2)}; };
      const i = window.__iv.slice(-Math.min(window.__iv.length, 400)), slow = i.filter(v => v > 25).length;
      return {js: st(G.frameMs), interval: st(i), slow25: Math.round(100 * slow / i.length) + '%', canvas: G.canvas.width+'x'+G.canvas.height, rs:+G.rs.toFixed(2), quality: G.QSTEPS ? G.QSTEPS[G.quality].id : G.quality, steps: G.perf.log, dist: Math.round(G.scene.world.r.x)};
    })()""")
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    print(f"{name:12s} x{THR}: js/frame {res['js']}  interval {res['interval']} >25ms {res['slow25']}  canvas {res['canvas']} rs {res['rs']} quality {res['quality']} steps {res['steps']} dist {res['dist']} errors {errs}")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        if os.environ.get('L3_GPU'):
            # Chromium with SwiftShader and an accelerated canvas (Skia Ganesh, as on a tablet); slow, so compare only
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', env=dict(os.environ, CHROMIUM_FULL_AS_SHIPPED='1'),
                args=['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        else:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for v in PICK:
            await run(b, v)
        await b.close()
asyncio.run(main())
