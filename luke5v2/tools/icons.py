# Paints the PWA icons with the game's own renderer: a jumper in flight under the floodlights and the aurora.
# usage: (server on $L5_PORT, default 8110) python3 luke5v2/tools/icons.py
import asyncio, os, base64, io
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
PORT = os.environ.get('L5_PORT', '8110')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 512, 'height': 512})
        await pg.goto(f'http://127.0.0.1:{PORT}/luke5v2/index.html?scene=view&hill=fly&pose=fly&capture=1&q=high')
        await pg.wait_for_timeout(600)
        img = await pg.evaluate("""(() => { const s = G.scene; s.render3d = function () { const H = this.hill, J = this.jumper; const x = H.kX * 0.55, y = H.groundY(x) + 5;
          J.solve(G.JPOSES.fly); J.place([x, y, 0], -6); J.worldJoints(); J.build(J.W);
          G.R.frame({ eye: [x - 2.5, y - 0.6, 4.2], at: [x + 0.6, y + 1.6, 0], fov: 50 }, { jumper: J, jumperPos: [x, y + 0.8, 0], snow: 0.5 }); };
          G.stepFrames(1, 1/60); return G.grab(0.95); })()""")
        await b.close()
    im = Image.open(io.BytesIO(base64.b64decode(img.split(',')[1]))).convert('RGB')
    os.makedirs(OUT, exist_ok=True)
    d = ImageDraw.Draw(im)
    try: f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 50)
    except Exception: f = ImageFont.load_default()
    d.rectangle([0, 420, 512, 512], fill=(6, 10, 30))
    d.rectangle([0, 420, 512, 425], fill=(86, 200, 255))
    d.text((256, 468), 'FROST', font=f, fill=(255, 255, 255), anchor='mm')
    im.save(os.path.join(OUT, 'icon-512.png'))
    im.resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, 'icon-192.png'))
    m = Image.new('RGB', (512, 512), (6, 10, 30)); m.paste(im.resize((410, 410), Image.LANCZOS), (51, 51)); m.save(os.path.join(OUT, 'icon-maskable-512.png'))
    print('icons in', OUT)
asyncio.run(main())
