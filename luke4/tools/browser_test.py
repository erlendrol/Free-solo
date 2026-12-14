# Browser test (Playwright, WebGL on SwiftShader): five layouts (PC 1280x800 mouse+keyboard, tablet landscape/portrait
# and phone landscape/portrait with CDP touch). Title -> garage -> radio -> drive; countdown; hold left / right /
# both (brake); keyboard; manual paddles and keys; radio; pause (button, Android back, hidden app); continue
# after reload; time up -> continue the leg; the fork (left = E6, right = RV3); finishing a leg (free drive) and
# getting home (trip); menus (free drive, records, settings, how-to); KALENDER -> ../; console errors; frame times.
# usage: (python3 -m http.server $L4_PORT in repo root, default 8107) python3 luke4/tools/browser_test.py [outdir] [views...]
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get('L4_PORT', '8107')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l4_test'
os.makedirs(OUT, exist_ok=True)
BASE = f'http://127.0.0.1:{PORT}'
URL = BASE + '/luke4/index.html'
ALL = {'pc': (1280, 800, 1, False), 'tab_land': (1280, 800, 2, True), 'tab_port': (800, 1280, 2, True), 'phone_land': (915, 412, 2.625, True), 'phone_port': (412, 915, 2.625, True),
       # Firefox on Android: its toolbar takes height
       'ff_tab_land': (1280, 690, 2, True), 'ff_tab_low': (1280, 640, 2, True), 'ff_tab_port': (800, 1180, 2, True),
       'ff_phone_port': (412, 780, 2.625, True), 'ff_phone_land': (915, 360, 2.625, True)}
PICK = sys.argv[2:] or list(ALL)
fails = []
count = [0]
def check(ok, msg):
    count[0] += 1
    print(('  ok   ' if ok else '  FAIL ') + msg)
    if not ok: fails.append(msg)

