# Draws the calendar's PWA icons (kalender/icons/*.png) with canvas in headless Chrome.
# usage: python3 kalender/tools/make_icons.py
import asyncio, base64, os, re
from playwright.async_api import async_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'kalender', 'icons')
SELBU = re.search(r'<symbol id="i-selbu"[^>]*>\s*<path[^>]* d="([^"]+)"', open(os.path.join(ROOT, 'index.html')).read()).group(1)

JS = r"""
(args) => {
  const [size, maskable, selbu] = args;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const S = size / 512;
  g.scale(S, S);
  const lin = (x0, y0, x1, y1, st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, col]) => q.addColorStop(o, col)); return q; };
  const rad = (x, y, r, st) => { const q = g.createRadialGradient(x, y, 0, x, y, r); st.forEach(([o, col]) => q.addColorStop(o, col)); return q; };
  // background
  g.save();
  if (!maskable) { g.beginPath(); g.roundRect(0, 0, 512, 512, 112); g.clip(); }
  g.fillStyle = lin(0, 0, 0, 512, [[0, '#040820'], [0.55, '#0c1a4c'], [1, '#1a2e6a']]); g.fillRect(0, 0, 512, 512);
  // aurora
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 270; i++) {
    const x = i * 2 - 10, y = 150 + 40 * Math.sin(i * 0.03 + 0.6) + 14 * Math.sin(i * 0.09);
    const h = 120 + 40 * Math.sin(i * 0.043 + 1);
    const a = 0.75 + 0.25 * Math.sin(i * 0.5);
    g.globalAlpha = a;
    g.fillStyle = lin(0, y - h, 0, y, [[0, 'rgba(170,90,255,0)'], [0.4, 'rgba(140,90,255,0.07)'], [0.75, 'rgba(60,230,190,0.16)'], [0.97, 'rgba(130,255,180,0.28)'], [1, 'rgba(130,255,180,0)']]);
    g.fillRect(x, y - h, 2, h);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  // stars
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(230,238,255,${0.35 + r() * 0.6})`; g.beginPath(); g.arc(r() * 512, r() * 300, 0.8 + r() * 1.6, 0, 6.3); g.fill(); }
  // snowy ground
  g.fillStyle = lin(0, 400, 0, 512, [[0, '#e4ecff'], [1, '#8fa3dc']]);
  g.beginPath(); g.moveTo(0, 430); g.quadraticCurveTo(140, 395, 256, 410); g.quadraticCurveTo(380, 424, 512, 398); g.lineTo(512, 512); g.lineTo(0, 512); g.closePath(); g.fill();
  g.restore();
  // the door (smaller inside the maskable safe zone)
  g.save();
  const k = maskable ? 0.78 : 1;
  g.translate(256, 268); g.scale(k, k); g.translate(-256, -268);
  // warm light on the snow
  g.fillStyle = rad(330, 410, 150, [[0, 'rgba(255,200,120,0.55)'], [1, 'rgba(255,200,120,0)']]);
  g.beginPath(); g.ellipse(320, 410, 170, 40, 0, 0, 6.3); g.fill();
  // frame
  g.fillStyle = lin(0, 110, 0, 420, [[0, '#5a3522'], [1, '#2c180e']]);
  g.beginPath(); g.roundRect(146, 110, 220, 300, 26); g.fill();
  // doorway light
  g.fillStyle = rad(256, 250, 170, [[0, '#fff1c8'], [0.45, '#ffc46a'], [1, '#e07a28']]);
  g.beginPath(); g.roundRect(160, 124, 192, 272, 16); g.fill();
  // door leaf swung a little open (perspective: right edge comes towards us)
  const lx = 160, ly = 124, lw = 192, lh = 272;
  const ex = lx + lw * 0.72, ey0 = ly - 14, ey1 = ly + lh + 14;
  g.beginPath(); g.moveTo(lx, ly); g.lineTo(ex, ey0); g.lineTo(ex, ey1); g.lineTo(lx, ly + lh); g.closePath();
  g.fillStyle = lin(lx, 0, ex, 0, [[0, '#7c1620'], [0.55, '#c22c37'], [1, '#e2505a']]); g.fill();
  // knitted bands on the leaf
  g.save(); g.clip();
  for (const by of [0.16, 0.84]) {
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.5) / 9, x = lx + (ex - lx) * t;
      const top = ly + (ey0 - ly) * t, bot = ly + lh + (ey1 - ly - lh) * t;
      const y = top + (bot - top) * by, sc = 1 + 0.25 * t;
      g.fillStyle = 'rgba(255,244,224,0.8)';
      g.beginPath(); g.moveTo(x, y - 7 * sc); g.lineTo(x + 5 * sc, y); g.lineTo(x, y + 7 * sc); g.lineTo(x - 5 * sc, y); g.closePath(); g.fill();
    }
  }
  g.restore();
  // Selbu rose on the leaf (squashed to follow the perspective)
  g.save();
  const mx = lx + (ex - lx) * 0.5, my = ly + lh / 2;
  g.translate(mx, my); g.transform(0.78, -0.04, 0, 1.05, 0, 0);
  g.fillStyle = 'rgba(255,236,200,0.9)';
  g.scale(1.0, 1.0);
  g.fill(new Path2D(selbu), 'evenodd');
  g.restore();
  // gold knob
  g.fillStyle = rad(ex - 18, my - 4, 12, [[0, '#fff6d0'], [0.5, '#f0b94a'], [1, '#7a4c10']]);
  g.beginPath(); g.arc(ex - 18, my, 10, 0, 6.3); g.fill();
  // snow cap on the frame
  g.fillStyle = lin(0, 92, 0, 128, [[0, '#ffffff'], [1, '#c4d4f6']]);
  g.beginPath(); g.moveTo(134, 124);
  g.bezierCurveTo(140, 96, 190, 92, 220, 100); g.bezierCurveTo(250, 90, 300, 92, 330, 100); g.bezierCurveTo(360, 92, 382, 104, 378, 126);
  g.bezierCurveTo(370, 134, 356, 126, 344, 132); g.bezierCurveTo(330, 140, 318, 128, 300, 132); g.bezierCurveTo(270, 138, 240, 128, 214, 134); g.bezierCurveTo(190, 140, 170, 128, 150, 134); g.bezierCurveTo(140, 136, 132, 132, 134, 124);
  g.fill();
  // sparkle
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(352, 150, 60, [[0, 'rgba(255,240,200,0.9)'], [1, 'rgba(255,240,200,0)']]); g.fillRect(292, 90, 120, 120);
  g.fillStyle = '#fff6dc';
  g.beginPath(); g.moveTo(352, 122); g.lineTo(357, 145); g.lineTo(380, 150); g.lineTo(357, 155); g.lineTo(352, 178); g.lineTo(347, 155); g.lineTo(324, 150); g.lineTo(347, 145); g.closePath(); g.fill();
  g.restore();
  return c.toDataURL('image/png');
}
"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        page = await b.new_page()
        for name, size, mask in [('icon-192.png', 192, False), ('icon-512.png', 512, False), ('icon-maskable-512.png', 512, True)]:
            url = await page.evaluate(JS, [size, mask, SELBU])
            open(os.path.join(OUT, name), 'wb').write(base64.b64decode(url.split(',', 1)[1]))
            print('wrote', name)
        await b.close()

asyncio.run(main())
