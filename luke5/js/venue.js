'use strict';
/* VENUE — builds the whole night-time ski-jump arena for a hill, procedurally, from its profile:
   terrain (the hill sits in a valley side, forest around), the prepared hill snow (its own shader), the inrun bridge
   on pillars with the start tower and gates, the take-off table, judges' tower, coaches' stand, floodlight masts
   (their light is baked into every vertex; beams and glows are additive meshes), the outrun stadium with stands,
   fans, flags, LED boards and a big screen, distance boards, mountains, the town in the valley, sky, stars, aurora.
   Axes: x downhill, y up, z to the jumper's right (the TV wire-cam is on +z, so the flight goes left to right).
   Everything is merged into a handful of static meshes (few draw calls). Q = quality knobs. */
(function () {
  const G = window.G;
  const V3 = G.v3;
  const TAU = Math.PI * 2;

  const COL = {
    snow: [0.9, 0.93, 0.98, 0], snowDim: [0.8, 0.84, 0.9, 0], concrete: [0.55, 0.56, 0.58, 0], concreteD: [0.36, 0.37, 0.4, 0],
    steel: [0.42, 0.45, 0.5, 0], steelD: [0.22, 0.24, 0.28, 0], wood: [0.45, 0.3, 0.18, 0], red: [0.72, 0.1, 0.1, 0], blue: [0.1, 0.24, 0.6, 0],
    glass: [1.0, 0.78, 0.45, 0.55], glassDim: [0.25, 0.3, 0.4, 0.05], lampOn: [1.0, 0.96, 0.85, 1.0], spruce: [0.08, 0.16, 0.12, 0], spruceSnow: [0.72, 0.78, 0.84, 0],
    trunk: [0.2, 0.13, 0.08, 0], dark: [0.07, 0.08, 0.1, 0], ice: [0.62, 0.72, 0.86, 0], seat: [0.2, 0.28, 0.5, 0], tent: [0.82, 0.18, 0.16, 0.0], white: [0.95, 0.95, 0.95, 0],
    warn: [1.0, 0.12, 0.08, 1.0], led: [0.1, 0.1, 0.12, 0],
  };
  G.VCOL = COL;

  class Venue {
    static get CUT() { return 0.7; }
    constructor(H, Q) {
      this.H = H; this.Q = Q || { trees: 1, crowd: 1, terrain: 1, beams: 1 };
      this.rng = G.RNG(4242 + H.K);
      const I = H.I;
      this.topS = I.top; this.top = H.inrun(I.top);
      // the track's height over x (uphill of the edge), for the ground under it
      this.deck = [];
      for (let s = 0; s <= I.top + 0.01; s += 0.5) { const P = H.inrun(Math.min(s, I.top)); this.deck.push([P.x, P.y]); }
      this.outEndX = H.endX;
      this.cx = H.kX * 0.8;   // the venue's centre (fog glow)
      this.lights = []; this.beams = []; this.glows = []; this.signQuads = [];
      this.buildLights();
      this.bake = this.makeBaker();
    }
    // ---------- terrain height ----------
    hw(x) { return x >= 0 ? this.H.halfWidth(x) : 2.3; }
    // the track's height at x (x <= 0; clamped to the edge and the top)
    deckY(x) {
      const D = this.deck;
      let lo = 0, hi = D.length - 1;
      if (x >= D[0][0]) return D[0][1];
      if (x <= D[hi][0]) return D[hi][1];
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (D[m][0] > x) lo = m; else hi = m; }
      return D[lo][1] + (D[hi][1] - D[lo][1]) * (x - D[lo][0]) / (D[hi][0] - D[lo][0]);
    }
    // the hillside under the inrun. The natural slope is steeper than the lower inrun and gentler than the upper: up
    // high the track is a bridge on pillars, lower down it lies in a cut, with the snow CUT m below the track (the
    // natural slope alone would bury the track from the table to a third of the way up)
    hillside(x) {
      const H = this.H;
      const nat = H.groundY(0) - x * Math.tan(27 * Math.PI / 180) - (x < this.top.x - 20 ? (this.top.x - 20 - x) * 0.25 : 0);
      return x < 0 && x > this.top.x ? Math.min(nat, this.deckY(x) - Venue.CUT) : nat;
    }
    baseY(x) {
      const H = this.H;
      if (x >= 0) return x <= H.endX ? H.groundY(x) : H.groundY(H.endX) + Math.sin((x - H.endX) * 0.004) * 6 - Math.min(40, (x - H.endX) * 0.05);
      return this.hillside(x);
    }
    terrainY(x, z) {
      const H = this.H;
      const az = Math.abs(z);
      const cw = this.hw(x) + 1.6;
      const base = this.baseY(x);
      if (az <= cw) return base - (x >= 0 ? 0.35 : 0);
      // the inrun runs along a ridge (the ground falls away beside it, then rises far out); the landing hill lies
      // in a valley side (walls rising away), the outrun on the valley floor
      const out = az - cw;
      let rise;
      if (x < 0) rise = -out * 0.28 * (1 - G.smooth((out - 30) / 60)) + Math.max(0, out - 90) * 0.32;
      else {
        // the TV side (+z) of the landing hill is a gentle, open slope (clear for the side camera); the far side rises
        const k = x < H.outX ? (z > 0 ? 0.13 : 0.3) : 0.18;
        rise = out * k * G.smooth(out / 25) + Math.max(0, out - (z > 0 && x < H.outX ? 160 : 120)) * 0.25;
      }
      // blend between the inrun ridge and the landing valley around the knoll
      if (x > -25 && x < 15) { const f = G.smooth((x + 25) / 40); const r0 = -out * 0.28 * (1 - G.smooth((out - 30) / 60)) + Math.max(0, out - 90) * 0.32; rise = G.lerp(r0, out * 0.3 * G.smooth(out / 25) + Math.max(0, out - 120) * 0.25, f); }
      const n = this.noise2(x * 0.012, z * 0.012) * 14 + this.noise2(x * 0.05, z * 0.05) * 3;
      const nb = n * G.smooth(out / 60);
      const blend = G.smooth(out / 14);
      return base - (x >= 0 ? 0.35 : 0) * (1 - blend) + (rise + nb) * blend;
    }
    noise2(x, y) {
      // cheap smooth value noise (deterministic)
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const h = (a, b) => { let n = (a * 374761393 + b * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return G.lerp(G.lerp(h(ix, iy), h(ix + 1, iy), sx), G.lerp(h(ix, iy + 1), h(ix + 1, iy + 1), sx), sy) * 2 - 1;
    }
    // ---------- lights ----------
    addLight(p, target, o) {
      const d = V3.norm([], V3.sub([], target, p));
      const L = { p, d, cosIn: Math.cos(o.inner * Math.PI / 180), cosOut: Math.cos(o.outer * Math.PI / 180), I: o.I, col: o.col || [1, 0.96, 0.88], R: o.R || 45, beam: o.beam, target };
      this.lights.push(L);
      return L;
    }
    buildLights() {
      const H = this.H, r = this.rng;
      // the landing hill: masts on both sides
      const fr = [0.08, 0.3, 0.52, 0.74, 0.96, 1.18];
      this.masts = [];
      for (const f of fr) for (const side of [-1, 1]) {
        const l = f * H.HS, x = H.xAt(l), hw = H.halfWidth(x);
        const z = side * (hw + 13 + f * 6);
        const gy = this.terrainY(x, z);
        const hgt = 26 + f * 6;
        const head = [x, gy + hgt, z];
        const tx = H.xAt(l + H.HS * 0.13), target = [tx, H.groundY(tx), -side * hw * 0.15];
        this.masts.push({ base: [x, gy, z], head, target, side });
        this.addLight(head, target, { inner: 20, outer: 38, I: 0.62, R: 40, beam: true });
      }
      // the outrun stadium: four big corners
      const ox0 = H.outX - 5, ox1 = H.outEndX + 25;
      const ow = H.halfWidth(H.outX);
      for (const [x, side] of [[ox0, -1], [ox0, 1], [ox1, -1], [ox1, 1]]) {
        const z = side * (ow + 34);
        const gy = this.terrainY(x, z);
        const head = [x, gy + 34, z];
        const target = [(ox0 + ox1) / 2 + (x < (ox0 + ox1) / 2 ? -10 : 10), H.outY, -side * 8];
        this.masts.push({ base: [x, gy, z], head, target, side, big: true });
        this.addLight(head, target, { inner: 24, outer: 46, I: 0.8, R: 60, beam: true });
      }
      // the take-off table and the inrun
      const tb = H.inrun(3);
      for (const side of [-1, 1]) {
        const p = [tb.x - 14, tb.y + 16, side * 18];
        this.tableMast = this.tableMast || [];
        this.tableMast.push({ base: [p[0], this.terrainY(p[0], p[2]), p[2]], head: p, target: [2, -2, 0], side });
        this.addLight(p, [3, -2, 0], { inner: 24, outer: 40, I: 0.7, R: 30, beam: true });
      }
      for (let s = 6; s < this.topS - 4; s += 9) {
        const P = H.inrun(s);
        for (const side of [-1, 1]) {
          const p = [P.x - 1, P.y + 2.6, side * 2.4];
          this.addLight(p, [P.x + 5, P.y - 3.5, -side * 0.4], { inner: 45, outer: 75, I: 0.55, R: 9 });
        }
      }
    }
    makeBaker() {
      const Ls = this.lights;
      const tmp = [0, 0, 0];
      return (x, y, z, nx, ny, nz, skyVis) => {
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < Ls.length; i++) {
          const L = Ls[i];
          let lx = L.p[0] - x, ly = L.p[1] - y, lz = L.p[2] - z;
          const d2 = lx * lx + ly * ly + lz * lz;
          if (d2 > L.R * L.R * 30) continue;
          const d = Math.sqrt(d2); lx /= d; ly /= d; lz /= d;
          const ndl = nx * lx + ny * ly + nz * lz;
          if (ndl <= 0) continue;
          const sp = -(lx * L.d[0] + ly * L.d[1] + lz * L.d[2]);
          if (sp <= L.cosOut) continue;
          const spot = G.smooth((sp - L.cosOut) / (L.cosIn - L.cosOut));
          const e = L.I * spot * ndl / (1 + d2 / (L.R * L.R));
          r += e * L.col[0]; g += e * L.col[1]; b += e * L.col[2];
        }
        const k = 1 / G.LIGHT_SCALE;
        tmp[0] = r * k; tmp[1] = g * k; tmp[2] = b * k;
        return [tmp[0], tmp[1], tmp[2], skyVis == null ? 1 : skyVis];
      };
    }
    // a strip between two rows of vertices {p, n, c, aux?} (both rows written into the same chunk; closed = wrap)
    strip(mb, A, B, closed) {
      mb.need(A.length * 2);
      const put = (v) => { if (v.aux) mb.aux = v.aux; return mb.vWorld(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], v.c, v.l || this.bake(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], 1)); };
      const ia = A.map(put), ib = B.map(put);
      const m = closed ? A.length : A.length - 1;
      for (let k = 0; k < m; k++) { const k1 = (k + 1) % A.length; mb.quadI(ia[k], ib[k], ib[k1], ia[k1]); }
    }
    // ---------- build everything ----------
    build() {
      const t0 = Date.now();
      this.world = new G.MeshBuilder('world', { bake: (x, y, z, nx, ny, nz) => this.bake(x, y, z, nx, ny, nz, 1) });
      this.snow = new G.MeshBuilder('snow', { bake: (x, y, z, nx, ny, nz) => this.bake(x, y, z, nx, ny, nz, 1) });
      this.far = new G.MeshBuilder('world');
      this.crowdB = new G.MeshBuilder('crowd');
      this.fxB = new G.MeshBuilder('fx');
      this.beamB = new G.MeshBuilder('fx');
      this.texB = new G.MeshBuilder('fx');
      this.townB = new G.MeshBuilder('fx');
      this.buildTerrain();
      this.buildHillSnow();
      this.buildInrun();
      this.buildTable();
      this.buildJudges();
      this.buildMasts();
      this.buildStadium();
      this.buildBoards();
      this.buildForest();
      this.buildMountains();
      this.buildTown();
      this.buildSky();
      this.buildAurora();
      this.buildSnowfall();
      this.buildTime = Date.now() - t0;
      return this;
    }
    // terrain grid: finer near the hill
    buildTerrain() {
      const H = this.H, mb = this.world;
      const x0 = this.top.x - 260, x1 = H.endX + 520, z1 = 520;
      const xs = [], zs = [];
      const step = this.Q.terrain >= 1 ? 1 : 1.5;
      for (let x = x0; x <= x1;) { xs.push(x); const near = x > this.top.x - 40 && x < H.endX + 60; x += (near ? 5 : 10) * step; }
      for (let z = -z1; z <= z1;) { zs.push(z); const az = Math.abs(z); z += (az < 60 ? 3.5 : az < 160 ? 7 : 14) * step; }
      const nx = xs.length, nz = zs.length;
      const Y = new Float32Array(nx * nz);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) Y[i * nz + j] = this.terrainY(xs[i], zs[j]);
      this.tY = Y; this.tXs = xs; this.tZs = zs;
      // rows of quads, split so a chunk never overflows
      for (let i = 0; i < nx - 1; i++) {
        mb.need(nz * 2);
        const ia = [], ib = [];
        for (let j = 0; j < nz; j++) {
          for (const [ii, arr] of [[i, ia], [i + 1, ib]]) {
            const x = xs[ii], z = zs[j], y = Y[ii * nz + j];
            const yx = Y[Math.min(nx - 1, ii + 1) * nz + j] - Y[Math.max(0, ii - 1) * nz + j], dx = xs[Math.min(nx - 1, ii + 1)] - xs[Math.max(0, ii - 1)];
            const yz = Y[ii * nz + Math.min(nz - 1, j + 1)] - Y[ii * nz + Math.max(0, j - 1)], dz = zs[Math.min(nz - 1, j + 1)] - zs[Math.max(0, j - 1)];
            const n = V3.norm([], [-yx / dx, 1, -yz / dz]);
            // snow everywhere; a bit greyer on steep slopes and far away (rock and forest showing through)
            const steep = 1 - n[1];
            const far = G.smooth((Math.abs(z) - 100) / 300);
            const shade = 0.88 - steep * 0.9 - far * 0.18 + this.noise2(x * 0.03, z * 0.03) * 0.04;
            const c = [shade * 0.97, shade * 0.99, shade * 1.03, 0];
            arr.push(mb.vWorld(x, y, z, n[0], n[1], n[2], c, this.bake(x, y, z, n[0], n[1], n[2], 1)));
          }
        }
        for (let j = 0; j < nz - 1; j++) mb.quadI(ia[j], ib[j], ib[j + 1], ia[j + 1]);
      }
    }
    // the prepared hill: from the knoll under the edge to the end of the outrun, with snow banks at the sides
    buildHillSnow() {
      const H = this.H, mb = this.snow;
      const ls = [];
      for (let l = 0; l <= H.L.lEnd - 1;) { ls.push(l); l += l < H.HS + 20 ? 0.8 : 1.6; }
      const NL = 26;   // lateral segments across the prepared width
      const row = (l) => {
        const P = H.atDist(l), hw = H.halfWidth(P.x);
        const tx = Math.cos(P.b), ty = -Math.sin(P.b);     // along the slope
        const nrm = [-ty, tx, 0];
        const out = [];
        const zs = [];
        for (let k = 0; k <= NL; k++) zs.push([-hw + 2 * hw * k / NL, 0]);
        zs.unshift([-hw - 0.7, 0.55], [-hw - 1.6, 0.05]);
        zs.push([hw + 0.7, 0.55], [hw + 1.6, 0.05]);
        zs.sort((a, b) => a[0] - b[0]);
        for (const [z, lift] of zs) {
          const ae = Math.abs(z) > hw ? 1 : 0;
          out.push({ x: P.x, y: P.y + lift, z, n: ae ? V3.norm([], [nrm[0], nrm[1], Math.sign(z) * -0.4]) : nrm, d: l, hw, groom: ae ? 0 : 1 });
        }
        return out;
      };
      const mk = (l) => row(l).map((v) => ({ p: [v.x, v.y, v.z], n: v.n, c: v.groom ? COL.snow : COL.snowDim, aux: [v.d, v.z, v.hw, v.groom] }));
      let prev = mk(ls[0]);
      for (let i = 1; i < ls.length; i++) { const cur = mk(ls[i]); this.strip(mb, prev, cur, false); prev = cur; }
      mb.aux = [0, 0, 0, 0];
    }
    // the inrun bridge: track deck with ice tracks, side walls with lamps, pillars and a steel truss, the tower
    buildInrun() {
      const H = this.H, mb = this.world, I = H.I;
      const W = 1.85;
      const step = 2;
      let prev = null;
      for (let s = 0; s <= this.topS + 0.01; s += step) {
        const P = H.inrun(Math.min(s, this.topS));
        const up = [Math.sin(P.a), Math.cos(P.a), 0], dn = [-up[0], -up[1], 0];
        const prof = [
          // [z, dy (along the deck normal), colour, normal]: wall top, inside face, track with two ice grooves, ..., underside
          [-W - 0.3, 0.95, COL.concrete, up], [-W, 0.95, COL.concrete, [0, 0, 1]], [-W, 0.05, COL.snow, up], [-0.6, 0.0, COL.snow, up], [-0.5, -0.04, COL.ice, up], [-0.36, -0.04, COL.ice, up], [-0.26, 0.0, COL.snow, up],
          [0.26, 0.0, COL.snow, up], [0.36, -0.04, COL.ice, up], [0.5, -0.04, COL.ice, up], [0.6, 0.0, COL.snow, up], [W, 0.05, COL.snow, up], [W, 0.95, COL.concrete, [0, 0, -1]], [W + 0.3, 0.95, COL.concrete, up],
          [W + 0.3, -1.1, COL.concreteD, [0, 0, 1]], [-W - 0.3, -1.1, COL.concreteD, dn],
        ];
        const row = prof.map(([z, dy, c, n]) => ({ p: [P.x + up[0] * dy, P.y + up[1] * dy, z], n, c }));
        if (prev) this.strip(mb, prev, row, true);
        prev = row;
        // lamps on the walls every 7 m (warm bulbs facing the track)
        if (s > 4 && Math.round(s) % 9 === 6) for (const side of [-1, 1]) {
          const p = [P.x + up[0] * 1.3, P.y + up[1] * 1.3, side * (W + 0.15)];
          mb.aabb(p[0] - 0.12, p[1] - 0.12, p[2] - 0.12, p[0] + 0.12, p[1] + 0.12, p[2] + 0.12, COL.lampOn);
          mb.beam([P.x, P.y + 0.9, side * (W + 0.15)], p, 0.04, 0.04, COL.steelD);
          this.glow(p, [1, 0.88, 0.62], 0.55, 0.9, 0.0035);
        }
      }
      // pillars and the truss from the deck down to the hillside
      let lastP = null;
      for (let s = 14; s < this.topS - 4; s += 16) {
        const P = H.inrun(s);
        const gy = this.hillside(P.x);
        const top = P.y - 1.1;
        if (top - gy < 1.5) continue;
        for (const side of [-1, 1]) {
          mb.box([P.x, (top + gy - 2) / 2, side * 1.6], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.6, (top - gy + 2) / 2, 0.6, COL.concreteD);
          if (lastP) {
            // diagonal steel braces between this pillar pair and the last
            mb.beam([lastP.x, lastP.top - 0.3, side * 1.6], [P.x, gy + (top - gy) * 0.35, side * 1.6], 0.09, 0.09, COL.steel);
            mb.beam([lastP.x, lastP.gy + (lastP.top - lastP.gy) * 0.35, side * 1.6], [P.x, top - 0.3, side * 1.6], 0.09, 0.09, COL.steel);
          }
        }
        mb.beam([P.x, top - 0.4, -1.6], [P.x, top - 0.4, 1.6], 0.12, 0.12, COL.steel);
        lastP = { x: P.x, top, gy };
      }
      // the start tower: a concrete shaft from the hillside to above the top gate, a lit glass start house on top
      const T = this.top, tgy = this.hillside(T.x + 3);
      const tyTop = T.y + 9;
      mb.box([T.x - 4, (tyTop + tgy - 2) / 2, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 5, (tyTop - tgy + 2) / 2, 6, COL.concrete);
      // glass start house around the top of the track (warm light inside)
      mb.box([T.x + 1.2, T.y + 2.4, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 4.2, 2.2, 4.6, COL.glass);
      mb.box([T.x + 1.2, T.y + 4.75, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 4.6, 0.25, 5.0, COL.concreteD);
      // window bands down the shaft
      for (let y = tgy + 4; y < tyTop - 4; y += 4.5) for (const side of [-1, 1]) mb.box([T.x - 4, y, side * 6.02], [1, 0, 0], [0, 1, 0], [0, 0, 1], 3.6, 0.5, 0.05, COL.glass);
      // a flag mast and the red aircraft light
      mb.beam([T.x - 4, tyTop, 0], [T.x - 4, tyTop + 7, 0], 0.08, 0.08, COL.steel);
      mb.aabb(T.x - 4.25, tyTop + 7, -0.25, T.x - 3.75, tyTop + 7.5, 0.25, COL.warn);
      this.glow([T.x - 4, tyTop + 7.25, 0], [1, 0.15, 0.08], 2.5, 1.6, 0.004, 1);
      this.warnLight = [T.x - 4, tyTop + 7.25, 0];
      // the gates: a crossbar for each gate (the jumper sits on one)
      for (let g = 1; g <= H.gates; g++) {
        const P = H.inrun(H.gateS(g)), up = [Math.sin(P.a), Math.cos(P.a), 0];
        mb.beam([P.x + up[0] * 0.5, P.y + up[1] * 0.5, -W], [P.x + up[0] * 0.5, P.y + up[1] * 0.5, W], 0.035, 0.035, g % 5 === 0 ? COL.red : COL.steel);
      }
      // start lights (traffic light) beside the top gates
      const SG = H.inrun(H.gateS(H.gates) + 2);
      this.startLightPos = [SG.x + 0.5, SG.y + 2.6, -W - 0.9];
      mb.aabb(SG.x + 0.2, SG.y + 1.2, -W - 1.2, SG.x + 0.8, SG.y + 3.4, -W - 0.6, COL.dark);
    }
    buildTable() {
      const H = this.H, mb = this.world;
      const gy = H.groundY(0.2);
      // the front wall under the edge and a marked edge
      mb.box([-0.4, (gy + 0) / 2 - 0.6, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.4, (0 - gy) / 2 + 0.6, 2.2, COL.concrete);
      mb.box([0.0, -0.02, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.06, 0.05, 1.85, [0.1, 0.35, 0.95, 0.9]);
      for (let z = -1.6; z <= 1.61; z += 0.4) { this.glow([0.05, 0.05, z], [0.4, 0.7, 1.0], 0.12, 0.45, 0.0025, 1); }
      // the coaches' stand on the +z side of the knoll (scaffold, a few figures, flags)
      const cx = H.xAt(H.K * 0.3), cz = -(H.halfWidth(cx) + 9), cgy = this.terrainY(cx, cz);
      const fy = H.groundY(cx) + 4;
      for (const [dx, dz] of [[-6, -2], [6, -2], [-6, 2], [6, 2]]) mb.beam([cx + dx, cgy - 1, cz + dz], [cx + dx, fy, cz + dz], 0.1, 0.1, COL.steel);
      mb.box([cx, fy, cz], [1, 0, 0], [0, 1, 0], [0, 0, 1], 6.5, 0.15, 2.4, COL.wood);
      mb.beam([cx - 6.5, fy + 1.1, cz - 2.3], [cx + 6.5, fy + 1.1, cz - 2.3], 0.05, 0.05, COL.steel);
      for (let i = 0; i < 6; i++) { const px = cx - 5 + i * 2; mb.box([px, fy + 0.95, cz + 0.4 * (i % 2)], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.25, 0.8, 0.2, [[0.7, 0.1, 0.1, 0], [0.1, 0.2, 0.6, 0], [0.15, 0.15, 0.18, 0]][i % 3]); mb.box([px, fy + 1.9, cz + 0.4 * (i % 2)], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.13, 0.15, 0.13, [0.8, 0.6, 0.5, 0]); }
    }
    buildJudges() {
      const H = this.H, mb = this.world;
      const x = H.kX - 12, hw = H.halfWidth(x), z = -(hw + 21);
      const gy = this.terrainY(x, z), fy = H.groundY(H.kX) + 9;
      this.judges = { x, z, y: fy };
      for (const [dx, dz] of [[-5, -2.5], [5, -2.5], [-5, 2.5], [5, 2.5]]) mb.box([x + dx, (gy + fy) / 2 - 1, z + dz], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.45, (fy - gy) / 2 + 1, 0.45, COL.concreteD);
      for (let y = gy + 4; y < fy - 1; y += 4) { mb.beam([x - 5, y, z - 2.5], [x + 5, y + 3, z - 2.5], 0.08, 0.08, COL.steel); mb.beam([x - 5, y, z + 2.5], [x + 5, y + 3, z + 2.5], 0.08, 0.08, COL.steel); }
      // the cabin: floor, warm glass front facing the hill, roof
      mb.box([x, fy, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 6.2, 0.3, 3.2, COL.concrete);
      mb.box([x, fy + 1.9, z - 2.9], [1, 0, 0], [0, 1, 0], [0, 0, 1], 6.0, 1.6, 0.25, COL.concreteD);
      mb.box([x, fy + 1.9, z + 2.95], [1, 0, 0], [0, 1, 0], [0, 0, 1], 6.0, 1.35, 0.06, COL.glass);
      mb.box([x - 6.0, fy + 1.9, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.1, 1.6, 3.0, COL.glass);
      mb.box([x + 6.0, fy + 1.9, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.1, 1.6, 3.0, COL.glass);
      mb.box([x, fy + 3.7, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 6.6, 0.25, 3.6, COL.concreteD);
      // five judges behind the glass
      for (let i = 0; i < 5; i++) { const jx = x - 4 + i * 2; mb.box([jx, fy + 1.2, z + 1.6], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.3, 0.55, 0.25, COL.dark); mb.box([jx, fy + 2.0, z + 1.6], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.15, 0.17, 0.15, COL.dark); }
      this.sign('judges', [x - 3.5, fy + 4.4, z + 3.0], [x + 3.5, fy + 4.4, z + 3.0], 1.6, true);
    }
    buildMasts() {
      const mb = this.world;
      const masts = this.masts.concat(this.tableMast || []);
      masts.forEach((M, mi) => {
        const b = M.base, h = M.head;
        // a tapering steel pole
        mb.beam([b[0], b[1] - 1, b[2]], [h[0], h[1] - 0.6, h[2]], M.big ? 0.32 : 0.2, M.big ? 0.32 : 0.2, COL.steel);
        // the lamp head: a frame facing the target with a grid of lamps
        const d = V3.norm([], V3.sub([], M.target, h));
        const right = V3.norm([], V3.cross([], d, [0, 1, 0]));
        const up = V3.cross([], right, d);
        const nx = M.big ? 4 : 3, ny = 2, sx = 0.95, sy = 0.95;
        mb.box(V3.madd([], h, d, -0.25), right, up, V3.scale([], d, -1), nx * sx / 2 + 0.25, ny * sy / 2 + 0.25, 0.18, COL.steelD);
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
          const p = V3.add([], h, V3.add([], V3.scale([], right, (i - (nx - 1) / 2) * sx), V3.scale([], up, (j - (ny - 1) / 2) * sy)));
          mb.box(V3.madd([], p, d, -0.05), right, up, V3.scale([], d, -1), 0.36, 0.36, 0.06, COL.lampOn);
          this.glow(V3.madd([], p, d, 0.15), [1, 0.95, 0.85], 1.9, 1.15, 0.006, 0, mi * 7 + i * 2 + j);
        }
        // the beam (a cone into the snowy air)
        if (this.Q.beams) this.beamCone(h, M.target, M.big ? 0.6 : 0.5, M.big ? 0.24 : 0.27, mi);
      });
    }
    // an additive cone from p towards t: half angle ang (rad), intensity I
    beamCone(p, t, ang, I, seed) {
      const mb = this.beamB;
      const d = V3.sub([], t, p), L = V3.len(d) * 1.08;
      V3.norm(d, d);
      const right = V3.norm([], V3.cross([], d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), up = V3.cross([], right, d);
      const n = 14, rings = 6;
      mb.need((n + 1) * (rings + 1));
      const grid = [];
      for (let k = 0; k <= rings; k++) {
        const f = k / rings, r = 0.4 + Math.tan(ang) * L * f, c = V3.madd([], p, d, L * f);
        const row = [];
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          const off = V3.add([], V3.scale([], right, ca * r), V3.scale([], up, sa * r));
          const nrm = V3.norm([], V3.sub([], off, V3.scale([], d, Math.tan(ang) * r)));
          row.push(mb.vFx(c[0] + off[0], c[1] + off[1], c[2] + off[2], i / n, f, [1, 0.95, 0.85, 1], nrm[0], nrm[1], nrm[2], I));
        }
        grid.push(row);
      }
      for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) mb.quadI(grid[k][i], grid[k + 1][i], grid[k + 1][i + 1], grid[k][i + 1]);
      this.beams.push({ p, d, cos: Math.cos(ang * 0.8), I: I * 1.6, seed });
    }
    // a glow billboard: world size, minimum size in pixels per metre-of-distance, colour, kind (0 = floodlight, 1 = emissive)
    glow(p, col, size, inten, minK, kind, phase) {
      const mb = this.fxB;
      mb.need(4);
      const c = [col[0], col[1], col[2], inten];
      const a = mb.vFx(p[0], p[1], p[2], -1, -1, c, size, minK || 0.004, kind || 0, phase || 0);
      const b = mb.vFx(p[0], p[1], p[2], 1, -1, c, size, minK || 0.004, kind || 0, phase || 0);
      const cc = mb.vFx(p[0], p[1], p[2], 1, 1, c, size, minK || 0.004, kind || 0, phase || 0);
      const d = mb.vFx(p[0], p[1], p[2], -1, 1, c, size, minK || 0.004, kind || 0, phase || 0);
      mb.quadI(a, b, cc, d);
    }
    // a textured sign between two points (bottom edge), height h; emissive = LED
    // (both = also readable from behind: a second quad with the picture mirrored back, nudged by 2 cm)
    sign(frame, a, b, h, emissive, tint, both) {
      const F = G.TEX.frames[frame];
      if (!F) return;
      const mb = this.texB;
      const c = tint || [1, 1, 1, 1];
      const e = emissive ? 1 : 0;
      const quad = (a, b, u0, u1) => {
        mb.need(4);
        const i0 = mb.vFx(a[0], a[1], a[2], u0, F.v1, c, e), i1 = mb.vFx(b[0], b[1], b[2], u1, F.v1, c, e);
        const i2 = mb.vFx(b[0], b[1] + h, b[2], u1, F.v0, c, e), i3 = mb.vFx(a[0], a[1] + h, a[2], u0, F.v0, c, e);
        mb.quadI(i0, i1, i2, i3);
      };
      quad(a, b, F.u0, F.u1);
      if (both) {
        const d = V3.norm([], V3.sub([], b, a)), n = V3.scale([], V3.norm([], V3.cross([], [0, 1, 0], d)), 0.02);
        quad(V3.add([], b, n), V3.add([], a, n), F.u0, F.u1);
      }
    }
    buildStadium() {
      const H = this.H, mb = this.world, r = this.rng;
      const ox0 = H.outX - 5, ox1 = H.outEndX + 10;
      const ow = H.halfWidth(H.outX + 40);
      this.stadium = { x0: ox0, x1: ox1, w: ow };
      const crowdN = this.Q.crowd;
      // side stands: stepped terraces facing the outrun
      for (const side of [-1, 1]) {
        const z0 = side * (ow + 6), rows = crowdN >= 1 ? 12 : 8;
        const len = ox1 - ox0 - 10;
        const xa = ox0 + 5;
        const gy = H.outY;
        for (let k = 0; k < rows; k++) {
          const z = z0 + side * k * 1.0, y = gy + 0.8 + k * 0.62;
          mb.box([xa + len / 2, y - 0.31, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], len / 2, 0.31 + (k === 0 ? 0.5 : 0), 0.5, k % 2 ? COL.concrete : COL.concreteD);
          // fans along the row
          for (let x = xa + 0.4; x < xa + len - 0.4; x += 0.62 + r() * 0.12) {
            if (r() < 0.08 * (1 / crowdN)) continue;
            this.fan([x + (r() - 0.5) * 0.15, y, z + (r() - 0.5) * 0.1], side < 0 ? 0.5 : 0);
          }
        }
        // back wall and roof
        const zb = z0 + side * rows * 1.0 + side * 0.6;
        mb.box([xa + len / 2, gy + rows * 0.62 / 2 + 3, zb], [1, 0, 0], [0, 1, 0], [0, 0, 1], len / 2, rows * 0.31 + 4, 0.3, COL.concreteD);
        mb.box([xa + len / 2, gy + rows * 0.62 + 6.5, z0 + side * rows * 0.5], [1, 0, 0], [0, 1, 0], [0, 0, 1], len / 2 + 1, 0.25, rows * 0.5 + 2, COL.steelD);
        // LED boards along the front of the stand (facing the outrun)
        for (let x = xa; x < xa + len - 6; x += 6.2) {
          const zf = side * (ow + 4.6);
          this.sign('ad' + Math.floor(r() * G.TEX.ADS), [x, gy + 0.05, zf], [x + 6, gy + 0.05, zf], 0.85, true);
        }
      }
      // the end stand behind the finish (curved), the big screen above it
      const xe = Math.min(H.endX - 12, H.xAt(H.L.lFlat + H.def.land.riseLen + 6)), rowsE = crowdN >= 1 ? 9 : 6;
      const ey = H.groundY(xe);
      for (let k = 0; k < rowsE; k++) {
        const x = xe + k * 1.0, y = ey + 0.8 + k * 0.62;
        mb.box([x, y - 0.31, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.5, 0.31 + (k === 0 ? 0.5 : 0), ow + 4, k % 2 ? COL.concrete : COL.concreteD);
        for (let z = -ow - 3.5; z < ow + 3.5; z += 0.62 + r() * 0.12) { if (r() < 0.08 / crowdN) continue; this.fan([x, y, z + (r() - 0.5) * 0.1], 0.75); }
      }
      const sy = ey + rowsE * 0.62 + 4;
      this.screen = { x: xe + rowsE + 1, y: sy, w: 16, h: 9 };
      mb.box([this.screen.x + 0.6, sy + 4.5, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.5, 5.2, 9, COL.dark);
      mb.beam([this.screen.x + 0.8, ey - 1, -6], [this.screen.x + 0.8, sy, -6], 0.3, 0.3, COL.steel);
      mb.beam([this.screen.x + 0.8, ey - 1, 6], [this.screen.x + 0.8, sy, 6], 0.3, 0.3, COL.steel);
      // standing fans along the lower landing hill (behind the snow banks) and the outrun fences
      for (const side of [-1, 1]) for (let l = H.K * 0.85; l < H.L.lTr; l += 0.75) {
        const x = H.xAt(l), hw = H.halfWidth(x);
        if (side > 0 && l < H.HS + 25) continue;    // the TV side stays clear for the side camera
        for (let k = 0; k < (crowdN >= 1 ? 3 : 2); k++) {
          if (r() < 0.35) continue;
          const z = side * (hw + 3.2 + k * 0.9 + r() * 0.3);
          this.fan([x + (r() - 0.5) * 0.4, this.terrainY(x, z) - 0.05, z], side < 0 ? 0.5 : 0);
        }
      }
      // flag poles around the stadium, tents with warm light
      for (let i = 0; i < 18; i++) {
        const side = i % 2 ? 1 : -1, x = ox0 + (i >> 1) * ((ox1 - ox0) / 9), z = side * (ow + 20);
        const gy = this.terrainY(x, z);
        mb.beam([x, gy, z], [x, gy + 10, z], 0.06, 0.06, COL.white);
        this.sign('flag' + (i % G.TEX.FLAGS), [x, gy + 8.6, z], [x + side * 0.001 + 2.2, gy + 8.6, z], 1.45, false);
      }
      for (let i = 0; i < 4; i++) {
        const x = ox0 + 15 + i * 22, z = (i % 2 ? 1 : -1) * (ow + 26), gy = this.terrainY(x, z);
        mb.box([x, gy + 1.4, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 3, 1.4, 2.5, [0.85, 0.2, 0.18, 0.15]);
        mb.box([x, gy + 3.1, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 3.3, 0.3, 2.8, COL.white, { taperX: 0.3, taperZ: 0.3 });
        this.glow([x, gy + 1.6, z + (z > 0 ? -2.6 : 2.6)], [1, 0.7, 0.4], 1.6, 0.8, 0.003, 1);
      }
    }
    fan(p, yaw) {
      const r = this.rng, mb = this.crowdB;
      const v = Math.floor(r() * G.TEX.CROWD_COLS * G.TEX.CROWD_ROWS), col = v % G.TEX.CROWD_COLS, row = Math.floor(v / G.TEX.CROWD_COLS);
      const u0 = col / (G.TEX.CROWD_COLS * 2), u1 = (col + 1) / (G.TEX.CROWD_COLS * 2), v0 = row / G.TEX.CROWD_ROWS, v1 = (row + 1) / G.TEX.CROWD_ROWS;
      const w = 0.62, h = 1.24;
      const aux = [r(), r(), yaw + (r() - 0.5) * 0.04, 0];
      const lg = this.bake(p[0], p[1] + 1, p[2], 0, 0.3, -Math.sign(p[2] || 1) * 0.95, 1);
      mb.need(4);
      const a = mb.vCrowd(p[0], p[1], p[2], -w / 2, 0, u0, v1, aux, lg), b = mb.vCrowd(p[0], p[1], p[2], w / 2, 0, u1, v1, aux, lg);
      const c = mb.vCrowd(p[0], p[1], p[2], w / 2, h, u1, v0, aux, lg), d = mb.vCrowd(p[0], p[1], p[2], -w / 2, h, u0, v0, aux, lg);
      mb.quadI(a, b, c, d);
      this.fans = (this.fans || 0) + 1;
    }
    // distance boards on the snow banks, K and HS boards, the hill sign, granbar (spruce branches) along the edges
    buildBoards() {
      const H = this.H, mb = this.world;
      for (let d = Math.ceil(H.K * 0.5 / 5) * 5; d <= H.HS + 15; d += 5) {
        if (!G.TEX.frames['d' + d]) continue;
        const x = H.xAt(d), hw = H.halfWidth(x), y = H.groundY(x);
        for (const side of [-1, 1]) {
          const z = side * (hw + 1.9);
          const w = d % 10 ? 0.9 : 1.2;
          this.sign('d' + d, [x - w / 2, y + 0.35, z], [x + w / 2, y + 0.35, z], w * 0.5, false, null, true);
        }
      }
      for (const [fr, l] of [['K' + H.id, H.K], ['HS' + H.id, H.HS]]) {
        const x = H.xAt(l), hw = H.halfWidth(x), y = H.groundY(x);
        for (const side of [-1, 1]) this.sign(fr, [x - 1.4, y + 1.2, side * (hw + 2.4)], [x + 1.4, y + 1.2, side * (hw + 2.4)], 1.05, false, null, true);
      }
      // granbar: dark green branches lining the landing area (makes the slope readable on TV)
      const r = this.rng;
      for (let l = 6; l < H.HS + 25; l += 1.1) {
        const x = H.xAt(l), hw = H.halfWidth(x), y = H.groundY(x), b = H.slope(x);
        for (const side of [-1, 1]) {
          const z = side * (hw + 0.15 + r() * 0.25);
          mb.box([x, y + 0.12, z], [Math.cos(b), -Math.sin(b), 0], [Math.sin(b), Math.cos(b), 0], [0, 0, 1], 0.55, 0.12 + r() * 0.05, 0.22, [0.06, 0.2, 0.1, 0]);
        }
      }
      // the hill's name over the outrun entrance
      const x = H.outX + 4, w = H.halfWidth(x) + 2;
      mb.beam([x, H.outY, -w], [x, H.outY + 7, -w], 0.18, 0.18, COL.steel);
      mb.beam([x, H.outY, w], [x, H.outY + 7, w], 0.18, 0.18, COL.steel);
      this.sign('name' + H.id, [x, H.outY + 5.2, -w], [x, H.outY + 5.2, w], 2.0, true, null, true);
      // the hill-record LED board beside the landing area past HS, on legs (its picture is a dynamic texture)
      {
        const rx = H.xAt(H.HS + 8), rz = -(H.halfWidth(rx) + 9), gy = this.terrainY(rx, rz), y0 = Math.max(gy + 2, H.groundY(rx) + 3);
        const w = H.K > 160 ? 14 : 10, hh = w / 4;
        mb.beam([rx - w * 0.35, gy - 1, rz], [rx - w * 0.35, y0, rz], 0.15, 0.15, COL.steel);
        mb.beam([rx + w * 0.35, gy - 1, rz], [rx + w * 0.35, y0, rz], 0.15, 0.15, COL.steel);
        mb.box([rx, y0 + hh / 2, rz - 0.2], [1, 0, 0], [0, 1, 0], [0, 0, 1], w / 2 + 0.3, hh / 2 + 0.3, 0.15, COL.dark);
        const rb = new G.MeshBuilder('fx'); rb.need(4);
        const c = [1, 1, 1, 1];
        const a = rb.vFx(rx - w / 2, y0, rz, 0, 1, c, 1), b = rb.vFx(rx + w / 2, y0, rz, 1, 1, c, 1), cc = rb.vFx(rx + w / 2, y0 + hh, rz, 1, 0, c, 1), d = rb.vFx(rx - w / 2, y0 + hh, rz, 0, 0, c, 1);
        rb.quadI(a, b, cc, d);
        this.recordB = rb; this.recordPos = [rx, y0 + hh / 2, rz];
      }
      // big boards for the round numbers on the flying hill
      if (H.id === 'fly') for (const dd of [150, 250]) {
        const x = H.xAt(dd), hw = H.halfWidth(x), y = H.groundY(x);
        for (const side of [-1, 1]) this.sign('d' + dd, [x - 2, y + 0.6, side * (hw + 3.2)], [x + 2, y + 0.6, side * (hw + 3.2)], 2, false, null, true);
      }
      // wind flags along the landing hill (where the anemometers are)
      this.windFlags = H.sensors.map((sx, i) => { const z = (i % 2 ? 1 : -1) * (H.halfWidth(sx) + 6.5), gy = this.terrainY(sx, z); mb.beam([sx, gy, z], [sx, gy + 6, z], 0.05, 0.05, COL.white); return [sx, gy + 6, z]; });
      // fences along the landing hill and the outrun
      for (const side of [-1, 1]) for (let l = 8; l < H.L.lFlat + 60; l += 4) {
        const x = H.xAt(l), hw = H.halfWidth(x), z = side * (hw + 2.6), y = this.terrainY(x, z);
        mb.beam([x, y - 0.3, z], [x, y + 1.3, z], 0.04, 0.04, COL.steelD);
        const x2 = H.xAt(l + 4), hw2 = H.halfWidth(x2), z2 = side * (hw2 + 2.6), y2 = this.terrainY(x2, z2);
        mb.beam([x, y + 1.2, z], [x2, y2 + 1.2, z2], 0.025, 0.025, COL.steel);
      }
    }
    buildForest() {
      const H = this.H, mb = this.world, r = G.RNG(77);
      const dens = this.Q.trees;
      const sx = this.stadium;
      let n = 0;
      const cell = 8.5 / Math.sqrt(dens);
      for (let x = this.top.x - 220; x < H.endX + 380; x += cell) for (let z = -480; z < 480; z += cell) {
        const px = x + (r() - 0.5) * cell * 0.9, pz = z + (r() - 0.5) * cell * 0.9;
        const az = Math.abs(pz), cw = this.hw(px) + 9;
        if (az < cw) continue;
        if (px > sx.x0 - 30 && px < sx.x1 + 40 && az < sx.w + 45) continue;          // stadium
        if (px > this.top.x - 18 && px < 6 && az < 16) continue;                     // under the inrun / tower
        if (Math.abs(px - this.judges.x) < 12 && Math.abs(pz - this.judges.z) < 10) continue;
        if (pz > 0 && px > -15 && px < H.hsX + 40 && pz < this.hw(px) + 85) continue;          // the TV side stays open
        const clearing = this.noise2(px * 0.008 + 3, pz * 0.008) + this.noise2(px * 0.03, pz * 0.03) * 0.35;
        const dist = Math.hypot(px - H.kX * 0.6, pz);
        if (clearing < -0.25 || r() > 0.92 - dist / 1400) continue;
        const gy = this.terrainY(px, pz);
        const h = (7 + r() * 9) * (1 - 0.25 * G.smooth((dist - 300) / 400));
        this.tree([px, gy, pz], h, r, dist < 260);
        n++;
      }
      this.trees = n;
    }
    // a spruce: stacked cone fans with shared vertices (snow-tipped), 2-3 tiers; ~16-24 vertices
    tree(p, h, r, near) {
      const mb = this.world;
      const lg = this.bake(p[0], p[1] + h * 0.5, p[2], 0, 0.4, 0, 0.72);
      const lgTop = this.bake(p[0], p[1] + h, p[2], 0, 1, 0, 1);
      const tiers = near && h > 9 ? 3 : 2, n = near ? 7 : 6;
      const rot = r() * 3;
      mb.need(tiers * (n + 1));
      for (let t = 0; t < tiers; t++) {
        const f0 = 0.08 + t * (0.72 / tiers), f1 = Math.min(1.03, f0 + (t === tiers - 1 ? 0.62 : 0.5));
        const rad = h * 0.26 * (1 - t / (tiers + 0.5)) * (0.9 + r() * 0.2);
        const L = t === tiers - 1 ? lgTop : lg;
        const apex = mb.vWorld(p[0], p[1] + h * f1, p[2], 0, 1, 0, COL.spruceSnow, L);
        const ring = [];
        for (let i = 0; i < n; i++) {
          const a = rot + (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          // alternate snowy and dark branch tips
          ring.push(mb.vWorld(p[0] + ca * rad, p[1] + h * f0 - (i % 2) * 0.3, p[2] + sa * rad, ca, 0.55, sa, i % 2 ? COL.spruce : [0.16, 0.24, 0.22, 0], L));
        }
        for (let i = 0; i < n; i++) mb.tri(apex, ring[i], ring[(i + 1) % n]);
      }
    }
    // far mountains: three rings of faceted ridges, moonlit, never fogged away completely
    buildMountains() {
      const mb = this.far, H = this.H;
      const cx = H.kX * 0.5, cz = 0;
      const rings = [[7200, 1150, 0.55], [4800, 800, 0.72], [3200, 520, 0.85]];
      const r = G.RNG(11);
      rings.forEach(([R, amp, shade], ri) => {
        const n = 220;
        const pts = [];
        const ph = r() * 10;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU;
          // behind the hill (upslope, -x) the ridges are higher: the arena is built into a mountainside
          const behind = Math.max(0, -Math.cos(a));
          let hgt = amp * (0.35 + 0.65 * Math.abs(this.noise2(a * 3.1 + ph, ri * 7.3))) + amp * 0.5 * Math.pow(Math.abs(this.noise2(a * 9 + ph * 2, ri)), 1.5) + behind * amp * 0.6;
          // the valley opening downhill (+x) is lower so the town and the sky show
          hgt *= 1 - 0.55 * Math.pow(Math.max(0, Math.cos(a)), 4);
          pts.push([cx + Math.cos(a) * R, hgt - 120, cz + Math.sin(a) * R]);
        }
        mb.need((n + 1) * 3);
        const rows = [[], [], []];
        for (let i = 0; i <= n; i++) {
          const p = pts[i], a = (i / n) * TAU;
          const toC = V3.norm([], [cx - p[0], 0, cz - p[2]]);
          // a facet normal: towards the centre, tilted by the slope to the neighbour peaks (moonlight picks facets)
          const pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(n, i + 1)];
          const tilt = (pb[1] - pa[1]) / (2 * R * TAU / n);
          const side = V3.norm([], V3.cross([], toC, [0, 1, 0]));
          const nrm = V3.norm([], V3.add([], V3.add([], toC, [0, 0.9, 0]), V3.scale([], side, -tilt * 1.2)));
          const snow = [0.78 * shade, 0.83 * shade, 0.92 * shade, 0], rock = [0.22 * shade, 0.25 * shade, 0.3 * shade, 0], base = [0.08, 0.1, 0.14, 0];
          rows[0].push(mb.vWorld(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], snow, [0, 0, 0, 1]));
          const m = [p[0] + toC[0] * R * 0.02, p[1] * 0.55 - 80, p[2] + toC[2] * R * 0.02];
          rows[1].push(mb.vWorld(m[0], m[1], m[2], nrm[0], nrm[1] * 0.6, nrm[2], ri === 2 ? rock : snow, [0, 0, 0, 0.8]));
          rows[2].push(mb.vWorld(p[0] + toC[0] * R * 0.04, -260, p[2] + toC[2] * R * 0.04, toC[0], 0.3, toC[2], base, [0, 0, 0, 0.5]));
        }
        for (let i = 0; i < n; i++) { mb.quadI(rows[1][i], rows[0][i], rows[0][i + 1], rows[1][i + 1]); mb.quadI(rows[2][i], rows[1][i], rows[1][i + 1], rows[2][i + 1]); }
      });
    }
    // the town in the valley: warm points, street lines, a lit church, a bridge
    buildTown() {
      const H = this.H, r = G.RNG(19), mb = this.townB;
      const x0 = H.endX + 650, y = H.outY - 60;
      const add = (x, yy, z, col, size) => {
        mb.need(4);
        const c = [col[0], col[1], col[2], 1];
        const a = mb.vFx(x, yy, z, -1, -1, c, size, 0.0016, 1, r()), b = mb.vFx(x, yy, z, 1, -1, c, size, 0.0016, 1, 0), cc = mb.vFx(x, yy, z, 1, 1, c, size, 0.0016, 1, 0), d = mb.vFx(x, yy, z, -1, 1, c, size, 0.0016, 1, 0);
        mb.quadI(a, b, cc, d);
      };
      for (let i = 0; i < 900; i++) {
        const x = x0 + Math.pow(r(), 0.7) * 2600, z = (r() - 0.5) * (900 + (x - x0) * 0.8);
        const warm = r() < 0.8;
        add(x, y + this.noise2(x * 0.002, z * 0.002) * 40 + r() * 6, z, warm ? [1, 0.72, 0.38] : [0.75, 0.85, 1], 1.2 + r() * 1.5);
      }
      // street lights in lines
      for (let s = 0; s < 6; s++) {
        const z0 = (r() - 0.5) * 800, ang = (r() - 0.5) * 0.8;
        for (let k = 0; k < 40; k++) add(x0 + 200 + k * 55, y + 2, z0 + Math.tan(ang) * k * 55, [1, 0.62, 0.25], 2.0);
      }
    }
    buildSky() {
      const mb = new G.MeshBuilder('world');
      const n = 28, m = 14;
      const grid = [];
      for (let j = 0; j <= m; j++) {
        const el = -0.25 + (j / m) * (Math.PI / 2 + 0.25), row = [];
        mb.need(n + 1);
        for (let i = 0; i <= n; i++) {
          const az = (i / n) * TAU;
          row.push(mb.vWorld(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el), 0, 1, 0, [0, 0, 0, 0], [0, 0, 0, 0]));
        }
        grid.push(row);
      }
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) mb.quadI(grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]);
      this.skyB = mb;
      const st = new G.MeshBuilder('pts'), r = G.RNG(3);
      st.need(2400);
      for (let i = 0; i < 2400; i++) {
        const z = r() * 0.97 + 0.03, a = r() * TAU, rr = Math.sqrt(1 - z * z);
        const big = Math.pow(r(), 6);
        st.point(st.vPts(Math.cos(a) * rr, z, Math.sin(a) * rr, r(), big, 0.25 + 0.75 * Math.pow(r(), 2) + big * 0.5, 0));
      }
      this.starsB = st;
    }
    // aurora curtains: long ribbons far to the north (-z) and over the valley
    buildAurora() {
      const mb = new G.MeshBuilder('fx'), H = this.H, r = G.RNG(31);
      const curtains = [
        { c: [H.kX + 400, 0, -5200], len: 9000, ang: 0.15, h0: 1500, h1: 3600, I: 1.0 },
        { c: [H.kX + 2600, 0, -3600], len: 6000, ang: 0.55, h0: 1300, h1: 3000, I: 0.75 },
        { c: [H.kX - 1200, 0, -6800], len: 7000, ang: -0.2, h0: 1900, h1: 4200, I: 0.6 },
        { c: [H.kX + 5200, 0, -600], len: 5000, ang: 1.35, h0: 1100, h1: 2500, I: 0.45 },
      ];
      for (const C of curtains) {
        const n = 90, dir = [Math.cos(C.ang), 0, Math.sin(C.ang)], perp = [-dir[2], 0, dir[0]];
        mb.need((n + 1) * 2);
        const a = [], b = [];
        const ph = r() * 10;
        for (let i = 0; i <= n; i++) {
          const f = i / n, s = (f - 0.5) * C.len;
          const bend = Math.sin(f * 3.1 + ph) * C.len * 0.06 + Math.sin(f * 7.3 + ph) * C.len * 0.02;
          const x = C.c[0] + dir[0] * s + perp[0] * bend, z = C.c[2] + dir[2] * s + perp[2] * bend;
          const h0 = C.h0 + Math.sin(f * 5 + ph) * 150;
          a.push(mb.vFx(x, h0, z, f, 0, [1, 1, 1, 1], perp[0], perp[2], ph, C.I));
          b.push(mb.vFx(x, C.h1 + Math.sin(f * 4 + ph) * 300, z, f, 1, [1, 1, 1, 1], perp[0], perp[2], ph, C.I));
        }
        for (let i = 0; i < n; i++) mb.quadI(a[i], a[i + 1], b[i + 1], b[i]);
      }
      this.auroraB = mb;
    }
    buildSnowfall() {
      const n = Math.round(3200 * (this.Q.snow == null ? 1 : this.Q.snow));
      const mb = new G.MeshBuilder('pts'), r = G.RNG(5);
      mb.need(n);
      for (let i = 0; i < n; i++) mb.point(mb.vPts(r(), r(), r(), r(), Math.pow(r(), 2), r(), 0));
      this.snowfallB = mb;
    }
    // ---------- upload ----------
    upload() {
      const E = G.gl3d;
      this.meshes = {
        world: E.mesh(this.world.data()), snow: E.mesh(this.snow.data()), far: E.mesh(this.far.data()), crowd: E.mesh(this.crowdB.data()),
        glows: E.mesh(this.fxB.data()), beams: E.mesh(this.beamB.data()), signs: E.mesh(this.texB.data()), town: E.mesh(this.townB.data()),
        sky: E.mesh(this.skyB.data()), stars: E.mesh(this.starsB.data()), aurora: E.mesh(this.auroraB.data()), snowfall: E.mesh(this.snowfallB.data()),
        record: this.recordB ? E.mesh(this.recordB.data()) : null,
      };
      this.counts = {};
      for (const k in this.meshes) if (this.meshes[k]) this.counts[k] = Math.round(this.meshes[k].tris);
      // free the CPU copies
      this.world = this.snow = this.far = this.crowdB = this.fxB = this.beamB = this.texB = this.townB = this.skyB = this.starsB = this.auroraB = this.snowfallB = null;
      return this;
    }
    // floodlight at a point: the two strongest lights (for the jumper's lighting and his shadows)
    lightAt(p) {
      const res = [];
      for (const L of this.lights) {
        if (!L.beam) continue;
        const l = V3.sub([], L.p, p), d = V3.len(l); V3.scale(l, l, 1 / d);
        const sp = -V3.dot(l, L.d);
        if (sp <= L.cosOut) continue;
        const e = L.I * G.smooth((sp - L.cosOut) / (L.cosIn - L.cosOut)) / (1 + d * d / (L.R * L.R));
        res.push({ L, e, dir: l, d });
      }
      res.sort((a, b) => b.e - a.e);
      return res;
    }
  }
  G.Venue = Venue;
})();
