# START AS NEW PLAYER / ?fresh=1 / COPY REPORT checks, on a tablet and a phone.
# needs: python3 -m http.server 8091 (repo root; other port: PORT=nnnn). usage: python3 fotball/tools/testtools.py [outdir]
import asyncio, sys, os
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shotstt'
os.makedirs(OUT, exist_ok=True)
ORIGIN = f"http://localhost:{os.environ.get('PORT', '8091')}"
URL = ORIGIN + '/fotball/index.html'
DEVICES = {
    'tab': {'viewport': {'width': 1280, 'height': 800}, 'device_scale_factor': 2, 'has_touch': True, 'is_mobile': True},
    'phone': {'viewport': {'width': 915, 'height': 412}, 'device_scale_factor': 2.625, 'has_touch': True, 'is_mobile': True},
}
fails = []
SEED = """(()=>{G.store.set('guideSeen',3);G.store.set('guideSeen2p',2);G.store.set('record',{w:2,d:1,l:4});G.store.set('cupsWon',1);
G.store.set('lastTeam','LEE');G.store.set('installed',true);G.cup.create('ARS');G.eggs.on.big=true;G.store.set('eggs',{big:true,ding:false});
Object.assign(G.settings,{assist:true,assist2:[true,true],difficulty:3,music:false,halfLen:360});G.saveSettings();})()"""
CLEAN = """(()=>{const ls=[];try{for(let i=0;i<localStorage.length;i++)ls.push(localStorage.key(i))}catch(e){ls.push('ERR')}
return {keys:G.store.keys(),ls:ls.filter(k=>k.startsWith('bd91_')),settingsDefault:JSON.stringify(G.settings)===JSON.stringify(G.defaultSettings()),
eggs:G.eggs.on.big||G.eggs.on.ding,scene:G.sceneName,touch:G.input.touchSeen,search:location.search}})()"""


def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond:
        fails.append(msg)


async def tap(page, gx, gy, wait=200):
    k = await page.evaluate('G.scale / devicePixelRatio')
    await page.touchscreen.tap(gx * k, gy * k)
    await page.wait_for_timeout(wait)


async def tap_rect(page, r, wait=250):
    await tap(page, r['x'] + r['w'] / 2, r['y'] + r['h'] / 2, wait)


async def options_item(page, label):
    await page.evaluate('G.scene.render(G.ctx)')
    its = await page.evaluate('G.scene.items().map(i=>i.label)')
    i = its.index(label)
    return await page.evaluate(f'G.scene.rects[{i}]')


