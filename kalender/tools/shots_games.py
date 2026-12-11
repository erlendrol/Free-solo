# Raw screenshots of the games for the calendar thumbnails (candidates -> /tmp/kal/raw).
# needs: python3 -m http.server 8102 in the repo root. usage: python3 kalender/tools/shots_games.py
import asyncio, os
from playwright.async_api import async_playwright
ORIGIN = f"http://localhost:{os.environ.get('PORT', '8102')}"
OUT = os.environ.get('OUT', '/tmp/kal/raw')

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        # BOXING DAY '91: a demo match on snow (2x pixel scale)
        ctx = await b.new_context(viewport={'width': 854, 'height': 534})
        page = await ctx.new_page()
        await page.goto(ORIGIN + '/fotball/index.html?scene=menu')
        await page.wait_for_timeout(1200)
        await page.screenshot(path=f'{OUT}/fotball_menu.png')
        for _ in range(3):
            await page.keyboard.press('ArrowDown'); await page.wait_for_timeout(120)
        await page.keyboard.press('Enter')
        await page.wait_for_timeout(2500)
        # floodlit dusk (as in the second half) for a moodier picture
        await page.evaluate("(()=>{const M=G.scene.M; M.dark=()=>0.36; M.lightsOn=()=>true;})()")
        for i, wait in enumerate([1500, 3000, 3000]):
            await page.wait_for_timeout(wait)
            await page.screenshot(path=f'{OUT}/fotball_match{i}.png')
        await page.evaluate("G.setScene('intro')")
        await page.wait_for_timeout(2500)
        await page.screenshot(path=f'{OUT}/fotball_intro.png')
        await ctx.close()
        # NORDLYS: title and the table in play (modern graphics)
        ctx = await b.new_context(viewport={'width': 600, 'height': 800}, device_scale_factor=1.5, has_touch=True, is_mobile=True)
        page = await ctx.new_page()
        await page.goto(ORIGIN + '/nordlys/index.html?fresh=1')
        await page.wait_for_timeout(1500)
        await page.screenshot(path=f'{OUT}/nordlys_title.png')
        await page.evaluate("G.setScene('game', { mode: G.settings.mode })")
        await page.wait_for_timeout(800)
        await page.evaluate("window.__bot = new G.Bot(G.scene.g, 0.95); window.__bi = setInterval(()=>{ if (G.sceneName==='game' && !G.scene.paused) window.__bot.update(1/60); }, 16)")
        for i, wait in enumerate([2500, 3000, 4000, 4000]):
            await page.wait_for_timeout(wait)
            await page.screenshot(path=f'{OUT}/nordlys_game{i}.png')
        await ctx.close()
        await b.close()

asyncio.run(main())
