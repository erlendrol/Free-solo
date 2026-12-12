'use strict';
/* Road builder (pure logic, runs in node too). A leg is a list of 4 m segments with curvature (1/m), height,
   lanes, surface, flags and roadside things; a Track is the legs of one trip joined end to end.
   Coordinates: z along the road (m), x across (m, + = right), y up (m). */
(function () {
  const G = (window.G = window.G || {});
  const SEG = (G.SEG = 4);
  const F = (G.SF = { TUNNEL: 1, BRIDGE: 2, PORTAL: 4, PORTAL_OUT: 8, FORK: 16, GANTRY: 32, STREET: 64, DIVIDED: 128, ONCOMING: 256, RAILS: 512, WIND: 1024, FINISH: 2048 });
  const SURF = (G.SURF = { wet: 0, slush: 1, snow: 2 });
  const GROUND = (G.GROUND = { snow: 0, field: 1, ice: 2, city: 3, river: 4 });
  G.LANE_W = 3.6;
  G.SHOULDER = 0.9;

  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  function biomeAt(def, t) {
    let b = def.seq[0][1];
    for (const [at, name] of def.seq) if (t >= at) b = name;
    return b;
  }

  G.legCache = {};
  G.buildLeg = function (id) {
    if (G.legCache[id]) return G.legCache[id];
    const def = G.LEGS[id];
    const rnd = G.RNG(hashStr('leg:' + id));
    const nMain = Math.round(def.len / SEG);
    const tail = def.finish ? 110 : 0;        // the street after the finish line, where the car rolls to a stop
    const n = nMain + tail;
    const L = {
      id, def, n, nMain, len: nMain * SEG,
      curve: new Float32Array(n), y: new Float32Array(n + 1), halfW: new Float32Array(n), lanes: new Uint8Array(n),
      opp: new Uint8Array(n), surf: new Uint8Array(n), gl: new Uint8Array(n), gr: new Uint8Array(n), flags: new Uint16Array(n),
      biome: new Array(n), lamps: new Float32Array(n), lampCol: new Array(n), fork: new Float32Array(n),
      sprites: new Array(n), places: [], lampZones: [], tunnels: [], forkS: -1,
    };
    // ---- biome per segment ----
    const forkLen = 70;   // segments after the split point (280 m)
    for (let i = 0; i < n; i++) {
      const t = Math.min(1, i / nMain);
      let bn = biomeAt(def, t);
      if (i >= nMain) bn = 'street';
      L.biome[i] = bn;
      const B = G.BIOMES[bn];
      L.lanes[i] = B.lanes; L.opp[i] = B.oncoming ? 1 : 0;
      L.surf[i] = SURF[B.surf];
      L.gl[i] = GROUND[B.gl]; L.gr[i] = GROUND[B.gr];
      let fl = 0;
      if (B.divided) fl |= F.DIVIDED;
      if (B.oncoming) fl |= F.ONCOMING;
      if (B.rails) fl |= F.RAILS;
      if (B.wind) fl |= F.WIND;
      if (B.street) fl |= F.STREET;
      L.flags[i] = fl;
      L.lamps[i] = B.lamps || 0; L.lampCol[i] = B.lampCol || 'sodium';
    }
    if (def.seq.some((s) => s[1] === 'fork')) L.forkS = nMain - forkLen;
    // ---- features: tunnels and bridges ----
    for (const f of def.feats) {
      if (f.t !== 'tunnel' && f.t !== 'bridge') continue;
      const s0 = Math.round((f.at * def.len) / SEG), s1 = Math.min(nMain - 1, s0 + Math.round(f.len / SEG));
      for (let i = s0; i < s1; i++) {
        if (f.t === 'tunnel') { L.flags[i] |= F.TUNNEL; L.lamps[i] = 16; L.lampCol[i] = 'tunnel'; L.surf[i] = SURF.wet; }
        else { L.flags[i] |= F.BRIDGE; L.gl[i] = GROUND.ice; L.gr[i] = GROUND.ice; if (!L.lamps[i]) { L.lamps[i] = 36; L.lampCol[i] = 'led'; } }
      }
      if (f.t === 'tunnel') { L.flags[s0] |= F.PORTAL; L.flags[s1 - 1] |= F.PORTAL_OUT; L.tunnels.push([s0, s1]); }
    }
    // ---- curves: sections of easing curves and straights ----
    let i = 0;
    const smoothKappa = new Float32Array(n);
    while (i < n) {
      const B = G.BIOMES[L.biome[i]];
      const len = Math.round((90 + rnd() * 260) / SEG);
      const kmax = B.curve;
      let k = 0;
      const r = rnd();
      if (kmax > 0 && r < 0.72) k = (rnd() < 0.5 ? -1 : 1) * kmax * (0.3 + 0.7 * Math.pow(rnd(), 0.8));
      for (let j = 0; j < len && i + j < n; j++) {
        const e = Math.sin(Math.PI * (j + 0.5) / len);   // ease in and out of every bend
        smoothKappa[i + j] = k * e;
      }
      i += len;
    }
    // limits: tunnels, bridges, the fork and the first/last stretch are gentle
    for (let s = 0; s < n; s++) {
      let lim = G.BIOMES[L.biome[s]].curve;
      if (L.flags[s] & (F.TUNNEL | F.BRIDGE)) lim = Math.min(lim, 1 / 1400);
      if (s < 30) lim = Math.min(lim, 1 / 3000);
      if (L.forkS >= 0 && s >= L.forkS - 120) lim = 0;
      if (s >= nMain - 10 && s < nMain + 20) lim = Math.min(lim, 1 / 2500);
      smoothKappa[s] = G.clamp(smoothKappa[s], -lim, lim);
    }
    // one more smoothing pass so limits never make kinks
    for (let s = 0; s < n; s++) {
      let a = 0, c = 0;
      for (let d = -6; d <= 6; d++) { const q = s + d; if (q >= 0 && q < n) { a += smoothKappa[q]; c++; } }
      L.curve[s] = a / c;
    }
    // the street: a gentle left, then a right into the row houses
    if (tail) for (let s = nMain; s < n; s++) L.curve[s] = s < nMain + 40 ? 0 : s < nMain + 60 ? 1 / 320 * Math.sin(Math.PI * (s - nMain - 40) / 20) : 0;
    // ---- hills: control points with a grade limit, cosine-blended ----
    const pts = [[0, 0]];
    let z = 0, h = 0;
    while (z < n * SEG) {
      const B = G.BIOMES[L.biome[Math.min(n - 1, Math.floor(z / SEG))]];
      const dz = 160 + rnd() * 320;
      const g = (rnd() * 2 - 1) * B.hill * 0.62;
      h += g * dz;
      h = G.clamp(h, -60, 120);
      z += dz;
      pts.push([z, h]);
    }
    let pi = 0;
    for (let s = 0; s <= n; s++) {
      const zz = s * SEG;
      while (pi < pts.length - 2 && pts[pi + 1][0] < zz) pi++;
      const [z0, h0] = pts[pi], [z1, h1] = pts[pi + 1];
      const t = G.clamp((zz - z0) / (z1 - z0), 0, 1);
      L.y[s] = h0 + (h1 - h0) * (1 - Math.cos(Math.PI * t)) / 2;
    }
    // flatten tunnels, bridges, the fork and the start/finish: blend towards a straight line over those stretches
    const flatten = (s0, s1, pad) => {
      const a = Math.max(0, s0 - pad), b = Math.min(n, s1 + pad);
      const ya = L.y[a], yb = L.y[b];
      for (let s = a; s <= b; s++) {
        const t = (s - a) / Math.max(1, b - a);
        const line = ya + (yb - ya) * t;
        const w = s < s0 ? G.smooth((s - a) / Math.max(1, s0 - a)) : s > s1 ? G.smooth((b - s) / Math.max(1, b - s1)) : 1;
        L.y[s] = L.y[s] * (1 - w) + line * w;
      }
    };
    for (const [s0, s1] of L.tunnels) flatten(s0, s1, 25);
    for (let s = 0; s < n; s++) if (L.flags[s] & F.BRIDGE) { let e = s; while (e < n && (L.flags[e] & F.BRIDGE)) e++; flatten(s, e, 30); s = e; }
    if (L.forkS >= 0) flatten(L.forkS - 120, nMain, 30);
    flatten(0, 20, 10);
    if (tail) flatten(nMain - 10, n, 20);
    // re-base heights so the leg starts at 0 (legs join end to end; the joint is smoothed by the Track)
    const y0 = L.y[0];
    for (let s = 0; s <= n; s++) L.y[s] -= y0;
    // ---- widths (lanes change smoothly) ----
    const target = new Float32Array(n);
    for (let s = 0; s < n; s++) target[s] = (L.lanes[s] + L.opp[s]) * G.LANE_W / 2 + G.SHOULDER;
    for (let s = 0; s < n; s++) {
      let a = 0, c = 0;
      for (let d = -12; d <= 12; d++) { const q = s + d; if (q >= 0 && q < n) { a += target[q]; c++; } }
      L.halfW[s] = a / c;
    }
    if (L.forkS >= 0) {
      for (let s = L.forkS; s < nMain; s++) {
        const t = (s - L.forkS) / forkLen;
        L.fork[s] = G.LANE_W + t * t * 38;          // each branch's centre is this far from the old centre line
        L.flags[s] |= F.FORK;
        L.halfW[s] = G.LANE_W + G.SHOULDER;         // each branch: two lanes
        L.lanes[s] = 2;
      }
    }
    // ---- lamp zones (joined runs of the same spacing) ----
    for (let s = 0; s < n;) {
      if (!L.lamps[s]) { s++; continue; }
      let e = s;
      while (e < n && L.lamps[e] === L.lamps[s] && L.lampCol[e] === L.lampCol[s]) e++;
      const tunnel = !!(L.flags[s] & F.TUNNEL);
      L.lampZones.push({ z0: s * SEG, z1: e * SEG, sp: L.lamps[s], col: L.lampCol[s], tunnel, divided: !!(L.flags[s] & F.DIVIDED), phase: s * SEG });
      s = e;
    }
    for (const p of def.places) L.places.push({ z: p[0] * def.len, name: p[1] });
    G.placeScenery(L, rnd);
    G.legCache[id] = L;
    return L;
  };

  // ---------------- roadside things ----------------
  // sprite entry: [kind, x (m, signed; left < 0), scale, extra]
  G.placeScenery = function (L, rnd) {
    const def = L.def, n = L.n;
    const add = (s, k, x, sc, ex) => { if (s < 0 || s >= n) return; (L.sprites[s] = L.sprites[s] || []).push([k, x, sc || 1, ex == null ? 0 : ex]); };
    const pick = (w) => { let tot = 0; for (const k in w) tot += w[k]; let r = rnd() * tot; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return null; };
    for (let s = 0; s < n; s++) {
      const B = G.BIOMES[L.biome[s]], fl = L.flags[s], hw = L.halfW[s];
      if (fl & F.TUNNEL) {
        if (s % 4 === 0) add(s, 'tlamp', 0, 1);
        if (s % 25 === 12) add(s, 'nisje', hw + 0.2, 1);
        continue;
      }
      if (fl & F.FORK) continue;
      const bridge = fl & F.BRIDGE;
      // snow poles (brøytestikker) along roads without rails; edge posts elsewhere
      if (!(fl & F.RAILS) && !(fl & F.STREET)) {
        const every = fl & F.WIND ? 6 : 10;
        if (s % every === 0) { add(s, 'stikk', -(hw + 0.9), 1, s); add(s, 'stikk', hw + 0.9, 1, s + 1); }
      } else if (s % 12 === 6 && !bridge && !(fl & F.STREET)) add(s, 'stolpe', hw + 0.8, 1);
      // lamps
      if (L.lamps[s] && (s * SEG) % L.lamps[s] < SEG) {
        if (fl & F.DIVIDED) add(s, 'lamp2', -(hw + 1.3), 1);
        else { add(s, 'lamp', hw + 1.6, 1); if (fl & F.STREET) add(s, 'lamp', -(hw + 1.6), 1); }
      }
      if (bridge) continue;
      // trees and things on each side
      for (const side of [-1, 1]) {
        const dens = side < 0 ? (B.treesL != null ? B.treesL : B.trees) : (B.treesR != null ? B.treesR : B.trees);
        const ground = side < 0 ? L.gl[s] : L.gr[s];
        const near = hw + (fl & F.RAILS ? 9 : 6);
        if (rnd() < dens * 0.9) add(s, rnd() < 0.82 ? 'gran' : 'gran2', side * (near + rnd() * 14), 0.8 + rnd() * 0.5);
        if (rnd() < dens * 0.7) add(s, rnd() < 0.5 ? 'gran' : 'gran3', side * (near + 12 + rnd() * 60), 0.9 + rnd() * 0.6);
        if (ground === GROUND.ice || ground === GROUND.river) continue;
        if (rnd() < 0.09) {
          const k = pick(B.extra);
          if (!k) continue;
          const x = side * (near + 6 + rnd() * 30);
          switch (k) {
            case 'farm': add(s, 'farmhouse', side * (near + 18 + rnd() * 40), 1); if (rnd() < 0.7) add(s + 3, 'laave', side * (near + 30 + rnd() * 40), 1); break;
            case 'laave': add(s, 'laave', side * (near + 16 + rnd() * 40), 1); break;
            case 'house': add(s, rnd() < 0.5 ? 'house' : 'house2', side * (near + 6 + rnd() * 14), 1); break;
            case 'shop': add(s, 'shop', side * (near + 6 + rnd() * 6), 1); break;
            case 'block': add(s, rnd() < 0.6 ? 'block' : 'block2', side * (near + 14 + rnd() * 40), 1); break;
            case 'office': add(s, 'office', side * (near + 20 + rnd() * 40), 1); break;
            case 'cabin': add(s, 'cabin', side * (near + 10 + rnd() * 30), 1); break;
            case 'birch': add(s, 'bjork', x, 0.8 + rnd() * 0.5); break;
            case 'brush': add(s, 'kratt', side * (hw + 4 + rnd() * 30), 0.7 + rnd() * 0.6); break;
            case 'rock': add(s, 'stein', side * (hw + 6 + rnd() * 40), 0.6 + rnd() * 0.9); break;
            case 'cairn': add(s, 'varde', side * (hw + 12 + rnd() * 20), 1); break;
            case 'cliff': add(s, 'berg', side * (hw + 10 + rnd() * 8), 1 + rnd() * 0.5); break;
            case 'fence': if (!(fl & F.RAILS)) for (let j = 0; j < 6; j++) add(s + j, 'gjerde', side * (hw + 5), 1); break;
            case 'viltgjerde': if (s % 2 === 0) add(s, 'vilt', side * (hw + 6.5), 1); break;
            case 'timber': add(s, 'tommer', side * (hw + 5 + rnd() * 6), 1); break;
            case 'hangar': add(s, 'hangar', side * (near + 60 + rnd() * 60), 1); break;
            case 'runwayLights': for (let j = 0; j < 5; j++) add(s, 'rwy', side * (near + 20 + j * 9), 1); break;
            case 'elg': if (side > 0) add(s, 'elgskilt', hw + 2.2, 1); break;
            case 'sign': if (side > 0) add(s, 'fartsskilt', hw + 2.0, 1); break;
            case 'billboard': add(s, 'board', side * (hw + 9 + rnd() * 8), 1, Math.floor(rnd() * 4)); break;
            case 'rekkehus': break;
            default: break;
          }
        }
      }
      // keep every sprite list ordered from the outside in (drawn far-to-near across the road)
    }
    // place names: a name sign before, a distance sign after
    const rest = (z) => L.def.km * (1 - z / L.len);
    L.places.forEach((p, k) => {
      const s = Math.round(p.z / SEG);
      if (k > 0 || p.z > 0) add(Math.max(2, s - 30), 'stedskilt', L.halfW[Math.max(2, s - 30)] + 2.4, 1, k);
      const sd = Math.min(n - 5, s + 25);
      if (!(L.flags[sd] & (F.TUNNEL | F.FORK))) add(sd, 'avstand', L.halfW[sd] + 2.6, 1, k);
    });
    // landmarks
    for (const f of def.feats) {
      if (f.t !== 'mark') continue;
      const s = Math.round((f.at * def.len) / SEG);
      if (f.id === 'moskus') { for (let j = 0; j < 4; j++) add(s + j * 3, 'moskus', f.side * (f.off + rnd() * 20), 0.9 + rnd() * 0.25, j & 1); }
      else add(s, f.id, f.side * f.off, 1);
    }
    // billboards with friendly faces on the motorway out of Oslo and the run into Trondheim
    if (L.id === 'oslo') { add(170, 'board', 15, 1, 0); add(560, 'board', -16, 1, 1); add(880, 'board', 15, 1, 2); add(1080, 'board', -15, 1, 3); }
    if (L.id === 'trondheim') { add(820, 'board', 14, 1, 3); add(1000, 'board', -15, 1, 0); }
    if (L.id === 'mjosa') add(400, 'board', 13, 1, 2);
    if (L.id === 'gudbrandsdal') add(300, 'board', 12, 1, 1);
    // tunnel portals: name boards and a lamp each side
    for (const [s0] of L.tunnels) { add(s0 - 30, 'tunnelskilt', L.halfW[s0] + 2.2, 1); }
    // the fork: two gantries with the choices, a crash cushion at the split
    if (L.forkS >= 0) {
      add(L.forkS - 110, 'gantry', 0, 1, 0);
      add(L.forkS - 40, 'gantry', 0, 1, 1);
      add(L.forkS, 'pute', 0, 1, 'g');
      for (let s = L.forkS + 6; s < L.nMain; s += 3) {
        const d = L.fork[s];
        if (d > 9) { add(s, 'gran', 0, 0.9 + rnd() * 0.4, 'g'); if (d > 16) add(s, 'gran', (rnd() - 0.5) * (d - 10), 1, 'g'); }
      }
      for (let s = L.forkS - 6; s < L.forkS; s += 3) add(s, 'chevron', 0, 0.8, 'g');
    }
    // the finish: checkpoint arch over the road at the end of every leg (the last one says HJEMME)
    add(L.nMain - 1, 'maal', 0, 1, def.finish ? 1 : 0);
    if (def.finish) {
      // the row houses along the street, ours (with the star in the window) where the car stops
      for (let s = L.nMain - 40; s < n - 8; s += 9) {
        add(s, 'rekkehus', -(L.halfW[s] + 9), 1, (s >> 3) & 3);
        add(s + 4, 'rekkehus', L.halfW[s] + 9, 1, ((s >> 3) + 2) & 3);
      }
      L.homeS = L.nMain + 52;
      add(L.homeS, 'hjem', L.halfW[L.homeS] + 8.5, 1);
    }
    for (let s = 0; s < n; s++) if (L.sprites[s]) L.sprites[s].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  };

  // ---------------- a trip: legs joined end to end ----------------
  // legIds: the legs in order. For a trip, the branch after the fork can be swapped (setRoute).
  G.Track = class {
    constructor(legIds) { this.setLegs(legIds); }
    setLegs(legIds) {
      this.legIds = legIds.slice();
      this.legs = legIds.map((id) => G.buildLeg(id));
      let n = 0;
      this.legStart = [];
      for (const L of this.legs) { this.legStart.push(n); n += L.nMain; }
      const last = this.legs[this.legs.length - 1];
      n += last.n - last.nMain;
      this.n = n;
      this.len = n * SEG;
      const T = this;
      T.curve = new Float32Array(n); T.y = new Float32Array(n + 1); T.halfW = new Float32Array(n); T.lanes = new Uint8Array(n);
      T.opp = new Uint8Array(n); T.surf = new Uint8Array(n); T.gl = new Uint8Array(n); T.gr = new Uint8Array(n);
      T.flags = new Uint16Array(n); T.fork = new Float32Array(n); T.sprites = new Array(n); T.legOf = new Uint8Array(n);
      T.lampZones = []; T.places = []; T.checkpoints = [];
      let base = 0, yb = 0;
      this.legs.forEach((L, k) => {
        const m = k === this.legs.length - 1 ? L.n : L.nMain;
        for (let s = 0; s < m; s++) {
          const d = base + s;
          T.curve[d] = L.curve[s]; T.y[d] = yb + L.y[s]; T.halfW[d] = L.halfW[s]; T.lanes[d] = L.lanes[s]; T.opp[d] = L.opp[s];
          T.surf[d] = L.surf[s]; T.gl[d] = L.gl[s]; T.gr[d] = L.gr[s]; T.flags[d] = L.flags[s]; T.fork[d] = L.fork[s];
          T.sprites[d] = L.sprites[s]; T.legOf[d] = k;
        }
        for (const z of L.lampZones) T.lampZones.push(Object.assign({}, z, { z0: z.z0 + base * SEG, z1: z.z1 + base * SEG, phase: z.phase + base * SEG }));
        for (const p of L.places) T.places.push({ z: p.z + base * SEG, name: p.name, leg: k });
        T.checkpoints.push((base + L.nMain) * SEG);
        if (L.forkS >= 0) T.forkS = (base + L.forkS) * SEG, T.forkEnd = (base + L.nMain) * SEG;
        if (L.homeS) T.homeZ = (base + L.homeS) * SEG;
        yb += L.y[L.nMain];
        base += L.nMain;
      });
      T.y[n] = T.y[n - 1];
      // smooth the height joints between legs
      for (let k = 1; k < this.legs.length; k++) {
        const j = this.legStart[k];
        for (let s = Math.max(0, j - 15); s <= Math.min(n, j + 15); s++) {
          let a = 0, c = 0;
          for (let d = -8; d <= 8; d++) { const q = s + d; if (q >= 0 && q <= n) { a += T.y[q]; c++; } }
          T.y[s] = a / c;
        }
      }
      if (this.forkS == null) this.forkS = -1;
    }
    seg(z) { return G.clamp(Math.floor(z / SEG), 0, this.n - 1); }
    yAt(z) {
      const f = z / SEG, i = G.clamp(Math.floor(f), 0, this.n - 1), t = G.clamp(f - i, 0, 1);
      return this.y[i] + (this.y[i + 1] - this.y[i]) * t;
    }
    gradeAt(z) { const i = this.seg(z); return (this.y[i + 1] - this.y[i]) / SEG; }
    // centre offset of the branch the car is on (only inside the fork) and the lane layout
    laneInfo(i) {
      const lanes = this.lanes[i], opp = this.opp[i];
      const tot = lanes + opp;
      return { lanes, opp, tot, first: -tot * G.LANE_W / 2 };   // lane j centre = first + (j + 0.5) * LANE_W
    }
    laneX(i, j) { const tot = this.lanes[i] + this.opp[i]; return -tot * G.LANE_W / 2 + (j + 0.5) * G.LANE_W; }
    legAt(z) { return this.legOf[this.seg(z)]; }
    placeAt(z) {
      let p = null;
      for (const q of this.places) if (q.z <= z) p = q;
      return p;
    }
  };
})();
