'use strict';
/* Course generator: a deterministic, seeded downhill course built from sections (rolling hills, ramps, gaps,
   drops, houses with rideable roofs, frozen lakes, fences, snow piles, rocks). Pure logic, no DOM.
   World units are metres; x grows downhill to the right, y grows downwards (screen convention), so a
   positive slope m = dy/dx is downhill. The ground is a chain of cubic Hermite pieces (C1 inside a section),
   with only three kinds of discontinuity: convex kinks (lips, ridges), downward steps (drops, house walls)
   and gaps. There is never a wall facing the rider. */
(function () {
  const G = (window.G = window.G || {});
  if (!G.clamp) G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------- deterministic random ----------
  G.RNG = function (seed) {
    let s = (seed >>> 0) || 1;
    const r = () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.range = (a, b) => a + r() * (b - a);
    r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.chance = (p) => r() < p;
    return r;
  };
  // integer hash -> [0,1)
  G.hash = function (i, salt) {
    let h = (Math.imul((i | 0) ^ 0x9E3779B9, 0x85EBCA6B) + Math.imul(salt | 0, 0xC2B2AE35)) | 0;
    h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  };

  // ---------- shared physics constants ----------
  const P = (G.PHYS = {
    g: 16,            // m/s^2 (a little stronger than real for snappy jumps)
    mu: 0.035,        // snow
    muIce: 0.004,
    muRidge: 0.012,   // roof ridges and rails
    drag: 0.0092,     // quadratic air drag
    vmin: 8.5,        // the sled never slows below this on the ground
    vmax: 26,         // soft cap
    boostMax: 30,     // short bursts above the cap after great landings
    jump: 6.8,        // jump impulse
    spinMax: 7.8,     // rad/s while holding in the air (one backflip in ~0.8 s)
  });

  // ---------- zones (scenery + section mix) ----------
  G.ZONES = [
    { id: 'fjell', name: 'GRÅKALLEN', len: 500 },
    { id: 'skog', name: 'BYMARKA', len: 1000 },
    { id: 'vann', name: 'THEISENDAMMEN', len: 600 },
    { id: 'grend', name: 'BYÅSEN', len: 900 },
    { id: 'by', name: 'BAKKLANDET', len: 900 },
  ];
  const LOOP_FROM = 1;
  G.zoneAt = function (x) {
    let x0 = 0, i = 0, n = 0;
    x = Math.max(0, x);
    for (;;) {
      const z = G.ZONES[i];
      if (x < x0 + z.len || n > 400) return { id: z.id, name: z.name, idx: n, x0, x1: x0 + z.len, t: (x - x0) / z.len, lap: n < G.ZONES.length ? 0 : 1 + Math.floor((n - G.ZONES.length) / (G.ZONES.length - LOOP_FROM)) };
      x0 += z.len; n++; i++;
      if (i >= G.ZONES.length) i = LOOP_FROM;
    }
  };
  G.difficulty = (x) => Math.max(0, Math.min(1, (x - 250) / 5500));

  const WEIGHTS = {
    fjell: { roll: 3, kicker: 3, cliff: 1.5, rocks: 1, pile: 1, gap: 1, house: 0.6, fence: 0.6 },
    skog: { roll: 3, kicker: 2, gap: 1.5, rocks: 1.5, fence: 1.5, pile: 1, house: 1.5, cliff: 1 },
    vann: { lake: 4, roll: 2, kicker: 1.5, gap: 1, house: 1, pile: 1, rocks: 0.6 },
    grend: { house: 4, fence: 2, roll: 1.5, kicker: 1, gap: 1, pile: 1, rocks: 0.6 },
    by: { house: 4, fence: 2, gap: 1.5, kicker: 1.5, cliff: 1, roll: 1, rocks: 0.5 },
  };
  const INTRO = ['start', 'roll', 'kicker', 'house', 'pile', 'rocks', 'fence', 'roll', 'gap'];
  const BIG_AIR = { kicker: 1, gap: 1, cliff: 1, lake: 1 };

  // ---------- Hermite pieces ----------
  function pieceY(p, x) {
    const dx = p.x1 - p.x0, t = (x - p.x0) / dx, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p.y0 + (t3 - 2 * t2 + t) * dx * p.m0 + (-2 * t3 + 3 * t2) * p.y1 + (t3 - t2) * dx * p.m1;
  }
  function pieceM(p, x) {
    const dx = p.x1 - p.x0, t = (x - p.x0) / dx, t2 = t * t;
    return ((6 * t2 - 6 * t) * p.y0 + (3 * t2 - 4 * t + 1) * dx * p.m0 + (-6 * t2 + 6 * t) * p.y1 + (3 * t2 - 2 * t) * dx * p.m1) / dx;
  }
  function pieceM2(p, x) {
    const dx = p.x1 - p.x0, t = (x - p.x0) / dx;
    return ((12 * t - 6) * p.y0 + (6 * t - 4) * dx * p.m0 + (-12 * t + 6) * p.y1 + (6 * t - 2) * dx * p.m1) / (dx * dx);
  }
  G.pieceY = pieceY; G.pieceM = pieceM; G.pieceM2 = pieceM2;

  class Terrain {
    constructor(seed, opts) {
      opts = opts || {};
      this.seed = seed >>> 0;
      this.rng = G.RNG(this.seed ^ 0x51ED);
      this.pieces = [];
      this.cliffs = [];   // vertical faces {x, y0, y1, kind}
      this.gaps = [];     // {x0, x1, y0, y1}
      this.items = [];    // {kind:'star'|'present', x, y, id, taken}
      this.rocks = [];    // {kind:'rock'|'log', x0, x1, x, top, h, base, id}
      this.piles = [];    // snow piles {x, w, h, y, id}
      this.rails = [];    // {kind:'fence'|'garland', pts:[[x,y]...], x0, x1, mount, id}
      this.houses = [];
      this.chimneys = []; // {x, top, id, done, house}
      this.posts = [];    // decorative posts / lamps {x, y, kind}
      this.sections = [];
      this.intro = opts.intro !== false;
      this.introStep = 0;
      this.nid = 1;
      this.clearUntil = 0;
      this.last = '';
      this.cur = { x: -70, y: -70 * 0.06, m: 0.06 };
      // the plateau by the lodge, behind and around the start
      this.seg(70, 0.06, 'snow');
      this.seg(10, 0.1, 'snow');
      this.firstSection = this.cur.x;
    }

    // ---------- building blocks ----------
    seg(len, m1, surf, dy) {
      const c = this.cur, y1 = c.y + (len * (c.m + m1)) / 2 + (dy || 0);
      this.pieces.push({ kind: 'curve', x0: c.x, x1: c.x + len, y0: c.y, y1, m0: c.m, m1, surf: surf || 'snow' });
      c.x += len; c.y = y1; c.m = m1;
    }
    kink(m) { this.cur.m = m; }
    step(h, kind) { const c = this.cur; this.cliffs.push({ x: c.x, y0: c.y, y1: c.y + h, kind: kind || 'rock' }); c.y += h; }
    gap(w, h, m) {
      const c = this.cur;
      const p = { kind: 'gap', x0: c.x, x1: c.x + w, y0: c.y, y1: c.y + h, m0: c.m, m1: m, surf: 'gap' };
      this.pieces.push(p);
      this.gaps.push({ x0: p.x0, x1: p.x1, y0: p.y0, y1: p.y1 });
      c.x += w; c.y += h; c.m = m;
    }
    star(x, y) { this.items.push({ kind: 'star', x, y, id: this.nid++, taken: false }); }
    present(x, y) { this.items.push({ kind: 'present', x, y, id: this.nid++, taken: false, c: this.rng.int(0, 4) }); }
    // a line of stars hovering over the ground
    starLine(x0, x1, hgt, gapM) {
      for (let x = x0; x <= x1; x += gapM || 1.7) { const y = this.h(x); if (isFinite(y)) this.star(x, y - hgt); }
    }
    // stars along a ballistic arc from a launch point
    starArc(x, y, vx, vy, n, every) {
      const pts = this.path(x, y, vx, vy, 3);
      let lastX = -1e9, k = 0;
      for (const p of pts) {
        if (p.x - lastX >= (every || 1.9)) {
          const gy = this.h(p.x);
          if (!isFinite(gy) || gy - p.y > 0.9) { this.star(p.x, p.y - 0.55); lastX = p.x; if (++k >= n) break; }
        }
      }
    }

    // ---------- queries ----------
    pieceIndex(x) {
      const ps = this.pieces;
      let lo = 0, hi = ps.length - 1;
      if (hi < 0 || x < ps[0].x0 || x >= ps[hi].x1) return -1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (ps[mid].x0 <= x) lo = mid; else hi = mid - 1;
      }
      return lo;
    }
    pieceAt(x) { const i = this.pieceIndex(x); return i < 0 ? null : this.pieces[i]; }
    h(x) {
      const p = this.pieceAt(x);
      if (!p) return x < this.pieces[0].x0 ? this.pieces[0].y0 : Infinity;
      if (p.kind === 'gap') return Infinity;
      return pieceY(p, x);
    }
    slope(x) { const p = this.pieceAt(x); return !p || p.kind === 'gap' ? 0 : pieceM(p, x); }
    surf(x) { const p = this.pieceAt(x); return p ? p.surf : 'snow'; }
    // ground height for drawing: gaps fall away into the ravine
    hDraw(x) {
      const p = this.pieceAt(x);
      if (!p) return this.pieces.length && x < this.pieces[0].x0 ? this.pieces[0].y0 : this.cur.y;
      if (p.kind === 'gap') return Math.max(p.y0, p.y1) + 40;
      return pieceY(p, x);
    }

    // simple ballistic path (no input) until it meets the ground; used for star arcs and feasibility
    path(x, y, vx, vy, every) {
      const dt = 1 / 120, out = [];
      let prevPiece = this.pieceAt(x);
      for (let i = 0; i < 900; i++) {
        const sp = Math.hypot(vx, vy);
        vx -= P.drag * sp * vx * dt; vy += (P.g - P.drag * sp * vy) * dt;
        x += vx * dt; y += vy * dt;
        if (i % (every || 1) === 0) out.push({ x, y, t: i * dt });
        const p = this.pieceAt(x);
        if (!p) {
          // beyond what is generated: assume steep ground ahead (overestimates the flight, which is the safe side)
          const c = this.cur;
          if (x > c.x && y >= c.y + (x - c.x) * Math.max(c.m, 0.45)) { out.end = 'extrap'; out.x = x; out.y = y; out.t = i * dt; return out; }
          if (x <= c.x) { out.end = 'open'; return out; }
          continue;
        }
        if (prevPiece && prevPiece.kind === 'gap' && p !== prevPiece && p.kind !== 'gap') {
          if (y > p.y0 + 0.02) { out.end = 'wall'; out.x = x; out.y = y; return out; }
        }
        prevPiece = p;
        if (p.kind === 'gap') { if (y > Math.max(p.y0, p.y1) + 14) { out.end = 'fell'; return out; } continue; }
        const gy = pieceY(p, x);
        if (y >= gy) { out.end = 'land'; out.x = x; out.y = gy; out.t = i * dt; return out; }
      }
      out.end = 'timeout';
      return out;
    }
    launch(v, m) { const c = 1 / Math.sqrt(1 + m * m); return [v * c, v * m * c]; }

    // ---------- generation ----------
    inIntro() { return this.intro && this.sections.length < INTRO.length; }
    ensure(x) { let n = 0; while (this.cur.x < x && n++ < 200) this.genSection(); }
    choose(zone, D) {
      const w = WEIGHTS[zone.id] || WEIGHTS.skog;
      const r = this.rng;
      const opts = [];
      let tot = 0;
      for (const k in w) {
        let wt = w[k];
        if (k === this.last) wt *= 0.25;
        if (BIG_AIR[k] && BIG_AIR[this.last]) wt *= 0.6;
        if (k === 'gap' || k === 'cliff' || k === 'rocks') wt *= 0.6 + D * 0.8;
        opts.push([k, wt]); tot += wt;
      }
      let q = r() * tot;
      for (const [k, wt] of opts) { q -= wt; if (q <= 0) return k; }
      return opts[0][0];
    }
    genSection() {
      const x = this.cur.x, D = G.difficulty(x), zone = G.zoneAt(x);
      let type;
      if (this.intro && this.introStep < INTRO.length) type = INTRO[this.introStep++];
      else type = this.choose(zone, D);
      const s = { type, x0: x, D, zone: zone.id };
      const res = this['sec_' + type](D, zone, s);
      if (res) s.type = res;
      s.x1 = this.cur.x;
      this.sections.push(s);
      this.last = s.type;
      if (this.sections.length > 400) this.sections.splice(0, 100);
    }
    // after a big-air feature: keep obstacles out of every possible landing spot
    clearAfter(lipX, lipY, m, vy0) {
      const [vx, vy] = this.launch(P.boostMax, m);
      const pth = this.path(lipX, lipY, vx, (vy0 != null ? vy0 : vy) - P.jump, 4);
      const endX = pth.x != null ? pth.x : this.cur.x + 60;
      this.clearUntil = Math.max(this.clearUntil, endX + 10, this.cur.x);
      return pth;
    }
    // a gap or a rock field must not start where a sled from an earlier launch can still be in the air
    runupFor(minLen) { return Math.max(minLen, this.clearUntil + 6 - this.cur.x); }
    presentMaybe(x, p, high) {
      if (!this.rng.chance(p)) return;
      const y = this.h(x);
      if (isFinite(y)) this.present(x, y - (high ? this.rng.range(2.4, 3.2) : 1.05));
    }

    sec_start() {
      const x0 = this.cur.x;
      this.seg(16, 0.3);
      this.seg(18, 0.38);
      this.starLine(x0 + 10, x0 + 30, 1.0, 2.2);
    }

    sec_roll(D) {
      const r = this.rng;
      const n = r.int(2, 4);
      for (let i = 0; i < n; i++) {
        const mDown = r.range(0.42, 0.68) + D * 0.06;
        const mUp = r.range(-0.1, 0.12) - D * 0.06;
        const crestX = this.cur.x;
        this.seg(r.range(10, 16), mDown);
        const valley = this.cur.x;
        this.seg(r.range(9, 15), mUp);
        if (r.chance(0.6)) this.starLine(crestX + 1, crestX + 8, 1.15, 1.6);
        if (r.chance(0.12)) this.presentMaybe(valley + 4, 1, r.chance(0.5));
      }
      const cx = this.cur.x, cy = this.cur.y, cm = this.cur.m;
      this.seg(r.range(8, 12), r.range(0.28, 0.4));
      this.clearAfter(cx, cy, cm);
    }

    sec_kicker(D) {
      const r = this.rng;
      this.seg(r.range(10, 14), r.range(0.12, 0.22));
      const km = -r.range(0.32, 0.48);
      this.seg(r.range(4, 6), km);
      const lx = this.cur.x, ly = this.cur.y;
      const mL = r.range(0.58, 0.78);
      this.kink(mL);
      this.seg(r.range(18, 24), mL);
      this.seg(r.range(10, 14), r.range(0.3, 0.4));
      const [vx, vy] = this.launch(r.range(13, 16), km);
      this.starArc(lx, ly, vx, vy, 7, 2.0);
      this.clearAfter(lx, ly, km);
      this.presentMaybe(lx - 7, 0.35, false);
    }

    sec_gap(D) {
      const r = this.rng;
      this.seg(this.runupFor(r.range(12, 16)), r.range(0.12, 0.2));
      const km = -r.range(0.35, 0.45);
      this.seg(5, km);
      const lx = this.cur.x, ly = this.cur.y;
      const Hd = r.range(2.5, 3.5) + D * 1.5;
      // widest gap a sled at the minimum speed still clears without jumping (drag included, with margin)
      const [vx0, vy0] = this.launch(P.vmin, km);
      const pth = { x: lx, y: ly, vx: vx0, vy: vy0 };
      const dt = 1 / 240;
      while (pth.y < ly + Hd) {
        const sp = Math.hypot(pth.vx, pth.vy);
        pth.vx -= P.drag * sp * pth.vx * dt; pth.vy += (P.g - P.drag * sp * pth.vy) * dt;
        pth.x += pth.vx * dt; pth.y += pth.vy * dt;
      }
      const wMax = (pth.x - lx) * 0.9 - 0.8;
      const W = Math.min((3.0 + D * 3.5) * r.range(0.85, 1.1), wMax);
      const mL = r.range(0.55, 0.75);
      if (W < 2.2) { this.step(Hd); this.kink(mL); }
      else this.gap(W, Hd, mL);
      this.seg(r.range(18, 24), mL);
      this.seg(r.range(10, 14), r.range(0.3, 0.38));
      const [vx, vy] = this.launch(r.range(12.5, 15), km);
      this.starArc(lx, ly, vx, vy, 7, 2.0);
      this.clearAfter(lx, ly, km);
      return W < 2.2 ? 'cliff' : 'gap';
    }

    sec_cliff(D) {
      const r = this.rng;
      this.seg(r.range(10, 14), r.range(0.08, 0.18));
      if (r.chance(0.5)) this.seg(3, -0.12);
      const lx = this.cur.x, ly = this.cur.y, lm = this.cur.m;
      const Hd = r.range(3, 5) + D * 5;
      const mL = r.range(0.7, 0.95);
      this.step(Hd);
      this.kink(mL);
      this.seg(r.range(20, 26), mL);
      this.seg(r.range(12, 16), r.range(0.32, 0.4));
      const [vx, vy] = this.launch(r.range(12, 15), lm);
      this.starArc(lx, ly, vx, vy, 6, 2.2);
      this.clearAfter(lx, ly, lm);
    }

    sec_house(D, zone) {
      const r = this.rng;
      const town = zone.id === 'grend' || zone.id === 'by';
      const n = town ? r.int(2, 3) : r.int(1, 2);
      const x0 = this.cur.x;
      this.seg(r.range(7, 10), r.range(0.2, 0.3));
      this.present(x0 + 3, this.h(x0 + 3) - 1.05);
      if (r.chance(0.6)) this.present(x0 + 6.5, this.h(x0 + 6.5) - r.range(1.0, 2.6));
      for (let i = 0; i < n; i++) {
        if (i > 0) { this.seg(r.range(5, 9), r.range(0.24, 0.32)); if (r.chance(0.5)) this.presentMaybe(this.cur.x - 2, 1, false); }
        const rs = r.range(0.45, 0.55);
        this.seg(2.4, -rs);               // a snow drift against the wall
        const hx0 = this.cur.x, hyb = this.cur.y;
        const Lb = r.range(2.6, 3.4);
        this.seg(Lb, -rs, 'roof');
        const long = town && r.chance(0.35);
        let ridge0 = this.cur.x, ridge1 = this.cur.x;
        const yr = this.cur.y;
        if (long) { this.kink(0); this.seg(r.range(6, 11), 0, 'ridge'); ridge1 = this.cur.x; }
        const rf = r.range(0.5, 0.6);
        this.kink(rf);
        const Lf = r.range(3.2, 4.2);
        this.seg(Lf, rf, 'roof');
        const hx1 = this.cur.x, ye = this.cur.y;
        const wallH = r.range(2.4, 3.2);
        this.step(wallH, 'wall');
        const yg = this.cur.y;
        this.kink(r.range(0.36, 0.46));
        const style = zone.id === 'by' ? r.int(0, 5) : zone.id === 'grend' ? r.int(0, 5) : 6 + r.int(0, 1);
        const house = { x0: hx0, x1: hx1, xr0: ridge0, xr1: ridge1, yb: hyb, yr, ye, yg, style, long, id: this.nid++, seed: r.int(0, 1e6) };
        const cx = long ? ridge1 + 0.8 : ridge1 + r.range(1.0, 1.6);
        const roofY = yr + (cx - ridge1) * rf;
        const ch = { x: cx, top: roofY - (long ? 0.55 : 0.8), base: roofY, id: this.nid++, done: false, house: house.id };
        house.chimney = ch;
        this.houses.push(house);
        this.chimneys.push(ch);
        this.seg(r.range(8, 12), r.range(0.36, 0.44));
        this.clearAfter(ridge1, yr, long ? 0 : -rs);
      }
      this.seg(r.range(6, 9), r.range(0.3, 0.38));
    }

    sec_lake(D) {
      const r = this.rng;
      this.seg(r.range(12, 16), 0);
      const ix0 = this.cur.x;
      const L = r.range(22, 34);
      this.seg(L, 0, 'ice');
      this.starLine(ix0 + 4, ix0 + L - 4, 0.95, 2.2);
      if (r.chance(0.4)) this.present(ix0 + L * 0.5, this.cur.y - r.range(1.0, 2.6));
      const km = -r.range(0.28, 0.36);
      this.seg(4, km);
      const lx = this.cur.x, ly = this.cur.y;
      const mL = r.range(0.5, 0.66);
      this.kink(mL);
      this.seg(r.range(16, 20), mL);
      this.seg(r.range(10, 13), r.range(0.3, 0.38));
      this.clearAfter(lx, ly, km);
    }

    sec_fence(D, zone) {
      const r = this.rng;
      const mS = r.range(0.22, 0.32);
      this.seg(r.range(6, 9), mS);
      const garland = (zone.id === 'skog' || zone.id === 'by' || zone.id === 'grend') && r.chance(0.4) && !this.inIntro();
      const L = r.range(10, 18) + D * 6;
      const s0 = this.cur.x;
      this.seg(L + 10, mS);
      if (garland) {
        const hgt = r.range(2.3, 2.7);
        const xa = s0 + 4, xb = xa + Math.min(L, 12);
        const pts = [];
        for (let i = 0; i <= 8; i++) {
          const x = xa + ((xb - xa) * i) / 8, sag = Math.sin((i / 8) * Math.PI) * 0.35;
          pts.push([x, this.h(x) - hgt + sag]);
        }
        this.rails.push({ kind: 'garland', pts, x0: xa, x1: xb, mount: false, id: this.nid++ });
        this.posts.push({ x: xa, y: this.h(xa), kind: 'lamp', top: pts[0][1] }, { x: xb, y: this.h(xb), kind: 'lamp', top: pts[8][1] });
        this.starLine(xa - 5, xa - 1, 1.2, 1.6);
        this.starLine(xa + 1.5, xb - 1, 2.95, 1.8);
      } else {
        const xa = s0 + 2, xr = xa + 2.2, xb = xr + L;
        const hgt = 0.9;
        const pts = [[xa, this.h(xa)], [xr, this.h(xr) - hgt], [xb, this.h(xb) - hgt]];
        this.rails.push({ kind: 'fence', pts, x0: xa, x1: xb, mount: true, id: this.nid++ });
        this.starLine(xr + 1, xb - 1, hgt + 0.85, 2.0);
      }
      const rl = this.rails[this.rails.length - 1], re = rl.pts[rl.pts.length - 1];
      this.seg(r.range(6, 9), r.range(0.3, 0.38));
      this.clearAfter(re[0], re[1], mS);
    }

    sec_pile(D) {
      const r = this.rng;
      const m = r.range(0.2, 0.26);
      this.seg(r.range(6, 8), m);
      const n = r.int(2, 3);
      for (let i = 0; i < n; i++) {
        const L = r.range(14, 18);
        const x0 = this.cur.x;
        this.seg(L, m);
        const px = x0 + L * 0.4;
        this.piles.push({ x: px, w: 1.3, h: 0.75, y: this.h(px), id: this.nid++ });
        this.clearAfter(px, this.h(px) - 0.5, m, -10.5 + P.jump);
        if (i === 0 || r.chance(0.5)) {
          const [vx, vy] = this.launch(12, m);
          this.starArc(px + 0.6, this.h(px) - 0.4, vx, -10.5, 5, 2.2);
        }
      }
      this.seg(r.range(8, 11), r.range(0.3, 0.38));
    }

    sec_rocks(D) {
      const r = this.rng;
      const mS = r.range(0.25, 0.36);
      this.seg(r.range(8, 11), mS);
      const n = this.inIntro() ? 1 : r.int(1, 2 + Math.round(D));
      const s0 = this.cur.x;
      const total = 16 + n * 40;
      this.seg(total, mS);
      let p = Math.max(s0 + 14, this.clearUntil + 2);
      let placed = 0;
      while (p < s0 + total - 8 && placed < n) {
        const cluster = D > 0.35 && r.chance(0.3);
        const log = r.chance(0.3);
        const w = log ? 2.2 : r.range(1.0, 1.5);
        const hgt = log ? 0.48 : r.range(0.55, 0.8);
        this.addRock(log ? 'log' : 'rock', p, w, hgt);
        let end = p + w;
        if (cluster && !log) { const w2 = r.range(0.8, 1.1); this.addRock('rock', end + r.range(0.6, 1.4), w2, r.range(0.5, 0.65)); end = this.rocks[this.rocks.length - 1].x1; }
        // stars over the obstacle hint at the jump
        const mid = (p + end) / 2;
        this.star(mid, this.h(mid) - 2.1);
        if (r.chance(0.5)) { this.star(mid - 2.2, this.h(mid - 2.2) - 1.8); this.star(mid + 2.2, this.h(mid + 2.2) - 1.8); }
        placed++;
        p = end + r.range(36, 44);
      }
      this.clearUntil = Math.max(this.clearUntil, this.cur.x);
      this.seg(r.range(8, 11), r.range(0.3, 0.38));
    }
    addRock(kind, x0, w, hgt) {
      const xm = x0 + w / 2, base = Math.max(this.h(x0), this.h(x0 + w));
      const top = Math.min(this.h(x0), this.h(x0 + w)) - hgt;
      this.rocks.push({ kind, x0, x1: x0 + w, x: xm, top, h: hgt, base, id: this.nid++ });
    }

    // forget everything well behind the rider (keeps memory flat on long runs)
    prune(x) {
      const lim = x - 90;
      let i = 0;
      while (i < this.pieces.length - 2 && this.pieces[i].x1 < lim) i++;
      if (i > 0) this.pieces.splice(0, i);
      const keep = (arr, f) => { let k = 0; while (k < arr.length && f(arr[k]) < lim) k++; if (k) arr.splice(0, k); };
      keep(this.items, (o) => o.x); keep(this.rocks, (o) => o.x1); keep(this.piles, (o) => o.x); keep(this.rails, (o) => o.x1);
      keep(this.houses, (o) => o.x1); keep(this.chimneys, (o) => o.x); keep(this.cliffs, (o) => o.x); keep(this.gaps, (o) => o.x1); keep(this.posts, (o) => o.x);
    }
  }
  G.Terrain = Terrain;
})();
