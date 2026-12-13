# SKISKYTING capture tool: deterministic frame sequences and contact sheets for the critic.
# A seeded sprint is driven by the event's own bots (ski + shooting, with forced misses so every sheet has one),
# the logic is fast-forwarded without rendering to each moment, then a few frames are rendered and grabbed.
# Moments: start, climb, descent, fans, elk, arrive (wide -> zoom -> sight), prone (hits + a miss), loop, standing,
# finish (slow motion at the line, the close-up), results; plus the range practice and the menu.
# usage: (python3 -m http.server 8112 in the repo root) python3 luke5v2/tools/biathlon_capture.py [outdir] [WxH[@dpr] ...] [--only a,b] [--q high]
import asyncio, sys, os, io, base64, json, re
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont

PORT = os.environ.get('BI_PORT', '8112')
URL = f'http://127.0.0.1:{PORT}/luke5v2/skiskyting-dev.html'
args = [a for a in sys.argv[1:]]
only = None
qual = 'high'
if '--only' in args: i = args.index('--only'); only = args[i + 1].split(','); del args[i:i + 2]
if '--q' in args: i = args.index('--q'); qual = args[i + 1]; del args[i:i + 2]
isz = lambda a: re.match(r'^\d+x\d+(@[\d.]+)?$', a)
OUT = args[0] if args and not isz(args[0]) else '/tmp/bi_capture'
SIZES = [a for a in args if isz(a)] or ['1280x690', '412x780']
os.makedirs(OUT, exist_ok=True)

def parse(sz):
    dpr = 1.0
    if '@' in sz: sz, d = sz.split('@'); dpr = float(d)
    w, h = sz.split('x')
    return int(w), int(h), dpr

# each moment: (name, JS condition to fast-forward to, frames, dt between frames, label)
MOMENTS = [
    ('start', "S.race.player.state==='pre' && S.race.clock > S.race.player.start-6", 3, 0.25, 'start: the gate, countdown'),
    ('climb', "S.race.player.state==='ski' && S.race.legNow.kind==='lap' && S.race.legNow.lap===1 && S.race.playerGeom().s > 70", 4, 0.3, 'lap 1: the long climb'),
    ('fans', "S.race.player.state==='ski' && S.race.legNow.kind==='lap' && S.race.legNow.lap===1 && S.race.playerGeom().s > S.V.fanSpots[0].s0+4", 3, 0.3, 'fans with torches on the climb'),
    ('descent', "S.race.player.state==='ski' && S.race.legNow.kind==='lap' && S.race.legNow.lap===1 && S.race.playerGeom().s > 120 && S.race.playerGeom().grade < -0.04", 4, 0.3, 'descent: tuck'),
    ('arrive', "S.race.player.state==='mat' && S.race.range && S.race.range.t > 0.6", 4, 0.9, 'the range: arrive, lie down, the zoom'),
    ('prone', "S.race.player.state==='mat' && S.race.range && S.race.range.shots.length>=2 && S.race.range.t - S.race.range.shots[S.race.range.shots.length-1].t > 0.35", 3, 0.4, 'prone: hits and a forced miss (shot 2)'),
    ('prone5', "S.race.player.state==='mat' && S.race.range && S.race.range.shots.length>=4 && !S.race.range.holding && S.race.range.t - S.race.range.shots[3].t > 0.8", 2, 0.5, 'prone: before the last shot'),
    ('replay', "S.race.player.state==='up' && S.rangeView && S.rangeView.replay && S.gt > S.rangeView.replay.start + 1.4", 3, 0.25, 'the replay of the decisive shot (slow motion)'),
    ('loop', "S.race.player.state==='ski' && S.race.legNow.kind==='loop'", 3, 0.6, 'penalty loop'),
    ('elk', "S.elk && S.elk.state==='show' && S.elk.t > 0.8", 3, 0.5, 'surprise: the elk by the trail'),
    ('standing', "S.race.player.state==='mat' && S.race.rangeStage===1 && S.race.range && S.race.range.shots.length>=1 && S.race.range.t - S.race.range.shots[0].t > 0.35", 3, 0.5, 'standing: in the sight'),
    ('finish', "S.finishT >= 0.1", 4, 0.5, 'the finish: slow motion, then the close-up'),
    ('results', "S.st==='results'", 1, 0.5, 'results'),
]

