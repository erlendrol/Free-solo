# Screenshots of each kind of course feature (teleports a bot rider just before one), plus the snow slide
# and a crash. usage: (python3 -m http.server $L3_PORT in repo root, default 8103) python3 luke3/tools/features.py [outdir] [WxH@dpr]
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L3_PORT', '8103')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l3_feat'
os.makedirs(OUT, exist_ok=True)
spec = sys.argv[2] if len(sys.argv) > 2 else '1280x800@2'
wh, dpr = spec.split('@'); W, H = map(int, wh.split('x'))
URL = f'http://127.0.0.1:{PORT}/luke3/index.html'
FEATS = [('gap', 0.55), ('cliff', 0.6), ('lake', 1.2), ('fence', 0.9), ('garland', 0.9), ('house', 1.0), ('longhouse', 1.0), ('pile', 0.8), ('rocks', 0.9)]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=float(dpr), has_touch=True, is_mobile=True)
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(URL + '?fresh=1')
        await page.wait_for_timeout(800)
        for name, wait in FEATS:
            found = await page.evaluate("""(name)=>{
              G.setScene('game',{seed:31337}); G.scene.tut=null; G.scene.banner=null;
              const w=G.scene.world, T=w.t; T.ensure(5000);
              let x=null;
              if (name==='garland') { const r=T.rails.find(r=>r.kind==='garland'); x=r&&r.x0-14; }
              else if (name==='longhouse') { const h=T.houses.find(h=>h.long); x=h&&h.x0-16; }
              else { const s=T.sections.find(s=>s.type===name && s.x0>300); x=s&&s.x0+ (name==='lake'?10:name==='gap'||name==='cliff'?4:2); }
              if (x==null) return false;
              const w2=new G.World(31337); w2.t.ensure(x+300); w2.r.x=x; w2.r.y=w2.t.h(x); w2.r.s=15; w2.r.mode='ground'; w2.r.ang=Math.atan(w2.t.slope(x)); w2.carry=3; w2.nextAvX=1e9;
              G.scene.world=w2; G.render.reset(w2);
              window.__bot=new G.Bot(w2,{flips:true}); clearInterval(window.__bi); window.__bi=setInterval(()=>{ if(G.sceneName==='game' && G.scene.state==='play') window.__bot.update(1/60); },16);
              return true; }""", name)
            if not found: print('no', name); continue
            await page.wait_for_timeout(int(wait * 1000))
            await page.screenshot(path=f'{OUT}/{wh}_{name}.png')
        # the snow slide closing in
        await page.evaluate("""(()=>{ G.setScene('game',{seed:4242}); G.scene.tut=null; const w=G.scene.world; w.nextAvX=60; clearInterval(window.__bi); window.__bot=new G.Bot(w,{flips:false}); window.__bi=setInterval(()=>{ if(G.sceneName==='game' && G.scene.state==='play'){ window.__bot.update(1/60); if(w.av && w.r.mode==='ground') w.r.s=Math.min(w.r.s, 11);} },16); })()""")
        await page.wait_for_timeout(9000)
        await page.screenshot(path=f'{OUT}/{wh}_avalanche.png')
        # a crash
        await page.evaluate("(()=>{ G.setScene('game',{seed:77}); G.scene.tut=null; clearInterval(window.__bi); })()")
        await page.wait_for_timeout(2500)
        await page.evaluate("G.scene.world.doCrash('landing')")
        await page.wait_for_timeout(450)
        await page.screenshot(path=f'{OUT}/{wh}_crash.png')
        print('errors', errs)
        await b.close()
asyncio.run(main())
