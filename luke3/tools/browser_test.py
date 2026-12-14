# Browser test: layouts, one-button input (touch / mouse / keyboard), pause + back + auto-pause on hide,
# continue after reload, crash -> results -> one-tap restart, missions + level up + wardrobe, menus,
# calendar link, console errors, frame times.
# usage: (python3 -m http.server $L3_PORT in repo root, default 8103) python3 luke3/tools/browser_test.py [outdir] [views...]
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get('L3_PORT', '8103')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l3_test'
os.makedirs(OUT, exist_ok=True)
BASE = f'http://127.0.0.1:{PORT}'
URL = BASE + '/luke3/index.html'
ALL = {'pc': (1280, 800, 1, False), 'tab_land': (1280, 800, 2, True), 'tab_port': (800, 1280, 2, True), 'phone_land': (915, 412, 2.625, True), 'phone_port': (412, 915, 2.625, True)}
PICK = sys.argv[2:] or list(ALL)
fails = []
def G_portrait(w, h): return h > w * 1.05
def check(ok, msg):
    print(('  ok   ' if ok else '  FAIL ') + msg)
    if not ok: fails.append(msg)

async def run(b, name):
    w, h, dpr, touch = ALL[name]
    # the checks below look for the Norwegian labels: a Norwegian browser (js/lang.js picks the language from it)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch, locale='nb-NO')
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(900)
    cdp = await ctx.new_cdp_session(page)
    print(name, await page.evaluate("({W:G.W,H:G.H,rs:+G.rs.toFixed(2),canvas:G.canvas.width+'x'+G.canvas.height,portrait:G.portrait})"))
    async def touch_ev(typ, pts):
        await cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for (i, x, y) in pts]})
    async def down(x, y):
        if touch: await touch_ev('touchStart', [(1, x, y)])
        else: await page.mouse.move(x, y); await page.mouse.down()
    async def up():
        if touch: await touch_ev('touchEnd', [])
        else: await page.mouse.up()
    async def tap(x, y, hold=60):
        await down(x, y); await page.wait_for_timeout(hold); await up(); await page.wait_for_timeout(60)
    async def buttons():
        return await page.evaluate("(G.scene.buttons||[]).filter(b=>!b.hidden).map(b=>({x:b.x+b.w/2,y:b.y+b.h/2,l:(typeof b.label==='function'?b.label():b.label)||'',item:b.item?b.item.id:null,cat:b.cat||null,seat:b.seat!=null?b.seat:null}))")
    async def tap_button(pred):
        for bb in await buttons():
            if pred(bb):
                await tap(bb['x'], bb['y']); await page.wait_for_timeout(150); return True
        return False
    async def scene(): return await page.evaluate("G.sceneName")
    await page.screenshot(path=f'{OUT}/{name}_01_title.png')
    check(await scene() == 'title', f'{name}: title first')
    # ---- tap anywhere (not a button) starts a ride ----
    await tap(w * 0.5, h * 0.42)
    await page.wait_for_timeout(500)
    check(await scene() == 'game' and await page.evaluate("G.scene.state") == 'play', f'{name}: one tap starts the ride')
    # ---- the one button: press = jump, hold in the air = rotate, release stops ----
    await page.wait_for_timeout(600)
    await page.evaluate("(()=>{const w=G.scene.world; let x=w.r.x+2; while(!w.isSafeX(x)) x+=1; w.r.x=x; w.r.y=w.t.h(x); w.r.mode='ground'; w.r.s=12; G.render.reset(w);})()")
    await down(w * 0.6, h * 0.6)
    await page.wait_for_timeout(80)
    st = await page.evaluate("({mode:G.scene.world.r.mode, hold:G.scene.world.hold, jumps:G.scene.world.stats.jumps})")
    check(st['mode'] == 'air' and st['hold'] and st['jumps'] == 1, f'{name}: press jumps {st}')
    await page.wait_for_timeout(380)
    rot = await page.evaluate("G.scene.world.r.rot")
    await page.screenshot(path=f'{OUT}/{name}_02_flip.png')
    await up()
    await page.wait_for_timeout(50)
    st2 = await page.evaluate("({hold:G.scene.world.hold, rot:G.scene.world.r.rot, mode:G.scene.world.r.mode})")
    check(rot > 0.8 and not st2['hold'], f'{name}: holding in the air rotates ({rot:.2f}), release lets go')
    if not touch:
        await page.wait_for_timeout(1500)
        await page.evaluate("(()=>{const w=G.scene.world; if(w.r.mode==='crash'){G.setScene('game',{seed:7})} })()")
        await page.wait_for_timeout(300)
        await page.evaluate("(()=>{const w=G.scene.world; let x=w.r.x+2; while(!w.isSafeX(x)) x+=1; w.r.x=x; w.r.y=w.t.h(x); w.r.mode='ground'; w.r.s=12;})()")
        j0 = await page.evaluate("G.scene.world.stats.jumps")
        await page.keyboard.down('Space'); await page.wait_for_timeout(60)
        j1 = await page.evaluate("G.scene.world.stats.jumps")
        await page.keyboard.up('Space')
        check(j1 == j0 + 1, f'{name}: Space jumps')
    # let a bot ride for a while
    await page.evaluate("(()=>{ if (G.scene.world.r.mode==='crash' || G.scene.world.over) G.setScene('game',{seed:99}); window.__bot=new G.Bot(G.scene.world,{flips:true}); window.__bi=setInterval(()=>{ if(G.sceneName==='game' && G.scene.state==='play' && !G.scene.paused){ if(window.__bot.w!==G.scene.world) window.__bot=new G.Bot(G.scene.world,{flips:true}); window.__bot.update(1/60);} },16); })()")
    for i in range(3):
        await page.wait_for_timeout(2500)
        await page.screenshot(path=f'{OUT}/{name}_03_ride{i}.png')
    # ---- pause button, music toggle, resume; back button pauses; hiding the page pauses ----
    pb = await page.evaluate("G.scene.pauseBtn")
    await tap(pb['x'] + pb['w'] / 2, pb['y'] + pb['h'] / 2)
    await page.wait_for_timeout(150)
    check(await page.evaluate("G.scene.paused") == True, f'{name}: pause button')
    await page.screenshot(path=f'{OUT}/{name}_04_pause.png')
    m0 = await page.evaluate("G.settings.music")
    await tap_button(lambda bb: bb['l'].startswith('MUSIC'))
    m1 = await page.evaluate("G.settings.music")
    await tap_button(lambda bb: bb['l'].startswith('MUSIC'))
    check(m1 != m0 and await page.evaluate("G.settings.music") == m0, f'{name}: music toggle in pause')
    await tap_button(lambda bb: bb['l'] == 'RESUME')
    check(await page.evaluate("G.scene.paused") == False, f'{name}: resume')
    await page.evaluate("history.back()"); await page.wait_for_timeout(250)
    check(await page.evaluate("G.scene.paused") == True and await scene() == 'game', f'{name}: Android back pauses the ride')
    await page.evaluate("history.back()"); await page.wait_for_timeout(250)
    check(await page.evaluate("G.scene.paused") == False, f'{name}: back again resumes')
    await page.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))")
    await page.wait_for_timeout(100)
    check(await page.evaluate("G.scene.paused") == True, f'{name}: auto-pause when hidden')
    await page.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true}); document.dispatchEvent(new Event('visibilitychange')); G.scene.resume()")
    # ---- continue after a reload ----
    await page.evaluate("clearInterval(window.__bi)")
    await page.evaluate("(()=>{ if (G.scene.world.r.mode==='crash'||G.scene.world.over) { G.setScene('game',{seed:5}); } })()")
    await page.wait_for_timeout(200)
    await page.evaluate("(()=>{const w=G.scene.world; w.r.x=Math.max(w.r.x,140); w.t.ensure(400); let x=w.r.x; while(!w.isSafeX(x)) x+=1; w.r.x=x; w.r.y=w.t.h(x); w.r.mode='ground'; w.maxX=x; w.stats.dist=x; w.score+=1234; w.safe={x, s:12}; G.scene.saveRun();})()")
    before = await page.evaluate("(()=>{const r=G.store.get('run'); return {score:r.score, x:r.x, seed:r.seed}})()")
    await page.reload(); await page.wait_for_timeout(900)
    saved = await page.evaluate("!!G.scene.saved")
    check(await scene() == 'title' and saved, f'{name}: title offers CONTINUE after reload')
    await page.screenshot(path=f'{OUT}/{name}_05_continue.png')
    await tap(w * 0.5, h * 0.3)
    await page.wait_for_timeout(400)
    st = await page.evaluate("({scene:G.sceneName, state:G.scene.state, score:G.scene.world&&G.scene.world.score, seed:G.scene.world&&G.scene.world.seed, x:G.scene.world&&G.scene.world.r.x})")
    check(st['scene'] == 'game' and st['state'] == 'ready' and abs(st['score'] - before['score']) < 40 and st['seed'] == before['seed'] and abs(st['x'] - before['x']) < 30, f'{name}: continued run waits for a tap {before} -> {st}')
    await page.screenshot(path=f'{OUT}/{name}_06_ready.png')
    await tap(w * 0.5, h * 0.5)
    await page.wait_for_timeout(300)
    check(await page.evaluate("G.scene.state") == 'play', f'{name}: tap resumes the continued run')
    # ---- missions complete during a run, crash -> results -> tap to ride again ----
    await page.evaluate("G.progress.d.done=[false,false,false]; G.scene.toasts.length=0; G.scene.world.stats.flips = Math.max(1, G.scene.world.stats.flips)")
    await page.wait_for_timeout(500)
    dn = await page.evaluate("({done:G.progress.d.done.slice(), toasts:G.scene.toasts.length})")
    check(dn['done'][1] and dn['toasts'] >= 1, f'{name}: mission completes mid-run with a toast {dn}')
    await page.wait_for_timeout(300)
    await page.screenshot(path=f'{OUT}/{name}_07_toast.png')
    await page.evaluate("G.scene.world.doCrash('landing')")
    await page.wait_for_timeout(2100)
    check(await page.evaluate("G.scene.state") == 'over', f'{name}: crash ends the run')
    check(await page.evaluate("G.savedRun()") is None, f'{name}: saved run cleared after the crash')
    await page.screenshot(path=f'{OUT}/{name}_08_results.png')
    await tap(w * 0.5, h * 0.12)
    await page.wait_for_timeout(300)
    st = await page.evaluate("({state:G.scene.state, x:Math.round(G.scene.world.r.x)})")
    check(st['state'] == 'play' and st['x'] < 15, f'{name}: one tap rides again {st}')
    # ---- level up: finish the remaining missions, crash -> NEW RANK + unlock ----
    await page.evaluate("(()=>{const w=G.scene.world; w.stats.dist=300; w.maxX=300; w.stats.stars=30; w.stats.flips=1;})()")
    await page.wait_for_timeout(500)
    await page.evaluate("G.scene.world.doCrash('rock')")
    await page.wait_for_timeout(2200)
    lv = await page.evaluate("({lvl:G.progress.level, show:G.scene.levelShow, hats:G.progress.d.unlocked.hat})")
    check(lv['lvl'] == 2 and lv['show'] and 'marius' in lv['hats'], f'{name}: level up unlocks a hat {lv}')
    await page.screenshot(path=f'{OUT}/{name}_09_levelup.png')
    ok = await tap_button(lambda bb: bb['l'] == 'TRY IT ON')
    await page.wait_for_timeout(300)
    check(ok and await scene() == 'wardrobe', f'{name}: TRY IT ON opens the wardrobe')
    await tap_button(lambda bb: bb['cat'] == 'hat')
    await tap_button(lambda bb: bb['item'] == 'marius')
    await tap_button(lambda bb: bb['item'] == 'krone')
    eq = await page.evaluate("G.progress.d.equip.hat")
    check(eq == 'marius', f'{name}: wardrobe equips unlocked, ignores locked ({eq})')
    await page.wait_for_timeout(200)
    await page.screenshot(path=f'{OUT}/{name}_10_wardrobe.png')
    # ---- the other menus ----
    await page.evaluate("G.setScene('title')"); await page.wait_for_timeout(300)
    for lab, scn in [('MISSIONS', 'missions'), ('SCORES', 'scores'), ('HOW TO', 'howto'), ('SETTINGS', 'settings')]:
        await tap_button(lambda bb, lab=lab: bb['l'] == lab)
        await page.wait_for_timeout(700 if scn == 'howto' else 300)
        check(await scene() == scn, f'{name}: {scn} opens')
        await page.screenshot(path=f'{OUT}/{name}_11_{scn}.png')
        if scn == 'settings':
            s0 = await page.evaluate("G.settings.sfx")
            await tap_button(lambda bb: bb['l'].startswith('SOUND'))
            check(await page.evaluate("G.settings.sfx") != s0, f'{name}: sound toggle')
            await tap_button(lambda bb: bb['l'].startswith('SOUND'))
            await tap_button(lambda bb: bb['l'] == 'CREDITS')
            await page.wait_for_timeout(1500)
            check(await scene() == 'credits', f'{name}: credits open')
            await page.screenshot(path=f'{OUT}/{name}_12_credits.png')
        await page.evaluate("history.back()"); await page.wait_for_timeout(250)
        if await scene() != 'title': await page.evaluate("G.setScene('title')"); await page.wait_for_timeout(200)
    # stored progress survives a reload
    await page.reload(); await page.wait_for_timeout(700)
    check(await page.evaluate("G.progress.level") == 2 and await page.evaluate("G.progress.d.equip.hat") == 'marius', f'{name}: progress saved')
    # ---- calendar link and Android back from the title ----
    await tap_button(lambda bb: bb['l'] == 'KALENDER')
    await page.wait_for_timeout(700)
    check(page.url.rstrip('/').endswith(':' + PORT), f'{name}: KALENDER goes to ../ ({page.url})')
    await page.goto(URL); await page.wait_for_timeout(700)
    await page.evaluate("history.back()"); await page.wait_for_timeout(800)
    check(page.url.rstrip('/').endswith(':' + PORT), f'{name}: back on the title goes to ../ ({page.url})')
    # ================= NISSERENNET =================
    FF = """(sec)=>{ const S=G.scene; if (S.state==='count') { S.state='run'; S.race.start(); }
      let n = 0; while (S.race.runT < sec && !S.race.over && n++ < 60*400) { for (const b of S.bots) b.update(); S.race.update(1/60); for (const e of S.race.events) S.onEvent(e); S.race.events.length=0; G.raceView.update(1/60, S.race); }
      if (S.race.over && S.state==='run') { S.state='done'; S.overT=0; } return S.race.over; }"""
    async def race_state(): return await page.evaluate("({scene:G.sceneName, state:G.scene.state, k:G.scene.cup&&G.scene.cup.k, jumps:G.scene.race?G.scene.race.riders.map(r=>r.jumps+(r.edgeBuf>0?1:0)):null, modes:G.scene.race?G.scene.race.riders.map(r=>r.mode):null})")
    async def ground_all(): await page.evaluate("(()=>{const R=G.scene.race; for (const r of R.riders){ r.mode='ground'; r.stun=0; r.edgeBuf=0; R.place(r, r.x); }})()")
    await page.goto(URL); await page.wait_for_timeout(800)
    ok = await tap_button(lambda bb: bb['l'].startswith('NISSERENNET'))
    await page.wait_for_timeout(400)
    check(ok and await scene() == 'raceSetup', f'{name}: NISSERENNET opens the setup')
    # all four seats to PLAYER, cycle a sled, championship mode
    for seat in range(4):
        hum = await page.evaluate(f"G.scene.cfg.humans[{seat}]")
        if not hum:
            await tap_button(lambda bb, seat=seat: bb['l'] == 'CPU' and bb.get('seat') == seat)
    s0 = await page.evaluate("G.scene.cfg.sleds[1]")
    await tap_button(lambda bb: bb['l'] == '›' and bb.get('seat') == 1)
    s1 = await page.evaluate("G.scene.cfg.sleds[1]")
    if await page.evaluate("G.scene.cfg.mode") != 'cup':
        await tap_button(lambda bb: bb['l'].startswith('ENKELT'))
    cfg = await page.evaluate("G.scene.cfg")
    check(all(cfg['humans']) and s1 != s0 and cfg['mode'] == 'cup', f'{name}: setup toggles seats, sleds and mode {cfg}')
    await page.screenshot(path=f'{OUT}/{name}_20_race_setup.png')
    await tap_button(lambda bb: bb['l'] == 'KJØR!')
    await page.wait_for_timeout(300)
    st = await race_state()
    check(st['scene'] == 'race' and st['state'] == 'count', f'{name}: KJØR! starts the countdown {st["state"]}')
    await page.wait_for_timeout(2600)
    check((await race_state())['state'] == 'run', f'{name}: the race starts after the countdown')
    await ground_all()
    j0 = (await race_state())['jumps']
    corners = {0: (0.12, 0.88), 1: (0.88, 0.88), 2: (0.12, 0.3), 3: (0.88, 0.3)}   # seat -> (x, y) fractions
    if touch:
        # four fingers at once, one per corner
        await touch_ev('touchStart', [(10 + i, w * corners[i][0], h * corners[i][1]) for i in range(4)])
        await page.wait_for_timeout(60)
        await touch_ev('touchEnd', [])
        j1 = (await race_state())['jumps']
        check(all(j1[i] == j0[i] + 1 for i in range(4)), f'{name}: four simultaneous touches, one jump per corner {j0} -> {j1}')
        await page.wait_for_timeout(1400); await ground_all()
        # one corner alone moves only its own nisse
        j0 = (await race_state())['jumps']
        await touch_ev('touchStart', [(20, w * corners[3][0], h * corners[3][1])]); await page.wait_for_timeout(50); await touch_ev('touchEnd', [])
        j1 = (await race_state())['jumps']
        check(j1[3] == j0[3] + 1 and j1[0] == j0[0] and j1[1] == j0[1] and j1[2] == j0[2], f'{name}: one corner jumps only its own seat {j0} -> {j1}')
    else:
        jj = []
        for i in range(4):
            await ground_all()
            b4 = (await race_state())['jumps']
            await page.mouse.click(w * corners[i][0], h * corners[i][1]); await page.wait_for_timeout(60)
            af = (await race_state())['jumps']
            jj.append(af[i] == b4[i] + 1 and sum(af) == sum(b4) + 1)
        check(all(jj), f'{name}: a click in each corner jumps that seat only {jj}')
    # four keys, one per seat
    await page.wait_for_timeout(1300)
    kk = []
    for i, key in enumerate(['KeyA', 'ArrowUp', 'Space', 'Enter']):
        await ground_all()
        b4 = (await race_state())['jumps']
        await page.keyboard.press({'KeyA': 'a', 'ArrowUp': 'ArrowUp', 'Space': ' ', 'Enter': 'Enter'}[key]); await page.wait_for_timeout(60)
        af = (await race_state())['jumps']
        kk.append(af[i] == b4[i] + 1 and sum(af) == sum(b4) + 1)
    check(all(kk), f'{name}: A / Up / Space / Enter jump one seat each {kk}')
    await page.evaluate(FF, 8); await page.wait_for_timeout(300)
    await page.screenshot(path=f'{OUT}/{name}_21_race.png')
    # pause button and back
    pb = await page.evaluate("G.scene.pauseBtn")
    await tap(pb['x'] + pb['w'] / 2, pb['y'] + pb['h'] / 2)
    await page.wait_for_timeout(150)
    check(await page.evaluate("G.scene.paused") == True, f'{name}: race pause button')
    await tap_button(lambda bb: bb['l'] == 'FORTSETT')
    await page.evaluate("history.back()"); await page.wait_for_timeout(250)
    p1 = await page.evaluate("G.scene.paused")
    await page.evaluate("history.back()"); await page.wait_for_timeout(250)
    check(p1 == True and await page.evaluate("G.scene.paused") == False, f'{name}: Android back pauses and resumes the race')
    # the championship: four races, standings, podium, one tap for a new one
    for k in range(4):
        await page.evaluate(FF, 400)
        await page.wait_for_timeout(2000)
        st = await race_state()
        ok = st['state'] == 'results' and st['k'] == k
        if k == 0:
            await page.screenshot(path=f'{OUT}/{name}_22_race_results.png')
        await page.wait_for_timeout(700)
        await tap(w * 0.5, h * 0.06 if not G_portrait(w, h) else h * 0.04)
        await page.wait_for_timeout(400)
        st2 = await race_state()
        nxt = (st2['state'] == 'count' and st2['k'] == k + 1) if k < 3 else st2['state'] == 'podium'
        check(ok and nxt, f'{name}: championship race {k + 1}: results, then one tap -> {st2["state"]} (k {st2["k"]})')
    await page.wait_for_timeout(1500)
    await page.screenshot(path=f'{OUT}/{name}_23_race_podium.png')
    tot = await page.evaluate("G.scene.cup.totals")
    await page.wait_for_timeout(300)
    await tap(w * 0.5, h * 0.06 if not G_portrait(w, h) else h * 0.04)
    await page.wait_for_timeout(400)
    st = await race_state()
    check(st['state'] == 'count' and st['k'] == 0 and await page.evaluate("G.scene.cup.totals.every(v=>v===0)"), f'{name}: podium (totals {tot}) -> one tap starts a new championship')
    # single race with one player: tap anywhere jumps, rematch after the result
    await page.evaluate("G.setScene('raceSetup')"); await page.wait_for_timeout(300)
    await page.evaluate("(()=>{const c=G.scene.cfg; c.humans=[false,false,false,true]; c.mode='single'; G.store.set('race', c);})()")
    await tap_button(lambda bb: bb['l'] == 'KJØR!')
    await page.evaluate(FF, 1); await ground_all()
    b4 = (await race_state())['jumps']
    await tap(w * 0.2, h * 0.85)
    af = (await race_state())['jumps']
    check(af[3] == b4[3] + 1, f'{name}: one player: a tap anywhere jumps that seat {b4} -> {af}')
    await page.evaluate(FF, 400); await page.wait_for_timeout(2400)
    st = await race_state()
    await tap(w * 0.5, h * 0.06 if not G_portrait(w, h) else h * 0.04)
    await page.wait_for_timeout(400)
    st2 = await race_state()
    check(st['state'] == 'results' and st2['state'] == 'count' and st2['k'] == 0, f'{name}: single race: result, one tap = rematch')
    # the setup is remembered
    await page.reload(); await page.wait_for_timeout(700)
    rc = await page.evaluate("G.loadRaceSetup()")
    check(rc['humans'] == [False, False, False, True] and rc['mode'] == 'single', f'{name}: race setup remembered after reload')
    await page.goto(URL); await page.wait_for_timeout(600)
    perf = await page.evaluate("(()=>{const st=(a)=>{a=a.slice().sort((x,y)=>x-y); return {avg:+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2), p95:+a[Math.floor(a.length*0.95)].toFixed(2)}}; return {js:st(G.frameMs), interval:st(G.frameDt), quality:G.quality}})()")
    print('  frame ms', perf)
    errs2 = [e for e in errs if 'favicon' not in e]
    check(not errs2, f'{name}: no console errors {errs2[:3]}')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for v in PICK:
            await run(b, v)
        await b.close()
    print('FAILURES:', fails if fails else 'none')
asyncio.run(main())
