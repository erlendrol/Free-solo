# SKISKYTING browser test (Playwright + Chrome/SwiftShader, CDP touch): four screens (1280x690 Firefox-like tablet,
# 1280x800, 800x1180 portrait tablet, 412x780 phone). Menu layout; the race: hold = race pace, lift = glide, taps in
# rhythm = attack; the range: touch = hold the breath, drag = aim, lift = shot, a quick swipe down and a second finger
# = lower the rifle (no shot); pause button, Android back, Escape; a whole race to the results (the event's own bots
# on the controls, logic fast-forwarded); results buttons; range practice; the calendar link; no console errors.
# usage: (python3 -m http.server 8112 in the repo root) python3 luke5/tools/biathlon_browser.py [views...]
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get('BI_PORT', '8112')
URL = f'http://127.0.0.1:{PORT}/luke5/skiskyting-dev.html'
ALL = {'ff': (1280, 690, 2), 'tab': (1280, 800, 2), 'tabp': (800, 1180, 2), 'php': (412, 780, 2.625)}
PICK = [a for a in sys.argv[1:] if a in ALL] or list(ALL)
fails, count = [], [0]
def check(ok, msg):
    count[0] += 1
    print(('  ok   ' if ok else '  FAIL ') + msg)
    if not ok: fails.append(msg)

