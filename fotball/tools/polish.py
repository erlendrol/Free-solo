import asyncio, os
from playwright.async_api import async_playwright
OUT='/home/claude/shots'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(**p.devices['Pixel 7 landscape'])
        page = await ctx.new_page()
        errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(f"http://localhost:{os.environ.get('PORT', '8091')}/fotball/index.html"); await page.wait_for_timeout(300)
        await page.evaluate("localStorage.clear(); G.input.touchSeen=true; G.setScene('menu')"); await page.wait_for_timeout(700)
        await page.screenshot(path=f'{OUT}/p_menu.png')
        await page.evaluate("G.settings.touchSize='large'; G.setScene('match',{home:G.TEAMS[3],away:G.TEAMS[12],humanHome:0,humanAway:-1,weather:'heavy',halfLen:150,difficulty:1})")
        await page.wait_for_timeout(1200)
        # slide + kick near camera to see particles
        await page.evaluate("""(()=>{const M=G.scene.M;M.state='play';M.restart=null;const p=M.teams[0].players[9];M.ball.owner=p;p.x=G.PITCH.PW-120;p.y=G.PITCH.CY;p.dir=0;M.teams[0].controlled=p;})()""")
        await page.keyboard.down('KeyC'); await page.wait_for_timeout(500); await page.keyboard.up('KeyC')
        await page.wait_for_timeout(120)
        await page.screenshot(path=f'{OUT}/p_kick.png')
        await page.wait_for_timeout(500)
        await page.screenshot(path=f'{OUT}/p_net.png')
        await page.evaluate("(()=>{const M=G.scene.M;M.half=2;M.clock=999;M.state='play';M.restart=null;M.ball.owner=null;M.ball.x=300;M.ball.y=200;})()")
        await page.wait_for_timeout(4500)
        await page.evaluate("G.setScene('result',{M:G.scene.M})"); await page.wait_for_timeout(600)
        await page.screenshot(path=f'{OUT}/p_result.png')
        print(errs)
        await b.close()
asyncio.run(main())
