# Cost of each drawing phase per frame while a bot rides: wraps the renderer's phases, forces the canvas to
# finish its work after each one, and counts canvas calls per phase.
# usage: (python3 -m http.server $L3_PORT in repo root, default 8103)
#        python3 luke3/tools/phases.py [cpu|gpu] [quality=auto|high|medium|low] [WxH@dpr ...]
# Env: L3_SCENE=race profiles NISSERENNET (four CPU riders) instead of a ride; L3_EVAL=<js> runs an experiment
#      (e.g. switch something off) before measuring.
# cpu: the normal headless Chrome here (canvas rasterised by Skia on the CPU); the flush is getImageData(0,0,1,1).
# gpu: Chromium with SwiftShader and an accelerated canvas (Skia Ganesh on an emulated GPU, as on a tablet),
#      flushed by copying one pixel to a small CPU canvas (getImageData on an accelerated canvas would switch it
#      to the CPU). The fixed cost of that copy is measured and taken off. Absolute numbers mean little here
#      (SwiftShader fills pixels on the CPU); compare phases with each other and with "1 screen" = one
#      full-screen drawImage.
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get('L3_PORT', '8103')
URL = f'http://127.0.0.1:{PORT}' + os.environ.get('L3_ROOT', '') + '/luke3/index.html'
MODE = sys.argv[1] if len(sys.argv) > 1 else 'cpu'
QUAL = sys.argv[2] if len(sys.argv) > 2 else 'auto'
VIEWS = sys.argv[3:] or ['1280x800@2', '412x915@2.625']
FRAMES = int(os.environ.get('L3_FRAMES', '240'))
SCENE = os.environ.get('L3_SCENE', 'game')       # 'race' = NISSERENNET with four CPU riders

PHASES = ['drawSky', 'drawLayers', 'drawLaneTrees', 'drawGaps', 'drawGround', 'drawTrack', 'drawHouses', 'drawRails',
          'drawObjects', 'drawParts', 'drawRiderAll', 'drawAvalanche', 'drawSnowfall', 'drawVignette']
HUD = ['drawBestFlag', 'drawPops', 'drawHud', 'drawTut']
RACE = ['drawGates', 'rider']

INJECT = r"""
(([PH, HUD, GPU, SCN, RACE]) => {
  const R = G.render, S = G.scenes[SCN];
  const P = window.__P = { t: {}, js: {}, calls: {}, frames: 0, cur: null, over: 0, on: false };
  const proto = CanvasRenderingContext2D.prototype;
  const CALLS = ['fill', 'stroke', 'fillRect', 'drawImage', 'fillText', 'createLinearGradient', 'createRadialGradient',
    'save', 'putImageData', 'clip', 'measureText'];
  // image bytes a frame refers to (Chrome flushes a canvas recording early above 32 MB)
  P.img = new Set(); P.mb = 0; P.mbMax = 0;
  const di = proto.drawImage;
  proto.drawImage = function (src) { if (P.on && this === G.ctx && src && src.width) P.img.add(src); return di.apply(this, arguments); };
  for (const m of CALLS) {
    const orig = proto[m];
    proto[m] = function () { if (P.on && this === G.ctx && P.cur) { const k = P.cur; (P.calls[k] = P.calls[k] || {})[m] = ((P.calls[k] || {})[m] || 0) + 1; } return orig.apply(this, arguments); };
  }
  const tiny = document.createElement('canvas'); tiny.width = 1; tiny.height = 1;
  const tx = tiny.getContext('2d', { willReadFrequently: true });
  const flush = GPU
    ? () => { tx.drawImage(G.canvas, 0, 0, 1, 1, 0, 0, 1, 1); tx.getImageData(0, 0, 1, 1); }
    : () => { G.ctx.getImageData(0, 0, 1, 1); };
  P.flush = flush;
  const wrap = (obj, name, label) => {
    const f = obj[name];
    if (typeof f !== 'function' || f.__w) return;
    const g = function () {
      if (!P.on || P.cur) return f.apply(this, arguments);
      flush();
      const t0 = performance.now();
      P.cur = label;
      const r = f.apply(this, arguments);
      const t1 = performance.now();
      flush();
      const t2 = performance.now();
      P.cur = null;
      P.t[label] = (P.t[label] || 0) + (t2 - t0);
      P.js[label] = (P.js[label] || 0) + (t1 - t0);
      return r;
    };
    g.__w = true;
    obj[name] = g;
  };
  for (const n of PH) wrap(R, n, n);
  for (const n of HUD) wrap(S, n, 'hud');
  if (G.raceView) for (const n of RACE) wrap(G.raceView, n, n === 'rider' ? 'riders(4)' : n);
  // whole frame: everything the scene draws
  const fr = S.render;
  S.render = function (ctx) {
    if (!P.on) return fr.call(this, ctx);
    flush();
    const t0 = performance.now();
    fr.call(this, ctx);
    flush();
    P.t.frame = (P.t.frame || 0) + performance.now() - t0;
    P.frames++;
    let b = 0; for (const c of P.img) b += c.width * c.height * 4;
    P.mb += b / 1048576; P.mbMax = Math.max(P.mbMax, b / 1048576); P.img.clear();
  };
  // fixed cost of one flush (taken off each phase), and the cost of one full-screen blit as a yardstick
  P.calib = () => {
    let a = 0, b = 0;
    const c = G.canvas, ctx = G.ctx;
    for (let i = 0; i < 20; i++) {
      flush(); const t0 = performance.now(); flush(); a += performance.now() - t0;
      const t1 = performance.now();
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(0,0,0,0.01)'; ctx.fillRect(0, 0, c.width, c.height); ctx.restore(); flush();
      b += performance.now() - t1;
    }
    return { flush: a / 20, screen: b / 20 - a / 20 };
  };
})
"""

