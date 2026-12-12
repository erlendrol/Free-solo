# Offline audio render (OfflineAudioContext in Chrome, with the real AudioWorklet engine and the real music
# sequencer): every engine through a scripted drive (idle, full-throttle pulls through the gears, lift-off,
# braking with downshifts), every radio tune, and engine + tune together. Checks levels and clipping.
# usage: (python3 -m http.server $L4_PORT in repo root, default 8107) python3 luke4/tools/audio_test.py [outdir]
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get('L4_PORT', '8107')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/l4_audio'
os.makedirs(OUT, exist_ok=True)
fails = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': 640, 'height': 400})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://127.0.0.1:{PORT}/luke4/index.html?scene=view&leg=dovre&frozen=1')
        await pg.wait_for_timeout(800)
        cases = [('engine ' + c, {'car': c, 'secs': 9}) for c in ['jerv', 'falk', 'orn', 'stille']]
        cases += [('radio ' + s, {'station': s, 'secs': 12}) for s in ['fjell', 'stjerne', 'morketid']]
        cases += [('engine+radio falk/fjell', {'car': 'falk', 'station': 'fjell', 'secs': 9}), ('engine+radio jerv/morketid', {'car': 'jerv', 'station': 'morketid', 'secs': 9})]
        for name, o in cases:
            r = await pg.evaluate("o => G.audio.renderOffline(o)", o)
            print(f"{name:28s} peak {r['peak']:.3f}  rms {r['rmsDb']:.1f} dBFS  clipped samples {r['clipped']}  worklet {r['worklet']}")
            if r['clipped'] > 0: fails.append(name + ' clips')
            if r['peak'] < 0.05: fails.append(name + ' silent')
            if r['rmsDb'] > -8: fails.append(name + ' too loud')
            if r['rmsDb'] < -40: fails.append(name + ' too quiet')
        if errs: fails.append('errors ' + str(errs))
        await b.close()
    print('FAILS: ' + '; '.join(fails) if fails else 'audio_test ALL OK')
asyncio.run(main())
