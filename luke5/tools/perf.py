# Frame-time measurement per event with CPU throttling (CDP Emulation.setCPUThrottlingRate) while bots play.
# usage: (python3 -m http.server $L5_PORT in repo root, default 8108) python3 luke5/tools/perf.py [throttle=4] [mode=1|0|cpu] [views...]
# mode 1 = AUTO quality adapts, 0 = fixed quality (L5_Q), cpu = canvas shrunk to a few pixels so CPU rasterisation
# drops out and what is left is JavaScript + canvas commands (what the tablet's CPU pays when its GPU rasterises).
# Env: L5_Q=auto|high|medium|low, L5_EV=hopp,skoyter,skiskyting,slalam,title, L5_GPU=1 (SwiftShader with an
# accelerated canvas = the GPU code path; absolute times are meaningless there, compare only).
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L5_PORT', '8108')
URL = f'http://127.0.0.1:{PORT}/luke5/index.html'
THR = float(sys.argv[1]) if len(sys.argv) > 1 else 4
MODE = sys.argv[2] if len(sys.argv) > 2 else '1'
ALL = {'tab': (1280, 800, 2), 'ff': (1280, 690, 2), 'phone': (412, 915, 2.625)}
PICK = sys.argv[3:] or ['tab', 'phone']
EVS = os.environ.get('L5_EV', 'hopp,skoyter,skiskyting,slalam,title').split(',')
SECS = float(os.environ.get('L5_SECS', '7'))

async def run(b, name, evn):
    w, h, dpr = ALL[name]
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True)
    await ctx.add_init_script("(() => { const raf = window.requestAnimationFrame.bind(window); let last = 0; window.__iv = []; window.requestAnimationFrame = (cb) => raf((ts) => { if (last) { window.__iv.push(ts - last); if (window.__iv.length > 900) window.__iv.shift(); } last = ts; cb(ts); }); })();")
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    q = f'?scene=view&ev={evn}&t=2&seed=4' if evn != 'title' else '?fresh=1'
    if evn == 'skiskyting': q = f'?scene=view&ev={evn}&t=8&seed=4'
    await page.goto(URL + q)
    await page.wait_for_timeout(700)
    if os.environ.get('L5_Q'):
        await page.evaluate("q => { G.settings.quality = q; G.applyQuality(true); }", os.environ['L5_Q'])
    if MODE != '1': await page.evaluate("G.watchPerf = () => {}")
    if MODE == 'cpu': await page.evaluate("G.MAX_PX = 2e4; G.resize(true)")
    # image memory referenced per frame (Chrome rasterises synchronously above ~32 MB): count unique images drawn
    await page.evaluate("""(()=>{ const c = G.ctx, d = c.drawImage.bind(c); let seen = new Set(), mb = 0; window.__mb = [];
      c.drawImage = function (img) { if (!seen.has(img)) { seen.add(img); mb += (img.width * img.height * 4) / 1048576; } return d.apply(null, arguments); };
      const tick = () => { window.__mb.push(mb); if (window.__mb.length > 300) window.__mb.shift(); seen = new Set(); mb = 0; requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()""")
    cdp = await ctx.new_cdp_session(page)
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': THR})
    await page.wait_for_timeout(int(SECS * 1000))
    res = await page.evaluate("""(()=>{
      const st = (a)=>{ a=a.slice().sort((x,y)=>x-y); return {p50:+a[Math.floor(a.length*0.5)].toFixed(1), p95:+a[Math.floor(a.length*0.95)].toFixed(1)}; };
      const i = window.__iv.slice(-Math.min(window.__iv.length, 300)), slow = i.filter(v => v > 25).length;
      const mb = window.__mb.slice(-200).sort((x,y)=>x-y);
      return {js: st(G.frameMs.slice(-300)), iv: st(i), slow: Math.round(100 * slow / Math.max(1,i.length)) + '%', canvas: G.canvas.width+'x'+G.canvas.height, q: G.q().id, steps: G.perf.log.slice(-2), mb: mb.length ? [+mb[Math.floor(mb.length/2)].toFixed(1), +mb[mb.length-1].toFixed(1)] : null};
    })()""")
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    print(f"{name:6s} {evn:10s} x{THR}: js p50/p95 {res['js']['p50']}/{res['js']['p95']} ms  interval p50/p95 {res['iv']['p50']}/{res['iv']['p95']} ms >25ms {res['slow']}  {res['canvas']} {res['q']} img MB/frame p50/max {res['mb']} {res['steps']} {errs[:1]}")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        if os.environ.get('L5_GPU'):
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', env=dict(os.environ, CHROMIUM_FULL_AS_SHIPPED='1'),
                args=['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        else:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for v in PICK:
            for e in EVS: await run(b, v, e)
        await b.close()
asyncio.run(main())
