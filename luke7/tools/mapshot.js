'use strict';
// Draws the terrain of each map (or one) to a PNG, to look at the generators: node luke7/tools/mapshot.js <outdir> [theme] [seed]
const load = require('./load');
const writePNG = require('./png');
const path = require('path');
const G = load();
const [out = '.', theme, seed0] = process.argv.slice(2);
const themes = theme && theme !== 'all' ? [theme] : G.Maps.THEMES;
for (const th of themes) {
  const seed = seed0 ? +seed0 : 1234;
  const t0 = Date.now();
  const map = G.Maps.build(th, seed);
  const ms = Date.now() - t0;
  const T = map.terrain, w = T.w, h = T.h;
  T.gfx = true; T.out = new Uint32Array(w * h); T.paintRect(0, 0, w, h);
  const px = new Uint8Array(w * h * 4);
  const sp = G.Maps.pickSpawns(map, 8, seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, v = T.out[i];
    let r, g, b;
    if (v) { r = v & 255; g = (v >> 8) & 255; b = (v >> 16) & 255; }
    else if (y >= T.water) { r = 20; g = 40; b = 70; }
    else { r = 14 + y * 0.03; g = 20 + y * 0.04; b = 46 + y * 0.06; }
    px.set([r, g, b, 255], i * 4);
  }
  for (const s of sp) for (let y = s.y - 26; y < s.y; y++) for (let x = s.x - 6; x <= s.x + 6; x++) if (x >= 0 && y >= 0 && x < w && y < h) px.set([255, 60, 60, 255], (y * w + x) * 4);
  for (const d of map.deco) for (let y = d.y - 3; y <= d.y + 3; y++) for (let x = d.x - 3; x <= d.x + 3; x++) if (x >= 0 && y >= 0 && x < w && y < h) px.set(d.k === 'lamp' ? [255, 230, 0, 255] : [255, 0, 255, 255], ((y | 0) * w + (x | 0)) * 4);
  const f = path.join(out, 'map_' + th + '.png');
  writePNG(f, w, h, px);
  console.log(th, 'built in', ms, 'ms; spawns', map.spawns.cands.length, 'cands; deco', map.deco.length, '->', f);
}
