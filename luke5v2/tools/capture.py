# Capture tool for reviewers: plays scripted jumps deterministically and saves frame sequences, contact sheets per
# phase (inrun, take-off, flight, landing, replay) and a stats log per jump.
#   (python3 -m http.server $L5_PORT in the repo root, default 8110)
#   python3 luke5v2/tools/capture.py [outdir=/tmp/l5v2_capture]   (resumable: finished scenario/view pairs are kept; L5_REDO=1 redoes) [scenarios=good,mediocre,crash,fly] [views=1280x690,412x780] [fps=20]
# Scenarios (bots driving the same controls as a finger, scheme = the default BALANCE unless noted):
#   good      an expert on the large hill (HS 140)
#   mediocre  a novice on the large hill
#   crash     a jump that ends in a fall (the first seed that falls is found headlessly, then captured)
#   fly       an expert on the flying hill (HS 240), preferably a jump past the hill record (the record moment)
#   glide     an expert on the flying hill with the GLIDE scheme and the TV wire-cam (for comparison)
# The game clock is stepped in fixed frames (G.stepFrames) and only the captured frames are rendered; the jump itself
# runs in fixed 120 Hz steps, so a scenario looks the same at any capture rate.
import asyncio, sys, os, json, base64, math
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw

PORT = os.environ.get('L5_PORT', '8110')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l5v2_capture'
SCEN = (sys.argv[2] if len(sys.argv) > 2 else 'good,mediocre,crash,fly').split(',')
VIEWS = (sys.argv[3] if len(sys.argv) > 3 else '1280x690,412x780').split(',')
FPS = float(sys.argv[4]) if len(sys.argv) > 4 else 20
URL = f'http://127.0.0.1:{PORT}/luke5v2/index.html'

SCENARIOS = {
    'good': {'hill': 'stor', 'skill': 'expert', 'scheme': 'balance', 'want': 'nofall', 'seed0': 11},
    'mediocre': {'hill': 'stor', 'skill': 'novice', 'scheme': 'balance', 'want': 'nofall', 'seed0': 21},
    'crash': {'hill': 'fly', 'skill': 'novice', 'scheme': 'balance', 'want': 'fall', 'seed0': 31},
    'fly': {'hill': 'fly', 'skill': 'expert', 'scheme': 'balance', 'want': 'record', 'seed0': 41},
    'glide': {'hill': 'fly', 'skill': 'expert', 'scheme': 'glide', 'want': 'nofall', 'seed0': 51, 'cam': 'tv'},
}
LABELS = {'inrun': 'TILLØP', 'takeoff': 'SATS', 'flight': 'SVEV', 'landing': 'LANDING', 'replay': 'REPRISE'}

