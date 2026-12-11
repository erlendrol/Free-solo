import asyncio, os
from playwright.async_api import async_playwright
OUT='/home/claude/shots'
async def run(p, name, ctxargs, touch):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = await b.new_context(**ctxargs)
    page = await ctx.new_page()
    errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto(f"http://localhost:{os.environ.get('PORT', '8091')}/fotball/index.html"); await page.wait_for_timeout(300)
    await page.evaluate(f"localStorage.clear(); G.input.touchSeen={'true' if touch else 'false'}; G.setScene('prematch',{{home:G.TEAMS[6],away:G.TEAMS[0],mode:'1p'}})")
    await page.wait_for_timeout(500)
    await page.screenshot(path=f'{OUT}/g_{name}_prematch.png')
    await page.evaluate("G.scene.update=()=>{}; G.setScene('match',{home:G.TEAMS[6],away:G.TEAMS[0],humanHome:0,humanAway:-1,weather:'heavy',halfLen:150,difficulty:1})")
    await page.wait_for_timeout(1500)
    await page.screenshot(path=f'{OUT}/g_{name}_guide.png')
    # goal caption
    await page.evaluate("""(()=>{const M=G.scene.M;const p=M.teams[0].players[9];M.state='play';M.restart=null;M.ball.owner=null;M.ball.last=p;M.ball.x=G.PITCH.PW+3;M.ball.y=G.PITCH.CY;M.ball.z=2;})()""")
    await page.wait_for_timeout(1200)
    await page.screenshot(path=f'{OUT}/g_{name}_goal.png')
    print(name, errs)
    await b.close()
async def main():
    async with async_playwright() as p:
        await run(p, 'pixel', p.devices['Pixel 7 landscape'], True)
        await run(p, 'tab', {'viewport':{'width':1180,'height':820},'device_scale_factor':2,'has_touch':True,'is_mobile':True}, True)
        await run(p, 'pc', {'viewport':{'width':1280,'height':720}}, False)
asyncio.run(main())
