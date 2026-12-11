# Two players on one touch screen: full flow with CDP multi-touch, on a tablet and a phone.
# needs: python3 -m http.server 8091 (repo root; other port: PORT=nnnn). usage: python3 fotball/tools/touch2p.py [outdir]
import asyncio, sys, os
from playwright.async_api import async_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots2p'
os.makedirs(OUT, exist_ok=True)
URL = f"http://localhost:{os.environ.get('PORT', '8091')}/fotball/index.html"
DEVICES = {
    'tab': {'viewport': {'width': 1280, 'height': 800}, 'device_scale_factor': 2, 'has_touch': True, 'is_mobile': True},
    'phone': {'viewport': {'width': 915, 'height': 412}, 'device_scale_factor': 2.625, 'has_touch': True, 'is_mobile': True},
}
fails = []


def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond:
        fails.append(msg)


class T:
    def __init__(self, page, cdp, name):
        self.page, self.cdp, self.name = page, cdp, name
        self.pts = {}

    async def k(self):
        return await self.page.evaluate('G.scale / devicePixelRatio')

    async def ev(self, js):
        return await self.page.evaluate(js)

    async def send(self, typ):
        k = await self.k()
        tp = [{'x': x * k, 'y': y * k, 'id': i} for i, (x, y) in self.pts.items()]
        await self.cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': tp})

    async def down(self, i, x, y):
        self.pts[i] = (x, y)
        await self.send('touchStart')

    async def move(self, i, x, y):
        self.pts[i] = (x, y)
        await self.send('touchMove')

    async def up(self, i):
        self.pts.pop(i, None)
        await self.send('touchEnd')

    async def tap(self, x, y, wait=150):
        await self.down(99, x, y)
        await self.page.wait_for_timeout(40)
        await self.up(99)
        await self.page.wait_for_timeout(wait)

    async def tap_rect(self, r, wait=250):
        await self.tap(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2, wait)

    async def shot(self, tag):
        await self.page.screenshot(path=f'{OUT}/{self.name}_{tag}.png')


