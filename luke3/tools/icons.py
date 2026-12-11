# Paints the app icons in the browser with the game's own drawing code.
# usage: (python3 -m http.server $L3_PORT in repo root, default 8103) python3 luke3/tools/icons.py
import asyncio, base64, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L3_PORT', '8103')
OUT = os.path.join(os.path.dirname(__file__), '..', 'icons')
JS = """(size, mask) => {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#060a24'); g.addColorStop(0.6, '#16205a'); g.addColorStop(1, '#2c2a6a');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  // aurora band
  for (let i = 0; i < 40; i++) { const u = i / 40; const gx = x.createLinearGradient(0, size * 0.1, 0, size * 0.55);
    gx.addColorStop(0, 'rgba(160,90,255,0)'); gx.addColorStop(0.6, 'rgba(60,255,160,' + (0.10 + 0.08 * Math.sin(u * 9)) + ')'); gx.addColorStop(1, 'rgba(60,255,160,0)');
    x.fillStyle = gx; x.fillRect(u * size, size * (0.1 + 0.08 * Math.sin(u * 5)), size / 40 + 1, size * 0.45); }
  const r = G.RNG(3); x.fillStyle = '#fff'; for (let i = 0; i < 40; i++) x.fillRect(r() * size, r() * size * 0.5, size / 256, size / 256);
  // slope
  x.beginPath(); x.moveTo(0, size * 0.62); x.quadraticCurveTo(size * 0.5, size * 0.6, size, size * 0.86); x.lineTo(size, size); x.lineTo(0, size); x.closePath();
  const sg = x.createLinearGradient(0, size * 0.6, 0, size); sg.addColorStop(0, '#f2f6ff'); sg.addColorStop(1, '#8ea0d8'); x.fillStyle = sg; x.fill();
  // rider
  const ppm = size * (mask ? 0.28 : 0.34);
  x.save(); x.translate(size * 0.5, size * 0.655); x.rotate(0.12); x.scale(ppm, ppm);
  G.render.drawSled(x, 'kjelke'); G.render.drawNisse(x, { crouch: 0.2, arms: 'hold', eq: { sled: 'kjelke', hat: 'lue', scarf: 'rod', trail: 'none' }, pom: -0.3, t: 0 });
  x.restore();
  // scarf tails
  x.strokeStyle = '#d8283a'; x.lineCap = 'round'; x.lineWidth = ppm * 0.14;
  x.beginPath(); x.moveTo(size * 0.5 - ppm * 0.05, size * 0.655 - ppm * 0.75); x.quadraticCurveTo(size * 0.3, size * 0.48, size * 0.16, size * 0.5); x.stroke();
  // a star
  x.fillStyle = '#ffd34a'; G.starPath(x, size * 0.78, size * 0.22, size * 0.07, size * 0.03, 5, -Math.PI / 2); x.fill();
  if (!mask) { const o = document.createElement('canvas'); o.width = o.height = size; const y = o.getContext('2d');
    y.beginPath(); y.roundRect(0, 0, size, size, size * 0.22); y.clip(); y.drawImage(c, 0, 0); return o.toDataURL(); }
  return c.toDataURL();
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 400, 'height': 400})
        await pg.goto(f'http://127.0.0.1:{PORT}/luke3/index.html?fresh=1')
        await pg.wait_for_timeout(800)
        for name, size, mask in [('icon-192.png', 192, False), ('icon-512.png', 512, False), ('icon-maskable-512.png', 512, True)]:
            d = await pg.evaluate(f"({JS})({size}, {'true' if mask else 'false'})")
            open(os.path.join(OUT, name), 'wb').write(base64.b64decode(d.split(',')[1]))
            print('wrote', name)
        await b.close()
asyncio.run(main())
