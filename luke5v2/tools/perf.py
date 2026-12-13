# Performance: frame cost while a bot jumps (inrun, flight with the beams/snow/crowd in view, the stadium).
# usage: (server on $L5_PORT, default 8110) python3 luke5v2/tools/perf.py [mode=gpu|cpu] [views=1280x690@2] [qualities=high,medium,low]
#   gpu: full resolution on SwiftShader (pixels on the CPU here, so absolute times are pessimistic; compare steps)
#   cpu: the canvases are shrunk to a few pixels, leaving JS + WebGL command cost per frame (what a tablet's CPU pays)
# Every measured frame is rendered and forced to complete (a 1-pixel readPixels) so the timings are per frame.
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get('L5_PORT', '8110')
MODE = sys.argv[1] if len(sys.argv) > 1 else 'gpu'
VIEWS = (sys.argv[2] if len(sys.argv) > 2 else '1280x690@2').split(',')
QS = (sys.argv[3] if len(sys.argv) > 3 else 'high,medium,low').split(',')
HILL = os.environ.get('L5_HILL', 'fly')
async def run(b, view, q):
    wh, dpr = view.split('@'); w, h = (int(v) for v in wh.split('x')); dpr = float(dpr)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True)
    page = await ctx.new_page()
    await page.goto(f'http://127.0.0.1:{PORT}/luke5v2/index.html?scene=jump&mode=demo&skill=expert&hill={HILL}&seed=41&greenAt=0.3&capture=1&q={q}')
    await page.wait_for_timeout(1200)
    if MODE == 'cpu': await page.evaluate("G.MAX_PX = 2e4; G.resize(true)")
    res = await page.evaluate("""() => {
      const gl = G.gl3d.gl, px = new Uint8Array(4), out = { inrun: [], flight: [], outrun: [] }, st = { inrun: [0, 0], flight: [0, 0], outrun: [0, 0] };
      G.stepFrames(300, 1/60, false);   // to the gate and the start (no rendering)
      for (let i = 0; i < 1400; i++) {
        const J = G.scene.J;
        const k = G.scene.state !== 'live' ? null : J.phase === 'inrun' ? 'inrun' : J.phase === 'air' && J.airT > 0.8 ? 'flight' : (J.phase === 'landed' || J.phase === 'fall') ? 'outrun' : null;
        const render = k && out[k].length < 60;
        const t0 = performance.now();
        G.stepFrames(1, 1/60, render ? undefined : false);
        if (render) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); out[k].push(performance.now() - t0); st[k][0] = Math.max(st[k][0], G.gl3d.stats.draws); st[k][1] = Math.max(st[k][1], G.gl3d.stats.tris); }
        if (G.scene.state !== 'live') break;
      }
      const q = (a, p) => { a = a.slice().sort((x, y) => x - y); return a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1) : null; };
      const r = {};
      for (const k in out) r[k] = { p50: q(out[k], 0.5), p95: q(out[k], 0.95), n: out[k].length, draws: st[k][0], tris: st[k][1] };
      r.canvas = G.glCanvas.width + 'x' + G.glCanvas.height; r.q = G.q().id; r.aa = G.gl3d.aa;
      return r;
    }""")
    await ctx.close()
    line = f"{MODE} {view} {q:6s} {res['canvas']:>9s} aa={res['aa']} | " + ' | '.join(f"{k} p50 {res[k]['p50']} p95 {res[k]['p95']} ms ({res[k]['draws']} draws, {res[k]['tris'] // 1000}k tris)" for k in ('inrun', 'flight', 'outrun'))
    print(line, flush=True)
    return line
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for v in VIEWS:
            for q in QS: await run(b, v, q)
        await b.close()
asyncio.run(main())
