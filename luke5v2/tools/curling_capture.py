# Deterministic frame sequences + contact sheets of the curling event for review.
# usage: (python3 -m http.server 8111 in the repo root) python3 luke5v2/tools/curling_capture.py [outdir=/tmp/curling_capture] [scenes] [views]
#   scenes: draw, takeout, sweep, overview (default all); views: tab (1280x690@2), phone (412x780@2) (default both)
# Each scene is a scripted, seeded situation (?scen=... in the event, or a CPU-vs-CPU demo for the overview). The game is
# stepped frame by frame (G.capture) on a tiny canvas until a mark's condition holds, then one frame is rendered at full
# resolution and grabbed. Env: CURL_PORT (8111), CURL_Q (high).
import asyncio, sys, os, base64, io
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
PORT = os.environ.get('CURL_PORT', '8111')
URL = f'http://127.0.0.1:{PORT}/luke5v2/curling-dev.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/curling_capture'
SCENES = (sys.argv[2] if len(sys.argv) > 2 else 'draw,takeout,sweep,overview').split(',')
VIEWS = {'tab': (1280, 690, 2), 'phone': (412, 780, 2)}
PICK = (sys.argv[3] if len(sys.argv) > 3 else 'tab,phone').split(',')
Q = os.environ.get('CURL_Q', 'high')
S = 'G.scene'
RUN = f"{S}.st === 'run'"
Y = f"{S}.m.sim.y[{S}.runId]"
MARKS = {
    'draw': ('&scen=draw', [
        ('aim: the assist path', f"{S}.st === 'aim' && {S}.stT > 1.0"),
        ('delivery', f"{S}.st === 'deliver' && {S}.dlv.t > 2.0"),
        ('down the sheet', f"{RUN} && {Y} > -22"),
        ('past the hog line', f"{RUN} && {Y} > -6"),
        ('curling in', f"{RUN} && {Y} > -1.6"),
        ('at rest', f"{S}.st === 'settle' && {S}.stT > 0.9"),
    ]),
    'takeout': ('&scen=takeout', [
        ('aim at the shot stone', f"{S}.st === 'aim' && {S}.stT > 1.0"),
        ('runback weight', f"{RUN} && {Y} > -12"),
        ('impact (slow motion)', f"{RUN} && {S}.slowT > 0 && {S}.slowT < 0.95"),
        ('the double', f"{RUN} && {S}.slowT > 0 && {S}.slowT < 0.4"),
        ('aftermath', f"{RUN} && {S}.m.sim.t > {S}.impactT() + 1.6"),
        ('count', f"{S}.st === 'settle' && {S}.stT > 0.9"),
        ('replay', f"{S}.st === 'replay' && {S}.rp.t > 6"),
        ('replay: the hit', f"{S}.st === 'replay' && {S}.rp.t > {S}.impactT() + 0.1"),
    ]),
    'sweep': ('&scen=sweep', [
        ('light draw', f"{RUN} && {Y} > -20"),
        ('the skip: HARD!', f"{RUN} && {S}.sweepFx > 0.3 && {Y} > -9"),
        ('sweeping', f"{RUN} && {Y} > -4"),
        ('sweepers tiring', f"{RUN} && {Y} > -1.2"),
        ('at rest', f"{S}.st === 'settle' && {S}.stT > 0.9"),
    ]),
    'overview': ('&demo=1&seed=5&stones=4', [
        ('match intro', f"{S}.st === 'intro' && {S}.stT > 0.5"),
        ('CPU picks a shot', f"{S}.st === 'think' && {S}.plan"),
        ('first end', f"{S}.st === 'endsum'"),
        ('second end, last stone', f"{S}.m.end === 1 && {S}.m.n === 7 && {S}.st === 'run' && {Y} > -3"),
        ('result', f"{S}.st === 'result' && {S}.stT > 1.0"),
    ]),
}

async def run(b, view, scene):
    w, h, dpr = VIEWS[view]
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    q, marks = MARKS[scene]
    await page.goto(URL + f'?capture=1&fresh=1&q={Q}' + q)
    await page.wait_for_timeout(900)
    await page.evaluate("G.MAX_PX = 2e4; G.resize(true)")
    frames = []
    for name, cond in marks:
        res = await page.evaluate(f"""(() => {{
          let n = 0;
          while (!({cond}) && n < 9000) {{ G.stepFrames(1, 1/60); n++; }}
          if (!({cond})) return null;
          G.MAX_PX = null; G.resize(true); G.stepFrames(1, 1/60);
          const g = G.grab(0.86); G.MAX_PX = 2e4; G.resize(true);
          return [g, n, G.gl3d.stats.draws, Math.round(G.gl3d.stats.tris)];
        }})()""")
        if not res:
            print(f'  {view} {scene}: mark "{name}" never reached'); continue
        img = Image.open(io.BytesIO(base64.b64decode(res[0].split(',')[1]))).convert('RGB')
        frames.append((name, img))
        fn = os.path.join(OUT, f'{scene}_{view}_{len(frames):02d}.jpg')
        img.save(fn, quality=86)
        print(f'  {view} {scene}: {name} (+{res[1]} frames, {res[2]} draws, {res[3]} tris) -> {fn}')
    if errs: print('  ERRORS', errs[:4])
    await ctx.close()
    # contact sheet
    if frames:
        cols = 2 if w > h else 4
        tw = 640 if w > h else 300
        th = int(frames[0][1].height * tw / frames[0][1].width)
        rows = (len(frames) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * tw, rows * (th + 24)), (8, 10, 22))
        d = ImageDraw.Draw(sheet)
        for i, (name, img) in enumerate(frames):
            x, y = (i % cols) * tw, (i // cols) * (th + 24)
            sheet.paste(img.resize((tw, th)), (x, y + 24))
            d.text((x + 6, y + 6), f'{i + 1}. {name}', fill=(230, 236, 255))
        fn = os.path.join(OUT, f'sheet_{scene}_{view}.jpg')
        sheet.save(fn, quality=86)
        print(f'  sheet -> {fn}')
    return len(errs)

async def main():
    os.makedirs(OUT, exist_ok=True)
    bad = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for v in PICK:
            for sc in SCENES:
                bad += await run(b, v, sc)
        await b.close()
    print('ALL OK' if not bad else f'{bad} page errors')
asyncio.run(main())
