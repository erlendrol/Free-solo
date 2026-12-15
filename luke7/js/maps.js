'use strict';
/* MAPS — five battlefields around Trondheim, each drawn from a seed (so every battle gets a new variant, and the
   same seed always gives the same field: the online play and the saved battles rely on that).
     festning    a hill with a stone fortress on top, ramparts and spruce on the slopes
     munkholmen  islands in the fjord: a round stone tower, rocky skerries, a boathouse, deep water between
     graakallen  the mountain: steep slopes, ledges heavy with loose snow, spruce forest below
     bakklandet  the old wharves on stilts over the river, the old bridge with its red portal
     torvet      the town square: a huge Christmas tree, the tall column, houses, ploughed snow banks
   A map is the terrain plus spawn points, decorations (lamps, flags, the star on the tree, smoke from chimneys)
   and what the backdrop should show. Pure logic: runs in node. */
(function () {
  const G = (typeof window !== 'undefined' ? window : globalThis).G;
  const T = G.T, H = G.hash2;
  const M = (G.Maps = {});
  M.W = 1440; M.H = 800; M.WATER = 748;
  M.THEMES = ['festning', 'munkholmen', 'graakallen', 'bakklandet', 'torvet'];
  M.NAMES = {
    festning: ['FESTNINGEN', 'THE FORTRESS'],
    munkholmen: ['MUNKHOLMEN', 'MUNKHOLMEN'],
    graakallen: ['GRÅKALLEN', 'GRÅKALLEN'],
    bakklandet: ['BAKKLANDET', 'BAKKLANDET'],
    torvet: ['TORVET', 'THE SQUARE'],
  };
  M.name = (th) => G.say(M.NAMES[th][0], M.NAMES[th][1]);

  // ---------- painters ----------
  const C = (h) => G.hex(h);
  const shade = (col, k) => G.rgb((col & 255) * k, ((col >> 8) & 255) * k, ((col >> 16) & 255) * k);
  // a wooden wall in a colour, with planks (vertical boards on the wharves)
  const woodCol = (base, vertical) => (x, y) => {
    const seam = vertical ? x % 5 === 0 : y % 6 === 0;
    const n = H(vertical ? x : x >> 3, vertical ? y >> 3 : y, 91) * 0.14 + H(x, y, 93) * 0.06;
    return shade(base, (seam ? 0.72 : 0.92) + n);
  };
  const roofCol = (base) => (x, y) => shade(base, (y % 4 === 0 ? 0.75 : 0.95) + H(x >> 2, y >> 2, 97) * 0.12);
  const WIN = [C('#ffd07a'), C('#ffbe5c'), C('#ffe1a0')];

  function Builder(seed, theme) {
    this.seed = seed >>> 0; this.theme = theme;
    this.rng = G.RNG(seed * 7919 + theme.length * 131);
    this.T = new G.Terrain(M.W, M.H, M.WATER, seed & 255);
    this.deco = []; this.noSpawn = []; this.spawnHint = [];
  }
  const B = Builder.prototype;
  B.r = function (a, b) { return a + (b - a) * this.rng(); };
  B.ri = function (a, b) { return Math.floor(this.r(a, b + 1)); };
  // fill the ground under a height function: loose snow on top, packed snow, rock deeper down
  B.ground = function (g, o) {
    o = o || {};
    const t = this.T, W = M.W, Hh = M.H, s = this.seed;
    const rockAt = o.rock == null ? 70 : o.rock, snowD = o.snow == null ? 5 : o.snow;
    for (let x = 0; x < W; x++) {
      const top = Math.round(g(x));
      for (let y = Math.max(0, top); y < Hh; y++) {
        const d = y - top;
        let ty;
        if (d < snowD + (H(x >> 3, 0, s) * 3 | 0)) ty = T.SNOW;
        else {
          const n = G.noise2(x * 0.018, y * 0.018, s + 5) + (d - rockAt) / 160;
          ty = n > 0.62 || (o.rockAll && d > 6) ? T.ROCK : T.PACK;
        }
        t.set(x, y, ty);
      }
    }
  };
  // a box of a material, painted with a colour function
  B.rect = function (x0, y0, x1, y1, ty, col, over) {
    const t = this.T;
    for (let y = Math.max(0, y0 | 0); y <= Math.min(M.H - 1, y1 | 0); y++) for (let x = Math.max(0, x0 | 0); x <= Math.min(M.W - 1, x1 | 0); x++) {
      if (!over && t.t[y * M.W + x]) continue;
      t.set(x, y, ty, col ? col(x, y) : 0);
    }
  };
  B.clear = function (x0, y0, x1, y1) { this.rect(x0, y0, x1, y1, T.EMPTY, null, true); };
  // a spruce: trunk and three or four tiers of needles; some trees get Christmas lights
  B.tree = function (x, base, h, lights) {
    const t = this.T;
    this.rect(x - 2, base - Math.round(h * 0.22), x + 2, base + 4, T.WOOD, woodCol(C('#4a2e1e'), true), true);
    const tiers = h > 120 ? 5 : h > 70 ? 4 : 3;
    for (let k = 0; k < tiers; k++) {
      const yb = base - h * 0.18 - k * (h * 0.78) / tiers, ht = (h * 0.78) / tiers * 1.55, wb = h * 0.36 * (1 - k * 0.17);
      for (let y = Math.round(yb - ht); y <= Math.round(yb); y++) {
        const f = (y - (yb - ht)) / ht, hw = wb * f + 1;
        const droop = Math.round(H(Math.round(x + hw), y, 7) * 2);
        for (let xx = Math.round(x - hw); xx <= Math.round(x + hw); xx++) {
          if (Math.abs(xx - x) > hw - droop && f > 0.85) continue;
          let col = 0;
          if (lights && H(xx, y, 113) < 0.035) col = [C('#ff4a4a'), C('#ffd54a'), C('#5ab4ff'), C('#ff8a2a'), C('#ffffff')][Math.floor(H(xx, y, 117) * 5)];
          t.set(xx, y, T.TREE, col);
        }
      }
    }
    return base - h;
  };
  // a house seen from the front: walls, lit windows, a door and a gable roof; an Advent star in a window or two
  B.house = function (x0, w, base, h, wall, roof, o) {
    o = o || {};
    const t = this.T;
    const wc = woodCol(wall, !!o.vertical);
    this.rect(x0, base - h, x0 + w, base, T.WOOD, wc, true);
    // windows in rows
    const cols = Math.max(1, Math.floor((w - 8) / 20)), rows = Math.max(1, Math.floor((h - 14) / 26));
    const sx = (w - cols * 20) / 2 + 6;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const wx = Math.round(x0 + sx + c * 20), wy = Math.round(base - h + 9 + r * 26);
      const lit = this.rng() < 0.78, wcol = WIN[this.ri(0, 2)];
      for (let y = wy; y < wy + 12; y++) for (let x = wx; x < wx + 9; x++) {
        const frame = y === wy || y === wy + 11 || x === wx || x === wx + 8 || x === wx + 4 || y === wy + 6;
        const col = frame ? C('#f4efe4') : lit ? shade(wcol, 0.9 + 0.2 * ((y - wy) / 12)) : C('#2a3346');
        t.set(x, y, T.WOOD, col);
      }
      if (lit && this.rng() < 0.14) this.deco.push({ k: 'star', x: wx + 4.5, y: wy + 6, ax: wx + 1, ay: wy + 1 });
      else if (lit) this.deco.push({ k: 'glow', x: wx + 4.5, y: wy + 6, ax: wx + 1, ay: wy + 1 });
    }
    if (o.door !== false && h > 40) {
      const dx = Math.round(x0 + w / 2 - 5);
      this.rect(dx, base - 18, dx + 10, base, T.WOOD, (x, y) => (x === dx || x === dx + 10 || y === base - 18 ? C('#f4efe4') : shade(C('#3b2418'), 0.9 + H(x, y, 3) * 0.2)), true);
      this.deco.push({ k: 'wreath', x: dx + 5, y: base - 12, ax: dx + 5, ay: base - 12 });
    }
    // the gable roof
    const rh = o.roofH || Math.round(w * 0.42), over = 5;
    for (let y = 0; y <= rh; y++) {
      const hw = ((w / 2 + over) * y) / rh;
      const yy = base - h - rh + y;
      for (let x = Math.round(x0 + w / 2 - hw); x <= Math.round(x0 + w / 2 + hw); x++) t.set(x, yy, T.WOOD, roofCol(roof)(x, yy));
    }
    if (o.chimney !== false && w > 34) {
      const cx = Math.round(x0 + w * (this.rng() < 0.5 ? 0.28 : 0.7));
      const ytop = base - h - rh * 0.62 - 12;
      this.rect(cx - 4, ytop, cx + 4, base - h - 1, T.STONE, null, false);
      this.deco.push({ k: 'smoke', x: cx, y: ytop - 2, ax: cx, ay: Math.round(ytop + 1) });
    }
    return base - h - rh;
  };
  // a wall of masonry with battlements
  B.wall = function (x0, x1, top, base, o) {
    o = o || {};
    this.rect(x0, top, x1, base, T.STONE, null, true);
    if (o.merlons !== false) {
      for (let x = x0; x <= x1 - 7; x += 16) this.rect(x, top - 9, x + 8, top - 1, T.STONE, null, true);
    }
    if (o.slits) for (let x = x0 + 14; x < x1 - 10; x += 34) this.rect(x, top + 14, x + 3, top + 30, T.STONE, () => C('#1c2130'), true);
  };
  // a lamp post standing on the ground at x
  B.lamp = function (x) {
    const y = this.T.surface(x, 0);
    if (y >= M.WATER - 2) return;
    this.deco.push({ k: 'lamp', x, y, ax: x, ay: y + 1 });
  };
  // mirror the whole field left-right (cells, decorations, hints)
  B.mirror = function () {
    const t = this.T, W = M.W;
    for (let y = 0; y < M.H; y++) {
      const r = y * W;
      for (let x = 0; x < W / 2; x++) {
        const a = r + x, z = r + W - 1 - x;
        const tt = t.t[a]; t.t[a] = t.t[z]; t.t[z] = tt;
        const cc = t.c[a]; t.c[a] = t.c[z]; t.c[z] = cc;
      }
    }
    for (const d of this.deco) { d.x = W - 1 - d.x; d.ax = W - 1 - d.ax; }
    this.spawnHint = this.spawnHint.map((h) => [W - 1 - h[1], W - 1 - h[0], h[2], h[3]]);
    this.noSpawn = this.noSpawn.map((h) => [W - 1 - h[1], W - 1 - h[0]]);
  };
  // a light dusting of loose snow from above over everything (makes caps on roofs, trees and walls), then let it settle
  B.dust = function (amount) {
    const t = this.T, s = this.seed;
    for (let x = 0; x < M.W; x++) {
      const top = t.surface(x, 0);
      if (top >= M.WATER) continue;
      const n = Math.round(amount + G.noise1(x * 0.05, s) * 2);
      for (let k = 1; k <= n; k++) if (top - k >= 0) t.set(x, top - k, T.SNOW);
    }
    t.awake.fill(1); t.anyAwake = true;
    t.settle(3000);
  };
  // the deep water: nothing grows below the waterline where the ground dips under it
  B.finish = function () {
    const t = this.T;
    t.awake.fill(1); t.anyAwake = true; t.settle(3000);
    // top of the interesting part of the map (for the overview camera)
    let top = M.H;
    for (let x = 0; x < M.W; x += 4) top = Math.min(top, t.surface(x, 0));
    return {
      theme: this.theme, seed: this.seed, terrain: t, deco: this.deco, top: Math.max(0, top - 170),
      spawns: this.spawns(), name: M.name(this.theme),
    };
  };
  // standing places: flat enough, head room, above the water, away from the edges; spread out
  B.spawns = function () {
    const t = this.T, rng = G.RNG(this.seed * 31 + 7), cands = [];
    for (let x = 36; x < M.W - 36; x += 3) {
      let y = 0;
      for (let pass = 0; pass < 6; pass++) {
        const s = t.surface(x, y);
        if (s >= M.WATER - 6) break;
        const l = t.surface(x - 6, s - 12), r = t.surface(x + 6, s - 12);
        const ok = Math.abs(l - s) <= 7 && Math.abs(r - s) <= 7 && !t.box(x - 4, s - 34, x + 4, s - 8);
        if (ok && !this.noSpawn.some((z) => x >= z[0] && x <= z[1])) cands.push({ x, y: s, w: 1 + (this.spawnHint.some((z) => x >= z[0] && x <= z[1] && s >= z[2] && s <= z[3]) ? 2 : 0) });
        // look further down (under an overhang or a bridge)
        let yy = s; while (yy < M.H && t.solid(x, yy)) yy++;
        if (yy >= M.H) break;
        y = yy;
      }
    }
    return { cands, rng };
  };

  // ---------- the five fields ----------
  const GEN = {};
  GEN.festning = function (b) {
    const W = M.W, s = b.seed, mid = W * b.r(0.42, 0.58), top = b.r(330, 380);
    const g = (x) => {
      const d = (x - mid) / (W * 0.36);
      const hill = top + 330 * (1 - Math.exp(-d * d * 1.6));
      return Math.min(M.WATER + 30, hill + G.fbm1(x * 0.006, s, 4) * 38 + (x < 120 ? (120 - x) * 0.4 : 0) + (x > W - 120 ? (x - W + 120) * 0.4 : 0));
    };
    b.ground(g, { rock: 60 });
    // the fortress: a bastion with ramparts, the keep on it
    const bx0 = Math.round(mid - 140), bx1 = Math.round(mid + 140);
    let bt = Math.round(Math.min(g(bx0), g(bx1), g(mid)) - 20);
    for (let x = bx0; x <= bx1; x++) b.rect(x, bt + 30, x, Math.round(g(x)) + 4, T.STONE, null, true);
    b.clear(bx0, bt - 120, bx1, bt + 29);
    b.wall(bx0, bx1, bt + 30, bt + 50, { merlons: false });
    b.wall(bx0, bx0 + 26, bt + 4, bt + 30, { merlons: true });
    b.wall(bx1 - 26, bx1, bt + 4, bt + 30, { merlons: true });
    const kx0 = Math.round(mid - 52), kx1 = Math.round(mid + 52), kt = bt - 46;
    b.rect(kx0, kt, kx1, bt + 30, T.STONE, (x, y) => { const c = G.tcol(T.STONE, x, y); return shade(c, 1.12); }, true);
    // the keep's windows (dark), a white-washed band and the battlements
    for (let x = kx0 + 12; x < kx1 - 8; x += 22) b.rect(x, kt + 18, x + 7, kt + 32, T.STONE, () => C('#26304a'), true);
    for (let x = kx0; x <= kx1 - 7; x += 15) b.rect(x, kt - 9, x + 8, kt - 1, T.STONE, null, true);
    b.deco.push({ k: 'flag', x: mid, y: kt - 9, ax: Math.round(mid), ay: kt + 1, col: '#c8102e' });
    b.spawnHint.push([kx0, kx1, kt - 12, kt + 2], [bx0, bx0 + 30, bt - 10, bt + 8], [bx1 - 30, bx1, bt - 10, bt + 8]);
    // spruce on the slopes, lamps along the paths
    for (let i = 0; i < 14; i++) {
      const x = b.r(30, W - 30);
      if (x > bx0 - 30 && x < bx1 + 30) continue;
      const y = Math.round(g(x)); if (y > M.WATER - 20) continue;
      b.tree(Math.round(x), y + 3, b.r(46, 96), b.rng() < 0.25);
    }
    for (let x = 140; x < W - 100; x += b.r(170, 260)) if (x < bx0 - 40 || x > bx1 + 40) b.lamp(Math.round(x));
    b.dust(4);
  };
  GEN.munkholmen = function (b) {
    const W = M.W, s = b.seed;
    // three islands: the tower island in the middle, skerries on each side
    const isl = [
      { c: b.r(180, 260), w: b.r(140, 190), h: b.r(560, 610) },
      { c: W / 2 + b.r(-40, 40), w: b.r(230, 270), h: b.r(520, 560) },
      { c: W - b.r(180, 260), w: b.r(140, 190), h: b.r(560, 610) },
    ];
    const g = (x) => {
      let y = M.H + 10;
      for (const k of isl) {
        const d = Math.abs(x - k.c) / k.w;
        const e = Math.max(0, d - 0.45) / 0.8;
        if (d < 1.3) y = Math.min(y, k.h + e * e * 260 + G.fbm1(x * 0.02, s + k.c, 3) * 12);
      }
      return y;
    };
    b.ground(g, { rock: 22, snow: 4 });
    // the round tower with its cap, and the wall ring around it
    const m = isl[1], tx = Math.round(m.c + b.r(-20, 20)), base = Math.round(g(tx)) + 2;
    b.wall(Math.round(m.c - m.w * 0.62), Math.round(m.c + m.w * 0.62), base - 34, base + 30, { merlons: true, slits: true });
    const tw = 38, tt = base - 150;
    b.rect(tx - tw, tt, tx + tw, base - 34, T.STONE, (x, y) => shade(G.tcol(T.STONE, x, y), 0.95 + 0.22 * Math.cos(((x - tx) / tw) * 1.3)), true);
    for (let y = 0; y < 30; y++) { const hw = tw + 4 - (y * y) / 26; b.rect(tx - hw, tt - y, tx + hw, tt - y, T.WOOD, (x, yy) => shade(C('#4f7f72'), 0.85 + H(x >> 2, yy, 5) * 0.2), true); }
    for (let y = tt + 22; y < base - 50; y += 34) b.rect(tx - 3, y, tx + 3, y + 13, T.STONE, () => C('#1d2436'), true);
    b.deco.push({ k: 'flag', x: tx, y: tt - 30, ax: tx, ay: tt - 26, col: '#c8102e' });
    b.spawnHint.push([tx - tw, tx + tw, tt - 40, tt + 4]);
    // a red boathouse on the left skerry, cabins and trees
    const l = isl[0], hx = Math.round(l.c - 30), hb = Math.round(g(l.c - 10)) + 3;
    b.house(hx, 56, hb, 40, C('#9b2a22'), C('#2f2a2a'), { vertical: true });
    const r = isl[2], rx = Math.round(r.c + b.r(-30, 10));
    b.tree(rx, Math.round(g(rx)) + 3, b.r(60, 80), true);
    b.tree(Math.round(r.c - 60), Math.round(g(r.c - 60)) + 3, b.r(40, 60));
    b.tree(Math.round(l.c + 70), Math.round(g(l.c + 70)) + 3, b.r(40, 60));
    b.dust(4);
  };
  GEN.graakallen = function (b) {
    const W = M.W, s = b.seed, peakX = b.rng() < 0.5 ? W * b.r(0.25, 0.35) : W * b.r(0.65, 0.75);
    const g1 = (x) => {
      const d = (x - peakX) / (W * 0.36);
      const m = 270 + 420 * (1 - Math.exp(-d * d * 1.3)) + G.fbm1(x * 0.01, s, 5) * 44;
      return Math.min(M.WATER + 40, m + Math.max(0, 200 - Math.min(x, W - x)) * 0.25);
    };
    // a few shelves on the slopes where one can stand
    const shelves = [];
    for (let k = 0; k < 6; k++) shelves.push([b.r(60, W - 60), b.r(22, 40)]);
    const g = (x) => {
      let y = g1(x);
      for (const [sx, sw] of shelves) { const d = Math.abs(x - sx) / sw; if (d < 1.6) y = G.lerp(g1(sx), y, G.smooth((d - 0.8) / 0.8)); }
      return y;
    };
    b.ground(g, { rock: 40, snow: 6 });
    // drifts: heaps of loose snow on the slopes (an avalanche waiting for a reason)
    for (let k = 0; k < 7; k++) {
      const x = Math.round(b.r(80, W - 80)), y = Math.round(g(x));
      if (y > M.WATER - 90 || Math.abs(x - peakX) < 50) continue;
      b.T.fillCircle(x, y - 6, b.r(26, 42), T.SNOW);
    }
    // the ski lodge near the top and a forest further down
    const lx = Math.round(peakX + (b.rng() < 0.5 ? -1 : 1) * b.r(70, 110)), lb = Math.round(g(lx + 30)) + 2;
    b.clear(lx - 2, lb - 120, lx + 74, lb - 1);
    for (let x = lx - 2; x <= lx + 74; x++) b.rect(x, lb, x, Math.round(g(x)) + 2, T.PACK, null, true);
    b.house(lx, 72, lb, 34, C('#7d3a22'), C('#2b2626'), { vertical: true, roofH: 26 });
    for (let i = 0; i < 22; i++) {
      const x = b.r(20, W - 20), y = Math.round(g(x));
      if (y < 430 || y > M.WATER - 15 || (x > lx - 20 && x < lx + 90)) continue;
      b.tree(Math.round(x), y + 3, b.r(40, 90), b.rng() < 0.12);
    }
    b.dust(6);
  };
  GEN.bakklandet = function (b) {
    const W = M.W, s = b.seed;
    // built left to right (wharf bank, river, town bank) and mirrored half the time
    const r0 = Math.round(W * b.r(0.42, 0.47)), r1 = Math.round(W * b.r(0.66, 0.7));
    const d0 = r0 - 150 - 3 * 64, d1 = r0 - 150;      // the dock basin under the wharves
    const g = (x) => {
      if ((x > r0 && x < r1) || (x > d0 + 8 && x < d1 - 8)) return M.H + 20;
      return 596 + G.fbm1(x * 0.01, s, 3) * 12 + (x < 70 ? (x - 70) * 0.7 : 0);
    };
    b.ground(g, { rock: 90, snow: 5 });
    // quay walls down into the water
    for (const [a, z] of [[r0 - 10, r0], [r1, r1 + 10], [d0, d0 + 8], [d1 - 8, d1]]) b.rect(a, Math.round(g(a < r0 ? a - 4 : z + 4)) - 1, z, M.H, T.STONE, null, true);
    // the wharves on stilts over the basin
    const cols = [C('#b5362a'), C('#d39a2c'), C('#e8e1d0'), C('#6e8a3a'), C('#c8742a'), C('#b5362a')];
    let x = d0 + 4;
    const base = Math.round(Math.min(g(d0 - 2), g(d1 + 2))) - 1;
    for (let i = 0; i < 3; i++) {
      const w = Math.round(b.r(52, 60));
      b.house(x, w, base, Math.round(b.r(74, 104)), cols[(i + (s & 3)) % cols.length], C('#30262a'), { vertical: true, chimney: i !== 1 });
      for (let px = x + 3; px <= x + w; px += 12) if (Math.round(g(px)) > base + 2) b.rect(px - 1, base + 1, px + 2, M.H, T.WOOD, woodCol(C('#3a2a1e'), true), true);
      x += w + 6;
    }
    // the old bridge across the river with its red portal on the wharf side
    const deckY = Math.round(Math.min(g(r0 - 20), g(r1 + 20)) - b.r(28, 40));
    const bx0 = r0 - 70, bx1 = r1 + 70;
    b.rect(bx0, deckY, bx1, deckY + 7, T.WOOD, woodCol(C('#5a3a26'), false), true);
    for (let px = bx0; px <= bx1; px += 11) b.rect(px, deckY - 7, px + 1, deckY - 1, T.WOOD, woodCol(C('#7a2a22'), true), true);
    b.rect(bx0, deckY - 8, bx1, deckY - 7, T.WOOD, woodCol(C('#8a2e24'), false), true);
    for (let k = 1; k <= 2; k++) { const px = Math.round(r0 + ((r1 - r0) * k) / 3); b.rect(px - 7, deckY + 8, px + 7, M.H, T.STONE, null, true); }
    for (let i = 0; i <= 50; i++) {
      for (const [px, f] of [[bx0 - 50 + i, i / 50], [bx1 + 50 - i, i / 50]]) {
        const gy = Math.round(g(px)), y = Math.round(G.lerp(gy, deckY, f));
        if (y < gy && gy < M.WATER) b.rect(px, y, px, gy + 1, T.PACK, null, true);
      }
    }
    const portal = bx0 + 22;
    b.rect(portal - 14, deckY - 56, portal - 10, deckY - 1, T.WOOD, woodCol(C('#b22a22'), true), true);
    b.rect(portal + 10, deckY - 56, portal + 14, deckY - 1, T.WOOD, woodCol(C('#b22a22'), true), true);
    b.rect(portal - 17, deckY - 62, portal + 17, deckY - 56, T.WOOD, woodCol(C('#b22a22'), false), true);
    b.spawnHint.push([bx0 + 40, bx1 - 10, deckY - 4, deckY + 2]);
    // houses further out on both banks, lamps
    let hx = r1 + 130 + b.r(0, 40);
    while (hx < W - 90) {
      const w = Math.round(b.r(56, 80));
      if (hx + w > W - 20) break;
      b.house(Math.round(hx), w, Math.round(Math.max(g(hx), g(hx + w))) + 2, Math.round(b.r(56, 96)), cols[b.ri(0, cols.length - 1)], C('#2e2a2e'), {});
      hx += w + b.r(80, 150);
    }
    if (d0 > 150) b.house(Math.round(b.r(30, d0 - 120)), Math.round(b.r(56, 70)), Math.round(g(60)) + 2, Math.round(b.r(56, 80)), cols[b.ri(0, cols.length - 1)], C('#2e2a2e'), {});
    for (let k = 0; k < 4; k++) b.lamp(Math.round(b.r(40, W - 40)));
    b.dust(4);
    if (b.rng() < 0.5) b.mirror();
  };
  GEN.torvet = function (b) {
    const W = M.W, s = b.seed;
    const g = (x) => 610 + G.fbm1(x * 0.004, s, 3) * 18 + (Math.min(x, W - x) < 140 ? (140 - Math.min(x, W - x)) * -0.9 : 0);
    // cobbles under the snow
    b.ground(g, { rock: 120, snow: 4 });
    for (let x = 0; x < W; x++) { const y = Math.round(g(x)); b.rect(x, y + 5, x, y + 12, T.STONE, (xx, yy) => G.tcol(T.STONE, xx * 2, yy * 2), true); }
    // the Christmas tree and the column, apart from each other
    const left = b.rng() < 0.5;
    const tx = Math.round(W * (left ? b.r(0.3, 0.38) : b.r(0.62, 0.7))), cx = Math.round(W * (left ? b.r(0.6, 0.66) : b.r(0.34, 0.4)));
    const ttop = b.tree(tx, Math.round(g(tx)) + 4, b.r(200, 230), true);
    b.deco.push({ k: 'treestar', x: tx, y: ttop - 4, ax: tx, ay: ttop + 6 });
    const cb = Math.round(g(cx)) + 4, ch = Math.round(b.r(160, 190));
    b.rect(cx - 16, cb - 14, cx + 16, cb, T.STONE, null, true);
    b.rect(cx - 7, cb - ch, cx + 7, cb - 14, T.STONE, (x, y) => shade(G.tcol(T.STONE, x, y), 1 + 0.15 * Math.cos(((x - cx) / 7) * 1.4)), true);
    b.rect(cx - 11, cb - ch - 6, cx + 11, cb - ch, T.STONE, null, true);
    // the figure on top: a cloaked king with a sword raised
    b.rect(cx - 5, cb - ch - 26, cx + 5, cb - ch - 7, T.STONE, (x, y) => C('#3d4a3f'), true);
    b.rect(cx - 3, cb - ch - 33, cx + 3, cb - ch - 27, T.STONE, () => C('#3d4a3f'), true);
    b.rect(cx + 5, cb - ch - 44, cx + 6, cb - ch - 18, T.STONE, () => C('#4a5a4c'), true);
    b.spawnHint.push([cx - 11, cx + 11, cb - ch - 40, cb - ch - 6]);
    // houses on both sides of the square
    const cols = [C('#e8e0cc'), C('#c79a3c'), C('#a83226'), C('#d7c3a0'), C('#7d8a96')];
    for (const side of [0, 1]) {
      let x = side ? W - b.r(30, 70) : b.r(30, 70);
      for (let k = 0; k < 2; k++) {
        const w = Math.round(b.r(70, 100));
        const x0 = Math.round(side ? x - w : x);
        const base = Math.round(Math.max(g(x0), g(x0 + w))) + 2;
        b.house(x0, w, base, Math.round(b.r(110, 160)), cols[b.ri(0, cols.length - 1)], C('#3a3434'), {});
        x = side ? x0 - b.r(8, 30) : x0 + w + b.r(8, 30);
      }
    }
    // ploughed snow banks
    for (let k = 0; k < 3; k++) {
      const x = b.r(260, W - 260);
      if (Math.abs(x - tx) < 80 || Math.abs(x - cx) < 50) continue;
      const y = g(x);
      b.T.fillCircle(x, y + 8, b.r(26, 40), T.PACK);
    }
    for (let x = 280; x < W - 260; x += b.r(150, 220)) if (Math.abs(x - tx) > 60 && Math.abs(x - cx) > 40) b.lamp(Math.round(x));
    b.dust(5);
  };

  // build a map. theme: one of M.THEMES (or 'random'); seed: any integer
  M.build = function (theme, seed) {
    if (!GEN[theme]) theme = M.THEMES[(seed >>> 0) % M.THEMES.length];
    const b = new Builder(seed, theme);
    GEN[theme](b);
    return b.finish();
  };
  // pick n spawn points for the characters, well apart, using the map's candidates
  M.pickSpawns = function (map, n, seed) {
    const { cands } = map.spawns, rng = G.RNG((seed >>> 0) * 13 + 5), out = [];
    if (!cands.length) return out;
    const minD = n > 8 ? 60 : n > 5 ? 80 : 110;
    for (let i = 0; i < n; i++) {
      let best = null, bestS = -1e9;
      const tries = Math.min(cands.length, 120);
      for (let k = 0; k < tries; k++) {
        const c = cands.length <= 120 ? cands[k] : cands[Math.floor(rng() * cands.length)];
        let d = 1e9;
        for (const o of out) d = Math.min(d, Math.hypot(c.x - o.x, (c.y - o.y) * 1.4));
        // far from the others first (never shoulder to shoulder), then the places the map likes, then a little luck
        let sc = Math.min(d, minD * 2) + c.w * 30 + rng() * 20 - (c.y > M.WATER - 40 ? 60 : 0);
        if (d < 36) sc -= 1000; else if (d < minD) sc -= (minD - d) * 3;
        if (sc > bestS) { bestS = sc; best = c; }
      }
      out.push({ x: best.x, y: best.y });
    }
    return out;
  };
})();
