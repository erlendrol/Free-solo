# Render table geometry + ball traces from tools/trace.js JSON to a PNG (3x scale)
# usage: python3 tools/plot.py trace.json out.png [more traces...]
import json, sys, math
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); out = sys.argv[2]
S = 3
g = d['geo']
H = g.get('H', 660) + 20
im = Image.new('RGB', (256 * S, H * S), (12, 16, 40)); dr = ImageDraw.Draw(im)
for y in range(0, H, 50):
    dr.line([0, y * S, 256 * S, y * S], fill=(30, 36, 70)); dr.text((2, y * S + 2), str(y), fill=(90, 100, 150))
for x in range(0, 256, 50):
    dr.line([x * S, 0, x * S, H * S], fill=(30, 36, 70)); dr.text((x * S + 2, 2), str(x), fill=(90, 100, 150))
for x0, y0, x1, y1, typ, rad in g['segs']:
    col = {'wall': (200, 200, 220), 'sling': (255, 80, 80), 'drop': (255, 200, 0), 'standup': (0, 200, 255), 'gate': (0, 255, 0)}.get(typ, (255, 255, 255))
    dr.line([x0 * S, y0 * S, x1 * S, y1 * S], fill=col, width=max(1, int(rad * 2 * S)))
for x, y, r, typ in g['circles']:
    col = (255, 120, 255) if typ == 'bumper' else (230, 230, 230)
    dr.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], outline=col, width=2)
for (ax, ay), (bx, by) in g['triggers']:
    dr.line([ax * S, ay * S, bx * S, by * S], fill=(120, 120, 0), width=1)
for x, y, r in g['rollovers']:
    dr.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], outline=(100, 100, 160), width=1)
sx, sy, sr = g['saucer']; dr.ellipse([(sx - sr) * S, (sy - sr) * S, (sx + sr) * S, (sy + sr) * S], outline=(255, 150, 0), width=2)
if 'lock' in g:
    sx, sy, sr = g['lock']; dr.ellipse([(sx - sr) * S, (sy - sr) * S, (sx + sr) * S, (sy + sr) * S], outline=(255, 60, 200), width=2)
if 'captive' in g:
    (mx, my), (ux, uy), L, r = g['captive']
    for s_ in (0, L):
        cx, cy = mx + ux * s_, my + uy * s_
        dr.ellipse([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S], outline=(160, 220, 255), width=2 if s_ == 0 else 1)
if 'toy' in g:
    x0, x1, y, ln, rad = g['toy']
    dr.rectangle([(x0 - ln / 2 - rad) * S, (y - rad) * S, (x1 + ln / 2 + rad) * S, (y + rad) * S], outline=(255, 90, 90))
cols = [(120, 200, 255), (160, 160, 255), (255, 160, 120), (255, 120, 80), (200, 255, 120)]
for path, col in zip(g['ramp'], cols):
    dr.line([(p[0] * S, p[1] * S) for p in path], fill=col, width=2)
fa = d.get('flipA')
for i, f in enumerate(g['flippers']):
    x, y, L, r1, r2, side = f[:6]
    a = fa[i] if fa and i < len(fa) else 0.52
    dx, dy = side * math.cos(a), math.sin(a)
    for k in range(21):
        t = k / 20; r = r1 + (r2 - r1) * t; cx, cy = x + dx * L * t, y + dy * L * t
        dr.ellipse([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S], outline=(255, 255, 255))
tracks = [d] + [json.load(open(f)) for f in sys.argv[3:]]
for j, dd in enumerate(tracks):
    tr = dd['tr']
    base = [(80, 255, 120), (255, 220, 80), (80, 200, 255), (255, 120, 220)][j % 4]
    for i in range(1, len(tr)):
        c = (255, 80, 80) if tr[i][2] else base
        k = i / len(tr); c = tuple(int(v * (0.4 + 0.6 * k)) for v in c)
        dr.line([tr[i - 1][0] * S, tr[i - 1][1] * S, tr[i][0] * S, tr[i][1] * S], fill=c, width=2)
    if tr:
        x, y = tr[-1][0], tr[-1][1]; dr.ellipse([(x - 4.5) * S, (y - 4.5) * S, (x + 4.5) * S, (y + 4.5) * S], outline=(255, 255, 0), width=2)
im.save(out)
print(' '.join(d['ev'][:40]))