async def run(b, name):
    w, h, dpr = ALL[name]
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and '404' not in m.text else None)
    await page.goto(URL + '?capture=1&fresh=1&q=low&lang=no')
    await page.wait_for_function("window.G && G.scene && window.BI && BI.dev", timeout=30000)
    ev = page.evaluate
    cdp = await ctx.new_cdp_session(page)
    async def touch(typ, pts):
        await cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for (i, x, y) in pts]})
    async def step(n=1, dt=1/30):
        await ev(f"G.stepFrames({n}, {dt})")
    async def tap(x, y, frames=2):
        await touch('touchStart', [(1, x, y)]); await step(frames); await touch('touchEnd', []); await step(2)
    async def buttons(paused=False):
        k = 'pauseButtons' if paused else 'buttons'
        return await ev(f"(BI.dev.ev.{k}||[]).map(b=>({{x:b.x,y:b.y,w:b.w,h:b.h,l:(typeof b.label==='function'?b.label():b.label)||b.icon||''}}))")
    async def tap_btn(pred, paused=False):
        for bb in await buttons(paused):
            if pred(bb['l']): await tap(bb['x'] + bb['w'] / 2, bb['y'] + bb['h'] / 2); return True
        return False
    def layout(bs):
        inside = all(q['x'] >= -1 and q['y'] >= -1 and q['x'] + q['w'] <= w + 1 and q['y'] + q['h'] <= h + 1 for q in bs)
        over = [a['l'] + '/' + c['l'] for i, a in enumerate(bs) for c in bs[i + 1:] if a['x'] < c['x'] + c['w'] - 1 and c['x'] < a['x'] + a['w'] - 1 and a['y'] < c['y'] + c['h'] - 1 and c['y'] < a['y'] + a['h'] - 1]
        return inside, over
    st = lambda: ev("BI.dev.ev.st")
    print(name, w, 'x', h)
    await step(3)
    check(await st() == 'menu', f'{name}: menu after loading')
    ins, over = layout(await buttons())
    check(ins and not over, f'{name}: menu buttons inside the screen, no overlap {over}')
    await tap_btn(lambda l: l.startswith('NIVÅ'))
    check(await ev("BI.dev.ev.set.level") == 'vanskelig', f'{name}: level button cycles')
    await tap_btn(lambda l: l.startswith('NIVÅ')); await tap_btn(lambda l: l.startswith('NIVÅ'))
    await tap_btn(lambda l: l.startswith('SPRINT'))
    check(await st() == 'race', f'{name}: SPRINT starts the race')
    ins, over = layout(await buttons())
    check(ins, f'{name}: race HUD buttons inside the screen')
    # the start: fast-forward to the gun
    await ev("BI.dev.until(() => BI.dev.ev.race.player.state === 'ski', 30)")
    await step(2)
    cx, cy = w * 0.5, h * 0.62
    # hold = race pace
    await touch('touchStart', [(1, cx, cy)]); await step(20)
    m = await ev("({mode: BI.dev.ev.ctrl.mode, down: BI.dev.ev.ctrl.down, e: BI.dev.ev.ctrl.e, v: BI.dev.ev.race.player.body.v})")
    check(m['mode'] == 'cruise' and m['down'] and abs(m['e'] - 0.92) < 0.01 and m['v'] > 1, f'{name}: touch and hold = race pace ({m})')
    await touch('touchEnd', []); await step(15)
    m = await ev("BI.dev.ev.ctrl.mode")
    check(m == 'glide', f'{name}: lift = glide ({m})')
    # taps in rhythm with the stride = attack (tap when the phase comes round)
    s0 = await ev("BI.dev.ev.ctrl.strokes")
    await touch('touchStart', [(1, cx, cy)]); await step(2); await touch('touchEnd', [])
    for i in range(8):
        k = await ev("(() => { const C = BI.dev.ev.ctrl; return Math.max(1, Math.round(((1 - C.phase) * C.T) * 30)); })()")
        await step(k)
        await touch('touchStart', [(1, cx, cy)]); await step(2); await touch('touchEnd', [])
    m = await ev("({mode: BI.dev.ev.ctrl.mode, strokes: BI.dev.ev.ctrl.strokes, perfect: BI.dev.ev.ctrl.perfect, e: BI.dev.ev.ctrl.e, q: BI.dev.ev.ctrl.q})")
    check(m['mode'] == 'attack' and m['strokes'] - s0 >= 8 and m['perfect'] >= 4 and m['e'] > 1.4, f'{name}: taps in rhythm = attack with perfect plants ({m})')
    # hammering too fast = stumbles (low quality)
    for i in range(8):
        await touch('touchStart', [(1, cx, cy)]); await step(1); await touch('touchEnd', []); await step(1)
    q = await ev("BI.dev.ev.ctrl.q")
    check(q < 0.5, f'{name}: hammering off the beat gives poor plants (q {q:.2f})')
    # to the range (bots ski, the shooting is mine)
    await ev("BI.dev.auto({ski:'good', noShoot:true})")
    await ev("BI.dev.until(() => { const R = BI.dev.ev.race.range; return R && R.ready; }, 900)")
    await step(3)
    check(await ev("BI.dev.ev.race.player.state") == 'mat', f'{name}: at the range, the sight up')
    R = "BI.dev.ev.race.range"
    await touch('touchStart', [(1, cx, cy)]); await step(4)
    a0 = await ev(f"{R}.aim.slice()")
    check(await ev(f"{R}.holding"), f'{name}: touch = hold the breath')
    for i in range(5):
        await touch('touchMove', [(1, cx + (i + 1) * 6, cy)]); await step(1)
    a1 = await ev(f"{R}.aim.slice()")
    gain = await ev("BI.dev.ev.sightGain()")
    check(abs((a1[0] - a0[0]) - 30 * gain) < 30 * gain * 0.6 + 2, f'{name}: drag moves the aim ({a1[0] - a0[0]:.1f} mm for 30 px, expected ~{30 * gain:.1f})')
    await step(10)
    await touch('touchEnd', []); await step(2)
    n = await ev(f"{R}.shots.length")
    check(n == 1, f'{name}: lift = the shot ({n} shot)')
    await step(25)
    # a quick swipe down lowers the rifle (no shot)
    await touch('touchStart', [(1, cx, cy)]); await step(6)
    for i in range(4):
        await touch('touchMove', [(1, cx, cy + (i + 1) * 30)])
    await touch('touchEnd', []); await step(2)
    c = await ev(f"({{n: {R}.shots.length, c: {R}.cancels}})")
    check(c['n'] == 1 and c['c'] >= 1, f'{name}: swipe down = lower the rifle, no shot ({c})')
    await step(35)
    # a second finger lowers the rifle too
    await touch('touchStart', [(1, cx, cy)]); await step(5)
    await touch('touchStart', [(1, cx, cy), (2, cx + 80, cy + 40)]); await step(2)
    await touch('touchEnd', []); await step(2)
    c2 = await ev(f"({{n: {R}.shots.length, c: {R}.cancels}})")
    check(c2['n'] == 1 and c2['c'] >= c['c'] + 1, f'{name}: a second finger = lower the rifle ({c2})')
    # finish the stage: four more holds and releases
    for i in range(12):
        if await ev(f"!{R} || {R}.done"): break
        await ev(f"BI.dev.until(() => {{ const r = {R}; return !r || r.ready; }}, 10)")
        await touch('touchStart', [(1, cx, cy)]); await step(14); await touch('touchEnd', []); await step(3)
    d = await ev(f"({{done: !{R} || {R}.done, misses: BI.dev.ev.race.player.misses}})")
    check(d['done'], f'{name}: five shots taken with touch ({d})')
    # pause, Android back, Escape
    pb = (await buttons())[0]
    await tap(pb['x'] + pb['w'] / 2, pb['y'] + pb['h'] / 2)
    check(await ev("BI.dev.ev.paused"), f'{name}: pause button pauses')
    ins, over = layout(await buttons(True))
    check(ins and not over, f'{name}: pause menu inside, no overlap {over}')
    clock = await ev("BI.dev.ev.race.clock"); await step(10)
    check(await ev("BI.dev.ev.race.clock") == clock, f'{name}: the race clock stops in the pause')
    await ev("history.back()"); await page.wait_for_timeout(300); await step(1)
    check(not await ev("BI.dev.ev.paused"), f'{name}: Android back resumes from the pause')
    await page.keyboard.press('Escape'); await step(1)
    check(await ev("BI.dev.ev.paused"), f'{name}: Escape pauses')
    await tap_btn(lambda l: l == 'FORTSETT', True)
    check(not await ev("BI.dev.ev.paused"), f'{name}: FORTSETT resumes')
    # the rest of the race with the bots, to the results
    await ev("BI.dev.auto({ski:'good', shoot:'good'})")
    t = await ev("BI.dev.until(() => BI.dev.ev.st === 'results', 2400)")
    await step(3)
    r = await ev("({st: BI.dev.ev.st, res: BI.dev.ev.lastResult, rec: BI.records().races})")
    check(r['st'] == 'results' and r['res'] and r['res']['rank'] >= 1 and r['rec'] == 1, f'{name}: whole race to the results (place {r["res"] and r["res"]["rank"]}, {r["res"] and r["res"]["time"]:.0f} s, misses {r["res"] and r["res"]["misses"]})')
    ins, over = layout(await buttons())
    check(ins and not over, f'{name}: results buttons inside, no overlap')
    await tap_btn(lambda l: l == 'MENY')
    check(await st() == 'menu', f'{name}: MENY back to the menu')
    # practice
    await tap_btn(lambda l: l.startswith('SKYTEBANE'))
    check(await st() == 'practice', f'{name}: range practice')
    PR = "BI.dev.ev.prac.R"
    for i in range(10):
        if await ev(f"{PR}.done"): break
        await ev(f"BI.dev.until(() => {PR}.ready, 10)")
        await touch('touchStart', [(1, cx, cy)]); await step(12); await touch('touchEnd', []); await step(3)
    await step(30)
    check(await ev(f"{PR}.done") and await ev("!!BI.dev.ev.analysis"), f'{name}: practice series done, analysis shown')
    ins, over = layout(await buttons())
    check(ins and not over, f'{name}: practice buttons inside, no overlap {over}')
    await tap_btn(lambda l: l == 'NY SERIE')
    check(await ev(f"{PR}.shots.length") == 0, f'{name}: NY SERIE')
    pb = (await buttons())[0]
    await tap(pb['x'] + pb['w'] / 2, pb['y'] + pb['h'] / 2)
    await tap_btn(lambda l: l == 'MENY', True)
    check(await st() == 'menu', f'{name}: pause -> MENY from the practice')
    # the calendar link
    await step(2)
    ok_nav = False
    try:
        kb = [q for q in await buttons() if q['l'] == 'KALENDER'][0]
        async with page.expect_navigation(timeout=5000):
            await touch('touchStart', [(1, kb['x'] + kb['w'] / 2, kb['y'] + kb['h'] / 2)]); await step(1); await touch('touchEnd', [])
        ok_nav = page.url.rstrip('/').endswith(f':{PORT}')
    except Exception as e:
        print('   nav:', e)
    check(ok_nav, f'{name}: KALENDER goes to the calendar ({page.url})')
    errs2 = [e for e in errs if 'Execution context' not in e]
    check(not errs2, f'{name}: no console errors {errs2[:3]}')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for v in PICK: await run(b, v)
        await b.close()
    print(f'{count[0] - len(fails)}/{count[0]} checks passed')
    sys.exit(1 if fails else 0)
asyncio.run(main())