async def run(b, spec):
    wh, dpr = spec.split('@')
    w, h = map(int, wh.split('x'))
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=float(dpr), has_touch=True, is_mobile=True)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(800)
    await page.evaluate(f"""(()=>{{ G.settings.quality='{QUAL}'; if (G.applyQuality) G.applyQuality(true); else {{ G.quality=0; G.resize(true); }}
        G.watchPerf = () => {{}}; }})()""")
    await page.evaluate(INJECT + f"({json.dumps([PHASES, HUD, MODE == 'gpu', SCENE, RACE])})")
    if SCENE == 'race':
        await page.evaluate("Math.random = (()=>{ let s = 99; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(); G.setScene('race', {cfg:{humans:[false,false,false,false], sleds:['ratt','kjelke','akebrett','rumpe'], mode:'single', level:1}, newCup:true})")
    else:
        await page.evaluate("G.setScene('game',{seed:2024}); G.progress.d.howto=true; G.scene.tut=null; window.__bot=new G.Bot(G.scene.world,{flips:true}); window.__bi=setInterval(()=>{ if (G.sceneName==='game' && G.scene.state==='play') window.__bot.update(1/60); }, 16)")
    await page.wait_for_timeout(2500)
    if os.environ.get('L3_EVAL'): await page.evaluate(os.environ['L3_EVAL'])     # experiments: switch things off
    cal = await page.evaluate("__P.calib()")
    await page.evaluate("__P.on = true")
    for _ in range(600):
        await page.wait_for_timeout(250)
        if await page.evaluate(f"__P.frames >= {FRAMES}"): break
    res = await page.evaluate("(()=>{ __P.on=false; const w = G.scene.world || (G.scene.race && G.scene.race.riders[0]); return {mb:+(__P.mb/__P.frames).toFixed(1), mbMax:+__P.mbMax.toFixed(1), t:__P.t, js:__P.js, calls:__P.calls, frames:__P.frames, canvas:G.canvas.width+'x'+G.canvas.height, rs:+G.rs.toFixed(2), q:G.quality, dist:Math.round(w.r ? w.r.x : w.x)}; })()")
    n = res['frames']
    fl = cal['flush']
    print(f"\n{spec} [{MODE}, {QUAL}] canvas {res['canvas']} rs {res['rs']} q {res['q']} frames {n} dist {res['dist']}  flush {fl:.2f} ms  1 screen = {cal['screen']:.2f} ms")
    rows = []
    tot = 0
    for k, v in res['t'].items():
        if k == 'frame': continue
        ms = max(0.0, v / n - 2 * fl)
        tot += ms
        rows.append((ms, k))
    rows.sort(reverse=True)
    frame = max(0.0, res['t'].get('frame', 0) / n - 2 * fl)
    for ms, k in rows:
        c = res['calls'].get(k, {})
        cs = ' '.join(f"{m}:{c[m] / n:.0f}" for m in sorted(c, key=lambda m: -c[m]) if c[m] / n >= 0.5)
        print(f"  {k:14s} {ms:7.2f} ms  ({ms / max(1e-6, cal['screen']):5.1f} scr)  js {res['js'].get(k, 0) / n:5.2f}  | {cs}")
    print(f"  {'phases':14s} {tot:7.2f} ms   whole frame {frame:.2f} ms (incl. flush overhead of the phases)   images/frame {res['mb']} MB (max {res['mbMax']})")
    if errs: print('  errors', errs[:3])
    await ctx.close()

async def main():
    async with async_playwright() as p:
        if MODE == 'gpu':
            env = dict(os.environ, CHROMIUM_FULL_AS_SHIPPED='1')
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', env=env,
                args=['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        else:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for v in VIEWS:
            await run(b, v)
        await b.close()
asyncio.run(main())