async def grab(page, w, h, steps=1, dt=1/30):
    # render and grab in the same task (the WebGL buffer is not preserved after it is shown)
    url = await page.evaluate(f"(() => {{ G.stepFrames({steps}, {dt}); return G.grab(0.86, {w}, {h}); }})()")
    return Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGB')

async def capture(b, sz):
    w, h, dpr = parse(sz)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=w < h)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and '404' not in m.text else None)
    await page.goto(URL + f'?capture=1&fresh=1&q={qual}&mode=sprint&seed=1994')
    await page.wait_for_function("window.G && G.scene && window.BI && BI.dev", timeout=30000)
    await page.evaluate("G.stepFrames(3, 1/30)")
    await page.evaluate("BI.dev.auto({ski:'good', shoot:'expert', miss:[1, 7]})")
    sheets = []
    for name, cond, n, dt, label in MOMENTS:
        if only and name not in only: continue
        t = await page.evaluate(f"(() => {{ const S = BI.dev.ev; return BI.dev.until(() => {{ try {{ return {cond}; }} catch (e) {{ return false; }} }}, 900, 1/30); }})()")
        ok = await page.evaluate(f"(() => {{ const S = BI.dev.ev; try {{ return !!({cond}); }} catch (e) {{ return false; }} }})()")
        if not ok:
            print(f'  {sz} {name}: condition not reached'); continue
        frames = []
        for i in range(n):
            frames.append(await grab(page, w, h, max(1, round(dt * 30))))
        info = await page.evaluate("({draws: G.gl3d.stats.draws, tris: G.gl3d.stats.tris, clock: BI.dev.ev.race ? BI.dev.ev.race.clock - BI.dev.ev.race.player.start : 0})")
        for i, im in enumerate(frames): im.save(os.path.join(OUT, f'{name}_{w}x{h}_{i}.jpg'), quality=86)
        sheets.append((name, label, frames, info))
        print(f'  {sz} {name}: ok ({len(frames)} frames, draws {info["draws"]}, tris {int(info["tris"])}, race time {info["clock"]:.1f} s)')
    # range practice + menu
    if not only or 'practice' in only:
        await page.goto(URL + f'?capture=1&q={qual}&mode=range')
        await page.wait_for_function("window.G && G.scene && window.BI && BI.dev", timeout=30000)
        await page.evaluate("G.stepFrames(3, 1/30); BI.dev.auto({shoot:'good'})")
        await page.evaluate("(() => { const S = BI.dev.ev; BI.dev.until(() => S.prac && S.prac.R.shots.length >= 3, 60, 1/30); })()")
        fr = []
        fr.append(await grab(page, w, h, 8))
        await page.evaluate("(() => { const S = BI.dev.ev; BI.dev.until(() => S.analysis, 60, 1/30); })()")
        fr.append(await grab(page, w, h, 30))
        sheets.append(('practice', 'range practice: the sight and the analysis', fr, {}))
    if not only or 'menu' in only:
        await page.goto(URL + f'?capture=1&q={qual}')
        await page.wait_for_function("window.G && G.scene && window.BI && BI.dev", timeout=30000)
        sheets.append(('menu', 'menu', [await grab(page, w, h, 40)], {}))
    if errs: print('  ERRORS:', errs[:8])
    await ctx.close()
    # contact sheet: one row per moment
    tw = 420 if w >= h else 200
    th = int(tw * h / w)
    rows = len(sheets)
    cols = max(len(s[2]) for s in sheets) if sheets else 1
    sheet = Image.new('RGB', (cols * (tw + 6) + 6, rows * (th + 26) + 6), (12, 16, 28))
    dr = ImageDraw.Draw(sheet)
    try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13)
    except Exception: font = None
    for r, (name, label, frames, info) in enumerate(sheets):
        y = 6 + r * (th + 26)
        dr.text((8, y), f'{name}: {label}', fill=(220, 230, 255), font=font)
        for c, im in enumerate(frames):
            sheet.paste(im.resize((tw, th), Image.LANCZOS), (6 + c * (tw + 6), y + 20))
    path = os.path.join(OUT, f'sheet_{w}x{h}.jpg')
    sheet.save(path, quality=88)
    print('  sheet', path)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for sz in SIZES:
            print(sz)
            await capture(b, sz)
        await b.close()

asyncio.run(main())
