# A few candidate thumbnails (640x400) of a ride: a backflip over a house with the aurora and the city behind.
# usage: (python3 -m http.server $L3_PORT in repo root, default 8103) python3 luke3/tools/thumb.py [outdir]
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L3_PORT', '8103')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l3_thumb'
os.makedirs(OUT, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, device_scale_factor=1, has_touch=True, is_mobile=True)
        page = await ctx.new_page()
        await page.goto(f'http://127.0.0.1:{PORT}/luke3/index.html?fresh=1'); await page.wait_for_timeout(700)
        await page.evaluate("""(()=>{
          G.setScene('game',{seed:31337}); G.scene.tut=null; G.scene.banner=null; G.progress.d.equip.scarf='rod';
          const T=G.scene.world.t; T.ensure(4000);
          const h=T.houses.find(h=>h.x0>1900 && !h.long);
          const x=h.x0-14;
          const w2=new G.World(31337); w2.t.ensure(x+300); w2.r.x=x; w2.r.y=w2.t.h(x); w2.r.s=17; w2.r.mode='ground'; w2.r.ang=Math.atan(w2.t.slope(x)); w2.carry=2; w2.nextAvX=1e9; w2.combo=3;
          G.scene.world=w2; G.render.reset(w2);
          window.__bot=new G.Bot(w2,{flips:true, maxFlips:1}); window.__bot.cool=99; window.__bi=setInterval(()=>{ if(G.sceneName==='game' && G.scene.state==='play') window.__bot.update(1/60); },16);
          G.scene.drawHud=function(){}; G.scene.drawPops=function(){}; G.render.basePPM=()=>G.H/10.5;
        })()""")
        from PIL import Image
        for i in range(16):
            await page.wait_for_timeout(110)
            await page.screenshot(path=f'{OUT}/big_{i:02d}.png')
            Image.open(f'{OUT}/big_{i:02d}.png').resize((640, 400), Image.LANCZOS).save(f'{OUT}/thumb_{i:02d}.png')
        await b.close()
asyncio.run(main())
