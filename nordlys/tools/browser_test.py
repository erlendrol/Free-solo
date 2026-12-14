# Browser test: layouts, multitouch flippers (lower + upper move together), plunger, nudge, pause/back, settings incl.
# GRAPHICS MODERN/1992, continue after reload, old saves discarded, forced mode / lock multiball / wizard,
# tram -> reindeer sleigh -> chimney delivery, 10% slow table clock, full game flow, errors, frame time,
# CALENDAR menu item + Android back on the title -> '../'.
# usage: (python3 -m http.server 8092 in repo root) [NORDLYS_PORT=8092] python3 nordlys/tools/browser_test.py [outdir] [view names]
import asyncio, sys, json, os
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pb_shots'
import os; os.makedirs(OUT, exist_ok=True)
URL = 'http://localhost:' + os.environ.get('NORDLYS_PORT', '8092') + '/nordlys/index.html'
VIEWS = [(1280, 800, 1, False, 'tab_land_pc'), (800, 1280, 2, True, 'tab_port'), (915, 412, 2.625, True, 'phone_land'), (412, 915, 2.625, True, 'phone_port'), (1280, 800, 2, True, 'tab_land_touch')]
if len(sys.argv) > 2: VIEWS = [v for v in VIEWS if v[4] in sys.argv[2].split(',')]
fails = []
def check(ok, msg):
    if not ok: fails.append(msg); print('  FAIL', msg)

