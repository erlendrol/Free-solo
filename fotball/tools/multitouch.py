import asyncio, os
from playwright.async_api import async_playwright
OUT='/home/claude/shots'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        dev = p.devices['Pixel 7 landscape'] if 'Pixel 7 landscape' in p.devices else p.devices['Pixel 5 landscape']
        ctx = await b.new_context(**dev)
        page = await ctx.new_page()
        errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(f"http://localhost:{os.environ.get('PORT', '8091')}/fotball/index.html"); await page.wait_for_timeout(300)
        vp = page.viewport_size
        print('viewport', vp, await page.evaluate("({W:G.W,H:G.H,scale:G.scale,dpr:devicePixelRatio})"))
        await page.evaluate("G.input.touchSeen=true; G.setScene('match',{home:G.TEAMS[0],away:G.TEAMS[6],humanHome:0,humanAway:-1,weather:'heavy',halfLen:150,difficulty:1})")
        await page.wait_for_timeout(1000)
        cdp = await ctx.new_cdp_session(page)
        geo = await page.evaluate("(()=>{const b=G.scene.V.buttons();return {A:b.A,B:b.B,W:G.W,H:G.H}})()")
        sx = vp['width']/geo['W']; sy = vp['height']/geo['H']
        A = (geo['A']['x']*sx, geo['A']['y']*sy); B=(geo['B']['x']*sx, geo['B']['y']*sy)
        async def touch(typ, pts):
            await cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x':x,'y':y,'id':i} for (i,x,y) in pts]})
        # kick off with A
        await touch('touchStart', [(2, *A)]); await page.wait_for_timeout(80); await touch('touchEnd', [])
        await page.wait_for_timeout(400)
        st0 = await page.evaluate("(()=>{const M=G.scene.M,c=M.teams[0].controlled;return {state:M.state,c:c.name,x:Math.round(c.x),y:Math.round(c.y),passes:M.stats.passes[0]}})()")
        print('after A tap', st0)
        # drag stick to the right (down-right) and hold
        s0=(120, 260)
        await touch('touchStart', [(1, *s0)])
        for k in range(1,8):
            await touch('touchMove', [(1, s0[0]+k*12, s0[1])]); await page.wait_for_timeout(30)
        await page.wait_for_timeout(800)
        st1 = await page.evaluate("(()=>{const M=G.scene.M,c=M.teams[0].controlled,p=G.input.pads[0];return {c:c.name,x:Math.round(c.x),y:Math.round(c.y),pad:[+p.x.toFixed(2),+p.y.toFixed(2)],stick:!!G.input.stick}})()")
        print('holding stick', st1)
        await page.screenshot(path=f'{OUT}/mt_stick.png')
        # while holding the stick, press B (second finger)
        await touch('touchStart', [(1, s0[0]+84, s0[1]), (3, *B)])
        await page.wait_for_timeout(120)
        st2 = await page.evaluate("(()=>{const p=G.input.pads[0];return {a:p.a,b:p.b,x:+p.x.toFixed(2)}})()")
        print('stick+B down', st2)
        await page.screenshot(path=f'{OUT}/mt_both.png')
        await touch('touchMove', [(1, s0[0]+84, s0[1]), (3, *B)])
        await touch('touchEnd', [(1, s0[0]+84, s0[1])])  # lift one finger first, then the other
        await page.wait_for_timeout(100)
        await touch('touchEnd', [])
        await page.wait_for_timeout(300)
        st3 = await page.evaluate("(()=>{const p=G.input.pads[0];return {a:p.a,b:p.b,x:+p.x.toFixed(2),stick:!!G.input.stick}})()")
        print('released', st3)
        print('errors', errs)
        await b.close()
asyncio.run(main())
