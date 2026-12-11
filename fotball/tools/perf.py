import asyncio, sys, os
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        dev = p.devices['Pixel 7 landscape'] if 'Pixel 7 landscape' in p.devices else p.devices['Pixel 5 landscape']
        ctx = await b.new_context(**dev)
        page = await ctx.new_page()
        await page.goto(f"http://localhost:{os.environ.get('PORT', '8091')}/fotball/index.html"); await page.wait_for_timeout(300)
        cdp = await ctx.new_cdp_session(page)
        rate = float(sys.argv[1]) if len(sys.argv)>1 else 6
        await cdp.send('Emulation.setCPUThrottlingRate', {'rate': rate})
        for weather in ['heavy','blizzard']:
            await page.evaluate(f"G.input.touchSeen=true; G.setScene('match',{{home:G.TEAMS[0],away:G.TEAMS[6],humanHome:-1,humanAway:-1,demo:true,weather:'{weather}',halfLen:150,difficulty:1}})")
            await page.wait_for_timeout(1500)
            res = await page.evaluate("""new Promise(res=>{const sc=G.scene;const r0=sc.render.bind(sc),u0=sc.update.bind(sc);let rt=0,ut=0,rn=0,un=0;
              sc.render=(c)=>{const t=performance.now();r0(c);rt+=performance.now()-t;rn++;};
              sc.update=(d)=>{const t=performance.now();u0(d);ut+=performance.now()-t;un++;};
              const t0=performance.now();setTimeout(()=>res({fps:rn/((performance.now()-t0)/1000),render_ms:rt/rn,update_ms:ut/Math.max(1,un),updates_per_s:un/((performance.now()-t0)/1000)}),4000);})""")
            print(weather, 'throttle', rate, {k: round(v,2) for k,v in res.items()})
        await b.close()
asyncio.run(main())
