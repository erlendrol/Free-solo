'use strict';
/* MAPS — the eight nights around Trondheim. Each map is 24 x 15 tiles; coordinates are in tiles (x right, y down),
   a tile's centre is at (i + 0.5, j + 0.5). A map gives the roads the creatures walk (and the river the nix swims),
   where the flying riders come from, the storehouse (stabbur) at the end of every road, houses, water, forest,
   street lamps and landmarks, the moonlight (1 = full moon: everything can be seen) and the waves of the night.
   G.buildMap(id) turns that into what the game needs: road geometry, the build grid and the fixed lights. Pure logic. */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const G = (root.G = root.G || {});
  const say = (no, en) => (root.KAL && root.KAL.en ? en : no);
  const COLS = 24, ROWS = 15;
  G.COLS = COLS; G.ROWS = ROWS;
  // grid codes
  const FREE = 0, ROAD = 1, WATER = 2, HOUSE = 3, TREE = 4, STAB = 5, MARK = 6;
  G.CELL = { FREE, ROAD, WATER, HOUSE, TREE, STAB, MARK };

  // waves: 'kind count gap [pN] [dS]' groups separated by ';' — N = road index, S = delay in seconds from the wave start
  const W = (s, at) => ({ at: at || 30, g: s.split(';').map((t) => {
    const a = t.trim().split(/\s+/);
    const o = { kind: a[0], n: +a[1], gap: +a[2], p: 0, d: 0 };
    for (const x of a.slice(3)) { if (x[0] === 'p') o.p = +x.slice(1); if (x[0] === 'd') o.d = +x.slice(1); }
    return o;
  }) });

  G.MAPS = [
    {
      id: 'garden', n: 1, moon: 1, gold: 150, ground: '#dfe8f5', seed: 11, trees: 0.42,
      name: () => say('GÅRDEN', 'THE FARM'),
      sub: () => say('Fullmåne over Byneset. Tussene vil ha julekakene i stabburet.', 'Full moon over Byneset. The tusser want the Christmas cookies in the storehouse.'),
      roads: [[[-1, 3.5], [5.5, 3.5], [5.5, 10.5], [11.5, 10.5], [11.5, 4.5], [17.5, 4.5], [17.5, 11.5], [21.4, 11.5]]],
      stab: [21.9, 11.4],
      houses: [[18.6, 0.7, 4.4, 2.3, 'white'], [12.4, 0.6, 3.8, 2.6, 'barn'], [0.7, 10.8, 3, 2.2, 'red']],
      lamps: [],
      waves: [
        W('tusse 6 1.4', 0), W('tusse 9 1.0'), W('tusse 6 1.0; bukk 3 1.2 d4'), W('tusse 12 0.8'),
        W('bukk 7 0.9; tusse 6 0.9 d5'), W('tusse 16 0.55; bukk 6 0.8 d3'),
      ],
    },
    {
      id: 'bakklandet', n: 2, moon: 0.25, gold: 165, seed: 22, trees: 0.25,
      name: () => say('BAKKLANDET', 'BAKKLANDET'),
      sub: () => say('Natta er mørk. Nissene ser bare det som står i lys: sett opp lykter.', 'The night is dark. The nisses only see what stands in the light: put up lanterns.'),
      roads: [[[-1, 12.5], [3.5, 12.5], [3.5, 7.5], [13.5, 7.5], [13.5, 2.5], [19.5, 2.5], [19.5, 12.5], [21.4, 12.5]]],
      stab: [21.9, 12.4],
      water: [[[7.1, -1], [10.3, -1], [10.7, 4], [10.5, 8], [11.0, 12], [11.4, 16], [8.0, 16], [7.7, 12], [7.1, 8], [6.9, 4]]],
      bridges: [[6.4, 6.9, 5.2, 1.2]],
      houses: [[11.6, 9.3, 1.6, 2, 'yellow'], [11.6, 11.7, 1.6, 2, 'red'], [14.9, 9.1, 2, 1.8, 'white'], [14.9, 11.6, 2, 1.8, 'yellow'],
        [5.2, 0.4, 1.6, 2, 'red'], [5.2, 2.9, 1.6, 2, 'yellow'], [5.2, 9.5, 1.6, 2, 'red'], [15.5, 4.5, 2.2, 1.8, 'red']],
      lamps: [[5.6, 6.5], [12.2, 6.5], [20.6, 7.5]],
      waves: [
        W('tusse 8 1.1', 0), W('tusse 10 0.9'), W('bukk 6 1.0'), W('tusse 12 0.7; bukk 4 1 d6'),
        W('tusse 16 0.6'), W('bukk 10 0.7'), W('tusse 18 0.5; bukk 8 0.7 d4'),
      ],
    },
    {
      id: 'fort', n: 3, moon: 0.15, gold: 190, seed: 33, trees: 0.3,
      name: () => say('FESTNINGEN', 'THE FORTRESS'),
      sub: () => say('Trolla kommer ned fra åsen. Stål og kirkeklokker biter på dem.', 'The trolls come down from the hills. Steel and church bells hurt them.'),
      roads: [[[-1, 12.5], [5.5, 12.5], [5.5, 2.5], [18.5, 2.5], [18.5, 12.5], [21.4, 12.5]]],
      stab: [21.9, 12.4],
      marks: [{ kind: 'fort', x: 12, y: 7.6, r: 3.2, block: [[11, 6.6, 2, 1.8]] }],
      houses: [[0.6, 0.5, 3, 2, 'red'], [20.6, 0.5, 2.6, 2, 'yellow'], [0.6, 5.5, 2.4, 2, 'white']],
      lamps: [[12, 10.9], [6.6, 7.5], [17.4, 7.5]],
      waves: [
        W('tusse 10 0.9', 0), W('troll 1 1'), W('tusse 12 0.7; bukk 4 0.9 d5'), W('troll 3 3.5'), W('bukk 10 0.6'),
        W('tusse 14 0.6; troll 2 4 d4'), W('troll 4 3; tusse 10 0.7 d2'), W('troll 5 2.5; bukk 10 0.6 d6; tusse 14 0.5 d10', 34),
      ],
    },
    {
      id: 'river', n: 4, moon: 0.2, gold: 250, seed: 44, trees: 0.35,
      name: () => say('NIDELVA', 'THE RIVER'),
      sub: () => say('Nøkken svømmer opp elva under isen, rett mot stabburet.', 'The nix swims up the river under the ice, straight for the storehouse.'),
      roads: [[[-1, 2.5], [6.5, 2.5], [6.5, 13.5], [21.4, 13.5]],
        [[15.5, -1], [15.5, 3.5], [10.5, 6.5], [10.5, 10.5], [15.5, 11.4], [20.4, 11.6], [21.6, 12.7]]],
      water: [[[14.2, -1], [16.8, -1], [16.8, 3.9], [11.8, 6.9], [11.8, 9.6], [16.0, 10.3], [25, 10.3], [25, 12.8], [20.9, 12.8], [15.4, 12.6], [9.2, 11.4], [9.2, 6.0], [14.2, 3.1]]],
      waterRoad: [1],
      stab: [22.0, 13.4],
      houses: [[0.8, 8.6, 2.4, 2, 'white'], [18.3, 0.8, 3, 2, 'red'], [19.2, 5.2, 2.5, 2, 'yellow'], [11.8, 0.6, 2, 2, 'white']],
      lamps: [[7.6, 7.5], [12.5, 14.4]],
      waves: [
        W('tusse 12 0.8', 0), W('nokk 4 1.6 p1'), W('bukk 8 0.8; nokk 4 1.2 p1 d3'), W('troll 3 3'),
        W('tusse 16 0.6; nokk 6 1.0 p1 d4'), W('troll 4 3; bukk 8 0.7 d3'), W('nokk 10 0.8 p1; tusse 14 0.6 d2'),
        W('troll 6 2.5; nokk 8 0.9 p1 d4; bukk 10 0.6 d10', 34),
      ],
    },
    {
      id: 'fjord', n: 5, moon: 0.3, gold: 210, seed: 55, trees: 0.3,
      name: () => say('MUNKHOLMEN', 'MUNKHOLMEN'),
      sub: () => say('Draugene stiger opp av fjorden. Kulda rundt dem gjør nissene trege.', 'The draugs rise from the fjord. The cold around them makes the nisses slow.'),
      roads: [[[-1, 9.5], [3.5, 9.5], [3.5, 13.5], [15.5, 13.5], [15.5, 8.5], [21.4, 8.5]],
        [[6.5, -1], [6.5, 6.5], [11.5, 6.5], [11.5, 10.5], [15.5, 10.5], [15.5, 8.5], [21.4, 8.5]]],
      water: [[[-1, -1], [25, -1], [25, 4.7], [19, 4.3], [14, 4.5], [9, 4.1], [4, 4.4], [-1, 4.1]]],
      stab: [21.9, 8.4],
      marks: [{ kind: 'island', x: 12.5, y: 1.7, r: 1.4 }],
      houses: [[0.6, 5.6, 2.4, 2, 'red'], [8.3, 8.3, 2, 1.7, 'white'], [18.2, 11.2, 2.6, 2, 'yellow'], [18.8, 5.3, 2.4, 1.8, 'red'], [0.6, 11.3, 2, 1.8, 'yellow']],
      lamps: [[7.5, 5.4], [16.6, 9.6]],
      waves: [
        W('tusse 14 0.7', 0), W('draug 2 4 p1'), W('bukk 10 0.7; tusse 8 0.7 d4'), W('draug 4 3 p1; troll 2 4 d4'),
        W('tusse 18 0.5; bukk 6 0.8 d6'), W('troll 4 3; draug 4 3 p1 d4'), W('draug 6 2.5 p1; bukk 12 0.6 d2'),
        W('troll 6 2.5; draug 6 2.5 p1 d3; tusse 20 0.45 d8', 34),
      ],
    },
    {
      id: 'forest', n: 6, moon: 0.05, gold: 230, seed: 66, trees: 0.72,
      name: () => say('BYMARKA', 'THE WOODS'),
      sub: () => say('Huldra går i skogen og blåser ut lysene. I mørket ser du henne ikke.', 'The hulder walks in the woods and blows out the lights. In the dark you cannot see her.'),
      roads: [[[-1, 2.5], [7.5, 2.5], [7.5, 7.5], [13.5, 7.5], [13.5, 3.5], [19.5, 3.5], [19.5, 11.5], [21.4, 11.5]],
        [[-1, 12.5], [9.5, 12.5], [9.5, 7.5], [13.5, 7.5], [13.5, 3.5], [19.5, 3.5], [19.5, 11.5], [21.4, 11.5]]],
      water: [[[15.2, 8.6], [16.6, 7.9], [17.9, 8.6], [18.0, 10.4], [16.6, 11.2], [15.1, 10.5]]],
      stab: [21.9, 11.4],
      houses: [[2.6, 5.0, 2.2, 1.8, 'cabin'], [21.0, 0.6, 2.4, 2, 'cabin']],
      lamps: [[8.6, 7.5]],
      waves: [
        W('tusse 10 0.8 p0; tusse 10 0.8 p1 d3', 0), W('hulder 3 2.5 p0'), W('bukk 8 0.8 p1; troll 2 4 p0 d3'),
        W('hulder 5 2 p1; tusse 12 0.6 p0 d2'), W('troll 4 3 p0; troll 3 3 p1 d2'), W('hulder 6 1.6 p0; bukk 10 0.6 p1 d2'),
        W('tusse 24 0.4 p0; hulder 5 2 p1 d4'), W('troll 6 2.5 p1; hulder 6 1.8 p0 d3'),
        W('troll 6 2.5 p0; troll 6 2.5 p1 d2; hulder 8 1.4 p0 d8; bukk 12 0.5 p1 d6', 34),
      ],
    },
    {
      id: 'square', n: 7, moon: 0.2, gold: 250, seed: 77, trees: 0.1,
      name: () => say('TORVET', 'THE SQUARE'),
      sub: () => say('Oskoreia rir over byen. Bare snøballer og raketter når opp.', 'The wild ride sweeps over the town. Only snowballs and rockets reach that high.'),
      roads: [[[-1, 8.5], [5.5, 8.5], [5.5, 5.5], [9.5, 5.5], [9.5, 10.5], [11.5, 10.5], [11.5, 12.6]],
        [[11.5, -1], [11.5, 3.5], [15.5, 3.5], [15.5, 10.5], [11.5, 10.5], [11.5, 12.6]],
        [[25, 5.5], [19.5, 5.5], [19.5, 12.5], [13.5, 12.5], [12.2, 12.9]]],
      air: [[-1, -1], [25, -1], [-1, 4]],
      stab: [11.9, 13.4],
      marks: [{ kind: 'statue', x: 12, y: 7, r: 0.7 }],
      houses: [[0.5, 0.5, 3, 2.2, 'yellow'], [4, 0.5, 3, 2.2, 'red'], [7.6, 0.5, 2.6, 2.2, 'white'], [13.2, 0.5, 2.8, 1.8, 'red'], [17, 0.5, 3, 2.2, 'yellow'], [20.6, 0.5, 2.9, 2.2, 'white'],
        [0.5, 10, 2.6, 2, 'red'], [3.6, 10, 2.6, 2, 'white'], [0.5, 12.6, 2.6, 2, 'yellow'], [21, 8, 2.5, 2, 'red'], [21, 13, 2.5, 1.8, 'yellow'], [16.4, 13, 2.4, 1.8, 'white']],
      lamps: [[10.6, 6.5], [14.4, 6.5], [8.4, 11.6], [17.4, 4.6], [18.4, 9.5], [12.6, 2.2], [4.4, 6.5]],
      waves: [
        W('tusse 10 0.9 p0; tusse 8 0.9 p2 d3', 0), W('rider 3 2.0; tusse 8 0.8 p1 d2'), W('bukk 8 0.8 p1; troll 2 4 p0 d4'),
        W('rider 6 1.4; hulder 3 2.4 p2 d3'), W('troll 3 3.5 p1; draug 2 4 p0 d2; bukk 8 0.7 p2 d4'), W('rider 8 1.1; tusse 18 0.5 p0 d2'),
        W('troll 4 3 p2; hulder 5 1.8 p1 d3; rider 5 1.4 d6'), W('draug 4 3.2 p1; troll 4 3 p0 d2; bukk 12 0.55 p2 d4'),
        W('rider 12 0.9; troll 5 2.8 p1 d2; troll 5 2.8 p2 d3; hulder 6 1.6 p0 d6', 34),
      ],
    },
    {
      id: 'cathedral', n: 8, moon: 0.1, gold: 320, seed: 88, trees: 0.18,
      name: () => say('DOMEN', 'THE CATHEDRAL'),
      sub: () => say('Den mørkeste natta. Lussi rir foran oskoreia, og et trehodet troll kommer ned fra fjellet.', 'The darkest night. Lussi leads the wild ride, and a three-headed troll comes down from the mountain.'),
      roads: [[[-1, 7.5], [3.5, 7.5], [3.5, 12.5], [7.5, 12.5], [7.5, 8.5], [10.5, 8.5], [10.5, 12.5], [11.3, 13.0]],
        [[25, 7.5], [20.5, 7.5], [20.5, 12.5], [16.5, 12.5], [16.5, 8.5], [13.5, 8.5], [13.5, 12.5], [12.6, 13.0]]],
      air: [[-1, -1], [25, -1], [12, -1]],
      stab: [11.9, 13.4],
      marks: [{ kind: 'cathedral', x: 12, y: 2.4, block: [[7.6, 0.2, 8.8, 4.4]] }],
      houses: [[0.5, 0.6, 2.8, 2, 'white'], [20.7, 0.6, 2.8, 2, 'red'], [0.4, 12.9, 2.2, 1.8, 'yellow'], [21.4, 12.9, 2.2, 1.8, 'white']],
      graves: [[8.5, 6.2], [9.6, 6.5], [14.5, 6.4], [15.6, 6.1], [9.0, 10.6], [15.0, 10.6]],
      lamps: [[12, 5.3], [6.4, 9.6], [17.6, 9.6]],
      waves: [
        W('tusse 10 0.8 p0; bukk 5 1.0 p1 d4', 0), W('troll 2 4 p0; rider 4 1.5 d4; tusse 10 0.7 p1 d2'), W('hulder 4 2 p1; draug 3 3.5 p0 d3'),
        W('troll 4 3 p1; tusse 16 0.5 p0 d2'), W('giant 1 1 p0; troll 2 4 p1 d8', 34), W('rider 8 1.1; bukk 10 0.6 p0 d4'),
        W('draug 5 2.8 p1; hulder 6 1.6 p0 d3; troll 3 3.5 p0 d10'), W('troll 6 2.5 p0; troll 6 2.5 p1 d1; rider 8 1.1 d6'),
        W('giant 1 1 p1; hulder 8 1.4 p0 d4; draug 5 2.6 p0 d8', 36), W('lussi 1 1; rider 12 0.8 d3; troll 6 2.5 p0 d6; troll 6 2.5 p1 d8', 36),
      ],
    },
  ];
  G.MAP = {}; for (const m of G.MAPS) G.MAP[m.id] = m;

  // ---------- geometry ----------
  function makeRoad(pts, water) {
    const segs = [];
    let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
      segs.push({ x0, y0, x1, y1, len, ux: dx / len, uy: dy / len, s0: s });
      s += len;
    }
    return { pts, segs, len: s, water: !!water };
  }
  G.makeRoad = makeRoad;
  // where on a road a creature is: distance d along it, lane = sideways offset in tiles
  G.roadPos = function (r, d, lane, out) {
    const sg = r.segs;
    let k = 0;
    while (k < sg.length - 1 && d > sg[k].s0 + sg[k].len) k++;
    const g = sg[k], t = d - g.s0;
    out = out || {};
    out.x = g.x0 + g.ux * t - g.uy * lane;
    out.y = g.y0 + g.uy * t + g.ux * lane;
    out.ux = g.ux; out.uy = g.uy;
    return out;
  };
  function segDist(px, py, g) {
    let t = (px - g.x0) * g.ux + (py - g.y0) * g.uy;
    t = t < 0 ? 0 : t > g.len ? g.len : t;
    const x = g.x0 + g.ux * t - px, y = g.y0 + g.uy * t - py;
    return Math.sqrt(x * x + y * y);
  }
  G.roadDist = (r, x, y) => { let d = 1e9; for (const g of r.segs) d = Math.min(d, segDist(x, y, g)); return d; };
  function inPoly(x, y, P) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  G.inPoly = inPoly;
  const hash = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  const cache = {};
  G.buildMap = function (id) {
    if (cache[id]) return cache[id];
    const D = G.MAP[id];
    const M = { def: D, id, cols: COLS, rows: ROWS };
    M.roads = D.roads.map((p, i) => makeRoad(p, (D.waterRoad || []).indexOf(i) >= 0));
    M.stab = { x: D.stab[0], y: D.stab[1] };
    // the riders fly straight from where they come in to the storehouse
    M.air = (D.air || [[-1, -1], [25, -1]]).map((p) => makeRoad([p, D.stab], false));
    const grid = new Uint8Array(COLS * ROWS);
    const near = new Float32Array(COLS * ROWS);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const x = i + 0.5, y = j + 0.5, k = j * COLS + i;
      let d = 1e9;
      for (const r of M.roads) d = Math.min(d, G.roadDist(r, x, y));
      near[k] = d;
      let c = FREE;
      for (const P of D.water || []) if (inPoly(x, y, P)) c = WATER;
      if (d < 0.74 && c !== WATER) c = ROAD;
      if (d < 0.74) c = c === WATER ? WATER : ROAD;
      for (const b of D.bridges || []) if (x > b[0] && x < b[0] + b[2] && y > b[1] && y < b[1] + b[3] && d < 0.74) c = ROAD;
      for (const h of D.houses || []) if (x > h[0] && x < h[0] + h[2] && y > h[1] && y < h[1] + h[3]) c = HOUSE;
      for (const m of D.marks || []) {
        for (const b of m.block || []) if (x > b[0] && x < b[0] + b[2] && y > b[1] && y < b[1] + b[3]) c = MARK;
        if (m.kind === 'statue' && Math.abs(x - m.x) < 0.9 && Math.abs(y - m.y) < 0.9) c = MARK;
        if (m.kind === 'island' && (x - m.x) * (x - m.x) + (y - m.y) * (y - m.y) < m.r * m.r) c = WATER;
      }
      for (const g of D.graves || []) if (Math.abs(x - g[0]) < 0.5 && Math.abs(y - g[1]) < 0.5) c = MARK;
      if (Math.abs(x - M.stab.x) < 1.05 && Math.abs(y - M.stab.y) < 1.05) c = STAB;
      if (c === FREE && d > 1.9 && hash(i, j, D.seed) < D.trees) c = TREE;
      grid[k] = c;
    }
    M.grid = grid; M.near = near;
    M.cell = (i, j) => (i < 0 || j < 0 || i >= COLS || j >= ROWS ? MARK : grid[j * COLS + i]);
    M.canBuild = (i, j) => M.cell(i, j) === FREE;
    // fixed lights: street lamps, the storehouse lantern and a window glow in front of every house
    M.lights = [];
    for (const l of D.lamps || []) M.lights.push({ x: l[0], y: l[1], r: 1.55, kind: 'lamp' });
    M.lights.push({ x: M.stab.x - 0.9, y: M.stab.y + 0.2, r: 1.7, kind: 'stab' });
    for (const h of D.houses || []) if (h[4] !== 'barn') M.lights.push({ x: h[0] + h[2] / 2, y: h[1] + h[3] + 0.2, r: 1.05, kind: 'window' });
    if ((D.marks || []).some((m) => m.kind === 'cathedral')) M.lights.push({ x: 12, y: 5.0, r: 1.6, kind: 'window' });
    M.buildable = 0; for (const v of grid) if (v === FREE) M.buildable++;
    cache[id] = M;
    return M;
  };

  // ---------- the long night: endless waves on a map you have won ----------
  // kinds that belong on the map (by what the night brought), harder and harder
  G.endlessWave = function (M, k) {
    const D = M.def, kinds = new Set();
    for (const w of D.waves) for (const g of w.g) if (g.kind !== 'giant' && g.kind !== 'lussi') kinds.add(g.kind);
    const ks = [...kinds], nr = M.roads.length;
    const g = [];
    const pick = (i) => ks[(k * 7 + i * 3) % ks.length];
    const groups = 1 + Math.min(3, Math.floor(k / 3));
    for (let i = 0; i < groups; i++) {
      const kind = pick(i);
      const big = kind === 'troll' || kind === 'draug';
      const n = Math.round((big ? 2 : 6) + k * (big ? 0.45 : 1.1));
      let p = (k + i) % nr;
      if (kind === 'nokk') p = Math.max(0, (D.waterRoad || [0])[0]);
      else if (M.roads[p].water) p = (p + 1) % nr;
      g.push({ kind, n, gap: big ? 2.6 : 0.7, p, d: i * 3 });
    }
    if (k > 0 && k % 10 === 0) g.push({ kind: D.n >= 7 && k % 20 === 0 ? 'lussi' : 'giant', n: 1, gap: 1, p: 0, d: 4 });
    return { at: 30, g };
  };
})();
