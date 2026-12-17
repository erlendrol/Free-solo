'use strict';
/* Base: the namespace and the small helpers every module uses. No DOM here: this file also runs in node (tools/). */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const G = (root.G = root.G || {});
  G.VERSION = '1.0.0';
  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.smooth = (t) => { t = G.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  G.damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
  G.TAU = Math.PI * 2;
  // a small, fast, seedable generator (mulberry32): the battles are deterministic from their seed
  G.RNG = function (seed) {
    let s = (seed >>> 0) || 1;
    const f = function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.state = () => s;
    f.set = (v) => { s = v >>> 0; };
    return f;
  };
  // value noise in 1D and 2D (smooth, seeded by an integer)
  G.hash2 = (x, y, s) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  G.noise1 = (x, s) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return G.lerp(G.hash2(i, 0, s), G.hash2(i + 1, 0, s), u);
  };
  G.noise2 = (x, y, s) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = G.hash2(ix, iy, s), b = G.hash2(ix + 1, iy, s), c = G.hash2(ix, iy + 1, s), d = G.hash2(ix + 1, iy + 1, s);
    return G.lerp(G.lerp(a, b, ux), G.lerp(c, d, ux), uy);
  };
  // fractal 1D noise in -1..1
  G.fbm1 = (x, s, oct) => {
    let v = 0, a = 0.5, f = 1, n = 0;
    for (let o = 0; o < (oct || 4); o++) { v += (G.noise1(x * f, s + o * 31) * 2 - 1) * a; n += a; a *= 0.5; f *= 2.03; }
    return v / n;
  };
  // colours as 0xAABBGGRR (the byte order of ImageData on little-endian machines, i.e. every device we meet)
  G.rgb = (r, g, b) => ((255 << 24) | (G.clamp(b | 0, 0, 255) << 16) | (G.clamp(g | 0, 0, 255) << 8) | G.clamp(r | 0, 0, 255)) >>> 0;
  G.hex = (h) => { const v = parseInt(h.slice(1), 16); return G.rgb((v >> 16) & 255, (v >> 8) & 255, v & 255); };
  G.say = (no, en) => (root.KAL && root.KAL.en ? en : no);
})();
