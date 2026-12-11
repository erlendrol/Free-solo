import asyncio, random, os
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(**p.devices['Pixel 7 landscape'])
        page = await ctx.new_page()
        errs=[]; page.on('pageerror', lambda e: errs.append(str(e))); page.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await page.goto(f"http://localhost:{os.environ.get('PORT', '8091')}/fotball/index.html"); await page.wait_for_timeout(300)
        await page.evaluate("localStorage.clear()")
        vp = page.viewport_size
        keys = ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Escape','KeyX','KeyC','Space','KeyP']
        scenes = {}
        random.seed(7)
        for i in range(900):
            r = random.random()
            if r < 0.45: await page.touchscreen.tap(random.random()*vp['width'], random.random()*vp['height'])
            elif r < 0.9: await page.keyboard.press(random.choice(keys))
            elif r < 0.95: await page.go_back()
            else: await page.wait_for_timeout(400)
            await page.wait_for_timeout(random.choice([30,80,150]))
            if i % 20 == 0:
                sc = await page.evaluate('G.sceneName'); scenes[sc] = scenes.get(sc,0)+1
                # speed things along inside matches
                await page.evaluate("if(G.sceneName==='match' && G.scene.M && Math.random()<0.3){G.scene.M.clock+=40}")
        print('scenes visited', scenes)
        print('errors', errs[:10])
        await b.close()
asyncio.run(main())