def sheet(files, title, path, cols=4, tw=400):
    if not files: return None
    ims = [Image.open(f) for f in files]
    w, h = ims[0].size
    th = int(tw * h / w)
    rows = (len(ims) + cols - 1) // cols
    S = Image.new('RGB', (cols * tw, rows * th + 28), (8, 12, 26))
    d = ImageDraw.Draw(S)
    d.text((8, 7), title, fill=(255, 211, 106))
    for k, im in enumerate(ims):
        S.paste(im.resize((tw, th)), ((k % cols) * tw, 28 + (k // cols) * th))
        d.text(((k % cols) * tw + 6, 28 + (k // cols) * th + 4), os.path.basename(files[k]).split('_')[-1].split('.')[0], fill=(200, 220, 255))
    S.save(path, quality=86)
    return path

def pick(files, n):
    if len(files) <= n: return files
    return [files[round(i * (len(files) - 1) / (n - 1))] for i in range(n)]

async def find_seed(page, sc):
    # headless search with the same setup the scene uses (conditions from the seed, the practice gate)
    return await page.evaluate("""(sc) => {
      const H = G.HILLS[sc.hill], gate = G.juryGate(H, { wind: 0, gust: 0.3, temp: -10 }, 5);
      const rec = (G.HILL_RECORD[sc.hill] || {}).d || 1e9;
      let fallback = null;
      for (let s = sc.seed0; s < sc.seed0 + 400; s++) {
        const cond = G.makeConditions(G.RNG(s), H.id);
        const J = G.botJump({ hill: H, gate, seed: s, cond, scheme: sc.scheme, skill: sc.skill, greenAt: 0.4 });
        const r = J.result;
        if (sc.want === 'fall' && r.fall && J.fallWhy) return { seed: s, dist: r.dist, why: J.fallWhy };
        if (sc.want === 'nofall' && !r.fall) return { seed: s, dist: r.dist };
        if (sc.want === 'record' && !r.fall) { if (r.dist > rec) return { seed: s, dist: r.dist, record: true }; if (!fallback || r.dist > fallback.dist) fallback = { seed: s, dist: r.dist }; }
      }
      return fallback || { seed: sc.seed0 };
    }""", sc)

async def run(browser, name, view):
    sc = SCENARIOS[name]
    done = os.path.join(OUT, f'{name}_{view}', 'log.json')
    if os.path.exists(done) and not os.environ.get('L5_REDO'):
        # already captured (the tool can be resumed after an interruption)
        st = json.load(open(done))['stats']
        line = f"{name:9s} {view:9s} seed {st['seed']:4d}: {st['dist']} m {st['landing']} (kept), {st['points']} p, air {st['airTime']} s, record {st['record']}, frames {st['frames']}"
        print(line, flush=True)
        return line
    w, h = (int(v) for v in view.split('x'))
    ctx = await browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=w < h, is_mobile=w < h)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and '404' not in m.text else None)
    # find the seed on a blank page of the game (no scene needed)
    await page.goto(URL + '?scene=view&capture=1&fresh=1&q=high')
    await page.wait_for_timeout(500)
    found = await find_seed(page, sc)
    cam = '&cam=' + sc['cam'] if sc.get('cam') else ''
    await page.goto(URL + f"?scene=jump&mode=demo&hill={sc['hill']}&skill={sc['skill']}&scheme={sc['scheme']}&seed={found['seed']}&greenAt=0.4&capture=1&q=high&replay=1&name={'DEMO ' + name.upper()}{cam}")
    await page.wait_for_timeout(600)
    d = os.path.join(OUT, f'{name}_{view}')
    os.makedirs(d, exist_ok=True)
    step = max(1, round(60 / FPS))
    frames = {k: [] for k in LABELS}
    meta = []
    i = 0
    while i < 4000:
        st0 = meta[-1]['st'] if meta else 'live'
        r = await page.evaluate("""(step) => {
          G.stepFrames(step, 1/60, 'last');
          const s = G.scene, J = s.J;
          const ph = s.state === 'replay' ? 'replay' : s.state === 'results' ? 'results' : J.phase;
          return { st: s.state, ph, t: +J.t.toFixed(3), airT: +J.airT.toFixed(2), edgeT: J.edgeT, touchT: s.touchT, shot: s.dir.shot, seg: s.segs ? (s.segs[s.segI] || {}).name : null,
                   draws: G.gl3d.stats.draws, tris: Math.round(G.gl3d.stats.tris), img: G.grab(0.82) };
        }""", step if st0 != 'results' else 30)
        img = r.pop('img')
        # which phase sheet does this frame belong to
        ph = r['ph']; cat = None
        if r['st'] == 'replay': cat = 'replay'
        elif r['st'] == 'results': cat = None
        elif ph in ('gate', 'inrun'): cat = 'inrun'
        elif ph == 'air': cat = 'takeoff' if r['airT'] < 0.9 else 'flight'
        elif ph in ('landed', 'fall', 'done'): cat = 'landing'
        if r['st'] == 'live' and r['touchT'] is not None and r['t'] - r['touchT'] < 0.0: cat = 'flight'
        fn = os.path.join(d, f'frame_{i:04d}.jpg')
        open(fn, 'wb').write(base64.b64decode(img.split(',')[1]))
        if cat: frames[cat].append(fn)
        meta.append(dict(r, cat=cat, file=os.path.basename(fn)))
        if r['st'] == 'results':
            # a couple of frames of the result card, then stop
            if sum(1 for m in meta if m['st'] == 'results') >= 3: break
        i += 1
    stats = await page.evaluate("""(() => { const s = G.scene, J = s.J, r = s.result || J.result || {}; const L = J.landing || {};
      return { scenario: '', hill: J.hill.id, HS: J.hill.HS, K: J.hill.K, gate: J.gate, cond: J.cond, scheme: J.scheme, dist: r.dist, points: r.total, marks: r.marks, style: r.style,
        landing: r.landing, landingKind: L.kind, vn: L.vn && +L.vn.toFixed(2), prepT: L.prepT != null ? +L.prepT.toFixed(2) : null, fall: r.fall, why: J.fallWhy,
        takeoff: J.take ? { err_ms: Math.round(J.take.err * 1000), quality: +J.take.q.toFixed(2), label: J.take.label, kmh: +J.take.kmh.toFixed(1) } : null,
        intoV: J.st.trT != null ? +J.st.trT.toFixed(2) : null, airTime: L.airT ? +L.airT.toFixed(2) : null, maxHeight: r.maxH, flightScore: s.flightScore(),
        record: !!s.record, analysis: s.analysis, wind: r.wind, gateComp: r.gateComp, windComp: r.windComp, bodyRotation: Math.round(J.nudges || 0) }; })()""")
    stats['scenario'] = name; stats['view'] = view; stats['seed'] = found['seed']; stats['frames'] = len(meta); stats['errors'] = errs[:5]
    stats['draws_max'] = max(m['draws'] for m in meta); stats['tris_max'] = max(m['tris'] for m in meta)
    json.dump({'stats': stats, 'frames': meta}, open(os.path.join(d, 'log.json'), 'w'), indent=1)
    sheets = []
    for k, lab in LABELS.items():
        p = sheet(pick(frames[k], 12), f"{name.upper()} {view} – {lab} ({len(frames[k])} bilder)", os.path.join(OUT, f'sheet_{name}_{view}_{k}.jpg'))
        if p: sheets.append(p)
    allf = [m['file'] for m in meta]
    sheet(pick([os.path.join(d, f) for f in allf], 16), f"{name.upper()} {view} – oversikt", os.path.join(OUT, f'sheet_{name}_{view}_all.jpg'))
    await ctx.close()
    line = f"{name:9s} {view:9s} seed {found['seed']:4d}: {stats['dist']} m {stats['landing']}{' (' + str(stats['why']) + ')' if stats['why'] else ''}, {stats['points']} p, take-off {stats['takeoff']}, air {stats['airTime']} s, max h {stats['maxHeight']} m, flight {stats['flightScore']}%, record {stats['record']}, frames {len(meta)}, draws<= {stats['draws_max']}, tris<= {stats['tris_max']}, errors {len(errs)}"
    print(line, flush=True)
    return line

async def main():
    os.makedirs(OUT, exist_ok=True)
    lines = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for name in SCEN:
            for v in VIEWS:
                lines.append(await run(b, name, v))
        await b.close()
    open(os.path.join(OUT, 'stats.txt'), 'a').write('\n'.join(lines) + '\n')
    print('contact sheets in', OUT)

asyncio.run(main())
