'use strict';
/* LEVELS (pure logic, runs in node): the play plane is the vertical slice z = 0 through a part of town. Every
   level is built from items (houses with the gable towards the camera, blocks with flat roofs, wharves on stilts,
   landmarks, terrain); each item adds convex collision polygons (counter-clockwise, outward edge normals) for the
   slice and keeps its numbers for world.js, which extrudes the same shapes in depth. Also: landing pads, cargo,
   delivery zones, water, the wind, and a height map the robot pilot plans with. */
(function () {
  const G = window.G;
  const COL = {
    red: [0.55, 0.15, 0.12], ochre: [0.78, 0.56, 0.2], white: [0.86, 0.84, 0.78], yellow: [0.86, 0.72, 0.38], green: [0.38, 0.5, 0.42],
    blue: [0.5, 0.64, 0.74], brown: [0.36, 0.24, 0.16], pink: [0.76, 0.52, 0.5], grey: [0.62, 0.6, 0.56], brick: [0.46, 0.2, 0.15],
    rose: [0.74, 0.5, 0.44], cream: [0.88, 0.8, 0.62], stone: [0.55, 0.55, 0.52], dark: [0.18, 0.17, 0.16], teal: [0.25, 0.45, 0.48],
  };
  // ribbon / beacon colours for the deliveries (a gift's colour = the colour of the flag on its house)
  const TAG = { red: [1, 0.22, 0.2], gold: [1, 0.78, 0.2], blue: [0.3, 0.6, 1], green: [0.25, 0.95, 0.45], white: [0.9, 0.95, 1], pink: [1, 0.4, 0.75] };
  G.COL = COL; G.TAG = TAG;

  // ---------- the builder ----------
  class Builder {
    constructor(def, o) {
      this.def = def;
      // race: the town only (KAPPFLYGING): no loads, delivery places or hidden stars
      this.race = !!(o && o.race);
      this.polys = []; this.items = []; this.pads = {}; this.zones = {}; this.cargo = {}; this.water = []; this.lights = [];
      this.stars = [];
    }
    poly(pts, tag, o) {
      // pts counter-clockwise; edge i runs from pts[i] to pts[i + 1], outward normal (dy, -dx)
      const n = pts.length, nx = [], ny = [], c = [];
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        nx.push(dy / l); ny.push(-dx / l); c.push((dy / l) * a[0] - (dx / l) * a[1]);
        x0 = Math.min(x0, a[0]); y0 = Math.min(y0, a[1]); x1 = Math.max(x1, a[0]); y1 = Math.max(y1, a[1]);
      }
      const P = Object.assign({ pts, nx, ny, c, x0, y0, x1, y1, tag: tag || 'solid', i: this.polys.length }, o || {});
      this.polys.push(P);
      return P;
    }
    rect(x0, y0, x1, y1, tag, o) { return this.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], tag, o); }
    item(o) { o.k = this.items.length; this.items.push(o); return o; }
    ground(pts, o) {
      o = o || {};
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; this.poly([[a[0], -90], [b[0], -90], [b[0], b[1]], [a[0], a[1]]], 'ground'); }
      return this.item({ t: 'ground', pts, street: o.street !== false, snow: o.snow == null ? 1 : o.snow, quay: !!o.quay });
    }
    groundY(x) {
      let best = -90;
      for (const P of this.polys) if (P.tag === 'ground' && x >= P.x0 && x <= P.x1) {
        const a = P.pts[3], b = P.pts[2];
        const y = a[1] + (b[1] - a[1]) * (b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]));
        best = Math.max(best, y);
      }
      return best;
    }
    waterAt(x0, x1, y) { this.water.push({ x0, x1, y }); return this.item({ t: 'water', x0, x1, y }); }
    chimneys(it, list, roofY) {
      it.chim = [];
      for (let c of list || []) {
        if (this.race && c.zone) c = Object.assign({}, c, { zone: null });
        const w = c.w || 1.4, cx = it.x + (c.at == null ? 0.7 : c.at) * it.w, ry = roofY(cx);
        const top = ry + (c.h == null ? 1.6 : c.h) + w * 0.25;
        this.rect(cx - w / 2, ry - 1.2, cx + w / 2, top, 'chimney');
        const ch = { x: cx, w, y0: ry - 1.2, top, zone: c.zone || null, tag: c.tag || null, smoke: c.zone ? false : c.smoke !== false };
        it.chim.push(ch);
        if (c.zone) this.zones[c.zone] = { id: c.zone, kind: 'chimney', x: cx, y: top, w: w - 0.25, tag: c.tag || 'red', item: it.k };
      }
    }
    // a wooden house, gable towards the camera. h = eave height above the base; pitch in degrees
    house(x, w, h, o) {
      o = o || {};
      const base = o.base == null ? this.groundY(x + w / 2) : o.base;
      const tp = Math.tan((o.pitch || 38) * Math.PI / 180), rh = (w / 2) * tp, xm = x + w / 2;
      const it = this.item({ t: 'house', x, w, h, base, rh, pitch: o.pitch || 38, col: COL[o.col || 'red'] || o.col, roof: o.roof || 'dark', depth: o.depth || Math.max(8, w * 1.15),
        lights: o.lights == null ? 0.65 : o.lights, xmas: o.xmas || null, flag: o.flag || null, sign: o.sign || null, seed: o.seed || 0, porch: !!o.porch });
      this.poly([[x, base - 1], [x + w, base - 1], [x + w, base + h], [xm, base + h + rh], [x, base + h]], 'house');
      this.chimneys(it, o.chim, (cx) => base + h + (w / 2 - Math.abs(cx - xm)) * tp);
      return it;
    }
    // a block of flats / brick building: flat roof (pads go there)
    block(x, w, h, o) {
      o = o || {};
      const base = o.base == null ? this.groundY(x + w / 2) : o.base;
      const it = this.item({ t: 'block', x, w, h, base, col: COL[o.col || 'grey'] || o.col, depth: o.depth || 14, floors: o.floors || Math.max(1, Math.round(h / 3.3)),
        lights: o.lights == null ? 0.6 : o.lights, xmas: o.xmas || null, sign: o.sign || null, seed: o.seed || 0, brick: !!o.brick, shop: o.shop !== false && !o.nobase });
      this.rect(x, base - 1, x + w, base + h, 'block');
      this.chimneys(it, o.chim, () => base + h);
      if (o.pad) this.pad(x + o.pad.a0, x + o.pad.a1, base + h, o.pad.id, Object.assign({ on: it.k }, o.pad));
      return it;
    }
    // a wharf on stilts over the river (Bakklandet): floor at base + stilt
    wharf(x, w, h, o) {
      o = o || {};
      const base = o.base == null ? -2 : o.base, st = o.stilt || 3.4, fl = base + st;
      const tp = Math.tan((o.pitch || 42) * Math.PI / 180), rh = (w / 2) * tp, xm = x + w / 2;
      const it = this.item({ t: 'wharf', x, w, h, base, fl, rh, pitch: o.pitch || 42, col: COL[o.col || 'red'] || o.col, depth: o.depth || 16, lights: o.lights == null ? 0.55 : o.lights,
        xmas: o.xmas || null, flag: o.flag || null, seed: o.seed || 0, hoist: o.hoist !== false });
      for (const sx of [x + 0.35, xm, x + w - 0.35]) this.rect(sx - 0.28, base - 2, sx + 0.28, fl + 0.2, 'stilt');
      this.poly([[x, fl], [x + w, fl], [x + w, fl + h], [xm, fl + h + rh], [x, fl + h]], 'house');
      this.chimneys(it, o.chim, (cx) => fl + h + (w / 2 - Math.abs(cx - xm)) * tp);
      return it;
    }
    // a landing pad (a deck with lanterns); o.poles: on legs down to the ground
    pad(x0, x1, y, id, o) {
      o = o || {};
      this.rect(x0, y - 0.05, x1, y + 0.35, 'pad', { pad: id });
      const P = { id, x0, x1, y: y + 0.35, x: (x0 + x1) / 2, fuel: !!o.fuel, home: !!o.home, on: o.on == null ? -1 : o.on };
      this.pads[id] = P;
      if (o.poles) { const g = this.groundY(P.x); for (const px of [x0 + 0.5, x1 - 0.5]) this.rect(px - 0.25, g - 0.5, px + 0.25, y - 0.05, 'stilt'); }
      this.item({ t: 'pad', id, x0, x1, y, fuel: P.fuel, home: P.home, poles: !!o.poles, ground: o.poles ? this.groundY(P.x) : y });
      return P;
    }
    // cargo resting on a surface at y (its bottom)
    load(id, kind, x, y, o) {
      o = o || {};
      if (this.race) return null;
      const S = G.SIM.CARGO[kind];
      this.cargo[id] = { id, kind, x, y: y + S.r, zone: o.zone || null, tag: o.tag || 'red' };
      return this.cargo[id];
    }
    // a place a cargo is to be set down (not a chimney): 'drop' = rest in the zone, 'top' = put on a point
    zone(id, kind, x, y, w, o) { const Z = Object.assign({ id, kind, x, y, w, tag: 'gold' }, o || {}); if (!this.race) this.zones[id] = Z; return Z; }
    spruce(x, h, o) {
      o = o || {};
      const base = o.base == null ? this.groundY(x) : o.base, w = h * 0.42;
      if (o.solid !== false) this.poly([[x - w / 2, base], [x + w / 2, base], [x, base + h]], 'tree');
      return this.item({ t: 'spruce', x, base, h, w, lights: !!o.lights, seed: o.seed || x });
    }
    lamp(x, o) { const base = (o && o.base != null) ? o.base : this.groundY(x); return this.item({ t: 'lamp', x, base }); }
    star(x, y) { if (!this.race) this.stars.push({ x, y, got: false }); }
  }

  // ---------- landmarks (each its own little builder) ----------
  const LM = {
    // the cathedral seen from the north: west front with towers, nave, central tower with spire, choir, octagon
    church(B, x, base) {
      const it = B.item({ t: 'church', x, base });
      B.rect(x, base - 1, x + 22, base + 30, 'stone');                       // west front
      B.rect(x + 1, base + 29, x + 5, base + 44, 'stone'); B.poly([[x + 1, base + 44], [x + 5, base + 44], [x + 3, base + 52]], 'stone');
      B.rect(x + 17, base + 29, x + 21, base + 44, 'stone'); B.poly([[x + 17, base + 44], [x + 21, base + 44], [x + 19, base + 52]], 'stone');
      B.rect(x + 22, base - 1, x + 72, base + 31, 'stone');                  // nave (ridge)
      B.rect(x + 72, base - 1, x + 90, base + 50, 'stone');                  // central tower
      B.poly([[x + 77, base + 49.8], [x + 85, base + 49.8], [x + 81, base + 92]], 'stone'); // spire
      B.rect(x + 90, base - 1, x + 114, base + 27, 'stone');                 // choir
      B.poly([[x + 114, base - 1], [x + 128, base - 1], [x + 128, base + 22], [x + 121, base + 33], [x + 114, base + 22]], 'stone'); // octagon
      it.w = 128; it.ledgeL = [x + 72, x + 77]; it.ledgeR = [x + 85, x + 90]; it.towerTop = base + 50;
      return it;
    },
    // the telecom tower on the hill: shaft, the drum with the restaurant, upper shaft, antenna mast
    tower(B, x, base) {
      const it = B.item({ t: 'tower', x, base, top: base + 124, drumY: base + 66, drumR: 9 });
      B.rect(x - 3.5, base - 1, x + 3.5, base + 66, 'stone');
      B.rect(x - 9, base + 66, x + 9, base + 74, 'stone');
      B.rect(x - 2.6, base + 74, x + 2.6, base + 92, 'stone');
      B.rect(x - 0.7, base + 92, x + 0.7, base + 124, 'mast');
      return it;
    },
    column(B, x, base) {
      B.rect(x - 2.6, base - 1, x + 2.6, base + 3.6, 'stone');
      B.rect(x - 0.95, base + 3.6, x + 0.95, base + 19.5, 'stone');
      B.rect(x - 0.7, base + 19.5, x + 0.7, base + 22.5, 'stone');
      return B.item({ t: 'column', x, base });
    },
    truck(B, x, base) { B.rect(x, base - 1, x + 15, base + 1.6, 'block'); B.rect(x + 15, base - 1, x + 19.5, base + 3.4, 'block'); return B.item({ t: 'truck', x, base }); },
    ship(B, x, base) {
      B.poly([[x + 4, base - 4], [x + 92, base - 4], [x + 100, base + 5], [x, base + 5]], 'ship');
      B.rect(x + 4, base + 5, x + 24, base + 14, 'ship');
      B.rect(x + 11, base + 14, x + 17, base + 19.5, 'ship');
      B.rect(x + 88.6, base + 5, x + 89.4, base + 21, 'mast');
      return B.item({ t: 'ship', x, base, deck: base + 5 });
    },
    crane(B, x, base, o) {
      o = o || {};
      const h = o.h || 32, j0 = o.j0 == null ? -34 : o.j0, j1 = o.j1 == null ? 12 : o.j1;
      B.rect(x - 2, base - 1, x + 2, base + h, 'mast');
      B.rect(x + j0, base + h, x + j1, base + h + 1.3, 'mast');
      B.rect(x - 2.5, base + h - 4, x + 2.5, base + h, 'mast');
      return B.item({ t: 'crane', x, base, h, j0, j1 });
    },
    // the Christmas tree on the square (a stand of solid layers)
    xtree(B, x, base, h) {
      const w = h * 0.55;
      B.rect(x - 0.5, base - 1, x + 0.5, base + 1.2, 'tree');
      B.poly([[x - w / 2, base + 1.2], [x + w / 2, base + 1.2], [x, base + h]], 'tree');
      return B.item({ t: 'xtree', x, base, h, w });
    },
    mast(B, x, base, h) { B.rect(x - 0.8, base - 1, x + 0.8, base + h, 'mast'); return B.item({ t: 'mast', x, base, h }); },
  };
  G.LM = LM;

  // ---------- the levels ----------
  // def: id, name, place, sky {aur, snow, fog, storm}, bg (background landmarks), bounds, fuel, wind {base, gust, hk},
  // par [gold, silver, bronze] seconds, build(B). Tasks: every cargo with a zone is delivered (any order), the pads
  // in visit[] are landed on in order, then the finish pad (the home pad unless finish is given).
  const LEVELS = [
    {
      id: 'provetur', name: KAL.t('PRØVETUREN', 'TEST FLIGHT'), place: 'Møllenberg', fuel: 70, par: [48, 70, 110],
      wind: { base: 0, gust: 0.4, hk: 0.01 }, sky: { aur: 0.9, snow: 0.5, fog: 1 }, bg: { cathedral: [220, -260], tower: [-120, -420] },
      bounds: [-40, 225, 62], visit: ['A', 'B'], teach: true,
      build(B) {
        B.ground([[-90, 0], [290, 0]]);
        B.block(0, 26, 12, { col: 'brick', brick: true, sign: 'verksted', pad: { a0: 5, a1: 19, id: 'home', fuel: true, home: true }, xmas: 'string', chim: [{ at: 0.9, h: 1.4 }] });
        B.house(32, 9, 7, { col: 'ochre', chim: [{ at: 0.7 }], xmas: 'star' });
        B.house(44, 10, 8, { col: 'red', pitch: 40, chim: [{ at: 0.3 }], xmas: 'candles' });
        B.block(58, 22, 10, { col: 'yellow', pad: { a0: 5, a1: 17, id: 'A' }, chim: [{ at: 0.08 }] });
        B.house(86, 9, 7, { col: 'white', chim: [{ at: 0.62 }], xmas: 'star' });
        B.house(98, 11, 8, { col: 'green', chim: [{ at: 0.35 }], xmas: 'string' });
        B.block(114, 24, 18, { col: 'rose', pad: { a0: 6, a1: 18, id: 'B' }, chim: [{ at: 0.06 }, { at: 0.94 }] });
        B.house(144, 10, 8, { col: 'blue', chim: [{ at: 0.66 }], xmas: 'candles' });
        B.house(158, 9, 7, { col: 'red', chim: [{ at: 0.3 }] });
        B.block(172, 22, 9, { col: 'grey', chim: [{ at: 0.5 }] });
        B.house(198, 10, 8, { col: 'ochre', chim: [{ at: 0.7 }], xmas: 'star' });
        for (const lx of [-20, 29, 55, 83, 111, 141, 169, 195, 222]) B.lamp(lx);
        B.spruce(-12, 7); B.spruce(214, 6);
        B.star(151, 31);
      },
    },
    {
      id: 'pipa', name: KAL.t('FØRSTE PAKKE', 'FIRST PARCEL'), place: 'Møllenberg', fuel: 70, par: [45, 65, 100],
      wind: { base: 0.3, gust: 0.6, hk: 0.01 }, sky: { aur: 1, snow: 0.6, fog: 1 }, bg: { cathedral: [180, -260], tower: [-100, -420] },
      bounds: [-40, 150, 60], teach: true,
      build(B) {
        B.ground([[-90, 0], [230, 0]]);
        B.block(0, 26, 12, { col: 'brick', brick: true, sign: 'verksted', pad: { a0: 3, a1: 17, id: 'home', fuel: true, home: true }, xmas: 'string' });
        B.load('g1', 'gift', 22, 12, { zone: 'z1', tag: 'red' });
        B.house(32, 9, 7, { col: 'ochre', chim: [{ at: 0.7 }], xmas: 'star' });
        B.house(44, 10, 8, { col: 'white', chim: [{ at: 0.3 }] });
        B.block(58, 18, 9, { col: 'grey', chim: [{ at: 0.2 }] });
        B.house(80, 12, 9, { col: 'red', pitch: 36, chim: [{ at: 0.68, zone: 'z1', tag: 'red', h: 1.4 }], flag: 'red', xmas: 'candles', porch: true });
        B.house(96, 9, 7, { col: 'blue', chim: [{ at: 0.4 }] });
        B.block(110, 20, 14, { col: 'yellow', chim: [{ at: 0.1 }, { at: 0.85 }] });
        B.house(134, 10, 8, { col: 'green', chim: [{ at: 0.6 }], xmas: 'string' });
        for (const lx of [-18, 29, 55, 77, 107, 131]) B.lamp(lx);
        B.spruce(-10, 6.5);
        B.star(120, 34);
      },
    },
    {
      id: 'bakklandet', name: KAL.t('BRYGGENE', 'THE WHARVES'), place: 'Bakklandet', fuel: 140, par: [95, 135, 200],
      wind: { base: -0.5, gust: 1.2, hk: 0.012 }, sky: { aur: 1.2, snow: 0.5, fog: 1 }, bg: { bridge: [10, -75], cathedral: [-60, -300] },
      bounds: [-55, 215, 70],
      build(B) {
        B.waterAt(-120, 330, -2);
        B.ground([[-130, 1.5], [6, 1.5], [7.5, -7]], { quay: true });
        B.ground([[196, -7], [197.5, 1.5], [330, 1.5]], { quay: true });
        B.block(-44, 18, 8, { col: 'red', pad: { a0: 2.5, a1: 15.5, id: 'home', fuel: true, home: true }, xmas: 'string', sign: 'naust' });
        B.load('g1', 'gift', -18, 1.5, { zone: 'z1', tag: 'red' });
        B.load('g2', 'gift', -12, 1.5, { zone: 'z2', tag: 'gold' });
        B.load('g3', 'gift', -6, 1.5, { zone: 'z3', tag: 'blue' });
        B.wharf(12, 10, 11, { col: 'white', chim: [{ at: 0.3 }] });
        B.wharf(24, 9, 13, { col: 'ochre', chim: [{ at: 0.65, zone: 'z2', tag: 'gold' }], flag: 'gold' });
        B.wharf(35, 11, 11, { col: 'red', chim: [{ at: 0.4 }], xmas: 'string' });
        B.wharf(49, 10, 14, { col: 'green', chim: [{ at: 0.7 }] });
        B.wharf(62, 9, 12, { col: 'white', chim: [{ at: 0.3 }], xmas: 'candles' });
        B.wharf(74, 12, 15, { col: 'ochre', chim: [{ at: 0.6 }] });
        B.wharf(90, 10, 12, { col: 'red', chim: [{ at: 0.35 }] });
        B.wharf(103, 9, 13, { col: 'blue', chim: [{ at: 0.6, zone: 'z3', tag: 'blue' }], flag: 'blue', xmas: 'star' });
        B.wharf(115, 11, 11, { col: 'white', chim: [{ at: 0.45 }] });
        B.wharf(129, 10, 14, { col: 'ochre', chim: [{ at: 0.3 }], xmas: 'string' });
        B.wharf(142, 9, 12, { col: 'green', chim: [{ at: 0.6 }] });
        B.wharf(154, 12, 13, { col: 'red', chim: [{ at: 0.66, zone: 'z1', tag: 'red' }], flag: 'red', xmas: 'candles' });
        B.wharf(169, 10, 11, { col: 'white', chim: [{ at: 0.4 }] });
        B.wharf(182, 10, 14, { col: 'ochre', chim: [{ at: 0.6 }] });
        B.block(202, 20, 11, { col: 'cream', chim: [{ at: 0.2 }], xmas: 'string', sign: 'kafe' });
        for (const lx of [-30, -2, 200, 226]) B.lamp(lx);
        B.star(97, 6.5);
      },
    },
    {
      id: 'juletreet', name: KAL.t('JULETREET', 'CHRISTMAS TREE'), place: 'Torvet', fuel: 150, par: [80, 115, 170],
      wind: { base: 0.6, gust: 1, hk: 0.012 }, sky: { aur: 0.8, snow: 0.7, fog: 1 }, bg: { cathedral: [120, -230], tower: [320, -500] },
      bounds: [-100, 260, 80],
      build(B) {
        B.ground([[-160, 0], [340, 0]]);
        B.block(-92, 30, 22, { col: 'yellow', pad: { a0: 8, a1: 22, id: 'home', fuel: true, home: true }, chim: [{ at: 0.1 }], xmas: 'string' });
        B.block(-60, 24, 16, { col: 'rose', chim: [{ at: 0.5 }] });
        B.block(-34, 18, 12, { col: 'grey', chim: [{ at: 0.3 }] });
        LM.truck(B, 2, 0);
        B.load('tree', 'tree', 8, 1.6, { zone: 'stand', tag: 'green' });
        B.block(28, 20, 14, { col: 'grey', chim: [{ at: 0.7 }] });
        B.block(50, 14, 19, { col: 'brick', brick: true, chim: [{ at: 0.5 }] });
        LM.column(B, 124, 0);
        B.rect(160.4, -1, 163.6, 0.6, 'block');
        B.zone('stand', 'drop', 162, 0.6, 3.4, { tag: 'green' });
        B.item({ t: 'stand', x: 162, base: 0 });
        B.block(192, 26, 20, { col: 'white', chim: [{ at: 0.25 }, { at: 0.8 }], xmas: 'string' });
        B.block(220, 22, 16, { col: 'yellow', chim: [{ at: 0.5 }] });
        B.block(244, 24, 24, { col: 'brick', brick: true });
        for (const lx of [70, 92, 150, 178]) B.lamp(lx);
        B.star(124, 31);
      },
    },
    {
      id: 'stjerna', name: KAL.t('STJERNA', 'THE STAR'), place: 'Torvet', fuel: 160, par: [95, 135, 200],
      wind: { base: -1, gust: 1.6, hk: 0.015 }, sky: { aur: 1.1, snow: 0.8, fog: 1 }, bg: { cathedral: [120, -230], tower: [320, -500] },
      bounds: [-100, 260, 80],
      build(B) {
        B.ground([[-160, 0], [340, 0]]);
        B.block(-92, 30, 22, { col: 'yellow', pad: { a0: 4, a1: 17, id: 'home', fuel: true, home: true }, chim: [{ at: 0.95 }], xmas: 'string' });
        B.load('star', 'star', -71, 22, { zone: 'top', tag: 'gold' });
        B.load('g1', 'gift', -66, 22, { zone: 'z1', tag: 'red' });
        B.load('g2', 'gift', -79, 22, { zone: 'z2', tag: 'blue' });
        B.block(-60, 24, 16, { col: 'rose', chim: [{ at: 0.5 }] });
        B.block(-34, 18, 12, { col: 'grey', chim: [{ at: 0.3 }] });
        B.block(28, 20, 14, { col: 'grey', chim: [{ at: 0.7, zone: 'z2', tag: 'blue' }], xmas: 'candles' });
        B.block(50, 14, 19, { col: 'brick', brick: true, chim: [{ at: 0.5 }] });
        LM.column(B, 124, 0);
        const t = LM.xtree(B, 162, 0, 17);
        B.zone('top', 'top', 162, 17, 1.2, { tag: 'gold', item: t.k });
        B.block(192, 26, 20, { col: 'white', chim: [{ at: 0.25, zone: 'z1', tag: 'red' }, { at: 0.8 }], xmas: 'string' });
        B.block(220, 22, 16, { col: 'yellow', chim: [{ at: 0.5 }] });
        B.block(244, 24, 24, { col: 'brick', brick: true });
        for (const lx of [8, 70, 92, 150, 178]) B.lamp(lx);
        B.star(56, 33);
      },
    },
    {
      id: 'domen', name: KAL.t('DOMEN', 'THE CATHEDRAL'), place: 'Nidarosdomen', fuel: 170, par: [100, 145, 215],
      wind: { base: -1, gust: 2, hk: 0.013 }, sky: { aur: 1.4, snow: 0.6, fog: 1 }, bg: { tower: [300, -520] },
      bounds: [-80, 290, 118],
      build(B) {
        B.ground([[-140, 0], [360, 0]]);
        B.block(-72, 26, 14, { col: 'grey', pad: { a0: 3, a1: 16, id: 'home', fuel: true, home: true }, chim: [{ at: 0.9 }] });
        B.load('g1', 'gift', -52.5, 14, { zone: 'z1', tag: 'gold' });
        B.load('g2', 'gift', -49, 14, { zone: 'z2', tag: 'red' });
        B.house(-38, 10, 7, { col: 'ochre', chim: [{ at: 0.6 }], xmas: 'star' });
        B.house(-24, 9, 6, { col: 'white', chim: [{ at: 0.4 }] });
        const c = LM.church(B, 30, 0);
        B.zone('z1', 'drop', c.x + 87.5, c.towerTop, 4, { tag: 'gold', item: c.k });
        B.block(176, 52, 13, { col: 'stone', chim: [{ at: 0.2 }, { at: 0.55, zone: 'z2', tag: 'red' }, { at: 0.86 }], nobase: true });
        B.house(236, 10, 7, { col: 'red', chim: [{ at: 0.6 }], xmas: 'candles' });
        B.house(250, 11, 8, { col: 'cream', chim: [{ at: 0.3 }] });
        for (const lx of [-8, 20, 170, 232]) B.lamp(lx);
        B.spruce(8, 9); B.spruce(165, 8);
        B.star(111, 97);
      },
    },
    {
      id: 'solsiden', name: KAL.t('KAIA', 'THE QUAY'), place: 'Solsiden', fuel: 170, par: [120, 170, 250],
      wind: { base: 1.2, gust: 1.6, hk: 0.015 }, sky: { aur: 1, snow: 0.5, fog: 1 }, bg: { cathedral: [-140, -330], tower: [160, -480] },
      bounds: [-100, 250, 80],
      build(B) {
        B.waterAt(-140, 380, -2);
        B.ground([[-160, 1.5], [-26, 1.5], [-24.5, -8]], { quay: true });
        B.ground([[192, -8], [193.5, 1.5], [380, 1.5]], { quay: true });
        B.block(-90, 32, 10, { col: 'brick', brick: true, base: 1.5, chim: [{ at: 0.9 }], xmas: 'string', sign: 'lager' });
        B.zone('z1', 'drop', -84, 11.5, 4, { tag: 'red' });
        B.zone('z2', 'drop', -76, 11.5, 4, { tag: 'gold' });
        B.zone('z3', 'drop', -68, 11.5, 4, { tag: 'blue' });
        B.block(-54, 22, 14, { col: 'ochre', base: 1.5, chim: [{ at: 0.3 }] });
        const s = LM.ship(B, 10, -2);
        B.load('c1', 'crate', 52, s.deck, { zone: 'z1', tag: 'red' });
        B.load('c2', 'crate', 64, s.deck, { zone: 'z2', tag: 'gold' });
        B.load('c3', 'crate', 76, s.deck, { zone: 'z3', tag: 'blue' });
        LM.crane(B, 160, 1.5, { h: 30, j0: -26, j1: 10 });
        LM.crane(B, 205, 1.5, { h: 34, j0: -30, j1: 9 });
        B.block(214, 28, 14, { col: 'yellow', base: 1.5, pad: { a0: 8, a1: 22, id: 'home', fuel: true, home: true }, chim: [{ at: 0.1 }], xmas: 'string' });
        B.block(244, 24, 20, { col: 'white', base: 1.5 });
        for (const lx of [-30, 198, 222]) B.lamp(lx, { base: 1.5 });
        B.star(-7, 3);
      },
    },
    {
      id: 'tyholt', name: KAL.t('TÅRNET', 'THE TOWER'), place: 'Tyholt', fuel: 260, par: [120, 170, 250],
      wind: { base: -0.6, gust: 1.6, hk: 0.012 }, sky: { aur: 1.5, snow: 0.6, fog: 0.9 }, bg: { cathedral: [-150, -300] },
      bounds: [-70, 320, 200],
      build(B) {
        B.ground([[-120, 0], [40, 0], [70, 4], [100, 13], [130, 24], [160, 35], [190, 44], [215, 48], [280, 48], [310, 44], [380, 36]]);
        B.block(-56, 24, 12, { col: 'yellow', pad: { a0: 5, a1: 18, id: 'home', fuel: true, home: true }, chim: [{ at: 0.9 }], xmas: 'string' });
        B.load('pot', 'pot', -36, 12, { zone: 'z1', tag: 'gold' });
        B.load('g1', 'gift', -32.5, 12, { zone: 'z2', tag: 'red' });
        B.house(-22, 10, 7, { col: 'red', chim: [{ at: 0.6 }] });
        B.house(-8, 9, 7, { col: 'white', chim: [{ at: 0.4 }], xmas: 'star' });
        B.house(8, 11, 8, { col: 'ochre', chim: [{ at: 0.7 }] });
        B.house(26, 10, 7, { col: 'green', chim: [{ at: 0.3 }] });
        B.house(52, 10, 7, { col: 'blue', chim: [{ at: 0.6 }], xmas: 'candles' });
        B.house(78, 11, 7, { col: 'red', chim: [{ at: 0.4 }] });
        B.block(106, 20, 10, { col: 'cream', pad: { a0: 4, a1: 16, id: 'R', fuel: true }, chim: [{ at: 0.93 }] });
        B.house(140, 10, 7, { col: 'white', chim: [{ at: 0.6 }] });
        B.house(168, 11, 7, { col: 'ochre', chim: [{ at: 0.3 }], xmas: 'string' });
        const t = LM.tower(B, 240, 48);
        B.zone('z1', 'drop', 240 + 6.2, t.drumY + 8, 4.6, { tag: 'gold', item: t.k });
        B.house(280, 12, 8, { col: 'red', chim: [{ at: 0.7, zone: 'z2', tag: 'red' }], flag: 'red', xmas: 'candles' });
        B.house(298, 10, 7, { col: 'green', chim: [{ at: 0.4 }] });
        for (const s of [120, 150, 196, 206, 222, 262, 318]) B.spruce(s, 7 + (s % 5));
        B.star(240, 150);
      },
    },
    {
      id: 'graakallen', name: KAL.t('FJELLET', 'THE MOUNTAIN'), place: 'Gråkallen', fuel: 260, par: [130, 185, 270],
      wind: { base: -1.8, gust: 2.6, hk: 0.008 }, sky: { aur: 0.5, snow: 2.2, fog: 2.2, storm: 1 }, bg: { city: true },
      bounds: [-50, 370, 175], finish: 'S',
      build(B) {
        const pts = [[-90, 0], [30, 2], [60, 10], [90, 22], [110, 30], [135, 36], [160, 46], [190, 58], [215, 70], [240, 78], [265, 90], [290, 104], [312, 112], [345, 114], [380, 110], [440, 104]];
        B.ground(pts, { street: false });
        B.block(-38, 22, 6, { col: 'brown', pad: { a0: 3, a1: 15, id: 'home', fuel: true, home: true }, chim: [{ at: 0.9 }], nobase: true, sign: 'hytte' });
        B.load('g1', 'gift', -20, 6, { zone: 'z1', tag: 'red' });
        B.load('g2', 'gift', -16.5, 6, { zone: 'z2', tag: 'blue' });
        B.house(112, 10, 4.5, { col: 'red', chim: [{ at: 0.3 }], pitch: 34 });
        B.pad(128, 140, B.groundY(134) + 3, 'R', { fuel: true, poles: true });
        B.house(214, 17, 6, { col: 'brown', pitch: 30, chim: [{ at: 0.75, zone: 'z1', tag: 'red' }], flag: 'red', xmas: 'string', sign: 'stua' });
        B.house(292, 9, 4, { col: 'red', pitch: 36, chim: [{ at: 0.4, zone: 'z2', tag: 'blue' }], flag: 'blue', xmas: 'candles' });
        B.pad(326, 340, 114, 'S', { fuel: false, poles: true });
        LM.mast(B, 360, 112, 60);
        for (const s of [12, 22, 44, 52, 70, 80, 98, 150, 158, 172, 180, 198, 206, 236, 250, 258, 272, 282, 306, 352, 372]) B.spruce(s, 7 + ((s * 7) % 6), { seed: s });
        B.star(150, 110);
      },
    },
    {
      id: 'midnatt', name: KAL.t('MIDNATT', 'MIDNIGHT'), place: KAL.t('Hele byen', 'The whole town'), fuel: 200, par: [190, 260, 380],
      wind: { base: -0.8, gust: 1.8, hk: 0.015 }, sky: { aur: 1.7, snow: 0.8, fog: 1 }, bg: { cathedral: [330, -210], tower: [560, -520], bridge: [175, -70] },
      bounds: [-40, 640, 90], finish: 'F', final: true,
      build(B) {
        B.ground([[-90, 0], [126, 0], [127.5, -7]]);
        B.waterAt(110, 240, -2);
        B.ground([[226, -7], [227.5, 1.5], [700, 1.5]], { quay: true });
        B.block(0, 26, 12, { col: 'brick', brick: true, sign: 'verksted', pad: { a0: 3, a1: 16, id: 'home', fuel: true, home: true }, xmas: 'string' });
        B.load('g1', 'gift', 18.5, 12, { zone: 'z1', tag: 'red' });
        B.load('g2', 'gift', 21.5, 12, { zone: 'z2', tag: 'gold' });
        B.load('g3', 'gift', 24.5, 12, { zone: 'z3', tag: 'green' });
        B.house(32, 9, 7, { col: 'ochre', chim: [{ at: 0.6 }], xmas: 'star' });
        B.house(46, 10, 8, { col: 'white', chim: [{ at: 0.3 }] });
        B.block(62, 18, 11, { col: 'grey', chim: [{ at: 0.2 }] });
        B.house(86, 11, 8, { col: 'red', chim: [{ at: 0.7, zone: 'z1', tag: 'red' }], flag: 'red', xmas: 'candles' });
        B.house(101, 9, 7, { col: 'blue', chim: [{ at: 0.4 }] });
        B.wharf(132, 10, 12, { col: 'white', chim: [{ at: 0.3 }] });
        B.wharf(145, 9, 13, { col: 'ochre', chim: [{ at: 0.6, zone: 'z2', tag: 'gold' }], flag: 'gold', xmas: 'string' });
        B.wharf(157, 11, 11, { col: 'red', chim: [{ at: 0.4 }] });
        B.wharf(171, 10, 14, { col: 'green', chim: [{ at: 0.7 }], xmas: 'candles' });
        B.wharf(184, 9, 12, { col: 'white', chim: [{ at: 0.3 }] });
        B.wharf(196, 12, 15, { col: 'ochre', chim: [{ at: 0.6 }] });
        B.wharf(211, 10, 12, { col: 'red', chim: [{ at: 0.35 }] });
        B.block(236, 24, 16, { col: 'cream', base: 1.5, pad: { a0: 5, a1: 18, id: 'R', fuel: true }, chim: [{ at: 0.92 }] });
        B.block(264, 20, 22, { col: 'rose', base: 1.5, chim: [{ at: 0.5 }] });
        B.block(288, 26, 18, { col: 'white', base: 1.5, chim: [{ at: 0.2 }, { at: 0.8 }], xmas: 'string' });
        B.block(318, 18, 25, { col: 'brick', brick: true, base: 1.5 });
        LM.column(B, 360, 1.5);
        LM.xtree(B, 392, 1.5, 17);
        B.block(414, 24, 20, { col: 'yellow', base: 1.5, chim: [{ at: 0.3 }] });
        B.block(442, 20, 15, { col: 'grey', base: 1.5, pad: { a0: 3, a1: 15, id: 'R2', fuel: true }, chim: [{ at: 0.9 }] });
        B.house(470, 10, 7, { col: 'green', base: 1.5, chim: [{ at: 0.6 }] });
        B.house(484, 11, 8, { col: 'ochre', base: 1.5, chim: [{ at: 0.3 }], xmas: 'star' });
        B.house(500, 9, 7, { col: 'white', base: 1.5, chim: [{ at: 0.7 }] });
        B.house(516, 10, 8, { col: 'blue', base: 1.5, chim: [{ at: 0.4 }] });
        B.house(560, 12, 7, { col: 'red', base: 1.5, pitch: 40, chim: [{ at: 0.7, zone: 'z3', tag: 'green' }], flag: 'green', xmas: 'candles', porch: true, lights: 1, sign: 'hjem' });
        B.spruce(578, 9, { lights: true });
        B.block(590, 22, 6, { col: 'brown', base: 1.5, pad: { a0: 4, a1: 18, id: 'F' }, nobase: true });
        for (const lx of [-10, 30, 59, 100, 232, 262, 352, 404, 464, 532, 552]) B.lamp(lx, { base: lx > 200 ? 1.5 : 0 });
        B.star(392, 40);
      },
    },
  ];

  // ---------- build a level: geometry, broadphase grid, height map, wind ----------
  const CELL = 8;
  function build(id, o) {
    const def = LEVELS.find((d) => d.id === id) || LEVELS[0];
    const B = new Builder(def, o);
    def.build(B);
    const W = {
      def, id: def.id, name: def.name, polys: B.polys, items: B.items, pads: B.pads, zones: B.zones, water: B.water, stars: B.stars,
      cargo: B.cargo, x0: def.bounds[0], x1: def.bounds[1], top: def.bounds[2], fuel: G.FUEL_OVERRIDE || def.fuel, par: def.par,
      visit: def.visit || [], finish: def.finish || 'home', home: 'home',
    };
    // broadphase: polygons by x cell
    W.gx0 = Math.floor((W.x0 - 200) / CELL); W.grid = [];
    const nc = Math.ceil((W.x1 + 200) / CELL) - W.gx0 + 1;
    for (let i = 0; i < nc; i++) W.grid.push([]);
    for (const P of W.polys) {
      const a = Math.max(0, Math.floor(P.x0 / CELL) - W.gx0), b = Math.min(nc - 1, Math.floor(P.x1 / CELL) - W.gx0);
      for (let i = a; i <= b; i++) W.grid[i].push(P);
    }
    W.cell = (x) => W.grid[G.clamp(Math.floor(x / CELL) - W.gx0, 0, nc - 1)];
    // height map (1 m): the highest solid at each x
    W.hx0 = Math.floor(W.x0 - 60); W.hmap = new Float32Array(Math.ceil(W.x1 + 60 - W.hx0));
    W.hmap.fill(-90);
    for (const P of W.polys) for (let x = Math.floor(P.x0); x <= Math.ceil(P.x1); x++) { const i = x - W.hx0; if (i >= 0 && i < W.hmap.length) W.hmap[i] = Math.max(W.hmap[i], P.y1); }
    W.topBetween = (xa, xb) => { let m = -90; const a = Math.floor(Math.min(xa, xb)) - W.hx0, b = Math.ceil(Math.max(xa, xb)) - W.hx0; for (let i = Math.max(0, a); i <= Math.min(W.hmap.length - 1, b); i++) m = Math.max(m, W.hmap[i]); return m; };
    // wind: base + slow gusts, stronger with height
    const wd = def.wind || { base: 0, gust: 0, hk: 0 };
    W.windAt = (x, y, t) => {
      const n = Math.sin(t * 0.37 + x * 0.011) * 0.55 + Math.sin(t * 0.83 + 1.7 + x * 0.004) * 0.3 + Math.sin(t * 2.1 + 0.4 - x * 0.02) * 0.15;
      return (wd.base + wd.gust * n) * (1 + Math.max(0, y) * wd.hk);
    };
    W.inWater = (x, y) => { for (const w of W.water) if (x > w.x0 && x < w.x1 && y < w.y) return true; return false; };
    W.waterY = (x) => { for (const w of W.water) if (x > w.x0 && x < w.x1) return w.y; return null; };
    // the start: resting on the home pad
    const hp = W.pads.home;
    W.start = { x: hp.x, y: hp.y + G.SIM.FOOT + 0.002 };
    return W;
  }
  G.LEVELS = { list: LEVELS, build, byId: (id) => LEVELS.find((d) => d.id === id), index: (id) => LEVELS.findIndex((d) => d.id === id) };
})();