async def run(p, name):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = await b.new_context(locale='nb-NO', **DEVICES[name])  # lang.js: Norwegian, as before
    await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=ORIGIN)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)) if 'test boom' not in str(e) else None)
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    print('---', name)

    # ---- START AS NEW PLAYER (options, needs a second tap) ----
    await page.goto(URL + '?scene=menu')
    await page.wait_for_timeout(400)
    await tap(page, 4, 60, 200)
    await page.evaluate(SEED)
    await page.evaluate("G.setScene('options')")
    await page.wait_for_timeout(300)
    r = await options_item(page, 'START AS NEW PLAYER')
    await tap_rect(page, r, 250)
    lab = await page.evaluate('G.scene.items().slice(-1)[0].label')
    check(lab == 'SURE? TAP AGAIN' and await page.evaluate('G.sceneName') == 'options', f'first tap only arms ({lab})')
    await page.screenshot(path=f'{OUT}/{name}_01_options_armed.png')
    await page.wait_for_timeout(3300)
    check(await page.evaluate('G.scene.items().slice(-1)[0].label') == 'START AS NEW PLAYER', 'arm times out after 3 s')
    check(len(await page.evaluate('G.store.keys()')) >= 7, 'store still full after timeout')
    await tap_rect(page, r, 200)
    await tap_rect(page, await options_item(page, 'SURE? TAP AGAIN'), 500)
    st = await page.evaluate(CLEAN)
    check(st['keys'] == [] and st['ls'] == [] and st['settingsDefault'] and not st['eggs'] and st['scene'] == 'boot' and not st['touch'],
          f'second tap wipes everything and boots: {st}')
    await page.screenshot(path=f'{OUT}/{name}_02_boot_after_fresh.png')
    # first launch again: boot -> intro -> menu -> friendly -> guide shows
    await tap(page, 50, 50, 1500)
    await tap(page, 50, 50, 600)
    check(await page.evaluate('G.sceneName') == 'menu', 'tap through to the menu')
    await page.screenshot(path=f'{OUT}/{name}_03_menu_fresh.png')
    await tap_rect(page, await page.evaluate('G.scenes.menu.rects[0]'), 400)
    await tap_rect(page, await page.evaluate('G.scene.cellRects[0]'), 400)
    await tap_rect(page, await page.evaluate('G.scene.cellRects[5]'), 700)
    check(await page.evaluate('G.scene.assistSlots()[0].get()') is False, 'assist back to OFF')
    await tap(page, 200, 60, 1600)
    g = await page.evaluate("({scene:G.sceneName,guide:G.scene.V&&G.scene.V.guide,seen:G.store.get('guideSeen',0),kick:G.scene.M&&G.scene.M.firstKick,len:G.scene.M&&G.scene.M.halfLen})")
    check(g['scene'] == 'match' and g['guide'] and g['seen'] == 1 and g['kick'] == 0 and g['len'] == 150, f'first-time guide shows again: {g}')
    await page.screenshot(path=f'{OUT}/{name}_04_guide_again.png')

    # ---- COPY REPORT from the pause menu (real clipboard) ----
    await page.wait_for_timeout(1500)
    await page.evaluate("setTimeout(()=>{throw new Error('test boom')},0)")
    await page.wait_for_timeout(200)
    await tap_rect(page, await page.evaluate('G.scene.V.pauseRect'), 400)
    check(await page.evaluate('G.scene.paused'), 'paused by tap')
    labels = await page.evaluate('G.scene.pauseItems().map(i=>i.label)')
    i = labels.index('COPY REPORT')
    await tap_rect(page, await page.evaluate(f'G.scene.pauseState.rects[{i}]'), 120)
    await page.screenshot(path=f'{OUT}/{name}_05_toast.png')
    await page.wait_for_timeout(300)
    clip = await page.evaluate('navigator.clipboard.readText()')
    check(clip.startswith("BOXING DAY '91 REPORT v") and 'match ' in clip and '1P' in clip and 'fps avg' in clip and 'test boom' in clip and '\nlog\n' in clip,
          'clipboard holds the report (match, fps, error, log)')
    check(len(clip) < 2600, f'report is compact ({len(clip)} chars)')
    check('report copied (clipboard)' in await page.evaluate("G.logLines.map(l=>l.msg).join('|')"), 'logged as copied via clipboard')
    if name == 'tab':
        print('----- report -----\n' + clip + '\n------------------')

    # ---- COPY REPORT in OPTIONS: execCommand path, then on-screen fallback ----
    await page.evaluate("G.setScene('options')")
    await page.wait_for_timeout(300)
    await page.evaluate("(()=>{navigator.clipboard.writeText=()=>Promise.reject(new Error('denied'))})()")
    await tap_rect(page, await options_item(page, 'COPY REPORT'), 500)
    via = await page.evaluate("({exec:G.logLines.some(l=>l.msg==='report copied (exec)'),shown:!!document.getElementById('bd91-report')})")
    check(via['exec'] or via['shown'], f'clipboard refused -> execCommand copy or on-screen text: {via}')
    await page.evaluate('G.diag.hide()')
    await page.evaluate("(()=>{document.execCommand=()=>false})()")
    await tap_rect(page, await options_item(page, 'COPY REPORT'), 500)
    shown = await page.evaluate("(()=>{const b=document.getElementById('bd91-report');return b?{text:b.querySelector('textarea').value.slice(0,22),buttons:[...b.querySelectorAll('button')].map(x=>x.textContent)}:null})()")
    check(shown and shown['text'].startswith("BOXING DAY '91 REPORT") and 'CLOSE' in shown['buttons'], f'nothing copyable -> report shown on screen: {shown}')
    await page.screenshot(path=f'{OUT}/{name}_06_fallback.png')
    await page.click('#bd91-report button:last-child')
    await page.wait_for_timeout(200)
    check(not await page.evaluate("!!document.getElementById('bd91-report')"), 'CLOSE removes it')

    # ---- ?fresh=1 ----
    await page.evaluate(SEED)
    await page.goto(URL + '?scene=menu&fresh=1')
    await page.wait_for_timeout(600)
    st = await page.evaluate(CLEAN)
    check(st['keys'] == [] and st['ls'] == [] and st['settingsDefault'] and st['search'] == '?scene=menu', f'?fresh=1 wipes and cleans the URL: {st}')
    await page.evaluate(SEED)
    await page.goto(URL + '?fresh=1')
    await page.wait_for_timeout(600)
    st = await page.evaluate(CLEAN)
    check(st['keys'] == [] and st['search'] == '' and st['scene'] == 'boot', f'?fresh=1 alone -> boot, no query left: {st}')
    check(not errs, f'{name}: no console errors {errs[:4]}')
    await ctx.close()

    # ---- in-memory store fallback (localStorage throws) ----
    ctx = await b.new_context(locale='nb-NO', **DEVICES[name])  # lang.js: Norwegian, as before
    await ctx.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('denied')}})")
    page = await ctx.new_page()
    errs2 = []
    page.on('pageerror', lambda e: errs2.append(str(e)))
    await page.goto(URL + '?scene=menu')
    await page.wait_for_timeout(400)
    await tap(page, 4, 60, 200)
    await page.evaluate(SEED)
    n0 = len(await page.evaluate('G.store.keys()'))
    await page.evaluate("G.setScene('options')")
    await page.wait_for_timeout(300)
    r = await options_item(page, 'START AS NEW PLAYER')
    await tap_rect(page, r, 200)
    await tap_rect(page, await options_item(page, 'SURE? TAP AGAIN'), 500)
    st = await page.evaluate(CLEAN)
    check(n0 >= 7 and st['keys'] == [] and st['settingsDefault'] and st['scene'] == 'boot', f'in-memory store: {n0} keys -> wiped: {st}')
    check(not errs2, f'{name}: no errors without localStorage {errs2[:3]}')
    await b.close()


async def main():
    async with async_playwright() as p:
        for name in DEVICES:
            await run(p, name)
    print('FAILURES:' if fails else 'ALL OK', fails)


asyncio.run(main())
