# SKISKYTING perf: frame cost per scene on SwiftShader (software GL: only a relative measure; the Tab S6's Adreno is
# a tiler and much faster per pixel), draw calls, triangles, points, JS time per frame.
# Each scene: fast-forward the seeded race (bots), then time N frames: JS (update + render calls) and the whole frame
# with the GPU work forced to finish (gl.finish + a 1-pixel readPixels).
# usage: (python3 -m http.server 8112) python3 luke5v2/tools/biathlon_perf.py [WxH@dpr ...] [--q high,medium,low] [--n 12]
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get('BI_PORT', '8112')
URL = f'http://127.0.0.1:{PORT}/luke5v2/skiskyting-dev.html'
args = sys.argv[1:]
qs = ['high', 'medium', 'low']; N = 12
if '--q' in args: i = args.index('--q'); qs = args[i + 1].split(','); del args[i:i + 2]
if '--n' in args: i = args.index('--n'); N = int(args[i + 1]); del args[i:i + 2]
SIZES = [a for a in args if a[0].isdigit() and 'x' in a] or ['1280x690@2']
SCENES = [
    ('menu', None),
    ('climb', "S.race.player.state==='ski' && S.race.legNow.kind==='lap' && S.race.playerGeom().s > 70"),
    ('descent', "S.race.player.state==='ski' && S.race.legNow.kind==='lap' && S.race.playerGeom().s > 120 && S.race.playerGeom().grade < -0.04"),
    ('stadium', "S.race.player.state==='ski' && S.race.legNow.kind==='in'"),
    ('sight', "S.race.player.state==='mat' && S.race.range && S.race.range.ready"),
    ('finish', "S.finishT >= 0.1"),
]
TIME = """(n) => {
  const gl = G.gl3d.gl, px = new Uint8Array(4), js = [], all = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    G.stepFrames(1, 1/30);
    const t1 = performance.now();
    gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t2 = performance.now();
    js.push(t1 - t0); all.push(t2 - t0);
  }
  const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  return { js: med(js), frame: med(all), draws: G.gl3d.stats.draws, tris: G.gl3d.stats.tris, pts: G.gl3d.stats.pts || 0, gl: G.glCanvas.width + 'x' + G.glCanvas.height, dyn: BI.R.dyn.n };
}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for sz in SIZES:
            wh, dpr = (sz.split('@') + ['1'])[:2]
            w, h = map(int, wh.split('x'))
            for q in qs:
                ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=float(dpr), has_touch=True, is_mobile=True)
                page = await ctx.new_page()
                await page.goto(URL + f'?capture=1&fresh=1&q={q}&mode=sprint&seed=1994')
                await page.wait_for_function("window.G && G.scene && window.BI && BI.dev", timeout=30000)
                await page.evaluate("G.stepFrames(2, 1/30); BI.dev.auto({ski:'good', shoot:'good'})")
                for name, cond in SCENES:
                    if name == 'menu':
                        await page.evaluate("BI.dev.ev.toMenu()")
                    else:
                        if (await page.evaluate("BI.dev.ev.st")) == 'menu': await page.evaluate("BI.dev.ev.startRace(1994); BI.dev.auto({ski:'good', shoot:'good'})")
                        await page.evaluate(f"(() => {{ const S = BI.dev.ev; BI.dev.until(() => {{ try {{ return {cond}; }} catch (e) {{ return false; }} }}, 2000, 1/30); }})()")
                    await page.evaluate("G.stepFrames(3, 1/30)")
                    r = await page.evaluate(f"({TIME})({N})")
                    print(f'{sz} {q:6s} {name:8s} frame {r["frame"]:7.1f} ms  js {r["js"]:5.1f} ms  draws {r["draws"]:2d}  tris {r["tris"] / 1000:5.1f}k  pts {r["pts"] / 1000:4.1f}k  dyn {r["dyn"]} verts  gl {r["gl"]}')
                await ctx.close()
        await b.close()
asyncio.run(main())
