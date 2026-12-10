# Render table geometry + a ball trace from tools/trace.js JSON to a PNG (3x scale)
import json, sys, math
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); out = sys.argv[2]
S = 3
im = Image.new('RGB', (256 * S, 660 * S), (12, 16, 40)); dr = ImageDraw.Draw(im)
g = d['geo']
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
for path, col in zip(g['ramp'], [(120, 200, 255), (160, 160, 255)]):
    dr.line([(p[0] * S, p[1] * S) for p in path], fill=col, width=2)
fa = d.get('flipA', [0.52, 0.52])
for (x, y, L, r1, r2, side), a in zip(g['flippers'], fa):
    dx, dy = side * math.cos(a), math.sin(a)
    for i in range(21):
        t = i / 20; r = r1 + (r2 - r1) * t; cx, cy = x + dx * L * t, y + dy * L * t
        dr.ellipse([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S], outline=(255, 255, 255))
tr = d['tr']
for i in range(1, len(tr)):
    c = (255, 80, 80) if tr[i][2] else (80, 255, 120)
    k = i / len(tr); c = tuple(int(v * (0.4 + 0.6 * k)) for v in c)
    dr.line([tr[i - 1][0] * S, tr[i - 1][1] * S, tr[i][0] * S, tr[i][1] * S], fill=c, width=2)
if tr:
    x, y = tr[-1][0], tr[-1][1]; dr.ellipse([(x - 4.5) * S, (y - 4.5) * S, (x + 4.5) * S, (y + 4.5) * S], outline=(255, 255, 0), width=2)
im.save(out)
print(' '.join(d['ev'][:30]))
