# App icons painted with the game's own art: a ski jumper in the V over the hill under the aurora, a gold medal.
# usage: (python3 -m http.server $L5_PORT in repo root, default 8108) python3 luke5/tools/icons.py
import asyncio, base64, os
from playwright.async_api import async_playwright
PORT = os.environ.get('L5_PORT', '8108')
JS = r"""
(size, mask) => {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const x = c.getContext('2d'), S = size, k = mask ? 0.78 : 1, o = (1 - k) / 2 * S;
  const g = x.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#03061a'); g.addColorStop(0.6, '#10224c'); g.addColorStop(1, '#2a3f74');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.save(); x.translate(o, o); x.scale(k, k);
  // aurora (the game's own, stretched)
  G.art.aurora.t = 7.3; G.art.aurora.update(1);
  x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.95;
  x.drawImage(G.art.aurora.c, 0, -S * 0.04, S, S * 0.55);
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  const r = G.RNG(4); x.fillStyle = '#fff'; for (let i = 0; i < 50; i++) x.fillRect(r() * S, r() * S * 0.5, S / 260, S / 260);
  // the moon
  x.fillStyle = '#f4f6ff'; x.beginPath(); x.arc(S * 0.8, S * 0.17, S * 0.05, 0, Math.PI * 2); x.fill();
  // the landing slope from upper left to lower right
  x.fillStyle = '#5a6aa0'; x.beginPath(); x.moveTo(-S * 0.1, S * 0.62); x.lineTo(S * 1.1, S * 1.08); x.lineTo(S * 1.1, S * 1.2); x.lineTo(-S * 0.1, S * 1.2); x.fill();
  x.fillStyle = '#eef3fc'; x.beginPath(); x.moveTo(-S * 0.1, S * 0.56); x.lineTo(S * 1.1, S * 1.02); x.lineTo(S * 1.1, S * 1.08); x.lineTo(-S * 0.1, S * 0.62); x.fill();
  // the red K line and the green leader line
  x.fillStyle = '#e8303a'; x.beginPath(); x.moveTo(S * 0.66, S * 0.81); x.lineTo(S * 0.69, S * 0.82); x.lineTo(S * 0.69, S * 0.86); x.lineTo(S * 0.66, S * 0.85); x.fill();
  // the jumper in the V
  G.rs = 1;
  const e = G.fig.side(G.poses.flight(0.66, 1), G.lookOf(0, 'jump', 1), S * 0.26);
  G.fig.draw(x, e, S * 0.42, S * 0.42, 0.42);
  x.restore();
  // a gold medal in the corner (not on the maskable one)
  if (!mask) {
    const m = G.medalPic(1, S * 0.11);
    x.drawImage(m, S * 0.76, S * 0.74, S * 0.22, S * 0.22);
  }
  return c.toDataURL('image/png');
}
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page()
        await pg.goto(f'http://127.0.0.1:{PORT}/luke5/index.html?scene=view&ev=hopp&freeze=1')
        await pg.wait_for_timeout(900)
        for name, size, mask in [('icon-192.png', 192, False), ('icon-512.png', 512, False), ('icon-maskable-512.png', 512, True)]:
            d = await pg.evaluate(f"({JS})({size}, {str(mask).lower()})")
            open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons', name), 'wb').write(base64.b64decode(d.split(',')[1]))
            print('icon', name)
        await b.close()
asyncio.run(main())
