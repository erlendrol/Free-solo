# App icons painted with the game's own art: a night road under the aurora, snowy hills, the car from behind.
# usage: (python3 -m http.server $L4_PORT in repo root, default 8107) python3 luke4/tools/icons.py
import asyncio, base64, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L4_PORT', '8107')
JS = r"""
(size, mask) => {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const x = c.getContext('2d'), S = size, k = mask ? 0.8 : 1, o = (1 - k) / 2 * S;
  const g = x.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#02050d'); g.addColorStop(0.55, '#0a1f33'); g.addColorStop(1, '#1a2f4a');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.save(); x.translate(o, o); x.scale(k, k);
  // aurora
  for (let i = 0; i < 4; i++) { const ag = x.createLinearGradient(0, S * 0.12, 0, S * 0.42); ag.addColorStop(0, 'rgba(120,80,200,0)'); ag.addColorStop(0.6, `rgba(60,255,160,${0.28 - i * 0.05})`); ag.addColorStop(1, 'rgba(60,255,160,0)');
    x.fillStyle = ag; x.beginPath(); x.moveTo(0, S * (0.3 + i * 0.03)); x.bezierCurveTo(S * 0.3, S * (0.12 + i * 0.04), S * 0.6, S * (0.42 - i * 0.02), S, S * (0.2 + i * 0.03)); x.lineTo(S, S * 0.05); x.lineTo(0, S * 0.05); x.fill(); }
  // stars
  const r = G.RNG(3); x.fillStyle = '#fff'; for (let i = 0; i < 60; i++) x.fillRect(r() * S, r() * S * 0.45, S / 300, S / 300);
  // hills
  x.fillStyle = '#b9c7dc'; x.beginPath(); x.moveTo(0, S * 0.56); x.bezierCurveTo(S * 0.2, S * 0.44, S * 0.35, S * 0.5, S * 0.5, S * 0.47); x.bezierCurveTo(S * 0.7, S * 0.43, S * 0.85, S * 0.52, S, S * 0.5); x.lineTo(S, S * 0.6); x.lineTo(0, S * 0.6); x.fill();
  x.fillStyle = '#1b2733'; for (let i = 0; i < 18; i++) { const tx = (i / 17) * S, th = S * (0.05 + (i % 3) * 0.015); x.beginPath(); x.moveTo(tx - th * 0.25, S * 0.6); x.lineTo(tx, S * 0.6 - th); x.lineTo(tx + th * 0.25, S * 0.6); x.fill(); }
  // snow and the road
  x.fillStyle = '#7d8ea6'; x.fillRect(0, S * 0.6, S, S * 0.4);
  x.fillStyle = '#2a2e36'; x.beginPath(); x.moveTo(S * 0.47, S * 0.6); x.lineTo(S * 0.53, S * 0.6); x.lineTo(S * 0.98, S); x.lineTo(S * 0.02, S); x.fill();
  const hl = x.createRadialGradient(S * 0.5, S * 0.78, 0, S * 0.5, S * 0.78, S * 0.35); hl.addColorStop(0, 'rgba(255,240,210,0.45)'); hl.addColorStop(1, 'rgba(255,240,210,0)');
  x.fillStyle = hl; x.fillRect(0, S * 0.6, S, S * 0.4);
  x.fillStyle = '#f2c24a'; for (let i = 0; i < 4; i++) { const t0 = 0.62 + i * 0.09, t1 = t0 + 0.04; const w0 = 0.004 + (t0 - 0.6) * 0.03, w1 = 0.004 + (t1 - 0.6) * 0.03; x.beginPath(); x.moveTo(S * (0.5 - w0), S * t0); x.lineTo(S * (0.5 + w0), S * t0); x.lineTo(S * (0.5 + w1), S * t1); x.lineTo(S * (0.5 - w1), S * t1); x.fill(); }
  // the car (from the game's own painter)
  const P = G.art.paintCar('jerv', '#b8141b'), cw = 816, ch = 448, sw = S * 0.62, sh = sw * ch / cw;
  x.drawImage(P.canvas, 2 * cw, 0, cw, ch, S * 0.5 - sw / 2, S * 0.93 - sh, sw, sh);
  x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.9;
  x.drawImage(P.canvas, 2 * cw, ch, cw, ch, S * 0.5 - sw / 2, S * 0.93 - sh, sw, sh);
  x.restore();
  return c.toDataURL('image/png');
}
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page()
        await pg.goto(f'http://127.0.0.1:{PORT}/luke4/index.html?scene=view&frozen=1')
        await pg.wait_for_timeout(1000)
        for name, size, mask in [('icon-192.png', 192, False), ('icon-512.png', 512, False), ('icon-maskable-512.png', 512, True)]:
            d = await pg.evaluate(JS, size, mask) if False else await pg.evaluate(f"({JS})({size}, {str(mask).lower()})")
            open(os.path.join(os.path.dirname(__file__), '..', 'icons', name), 'wb').write(base64.b64decode(d.split(',')[1]))
            print('icon', name)
        await b.close()
asyncio.run(main())
