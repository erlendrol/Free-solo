# Result cards at many viewports (incl. Firefox-on-Android-like heights): a trip home with 5 and 2 legs, time up,
# a free-drive leg. Checks that the card sits between the top and the buttons, that every line keeps a readable
# height (font >= 9 px, rows not squeezed) and that the buttons are on screen; writes a contact sheet per variant.
# usage: (python3 -m http.server $L4_PORT in repo root, default 8107) [L4_VIEWS=WxH,...] python3 luke4/tools/results_shots.py [outdir]
import asyncio, sys, os
from playwright.async_api import async_playwright
from PIL import Image
PORT = os.environ.get('L4_PORT', '8107')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l4_results'
os.makedirs(OUT, exist_ok=True)
VIEWS = [(1280, 800, 2), (1280, 690, 2), (1280, 640, 2), (800, 1280, 2), (800, 1180, 2), (915, 412, 2.625), (915, 360, 2.625), (412, 915, 2.625), (412, 780, 2.625)]
if os.environ.get('L4_VIEWS'):  # e.g. L4_VIEWS=915x300,1280x520 for extreme heights
    VIEWS = [tuple(int(n) for n in v.split('x')) + (2,) for v in os.environ['L4_VIEWS'].split(',')]
SETUP = {
  'home5': "(()=>{G.setScene('drive',{mode:'trip'}); const sc=G.scene, d=sc.d; d.route='rv3'; d.track.setLegs(G.ROUTES[1].legs); d.legTimes=[78.4,70.2,69.9,73.0,84.7]; d.elapsed=376.2; d.state='done'; sc.newTrip=true; sc.continues=1; sc.showResults();})()",
  'home2': "(()=>{G.setScene('drive',{mode:'trip'}); const sc=G.scene, d=sc.d; d.legTimes=[78.4,70.2]; d.elapsed=148.6; d.state='done'; sc.showResults();})()",
  'timeup': "(()=>{G.setScene('drive',{mode:'trip'}); const sc=G.scene, d=sc.d; d.legIdx=2; d.p.z=d.track.legStart[2]*4+900; d.state='timeup'; sc.showTimeUp();})()",
  'leg': "(()=>{G.setScene('drive',{mode:'free', leg:'dovre'}); const sc=G.scene, d=sc.d; d.legTimes=[83.24]; d.elapsed=83.24; d.state='done'; sc.newBest=true; sc.showResults();})()",
}
CHECK = """(()=>{
  const sc=G.scene, L=sc.resLayout || sc.layoutResults(); const b=Math.min(...sc.buttons.map(x=>x.y)); const bb=Math.max(...sc.buttons.map(x=>x.y+x.h));
  let minFont=1e9; for (const t of L.items) if (t.size && t.kind !== 'rule') minFont=Math.min(minFont, t.size*L.k);
  return {k:+L.k.toFixed(2), cols:L.cols, top:+L.py.toFixed(1), bottom:+(L.py+L.ph).toFixed(1), btnTop:+b.toFixed(1), btnBottom:+bb.toFixed(1), H:G.H, minFont:+minFont.toFixed(1), u:+G.u.toFixed(2)};
})()"""
fails = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for var, js in SETUP.items():
            files = []
            for (w, h, dpr) in VIEWS:
                ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True, is_mobile=True)
                pg = await ctx.new_page()
                errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://127.0.0.1:{PORT}/luke4/index.html?fresh=1')
                await pg.wait_for_timeout(700)
                await pg.evaluate("G.settings.quality='low'; G.applyQuality(true); G.MAX_PX=4e5; G.resize(true); G.watchPerf=()=>{}")
                await pg.evaluate(js)
                await pg.wait_for_timeout(900)
                r = await pg.evaluate(CHECK)
                f = f'{OUT}/{var}_{w}x{h}.png'
                await pg.screenshot(path=f)
                files.append(f)
                ok = r['top'] >= 0 and r['bottom'] <= r['btnTop'] + 0.5 and r['btnBottom'] <= r['H'] and r['minFont'] >= 9 and not errs
                print(('ok   ' if ok else 'FAIL ') + f'{var:6s} {w}x{h}: {r} {errs[:1]}')
                if not ok: fails.append(f'{var} {w}x{h}')
                await ctx.close()
            ims = [Image.open(f) for f in files]
            th = 360
            ims = [im.resize((int(im.width * th / im.height), th)) for im in ims]
            sheet = Image.new('RGB', (sum(im.width for im in ims) + 6 * len(ims), th), (40, 40, 40))
            x = 0
            for im in ims: sheet.paste(im, (x, 0)); x += im.width + 6
            sheet.save(f'{OUT}/sheet_{var}.png')
        await b.close()
    print('FAILED: ' + ', '.join(fails) if fails else 'results_shots ALL OK')
asyncio.run(main())
