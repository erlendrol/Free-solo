# Smoke test with real input (CDP touch on phones/tablets, mouse/keyboard on PC): title -> SKIHOPP -> practice -> a hand-played
# jump (hold at the gate, release at the edge, re-touch and balance, lift to land) -> results -> contest round ->
# settings -> calendar link; layouts (buttons on screen, no overlaps), pause/Android back, console errors.
# usage: (server on $L5_PORT, default 8110) python3 luke5/tools/browser_test.py [views: ff tab php pc]
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L5_PORT', '8110')
URL = f'http://127.0.0.1:{PORT}/luke5/index.html'
ALL = {'ff': (1280, 690, 2, True), 'tab': (1280, 800, 2, True), 'php': (412, 780, 2.6, True), 'pc': (1440, 900, 1, False)}
PICK = [a for a in sys.argv[1:] if a in ALL] or list(ALL)
fails = []; oks = [0]
def check(c, msg):
    print(('  ok   ' if c else '  FAIL ') + msg)
    if c: oks[0] += 1
    else: fails.append(msg)
async def run(b, name):
    w, h, dpr, touch = ALL[name]
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and '404' not in m.text else None)
    await page.goto(URL + '?fresh=1&q=low&lang=no')
    await page.wait_for_timeout(1500)
    cdp = await ctx.new_cdp_session(page)
    ev = page.evaluate
    async def down(x, y, i=1):
        if touch: await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': i}]})
        else: await page.mouse.move(x, y); await page.mouse.down()
    async def move(x, y, i=1):
        if touch: await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y, 'id': i}]})
        else: await page.mouse.move(x, y)
    async def up():
        if touch: await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        else: await page.mouse.up()
    async def tap(x, y): await down(x, y); await page.wait_for_timeout(70); await up(); await page.wait_for_timeout(120)
    async def buttons(): return await ev("(G.scene.buttons||[]).filter(b=>!b.hidden).map(b=>({x:b.x,y:b.y,w:b.w,h:b.h,l:(typeof b.label==='function'?b.label():b.label)||b.icon||''}))")
    async def tap_btn(pred):
        for bb in await buttons():
            if pred(bb['l']): await tap(bb['x'] + bb['w'] / 2, bb['y'] + bb['h'] / 2); await page.wait_for_timeout(300); return True
        return False
    async def layout_ok(label):
        bs = await buttons()
        inside = all(bb['x'] >= -1 and bb['y'] >= -1 and bb['x'] + bb['w'] <= w + 1 and bb['y'] + bb['h'] <= h + 1 for bb in bs)
        over = [a['l'] + '/' + c['l'] for i, a in enumerate(bs) for c in bs[i + 1:] if a['x'] < c['x'] + c['w'] - 1 and c['x'] < a['x'] + a['w'] - 1 and a['y'] < c['y'] + c['h'] - 1 and c['y'] < a['y'] + a['h'] - 1]
        check(inside and not over, f'{name} {label}: {len(bs)} buttons on screen, no overlaps {over[:2]}')
    print(name, await ev("({W:G.W,H:G.H,q:G.q().id,scene:G.sceneName,scheme:G.settings.scheme,hill:G.settings.hill})"))
    check(await ev("G.sceneName") == 'title', f'{name}: title scene')
    await layout_ok('title')
    # the title lists the three events; the ski-jump menu is one tap in
    check(await tap_btn(lambda l: l == 'SKIHOPP'), f'{name}: tap SKIHOPP')
    check(await ev("G.sceneName") == 'hopp', f'{name}: the ski-jump menu')
    await layout_ok('hopp')
    # practice
    check(await tap_btn(lambda l: l == 'TRENING'), f'{name}: tap TRENING')
    await page.wait_for_timeout(1500)
    check(await ev("G.sceneName") == 'jump', f'{name}: jump scene')
    await layout_ok('gate')
    # wait for green, hold
    await page.wait_for_function("G.scene.J && G.scene.J.isGreen()", timeout=15000)
    await ev("G.timeScale = 0.15")   # a software renderer draws slowly: play the jump in slow motion
    cx, cy = w * 0.5, h * 0.55
    await down(cx, cy)
    await page.wait_for_timeout(400)
    check(await ev("G.scene.J.phase") == 'inrun', f'{name}: holding the finger starts the inrun')
    # release near the edge
    await page.wait_for_function("G.scene.J.phase !== 'inrun' || G.scene.J.timeToEdge() < 0.05", timeout=90000, polling=10)
    await up()
    await page.wait_for_timeout(150)
    tk = await ev("G.scene.J.take")
    check(tk is not None, f'{name}: release at the edge = take-off {tk and tk["label"]} ({tk and round(tk["err"]*1000)} ms)')
    # re-touch and balance with small moves
    await down(cx, cy)
    for k in range(10):
        await move(cx, cy - 4 + (k % 3) * 3); await page.wait_for_timeout(120)
    check(await ev("G.scene.J.engaged"), f'{name}: re-touch engages the flight')
    await page.wait_for_function("G.scene.J.phase !== 'air' || G.scene.J.timeToTouch() < 0.5", timeout=60000, polling=10)
    await up()
    await ev("G.timeScale = 1")
    await page.wait_for_function("G.scene.state !== 'live'", timeout=30000)
    r = await ev("({ st: G.scene.state, d: G.scene.J.distance, l: G.scene.J.landing && G.scene.J.landing.type })")
    check(r['d'] is not None and r['d'] > 0, f'{name}: landed {r}')
    if r['st'] == 'replay':
        await tap(w / 2, h / 2)
        await page.wait_for_timeout(400)
    await page.wait_for_function("G.scene.state === 'results'", timeout=20000)
    await page.wait_for_timeout(700)
    await layout_ok('results')
    # pause via Android back in a new jump
    check(await tap_btn(lambda l: l == 'HOPP IGJEN'), f'{name}: HOPP IGJEN')
    await page.wait_for_timeout(500)
    await page.go_back(); await page.wait_for_timeout(400)
    check(await ev("G.scene.paused === true"), f'{name}: Android back pauses')
    await layout_ok('pause')
    check(await tap_btn(lambda l: l == 'MENY'), f'{name}: pause -> MENY')
    await page.wait_for_timeout(1200)
    # settings
    check(await tap_btn(lambda l: l == 'INNSTILLINGER'), f'{name}: settings')
    await page.wait_for_timeout(400)
    await layout_ok('settings')
    check(await tap_btn(lambda l: l.startswith('KONTROLL')), f'{name}: change control scheme')
    sch = await ev("G.settings.scheme")
    check(sch == 'glide', f'{name}: scheme now {sch}')
    await tap_btn(lambda l: l.startswith('KONTROLL')); await tap_btn(lambda l: l.startswith('KONTROLL'))
    check(await ev("G.settings.scheme") == 'balance', f'{name}: back to balance')
    check(await tap_btn(lambda l: l == 'TILBAKE'), f'{name}: back to the ski-jump menu')
    await page.wait_for_timeout(1000)
    # contest: first jump screen with rivals on the board
    check(await tap_btn(lambda l: l == 'KONKURRANSE'), f'{name}: KONKURRANSE')
    await page.wait_for_timeout(2000)
    st = await ev("({ m: G.scene.mode, n: G.contest && G.contest.standings().filter(s => s.jumps).length, beat: G.scene.toBeat })")
    check(st['m'] == 'contest' and st['n'] >= 5 and st['beat'], f'{name}: contest with rivals jumped before you and a line to beat {st}')
    await page.go_back(); await page.wait_for_timeout(300)
    await tap_btn(lambda l: l == 'MENY'); await page.wait_for_timeout(1200)
    check(await ev("G.sceneName") == 'hopp', f'{name}: back on the ski-jump menu')
    check(await tap_btn(lambda l: l == 'TILBAKE'), f'{name}: TILBAKE')
    check(await ev("G.sceneName") == 'title', f'{name}: back on the title')
    check(len(errs) == 0, f'{name}: no console errors {errs[:3]}')
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for v in PICK: await run(b, v)
        await b.close()
    print(f"\n{'FAILED ' + str(len(fails)) if fails else 'ALL OK'} ({oks[0]} checks)")
asyncio.run(main())
