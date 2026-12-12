# Browser test: layouts on six screens, touch (one finger, several fingers at once), mouse, keyboard, every event
# with real input, pause + Android back + auto-pause on hide, continue after reload, full competitions with 1 and
# 4 players (players driven by the events' own bots), the calendar link and console errors.
# usage: (python3 -m http.server $L5_PORT in repo root, default 8108) python3 luke5/tools/browser_test.py [outdir] [views...]
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get('L5_PORT', '8108')
OUT = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1] in ('tab', 'ff', 'tabp', 'phl', 'php', 'pc') else '/tmp/l5_test'
os.makedirs(OUT, exist_ok=True)
BASE = f'http://127.0.0.1:{PORT}'
URL = BASE + '/luke5/index.html'
ALL = {'tab': (1280, 800, 2, True), 'ff': (1280, 690, 2, True), 'tabp': (800, 1180, 2, True), 'phl': (915, 412, 2.625, True), 'php': (412, 780, 2.625, True), 'pc': (1440, 900, 1, False)}
PICK = [a for a in sys.argv[1:] if a in ALL] or list(ALL)
AUTO = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'autoplay.js')).read()
fails = []
counts = {'ok': 0}
def check(ok, msg):
    print(('  ok   ' if ok else '  FAIL ') + msg)
    if ok: counts['ok'] += 1
    else: fails.append(msg)

