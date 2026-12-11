# Frozen, repeatable frames of each course feature at each GRAPHICS level, for comparing how things look
# (before/after a renderer change, or HIGH vs MEDIUM vs LOW). Math.random is seeded, the ride is simulated in
# fixed steps, then time stops while the screenshot is taken.
# usage: (python3 -m http.server $L3_PORT in repo root, default 8103)
#        python3 luke3/tools/looks.py [outdir] [levels=high,medium,low] [WxH@dpr] [spots...]
# Env: L3_ROOT=/path serves another copy (the old version ignores the level and draws at its default).
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L3_PORT', '8103')
URL = f'http://127.0.0.1:{PORT}' + os.environ.get('L3_ROOT', '') + '/luke3/index.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l3_looks'
LEVELS = (sys.argv[2] if len(sys.argv) > 2 else 'high,medium,low').split(',')
SPEC = sys.argv[3] if len(sys.argv) > 3 else '1280x800@2'
SPOTS = sys.argv[4:] or ['start', 'gap', 'cliff', 'lake', 'fence', 'garland', 'house', 'pile', 'town', 'dawn']
os.makedirs(OUT, exist_ok=True)

SEED_RANDOM = """(() => { let s = 12345; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();"""

SETUP = """(name) => {
  if (!G.__upd) G.__upd = G.scenes.game.update;
  G.scenes.game.update = G.__upd;
  G.setScene('game', {seed: 31337}); G.scene.tut = null; G.scene.banner = null;
  const T0 = G.scene.world.t; T0.ensure(6000);
  let x = null;
  if (name === 'start') x = 40;
  else if (name === 'town') x = 3300;
  else if (name === 'dawn') x = 9000;
  else if (name === 'garland') { const r = T0.rails.find(r => r.kind === 'garland' && r.x0 > 300); x = r && r.x0 - 14; }
  else { const s = T0.sections.find(s => s.type === name && s.x0 > 300); x = s && s.x0 + (name === 'lake' ? 10 : name === 'gap' || name === 'cliff' ? 2 : 1); }
  if (x == null) return false;
  const w = new G.World(31337); w.t.ensure(x + 300);
  let sx = x; while (!w.isSafeX(sx)) sx -= 0.5;
  w.r.x = sx; w.r.y = w.t.h(sx); w.r.s = 15; w.r.mode = 'ground'; w.r.ang = Math.atan(w.t.slope(sx)); w.carry = 3; w.nextAvX = 1e9;
  G.scene.world = w; G.render.reset(w);
  const bot = new G.Bot(w, {flips: true});
  for (let i = 0; i < 70; i++) { bot.update(1 / 60); w.update(1 / 60); w.events.length = 0; G.render.update(1 / 60, w); }
  G.render.t = 20;
  G.scenes.game.update = () => {};
  return true;
}"""

async def main():
    w, h = map(int, SPEC.split('@')[0].split('x')); dpr = float(SPEC.split('@')[1])
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True)
        await ctx.add_init_script(SEED_RANDOM)
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        await page.goto(URL + '?fresh=1')
        await page.wait_for_timeout(700)
        for lv in LEVELS:
            await page.evaluate("q => { G.settings.quality = q; if (G.applyQuality) G.applyQuality(true); G.watchPerf = () => {}; }", lv)
            for spot in SPOTS:
                ok = await page.evaluate(SETUP, spot)
                if not ok: print('no', spot); continue
                await page.wait_for_timeout(350)
                await page.screenshot(path=f'{OUT}/{w}x{h}_{lv}_{spot}.png')
        print(SPEC, LEVELS, 'errors', errs[:5])
        await b.close()
asyncio.run(main())