async def run(b, name):
    w, h, dpr, touch = ALL[name]
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch, locale='nb-NO')
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(1200)
    # keep the frame rate honest on SwiftShader: fixed quality, small canvas (logic is what we test here)
    await page.evaluate("G.settings.quality='low'; G.applyQuality(true); G.MAX_PX=3e5; G.resize(true)")
    cdp = await ctx.new_cdp_session(page)
    async def touch_ev(typ, pts):
        await cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for (i, x, y) in pts]})
    async def down(x, y):
        if touch: await touch_ev('touchStart', [(1, x, y)])
        else: await page.mouse.move(x, y); await page.mouse.down()
    async def up():
        if touch: await touch_ev('touchEnd', [])
        else: await page.mouse.up()
    async def tap(x, y, hold=70):
        await down(x, y); await page.wait_for_timeout(hold); await up(); await page.wait_for_timeout(80)
    async def buttons():
        return await page.evaluate("(G.scene.buttons||[]).filter(b=>!b.hidden).map(b=>({x:b.x+b.w/2,y:b.y+b.h/2,x0:b.x,y0:b.y,x1:b.x+b.w,y1:b.y+b.h,l:(typeof b.label==='function'?b.label():b.label)||'', station:b.station, leg:b.leg||null}))")
    async def tap_button(pred):
        for bb in await buttons():
            if pred(bb):
                await tap(bb['x'], bb['y']); await page.wait_for_timeout(250); return True
        return False
    async def scene(): return await page.evaluate("G.sceneName")
    async def ev(js): return await page.evaluate(js)
    async def wait_run(t=6000):
        for _ in range(t // 100):
            if await ev("G.sceneName==='drive' && G.scene.d.state==='run'"): return True
            await page.wait_for_timeout(100)
        return False
    async def fits():
        bs = await buttons()
        inside = all(bb['x0'] >= -1 and bb['y0'] >= -1 and bb['x1'] <= w + 1 and bb['y1'] <= h + 1 for bb in bs)
        apart = all(not (a['x0'] < c['x1'] - 1 and c['x0'] < a['x1'] - 1 and a['y0'] < c['y1'] - 1 and c['y0'] < a['y1'] - 1)
                    for i, a in enumerate(bs) for c in bs[i + 1:])
        if not apart: print('   overlapping buttons:', [bb['l'] for bb in bs])
        return inside and apart, len(bs)
    async def results_fit():
        # the result card: laid out from its measured text, above the buttons, nothing tiny
        r = await ev("(()=>{const s=G.scene, L=s.resLayout; if(!L) return null; const by=Math.min(...s.buttons.map(b=>b.y)); return {top:L.py, bot:L.py+L.ph, by, k:L.k, cols:L.cols};})()")
        return bool(r) and r['top'] >= -0.5 and r['bot'] <= r['by'] + 0.5 and r['k'] >= 0.6, r
    print(name, await ev("({W:G.W,H:G.H,canvas:G.glCanvas.width+'x'+G.glCanvas.height,portrait:G.portrait})"))
    await page.screenshot(path=f'{OUT}/{name}_01_title.png')
    check(await scene() == 'title', f'{name}: title first')
    f, n = await fits(); check(f and n >= 6, f'{name}: title buttons fit ({n})')
    # ---- title -> garage -> radio -> drive ----
    check(await tap_button(lambda bb: 'KJØR HJEM' in bb['l']), f'{name}: KJØR HJEM')
    check(await scene() == 'garage', f'{name}: garage')
    f, n = await fits(); check(f, f'{name}: garage fits')
    car0 = await ev("G.settings.car")
    await tap_button(lambda bb: bb['l'] == '›')
    check(await ev("G.settings.car") == (car0 + 1) % 4, f'{name}: next car')
    await tap_button(lambda bb: bb['l'] == '‹')
    await page.screenshot(path=f'{OUT}/{name}_02_garage.png')
    await tap_button(lambda bb: 'MOTOREN' in bb['l'])
    await page.wait_for_timeout(300)
    check(await ev("!!G.audio.c && !!G.audio.engine"), f'{name}: rev the engine (audio + engine node)')
    await tap_button(lambda bb: bb['l'] == 'NESTE')
    check(await scene() == 'radio', f'{name}: radio')
    f, n = await fits(); check(f, f'{name}: radio fits')
    await tap_button(lambda bb: bb.get('station') == 2)
    check(await ev("G.settings.station") == 2 and await ev("!!G.audio.seq"), f'{name}: pick a station, music plays')
    await page.screenshot(path=f'{OUT}/{name}_03_radio.png')
    await tap_button(lambda bb: 'KJØR' in bb['l'])
    check(await scene() == 'drive' and await ev("G.scene.d.state") == 'count', f'{name}: countdown')
    check(await ev("G.W") == w and await ev("G.H") == h, f'{name}: size unchanged after the fullscreen request')
    await page.wait_for_timeout(400)
    await page.screenshot(path=f'{OUT}/{name}_04_count.png')
    check(await wait_run(), f'{name}: KJØR! after the countdown')
    await page.wait_for_timeout(500)
    check(await ev("G.scene.d.p.v") > 3, f'{name}: throttle is automatic')
    # ---- steering: hold left, right, both = brake ----
    await ev("G.scene.d.p.v=25")
    if touch:
        await touch_ev('touchStart', [(1, w * 0.2, h * 0.7)]); await page.wait_for_timeout(350)
        st = await ev("({s:G.scene.d.p.steer, i:G.scene.d.input.steer})")
        await touch_ev('touchEnd', []); await page.wait_for_timeout(250)
        check(st['i'] == -1 and st['s'] < -0.6, f'{name}: hold left half steers left {st}')
        await touch_ev('touchStart', [(2, w * 0.8, h * 0.7)]); await page.wait_for_timeout(350)
        st = await ev("({s:G.scene.d.p.steer, i:G.scene.d.input.steer})")
        await touch_ev('touchEnd', []); await page.wait_for_timeout(250)
        check(st['i'] == 1 and st['s'] > 0.6, f'{name}: hold right half steers right {st}')
        await ev("G.scene.d.p.v=40")
        v0 = await ev("G.scene.d.p.v")
        await touch_ev('touchStart', [(3, w * 0.2, h * 0.7), (4, w * 0.8, h * 0.7)]); await page.wait_for_timeout(400)
        st = await ev("({b:G.scene.d.input.brake, i:G.scene.d.input.steer, v:G.scene.d.p.v})")
        await page.screenshot(path=f'{OUT}/{name}_05_brake.png')
        await touch_ev('touchEnd', []); await page.wait_for_timeout(200)
        check(st['b'] == 1 and st['i'] == 0 and st['v'] < v0, f'{name}: both halves brake {st} from {v0:.1f}')
    else:
        await page.keyboard.down('ArrowLeft'); await page.wait_for_timeout(300)
        s1 = await ev("G.scene.d.p.steer"); await page.keyboard.up('ArrowLeft')
        await page.keyboard.down('KeyD'); await page.wait_for_timeout(300)
        s2 = await ev("G.scene.d.p.steer"); await page.keyboard.up('KeyD')
        check(s1 < -0.5 and s2 > 0.5, f'{name}: arrows / WASD steer ({s1:.2f}, {s2:.2f})')
        await ev("G.scene.d.p.v=40")
        await page.keyboard.down('Space'); await page.wait_for_timeout(400)
        st = await ev("({b:G.scene.d.input.brake, v:G.scene.d.p.v})"); await page.keyboard.up('Space')
        check(st['b'] == 1 and st['v'] < 40, f'{name}: Space brakes {st}')
        await page.mouse.move(w * 0.2, h * 0.7); await page.mouse.down(); await page.wait_for_timeout(300)
        s3 = await ev("G.scene.d.input.steer"); await page.mouse.up()
        check(s3 == -1, f'{name}: mouse on the left half steers too')
    # ---- radio ----
    st0 = await ev("G.audio.station")
    if touch:
        r = await ev("G.hud.L.radio"); await tap(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2)
    else:
        await page.keyboard.press('KeyR'); await page.wait_for_timeout(150)
    check(await ev("G.audio.station") == (st0 + 1) % 4, f'{name}: switch station while driving')
    await page.screenshot(path=f'{OUT}/{name}_06_drive.png')
    # ---- pause: button, Android back, hidden ----
    pb = await ev("G.hud.L.pause")
    await tap(pb['x'] + pb['w'] / 2, pb['y'] + pb['h'] / 2)
    check(await ev("G.scene.paused"), f'{name}: pause button')
    f, n = await fits(); check(f and n == 4, f'{name}: pause menu fits')
    await page.screenshot(path=f'{OUT}/{name}_07_pause.png')
    await page.evaluate("history.back()"); await page.wait_for_timeout(400)
    check(not await ev("G.scene.paused") and await scene() == 'drive', f'{name}: Android back resumes')
    await page.evaluate("history.back()"); await page.wait_for_timeout(400)
    check(await ev("G.scene.paused"), f'{name}: Android back pauses')
    await tap_button(lambda bb: bb['l'] == 'FORTSETT')
    check(not await ev("G.scene.paused"), f'{name}: FORTSETT')
    await ev("Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))")
    check(await ev("G.scene.paused"), f'{name}: pauses when the app is hidden')
    await ev("Object.defineProperty(document,'hidden',{value:false,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))")
    await tap_button(lambda bb: bb['l'] == 'FORTSETT')
    # ---- manual paddles / keys ----
    await ev("G.settings.gearbox='manual'; G.settings.car=0; G.saveSettings(); G.setScene('drive',{mode:'free', leg:'oslo'})")
    await wait_run()
    await page.wait_for_timeout(300)
    await ev("G.scene.d.p.v=30")
    g0 = await ev("G.scene.d.p.gear")
    if touch:
        check(await ev("G.scene.manualTouch"), f'{name}: paddles shown with a manual box on touch')
        u = await ev("G.hud.L.up"); await tap(u['x'] + u['w'] / 2, u['y'] + u['h'] / 2)
    else:
        await page.keyboard.press('KeyE'); await page.wait_for_timeout(150)
    g1 = await ev("G.scene.d.p.gear")
    check(g1 == g0 + 1, f'{name}: shift up {g0}->{g1}')
    await page.wait_for_timeout(250)
    await ev("G.scene.d.p.v=12")
    if touch:
        dd = await ev("G.hud.L.down"); await tap(dd['x'] + dd['w'] / 2, dd['y'] + dd['h'] / 2)
    else:
        await page.keyboard.press('KeyQ'); await page.wait_for_timeout(150)
    check(await ev("G.scene.d.p.gear") == g1 - 1, f'{name}: shift down')
    await page.screenshot(path=f'{OUT}/{name}_08_manual.png')
    await ev("G.settings.gearbox='auto'; G.saveSettings()")
    # ---- finishing a leg in free drive ----
    await ev("(()=>{const d=G.scene.d; d.p.z=d.track.checkpoints[0]-30; d.p.v=40; d.legT=61; d.p.x=d.startX(d.track.seg(d.p.z)); d.traffic.length=0; d.trafficOn=false;})()")
    for _ in range(60):
        if await ev("!!G.scene.results"): break
        await page.wait_for_timeout(200)
    check(await ev("G.scene.results && G.scene.results.kind") == 'leg', f'{name}: free drive leg finished -> results')
    check(await ev("!!G.progress.d.best.oslo"), f'{name}: leg time recorded')
    await page.screenshot(path=f'{OUT}/{name}_09_legdone.png')
    f, n = await fits(); check(f and n == 2, f'{name}: result buttons fit')
    f, r = await results_fit(); check(f, f'{name}: leg result card fits {r}')
    await tap_button(lambda bb: bb['l'] == 'MENY')
    check(await scene() == 'title', f'{name}: back to the menu')
    # ---- trip: continue after reload ----
    await ev("G.store.del('run'); G.setScene('drive',{mode:'trip'})")
    await wait_run()
    await ev("G.scene.d.p.z=900")
    await page.wait_for_timeout(2600)
    z0 = await ev("G.scene.d.p.z")
    await page.reload(); await page.wait_for_timeout(1200)
    await page.evaluate("G.settings.quality='low'; G.applyQuality(true); G.MAX_PX=3e5; G.resize(true)")
    check(await scene() == 'title', f'{name}: after reload: title')
    bs = await buttons()
    check(any('FORTSETT TUREN' in bb['l'] for bb in bs), f'{name}: FORTSETT TUREN offered')
    await tap_button(lambda bb: 'FORTSETT TUREN' in bb['l'])
    check(await scene() == 'drive' and abs(await ev("G.scene.d.p.z") - z0) < 260, f'{name}: continues where it was saved')
    await wait_run()
    # ---- the fork: keep right -> RV3 ----
    await ev("(()=>{const d=G.scene.d; d.p.z=d.track.forkS-60; d.p.x=4.2; d.p.v=30; d.traffic.length=0; d.trafficOn=false;})()")
    for _ in range(40):
        if await ev("G.scene.d.chosen"): break
        await page.wait_for_timeout(150)
    check(await ev("G.scene.d.route") == 'rv3' and await ev("G.scene.d.track.legIds[1]") == 'glomma', f'{name}: keep right at the fork -> RV3 Østerdalen')
    await page.screenshot(path=f'{OUT}/{name}_10_fork.png')
    # ---- time up -> continue the leg ----
    await ev("G.scene.d.timeLeft=0.3")
    for _ in range(30):
        if await ev("!!G.scene.results"): break
        await page.wait_for_timeout(150)
    check(await ev("G.scene.results && G.scene.results.kind") == 'timeup', f'{name}: time up')
    await page.screenshot(path=f'{OUT}/{name}_11_timeup.png')
    f, r = await results_fit(); check(f, f'{name}: time-up card fits {r}')
    leg = await ev("G.scene.d.legIdx")
    await tap_button(lambda bb: 'FORTSETT' in bb['l'])
    check(await scene() == 'drive' and await ev("G.scene.d.legIdx") == leg and await ev("G.scene.d.timeLeft") > 60, f'{name}: continue the leg with fresh time')
    # ---- getting home ----
    await wait_run()
    await ev("(()=>{const d=G.scene.d; const T=d.track; d.p.z=T.checkpoints[T.checkpoints.length-1]-40; d.legIdx=T.legs.length-1; d.p.v=30; d.p.x=d.startX(T.seg(d.p.z)); d.traffic.length=0; d.trafficOn=false; G.render.setLeg('trondheim');})()")
    for _ in range(100):
        if await ev("!!G.scene.results"): break
        await page.wait_for_timeout(200)
    check(await ev("G.scene.results && G.scene.results.kind") == 'home', f'{name}: home -> results')
    await page.wait_for_timeout(600)
    await page.screenshot(path=f'{OUT}/{name}_12_home.png')
    f, r = await results_fit(); check(f, f'{name}: home card fits {r}')
    f, n = await fits(); check(f, f'{name}: home buttons fit')
    check(await ev("G.loadRun(G.store)") is None, f'{name}: the saved trip is cleared when home')
    await tap_button(lambda bb: bb['l'] == 'MENY')
    # ---- menus ----
    for label, sc in [('FRI KJØRING', 'legs'), ('REKORDER', 'records'), ('INNSTILLINGER', 'settings'), ('SLIK KJØRER DU', 'howto')]:
        await tap_button(lambda bb, l=label: l in bb['l'])
        ok = await scene() == sc
        f, n = await fits()
        check(ok and f, f'{name}: {sc} opens and fits')
        await page.screenshot(path=f'{OUT}/{name}_13_{sc}.png')
        if sc == 'settings':
            low = await ev("Math.max(...G.scene.buttons.filter(b=>b.label!=='TILBAKE').map(b=>b.y+b.h)) <= G.H-G.safe.b-52*G.u-8*G.u")
            check(low, f'{name}: settings buttons clear the help line')
            before = await ev("JSON.stringify(G.settings)")
            for lab in ['STYRING', 'GIRKASSE', 'FART I', 'VIBRASJON', 'MUSIKK']:
                await tap_button(lambda bb, l=lab: bb['l'].startswith(l))
            after = await ev("JSON.stringify(G.settings)")
            check(before != after and await ev("G.store.get('settings',{}).steer") == 'tilt', f'{name}: settings change and are saved')
            await ev("G.settings.steer='touch'; G.settings.gearbox='auto'; G.settings.units='kmh'; G.settings.haptics=true; G.saveSettings()")
        if sc == 'legs':
            bs = await buttons()
            check(sum(1 for bb in bs if bb['leg']) == 8, f'{name}: eight legs listed')
        await tap_button(lambda bb: bb['l'] == 'TILBAKE')
        check(await scene() == 'title', f'{name}: back from {sc}')
    # tilt is off by default: device tilt does nothing
    await ev("G.input.tilt.ok=true; G.input.tilt.gamma=30; G.input.tilt.beta=30")
    await ev("G.setScene('drive',{mode:'free', leg:'oslo'})")
    await wait_run()
    check(await ev("G.scene.d.input.steer") == 0, f'{name}: tilt ignored when steering by touch')
    await ev("G.scene.toMenu()")
    # frame times (headless rasterises WebGL on the CPU; numbers are pessimistic)
    st = await ev("G.stats ? G.stats(120) : null")
    print(f'  frame interval avg {st["avg"]:.1f} ms, js {st["js"]:.2f} ms per frame' if st else '  no frame stats')
    # ---- calendar ----
    if name == 'pc':
        await tap_button(lambda bb: bb['l'] == 'KALENDER')
        await page.wait_for_timeout(600)
        check(page.url.rstrip('/').endswith(f'{PORT}') or page.url.endswith(f'{PORT}/'), f'{name}: KALENDER -> ../ ({page.url})')
    else:
        await page.evaluate("history.back()"); await page.wait_for_timeout(600)
        check(not page.url.endswith('index.html') and '/luke4/' not in page.url, f'{name}: Android back from the title -> calendar ({page.url})')
    check(not errs, f'{name}: no console errors {errs[:3]}')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for v in PICK:
            await run(b, v)
        await b.close()
    print(f'{count[0] - len(fails)}/{count[0]} checks passed')
    if fails: print('FAILED:\n  ' + '\n  '.join(fails))
asyncio.run(main())
