'use strict';
/* SKISKYTING — the venue, built procedurally from the course: terrain (the trail cut into gentle hills), the
   groomed trail with berms, the stadium snow field, the 30-lane range (mats, target frames with 5 black discs each,
   lane boards, the snow berm, a light gantry), stands with fans, the big screen, finish arch, start hut, the
   penalty loop, fences and banners, floodlight poles along the trail (their light baked into every vertex; beams
   and glows additive), fan groups with torches, a snow-laden spruce forest, mountains, sky, stars, aurora, snowfall.
   Everything merges into a handful of static meshes. Axes as in biathlon_course.js. */
(function () {
  const G = window.G;
  const BI = G.BI;
  const V3 = G.v3;
  const TAU = Math.PI * 2;
  const COL = {
    snow: [0.9, 0.93, 0.98, 0], snowDim: [0.82, 0.86, 0.92, 0], steel: [0.42, 0.45, 0.5, 0], steelD: [0.2, 0.22, 0.26, 0],
    wood: [0.42, 0.27, 0.15, 0], woodD: [0.26, 0.16, 0.09, 0], red: [0.72, 0.1, 0.1, 0], blue: [0.1, 0.24, 0.62, 0], white: [0.92, 0.92, 0.93, 0],
    glass: [1.0, 0.78, 0.45, 0.6], lampOn: [1.0, 0.96, 0.85, 1.0], spruce: [0.06, 0.13, 0.1, 0], spruce2: [0.09, 0.17, 0.13, 0], spruceSnow: [0.78, 0.83, 0.9, 0],
    trunk: [0.18, 0.11, 0.07, 0], dark: [0.05, 0.06, 0.08, 0], mat: [0.1, 0.12, 0.16, 0], plate: [0.92, 0.93, 0.95, 0.07], disc: [0.015, 0.015, 0.02, 0],
    concrete: [0.5, 0.51, 0.53, 0], concreteD: [0.3, 0.31, 0.34, 0], seat: [0.16, 0.22, 0.42, 0], tent: [0.8, 0.16, 0.14, 0.12], screen: [0.02, 0.02, 0.03, 0],
  };
  BI.VCOL = COL;
  // the stadium's flat groomed field
  const ST = { x0: -80, x1: 66, z0: -52, z1: 26 };
  BI.ST = ST;
  BI.TRAIL_HW = 3.0;

  class Venue {
    constructor(C, Q) {
      this.C = C; this.Q = Q || { trees: 1, crowd: 1, beams: 1, snow: 1 };
      this.rng = G.RNG(9091);
      this.lights = []; this.beams = []; this.fanSpots = []; this.lamps = []; this.torches = [];
      // a coarse copy of the lap for distance queries
      const L = C.lap, pts = [];
      for (let s = 0; s <= L.len; s += 2) { const p = L.at(s); pts.push([p.x, p.z, p.y, s]); }
      this.lapPts = pts;
      this.regional = [];
      for (let s = 0; s <= L.len; s += 8) { const p = L.at(s); this.regional.push([p.x, p.z, p.y]); }
      this.buildLights();
      this.bake = this.makeBaker();
    }
    inStadium(x, z, m) { m = m || 0; return x > ST.x0 - m && x < ST.x1 + m && z > ST.z0 - m && z < ST.z1 + m; }
    noise2(x, y) {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const h = (a, b) => { let n = (a * 374761393 + b * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return G.lerp(G.lerp(h(ix, iy), h(ix + 1, iy), sx), G.lerp(h(ix, iy + 1), h(ix + 1, iy + 1), sx), sy) * 2 - 1;
    }
    // distance to the lap and its height there
    trailNear(x, z) {
      let bd = 1e18, bi = 0;
      const P = this.lapPts;
      for (let i = 0; i < P.length; i++) { const dx = P[i][0] - x, dz = P[i][1] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
      return { d: Math.sqrt(bd), y: P[bi][2], s: P[bi][3] };
    }
    natural(x, z) {
      let sw = 0, sy = 0;
      for (const r of this.regional) { const w = 1 / ((r[0] - x) ** 2 + (r[1] - z) ** 2 + 900); sw += w; sy += r[2] * w; }
      const base = sy / sw;
      const rr = Math.hypot(x - 5, z + 55);
      return base + this.noise2(x * 0.013, z * 0.013) * 4 + this.noise2(x * 0.045 + 7, z * 0.045) * 1.2 + Math.max(0, rr - 140) * 0.09 + Math.max(0, rr - 260) * 0.12;
    }
    berm(x, z) {
      // the snow wall behind the targets
      if (Math.abs(x) > 52 || z > -48.5 || z < -62) return 0;
      const fx = G.smooth((52 - Math.abs(x)) / 6), fz = Math.sin(G.clamp((z + 62) / 13.5, 0, 1) * Math.PI);
      return 3.2 * fx * Math.pow(fz, 0.7);
    }
    terrainY(x, z) {
      const T = this.trailNear(x, z);
      const hw = BI.TRAIL_HW;
      let h = this.natural(x, z);
      const w = G.smooth((T.d - hw - 1.4) / 20);
      h = G.lerp(T.y - (T.d < hw + 1.6 ? 0.3 : 0.12), h, w);
      // the stadium is flat (with a soft rim)
      const out = Math.max(ST.x0 - x, x - ST.x1, ST.z0 - z, z - (ST.z1 + 20), 0);
      const ws = G.smooth(out / 22);
      h = G.lerp(-0.06, h, ws);
      return h + this.berm(x, z);
    }
    // ---------- lights ----------
    addLight(p, target, o) {
      const d = V3.norm([], V3.sub([], target, p));
      const L = { p, d, cosIn: Math.cos(o.inner * Math.PI / 180), cosOut: Math.cos(o.outer * Math.PI / 180), I: o.I, col: o.col || [1, 0.95, 0.86], R: o.R || 20, beam: o.beam, cull: (o.R || 20) * 7 };
      this.lights.push(L);
      return L;
    }
    buildLights() {
      const C = this.C, L = C.lap, hw = BI.TRAIL_HW;
      // poles along the forest trail, alternating sides, a little denser in the bends
      let side = 1, s = 6;
      while (s < L.len - 4) {
        const p = L.at(s);
        if (!this.inStadium(p.x, p.z, 6)) {
          const rx = -p.hz, rz = p.hx;
          const bx = p.x + rx * side * (hw + 1.9), bz = p.z + rz * side * (hw + 1.9);
          const head = [p.x + rx * side * (hw - 0.2), p.y + 7.2, p.z + rz * side * (hw - 0.2)];
          const a = L.at(Math.min(L.len, s + 7));
          const target = [a.x, a.y, a.z];
          const lamp = { base: [bx, 0, bz], head, side, s, warm: (s * 7) % 3 < 1 };
          this.lamps.push(lamp);
          lamp.light = this.addLight(head, target, { inner: 32, outer: 66, I: 1.9, R: 5.5, beam: true, col: lamp.warm ? [1, 0.84, 0.62] : [0.9, 0.95, 1.0] });
          side = -side;
        }
        s += 17 - Math.min(5, Math.abs(p.curv) * 60);
      }
      // stadium masts
      this.masts = [];
      for (const [x, z, tx, tz, h] of [[-74, -34, -20, -10, 24], [70, -34, 20, -10, 24], [-62, 40, -15, 12, 22], [62, 40, 15, 12, 22], [0, 44, 0, 6, 22], [-78, 16, -58, 2, 18]]) {
        const head = [x, h, z];
        this.masts.push({ base: [x, 0, z], head, target: [tx, 0, tz] });
        this.addLight(head, [tx, 0, tz], { inner: 26, outer: 50, I: 1.15, R: 24, beam: true });
      }
      // the target gantry: lamps above and in front of the targets
      this.gantry = [];
      for (let x = -36; x <= 36.1; x += 12) {
        const head = [x, 4.2, -44.5];
        this.gantry.push(head);
        this.addLight(head, [x, 0.8, -47.8], { inner: 48, outer: 82, I: 2.0, R: 6 });
      }
      // over the mats, from the stand roof
      for (let x = -30; x <= 30.1; x += 15) this.addLight([x, 9, 24], [x, 0, 3], { inner: 28, outer: 55, I: 0.8, R: 26 });
    }
    makeBaker() {
      const Ls = this.lights;
      return (x, y, z, nx, ny, nz, skyVis) => {
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < Ls.length; i++) {
          const L = Ls[i];
          let lx = L.p[0] - x, ly = L.p[1] - y, lz = L.p[2] - z;
          const d2 = lx * lx + ly * ly + lz * lz;
          if (d2 > L.cull * L.cull) continue;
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
        return [r * k, g * k, b * k, skyVis == null ? 1 : skyVis];
      };
    }
    // light for a dynamic object at p: the strongest lights (dir towards the light, intensity)
    lightAt(p, n) {
      const res = [];
      for (const L of this.lights) {
        const l = V3.sub([], L.p, p), d = V3.len(l);
        if (d > L.cull) continue;
        V3.scale(l, l, 1 / d);
        const sp = -V3.dot(l, L.d);
        if (sp <= L.cosOut) continue;
        const e = L.I * G.smooth((sp - L.cosOut) / (L.cosIn - L.cosOut)) / (1 + d * d / (L.R * L.R));
        if (e > 0.01) res.push({ e, dir: l, col: L.col, L });
      }
      res.sort((a, b) => b.e - a.e);
      return res.slice(0, n || 3);
    }
    // ---------- build ----------
    build() {
      const t0 = Date.now();
      const bk = (x, y, z, nx, ny, nz) => this.bake(x, y, z, nx, ny, nz, 1);
      this.world = new G.MeshBuilder('world', { bake: bk });
      this.trees = new G.MeshBuilder('world', { bake: bk });
      this.snow = new G.MeshBuilder('snow', { bake: bk });
      this.far = new G.MeshBuilder('world');
      this.crowdB = new G.MeshBuilder('crowd');
      this.fxB = new G.MeshBuilder('fx');
      this.beamB = new G.MeshBuilder('fx');
      this.texB = new G.MeshBuilder('fx');
      this.townB = new G.MeshBuilder('fx');
      this.signs = BI.signsAtlas();
      this.buildTerrain();
      this.buildTrail();
      this.buildStadiumSnow();
      this.buildLamps();
      this.buildRange();
      this.buildStands();
      this.buildStadiumFurniture();
      this.buildFans();
      this.buildForest();
      this.buildMountains();
      this.buildTown();
      this.buildSky();
      this.buildAurora();
      this.buildSnowfall();
      this.buildTime = Date.now() - t0;
      return this;
    }
    buildTerrain() {
      const mb = this.world;
      const xs = [], zs = [];
      for (let x = -280; x <= 280;) { xs.push(x); const ax = Math.abs(x - 0); x += ax < 120 ? 4 : ax < 190 ? 8 : 16; }
      for (let z = -320; z <= 200;) { zs.push(z); const az = Math.abs(z + 50); z += az < 130 ? 4 : az < 200 ? 8 : 16; }
      const nx = xs.length, nz = zs.length;
      const Y = new Float32Array(nx * nz);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) Y[i * nz + j] = this.terrainY(xs[i], zs[j]);
      this.tX = xs; this.tZ = zs; this.tY = Y;
      for (let i = 0; i < nx - 1; i++) {
        mb.need(nz * 2);
        const ia = [], ib = [];
        for (let j = 0; j < nz; j++) {
          for (const [ii, arr] of [[i, ia], [i + 1, ib]]) {
            const x = xs[ii], z = zs[j], y = Y[ii * nz + j];
            const i0 = Math.max(0, ii - 1), i1 = Math.min(nx - 1, ii + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz - 1, j + 1);
            const n = V3.norm([], [-(Y[i1 * nz + j] - Y[i0 * nz + j]) / (xs[i1] - xs[i0]), 1, -(Y[ii * nz + j1] - Y[ii * nz + j0]) / (zs[j1] - zs[j0])]);
            const steep = 1 - n[1];
            const far = G.smooth((Math.hypot(x, z + 50) - 160) / 200);
            const sh = 0.86 - steep * 1.1 - far * 0.12 + this.noise2(x * 0.05, z * 0.05) * 0.04;
            arr.push(mb.vWorld(x, y, z, n[0], n[1], n[2], [sh * 0.96, sh * 0.99, sh * 1.04, 0], this.bake(x, y, z, n[0], n[1], n[2], 1)));
          }
        }
        for (let j = 0; j < nz - 1; j++) mb.quadI(ia[j], ib[j], ib[j + 1], ia[j + 1]);
      }
    }
    // height of the ground (bilinear on the terrain grid; exact on paths)
    groundY(x, z) {
      const xs = this.tX, zs = this.tZ, nz = zs.length;
      let i = 0, j = 0;
      while (i < xs.length - 2 && xs[i + 1] < x) i++;
      while (j < zs.length - 2 && zs[j + 1] < z) j++;
      const fx = G.clamp((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1), fz = G.clamp((z - zs[j]) / (zs[j + 1] - zs[j]), 0, 1);
      const Y = this.tY;
      return G.lerp(G.lerp(Y[i * nz + j], Y[(i + 1) * nz + j], fx), G.lerp(Y[i * nz + j + 1], Y[(i + 1) * nz + j + 1], fx), fz);
    }
    // a strip of trail snow along a path (s0..s1), with berms; kind for the shader
    trailStrip(path, s0, s1, hw, kind, lift, closed) {
      const mb = this.snow;
      const lat = [-hw - 1.6, -hw - 0.7, -hw];
      const NI = 8;
      for (let k = 1; k < NI; k++) lat.push(-hw + 2 * hw * k / NI);
      lat.push(hw, hw + 0.7, hw + 1.6);
      const lift2 = (z) => (Math.abs(z) > hw + 1.2 ? -0.12 : Math.abs(z) > hw + 0.3 ? 0.22 : Math.abs(z) > hw - 0.01 ? 0.04 : 0);
      let prev = null;
      const step = 1.0;
      const rows = [];
      for (let s = s0; s <= s1 + 1e-6; s += step) rows.push(Math.min(s, s1));
      if (rows[rows.length - 1] < s1 - 0.01) rows.push(s1);
      for (const s of rows) {
        const p = path.at(s);
        const rx = -p.hz, rz = p.hx;
        const row = lat.map((z) => {
          const x = p.x + rx * z, zz = p.z + rz * z;
          const y = p.y + lift2(z) + (lift || 0);
          const tilt = Math.abs(z) > hw ? Math.sign(z) * (Math.abs(z) > hw + 1.0 ? 0.3 : -0.4) : 0;
          const n = V3.norm([], [rx * tilt - p.hx * p.grade * BI.VEX, 1, rz * tilt - p.hz * p.grade * BI.VEX]);
          return { p: [x, y, zz], n, c: Math.abs(z) > hw ? COL.snowDim : COL.snow, aux: [s, z, hw, kind] };
        });
        if (prev) this.strip(mb, prev, row);
        prev = row;
      }
      mb.aux = [0, 0, 0, 0];
    }
    strip(mb, A, B) {
      mb.need(A.length * 2);
      const put = (v) => { mb.aux = v.aux; return mb.vWorld(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], v.c, this.bake(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], 1)); };
      const ia = A.map(put), ib = B.map(put);
      for (let k = 0; k < A.length - 1; k++) mb.quadI(ia[k], ib[k], ib[k + 1], ia[k + 1]);
    }
    buildTrail() {
      const C = this.C, L = C.lap;
      // the forest part of the lap (outside the stadium field)
      let a = 0, b = L.len;
      while (a < L.len && this.inStadium(L.at(a).x, L.at(a).z, -3)) a += 0.5;
      while (b > 0 && this.inStadium(L.at(b).x, L.at(b).z, -3)) b -= 0.5;
      this.lapOut = [a, b];
      this.trailStrip(L, a, b, BI.TRAIL_HW, 0, 0.0);
      // the penalty loop: a narrower strip on the stadium field
      this.trailStrip(C.loop, 0, C.loop.len, 1.9, 3, 0.03);
    }
    buildStadiumSnow() {
      const mb = this.snow;
      const xs = [], zs = [];
      for (let x = ST.x0; x <= ST.x1 + 0.01; x += 2) xs.push(x);
      for (let z = ST.z0; z <= ST.z1 + 0.01; z += 2) zs.push(z);
      for (let i = 0; i < xs.length - 1; i++) {
        mb.need(zs.length * 2);
        const ia = [], ib = [];
        for (let j = 0; j < zs.length; j++) for (const [ii, arr] of [[i, ia], [i + 1, ib]]) {
          const x = xs[ii], z = zs[j];
          // groomed lanes along the stadium (kind 1) south of the mats, untouched snow on the range (kind 2)
          const kind = z < -1 ? 2 : 1;
          mb.aux = [x, z - 12, 1e3, kind];
          const y = this.berm(x, z) * 0;
          arr.push(mb.vWorld(x, y, z, 0, 1, 0, kind === 2 ? [0.92, 0.95, 1.0, 0] : COL.snow, this.bake(x, y, z, 0, 1, 0, 1)));
        }
        for (let j = 0; j < zs.length - 1; j++) mb.quadI(ia[j], ib[j], ib[j + 1], ia[j + 1]);
      }
      mb.aux = [0, 0, 0, 0];
    }
    // ---------- light poles, beams, glows ----------
    buildLamps() {
      const mb = this.world;
      for (const Lp of this.lamps) {
        const gy = this.groundY(Lp.base[0], Lp.base[2]);
        Lp.base[1] = gy;
        const top = [Lp.base[0], Lp.head[1] + 0.4, Lp.base[2]];
        mb.beam([Lp.base[0], gy - 0.5, Lp.base[2]], top, 0.09, 0.09, COL.steelD);
        mb.beam(top, [Lp.head[0], Lp.head[1] + 0.3, Lp.head[2]], 0.05, 0.05, COL.steelD);
        mb.box(Lp.head, [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.28, 0.1, 0.28, COL.steelD);
        mb.box([Lp.head[0], Lp.head[1] - 0.12, Lp.head[2]], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.2, 0.03, 0.2, COL.lampOn);
        this.glow([Lp.head[0], Lp.head[1] - 0.2, Lp.head[2]], Lp.warm ? [1, 0.86, 0.62] : [0.9, 0.95, 1], 1.1, 1.1, 0.005, 0, Lp.s);
        if (this.Q.beams) this.beamCone(Lp.head, Lp.light.p.map((v, i) => v + Lp.light.d[i] * 9), 0.6, 0.1, Lp.s);
      }
      for (const M of this.masts) {
        const b = M.base, h = M.head;
        mb.beam([b[0], -1, b[2]], [h[0], h[1] - 0.6, h[2]], 0.28, 0.28, COL.steel);
        const d = V3.norm([], V3.sub([], M.target, h)), right = V3.norm([], V3.cross([], d, [0, 1, 0])), up = V3.cross([], right, d);
        mb.box(V3.madd([], h, d, -0.25), right, up, V3.scale([], d, -1), 2.2, 1.2, 0.18, COL.steelD);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
          const p = V3.add([], h, V3.add([], V3.scale([], right, (i - 1.5) * 0.95), V3.scale([], up, (j - 0.5) * 0.95)));
          mb.box(V3.madd([], p, d, -0.05), right, up, V3.scale([], d, -1), 0.36, 0.36, 0.06, COL.lampOn);
          this.glow(V3.madd([], p, d, 0.15), [1, 0.95, 0.85], 1.9, 1.1, 0.006, 0, i * 3 + j);
        }
        if (this.Q.beams) this.beamCone(h, M.target, 0.5, 0.13, b[0]);
      }
      // the target gantry
      mb.beam([-40, 4.6, -44.5], [40, 4.6, -44.5], 0.12, 0.12, COL.steelD);
      for (const x of [-40, 0, 40]) mb.beam([x, -0.5, -45], [x, 4.7, -44.5], 0.12, 0.12, COL.steelD);
      for (const h of this.gantry) { mb.box(h, [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.5, 0.1, 0.25, COL.steelD); this.glow([h[0], h[1] - 0.15, h[2]], [1, 0.96, 0.9], 0.9, 0.9, 0.004, 0, h[0]); }
    }
    beamCone(p, t, ang, I, seed) {
      const mb = this.beamB;
      const d = V3.sub([], t, p), L = V3.len(d) * 1.08;
      V3.norm(d, d);
      const right = V3.norm([], V3.cross([], d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), up = V3.cross([], right, d);
      const n = 12, rings = 5;
      mb.need((n + 1) * (rings + 1));
      const grid = [];
      for (let k = 0; k <= rings; k++) {
        const f = k / rings, r = 0.25 + Math.tan(ang) * L * f, c = V3.madd([], p, d, L * f);
        const row = [];
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU, off = V3.add([], V3.scale([], right, Math.cos(a) * r), V3.scale([], up, Math.sin(a) * r));
          const nrm = V3.norm([], V3.sub([], off, V3.scale([], d, Math.tan(ang) * r)));
          row.push(mb.vFx(c[0] + off[0], c[1] + off[1], c[2] + off[2], i / n, f, [1, 0.95, 0.85, 1], nrm[0], nrm[1], nrm[2], I));
        }
        grid.push(row);
      }
      for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) mb.quadI(grid[k][i], grid[k + 1][i], grid[k + 1][i + 1], grid[k][i + 1]);
      this.beams.push({ p, d, cos: Math.cos(ang * 0.8), I: I * 1.6, seed });
    }
    glow(p, col, size, inten, minK, kind, phase) {
      const mb = this.fxB;
      mb.need(4);
      const c = [col[0], col[1], col[2], inten];
      const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => mb.vFx(p[0], p[1], p[2], u, v, c, size, minK || 0.004, kind || 0, phase || 0));
      mb.quadI(ids[0], ids[1], ids[2], ids[3]);
    }
    // a textured sign: bottom edge a->b, height h; emissive = lit from inside; both = readable from behind too
    sign(frame, a, b, h, emissive, tint, both) {
      const F = this.signs.frames[frame];
      if (!F) return;
      const mb = this.texB, c = tint || [1, 1, 1, 1], e = emissive ? 1 : 0;
      const quad = (a, b, u0, u1) => {
        mb.need(4);
        const i0 = mb.vFx(a[0], a[1], a[2], u0, F.v1, c, e), i1 = mb.vFx(b[0], b[1], b[2], u1, F.v1, c, e);
        const i2 = mb.vFx(b[0], b[1] + h, b[2], u1, F.v0, c, e), i3 = mb.vFx(a[0], a[1] + h, a[2], u0, F.v0, c, e);
        mb.quadI(i0, i1, i2, i3);
      };
      quad(a, b, F.u0, F.u1);
      if (both) { const d = V3.norm([], V3.sub([], b, a)), n = V3.scale([], V3.norm([], V3.cross([], d, [0, 1, 0])), 0.02); quad(V3.sub([], b, n), V3.sub([], a, n), F.u0, F.u1); }
    }
    // ---------- the range ----------
    buildRange() {
      const mb = this.world;
      const TZ = BI.TARGET_Z, sp = BI.TGT.spacing / 1000, rB = BI.TGT.rBlack / 1000;
      this.targetY = 0.82;
      for (let k = 1; k <= BI.LANES; k++) {
        const x = BI.laneX(k);
        // the mat and its lane board
        mb.box([x, 0.02, BI.MAT_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.85, 0.025, 1.25, k % 2 ? COL.mat : [0.14, 0.1, 0.12, 0]);
        mb.box([x - 1.375, 0.35, BI.MAT_Z + 0.4], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.025, 0.35, 0.025, COL.steelD);
        this.sign('lane' + k, [x - 1.33, 0.52, BI.MAT_Z + 1.3], [x - 0.95, 0.52, BI.MAT_Z + 1.3], 0.27, false, null, true);
        mb.beam([x - 1.14, 0, BI.MAT_Z + 1.3], [x - 1.14, 0.52, BI.MAT_Z + 1.3], 0.015, 0.015, COL.steelD);
        // the target: a frame, a white plate, five black discs; the lane number above
        const ty = this.targetY;
        mb.box([x, ty, TZ - 0.12], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.6, 0.22, 0.1, COL.dark);
        mb.box([x, ty - 0.55, TZ - 0.12], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.55, 0.33, 0.12, [0.12, 0.16, 0.14, 0]);
        mb.quad([x - 0.52, ty - 0.16, TZ - 0.01], [x + 0.52, ty - 0.16, TZ - 0.01], [x + 0.52, ty + 0.16, TZ - 0.01], [x - 0.52, ty + 0.16, TZ - 0.01], COL.plate, [0, 0, 1]);
        for (let i = 0; i < 5; i++) this.disc([x + (i - 2) * sp, ty, TZ], rB, COL.disc);
        // snow lying on the frame top
        mb.box([x, ty + 0.235, TZ - 0.12], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.6, 0.025, 0.11, COL.snow);
        this.sign('lane' + k, [x - 0.18, ty + 0.3, TZ - 0.05], [x + 0.18, ty + 0.3, TZ - 0.05], 0.26, false);
      }
      // wind flag poles on the range (the flags themselves are animated)
      this.flagPoles = [];
      for (const x of [-34, -20, -7, 7, 20, 34]) for (const z of [TZ + 1.5, -24]) {
        const h = z < -30 ? 3.2 : 4.2;
        mb.beam([x, -0.3, z], [x, h, z], 0.03, 0.03, COL.white);
        this.flagPoles.push([x, h, z]);
      }
      // the snow berm's top edge with a dark fence (safety) and the forest behind
      mb.box([0, 3.4, -57], [1, 0, 0], [0, 1, 0], [0, 0, 1], 50, 0.6, 0.15, COL.woodD);
    }
    disc(c, r, col) {
      const mb = this.world, n = 14;
      mb.need(n + 1);
      const ct = mb.vWorld(c[0], c[1], c[2], 0, 0, 1, col);
      const ring = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; ring.push(mb.vWorld(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2], 0, 0, 1, col)); }
      for (let i = 0; i < n; i++) mb.tri(ct, ring[i], ring[(i + 1) % n]);
    }
    // ---------- stands, crowd, big screen ----------
    buildStands() {
      const mb = this.world, r = this.rng, q = this.Q.crowd;
      const x0 = -44, x1 = 44, rows = q >= 1 ? 11 : 7;
      for (let k = 0; k < rows; k++) {
        const z = 28 + k * 0.95, y = 0.7 + k * 0.58;
        mb.box([(x0 + x1) / 2, y - 0.32, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], (x1 - x0) / 2, 0.32 + (k === 0 ? 0.4 : 0), 0.48, k % 2 ? COL.concrete : COL.concreteD);
        for (let x = x0 + 0.4; x < x1 - 0.4; x += 0.62 + r() * 0.1) {
          if (Math.abs(x) < 2.2) continue;   // the stairs
          if (r() < 0.06 / q) continue;
          this.fan([x + (r() - 0.5) * 0.12, y, z + (r() - 0.5) * 0.1], 0, [0, 0.3, -0.95]);
        }
      }
      const zb = 28 + rows * 0.95 + 0.5;
      mb.box([0, rows * 0.29 + 2.5, zb], [1, 0, 0], [0, 1, 0], [0, 0, 1], (x1 - x0) / 2, rows * 0.29 + 3, 0.3, COL.concreteD);
      // roof on pillars, lamps under it
      const ry = rows * 0.58 + 5.5;
      mb.box([0, ry, 27 + rows * 0.48], [1, 0, 0], [0, 1, 0], [0, 0, 1], (x1 - x0) / 2 + 2, 0.22, rows * 0.48 + 2.5, COL.steelD);
      for (let x = x0; x <= x1 + 0.1; x += 11) mb.beam([x, 0, zb - 0.2], [x, ry, zb - 0.2], 0.16, 0.16, COL.steel);
      for (let x = x0 + 4; x < x1; x += 8) this.glow([x, ry - 0.3, 26.5], [1, 0.92, 0.78], 1.0, 0.9, 0.004, 0, x);
      // banners on the stand front
      for (let x = x0; x < x1 - 5; x += 6.4) this.sign('ad' + Math.floor(r() * this.signs.ADS), [x + 6, 0.25, 27.45], [x, 0.25, 27.45], 0.75, true);
      // the big screen, north-east of the range, facing the stands
      const sc = { c: [60, 0, -14], w: 13, h: 7.3, y0: 5.5 };
      const dir = V3.norm([], [0 - sc.c[0], 0, 34 - sc.c[2]]), right = [-dir[2], 0, dir[0]];
      sc.dir = dir; sc.right = right;
      const ctr = [sc.c[0], sc.y0 + sc.h / 2, sc.c[2]];
      mb.box(V3.madd([], ctr, dir, -0.35), right, [0, 1, 0], V3.scale([], dir, -1), sc.w / 2 + 0.4, sc.h / 2 + 0.4, 0.3, COL.dark);
      for (const s of [-1, 1]) mb.beam([ctr[0] + right[0] * s * 4, -0.5, ctr[2] + right[2] * s * 4], [ctr[0] + right[0] * s * 4, sc.y0, ctr[2] + right[2] * s * 4], 0.25, 0.25, COL.steel);
      sc.corners = [
        V3.add([], [sc.c[0], sc.y0, sc.c[2]], V3.scale([], right, sc.w / 2)), V3.add([], [sc.c[0], sc.y0, sc.c[2]], V3.scale([], right, -sc.w / 2)),
      ];
      this.screen = sc;
    }
    fan(p, yaw, n) {
      const r = this.rng, mb = this.crowdB;
      const T = G.TEX, v = Math.floor(r() * T.CROWD_COLS * T.CROWD_ROWS), col = v % T.CROWD_COLS, row = Math.floor(v / T.CROWD_COLS);
      const u0 = col / (T.CROWD_COLS * 2), u1 = (col + 1) / (T.CROWD_COLS * 2), v0 = row / T.CROWD_ROWS, v1 = (row + 1) / T.CROWD_ROWS;
      const w = 0.62, h = 1.24;
      const aux = [r(), r(), yaw + (r() - 0.5) * 0.04, 0];
      const lg = this.bake(p[0], p[1] + 1, p[2], n[0], n[1], n[2], 1);
      mb.need(4);
      const a = mb.vCrowd(p[0], p[1], p[2], -w / 2, 0, u0, v1, aux, lg), b = mb.vCrowd(p[0], p[1], p[2], w / 2, 0, u1, v1, aux, lg);
      const c = mb.vCrowd(p[0], p[1], p[2], w / 2, h, u1, v0, aux, lg), d = mb.vCrowd(p[0], p[1], p[2], -w / 2, h, u0, v0, aux, lg);
      mb.quadI(a, b, c, d);
      this.fanN = (this.fanN || 0) + 1;
    }
    // ---------- finish, start, loop, fences ----------
    buildStadiumFurniture() {
      const mb = this.world, r = this.rng;
      // finish arch over the track at x = 0
      for (const z of [12.2, 24]) { mb.box([0, 2.9, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.3, 2.9, 0.3, COL.blue); }
      mb.box([0, 6.2, 18.1], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.35, 0.45, 6.3, COL.blue);
      this.sign('maal', [0.4, 5.75, 13], [0.4, 5.75, 23.2], 0.9, true);
      this.sign('maal', [-0.4, 5.75, 23.2], [-0.4, 5.75, 13], 0.9, true);
      this.finishClock = [0.45, 4.6, 18.1];
      // a red finish line painted across
      mb.quad([-0.08, 0.025, 12.4], [0.08, 0.025, 12.4], [0.08, 0.025, 23.8], [-0.08, 0.025, 23.8], [0.85, 0.08, 0.08, 0.2], [0, 1, 0]);
      for (let z = 13; z < 24; z += 2.2) this.glow([0.2, 5.4, z], [1, 0.95, 0.85], 0.5, 0.7, 0.003, 1, z);
      // the start hut and gate
      mb.box([-9, 1.4, 25.2], [1, 0, 0], [0, 1, 0], [0, 0, 1], 2.2, 1.4, 1.6, COL.wood);
      mb.box([-9, 3.0, 25.2], [1, 0, 0], [0, 1, 0], [0, 0, 1], 2.5, 0.2, 1.9, COL.white, { taperX: 0.2, taperZ: 0.3 });
      mb.box([-9, 1.5, 23.58], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1.4, 0.5, 0.04, COL.glass);
      this.sign('start', [-7.6, 2.75, 23.55], [-10.4, 2.75, 23.55], 0.5, true);
      for (const z of [16.2, 19.8]) mb.box([-6, 0.6, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.08, 0.6, 0.08, COL.red);
      this.startGate = [-6, 0.8, 18];
      // fences along the track and the range lane (posts + a rope), banners on the outer fence
      const fence = (xa, xb, z, h, ads) => {
        for (let x = xa; x <= xb + 0.01; x += 3) mb.beam([x, 0, z], [x, h, z], 0.025, 0.025, COL.steelD);
        mb.beam([xa, h - 0.05, z], [xb, h - 0.05, z], 0.012, 0.012, COL.blue);
        if (ads) for (let x = xa; x < xb - 4; x += 4.2) this.sign('ad' + Math.floor(r() * this.signs.ADS), [x, 0.05, z + 0.03], [x + 4, 0.05, z + 0.03], 0.7, false, null, true);
      };
      fence(-60, 52, 25.6, 0.85, true);
      fence(-44, 42, 12.3, 0.8, false);
      fence(-44, 42, 5.2, 0.7, false);
      // the penalty loop: an inner rope, a counting booth, a sign
      const LC = this.C.loopC, LR = this.C.loopR;
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; mb.beam([LC[0] + Math.cos(a) * (LR[0] - 2.4), 0, LC[1] + Math.sin(a) * (LR[1] - 2.4)], [LC[0] + Math.cos(a) * (LR[0] - 2.4), 0.7, LC[1] + Math.sin(a) * (LR[1] - 2.4)], 0.025, 0.025, COL.red); }
      mb.box([LC[0], 1.1, LC[1]], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1.4, 1.1, 1.0, COL.wood);
      mb.box([LC[0], 2.35, LC[1]], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1.6, 0.12, 1.2, COL.white);
      this.glow([LC[0], 1.6, LC[1] + 1.05], [1, 0.75, 0.45], 0.7, 0.7, 0.003, 1, 3);
      this.sign('straff', [LC[0] - 2.4, 2.6, LC[1] + 0.2], [LC[0] + 2.4, 2.6, LC[1] + 0.2], 0.6, true, null, true);
      // flags around the stadium
      const nats = Object.keys(BI.NATS);
      for (let i = 0; i < 16; i++) {
        const x = -54 + i * 7.2, z = 46;
        mb.beam([x, 0, z], [x, 9, z], 0.05, 0.05, COL.white);
        this.sign('flag' + nats[i % nats.length], [x, 7.7, z], [x + 1.9, 7.7, z], 1.25, false, null, true);
      }
      // tents with warm light behind the stands (waffles!)
      for (let i = 0; i < 3; i++) {
        const x = -30 + i * 30, z = 52;
        mb.box([x, 1.3, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 3, 1.3, 2.3, COL.tent);
        mb.box([x, 2.9, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 3.3, 0.3, 2.6, COL.white, { taperX: 0.3, taperZ: 0.3 });
        this.glow([x, 1.6, z - 2.4], [1, 0.7, 0.4], 1.6, 0.8, 0.003, 1, i);
      }
    }
    // ---------- fans along the trail with torches and flags ----------
    buildFans() {
      const C = this.C, L = C.lap, r = this.rng, q = this.Q.crowd;
      const spots = [[0.2, 0.27, 1], [0.58, 0.64, -1], [0.38, 0.41, 1], [0.86, 0.9, 1]];
      for (const [f0, f1, side] of spots) {
        const s0 = L.len * f0, s1 = L.len * f1;
        this.fanSpots.push({ s0, s1, side, p: (() => { const p = L.at((s0 + s1) / 2); return [p.x, p.y, p.z]; })() });
        for (let s = s0; s < s1; s += 0.7) {
          const p = L.at(s), rx = -p.hz, rz = p.hx;
          for (let k = 0; k < (q >= 1 ? 3 : 2); k++) {
            if (r() < 0.3) continue;
            const off = side * (BI.TRAIL_HW + 2.1 + k * 0.8 + r() * 0.3);
            const x = p.x + rx * off, z = p.z + rz * off;
            const gy = this.groundY(x, z);
            const yaw = Math.atan2(p.hz, p.hx) / TAU;
            this.fan([x, gy - 0.05, z], yaw, [-rx * side, 0.3, -rz * side]);
          }
          // torches every few metres on the trail side
          if (Math.floor(s / 4.5) !== Math.floor((s - 0.7) / 4.5)) {
            const off = -side * (BI.TRAIL_HW + 1.4), x = p.x + rx * off, z = p.z + rz * off, gy = this.groundY(x, z);
            this.world.beam([x, gy - 0.2, z], [x, gy + 1.3, z], 0.03, 0.03, COL.woodD);
            this.glow([x, gy + 1.42, z], [1, 0.62, 0.25], 0.45, 1.2, 0.0035, 2, s);
            this.torches.push([x, gy + 1.42, z]);
          }
        }
      }
      // km boards
      for (const km of [1, 2, 3]) {
        const s = (km * 1000 - C.start.real) / L.D;
        if (s <= 0 || s >= L.len) continue;
        const p = L.at(s), rx = -p.hz, rz = p.hx, off = BI.TRAIL_HW + 1.2;
        const x = p.x + rx * off, z = p.z + rz * off, gy = this.groundY(x, z);
        this.world.beam([x, gy, z], [x, gy + 1.6, z], 0.03, 0.03, COL.steelD);
        this.sign('km' + km, [x - p.hx * 0.45, gy + 1.6, z - p.hz * 0.45], [x + p.hx * 0.45, gy + 1.6, z + p.hz * 0.45], 0.45, false, null, true);
      }
    }
    // ---------- the forest ----------
    buildForest() {
      const r = G.RNG(77), dens = this.Q.trees;
      let n = 0;
      const cell = 6.8 / Math.sqrt(dens);
      for (let x = -250; x < 250; x += cell) for (let z = -300; z < 170; z += cell) {
        const px = x + (r() - 0.5) * cell * 0.95, pz = z + (r() - 0.5) * cell * 0.95;
        if (this.inStadium(px, pz, 7)) continue;
        if (px > -50 && px < 50 && pz > 25 && pz < 62) continue;      // behind the stands (tents, parking)
        const dc = Math.hypot(px - 5, pz + 50);
        if (dc > 270) continue;
        const T = this.trailNear(px, pz);
        if (T.d < BI.TRAIL_HW + 2.6) continue;
        if (Math.hypot(px - this.C.elk.p[0], pz - this.C.elk.p[2]) < 7.5) continue;   // the elk's clearing
        const near = T.d < 22;
        const clearing = this.noise2(px * 0.02 + 3, pz * 0.02) + this.noise2(px * 0.07, pz * 0.07) * 0.3;
        if (!near && (clearing < -0.35 || r() > 0.9 - dc / 600)) continue;
        if (near && r() > 0.92) continue;
        if (dc > 150 && r() < 0.35) continue;
        const gy = this.terrainY(px, pz);
        const h = (near ? 7 + r() * 8 : 8 + r() * 10) * (1 - 0.2 * G.smooth((dc - 150) / 120));
        this.tree([px, gy - 0.2, pz], h, r, T.d < 34 || dc < 95, T.d - BI.TRAIL_HW - 0.9);
        n++;
      }
      this.treeN = n;
    }
    tree(p, h, r, near, maxR) {
      const mb = this.trees;
      const tiers = near ? (h > 11 ? 4 : 3) : 2, n = near ? 6 : 5;
      const rot = r() * 3, lean = (r() - 0.5) * 0.04;
      mb.need(tiers * (n * 2 + 1) + 4);
      const bk = (x, y, z, nx, ny, nz, sv) => this.bake(x, y, z, nx, ny, nz, sv);
      for (let t = 0; t < tiers; t++) {
        const f0 = 0.05 + t * (0.82 / tiers), f1 = Math.min(1.04, f0 + (t === tiers - 1 ? 0.42 : 0.33));
        const rad = Math.min(maxR || 99, h * 0.24 * (1 - t / (tiers + 0.7)) * (0.88 + r() * 0.24));
        const top = t === tiers - 1;
        const ax = p[0] + lean * h * f1, az = p[2], ay = p[1] + h * f1;
        const apex = mb.vWorld(ax, ay, az, 0, 1, 0, COL.spruceSnow, bk(ax, ay, az, 0, 1, 0, 1));
        // an upper ring (snow lying on the branches), the lower ring (drooping tips: dark, some snowy)
        const ring = [], ring2 = [];
        for (let i = 0; i < n; i++) {
          const a = rot + t * 0.5 + (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          const y0 = p[1] + h * f0 - (i % 2) * 0.22;
          const x0 = p[0] + ca * rad, z0 = p[2] + sa * rad;
          const tip = i % 3 === 0 ? [0.72, 0.77, 0.83, 0] : i % 2 ? COL.spruce : COL.spruce2;
          ring.push(mb.vWorld(x0, y0, z0, ca, 0.35, sa, tip, bk(x0, y0 + 0.3, z0, ca, 0.35, sa, 0.75)));
          const k2 = 0.62, y2 = p[1] + h * (f0 + (f1 - f0) * 0.34);
          const x2 = p[0] + ca * rad * k2, z2 = p[2] + sa * rad * k2;
          ring2.push(mb.vWorld(x2, y2, z2, ca * 0.45, 1, sa * 0.45, top || t >= tiers - 2 ? COL.spruceSnow : [0.66, 0.72, 0.78, 0], bk(x2, y2, z2, ca * 0.45, 1, sa * 0.45, 1)));
        }
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          mb.tri(apex, ring2[i], ring2[j]);
          mb.quadI(ring2[i], ring[i], ring[j], ring2[j]);
        }
      }
    }
    // ---------- far away ----------
    buildMountains() {
      const mb = this.far;
      const cx = 0, cz = -50;
      const rings = [[6800, 1100, 0.55], [4200, 700, 0.72], [2400, 380, 0.85]];
      const r = G.RNG(11);
      rings.forEach(([R, amp, shade], ri) => {
        const n = 200, pts = [], ph = r() * 10;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU;
          let hgt = amp * (0.35 + 0.65 * Math.abs(this.noise2(a * 3.1 + ph, ri * 7.3))) + amp * 0.5 * Math.pow(Math.abs(this.noise2(a * 9 + ph * 2, ri)), 1.5);
          hgt *= 1 - 0.5 * Math.pow(Math.max(0, Math.cos(a - 0.6)), 4);
          pts.push([cx + Math.cos(a) * R, hgt - 120, cz + Math.sin(a) * R]);
        }
        mb.need((n + 1) * 3);
        const rows = [[], [], []];
        for (let i = 0; i <= n; i++) {
          const p = pts[i];
          const toC = V3.norm([], [cx - p[0], 0, cz - p[2]]);
          const pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(n, i + 1)];
          const tilt = (pb[1] - pa[1]) / (2 * R * TAU / n);
          const side = V3.norm([], V3.cross([], toC, [0, 1, 0]));
          const nrm = V3.norm([], V3.add([], V3.add([], toC, [0, 0.9, 0]), V3.scale([], side, -tilt * 1.2)));
          const snow = [0.78 * shade, 0.83 * shade, 0.92 * shade, 0], rock = [0.22 * shade, 0.25 * shade, 0.3 * shade, 0], base = [0.06, 0.08, 0.11, 0];
          rows[0].push(mb.vWorld(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], snow, [0, 0, 0, 1]));
          rows[1].push(mb.vWorld(p[0] + toC[0] * R * 0.02, p[1] * 0.55 - 80, p[2] + toC[2] * R * 0.02, nrm[0], nrm[1] * 0.6, nrm[2], ri === 2 ? rock : snow, [0, 0, 0, 0.8]));
          rows[2].push(mb.vWorld(p[0] + toC[0] * R * 0.04, -260, p[2] + toC[2] * R * 0.04, toC[0], 0.3, toC[2], base, [0, 0, 0, 0.5]));
        }
        for (let i = 0; i < n; i++) { mb.quadI(rows[1][i], rows[0][i], rows[0][i + 1], rows[1][i + 1]); mb.quadI(rows[2][i], rows[1][i], rows[1][i + 1], rows[2][i + 1]); }
      });
    }
    buildTown() {
      const r = G.RNG(19), mb = this.townB;
      const add = (x, y, z, col, size) => {
        mb.need(4);
        const c = [col[0], col[1], col[2], 1];
        const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v], k) => mb.vFx(x, y, z, u, v, c, size, 0.0016, 1, k ? 0 : r()));
        mb.quadI(ids[0], ids[1], ids[2], ids[3]);
      };
      // a valley town to the south-east, beyond the stadium
      for (let i = 0; i < 700; i++) {
        const a = 0.25 + (r() - 0.5) * 0.9, d = 700 + Math.pow(r(), 0.7) * 2200;
        const x = Math.cos(a) * d, z = 60 + Math.sin(a) * d;
        add(x, -40 + this.noise2(x * 0.002, z * 0.002) * 30 + r() * 5, z, r() < 0.8 ? [1, 0.72, 0.38] : [0.75, 0.85, 1], 1.2 + r() * 1.5);
      }
    }
    buildSky() {
      const mb = new G.MeshBuilder('world');
      const n = 28, m = 14, grid = [];
      for (let j = 0; j <= m; j++) {
        const el = -0.25 + (j / m) * (Math.PI / 2 + 0.25), row = [];
        mb.need(n + 1);
        for (let i = 0; i <= n; i++) { const az = (i / n) * TAU; row.push(mb.vWorld(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el), 0, 1, 0, [0, 0, 0, 0], [0, 0, 0, 0])); }
        grid.push(row);
      }
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) mb.quadI(grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]);
      this.skyB = mb;
      const st = new G.MeshBuilder('pts'), r = G.RNG(3);
      st.need(2400);
      for (let i = 0; i < 2400; i++) {
        const z = r() * 0.97 + 0.03, a = r() * TAU, rr = Math.sqrt(1 - z * z), big = Math.pow(r(), 6);
        st.point(st.vPts(Math.cos(a) * rr, z, Math.sin(a) * rr, r(), big, 0.25 + 0.75 * Math.pow(r(), 2) + big * 0.5, 0));
      }
      this.starsB = st;
    }
    buildAurora() {
      const r = G.RNG(31);
      const curtains = [
        { c: [400, 0, -5200], len: 9000, ang: 0.15, h0: 1500, h1: 3600, I: 1.0 }, { c: [2600, 0, -3600], len: 6000, ang: 0.55, h0: 1300, h1: 3000, I: 0.75 },
        { c: [-1800, 0, -6200], len: 7000, ang: -0.2, h0: 1900, h1: 4200, I: 0.6 }, { c: [-4600, 0, -1200], len: 5000, ang: 1.25, h0: 1100, h1: 2500, I: 0.45 },
      ];
      // the storm: curtains right overhead and to the south (dark until the aurora storm is earned)
      const storm = [{ c: [0, 0, -1500], len: 6200, ang: 0.08, h0: 1400, h1: 3600, I: 1 }, { c: [-600, 0, 900], len: 5200, ang: -0.35, h0: 1600, h1: 3800, I: 0.8 }];
      const build = (list) => {
        const mb = new G.MeshBuilder('fx');
        for (const Cc of list) {
          const n = 90, dir = [Math.cos(Cc.ang), 0, Math.sin(Cc.ang)], perp = [-dir[2], 0, dir[0]];
          mb.need((n + 1) * 2);
          const a = [], b = [], ph = r() * 10;
          for (let i = 0; i <= n; i++) {
            const f = i / n, s = (f - 0.5) * Cc.len;
            const bend = Math.sin(f * 3.1 + ph) * Cc.len * 0.06 + Math.sin(f * 7.3 + ph) * Cc.len * 0.02;
            const x = Cc.c[0] + dir[0] * s + perp[0] * bend, z = Cc.c[2] + dir[2] * s + perp[2] * bend;
            a.push(mb.vFx(x, Cc.h0 + Math.sin(f * 5 + ph) * 150, z, f, 0, [1, 1, 1, 1], perp[0], perp[2], ph, Cc.I));
            b.push(mb.vFx(x, Cc.h1 + Math.sin(f * 4 + ph) * 300, z, f, 1, [1, 1, 1, 1], perp[0], perp[2], ph, Cc.I));
          }
          for (let i = 0; i < n; i++) mb.quadI(a[i], a[i + 1], b[i + 1], b[i]);
        }
        return mb;
      };
      this.auroraB = build(curtains);
      this.stormB = build(storm);
    }
    buildSnowfall() {
      const n = Math.round(3600 * (this.Q.snow == null ? 1 : this.Q.snow));
      const mb = new G.MeshBuilder('pts'), r = G.RNG(5);
      mb.need(n);
      for (let i = 0; i < n; i++) mb.point(mb.vPts(r(), r(), r(), r(), Math.pow(r(), 2), r(), 0));
      this.snowfallB = mb;
    }
    // ---------- upload ----------
    upload() {
      const E = G.gl3d;
      this.meshes = {
        world: E.mesh(this.world.data()), trees: E.mesh(this.trees.data()), snow: E.mesh(this.snow.data()), far: E.mesh(this.far.data()), crowd: E.mesh(this.crowdB.data()),
        glows: E.mesh(this.fxB.data()), beams: E.mesh(this.beamB.data()), signs: E.mesh(this.texB.data()), town: E.mesh(this.townB.data()),
        sky: E.mesh(this.skyB.data()), stars: E.mesh(this.starsB.data()), aurora: E.mesh(this.auroraB.data()), storm: E.mesh(this.stormB.data()), snowfall: E.mesh(this.snowfallB.data()),
      };
      this.signTex = E.texture(this.signs.canvas, {});
      this.counts = {};
      for (const k in this.meshes) this.counts[k] = Math.round(this.meshes[k].tris);
      this.world = this.trees = this.snow = this.far = this.crowdB = this.fxB = this.beamB = this.texB = this.townB = this.skyB = this.starsB = this.auroraB = this.stormB = this.snowfallB = null;
      return this;
    }
  }
  BI.Venue = Venue;

  // ---------- the signs atlas: banners, lane numbers, START/MÅL, flags, km boards ----------
  const FAMILY = "system-ui, Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
  BI.signsAtlas = function () {
    const W = 2048, H = 1024;
    const [c, x] = G.makeCanvas(W, H);
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    const F = {};
    let cx = 0, cy = 0, rowH = 0;
    const slot = (w, h) => { if (cx + w > W) { cx = 0; cy += rowH + 2; rowH = 0; } const s = { x: cx, y: cy, w, h }; cx += w + 2; rowH = Math.max(rowH, h); return s; };
    const frame = (name, s) => { F[name] = { u0: s.x / W, v0: s.y / H, u1: (s.x + s.w) / W, v1: (s.y + s.h) / H }; };
    const text = (s, str, col, bg, size, o) => {
      o = o || {};
      x.fillStyle = bg; x.fillRect(s.x, s.y, s.w, s.h);
      if (o.stripe) { x.fillStyle = o.stripe; x.fillRect(s.x, s.y + s.h * 0.86, s.w, s.h * 0.14); x.fillRect(s.x, s.y, s.w, s.h * 0.06); }
      let fs = size;
      x.font = `900 ${fs}px ${FAMILY}`;
      while (x.measureText(str).width > s.w * 0.9 && fs > 8) { fs -= 2; x.font = `900 ${fs}px ${FAMILY}`; }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = col; x.fillText(str, s.x + s.w / 2, s.y + s.h * (o.y || 0.52));
    };
    const ads = [
      ['MØRKETID IMPERIAL STOUT', '#f0d9a0', '#1a0f08', '#a2742a'], ['HEIMOVER', '#ffffff', '#7a2a1c', '#ffb35a'], ['NORDLYS PINBALL', '#9ff7c8', '#0c1d3a', '#2456b0'],
      ['KJELKENATT', '#ffffff', '#1f6e4b', '#ffd36a'], ["BOXING DAY '91", '#ffffff', '#b3262f', '#ffffff'], ['FROSTHEIM SPAREBANK', '#ffffff', '#13306e', '#c8202c'],
      ['FROSTLEKENE', '#ffffff', '#0b1430', '#56c8ff'], ['VARM KAKAO  20,-', '#3a1a08', '#f6e2b8', '#c8202c'], ['VAFLER MED SYLTETØY', '#ffffff', '#8a1c2a', '#ffd36a'],
      ['FROSTHEIM SKIKLUBB', '#0b1430', '#e8eef8', '#1d4fb8'],
    ];
    ads.forEach((a, i) => { const s = slot(512, 64); text(s, a[0], a[1], a[2], 40, { stripe: a[3] }); frame('ad' + i, s); });
    for (let k = 1; k <= BI.LANES; k++) { const s = slot(64, 48); text(s, String(k), '#ffffff', '#16213e', 34); frame('lane' + k, s); }
    let s = slot(256, 64); text(s, 'START', '#ffffff', '#1b7a3a', 42); frame('start', s);
    s = slot(512, 80); text(s, 'MÅL', '#ffffff', '#c8202c', 60, { stripe: '#ffffff' }); frame('maal', s);
    s = slot(512, 72); text(s, 'STRAFFERUNDE', '#ffffff', '#c8202c', 44, { stripe: '#ffd36a' }); frame('straff', s);
    for (const km of [1, 2, 3]) { s = slot(96, 48); text(s, km + ' KM', '#13306e', '#ffffff', 30); frame('km' + km, s); }
    for (const n in BI.NATS) {
      const f = BI.NATS[n], s2 = slot(96, 64);
      x.fillStyle = `rgb(${f[0].map((v) => v * 255 | 0)})`; x.fillRect(s2.x, s2.y, s2.w, s2.h);
      x.fillStyle = `rgb(${f[1].map((v) => v * 255 | 0)})`; x.fillRect(s2.x, s2.y + 22, s2.w, 20);
      x.fillStyle = `rgb(${f[2].map((v) => v * 255 | 0)})`; x.fillRect(s2.x + 28, s2.y, 14, s2.h);
      frame('flag' + n, s2);
    }
    s = slot(16, 16); x.fillStyle = '#fff'; x.fillRect(s.x, s.y, 16, 16); frame('white', { x: s.x + 4, y: s.y + 4, w: 8, h: 8 });
    return { canvas: c, frames: F, ADS: ads.length };
  };
})();
