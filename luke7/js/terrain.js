'use strict';
/* TERRAIN — the battlefield is a grid of cells, one cell = one world unit (the maps are about 1400 x 760).
   Every cell has a material (G.T) and a base colour. Loose snow (SNOW) falls and slides like sand: it piles up at
   45 degrees, slides off ledges, buries whatever is below it and melts when it falls into the water. Everything
   else stays where it is until something blows it away (floating chunks are allowed, as in the old artillery games).
   The falling snow is simulated only in 32 x 32 chunks that are awake (something moved in or next to them).
   Picture: the cells are shaded (bright snow rims, deeper snow bluer, shadow under overhangs) into an ImageData
   that the view copies to a canvas, again only for the chunks that changed. Pure logic; painting only when
   gfx is on (in the browser). Runs in node. */
(function () {
  const G = (typeof window !== 'undefined' ? window : globalThis).G;
  const T = (G.T = { EMPTY: 0, SNOW: 1, PACK: 2, ICE: 3, ROCK: 4, WOOD: 5, STONE: 6, TREE: 7 });
  // how far an explosion bites into each material (times its radius); 0 = never
  const HARD = (G.HARD = [0, 1.12, 1, 0.55, 0, 0.82, 0.6, 1.3]);
  const CS = 32;
  const SNOW = T.SNOW, PACK = T.PACK;

  // ---------- default colours per material (maps paint their own houses, windows and lights) ----------
  const H = G.hash2;
  G.tcol = function (ty, x, y, s) {
    s = s || 0;
    switch (ty) {
      case T.SNOW: {
        const n = H(x, y, 11 + s);
        if (n < 0.025) return G.rgb(255, 255, 255);
        const m = G.noise2(x * 0.05, y * 0.05, 3 + s) * 10;
        return G.rgb(236 - m + n * 8, 242 - m * 0.6 + n * 6, 253);
      }
      case T.PACK: {
        const band = G.noise1(y * 0.22 + G.noise2(x * 0.015, y * 0.02, 5 + s) * 7, 7 + s);
        const n = H(x, y, 13 + s) * 7;
        return G.rgb(206 - band * 16 + n, 220 - band * 12 + n, 240 - band * 5 + n * 0.5);
      }
      case T.ICE: {
        const st = (x + y * 0.55 + G.noise1(y * 0.1, 9) * 6) % 11;
        const k = st < 1.3 ? 26 : 0;
        const n = H(x, y, 17 + s) * 8;
        return G.rgb(150 + k + n, 208 + k * 0.7 + n, 238 + n * 0.3);
      }
      case T.ROCK: {
        const m = G.noise2(x * 0.06, y * 0.06, 19 + s) * 26 + G.noise2(x * 0.25, y * 0.25, 23 + s) * 12 + H(x, y, 27) * 8;
        return G.rgb(64 + m, 72 + m, 90 + m * 0.9);
      }
      case T.WOOD: {
        const plank = y % 6 === 0 ? -26 : 0;
        const n = H(x >> 2, y, 31 + s) * 14 + H(x, y, 37) * 6;
        return G.rgb(118 + plank + n, 70 + plank + n * 0.6, 44 + plank * 0.6 + n * 0.3);
      }
      case T.STONE: {
        const row = Math.floor(y / 7), off = row & 1 ? 7 : 0;
        if (y % 7 === 0 || (x + off) % 15 === 0) return G.rgb(84, 88, 100);
        const n = H((x + off) / 15 | 0, row, 41 + s) * 22 + H(x, y, 43) * 8;
        return G.rgb(128 + n, 132 + n, 144 + n);
      }
      case T.TREE: {
        const n = H(x, y, 47 + s), m = G.noise2(x * 0.2, y * 0.2, 53) * 18;
        return G.rgb(30 + m * 0.5 + n * 10, 78 + m + n * 16, 58 + m * 0.6 + n * 8);
      }
      default: return 0;
    }
  };

  function Terrain(w, h, water, seed) {
    this.w = w; this.h = h; this.water = water; this.seed = seed || 0;
    this.t = new Uint8Array(w * h);
    this.c = new Uint32Array(w * h);
    this.mv = new Uint8Array(w * h);
    this.cw = Math.ceil(w / CS); this.ch = Math.ceil(h / CS);
    this.awake = new Uint8Array(this.cw * this.ch);
    this.next = new Uint8Array(this.cw * this.ch);
    this.pd = new Uint8Array(this.cw * this.ch);
    this.anyAwake = false; this.stamp = 1; this.frame = 0;
    this.gfx = false; this.out = null; this.image = null;
    this.splash = [];       // where loose snow fell into the water (the view makes ripples)
    this.version = 0;       // bumps on every change (the AI and the view cache against it)
  }
  const P = Terrain.prototype;
  G.Terrain = Terrain;
  G.CHUNK = CS;

  P.at = function (x, y) { x |= 0; y |= 0; return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.t[y * this.w + x]; };
  P.solid = function (x, y) { return this.at(x, y) !== 0; };
  // any solid cell in the box (inclusive)
  P.box = function (x0, y0, x1, y1) {
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(this.w - 1, x1 | 0); y1 = Math.min(this.h - 1, y1 | 0);
    const w = this.w, t = this.t;
    for (let y = y0; y <= y1; y++) { const r = y * w; for (let x = x0; x <= x1; x++) if (t[r + x]) return true; }
    return false;
  };
  P.count = function (x0, y0, x1, y1) {
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(this.w - 1, x1 | 0); y1 = Math.min(this.h - 1, y1 | 0);
    const w = this.w, t = this.t; let n = 0;
    for (let y = y0; y <= y1; y++) { const r = y * w; for (let x = x0; x <= x1; x++) if (t[r + x]) n++; }
    return n;
  };
  // the first solid cell at or below y in column x (h if none)
  P.surface = function (x, y) {
    x |= 0; if (x < 0 || x >= this.w) return this.h;
    const w = this.w, t = this.t;
    for (let yy = Math.max(0, y | 0); yy < this.h; yy++) if (t[yy * w + x]) return yy;
    return this.h;
  };

  // ---------- change bookkeeping ----------
  P.wakeRect = function (x0, y0, x1, y1) {
    const cx0 = G.clamp(Math.floor((x0 - 1) / CS), 0, this.cw - 1), cx1 = G.clamp(Math.floor((x1 + 1) / CS), 0, this.cw - 1);
    const cy0 = G.clamp(Math.floor((y0 - 1) / CS), 0, this.ch - 1), cy1 = G.clamp(Math.floor((y1 + 1) / CS), 0, this.ch - 1);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) this.awake[cy * this.cw + cx] = 1;
    this.anyAwake = true;
  };
  P.markPaint = function (x0, y0, x1, y1) {
    this.version++;
    if (!this.gfx) return;
    const cx0 = G.clamp(Math.floor((x0 - 2) / CS), 0, this.cw - 1), cx1 = G.clamp(Math.floor((x1 + 2) / CS), 0, this.cw - 1);
    const cy0 = G.clamp(Math.floor((y0 - 2) / CS), 0, this.ch - 1), cy1 = G.clamp(Math.floor((y1 + 16) / CS), 0, this.ch - 1);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) this.pd[cy * this.cw + cx] = 1;
  };
  P.changed = function (x0, y0, x1, y1) { this.wakeRect(x0, y0, x1, y1); this.markPaint(x0, y0, x1, y1); };
  P.set = function (x, y, ty, col) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x; this.t[i] = ty; this.c[i] = ty ? (col || G.tcol(ty, x, y, this.seed)) : 0;
  };

  // ---------- destruction and building ----------
  // carve a crater. Returns what was removed (counts per material) and a sample of the removed cells
  // (x, y, colour, material) for the particles. A ring of packed snow around the hole is loosened.
  P.carve = function (cx, cy, r, opt) {
    opt = opt || {};
    const loosen = opt.loosen == null ? 5 : opt.loosen, maxS = opt.samples || 90;
    const w = this.w, h = this.h, t = this.t, c = this.c, seed = this.seed;
    const R = Math.ceil(r * 1.35 + loosen + 2);
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(w - 1, Math.ceil(cx + R));
    const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(h - 1, Math.ceil(cy + R));
    const res = { n: 0, by: [0, 0, 0, 0, 0, 0, 0, 0], samples: [] };
    const stride = Math.max(1, Math.round((Math.PI * r * r) / maxS));
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x, ty = t[i];
        if (!ty) continue;
        const hd = HARD[ty];
        if (!hd) continue;
        const dx = x - cx, d2 = dx * dx + dy * dy;
        const re = r * hd + (H(x >> 1, y >> 1, 61) - 0.5) * 2.4;
        if (re > 0 && d2 < re * re) {
          if (res.n % stride === 0 && res.samples.length < maxS * 4) res.samples.push(x, y, c[i], ty);
          res.n++; res.by[ty]++;
          t[i] = 0; c[i] = 0;
        } else if (loosen && ty === PACK) {
          const rl = re + loosen;
          if (d2 < rl * rl && H(x, y, 67 + this.frame) < 0.72) { t[i] = SNOW; c[i] = G.tcol(SNOW, x, y, seed); }
        }
      }
    }
    this.changed(x0, y0, x1, y1);
    return res;
  };
  // fill empty cells in a (ragged) circle with a material; skip(x, y) = true leaves a cell alone
  P.fillCircle = function (cx, cy, r, ty, skip, colFn) {
    const w = this.w, t = this.t, c = this.c;
    const R = Math.ceil(r + 3);
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(w - 1, Math.ceil(cx + R));
    const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(this.h - 1, Math.ceil(cy + R));
    let n = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      if (t[i]) continue;
      const dx = x - cx, dy = y - cy, rr = r + (G.noise2(x * 0.15, y * 0.15, 71) - 0.5) * 5;
      if (dx * dx + dy * dy >= rr * rr) continue;
      if (skip && skip(x, y)) continue;
      t[i] = ty; c[i] = colFn ? colFn(x, y) : G.tcol(ty, x, y, this.seed); n++;
    }
    this.changed(x0, y0, x1, y1);
    return n;
  };
  P.fillRect = function (x0, y0, x1, y1, ty, skip, colFn, over) {
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(this.w - 1, x1 | 0); y1 = Math.min(this.h - 1, y1 | 0);
    let n = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * this.w + x;
      if (this.t[i] && !over) continue;
      if (skip && skip(x, y)) continue;
      this.t[i] = ty; this.c[i] = ty ? (colFn ? colFn(x, y) : G.tcol(ty, x, y, this.seed)) : 0; n++;
    }
    this.changed(x0, y0, x1, y1);
    return n;
  };
  // remove every destructible cell in a box (digging out); returns the removed cells as samples
  P.clearRect = function (x0, y0, x1, y1) {
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(this.w - 1, x1 | 0); y1 = Math.min(this.h - 1, y1 | 0);
    const out = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * this.w + x, ty = this.t[i];
      if (!ty || !HARD[ty]) continue;
      if (out.length < 400) out.push(x, y, this.c[i], ty);
      this.t[i] = 0; this.c[i] = 0;
    }
    this.changed(x0, y0, x1, y1);
    return out;
  };

  // ---------- falling snow ----------
  // one pass; the view runs a few per frame. Bottom to top, so a grain moves at most once per pass.
  P.step = function () {
    if (!this.anyAwake) return false;
    const w = this.w, h = this.h, t = this.t, c = this.c, mv = this.mv, cw = this.cw, ch = this.ch;
    const aw = this.awake, nx = this.next, water = this.water;
    nx.fill(0);
    this.frame++;
    this.stamp = (this.stamp + 1) & 255;
    if (this.stamp === 0) { mv.fill(0); this.stamp = 1; }
    const st = this.stamp, fr = this.frame;
    let any = false, changes = 0;
    for (let cy = ch - 1; cy >= 0; cy--) {
      for (let k0 = 0; k0 < cw; k0++) {
        const cx = fr & 1 ? k0 : cw - 1 - k0;
        if (!aw[cy * cw + cx]) continue;
        const x0 = cx * CS, x1 = Math.min(w, x0 + CS), y0 = cy * CS, y1 = Math.min(h, y0 + CS);
        let moved = false;
        for (let y = y1 - 1; y >= y0; y--) {
          const ltr = ((y + fr) & 1) === 0, n = x1 - x0;
          for (let k = 0; k < n; k++) {
            const x = ltr ? x0 + k : x1 - 1 - k;
            const i = y * w + x;
            if (t[i] !== SNOW || mv[i] === st) continue;
            if (y + 1 >= h) { t[i] = 0; c[i] = 0; moved = true; continue; }
            const b = i + w;
            if (t[b] === 0) {
              // free fall: up to four cells a pass
              let j = b, yy = y + 1;
              while (yy - y < 4 && yy + 1 < h && t[j + w] === 0) { j += w; yy++; }
              if (yy >= water) { t[i] = 0; c[i] = 0; moved = true; if (this.splash.length < 40 && (H(x, fr, 3) < 0.25)) this.splash.push(x); continue; }
              t[j] = SNOW; c[j] = c[i]; t[i] = 0; c[i] = 0; mv[j] = st; moved = true; continue;
            }
            // snow is a little sticky: it only slides off where the drop beside it is two cells or more (about 60
            // degrees), so heaps stay heaped and settle quickly
            const d = H(x, y, fr) < 0.5 ? 1 : -1;
            for (let s = 0; s < 2; s++) {
              const dd = s ? -d : d, xx = x + dd;
              if (xx < 0 || xx >= w) continue;
              if (t[b + dd] === 0 && t[i + dd] === 0 && (y + 2 >= h || t[b + w + dd] === 0)) { t[b + dd] = SNOW; c[b + dd] = c[i]; t[i] = 0; c[i] = 0; mv[b + dd] = st; moved = true; break; }
            }
          }
        }
        if (moved) {
          any = true; changes++;
          for (let yy = Math.max(0, cy - 1); yy <= Math.min(ch - 1, cy + 1); yy++) for (let xx = Math.max(0, cx - 1); xx <= Math.min(cw - 1, cx + 1); xx++) nx[yy * cw + xx] = 1;
          if (this.gfx) for (let yy = cy; yy <= Math.min(ch - 1, cy + 1); yy++) for (let xx = Math.max(0, cx - 1); xx <= Math.min(cw - 1, cx + 1); xx++) this.pd[yy * cw + xx] = 1;
        }
      }
    }
    this.awake = nx; this.next = aw;
    this.anyAwake = any;
    if (changes) this.version++;
    return any;
  };
  P.settle = function (max) { let n = 0; while (this.anyAwake && n < (max || 4000)) { this.step(); n++; } return n; };

  // ---------- picture ----------
  P.enableGfx = function () {
    this.gfx = true;
    this.image = new ImageData(this.w, this.h);
    this.out = new Uint32Array(this.image.data.buffer);
    this.pd.fill(1);
  };
  // shade the cells of one rectangle into the output
  P.paintRect = function (x0, y0, x1, y1) {
    const w = this.w, h = this.h, t = this.t, c = this.c, out = this.out;
    for (let x = x0; x < x1; x++) {
      // how many solid cells are stacked right above the first row (depth under the surface)
      let run = 0;
      for (let y = Math.max(0, y0 - 16); y < y0; y++) run = t[y * w + x] ? run + 1 : 0;
      for (let y = y0; y < y1; y++) {
        const i = y * w + x, ty = t[i];
        if (!ty) { out[i] = 0; run = 0; continue; }
        const col = c[i];
        let r = col & 255, g = (col >> 8) & 255, b = (col >> 16) & 255;
        let L, dk = 0;
        if (ty === SNOW || ty === PACK) {
          if (run === 0) L = 1.05; else if (run < 3) L = 1.0; else { dk = Math.min(run - 3, 13) / 13; L = 0.99 - dk * 0.2; }
        } else if (ty === T.ICE) L = run === 0 ? 1.14 : 1.0 - Math.min(run, 8) * 0.012;
        else if (ty === T.TREE) L = run === 0 ? 1.25 : 1.0;
        else L = run === 0 ? 1.14 : run === 1 ? 1.05 : 0.95;
        if (y + 1 < h && !t[i + w]) L *= 0.8;
        if (x > 0 && !t[i - 1]) L *= 1.06; else if (x + 1 < w && !t[i + 1]) L *= 0.92;
        r = r * (L - dk * 0.07); g = g * (L - dk * 0.035); b = b * L;
        out[i] = ((255 << 24) | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r)) >>> 0;
        run++;
      }
    }
  };
  // shade every dirty chunk; returns the rectangles to copy (one per run of dirty chunks in a chunk row)
  P.paintDirty = function () {
    const rects = [];
    if (!this.gfx) return rects;
    const cw = this.cw, ch = this.ch, pd = this.pd;
    for (let cy = 0; cy < ch; cy++) {
      let run0 = -1;
      for (let cx = 0; cx <= cw; cx++) {
        const d = cx < cw && pd[cy * cw + cx];
        if (d) { pd[cy * cw + cx] = 0; if (run0 < 0) run0 = cx; this.paintRect(cx * CS, cy * CS, Math.min(this.w, cx * CS + CS), Math.min(this.h, cy * CS + CS)); }
        else if (run0 >= 0) {
          const x = run0 * CS, y = cy * CS;
          rects.push([x, y, Math.min(this.w, cx * CS) - x, Math.min(this.h, y + CS) - y]);
          run0 = -1;
        }
      }
    }
    return rects;
  };

  // ---------- save / load (run-length coded materials; colours come back from the map's own painter) ----------
  P.encode = function () {
    const t = this.t, out = [];
    let v = t[0], n = 0;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === v && n < 65535) n++;
      else { out.push(v, n); v = t[i]; n = 1; }
    }
    out.push(v, n);
    return out;
  };
  P.decode = function (rle, recolor) {
    const t = this.t, c = this.c, w = this.w;
    let i = 0;
    for (let k = 0; k < rle.length; k += 2) {
      const v = rle[k], n = rle[k + 1];
      for (let j = 0; j < n && i < t.length; j++, i++) {
        if (t[i] !== v) { t[i] = v; c[i] = v ? (recolor ? recolor(v, i % w, (i / w) | 0) : G.tcol(v, i % w, (i / w) | 0, this.seed)) : 0; }
      }
    }
    this.awake.fill(1); this.anyAwake = true; this.pd.fill(1); this.version++;
  };
})();