async def run(b, w, h, dpr, touch, name):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch, locale='nb-NO')
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(700)
    cdp = await ctx.new_cdp_session(page)
    k = await page.evaluate("innerWidth / G.W")
    async def touchpts(typ, pts):
        await cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x * k, 'y': y * k, 'id': i} for (i, x, y) in pts]})
    async def tap(x, y, hold=60):
        if touch:
            await touchpts('touchStart', [(9, x, y)]); await page.wait_for_timeout(hold); await touchpts('touchEnd', [])
        else:
            await page.mouse.click(x * k, y * k)
    async def tap_button(label_pred):
        bt = await page.evaluate("G.scene.buttons.map(b=>({x:b.x+b.w/2,y:b.y+b.h/2,l:(typeof b.label==='function'?b.label():b.label)}))")
        for bb in bt:
            if label_pred(bb['l']):
                await tap(bb['x'], bb['y']); return True
        return False
    lay = await page.evaluate("({W:G.W,H:G.H,scale:G.scale,portrait:G.portrait,view:G.L.view,dmd:G.L.dmd})")
    print(name, lay)
    await page.screenshot(path=f'{OUT}/{name}_1_title.png')
    # ---- start (one tap) ----
    # tap anywhere that is not a button (the logo / table area) starts a game
    spot = await page.evaluate("(()=>{ if (G.portrait) return {x:G.W/2, y:G.L.top.h+30}; return {x:G.L.view.x+G.L.view.w/2, y:G.H/2}; })()")
    await tap(spot['x'], spot['y'])
    await page.wait_for_timeout(900)
    check(await page.evaluate("G.sceneName") == 'game', name + ' in game after one tap anywhere')
    await page.wait_for_timeout(300)
    await page.screenshot(path=f'{OUT}/{name}_2_serve.png')
    W = lay['W']; H = lay['H']; vy = lay['view']['y']
    if touch:
        # plunger: hold anywhere, release
        await touchpts('touchStart', [(1, W * 0.7, H * 0.6)])
        await page.wait_for_timeout(650)
        pull = await page.evaluate("G.scene.g.w.plungerPull")
        await page.screenshot(path=f'{OUT}/{name}_3_pull.png')
        await touchpts('touchEnd', [])
        await page.wait_for_timeout(120)
        st = await page.evaluate("(()=>{const b=G.scene.g.w.balls[0];return {vy:b.vy,y:b.y,state:G.scene.g.state}})()")
        check(pull > 0.4, f'{name} plunger pull {pull}')
        check(st['vy'] < -100 or st['y'] < 560, f'{name} ball launched {st}')
        await page.wait_for_timeout(1500)
        # multitouch: both flippers at once
        await touchpts('touchStart', [(1, W * 0.2, H * 0.8)])
        await touchpts('touchStart', [(1, W * 0.2, H * 0.8), (2, W * 0.8, H * 0.8)])
        await page.wait_for_timeout(150)
        fl = await page.evaluate("G.scene.g.w.flippers.map(f=>[f.pressed, +f.a.toFixed(2)])")
        await page.screenshot(path=f'{OUT}/{name}_4_bothflip.png')
        await touchpts('touchEnd', [(2, W * 0.8, H * 0.8)])
        await page.wait_for_timeout(60)
        fl2 = await page.evaluate("G.scene.g.w.flippers.map(f=>f.pressed)")
        await touchpts('touchEnd', [])
        await page.wait_for_timeout(200)
        fl3 = await page.evaluate("G.scene.g.w.flippers.map(f=>[f.pressed, +f.a.toFixed(2)])")
        check(all(f[0] and f[1] < 0 for f in fl), f'{name} all four flippers up {fl}')
        check(fl2 == [True, False, True, False], f'{name} release one finger: lower+upper on that side drop {fl2}')
        check(all(not f[0] and f[1] > 0.4 for f in fl3), f'{name} released {fl3}')
        # swipe up = nudge
        n0 = await page.evaluate("G.scene.g.tiltMeter")
        await touchpts('touchStart', [(5, W * 0.5, H * 0.7)])
        for i in range(1, 6):
            await touchpts('touchMove', [(5, W * 0.5, H * 0.7 - i * H * 0.04)]); await page.wait_for_timeout(16)
        await touchpts('touchEnd', [])
        n1 = await page.evaluate("G.scene.g.tiltMeter")
        check(n1 > n0, f'{name} swipe nudge {n0}->{n1}')
    else:
        await page.keyboard.down('Space'); await page.wait_for_timeout(650)
        pull = await page.evaluate("G.scene.g.w.plungerPull")
        await page.keyboard.up('Space'); await page.wait_for_timeout(120)
        check(pull > 0.4, f'{name} key plunger {pull}')
        await page.keyboard.down('KeyZ'); await page.keyboard.down('KeyM'); await page.wait_for_timeout(120)
        fl = await page.evaluate("G.scene.g.w.flippers.map(f=>f.pressed)")
        await page.keyboard.up('KeyZ'); await page.keyboard.up('KeyM')
        check(fl == [True, True, True, True], f'{name} key flippers {fl}')
    # the table runs 10% slow: table clock / game clock ~ 0.9
    tr = await page.evaluate("(()=>{const g=G.scene.g; return {w:g.w.time, g:g.time}})()")
    check(tr['g'] > 1 and abs(tr['w'] / tr['g'] - 0.9) < 0.03, f'{name} table time scale {tr}')
    # let a bot play a bit and screenshot the action
    await page.evaluate("window.__bot = new G.Bot(G.scene.g, 0.95); window.__bi = setInterval(()=>{ if (G.sceneName==='game' && !G.scene.paused) window.__bot.update(1/60); }, 16)")
    for i in range(3):
        await page.wait_for_timeout(2200)
        await page.screenshot(path=f'{OUT}/{name}_5_play{i}.png')
    # pause via button, then via back button
    pb = await page.evaluate("G.L.pause")
    await tap(pb['x'] + pb['w'] / 2, pb['y'] + pb['h'] / 2)
    await page.wait_for_timeout(200)
    check(await page.evaluate("G.scene.paused") == True, name + ' pause button')
    await page.screenshot(path=f'{OUT}/{name}_6_pause.png')
    m0 = await page.evaluate("G.settings.music")
    await tap_button(lambda l: l.startswith('MUSIC')); await page.wait_for_timeout(100)
    m1 = await page.evaluate("G.settings.music")
    await tap_button(lambda l: l.startswith('MUSIC')); await page.wait_for_timeout(100)
    m2 = await page.evaluate("G.settings.music")
    check(m1 == 0 and m2 == m0, f'{name} pause music toggle {m0}->{m1}->{m2}')
    await tap_button(lambda l: l == 'SETTINGS'); await page.wait_for_timeout(300)
    actx = await page.evaluate("G.audio.ctx ? G.audio.ctx.state : 'none'")
    check(await page.evaluate("G.sceneName") == 'settings' and actx in ('running', 'none'), f'{name} settings from pause, audio {actx}')
    await page.screenshot(path=f'{OUT}/{name}_6a_settings.png')
    # GRAPHICS: MODERN -> 1992 -> MODERN
    await tap_button(lambda l: l.startswith('GRAPHICS')); await page.wait_for_timeout(400)
    g1 = await page.evaluate("({g:G.settings.graphics, cw:G.canvas.width, W:G.W, k:G.k})")
    check(g1['g'] == '1992' and g1['cw'] == g1['W'] and g1['k'] == 1, f'{name} graphics 1992 {g1}')
    await page.keyboard.press('Escape'); await page.wait_for_timeout(300)
    await page.evaluate("G.scene.resume()"); await page.wait_for_timeout(900)
    await page.screenshot(path=f'{OUT}/{name}_6r_1992.png')
    await page.evaluate("G.scene.pause()"); await page.wait_for_timeout(100)
    await tap_button(lambda l: l == 'SETTINGS'); await page.wait_for_timeout(300)
    await tap_button(lambda l: l.startswith('GRAPHICS')); await page.wait_for_timeout(400)
    g2 = await page.evaluate("({g:G.settings.graphics, cw:G.canvas.width, W:G.W, k:G.k})")
    check(g2['g'] == 'modern' and g2['cw'] == g2['W'] * g2['k'] and g2['k'] >= 1, f'{name} graphics modern {g2}')
    k = await page.evaluate("innerWidth / G.W")
    await page.keyboard.press('Escape'); await page.wait_for_timeout(300)
    check(await page.evaluate("G.sceneName") == 'game' and await page.evaluate("G.scene.paused"), f'{name} back to paused game')
    await tap_button(lambda l: l == 'RESUME'); await page.wait_for_timeout(200)
    check(await page.evaluate("G.scene.paused") == False, name + ' resume')
    await page.evaluate("history.back()"); await page.wait_for_timeout(300)
    check(await page.evaluate("G.scene.paused") == True, name + ' back button pauses')
    await page.evaluate("G.scene.resume()")
    # ---- interrupted: reload the page, CONTINUE with one tap ----
    await page.evaluate("clearInterval(window.__bi)")
    before = await page.evaluate("(()=>{const g=G.scene.g; g.score+=4321; G.scene.pause(); return {score:g.score, ball:g.ball, letters:g.letters}})()")
    await page.reload(); await page.wait_for_timeout(800)
    k = await page.evaluate("innerWidth / G.W")
    lab = await page.evaluate("G.scene.buttons[0] && (typeof G.scene.buttons[0].label==='function'?G.scene.buttons[0].label():G.scene.buttons[0].label)")
    check(lab == 'CONTINUE', f'{name} CONTINUE offered after reload ({lab})')
    await page.screenshot(path=f'{OUT}/{name}_6b_continue.png')
    await tap(spot['x'], spot['y']); await page.wait_for_timeout(900)
    after = await page.evaluate("(()=>{const g=G.scene.g; return {scene:G.sceneName, score:g&&g.score, ball:g&&g.ball, letters:g&&g.letters, lane:g&&g.ballInLane()}})()")
    check(after['scene'] == 'game' and after['score'] == before['score'] and after['ball'] == before['ball'] and after['lane'], f'{name} continued game {before} -> {after}')
    await page.screenshot(path=f'{OUT}/{name}_6c_continued.png')
    await page.evaluate("window.__bot = new G.Bot(G.scene.g, 0.95); window.__bi = setInterval(()=>{ if (G.sceneName==='game' && !G.scene.paused) window.__bot.update(1/60); }, 16)")
    await page.wait_for_timeout(1500)
    # force a mode start at the chimney
    await page.evaluate("(()=>{const g=G.scene.g; g.modeLit=true; const b=g.w.balls.find(b=>b.mode==='play'); if(b){b.x=200;b.y=476;b.vx=0;b.vy=0;}})()")
    await page.wait_for_timeout(1200)
    md = await page.evaluate("({cur:G.scene.g.cur&&G.scene.g.cur.def.id})")
    check(md['cur'] is not None, f'{name} mode started {md}')
    await page.screenshot(path=f'{OUT}/{name}_7a_mode.png')
    await page.wait_for_timeout(2500)
    # force the lock multiball: lock lit with one ball already locked, ball into the cathedral
    await page.evaluate("(()=>{const g=G.scene.g; g.cur=null; g.lockLit=true; g.locked=1; const b=g.w.balls.find(b=>b.mode==='play'); if(b){b.x=76;b.y=207;b.vx=0;b.vy=0;}})()")
    await page.wait_for_timeout(4200)
    await page.screenshot(path=f'{OUT}/{name}_7_multiball.png')
    mb = await page.evaluate("({mb:G.scene.g.mb, balls:G.scene.g.w.balls.length})")
    check(mb['mb'] == 'midnight' and mb['balls'] >= 2, f'{name} lock multiball {mb}')
    # wizard: all letters lit, ball into the chimney
    await page.evaluate("(()=>{const g=G.scene.g; g.ballSave=30; for(const b of g.w.balls.slice(1)) g.w.removeBall(b); g.endMultiball(); g.letters=[1,1,1,1,1,1,1].map(Boolean); g.wizardLit=true; const b=g.w.balls.find(b=>b.mode==='play'); if(b){b.x=200;b.y=476;b.vx=0;b.vy=0;}})()")
    await page.wait_for_timeout(5200)
    wz = await page.evaluate("({mb:G.scene.g.mb, balls:G.scene.g.w.balls.length})")
    check(wz['mb'] == 'wizard' and wz['balls'] >= 3, f'{name} NORDLYS wizard {wz}')
    await page.screenshot(path=f'{OUT}/{name}_7w_wizard.png')
    print('  multiball', mb, 'wizard', wz)
    # Gråkallbanen + the reindeer sleigh: R-E-N lights it, a tram ride boards it, it delivers down the chimney
    await page.evaluate("(()=>{const g=G.scene.g; g.ballSave=30; for(const b of g.w.balls.slice(1)) g.w.removeBall(b); g.mb=null; g.wiz=null; g.wizardLit=false; g.cur=null; g.modeLit=false; g.letters=[0,0,0,0,0,0,0].map(Boolean); g.endMultiball && 0; g.onStandup({id:'R'}); g.onStandup({id:'E'}); g.onStandup({id:'N'}); })()")
    await page.wait_for_timeout(1800)
    await page.screenshot(path=f'{OUT}/{name}_7s_sleighready.png')
    sl = await page.evaluate("({lit:G.scene.g.sleighLit, st:G.scene.g.w.sl.state})")
    check(sl['lit'] and sl['st'] == 'ready', f'{name} sleigh waits at the tram station {sl}')
    await page.evaluate("(()=>{const g=G.scene.g; const b=g.w.balls.find(b=>b.mode==='play')||g.w.balls[0]; if(g.w.saucer.ball===b) g.w.saucer.ball=null; if(g.w.lock.ball===b) g.w.lock.ball=null; b.mode='play'; b.rail=null; b.z=0; b.x=89.5; b.y=492; b.vx=0; b.vy=-640; })()")
    await page.wait_for_timeout(2300)
    await page.screenshot(path=f'{OUT}/{name}_7t_sleighflight.png')
    await page.wait_for_timeout(3200)
    dv = await page.evaluate("({d:G.scene.g.deliveries, cur:G.scene.g.cur&&G.scene.g.cur.def.id, letters:G.scene.g.lettersLit})")
    check(dv['d'] == 1 and dv['cur'] is not None and dv['letters'] >= 1, f'{name} sleigh delivery down the chimney {dv}')
    await page.screenshot(path=f'{OUT}/{name}_7u_delivered.png')
    # ---- full flow: last ball, high score -> drain -> bonus -> game over -> initials -> scores ----
    await page.evaluate("clearInterval(window.__bi)")
    await page.evaluate("(()=>{const g=G.scene.g; g.ball=3; g.extraBalls=0; g.score=2500000; g.ballSave=0; g.bonus=12345; g.bonusX=3; g.mb=null; g.cur=null; g.timers.length=0; g.pending=0; for(const b of g.w.balls){ if(b.mode!=='play'){b.mode='play'; b.rail=null; b.z=0; if(g.w.saucer.ball===b) g.w.saucer.ball=null; if(g.w.lock.ball===b) g.w.lock.ball=null;} b.x=120;b.y=870;b.vx=0;b.vy=200;} })()")
    await page.wait_for_timeout(1500)
    await page.screenshot(path=f'{OUT}/{name}_8_bonus.png')
    await page.wait_for_timeout(3000)
    await page.screenshot(path=f'{OUT}/{name}_9_gameover.png')
    await page.wait_for_timeout(2600)
    sc = await page.evaluate("G.sceneName")
    check(sc == 'initials', f'{name} initials scene ({sc})')
    await page.screenshot(path=f'{OUT}/{name}_10_initials.png')
    if sc == 'initials':
        if touch:
            await tap_button(lambda l: l == '+')
        else:
            await page.keyboard.press('KeyE'); await page.keyboard.press('KeyR'); await page.keyboard.press('KeyL')
        await tap_button(lambda l: l == 'OK')
        await page.wait_for_timeout(500)
    sc = await page.evaluate("G.sceneName")
    check(sc == 'scores', f'{name} scores scene ({sc})')
    lst = await page.evaluate("G.scores.list()")
    check(any(e['score'] == 2500000 + 12345 * 3 for e in lst), f'{name} high score saved {lst}')
    await page.screenshot(path=f'{OUT}/{name}_11_scores.png')
    await tap_button(lambda l: l == 'PLAY AGAIN'); await page.wait_for_timeout(600)
    st = await page.evaluate("({scene:G.sceneName, score:G.scene.g&&G.scene.g.score, ball:G.scene.g&&G.scene.g.ball})")
    check(st['scene'] == 'game' and st['score'] == 0 and st['ball'] == 1, f'{name} play again {st}')
    # a low score skips the initials and goes straight to the table with PLAY AGAIN
    await page.evaluate("(()=>{const g=G.scene.g; g.ball=3; g.extraBalls=0; g.score=1000; g.ballSave=0; g.bonus=0; g.timers.length=0; g.pending=0; for(const b of g.w.balls){ b.mode='play'; b.rail=null; b.x=120;b.y=870;b.vx=0;b.vy=200;} })()")
    await page.wait_for_timeout(3600)
    await page.wait_for_timeout(3000)
    sc2 = await page.evaluate("G.sceneName")
    check(sc2 == 'scores', f'{name} low score skips initials ({sc2})')
    check(await page.evaluate("G.savedGame()") is None, f'{name} save cleared after game over')
    await tap_button(lambda l: l == 'MENU'); await page.wait_for_timeout(300)
    # an in-progress save from the previous version is ignored without trouble
    await page.evaluate("localStorage.setItem('pb92_save', JSON.stringify({v:1, mode:'normal', score:4242, ball:2, letters:5, lanes:[true,false,true], drops:[true,false,true]}))")
    await page.reload(); await page.wait_for_timeout(800)
    k = await page.evaluate("innerWidth / G.W")
    lab = await page.evaluate("G.scene.buttons[0] && (typeof G.scene.buttons[0].label==='function'?G.scene.buttons[0].label():G.scene.buttons[0].label)")
    check(lab == 'START GAME', f'{name} old v1 save ignored ({lab})')
    await tap(spot['x'], spot['y']); await page.wait_for_timeout(700)
    st = await page.evaluate("({scene:G.sceneName, score:G.scene.g&&G.scene.g.score, ball:G.scene.g&&G.scene.g.ball})")
    check(st['scene'] == 'game' and st['score'] == 0 and st['ball'] == 1, f'{name} fresh game after old save {st}')
    # a save from v0.4 (format v2, before the tram) is discarded gracefully too
    await page.evaluate("G.setScene('title')")
    await page.evaluate("localStorage.setItem('pb92_save', JSON.stringify({v:2, mode:'normal', score:5555, ball:2, letters:[true,false,false,false,false,false,false], modes:[2,1,0,0], modeLetter:[true,false,false,false], drops:[true,true,true]}))")
    await page.reload(); await page.wait_for_timeout(800)
    lab = await page.evaluate("G.scene.buttons[0] && (typeof G.scene.buttons[0].label==='function'?G.scene.buttons[0].label():G.scene.buttons[0].label)")
    check(lab == 'START GAME', f'{name} v2 save ignored ({lab})')
    await tap(spot['x'], spot['y']); await page.wait_for_timeout(700)
    st = await page.evaluate("({scene:G.sceneName, score:G.scene.g&&G.scene.g.score, ball:G.scene.g&&G.scene.g.ball, modes:G.scene.g&&G.scene.g.modes})")
    check(st['scene'] == 'game' and st['score'] == 0 and st['ball'] == 1 and st['modes'] == [0, 0, 0, 0, 0], f'{name} fresh game after v2 save {st}')
    await page.evaluate("G.setScene('title')"); await page.wait_for_timeout(300)
    for scn, lab in [('settings', 'SETTINGS'), ('howto', 'HOW TO PLAY'), ('credits', 'CREDITS')]:
        await tap_button(lambda l, lab=lab: l == lab); await page.wait_for_timeout(1500 if scn == 'credits' else 400)
        check(await page.evaluate("G.sceneName") == scn, f'{name} {scn} opens')
        await page.screenshot(path=f'{OUT}/{name}_12_{scn}.png')
        await page.evaluate("G.setScene('title')"); await page.wait_for_timeout(200)
    perf = await page.evaluate("(()=>{const st=(a)=>{a=a.slice().sort((x,y)=>x-y); return {avg:+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2), p95:+a[Math.floor(a.length*0.95)].toFixed(2)}}; return {js:st(G.frameMs), interval:st(G.frameDt), k:G.k, quality:G.quality}})()")
    print('  frame ms', perf, 'errors', errs)
    check(not errs, f'{name} console errors {errs}')
    # the advent calendar: a CALENDAR item on the title, and Android back on the title goes there too
    await page.evaluate("G.setScene('title')"); await page.wait_for_timeout(300)
    labs = await page.evaluate("G.scene.buttons.map(b=>typeof b.label==='function'?b.label():b.label)")
    check('CALENDAR' in labs, f'{name} CALENDAR on the title {labs}')
    await page.screenshot(path=f'{OUT}/{name}_13_title_calendar.png')
    await tap_button(lambda l: l == 'CALENDAR'); await page.wait_for_timeout(900)
    path = await page.evaluate("location.pathname")
    check(path == '/', f'{name} CALENDAR goes to ../ ({path})')
    await page.goto(URL); await page.wait_for_timeout(800)
    await page.evaluate("history.back()"); await page.wait_for_timeout(900)
    path = await page.evaluate("location.pathname")
    check(path == '/', f'{name} back on the title goes to ../ ({path})')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for v in VIEWS:
            await run(b, *v)
        await b.close()
    print('FAILURES:', fails if fails else 'none')
asyncio.run(main())
