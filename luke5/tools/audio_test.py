# Offline audio render (OfflineAudioContext with the game's own synth, music and effects): levels and clipping.
# usage: (python3 -m http.server $L5_PORT in repo root, default 8108) python3 luke5/tools/audio_test.py
import asyncio, os, sys
from playwright.async_api import async_playwright
PORT = os.environ.get('L5_PORT', '8108')
JS = r"""
async (scn) => {
  const SR = 44100, DUR = scn.dur;
  const oc = new OfflineAudioContext(2, SR * DUR, SR);
  const A = G.audio;
  A.ctx = oc; A.last = {}; A.songNodes = []; A.seq = null; A._chPan = null;
  A._setup();
  A.ok = () => true;
  G.settings.music = true; G.settings.sfx = true; G.settings.crowd = true; A.applyVolumes();
  if (scn.song) { A.playSong(G.music[scn.song]); if (A.seqTimer) clearInterval(A.seqTimer); A.seqTimer = null; A._schedule(DUR); }
  // effects at given times (rendering is suspended there, then the call happens at that time)
  for (const [t, fn] of scn.ev) oc.suspend(t).then(() => { try { new Function('A', 'G', fn)(A, G); } catch (e) { console.error(e.message); } oc.resume(); });
  const buf = await oc.startRendering();
  if (A.seqTimer) clearInterval(A.seqTimer);
  let peak = 0, sum = 0, n = 0, clip = 0;
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; if (v > 0.99) clip++; sum += d[i] * d[i]; n++; } }
  // left/right balance (stereo panning in use)
  const L = buf.getChannelData(0), R = buf.getChannelData(1); let el = 0, er = 0; for (let i = 0; i < L.length; i++) { el += L[i] * L[i]; er += R[i] * R[i]; }
  return { peak: +peak.toFixed(3), rms: +(10 * Math.log10(sum / n + 1e-12)).toFixed(1), clip, lr: +(10 * Math.log10((el + 1e-9) / (er + 1e-9))).toFixed(1) };
}
"""
CROWD = "A.crowd(0.6);"
SCN = {
  'title music': {'dur': 24, 'song': 'title', 'ev': []},
  'menu music': {'dur': 14, 'song': 'menu', 'ev': []},
  'anthem (podium)': {'dur': 20, 'song': 'anthem', 'ev': [[0.5, "A.cheer(1,true)"], [2, "A.sfx('firework',0.2)"], [3, "A.sfx('firework',0.8)"], [5, "A.sfx('firework',0.5)"]]},
  'ski jump': {'dur': 10, 'ev': [[0.1, CROWD], [0.5, "A.amb({snow:0.9})"], [3, "A.sfx('takeoff',0.5,1); A.amb({wind:0.9, whistle:0.6})"], [4.5, "A.sfx('gust',0.3,0.8)"], [7, "A.amb({}); A.sfx('land',0.5,0.9); A.cheer(1,true)"]]},
  'skating 2p': {'dur': 10, 'ev': [[0.1, CROWD], [1, "A.sfx('gun')"]] + [[1.3 + i * 0.4, f"A.sfx('skate',{0.2 if i % 2 else 0.8},1); A.sfx('skate',{0.3 if i % 2 else 0.7},0.8); A.amb({{ice:{min(1, i / 10)}}})"] for i in range(20)] + [[9, "A.cheer(0.9,true)"]]},
  'biathlon range': {'dur': 9, 'ev': [[0.1, "A.crowd(0.2)"]] + [[0.5 + i * 0.75, "A.sfx('heart',0.5,0.8)"] for i in range(11)] + [[1.5 + i * 1.4, "A.sfx('rifle'); A.sfx(" + ("'hit'" if i % 2 == 0 else "'miss'") + ")"] for i in range(5)] + [[8.5, "A.cheer(0.9,true)"]]},
  'worst case (music + everything)': {'dur': 8, 'song': 'title', 'ev': [[0.1, "A.crowd(1)"], [1, "A.cheer(1,true); A.sfx('medal'); A.sfx('record'); A.sfx('firework',0.5); A.sfx('crash',0.5); A.sfx('gun'); A.amb({wind:1, whistle:1, ice:1, snow:1})"], [1.05, "A.sfx('rifle'); A.sfx('land',0.5,1); A.sfx('fence',0.2)"]]},
}
async def main():
    fails = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page()
        errs = []; pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://127.0.0.1:{PORT}/luke5/index.html?scene=view&ev=hopp&freeze=1')
        await pg.wait_for_timeout(600)
        for name, scn in SCN.items():
            r = await pg.evaluate(JS, scn)
            ok = r['clip'] == 0 and r['peak'] < 0.98 and r['rms'] > -45
            fails += 0 if ok else 1
            print(('  ok   ' if ok else '  FAIL ') + f"{name:32s} peak {r['peak']:.3f}  RMS {r['rms']} dBFS  clipped samples {r['clip']}  L/R {r['lr']} dB")
        await b.close()
    print('errors:', errs)
    print('ALL OK' if not fails and not errs else f'{fails} FAILED')
    sys.exit(1 if fails or errs else 0)
asyncio.run(main())