async def run(p, name):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = await b.new_context(**DEVICES[name])
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await page.goto(URL + '?scene=menu')
    await page.wait_for_timeout(300)
    await page.evaluate('localStorage.clear()')
    await page.goto(URL + '?scene=menu')
    await page.wait_for_timeout(500)
    cdp = await ctx.new_cdp_session(page)
    t = T(page, cdp, name)
    geo = await t.ev('({W:G.W,H:G.H,scale:G.scale})')
    print(f'--- {name}', geo)
    W, H = geo['W'], geo['H']

    # ---- menu -> 2 PLAYERS (touch) ----
    await t.tap(4, H - 30, 300)
    labels = await t.ev('G.scenes.menu.items().map(i=>i.label+(i.disabled?"(off)":""))')
    idx = labels.index('2 PLAYERS') if '2 PLAYERS' in labels else -1
    check(idx >= 0, f'menu has an enabled 2 PLAYERS item: {labels}')
    await t.shot('01_menu')
    r = await t.ev(f'G.scenes.menu.rects[{idx}]')
    await t.tap_rect(r, 400)
    st = await t.ev('({s:G.sceneName, mode:G.scene.mode, touch:G.scene.touch, title:G.scene.title()})')
    check(st['s'] == 'teams' and st['mode'] == '2p' and st['touch'], f'teams scene in same-screen mode: {st}')
    await t.shot('02_teams_p1')
    # P1 picks Arsenal (0), P2 picks Leeds (6) - by touch
    await t.tap_rect(await t.ev('G.scene.cellRects[0]'), 400)
    check(await t.ev('G.scene.step') == 1, 'P1 picked by touch')
    await t.shot('03_teams_p2')
    await t.tap_rect(await t.ev('G.scene.cellRects[6]'), 500)
    check(await t.ev('G.sceneName') == 'prematch', 'P2 picked by touch -> prematch')
    await page.wait_for_timeout(500)
    # assist: right player ON, left stays OFF
    rects = await t.ev('G.scene.assistRects')
    check(len(rects) == 2, f'two assist switches ({len(rects)})')
    await t.tap_rect(rects[1], 300)
    a2 = await t.ev('G.settings.assist2')
    check(a2 == [False, True], f'right player assist ON, left OFF: {a2}')
    check(await t.ev('JSON.parse(localStorage.getItem("bd91_settings")).assist2[1]') is True, 'assist choice persisted')
    check(await t.ev('G.sceneName') == 'prematch', 'toggling does not kick off')
    await t.shot('04_prematch')
    await t.tap(W / 2, H * 0.3, 1200)
    m = await t.ev('(()=>{const M=G.scene.M;return {s:G.sceneName,touch2p:M.opts.touch2p,assist:M.teams.map(t=>t.assist),seat:M.teams.map(t=>M.seat(t)),guide:G.scene.V.guide}})()')
    check(m['s'] == 'match' and m['touch2p'] and m['assist'] == [False, True], f'match started: {m}')
    await page.wait_for_timeout(600)
    await t.shot('05_match_guide')

    # ---- 4 fingers: both sticks + a button each ----
    async def layout():
        return await t.ev('(()=>{const V=G.scene.V;return {L:V.buttons2(0),R:V.buttons2(1),zl:V.stickZone(0),zr:V.stickZone(1)}})()')
    L = await layout()
    check(L['L']['B']['r'] == 20 and L['R']['B']['r'] == 25, f"assisted side has big buttons (L {L['L']['B']['r']}, R {L['R']['B']['r']})")
    # roles by position
    roles = await t.ev(f"""(()=>{{const V=G.scene.V,f=V.touchLayout;return [f(20,{H}-40),f({W}-20,{H}-40),f({L['L']['A']['x']},{L['L']['A']['y']}),f({L['L']['B']['x']},{L['L']['B']['y']}),f({L['R']['A']['x']},{L['R']['A']['y']}),f({L['R']['B']['x']},{L['R']['B']['y']}),f({W}-6,4),f({W}/2,{H}*0.3)]}})()""")
    check(roles == ['stick', 'stick1', 'A', 'B', 'A1', 'B1', None, None], f'touch roles by position (first half): {roles}')
    # finish the kick-off routine first so play is live
    await t.ev("(()=>{const M=G.scene.M;M.state='play';M.restart=null;M.ball.owner=null;M.ball.x=367;M.ball.y=30;M.ball.vx=M.ball.vy=0;for(const tt of M.teams){tt.manualT=99;}const a=M.teams[0].players[6],c=M.teams[1].players[6];a.x=250;a.y=250;c.x=480;c.y=250;M.teams[0].controlled=a;M.teams[1].controlled=c;})()")
    p0 = await t.ev('(()=>{const M=G.scene.M;return [M.teams[0].controlled.x,M.teams[0].controlled.y,M.teams[1].controlled.x,M.teams[1].controlled.y]})()')
    sl = (30, H - 60); sr = (W - 30, H - 60)
    await t.down(1, *sl)
    await t.down(2, *sr)
    for s in range(1, 7):
        await t.move(1, sl[0], sl[1] - s * 5)      # left stick: up
        await t.move(2, sr[0], sr[1] + min(s * 5, 20))  # right stick: down
        await page.wait_for_timeout(30)
    await page.wait_for_timeout(500)
    p1 = await t.ev('(()=>{const M=G.scene.M;return [M.teams[0].controlled.x,M.teams[0].controlled.y,M.teams[1].controlled.x,M.teams[1].controlled.y]})()')
    check(p1[1] < p0[1] - 10 and p1[3] > p0[3] + 10, f'P1 ran up, P2 ran down independently: {[round(v) for v in p0]} -> {[round(v) for v in p1]}')
    # now a button each while both sticks stay held (4 fingers)
    await t.down(3, L['L']['A']['x'], L['L']['A']['y'])
    await t.down(4, L['R']['B']['x'], L['R']['B']['y'])
    await page.wait_for_timeout(120)
    pads = await t.ev('G.input.pads.map(p=>({x:+p.x.toFixed(2),y:+p.y.toFixed(2),a:p.a,b:p.b}))')
    sticks = await t.ev('G.input.sticks.map(s=>!!s)')
    check(pads[0]['y'] < -0.5 and pads[1]['y'] > 0.5, f'4 fingers: both sticks still drive their own pad: {pads}')
    check(pads[0]['a'] and not pads[0]['b'] and pads[1]['b'] and not pads[1]['a'], '4 fingers: left A -> pad 0, right B -> pad 1')
    check(sticks == [True, True], '4 fingers: two floating sticks at once')
    await t.shot('06_four_fingers')
    for i in (3, 4, 1, 2):
        await t.up(i)
    await page.wait_for_timeout(200)
    check(await t.ev('G.input.sticks.every(s=>!s) && !G.input.pads[0].a && !G.input.pads[1].b'), 'all fingers released')

    # ---- half time: swap seats ----
    await t.ev("(()=>{const M=G.scene.M;M.clock=M.halfLen+10;M.ball.x=367;M.ball.y=238;M.ball.owner=null;})()")
    await page.wait_for_timeout(1900)
    check(await t.ev('G.scene.M.state') == 'halftime', 'half time reached')
    await t.shot('07_halftime')
    await t.tap(W * 0.8, H * 0.2, 600)
    s2 = await t.ev('(()=>{const M=G.scene.M;return {state:M.state,half:M.half,seat:M.teams.map(t=>M.seat(t))}})()')
    check(s2['half'] == 2 and s2['seat'] == [1, 0], f'second half via tap by the right player; ends swapped: {s2}')
    roles2 = await t.ev(f"(()=>{{const f=G.scene.V.touchLayout;return [f(20,{H}-40),f({W}-20,{H}-40)]}})()")
    check(roles2 == ['stick1', 'stick'], f'controls follow the team: left stick now drives P2 ({roles2})')
    await page.wait_for_timeout(1500)
    await t.shot('08_second_half')
    L2 = await layout()
    check(L2['L']['B']['r'] == 25 and L2['R']['B']['r'] == 20, 'big (assisted) buttons moved to the left with P2')
    # left stick now moves team 1's player
    await t.ev("(()=>{const M=G.scene.M;M.state='play';M.restart=null;M.ball.owner=null;M.ball.x=367;M.ball.y=30;for(const tt of M.teams)tt.manualT=99;})()")
    q0 = await t.ev('G.scene.M.teams[1].controlled.y')
    await t.down(1, 30, H - 60)
    for s in range(1, 6):
        await t.move(1, 30, H - 60 - s * 6)
        await page.wait_for_timeout(30)
    await page.wait_for_timeout(500)
    q1 = await t.ev('G.scene.M.teams[1].controlled.y')
    await t.up(1)
    check(q1 < q0 - 10, f'after the swap the left stick moves P2 ({q0:.0f} -> {q1:.0f})')

    # ---- an assisted goal: confetti ----
    await t.ev("(()=>{const M=G.scene.M,tm=M.teams[1],p=tm.players[9],gx=M.helpers.attackX(tm),iv=M.helpers.into(tm);M.state='play';M.restart=null;M.ball.owner=null;M.ball.last=p;M.ball.x=gx+iv*3;M.ball.y=G.PITCH.CY;M.ball.z=2;M.ball.vx=iv*40;})()")
    await page.wait_for_timeout(800)
    await t.shot('09_assisted_goal')
    check(await t.ev("G.scene.M.state") == 'goal' and await t.ev("G.scene.M.goalTeam.i") == 1, 'assisted side scored')

    # ---- full time -> result -> rematch ----
    await t.ev("(()=>{const M=G.scene.M;M.state='play';M.restart=null;M.ball.owner=null;M.ball.x=367;M.ball.y=238;M.clock=M.halfLen+10;})()")
    await page.wait_for_timeout(2200)
    check(await t.ev('G.scene.M.state') == 'fulltime', 'full time')
    await t.shot('10_fulltime')
    await t.tap(W * 0.2, H * 0.8, 800)
    check(await t.ev('G.sceneName') == 'result', 'result via tap by the left player')
    await page.wait_for_timeout(700)
    await t.shot('11_result')
    await t.tap_rect(await t.ev('G.scene.rematchRect'), 600)
    rm = await t.ev('({s:G.sceneName,mode:G.scene.p&&G.scene.p.mode,touch:G.scene.p&&G.scene.p.touch,slots:G.scene.assistSlots().map(s=>s.get())})')
    check(rm['s'] == 'prematch' and rm['mode'] == '2p' and rm['touch'] and rm['slots'] == [False, True], f'rematch keeps 2P touch + assist choices: {rm}')

    # ---- shootout, both humans on touch ----
    await t.ev("G.setScene('match',{home:G.TEAMS[0],away:G.TEAMS[6],humanHome:0,humanAway:1,twoPlayer:true,touch2p:true,assist:[false,true],weather:'heavy',halfLen:60,difficulty:1,needWinner:true})")
    await page.wait_for_timeout(900)
    await t.ev("(()=>{const M=G.scene.M;M.half=2;for(const tt of M.teams)tt.side=1-tt.side;M.teams[0].score=M.teams[1].score=1;M.state='play';M.restart=null;M.ball.owner=null;M.ball.x=367;M.ball.y=238;M.clock=999;})()")
    await page.wait_for_timeout(2200)
    check(await t.ev('G.scene.M.state') == 'prepens', 'penalties')
    await t.tap(W / 2, H / 2, 500)
    kicks, good, shot_taken = 0, 0, 0
    for it in range(60):
        st = await t.ev("(()=>{if(G.sceneName!=='match')return {scene:G.sceneName};const M=G.scene.M;return {scene:'match',state:M.state,turn:M.so&&M.so.turn,ready:!!(M.restart&&M.restart.readyT>0.5),done:M.so&&M.so.done,seat:M.teams.map(t=>M.seat(t))}})()")
        if st['scene'] != 'match' or st['state'] == 'fulltime':
            break
        if st['state'] == 'restart' and st['ready']:
            kt = st['turn']; keeper = 1 - kt
            kseat = st['seat'][keeper]; sseat = st['seat'][kt]
            want = 1 if kicks % 2 else -1
            lay = await layout()
            # keeper: drag the stick on their side up or down; kicker: aim down + PASS
            kx = 30 if kseat == 0 else W - 30
            await t.down(1, kx, H * 0.6)
            for s in range(1, 6):
                await t.move(1, kx, H * 0.6 + want * s * 6)
                await page.wait_for_timeout(25)
            if kicks == 0:
                await t.shot('12_shootout_aim')
            bt = lay['L' if sseat == 0 else 'R']['A']
            await t.down(2, bt['x'], bt['y'])
            await page.wait_for_timeout(60)
            g = await t.ev('(()=>{const M=G.scene.M;return M.penalty?{k:M.penalty.kicked,g:M.penalty.guess}:{k:true,g:null}})()')
            await t.up(2)
            await t.up(1)
            kicks += 1
            if g['g'] == want:
                good += 1
            else:
                print('   kick', kicks, 'keeper seat', kseat, 'want', want, 'got', g)
            if not shot_taken:
                await page.wait_for_timeout(250)
                await t.shot('13_shootout_kick')
                shot_taken = 1
        await page.wait_for_timeout(300)
    check(kicks >= 6 and good == kicks, f'shootout: {kicks} kicks taken by touch, keeper dive from the keeper side stick {good}/{kicks}')
    await page.wait_for_timeout(1200)
    await t.shot('14_shootout_end')

    # ---- 1P assist via OPTIONS ----
    await t.ev("G.setScene('options')")
    await page.wait_for_timeout(400)
    its = await t.ev('G.scene.items().map(i=>i.label)')
    ai = its.index('ASSIST (1P)')
    await t.ev('G.scene.render(G.ctx)')
    await t.tap_rect(await t.ev(f'G.scene.rects[{ai}]'), 300)
    check(await t.ev('G.settings.assist') is True, 'OPTIONS: ASSIST (1P) toggled on by touch')
    await t.shot('15_options')
    await t.ev("G.setScene('menu')")
    await page.wait_for_timeout(300)
    await t.tap_rect(await t.ev('G.scenes.menu.rects[0]'), 400)
    await t.tap_rect(await t.ev('G.scene.cellRects[2]'), 400)
    await t.tap_rect(await t.ev('G.scene.cellRects[9]'), 700)
    check(await t.ev('G.scene.assistSlots().length') == 1 and await t.ev('G.scene.assistSlots()[0].get()'), 'prematch (1P) shows ASSIST: ON')
    await t.shot('16_prematch_1p')
    await t.tap(W / 2, H * 0.3, 1500)
    one = await t.ev('(()=>{const M=G.scene.M,V=G.scene.V;return {assist:M.teams.map(t=>t.assist),r:V.buttons().B.r,two:V.two}})()')
    check(one['assist'] == [True, False] and one['r'] == 25 and not one['two'], f'1P assisted match with big buttons: {one}')
    await page.wait_for_timeout(1000)
    await t.shot('17_match_1p_assist')

    check(not errs, f'{name}: no console errors {errs[:5]}')
    await b.close()


async def main():
    async with async_playwright() as p:
        for name in DEVICES:
            await run(p, name)
    print('FAILURES:' if fails else 'ALL OK', fails)


asyncio.run(main())
