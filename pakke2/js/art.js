'use strict';
/* Procedural pixel art: the painted playfield, structures, lamp inserts and sprites. Built once at start. */
(function () {
  const G = window.G;
  const C = (h, a) => G.C(h, a);

  const PAL = {
    wood0: '#1a0d07', wood1: '#2c160b', wood2: '#40220f', trim: '#c8a050',
    sky0: '#03040f', sky1: '#0a1030', sky2: '#16224e',
    mtnFar: '#1a2958', mtnFar2: '#22346a', snowcap: '#7d92c4', mtnNear: '#0f1a40', mtnNear2: '#15234f',
    gnd0: '#192b62', gnd1: '#22397a', gnd2: '#2d4a8e', gnd3: '#3d5c9e', spark: '#9fb4e0',
    out: '#06070f',
    metal0: '#3c4258', metal1: '#7f88a6', metal2: '#c6cee6', metal3: '#ffffff',
    red0: '#5a0c18', red1: '#9c1628', red2: '#d8243a', red3: '#ff6070',
    gold0: '#6a4410', gold1: '#b07a1c', gold2: '#f0b83a', gold3: '#ffe8a0',
    green0: '#0c3420', green1: '#17603a', green2: '#2a9a52', green3: '#7fe08a',
    blue0: '#0c1a50', blue1: '#1d3aa0', blue2: '#3a6ae0', blue3: '#9cc4ff',
    win: '#ffd36a', winDim: '#141a36', warm: '#ff9a2a',
    snow: '#e8f0ff', snow2: '#b6c6e8', snow3: '#7d92c4',
    log0: '#3a1c0c', log1: '#6a3a18', log2: '#8e5426',
    amber: '#ff8a1e',
  };
  G.PAL = PAL;

  // deterministic hash noise
  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    const xi = Math.floor(x / s), yi = Math.floor(y / s), fx = x / s - xi, fy = y / s - yi;
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  G.hash2 = hash;

  // ridge heights for the background mountains
  const ridgeFar = (x) => 128 + 10 * Math.sin(x * 0.045 + 0.7) + 6 * Math.sin(x * 0.12 + 2.1) + 3 * Math.sin(x * 0.31);
  const ridgeNear = (x) => 152 + 7 * Math.sin(x * 0.03 + 2.0) + 4 * Math.sin(x * 0.09 + 0.4);

  function playfieldPoly(T) {
    return [[8, 646], [8, 136], ...T.arc(128, 136, 120, 180, 360, 3).slice(1), [248, 646]];
  }

  function paintGround(p, T) {
    const c = {
      sky0: C(PAL.sky0), sky1: C(PAL.sky1), sky2: C(PAL.sky2),
      far: C(PAL.mtnFar), far2: C(PAL.mtnFar2), cap: C(PAL.snowcap), near: C(PAL.mtnNear), near2: C(PAL.mtnNear2),
      g0: C(PAL.gnd0), g1: C(PAL.gnd1), g2: C(PAL.gnd2), g3: C(PAL.gnd3), spark: C(PAL.spark), star: C('#d8e0ff'), star2: C('#6070a8'),
    };
    p.poly(playfieldPoly(T), (x, y) => {
      const rf = ridgeFar(x), rn = ridgeNear(x);
      if (y < rf) {
        // night sky
        const t = y / rf;
        const h = hash(x, y);
        if (h > 0.996) return c.star;
        if (h > 0.985 && y < 110) return c.star2;
        return t < 0.55 ? (t / 0.55 > G.BAYER[(y & 3) * 4 + (x & 3)] ? c.sky1 : c.sky0) : ((t - 0.55) / 0.45 > G.BAYER[(y & 3) * 4 + (x & 3)] ? c.sky2 : c.sky1);
      }
      if (y < rn) {
        if (y < rf + 2 + 2 * vnoise(x, 0, 6)) return c.cap;
        return vnoise(x, y, 5) > 0.62 ? c.far2 : c.far;
      }
      if (y < 172) return (y - rn) / 14 > G.BAYER[(y & 3) * 4 + (x & 3)] ? c.near2 : c.near;
      // snowy ground, darker far away, with drifts and sparkles
      const t = Math.min(1, (y - 172) / 430);
      const n = vnoise(x, y, 18) * 0.6 + vnoise(x, y, 7) * 0.4;
      const lv = t * 2 + (n - 0.5) * 1.1;
      const b = G.BAYER[(y & 3) * 4 + (x & 3)];
      if (hash(x, y) > 0.993) return c.spark;
      if (lv < 0.5) return lv * 2 > b ? c.g1 : c.g0;
      if (lv < 1.3) return (lv - 0.5) / 0.8 > b ? c.g2 : c.g1;
      return (lv - 1.3) / 0.7 > b ? c.g3 : c.g2;
    });
  }

  function paintCabinet(p) {
    const w0 = C(PAL.wood0), w1 = C(PAL.wood1), w2 = C(PAL.wood2);
    p.fill(0, 0, p.w, p.h, (x, y) => {
      const g = vnoise(x * 3, y * 0.25, 4) + hash(x, y >> 2) * 0.2;
      return g > 0.78 ? w2 : g > 0.45 ? w1 : w0;
    });
  }

  // background landmarks on the far ridge: a ski jump tower on the left, a cathedral on the right, a moon
  function paintLandmarks(p) {
    const dark = C('#0b1232'), dark2 = C('#141e48'), lit = C(PAL.win), snow = C(PAL.snow3);
    // moon
    p.disc(186, 52, 7, C('#e9e2b8'));
    p.disc(188, 50, 2, C('#c8c098'));
    p.disc(183, 55, 1.4, C('#c8c098'));
    p.ring(186, 52, 7, 8.5, C('#2a3470'));
    // ski jump hill far away (left): tower + in-run sloping down to the right
    p.rect(40, 96, 3, 30, dark2);
    p.rect(39, 94, 5, 3, dark2);
    for (let i = 0; i < 26; i++) p.rect(42 + i, 97 + i * 0.95, 2, 2, snow);
    p.set(41, 95, lit); p.set(41, 99, C(PAL.red2));
    // cathedral silhouette (right): nave, west towers, spire
    p.rect(150, 122, 30, 12, dark);
    p.rect(150, 114, 5, 20, dark); p.rect(158, 114, 5, 20, dark);
    p.poly([[149, 114], [152.5, 108], [156, 114]], dark); p.poly([[157, 114], [160.5, 108], [164, 114]], dark);
    p.rect(171, 112, 4, 10, dark); p.poly([[170, 112], [173, 96], [176, 112]], dark);
    p.poly([[163, 122], [171, 116], [180, 122]], dark);
    p.set(153, 118, lit); p.set(160, 118, lit); p.set(156, 126, lit); p.set(166, 126, lit); p.set(176, 126, lit);
    p.disc(156.5, 124, 1.6, C('#ffd36a'));
  }

  // houses: wharf-style row behind the centre targets; returns window lamp positions
  const HOUSES = [
    { x: 78, w: 15, h: 26, col: '#b02a2a', roof: '#4a1410' },
    { x: 93, w: 14, h: 31, col: '#d8962a', roof: '#5a3410' },
    { x: 107, w: 13, h: 27, col: '#e0dccc', roof: '#3a3030' },
    { x: 120, w: 15, h: 33, col: '#3f6fae', roof: '#1a2440' },
    { x: 135, w: 13, h: 28, col: '#c8b040', roof: '#4a3a10' },
    { x: 148, w: 15, h: 30, col: '#a83030', roof: '#401010' },
    { x: 163, w: 12, h: 24, col: '#e8e0c8', roof: '#3a3030' },
  ];
  const HOUSE_BASE = 206;
  function paintHouses(p) {
    const out = C(PAL.out), snow = C(PAL.snow), snow2 = C(PAL.snow2), dim = C(PAL.winDim), lit = C(PAL.win);
    const windows = [];
    for (const h of HOUSES) {
      const top = HOUSE_BASE - h.h, cx = h.x + h.w / 2;
      const body = C(h.col), shade = C(G.shadeHex(h.col, -0.35)), roof = C(h.roof);
      p.rect(h.x, top + 6, h.w, h.h - 6, body);
      // vertical boards
      for (let x = h.x + 1; x < h.x + h.w; x += 3) for (let y = top + 7; y < HOUSE_BASE; y++) if ((y + x) % 7 !== 0) p.set(x, y, shade);
      // gable roof with snow
      p.poly([[h.x - 1, top + 7], [cx, top - 1], [h.x + h.w + 1, top + 7]], roof);
      p.poly([[h.x - 1, top + 7], [cx, top - 1], [h.x + h.w + 1, top + 7], [h.x + h.w - 1, top + 7], [cx, top + 2], [h.x + 1, top + 7]], snow);
      p.line(h.x, top + 7, cx, top, snow2);
      // chimney
      p.rect(h.x + h.w - 4, top + 1, 2, 4, C('#5a2a1a')); p.rect(h.x + h.w - 5, top, 4, 1, snow);
      // windows: small ones dim, one big "present" window
      for (let wy = top + 10; wy < HOUSE_BASE - 4; wy += 6) for (let wx = h.x + 2; wx < h.x + h.w - 3; wx += 4) {
        if (hash(wx, wy) > 0.55) p.rect(wx, wy, 2, 3, hash(wy, wx) > 0.7 ? C('#c89a40') : dim);
      }
      const bw = { x: Math.round(cx - 2), y: top + 9, w: 4, h: 4 };
      p.rect(bw.x - 1, bw.y - 1, bw.w + 2, bw.h + 2, out);
      p.rect(bw.x, bw.y, bw.w, bw.h, dim);
      windows.push(bw);
      // snow at the foot
      for (let x = h.x; x < h.x + h.w; x++) if (hash(x, 3) > 0.3) p.set(x, HOUSE_BASE - 1, snow2);
    }
    void lit;
    return windows;
  }

  // a big town-square Christmas tree (NORDLYS letters hang on it as lamps)
  function paintTree(p) {
    const g0 = C(PAL.green0), g1 = C(PAL.green1), g2 = C(PAL.green2), trunk = C('#3a1c0c'), snow = C(PAL.snow2), out = C(PAL.out);
    const top = 338, base = 446, cx = 120;
    p.rect(cx - 3, base - 4, 6, 8, trunk);
    for (let y = top; y < base - 2; y++) {
      const k = (y - top) / (base - top);
      const tier = ((y - top) % 22) / 22;
      const half = 4 + k * 34 * (0.65 + tier * 0.45);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        const edge = Math.abs(x - cx) / half;
        const c = edge > 0.85 ? g0 : (x - cx) < -half * 0.2 ? g2 : g1;
        p.set(x, y, c);
        if (tier < 0.12 && hash(x, y) > 0.4) p.set(x, y, snow);
      }
    }
    p.outline(out, (v) => v === g0 || v === g1 || v === g2 || v === snow, false);
    // garland
    const gold = C(PAL.gold1);
    for (let i = 0; i < 4; i++) {
      const y0 = top + 18 + i * 24;
      for (let x = -20 - i * 6; x <= 20 + i * 6; x++) {
        const y = y0 + Math.round(x * 0.35 + 3 * Math.sin(x * 0.25));
        if (p.get(cx + x, y) === g1 || p.get(cx + x, y) === g2) p.set(cx + x, y, gold);
      }
    }
  }

  // the cabin block (saucer = its chimney)
  function paintCabin(p, T) {
    const wall = T.walls.find((w) => w.id === 'cabin');
    const pts = wall.pts.slice();
    const l0 = C(PAL.log0), l1 = C(PAL.log1), l2 = C(PAL.log2), roof = C(PAL.red1), roof2 = C(PAL.red0), snow = C(PAL.snow), snow2 = C(PAL.snow2);
    p.poly(pts.concat([[248, 306], [248, 191]]), (x, y) => {
      if (y < 214 - (x - 194) * 0.34 + 2) {
        // roof with snow on top
        const d = y - (204 - (x - 194) * 0.34);
        if (d < 3) return hash(x, y) > 0.2 ? snow : snow2;
        return (x + y) % 4 === 0 ? roof2 : roof;
      }
      // log wall
      const r = (y - 214) % 5;
      if (r === 0) return l0;
      return r === 2 && hash(x, y) > 0.6 ? l2 : l1;
    });
    // window (warm)
    p.rect(215, 236, 8, 7, C(PAL.out));
    p.rect(216, 237, 6, 5, C(PAL.win));
    p.rect(218, 237, 1, 5, C(PAL.log0)); p.rect(216, 239, 6, 1, C(PAL.log0));
    // a door towards the targets
    p.rect(222, 256, 6, 10, C(PAL.out)); p.rect(223, 257, 4, 9, C('#5a3018')); p.set(226, 262, C(PAL.gold2));
    // wreath
    p.ring(225, 252, 1.2, 2.8, C(PAL.green2)); p.set(225, 254, C(PAL.red2));
    // chimney bricks around the saucer hole
    const S = T.saucer;
    p.disc(S.x, S.y, 9, C('#4a1a12'));
    p.fill(S.x - 10, S.y - 10, S.x + 10, S.y + 10, (x, y) => {
      const d = Math.hypot(x + 0.5 - S.x, y + 0.5 - S.y);
      if (d > 9 || d < 6) return null;
      return ((x >> 1) + (y >> 1) * 3) % 3 === 0 ? C('#2a0c08') : C('#8a3424');
    });
    p.disc(S.x, S.y, 6, C('#05030a'));
    p.disc(S.x - 1, S.y - 1, 4, C('#000000'));
  }

  function paintBillboard(p) {
    // a dark stout advert on a brick wall
    const x = 162, y = 336, w = 62, h = 34;
    const brick = C('#3a1a16'), brick2 = C('#2a100c'), frame = C(PAL.gold1), dark = C('#0d0806'), gold = C(PAL.gold2), cream = C('#e8d8b0');
    p.fill(x - 3, y - 3, x + w + 3, y + h + 3, (i, j) => (((j >> 1) + ((i + ((j >> 1) & 1) * 2) >> 2)) % 4 === 0 ? brick2 : brick));
    p.rect(x - 1, y - 1, w + 2, h + 2, frame);
    p.rect(x, y, w, h, dark);
    p.text('MØRKETID', x + 3, y + 3, gold, false);
    p.text('IMPERIAL STOUT', x + 3, y + 13, cream, true);
    // a glass
    p.rect(x + 50, y + 20, 7, 11, C('#1a0a04')); p.rect(x + 50, y + 20, 7, 2, cream); p.rect(x + 51, y + 22, 1, 8, C('#4a2410'));
    p.text('11%', x + 3, y + 22, C(PAL.gold1), true);
    p.text('JUL', x + 3, y + 28, C(PAL.red2), true);
  }

  // tiny footballer in the snow
  function paintFootballer(p) {
    const x = 186, y = 446;
    const skin = C('#f0c090'), shirt = C('#d8243a'), shorts = C('#ffffff'), sock = C('#d8243a'), hair = C('#5a3010');
    p.set(x + 1, y, hair); p.set(x + 2, y, hair);
    p.set(x + 1, y + 1, skin); p.set(x + 2, y + 1, skin);
    p.rect(x, y + 2, 4, 3, shirt); p.set(x - 1, y + 3, skin); p.set(x + 4, y + 2, skin);
    p.rect(x + 1, y + 5, 3, 1, shorts);
    p.set(x + 1, y + 6, sock); p.set(x + 1, y + 7, C('#101010'));
    p.set(x + 3, y + 6, sock); p.set(x + 4, y + 6, C('#101010'));
    p.disc(x + 7, y + 7, 1.3, C('#ffffff'));
    // snowy goal
    const gx = 206, gy = 438;
    p.rect(gx, gy, 12, 1, C(PAL.snow)); p.rect(gx, gy, 1, 9, C(PAL.snow)); p.rect(gx + 11, gy, 1, 9, C(PAL.snow));
    for (let i = 1; i < 11; i += 2) for (let j = 2; j < 9; j += 2) p.set(gx + i, gy + j, C(PAL.snow3));
  }

  // ski-jump landing hill markings along the flight path, and small pines
  function paintHill(p, T) {
    const F = T.ramp.flight;
    const red = C(PAL.red2), blue = C(PAL.blue2), white = C(PAL.snow2);
    const marks = [[0.35, '90'], [0.55, 'K'], [0.72, ''], [0.86, 'HS']];
    for (const [u, lab] of marks) {
      const x = F.from[0] + (F.to[0] - F.from[0]) * u, y = F.from[1] + (F.to[1] - F.from[1]) * u;
      const col = lab === 'K' ? red : lab === 'HS' ? red : blue;
      // short line across the flight direction
      for (let k = -5; k <= 5; k++) p.set(Math.round(x + k * 0.55), Math.round(y + k * 0.83), col);
      if (lab) p.text(lab, Math.round(x + 4), Math.round(y - 3), white, true);
    }
    const pine = (x, y, s) => {
      const g = C(PAL.green0), sn = C(PAL.snow2);
      for (let j = 0; j < s; j++) { const hw = Math.floor(j / 2); for (let i = -hw; i <= hw; i++) p.set(x + i, y + j, (j % 3 === 0 && i < 0) ? sn : g); }
      p.set(x, y + s, C('#2a1408'));
    };
    pine(36, 180, 9); pine(44, 196, 8); pine(34, 222, 10); pine(42, 244, 7); pine(38, 286, 8);
    pine(170, 160, 8); pine(182, 176, 7); pine(212, 330, 0);
    pine(90, 236, 7); pine(150, 238, 8); pine(176, 300, 7); pine(98, 300, 6); pine(140, 296, 7);
  }

  function paintApron(p) {
    const y0 = 613;
    const m0 = C('#20242e'), m1 = C('#363c4c'), m2 = C('#5a6278'), edge = C('#9aa4c0'), red = C(PAL.red1);
    p.fill(8, y0, 232, 640, (x, y) => {
      if (y === y0) return edge;
      if (y === y0 + 1) return m2;
      return (x + y) % 2 ? m0 : m1;
    });
    // centre drain notch shading
    p.fill(100, y0, 140, y0 + 6, (x, y) => (y < y0 + 2 + Math.abs(x - 120) * 0.12 ? C('#000000') : null));
    // name plate
    p.rect(92, 622, 56, 14, C(PAL.out));
    p.rect(93, 623, 54, 12, red);
    p.text('NORDLYS', 99, 626, C(PAL.gold3));
    // instruction cards
    p.rect(14, 620, 62, 17, C('#e8e0c8'));
    p.text('SHOOT THE', 17, 622, C(PAL.red0), true);
    p.text('SKI JUMP!', 17, 629, C(PAL.blue1), true);
    p.rect(164, 620, 62, 17, C('#e8e0c8'));
    p.text('LIGHT THE', 167, 622, C(PAL.red0), true);
    p.text('NORDLYS', 167, 629, C(PAL.green1), true);
  }

  function drawWalls(p, T) {
    const out = C(PAL.out), m1 = C(PAL.metal1), m2 = C(PAL.metal2), m0 = C(PAL.metal0);
    for (const w of T.walls) {
      if (w.style === 'rail') {
        p.polyline(w.pts, 3.5, out);
        p.polyline(w.pts, 2.5, m1);
        p.polyline(w.pts, 1.2, m2);
      } else if (w.style === 'guide') {
        p.polyline(w.pts, 2.6, out);
        p.polyline(w.pts, 1.6, m1);
        p.polyline(w.pts, 0.7, m2);
      } else if (w.style === 'lane') {
        p.polyline(w.pts, 3, out);
        p.polyline(w.pts, 2, C('#e8e8f0'));
        p.disc(w.pts[0][0], w.pts[0][1] + 1, 2.2, C(PAL.red2));
      } else if (w.style === 'block' || w.style === 'rampbase' || w.style === 'cabin') {
        p.polyline(w.pts, 2.5, out);
        p.polyline(w.pts, 1.4, w.style === 'cabin' ? C(PAL.log0) : m0);
      }
    }
    // blocks filled
    const blk = T.walls.find((w) => w.id === 'lysBlock');
    p.poly(blk.pts, (x, y) => (y < 211 - Math.abs(x - 120) * 0.38 + 3 ? C(PAL.snow2) : C(PAL.log1)));
    const kb = T.walls.find((w) => w.id === 'kBlock');
    p.poly(kb.pts.concat([[8, 372]]), (x, y) => (hash(x, y) > 0.5 ? C('#4a5068') : C('#363a50')));
    // the ramp base shows as a dark slot
    const rb = T.walls.find((w) => w.id === 'rampBase');
    p.poly(rb.pts, C('#101428'));
  }

  function drawPosts(p, T) {
    for (const s of T.posts) {
      p.disc(s.x, s.y, s.r + 1, C(PAL.out));
      p.disc(s.x, s.y, s.r, C('#f0f0f8'));
      p.disc(s.x, s.y, Math.max(0.8, s.r - 1.6), C('#8a90a8'));
    }
  }

  // slingshot plastics with candy-cane stripes
  function drawSlings(p, T) {
    const red = C(PAL.red2), white = C('#f4f0f0'), out = C(PAL.out);
    for (const s of T.slings) {
      const tri = s.side < 0 ? [[42, 482], [42, 532], [66, 550]] : [[198, 482], [198, 532], [174, 550]];
      const inset = tri.map((q) => [q[0] + (s.side < 0 ? 2 : -2), q[1] + (q[1] === 482 ? 4 : q[1] === 550 ? -2 : 0)]);
      p.poly(tri, out);
      p.poly(inset, (x, y) => (((x * (s.side < 0 ? 1 : -1) + y) >> 2) % 2 ? red : white));
    }
  }

  function drawLanes(p, T) {
    // shooter lane floor and outline
    const lane = C('#0f1430');
    p.rect(234, 176, 12, 450, lane);
    for (let y = 180; y < 620; y += 12) p.rect(237, y, 6, 1, C('#1a2250'));
  }

  // ---------- lamps (inserts) ----------
  // kind: 'round' | 'arrow' | 'tri' | 'star' | 'rect' ; colour family; optional label
  const LAMPS = [
    { id: 'laneJ', x: 96, y: 60, kind: 'round', r: 3.5, col: 'gold', label: 'J', ly: 69 },
    { id: 'laneU', x: 120, y: 60, kind: 'round', r: 3.5, col: 'gold', label: 'U', ly: 69 },
    { id: 'laneL', x: 144, y: 60, kind: 'round', r: 3.5, col: 'gold', label: 'L', ly: 69 },
    // NORDLYS on the tree
    { id: 'n0', x: 112, y: 358, kind: 'round', r: 3.5, col: 'red', label: 'N', inner: true },
    { id: 'n1', x: 129, y: 368, kind: 'round', r: 3.5, col: 'gold', label: 'O', inner: true },
    { id: 'n2', x: 106, y: 381, kind: 'round', r: 3.5, col: 'blue', label: 'R', inner: true },
    { id: 'n3', x: 134, y: 393, kind: 'round', r: 3.5, col: 'green', label: 'D', inner: true },
    { id: 'n4', x: 102, y: 407, kind: 'round', r: 3.5, col: 'gold', label: 'L', inner: true },
    { id: 'n5', x: 126, y: 416, kind: 'round', r: 3.5, col: 'red', label: 'Y', inner: true },
    { id: 'n6', x: 145, y: 427, kind: 'round', r: 3.5, col: 'blue', label: 'S', inner: true },
    { id: 'star', x: 120, y: 333, kind: 'star', r: 6, col: 'gold' },
    // shots
    { id: 'rampArrow', x: 63, y: 318, kind: 'arrow', r: 6, col: 'blue', ang: -90, label: 'JUMP', lx: 63, ly: 327 },
    { id: 'jackpot', x: 63, y: 339, kind: 'rect', w: 31, h: 8, col: 'red', label: 'JACKPOT' },
    { id: 'orbitArrow', x: 18, y: 342, kind: 'arrow', r: 5, col: 'green', ang: -90 },
    { id: 'extraBall', x: 18, y: 356, kind: 'round', r: 3.5, col: 'red', label: 'EB', inner: true },
    { id: 'saucerArrow', x: 181, y: 262, kind: 'arrow', r: 6, col: 'gold', ang: -55, label: 'GAVE', lx: 170, ly: 270 },
    { id: 'drop1', x: 195, y: 283, kind: 'round', r: 2.5, col: 'red' },
    { id: 'drop2', x: 203, y: 294, kind: 'round', r: 2.5, col: 'gold' },
    { id: 'drop3', x: 211, y: 305, kind: 'round', r: 2.5, col: 'green' },
    { id: 'lysL', x: 106, y: 228, kind: 'round', r: 2.5, col: 'gold', label: 'L', ly: 233, lside: true },
    { id: 'lysY', x: 120, y: 228, kind: 'round', r: 2.5, col: 'gold', label: 'Y', ly: 233, lside: true },
    { id: 'lysS', x: 134, y: 228, kind: 'round', r: 2.5, col: 'gold', label: 'S', ly: 233, lside: true },
    { id: 'kTarget', x: 27, y: 392, kind: 'round', r: 2.5, col: 'green' },
    // bonus multipliers
    { id: 'x2', x: 96, y: 466, kind: 'round', r: 4, col: 'blue', label: '2', inner: true },
    { id: 'x3', x: 108, y: 470, kind: 'round', r: 4, col: 'blue', label: '3', inner: true },
    { id: 'x4', x: 120, y: 472, kind: 'round', r: 4, col: 'blue', label: '4', inner: true },
    { id: 'x5', x: 132, y: 470, kind: 'round', r: 4, col: 'blue', label: '5', inner: true },
    { id: 'x6', x: 144, y: 466, kind: 'round', r: 4, col: 'blue', label: '6', inner: true },
    { id: 'shootAgain', x: 120, y: 552, kind: 'rect', w: 47, h: 9, col: 'red', label: 'SHOOT AGAIN' },
    { id: 'kickback', x: 16, y: 548, kind: 'tri', r: 4, col: 'green', label: 'KICK', vertical: true, lx: 15, ly: 555 },
    { id: 'inL', x: 32, y: 492, kind: 'round', r: 2.5, col: 'blue' },
    { id: 'inR', x: 208, y: 492, kind: 'round', r: 2.5, col: 'blue' },
  ];
  const FAM = {
    red: ['#3a0a10', '#d8243a', '#ff8a96'],
    gold: ['#3a2808', '#f0b83a', '#fff0b0'],
    blue: ['#0c1440', '#3a7aff', '#b8d8ff'],
    green: ['#0a2a14', '#2ac85a', '#b0ffb8'],
    white: ['#30303a', '#e0e0f0', '#ffffff'],
  };

  function lampShape(L) {
    // returns fn(x,y) -> 0 outside, 1 body, 2 highlight
    const k = L.kind;
    if (k === 'round') return (x, y) => {
      const d = Math.hypot(x + 0.5 - L.x, y + 0.5 - L.y);
      if (d > L.r) return 0;
      return Math.hypot(x + 0.5 - (L.x - L.r * 0.35), y + 0.5 - (L.y - L.r * 0.35)) < L.r * 0.45 ? 2 : 1;
    };
    if (k === 'rect') return (x, y) => (Math.abs(x + 0.5 - L.x) <= L.w / 2 && Math.abs(y + 0.5 - L.y) <= L.h / 2 ? (y + 0.5 < L.y - L.h / 4 ? 2 : 1) : 0);
    if (k === 'arrow' || k === 'tri') {
      const a = ((L.ang == null ? -90 : L.ang) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      return (x, y) => {
        const dx = x + 0.5 - L.x, dy = y + 0.5 - L.y;
        const u = dx * ca + dy * sa, v = -dx * sa + dy * ca; // u along the arrow
        if (u > L.r || u < -L.r) return 0;
        const half = (L.r - u) * 0.62;
        if (Math.abs(v) > half) return 0;
        return v < 0 && u < L.r * 0.4 ? 2 : 1;
      };
    }
    if (k === 'star') return (x, y) => {
      const dx = x + 0.5 - L.x, dy = y + 0.5 - L.y;
      const a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
      const rr = L.r * (0.55 + 0.45 * Math.abs(Math.cos(a * 2.5)));
      return d <= rr ? (d < L.r * 0.35 ? 2 : 1) : 0;
    };
    return () => 0;
  }

  function lampBox(L) {
    const r = L.kind === 'rect' ? Math.max(L.w, L.h) / 2 + 1 : L.r + 1;
    return [Math.floor(L.x - r) - 1, Math.floor(L.y - r) - 1, Math.ceil(L.x + r) + 2, Math.ceil(L.y + r) + 2];
  }

  // draws the unlit insert into the art and makes a lit sprite for each lamp
  function buildLamps(p) {
    const lit = {};
    for (const L of LAMPS) {
      const fam = FAM[L.col];
      const sh = lampShape(L);
      const [x0, y0, x1, y1] = lampBox(L);
      // unlit into the playfield, with a dark rim
      const off = C(fam[0]), offHi = C(G.shadeHex(fam[0], 0.25)), rim = C(PAL.out);
      p.fill(x0, y0, x1, y1, (x, y) => {
        const v = sh(x, y);
        if (v) return v === 2 ? offHi : off;
        if (sh(x - 1, y) || sh(x + 1, y) || sh(x, y - 1) || sh(x, y + 1)) return rim;
        return null;
      });
      // lit sprite (with 1 px glow)
      const pad = 2;
      const sp = new G.Pix(x1 - x0 + pad * 2, y1 - y0 + pad * 2);
      const on = C(fam[1]), hi = C(fam[2]), glow = C(fam[1], 90);
      sp.fill(0, 0, sp.w, sp.h, (x, y) => {
        const gx = x + x0 - pad, gy = y + y0 - pad;
        const v = sh(gx, gy);
        if (v) return v === 2 ? hi : on;
        if (sh(gx - 1, gy) || sh(gx + 1, gy) || sh(gx, gy - 1) || sh(gx, gy + 1) || sh(gx - 2, gy) || sh(gx + 2, gy) || sh(gx, gy - 2) || sh(gx, gy + 2)) return glow;
        return null;
      });
      // labels: inside (dark on lit) or beside
      if (L.label && L.inner) {
        const tw = L.label.length * 4 - 1;
        sp.text(L.label, Math.round(L.x - tw / 2) - x0 + pad, Math.round(L.y - 2) - y0 + pad, C(PAL.out), true);
        p.text(L.label, Math.round(L.x - tw / 2), Math.round(L.y - 2), C(G.shadeHex(fam[1], -0.2)), true);
      } else if (L.label && L.kind === 'rect') {
        const tw = L.label.length * 4 - 1;
        sp.text(L.label, Math.round(L.x - tw / 2) - x0 + pad, Math.round(L.y - 2) - y0 + pad, C('#ffffff'), true);
        p.text(L.label, Math.round(L.x - tw / 2), Math.round(L.y - 2), C(G.shadeHex(fam[1], -0.4)), true);
      } else if (L.label) {
        const tw = L.label.length * 4 - 1;
        const lx = L.lx != null ? L.lx : L.x;
        if (L.vertical) { for (let i = 0; i < L.label.length; i++) p.text(L.label[i], lx - 1, L.ly + i * 6, C(PAL.snow2), true); }
        else p.text(L.label, Math.round(lx - tw / 2), L.ly, C(PAL.snow2), true);
      }
      lit[L.id] = { cv: sp.toCanvas(), x: x0 - pad, y: y0 - pad, L };
    }
    return lit;
  }

  // ---------- sprites ----------
  function makeBall() {
    const s = new G.Pix(11, 11);
    const cx = 5.5, cy = 5.5, R = 4.6;
    const shades = ['#2a2e3c', '#545a6e', '#8890a8', '#b8c0d4', '#e4e8f4', '#ffffff'].map((h) => C(h));
    s.fill(0, 0, 11, 11, (x, y) => {
      const dx = (x + 0.5 - cx) / R, dy = (y + 0.5 - cy) / R;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) return null;
      const nz = Math.sqrt(1 - d2);
      let l = -0.5 * dx - 0.62 * dy + 0.6 * nz; // light from upper left
      // environment band (reflected floor)
      if (dy > 0.25 && dy < 0.55) l -= 0.25;
      const k = G.clamp(Math.floor((l + 0.35) * 4), 0, 5);
      return shades[k];
    });
    s.set(3, 3, C('#ffffff')); s.set(4, 3, C('#ffffff')); s.set(3, 4, C('#ffffff'));
    s.outline(C('#05060c', 230), (v) => v >>> 24 === 255, false);
    return s.toCanvas();
  }

  function makeShadow() {
    const s = new G.Pix(11, 7);
    s.fill(0, 0, 11, 7, (x, y) => (((x + 0.5 - 5.5) / 5) ** 2 + ((y + 0.5 - 3.5) / 3) ** 2 <= 1 ? C('#000000', 110) : null));
    return s.toCanvas();
  }

  // flipper frames for both sides over the whole stroke
  function makeFlippers(T) {
    const frames = { L: [], R: [] };
    const f0 = T.flippers[0];
    const S = 88, c = S / 2;
    const steps = 48;
    const red = C(PAL.red2), red0 = C(PAL.red0), body = C('#f2f2f8'), body2 = C('#c4c8dc'), body3 = C('#8a90a8'), out = C(PAL.out), gold = C(PAL.gold2);
    for (const side of [1, -1]) {
      for (let i = 0; i <= steps; i++) {
        const a = T.flipUp + ((T.flipRest - T.flipUp) * i) / steps;
        const dx = side * Math.cos(a), dy = Math.sin(a);
        const p = new G.Pix(S, S);
        const L = f0.len, r1 = f0.r1, r2 = f0.r2;
        p.fill(0, 0, S, S, (x, y) => {
          const px = x + 0.5 - c, py = y + 0.5 - c;
          let t = (px * dx + py * dy) / L;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = px - dx * L * t, qy = py - dy * L * t;
          const R = r1 + (r2 - r1) * t;
          const d = Math.hypot(qx, qy);
          if (d > R + 0.2) return null;
          if (d > R - 1.3) return qy < 0 ? red : red0; // rubber
          const shade = -qy / R; // lit from above
          return shade > 0.35 ? body : shade > -0.25 ? body2 : body3;
        });
        p.outline(out, (v) => v >>> 24 === 255, false);
        p.disc(c, c, 1.6, gold);
        p.set(c, c, C('#7a5010'));
        frames[side > 0 ? 'L' : 'R'].push(p.toCanvas());
      }
    }
    frames.size = S; frames.steps = steps;
    return frames;
  }

  function makeBumper(col, lit) {
    const fam = { red: ['#5a0c18', '#b01a2c', '#e8404e', '#ffb0b8'], gold: ['#5a3a08', '#b07a1c', '#f0c040', '#fff4c0'], blue: ['#0c1a50', '#1d3aa0', '#4a7aff', '#c0dcff'] }[col];
    const s = new G.Pix(28, 28);
    const cx = 14, cy = 14, R = 11;
    const lv = (i) => C(fam[Math.min(3, i + (lit ? 1 : 0))]);
    // skirt ring (dark), bauble body with shading, gold cap at the top
    s.disc(cx, cy, R + 1.5, C(PAL.out));
    s.disc(cx, cy, R + 0.5, C(lit ? '#f0f0ff' : '#9098b0'));
    s.fill(0, 0, 28, 28, (x, y) => {
      const dx = (x + 0.5 - cx) / (R - 1.5), dy = (y + 0.5 - cy) / (R - 1.5);
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) return null;
      const nz = Math.sqrt(1 - d2);
      const l = -0.45 * dx - 0.55 * dy + 0.7 * nz;
      return lv(l > 0.85 ? 2 : l > 0.45 ? 1 : 0);
    });
    // star pattern band
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2;
      s.set(Math.round(cx + Math.cos(ang) * 6), Math.round(cy + Math.sin(ang) * 6), C(lit ? '#ffffff' : fam[3]));
    }
    s.disc(cx - 3, cy - 3, 1.8, C(lit ? '#ffffff' : fam[3]));
    // cap
    s.rect(cx - 2, cy - 2, 4, 4, C(PAL.gold1)); s.rect(cx - 1, cy - 1, 2, 2, C(PAL.gold3));
    return s.toCanvas();
  }

  // drop target ("present") sprite: a little wrapped box standing on the bank line
  function makePresent(d, colHex, ribbonHex, up) {
    const minx = Math.floor(Math.min(d.ax, d.bx)) - 5, miny = Math.floor(Math.min(d.ay, d.by)) - 5;
    const maxx = Math.ceil(Math.max(d.ax, d.bx)) + 5, maxy = Math.ceil(Math.max(d.ay, d.by)) + 5;
    const s = new G.Pix(maxx - minx, maxy - miny);
    const ux = d.dx / Math.sqrt(d.len2), uy = d.dy / Math.sqrt(d.len2);
    const nx = -uy, ny = ux; // towards the playfield? choose the one pointing left/down
    const sgn = nx < 0 ? 1 : -1;
    const fx = nx * sgn, fy = ny * sgn;
    const depth = up ? 4.5 : 1.2;
    const body = C(colHex), body2 = C(G.shadeHex(colHex, -0.35)), rib = C(ribbonHex), out = C(PAL.out);
    const L = Math.sqrt(d.len2);
    s.fill(0, 0, s.w, s.h, (x, y) => {
      const px = x + minx + 0.5 - d.ax, py = y + miny + 0.5 - d.ay;
      const u = px * ux + py * uy, v = px * fx + py * fy;
      if (u < -0.5 || u > L + 0.5 || v < -1.8 || v > depth) return null;
      if (!up) return out;
      if (Math.abs(u - L / 2) < 1 || Math.abs(v - depth / 2 + 0.6) < 0.6) return rib;
      return v < 1 ? body2 : body;
    });
    s.outline(out, (v) => v >>> 24 === 255, false);
    return { cv: s.toCanvas(), x: minx, y: miny };
  }

  function makeStandup(d, up) {
    const minx = Math.floor(Math.min(d.ax, d.bx)) - 3, miny = Math.floor(Math.min(d.ay, d.by)) - 3;
    const s = new G.Pix(Math.ceil(Math.abs(d.dx)) + 7, Math.ceil(Math.abs(d.dy)) + 7);
    s.capsule(d.ax - minx, d.ay - miny, d.bx - minx, d.by - miny, 2.2, C(PAL.out));
    s.capsule(d.ax - minx, d.ay - miny, d.bx - minx, d.by - miny, 1.4, C(up ? '#ffffff' : '#f0d040'));
    return { cv: s.toCanvas(), x: minx, y: miny };
  }

  G.art = {
    build() {
      const T = G.TABLE;
      const p = new G.Pix(256, 640);
      paintCabinet(p);
      paintGround(p, T);
      paintLandmarks(p);
      paintHill(p, T);
      const windows = paintHouses(p);
      paintTree(p);
      paintBillboard(p);
      paintFootballer(p);
      drawLanes(p, T);
      const lamps = buildLamps(p);
      paintCabin(p, T);
      drawSlings(p, T);
      drawWalls(p, T);
      drawPosts(p, T);
      this.table = p.toCanvas();
      // apron is a separate overlay (balls slide under it)
      const ap = new G.Pix(256, 640);
      paintApron(ap);
      this.apron = ap.toCanvas();
      this.lamps = lamps;
      this.windows = windows;
      this.ball = makeBall();
      this.shadow = makeShadow();
      this.flip = makeFlippers(T);
      this.bumper = {};
      for (const col of ['red', 'gold', 'blue']) this.bumper[col] = [makeBumper(col, false), makeBumper(col, true)];
      const w = new G.World(T);
      const pcols = [['#d8243a', '#ffe08a'], ['#2a9a52', '#d8243a'], ['#3a6ae0', '#f0f0ff']];
      this.presents = w.drops.map((d, i) => ({ up: makePresent(d, pcols[i][0], pcols[i][1], true), down: makePresent(d, pcols[i][0], pcols[i][1], false) }));
      this.standups = w.standups.map((d) => ({ up: makeStandup(d, true), hit: makeStandup(d, false) }));
    },
    LAMPS,
  };

  G.shadeHex = function (hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => G.clamp(Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f), 0, 255));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  };
})();
