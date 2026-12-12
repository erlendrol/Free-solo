# Whole-frame cost with the canvas forced to finish (getImageData after each frame): the GPU code path with
# SwiftShader (Skia Ganesh like on a tablet), or the CPU raster path. Absolute numbers only compare runs.
# usage: (python3 -m http.server $L5_PORT in repo root) python3 luke5/tools/framecost.py [gpu|cpu] [high,medium,low] [WxH@dpr ...]
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L5_PORT', '8108')
PATH = sys.argv[1] if len(sys.argv) > 1 else 'gpu'
QS = (sys.argv[2] if len(sys.argv) > 2 else 'high').split(',')
SIZES = sys.argv[3:] or ['1280x800@2', '412x915@2.625']
EVS = os.environ.get('L5_EV', 'hopp,skoyter,skiskyting,slalam,title').split(',')
async def main():
    async with async_playwright() as p:
        args = ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if PATH == 'gpu' else ['--disable-gpu', '--disable-accelerated-2d-canvas']
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=args)
        for sz in SIZES:
            wh, dpr = sz.split('@'); w, h = map(int, wh.split('x'))
            for q in QS:
                pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=float(dpr))
                out = []
                for ev in EVS:
                    url = f'http://127.0.0.1:{PORT}/luke5/index.html?' + ('fresh=1' if ev == 'title' else f'scene=view&ev={ev}&t={8 if ev == "skiskyting" else 3}&seed=4')
                    await pg.goto(url); await pg.wait_for_timeout(500)
                    r = await pg.evaluate("""async (q) => {
                      G.settings.quality = q; G.applyQuality(true); G.watchPerf = () => {};
                      const ctx = G.ctx, S = G.scene, T = [];
                      for (let i = 0; i < 26; i++) {
                        await new Promise((r) => setTimeout(r, 5));
                        const t0 = performance.now();
                        S.update(1 / 60); ctx.setTransform(G.rsx, 0, 0, G.rsy, 0, 0); S.render(ctx); ctx.getImageData(0, 0, 1, 1);
                        if (i >= 6) T.push(performance.now() - t0);
                      }
                      T.sort((a, b) => a - b);
                      return { p50: +T[Math.floor(T.length / 2)].toFixed(0), max: +T[T.length - 1].toFixed(0), canvas: G.canvas.width + 'x' + G.canvas.height };
                    }""", q)
                    out.append(f"{ev} {r['p50']} ms (max {r['max']})")
                print(f"{PATH} {sz} {q.upper():6s} {r['canvas']}: " + ' | '.join(out))
                await pg.close()
        await b.close()
asyncio.run(main())