async def run(b, name):
    w, h, dpr, touch = ALL[name]
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and '404' not in m.text else None)
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(900)
    await page.add_script_tag(content=AUTO)
    cdp = await ctx.new_cdp_session(page)
    ev = page.evaluate
    print(name, await ev("({W:G.W,H:G.H,rs:+G.rs.toFixed(2),canvas:G.canvas.width+'x'+G.canvas.height,portrait:G.portrait,q:G.q().id})"))
    async def touches(typ, pts):
        await cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for (i, x, y) in pts]})
    async def down(x, y):
        if touch: await touches('touchStart', [(1, x, y)])
        else: await page.mouse.move(x, y); await page.mouse.down()
    async def up():
        if touch: await touches('touchEnd', [])
        else: await page.mouse.up()
    async def tap(x, y, hold=60):
        await down(x, y); await page.wait_for_timeout(hold); await up(); await page.wait_for_timeout(80)
    async def buttons():
        return await ev("(G.scene.buttons||[]).filter(b=>!b.hidden).map(b=>({x:b.x,y:b.y,w:b.w,h:b.h,l:(typeof b.label==='function'?b.label():b.label)||b.icon||''}))")
    async def tap_btn(pred):
        for bb in await buttons():
            if pred(bb['l']):
                await tap(bb['x'] + bb['w'] / 2, bb['y'] + bb['h'] / 2); await page.wait_for_timeout(250); return True
        return False
    async def scene(): return await ev("G.sceneName")
    async def layout_ok(label):
        bs = await buttons()
        inside = all(bb['x'] >= -1 and bb['y'] >= -1 and bb['x'] + bb['w'] <= w + 1 and bb['y'] + bb['h'] <= h + 1 for bb in bs)
        over = []
        for i in range(len(bs)):
            for j in range(i + 1, len(bs)):
                a, c = bs[i], bs[j]
                if a['x'] < c['x'] + c['w'] - 1 and c['x'] < a['x'] + a['w'] - 1 and a['y'] < c['y'] + c['h'] - 1 and c['y'] < a['y'] + a['h'] - 1: over.append(a['l'] + '/' + c['l'])
        check(inside and not over, f'{name}: {label} buttons inside the screen, none overlapping {over if over else ""}')
    # ---------- title and menus ----------
    check(await scene() == 'title', f'{name}: title first')
    await layout_ok('title')
    await page.screenshot(path=f'{OUT}/{name}_01_title.png')
    for sc in ['settings', 'records']:
        await ev(f"G.setScene('{sc}')"); await page.wait_for_timeout(300); await layout_ok(sc)
    await ev("G.setScene('title')"); await page.wait_for_timeout(300)
    check(await tap_btn(lambda l: l == 'MESTERSKAP') and await scene() == 'setup', f'{name}: MESTERSKAP opens the setup')
    await layout_ok('setup')
    # tap the second card: CPU -> player, again -> CPU
    card = await ev("G.scene.cards[1]")
    await tap(card['x'] + card['w'] / 2, card['y'] + card['h'] * 0.35)
    h1 = await ev("G.scene.humans.slice()")
    await tap(card['x'] + card['w'] / 2, card['y'] + card['h'] * 0.35)
    h2 = await ev("G.scene.humans.slice()")
    check(h1 == [True, True, False, False] and h2 == [True, False, False, False], f'{name}: tapping a card switches player/CPU {h1} {h2}')
    await page.screenshot(path=f'{OUT}/{name}_02_setup.png')
    check(await tap_btn(lambda l: 'START' in l) and await scene() == 'event', f'{name}: TIL START! starts the competition')
    # CPU jumps come first: skip them with SPOL until the player's turn
    for i in range(10):
        st = await ev("G.scene.state")
        if st == 'intro': break
        if st == 'cpu': await tap_btn(lambda l: l == 'SPOL')
        elif st == 'after': await ev("G.scene.toNext()")
        await page.wait_for_timeout(300)
    check(await ev("G.scene.state") == 'intro' and await ev("G.scene.turn.seats[0]") == 0, f'{name}: after the CPU jumps (SPOL) it is the player\'s turn, intro card with a live demo')
    await layout_ok('intro')
    await page.wait_for_timeout(1500)
    await page.screenshot(path=f'{OUT}/{name}_03_intro.png')
    # ---------- SKIHOPP with real input ----------
    check(await tap_btn(lambda l: l == 'START') and await ev("G.scene.state") == 'play', f'{name}: START begins the jump')
    if touch:
        # press on the edge: wait (in page time) until the jumper is close
        await ev("new Promise(r=>{const f=()=>{const s=G.scene.run.sim; if(s.phase==='inrun'&&s.timeToEdge()<0.06) r(); else requestAnimationFrame(f);}; f();})")
        await down(w * 0.5, h * 0.55)
    else:
        await ev("new Promise(r=>{const f=()=>{const s=G.scene.run.sim; if(s.phase==='inrun'&&s.timeToEdge()<0.06) r(); else requestAnimationFrame(f);}; f();})")
        await page.keyboard.down('Space')
    await page.wait_for_timeout(350)
    st = await ev("({ph:G.scene.run.sim.phase,q:G.scene.run.sim.takeoffQ,a:G.scene.run.sim.a,hold:G.scene.run.sim.hold})")
    check(st['ph'] == 'air' and st['q'] > 0.5 and st['hold'] and st['a'] > 0.35, f'{name}: press on the edge = good take-off, holding leans forward {st}')
    await page.screenshot(path=f'{OUT}/{name}_04_flight.png')
    a1 = await ev("G.scene.run.sim.a")
    if touch: await up()
    else: await page.keyboard.up('Space')
    await page.wait_for_timeout(450)
    a2 = await ev("G.scene.run.sim.a")
    check(a2 < a1, f'{name}: releasing lets the body come back up ({a1:.2f} -> {a2:.2f})')
    # land: tap shortly before touchdown
    await ev("new Promise(r=>{const f=()=>{const s=G.scene.run.sim; if(s.phase!=='air'||(s.flightT>1&&s.timeToTouch()<0.28)) r(); else requestAnimationFrame(f);}; f();})")
    if touch: await tap(w * 0.5, h * 0.55, 40)
    else: await page.keyboard.press('Space')
    await page.wait_for_timeout(300)
    land = await ev("G.scene.run.sim.landing")
    check(land is not None and land['kind'] in ('telemark', 'early'), f'{name}: a tap just before touchdown = telemark ({land and land["kind"]}, {land and land["d"]:.1f} m)')
    # pause button, Android back, auto-pause on hide
    pb = [bb for bb in await buttons() if bb['l'] == 'pause']
    if pb:
        await tap(pb[0]['x'] + pb[0]['w'] / 2, pb[0]['y'] + pb[0]['h'] / 2)
        check(await ev("G.scene.paused"), f'{name}: pause button pauses')
        await layout_ok('pause menu')
        await page.go_back(); await page.wait_for_timeout(300)
        check(not await ev("G.scene.paused") and await scene() == 'event', f'{name}: Android back resumes (and stays in the game)')
        await ev("Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))")
        await page.wait_for_timeout(100)
        hid = await ev("G.scene.paused || G.scene.state==='after'")
        await ev("Object.defineProperty(document,'hidden',{value:false,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))")
        check(hid, f'{name}: hiding the app pauses the event')
        await ev("if (G.scene.paused) G.scene.resume()")
    await ev("new Promise(r=>{const f=()=>{ if(G.scene.state==='after') r(); else requestAnimationFrame(f);}; f();})")
    await page.wait_for_timeout(700)
    await page.screenshot(path=f'{OUT}/{name}_05_after.png')
    check(await ev("!!G.champ.partial.jumps[0] && G.champ.partial.jumps[0].length===1"), f'{name}: the jump is recorded')
    # ---------- continue after reload ----------
    await page.reload(); await page.wait_for_timeout(900)
    await page.add_script_tag(content=AUTO)
    labels = [bb['l'] for bb in await buttons()]
    check(await scene() == 'title' and any('FORTSETT' in l for l in labels), f'{name}: after a reload the title offers FORTSETT')
    await tap_btn(lambda l: 'FORTSETT' in l)
    await page.wait_for_timeout(400)
    check(await scene() == 'event' and await ev("G.champ.partial && G.champ.partial.jumps[0] && G.champ.partial.jumps[0].length===1"), f'{name}: continuing keeps the jumps done so far')
    # ---------- SKØYTER: two players at once (multitouch on touch screens, two key sets on PC) ----------
    await ev("G.champ = new G.Champ({mode:'single', events:['skoyter'], humans:[true,true,false,false], seed:7}); G.setScene('event')")
    await page.wait_for_timeout(300)
    check(await ev("G.scene.state==='intro' && G.scene.turn.seats.join()==='0,1'"), f'{name}: skating heat RØD mot BLÅ (after the CPU heat)')
    await layout_ok('skating intro')
    await tap_btn(lambda l: l == 'START')
    await ev("new Promise(r=>{const f=()=>{const s=G.scene.run.sim; if(s.phase==='race') r(); else requestAnimationFrame(f);}; f();})")
    await page.wait_for_timeout(250)
    if touch:
        # both players' left feet at the same time, then both right feet
        for k in range(6):
            xs = [(1, w * 0.12, h * 0.7), (2, w * 0.62, h * 0.7)] if k % 2 == 0 else [(1, w * 0.38, h * 0.7), (2, w * 0.88, h * 0.7)]
            await touches('touchStart', xs); await page.wait_for_timeout(30); await touches('touchEnd', []); await page.wait_for_timeout(180)
    else:
        for k in range(6):
            await page.keyboard.press('KeyA' if k % 2 == 0 else 'KeyD'); await page.keyboard.press('ArrowLeft' if k % 2 == 0 else 'ArrowRight'); await page.wait_for_timeout(330)
    sk = await ev("G.scene.run.sim.sk.map(k=>({p:k.pushes,v:+k.v.toFixed(1),foot:k.lastFoot}))")
    check(all(k['p'] >= 5 and k['v'] > 3 for k in sk), f'{name}: two players skate at once, each with their own half/keys {sk}')
    await page.screenshot(path=f'{OUT}/{name}_06_skate2p.png')
    # four fingers: two on each half do not confuse the halves
    if touch:
        p0 = await ev("G.scene.run.sim.sk.map(k=>k.pushes)")
        await touches('touchStart', [(1, w * 0.1, h * 0.6), (2, w * 0.4, h * 0.6), (3, w * 0.6, h * 0.6), (4, w * 0.9, h * 0.6)])
        await page.wait_for_timeout(60)
        held = await ev("[G.input.held('sk0'), G.input.held('sk1')]")
        await touches('touchEnd', []); await page.wait_for_timeout(100)
        check(held == [2, 2], f'{name}: four fingers -> two held on each player\'s half {held}')
    # ---------- SLALÅM: hold left / right / both ----------
    await ev("G.champ = new G.Champ({mode:'single', events:['slalam'], humans:[true,false,false,false], seed:7}); G.setScene('event')")
    await page.wait_for_timeout(300); await tap_btn(lambda l: l == 'START')
    await ev("new Promise(r=>{const f=()=>{const s=G.scene.run.sim; if(s.phase==='run') r(); else requestAnimationFrame(f);}; f();})")
    if touch:
        await touches('touchStart', [(1, w * 0.2, h * 0.6)]); await page.wait_for_timeout(200)
        lr1 = await ev("[G.scene.run.sim.L, G.scene.run.sim.R]")
        await touches('touchStart', [(1, w * 0.2, h * 0.6), (2, w * 0.8, h * 0.6)]); await page.wait_for_timeout(200)
        lr2 = await ev("[G.scene.run.sim.L, G.scene.run.sim.R, G.scene.run.sim.plow]")
        await touches('touchEnd', [(1, w * 0.2, h * 0.6)]); await page.wait_for_timeout(100)
        await touches('touchEnd', []); await page.wait_for_timeout(150)
    else:
        await page.keyboard.down('ArrowLeft'); await page.wait_for_timeout(200)
        lr1 = await ev("[G.scene.run.sim.L, G.scene.run.sim.R]")
        await page.keyboard.down('ArrowRight'); await page.wait_for_timeout(200)
        lr2 = await ev("[G.scene.run.sim.L, G.scene.run.sim.R, G.scene.run.sim.plow]")
        await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight'); await page.wait_for_timeout(150)
    lr3 = await ev("[G.scene.run.sim.L, G.scene.run.sim.R, G.scene.run.sim.tuck]")
    check(lr1 == [True, False] and lr2 == [True, True, True] and lr3[0] is False and lr3[1] is False, f'{name}: slalom: left = carve left {lr1}, both = snowplough {lr2}, none = tuck {lr3}')
    await page.wait_for_timeout(1500)
    await page.screenshot(path=f'{OUT}/{name}_07_slalom.png')
    # ---------- SKISKYTING: strides and the range ----------
    await ev("G.champ = new G.Champ({mode:'single', events:['skiskyting'], humans:[true,false,false,false], seed:7}); G.setScene('event')")
    await page.wait_for_timeout(300); await tap_btn(lambda l: l == 'START')
    await ev("new Promise(r=>{const f=()=>{const s=G.scene.run.sim; if(s.phase==='ski') r(); else requestAnimationFrame(f);}; f();})")
    for k in range(5):
        if touch: await tap(w * (0.2 if k % 2 == 0 else 0.8), h * 0.6, 40)
        else: await page.keyboard.press('ArrowLeft' if k % 2 == 0 else 'ArrowRight')
        await page.wait_for_timeout(330)
    bi = await ev("({p:G.scene.run.sim.pushes, v:+G.scene.run.sim.v.toFixed(1)})")
    check(bi['p'] >= 4 and bi['v'] > 2, f'{name}: biathlon strides left/right {bi}')
    # jump to the range and shoot by holding and releasing
    await ev("(()=>{const s=G.scene.run.sim; s.s=199.5; s.v=3;})()")
    await ev("new Promise(r=>{const f=()=>{const s=G.scene.run.sim; if(s.phase==='range'&&s.aim.phase==='aim') r(); else requestAnimationFrame(f);}; f();})")
    for k in range(5):
        await ev("new Promise(r=>{const f=()=>{const A=G.scene.run.sim.aim; if(A.phase==='aim'||G.scene.run.sim.phase!=='range') r(); else requestAnimationFrame(f);}; f();})")
        if touch: await down(w * 0.5, h * 0.5)
        else: await page.keyboard.down('Space')
        await page.wait_for_timeout(700)
        if k == 0: await page.screenshot(path=f'{OUT}/{name}_08_range.png')
        if touch: await up()
        else: await page.keyboard.up('Space')
        await page.wait_for_timeout(150)
    shots = await ev("G.scene.run.sim.shots")
    check(len(shots) == 5 and sum(1 for s in shots if s) >= 3, f'{name}: five shots by press-hold-release, hits {shots}')
    # ---------- full competitions: one player and four players, driven by bots ----------
    for humans in ([True, False, False, False], [True, True, True, True]):
        await ev("h => { G.champ = new G.Champ({mode:'champ', level:1, humans:h, seed:31}); G.setScene('event'); window.__auto(8); }", humans)
        for i in range(240):
            await page.wait_for_timeout(500)
            if await scene() == 'podium': break
        nh = sum(humans)
        check(await scene() == 'podium', f'{name}: full championship with {nh} player(s) reaches the podium ({len(await ev("window.__log"))} turns)')
        check(await ev("window.__log.filter(l=>l.startsWith('ERR')).length") == 0, f'{name}: no errors in the turn flow ({nh}P)')
        await ev("clearInterval(window.__ai)")
    await page.wait_for_timeout(1200)
    await layout_ok('podium')
    await page.screenshot(path=f'{OUT}/{name}_09_podium.png')
    await ev("G.setScene('medals')"); await page.wait_for_timeout(500)
    await page.screenshot(path=f'{OUT}/{name}_10_medals.png')
    await ev("G.setScene('records')"); await page.wait_for_timeout(500)
    recs = await ev("G.EVENTS.map(e=>G.records.d[e.id].length)")
    check(sum(recs) > 0, f'{name}: records saved from the players\' results {recs}')
    await page.screenshot(path=f'{OUT}/{name}_11_records.png')
    # back from the title goes to the calendar
    await ev("G.setScene('title')"); await page.wait_for_timeout(300)
    await tap_btn(lambda l: l == 'KALENDER')
    await page.wait_for_timeout(700)
    check(page.url.rstrip('/').endswith(f':{PORT}') or page.url.endswith('/'), f'{name}: KALENDER goes to the calendar ({page.url})')
    check(not errs, f'{name}: no console errors {errs[:3]}')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required', '--disable-sync', '--no-first-run'])
        for v in PICK: await run(b, v)
        await b.close()
    print(f"\n{counts['ok']} ok, {len(fails)} failed")
    for f in fails: print('  -', f)
    sys.exit(1 if fails else 0)
asyncio.run(main())
