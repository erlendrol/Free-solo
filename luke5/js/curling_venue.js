'use strict';
/* CURLING VENUE — an outdoor sheet on a frozen lake at night, built procedurally: the cleared sheet (its own ice
   shader paints the house and lines under the ice), snowbanks along it with torches and snowball lanterns
   (snølykter), strings of bulbs over the far end, wooden bumper boards with banners, a small red clubhouse with warm
   windows, a porch lamp, a chimney and a scoreboard, benches with spectators wrapped in blankets, a fire pit, the
   snowy lake with wind-swept glare-ice patches, a forested shore, a lit cabin across the lake, mountains, sky, stars
   and the aurora. Light from torches, lanterns and windows is baked into the vertices (point lights).
   World axes: X = across the sheet (right when throwing), Y up, Z = -sheet y (the stones travel towards -Z);
   the far button is at the origin. Meshes: near (things close to the sheet: drawn mirrored on the ice too),
   lake (snow, forest), far (mountains), glows, crowd, signs, sky, stars, aurora. */
(function () {
  const G = window.G;
  const C = G.CURL;
  const V3 = G.v3;
  const TAU = Math.PI * 2;

  const COL = {
    snow: [0.88, 0.92, 0.98, 0], bank: [0.9, 0.93, 0.99, 0], wood: [0.42, 0.27, 0.15, 0], woodD: [0.25, 0.16, 0.09, 0],
    red: [0.58, 0.1, 0.08, 0], white: [0.92, 0.9, 0.86, 0], roof: [0.2, 0.2, 0.22, 0], roofSnow: [0.9, 0.93, 0.98, 0], glass: [1.0, 0.72, 0.38, 0.85],
    dark: [0.06, 0.06, 0.07, 0], iron: [0.16, 0.16, 0.18, 0], spruce: [0.07, 0.14, 0.1, 0], spruceSnow: [0.7, 0.76, 0.84, 0], trunk: [0.2, 0.13, 0.08, 0],
    stone: [0.35, 0.36, 0.38, 0], rubber: [0.05, 0.05, 0.06, 0], torch: [0.3, 0.2, 0.12, 0], bench: [0.38, 0.25, 0.14, 0],
  };
  G.CCOL = COL;

  class CurlVenue {
    constructor(Q) {
      this.Q = Q || { trees: 1, crowd: 1 };
      this.rng = G.RNG(1994);
      this.lights = []; this.torches = []; this.glowsList = [];
      this.buildLights();
      this.bake = this.makeBaker();
    }
    noise2(x, y) {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const h = (a, b) => { let n = (a * 374761393 + b * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return G.lerp(G.lerp(h(ix, iy), h(ix + 1, iy), sx), G.lerp(h(ix, iy + 1), h(ix + 1, iy + 1), sx), sy) * 2 - 1;
    }
    // ---------- lights (point lights; I = intensity, R = falloff radius) ----------
    addLight(p, col, I, R, kind) { const L = { p, col, I, R, kind: kind || 'torch' }; this.lights.push(L); return L; }
    buildLights() {
      // torches along both banks
      const ys = [-36.5, -29.5, -22.5, -15.5, -9.5, -3.5, 3.2];
      for (const sy of ys) for (const side of [-1, 1]) {
        const p = [side * 3.15, 1.78, -sy];
        this.torches.push({ p, side });
        this.addLight(p, [1, 0.62, 0.3], 0.9, 3.6, 'torch');
      }
      // snowball lanterns between the torches (low, small)
      this.lanterns = [];
      for (let k = 0; k < ys.length - 1; k++) for (const side of [-1, 1]) {
        const sy = (ys[k] + ys[k + 1]) / 2 + side * 0.6;
        const p = [side * 2.95, 0.34, -sy];
        this.lanterns.push(p);
        this.addLight(p, [1, 0.7, 0.4], 0.22, 1.4, 'lantern');
      }
      // strings of bulbs over the far end and the near end
      this.strings = [{ a: [-4.6, 3.3, 6.4], b: [4.6, 3.3, 6.4], sag: 0.55 }, { a: [-4.6, 3.1, -40.9 + 0], b: [4.6, 3.1, -40.9], sag: 0.5 }];
      this.strings[0].a[2] = this.strings[0].b[2] = -6.4;
      this.strings[1].a[2] = this.strings[1].b[2] = 41.3;
      for (const S of this.strings) for (let k = 0; k <= 3; k++) { const f = (k + 0.5) / 4; this.addLight(this.stringAt(S, f), [1, 0.82, 0.55], 0.3, 3.2, 'bulbs'); }
      // the clubhouse: windows spill light onto the snow, the porch lamp
      this.club = { x: -10.5, z: -18.5, w: 8.4, d: 5.2, h: 2.7 };
      const cz = this.club.z + this.club.d / 2;
      for (const wx of [-2.6, 2.6]) this.addLight([this.club.x + wx, 1.4, cz + 0.9], [1, 0.68, 0.36], 0.6, 3.2, 'window');
      this.addLight([this.club.x + 0.0, 2.35, cz + 1.4], [1, 0.75, 0.45], 0.7, 4.2, 'lamp');
      // the fire pit
      this.fire = [5.6, 0.45, -15.5];
      this.addLight(this.fire, [1, 0.55, 0.22], 1.1, 4.6, 'fire');
      // scoreboard lamp
      this.board = { x: -4.2, z: -11.5 };
      this.addLight([this.board.x, 3.25, this.board.z + 1.2], [1, 0.9, 0.75], 0.5, 2.6, 'lamp');
    }
    stringAt(S, f) { return [G.lerp(S.a[0], S.b[0], f), G.lerp(S.a[1], S.b[1], f) - S.sag * 4 * f * (1 - f), G.lerp(S.a[2], S.b[2], f)]; }
    makeBaker() {
      const Ls = this.lights;
      return (x, y, z, nx, ny, nz, sky) => {
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < Ls.length; i++) {
          const L = Ls[i];
          let lx = L.p[0] - x, ly = L.p[1] - y, lz = L.p[2] - z;
          const d2 = lx * lx + ly * ly + lz * lz;
          if (d2 > L.R * L.R * 60) continue;
          const d = Math.sqrt(d2) + 1e-6; lx /= d; ly /= d; lz /= d;
          const ndl = nx * lx + ny * ly + nz * lz;
          if (ndl <= 0) continue;
          const e = L.I * (0.25 + 0.75 * ndl) / (1 + d2 / (L.R * L.R));
          r += e * L.col[0]; g += e * L.col[1]; b += e * L.col[2];
        }
        const k = 1 / G.LIGHT_SCALE;
        return [r * k, g * k, b * k, sky == null ? 1 : sky];
      };
    }
    // ---------- build ----------
    build() {
      const t0 = Date.now();
      const bk = (x, y, z, nx, ny, nz) => this.bake(x, y, z, nx, ny, nz, 1);
      this.near = new G.MeshBuilder('world', { bake: bk });
      this.lake = new G.MeshBuilder('world', { bake: bk });
      this.far = new G.MeshBuilder('world');
      this.fxB = new G.MeshBuilder('fx');
      this.crowdB = new G.MeshBuilder('crowd');
      this.texB = new G.MeshBuilder('fx');
      this.buildIce();
      this.buildLake();
      this.buildBanks();
      this.buildBoards();
      this.buildTorches();
      this.buildStrings();
      this.buildClub();
      this.buildBenches();
      this.buildForest();
      this.buildMountains();
      this.buildSky();
      this.buildAurora();
      this.buildTime = Date.now() - t0;
      return this;
    }
    // the sheet: a grid in sheet coordinates (the ice shader does the rest)
    buildIce() {
      const mb = new G.MeshBuilder('world');
      const x0 = -C.HALF_W - 0.05, x1 = C.HALF_W + 0.05, y0 = C.START - 0.2, y1 = C.END + 0.2;
      const nx = 6, ny = 46;
      const rows = [];
      for (let j = 0; j <= ny; j++) {
        const y = G.lerp(y0, y1, j / ny), row = [];
        mb.need(nx + 1);
        for (let i = 0; i <= nx; i++) { const x = G.lerp(x0, x1, i / nx); row.push(mb.vWorld(x, 0, -y, 0, 1, 0, [1, 1, 1, 0], this.bake(x, 0, -y, 0, 1, 0, 1))); }
        rows.push(row);
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) mb.quadI(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]);
      this.iceB = mb;
    }
    // snow-covered lake: fine near the sheet (baked light pools), coarse far away; glare-ice patches
    buildLake() {
      const mb = this.lake;
      const xs = [], zs = [];
      for (let x = -700; x <= 700;) { xs.push(x); const a = Math.abs(x); x += a < 14 ? 0.7 : a < 40 ? 2 : a < 120 ? 8 : 40; }
      for (let z = -700; z <= 700;) { zs.push(z); const a = Math.abs(z - 17); z += a < 34 ? 0.8 : a < 70 ? 2.5 : a < 160 ? 10 : 40; }
      const nz = zs.length;
      const H = (x, z) => {
        const r = Math.hypot(x * 0.8, (z - 15) * 0.6);
        const shore = G.smooth((r - 210) / 120);
        // drifts on the lake; the shore rises into the forest
        const drift = (this.noise2(x * 0.07, z * 0.05) * 0.12 + this.noise2(x * 0.3, z * 0.25) * 0.03) * G.smooth((Math.abs(x) - 4.5) / 6);
        return -0.03 + drift + shore * (14 + this.noise2(x * 0.01, z * 0.01) * 10);
      };
      const inSheet = (x, z) => Math.abs(x) < 4.4 && z > -C.END - 1.6 && z < -C.START + 1.6;
      for (let i = 0; i < xs.length - 1; i++) {
        mb.need(nz * 2);
        const ia = [], ib = [];
        for (let j = 0; j < nz; j++) for (const [x, arr] of [[xs[i], ia], [xs[i + 1], ib]]) {
          const z = zs[j];
          let y = H(x, z);
          if (inSheet(x, z)) y = -0.2;              // under the banks and the ice (hidden)
          const e = 0.5, yx = H(x + e, z) - H(x - e, z), yz = H(x, z + e) - H(x, z - e);
          const n = V3.norm([], [-yx / (2 * e), 1, -yz / (2 * e)]);
          const r = Math.hypot(x * 0.8, (z - 15) * 0.6);
          // glare ice where the wind swept the snow away (darker, bluish)
          const glare = G.smooth((this.noise2(x * 0.025 + 7, z * 0.02) - 0.45) / 0.2) * (1 - G.smooth((r - 180) / 40)) * G.smooth((Math.abs(x) - 7) / 6);
          const s = 0.86 + this.noise2(x * 0.05, z * 0.05) * 0.04;
          const c = [G.lerp(s * 0.95, 0.22, glare), G.lerp(s * 0.98, 0.3, glare), G.lerp(s * 1.04, 0.42, glare), 0];
          arr.push(mb.vWorld(x, y, z, n[0], n[1], n[2], c, this.bake(x, y, z, n[0], n[1], n[2], 1)));
        }
        for (let j = 0; j < nz - 1; j++) mb.quadI(ia[j], ib[j], ib[j + 1], ia[j + 1]);
      }
      this.lakeH = H;
    }
    // snowbanks along the sheet and across the ends
    buildBanks() {
      const mb = this.near;
      const zA = -C.END - 0.3, zB = -C.START + 0.3;
      const prof = [[0, -0.02], [0.08, 0.06], [0.3, 0.32], [0.62, 0.5], [0.95, 0.52], [1.35, 0.36], [1.8, 0.12], [2.3, -0.02]];
      for (const side of [-1, 1]) {
        let prev = null;
        for (let z = zA - 1.6; z <= zB + 1.6; z += 0.5) {
          const row = [];
          const lump = this.noise2(z * 0.35 + side * 9, 1.3) * 0.12 + this.noise2(z * 1.3, side * 3) * 0.04;
          for (const [dx, h] of prof) {
            const x = side * (C.HALF_W + 0.04 + dx);
            const y = h * (1 + lump * 2) + (dx > 0.2 && dx < 1.6 ? lump * 0.5 : 0);
            row.push({ p: [x, y, z], n: V3.norm([], [side * (dx < 0.9 ? -0.6 : 0.6), 1, lump * 0.4]), c: COL.bank });
          }
          if (prev) this.strip(mb, side < 0 ? row : prev, side < 0 ? prev : row);
          prev = row;
        }
      }
      // across the ends (behind the bumper boards)
      for (const [z0, dir] of [[zA - 0.25, -1], [zB + 0.25, 1]]) {
        let prev = null;
        for (let x = -C.HALF_W - 2.4; x <= C.HALF_W + 2.4; x += 0.4) {
          const row = [];
          const lump = this.noise2(x * 0.6, z0) * 0.1;
          for (const [dz, h] of prof) row.push({ p: [x, h * (1.2 + lump * 2), z0 + dir * dz], n: V3.norm([], [0, 1, dir * (dz < 0.9 ? -0.6 : 0.6)]), c: COL.bank });
          if (prev) this.strip(mb, dir > 0 ? prev : row, dir > 0 ? row : prev);
          prev = row;
        }
      }
    }
    strip(mb, A, B) {
      mb.need(A.length * 2);
      const put = (v) => mb.vWorld(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], v.c, this.bake(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], 1));
      const ia = A.map(put), ib = B.map(put);
      for (let k = 0; k < A.length - 1; k++) mb.quadI(ia[k], ib[k], ib[k + 1], ia[k + 1]);
    }
    // wooden bumper boards at both ends, banners on the far one; the hacks
    buildBoards() {
      const mb = this.near;
      for (const z of [-C.END - 0.12, -C.START + 0.12]) {
        mb.aabb(-C.HALF_W - 0.1, -0.02, z - 0.06, C.HALF_W + 0.1, 0.24, z + 0.06, COL.wood);
        mb.aabb(-C.HALF_W - 0.1, 0.24, z - 0.07, C.HALF_W + 0.1, 0.27, z + 0.07, COL.woodD);
      }
      // banners on low frames behind the far boards (facing the sheet) and behind the near end
      const ads = G.CTEX.ADS;
      const putAd = (k, x0, x1, z, h, face) => {
        const y0 = 0.32;
        mb.aabb(x0 - 0.04, -0.02, z - 0.04, x0 + 0.04, y0 + h + 0.05, z + 0.04, COL.woodD);
        mb.aabb(x1 - 0.04, -0.02, z - 0.04, x1 + 0.04, y0 + h + 0.05, z + 0.04, COL.woodD);
        const a = face > 0 ? [x0, y0, z + 0.05] : [x1, y0, z - 0.05], b = face > 0 ? [x1, y0, z + 0.05] : [x0, y0, z - 0.05];
        this.sign('ad' + k, a, b, h, false, [1, 1, 1, 1]);
      };
      putAd(0, -2.35, -0.05, -C.END - 0.55, 0.48, 1);
      putAd(1, 0.05, 2.35, -C.END - 0.55, 0.48, 1);
      putAd(2, -2.35, -0.05, -C.START + 0.55, 0.48, -1);
      putAd(3, 0.05, 2.35, -C.START + 0.55, 0.48, -1);
      // banners along the side banks (facing the sheet), a little lower
      let k = 4;
      for (const sy of [-24, -12.5]) for (const side of [-1, 1]) {
        const z0 = -sy - 1.4, z1 = -sy + 1.4, x = side * 3.75;
        const a = side < 0 ? [x, 0.55, z1] : [x, 0.55, z0], b = side < 0 ? [x, 0.55, z0] : [x, 0.55, z1];
        mb.aabb(x - 0.04, 0, z0 - 0.04, x + 0.04, 1.08, z0 + 0.04, COL.woodD); mb.aabb(x - 0.04, 0, z1 - 0.04, x + 0.04, 1.08, z1 + 0.04, COL.woodD);
        this.sign('ad' + (k % ads), a, b, 0.5, false, [1, 1, 1, 1]);
        k++;
      }
      // hacks (rubber foot-holds) at both ends
      for (const hz of [-C.HACK, -C.FAR_HACK]) for (const s of [-1, 1]) mb.aabb(s * 0.08 - 0.06, -0.005, hz - 0.1, s * 0.08 + 0.06, 0.035, hz + 0.1, COL.rubber);
    }
    sign(frame, a, b, h, emissive, tint) {
      const F = G.CTEX.frames[frame];
      if (!F) return;
      const mb = this.texB, c = tint || [1, 1, 1, 1], e = emissive ? 1 : 0;
      mb.need(4);
      const i0 = mb.vFx(a[0], a[1], a[2], F.u0, F.v1, c, e), i1 = mb.vFx(b[0], b[1], b[2], F.u1, F.v1, c, e);
      const i2 = mb.vFx(b[0], b[1] + h, b[2], F.u1, F.v0, c, e), i3 = mb.vFx(a[0], a[1] + h, a[2], F.u0, F.v0, c, e);
      mb.quadI(i0, i1, i2, i3);
    }
    // glow billboards: kind 0 round glow, 1 flame, 2 soft window, 3 bulb; size in m
    glow(p, col, size, inten, kind, phase) {
      const mb = this.fxB;
      mb.need(4);
      const c = [col[0], col[1], col[2], inten];
      const ph = phase == null ? this.rng() : phase;
      const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => mb.vFx(p[0], p[1], p[2], u, w, c, size, kind, ph, 0));
      mb.quadI(v[0], v[1], v[2], v[3]);
      this.glowsList.push({ p, kind });
    }
    buildTorches() {
      const mb = this.near;
      for (const T of this.torches) {
        const [x, , z] = T.p;
        // a wooden pole stuck in the snowbank, an iron cup, the flame
        mb.cyl([x, 0.2, z], 0.035, 0.03, 1.42, 6, COL.torch);
        mb.cyl([x, 1.6, z], 0.045, 0.075, 0.13, 7, COL.iron);
        this.glow([x, T.p[1] + 0.05, z], [1, 0.55, 0.18], 0.32, 1.0, 1);
        this.glow([x, T.p[1], z], [1, 0.5, 0.2], 1.1, 0.55, 0);
      }
      // snowball lanterns: a cone of snowballs with a candle inside
      for (const p of this.lanterns) {
        const [x, , z] = p;
        for (let ring = 0; ring < 4; ring++) {
          const r = 0.26 - ring * 0.06, n = Math.max(3, 9 - ring * 2), y = 0.08 + ring * 0.11;
          for (let i = 0; i < n; i++) { const a = (i / n) * TAU + ring * 0.4; this.ball(mb, [x + Math.cos(a) * r, y + 0.12, z + Math.sin(a) * r], 0.065); }
        }
        this.glow([x, 0.3, z], [1, 0.6, 0.25], 0.55, 0.65, 0);
        this.glow([x, 0.24, z], [1, 0.75, 0.4], 0.16, 1.2, 3);
      }
    }
    // a small snowball (octahedron-ish, lit from inside a little)
    ball(mb, c, r) {
      mb.need(6);
      const lig = this.bake(c[0], c[1], c[2], 0, 1, 0, 1);
      lig[0] += 0.08; lig[1] += 0.05; lig[2] += 0.02;
      const P = [[0, r, 0], [r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r], [0, -r * 0.7, 0]].map((o) => mb.vWorld(c[0] + o[0], c[1] + o[1], c[2] + o[2], o[0], o[1] + 0.3 * r, o[2], COL.bank, lig));
      for (let i = 1; i <= 4; i++) { const j = i % 4 + 1; mb.tri(P[0], P[i], P[j]); mb.tri(P[5], P[j], P[i]); }
    }
    buildStrings() {
      const mb = this.near;
      for (const S of this.strings) {
        for (const e of [S.a, S.b]) { mb.cyl([e[0], -0.05, e[2]], 0.06, 0.05, e[1] + 0.25, 6, COL.woodD); }
        // the wire, then the bulbs
        let prev = S.a;
        for (let k = 1; k <= 24; k++) { const p = this.stringAt(S, k / 24); mb.beam(prev, p, 0.008, 0.008, COL.dark); prev = p; }
        for (let k = 1; k < 22; k++) {
          const f = k / 22, p = this.stringAt(S, f);
          const warm = [[1, 0.78, 0.45], [1, 0.45, 0.3], [0.55, 0.8, 1], [1, 0.85, 0.55], [0.6, 1, 0.6]][k % 5];
          this.glow([p[0], p[1] - 0.07, p[2]], warm, 0.07, 1.6, 3, k * 0.37);
          this.glow([p[0], p[1] - 0.07, p[2]], warm, 0.45, 0.35, 0, k * 0.37);
        }
      }
    }
    // the clubhouse: red walls with white corners, three warm windows and a door, porch, snowy roof, chimney
    buildClub() {
      const mb = this.near, K = this.club;
      const x0 = K.x - K.w / 2, x1 = K.x + K.w / 2, z0 = K.z - K.d / 2, z1 = K.z + K.d / 2, h = K.h;
      // log walls: horizontal planks (slightly alternating shade)
      for (let k = 0; k < 12; k++) {
        const y0 = 0.25 + k * (h - 0.25) / 12, y1 = y0 + (h - 0.25) / 12;
        const c = k % 2 ? COL.red : [COL.red[0] * 0.88, COL.red[1] * 0.88, COL.red[2] * 0.88, 0];
        mb.box([K.x, (y0 + y1) / 2, K.z], [1, 0, 0], [0, 1, 0], [0, 0, 1], K.w / 2, (y1 - y0) / 2, K.d / 2, c, { skip: [0, 0, 1, 1, 0, 0] });
      }
      // foundation stones and corners
      mb.aabb(x0 - 0.1, -0.05, z0 - 0.1, x1 + 0.1, 0.27, z1 + 0.1, COL.stone);
      for (const cx of [x0, x1]) for (const cz of [z0, z1]) mb.aabb(cx - 0.12, 0.2, cz - 0.12, cx + 0.12, h + 0.05, cz + 0.12, COL.white);
      // gable ends (triangles) + roof with snow, overhang
      const ph = 1.9, ov = 0.55;
      for (const gx of [x0, x1]) {
        mb.need(3);
        const n = gx < K.x ? -1 : 1;
        const a = mb.vWorld(gx, h, z0, n, 0, 0, COL.red), b = mb.vWorld(gx, h, z1, n, 0, 0, COL.red), c = mb.vWorld(gx, h + ph, K.z, n, 0, 0, COL.red);
        mb.tri(a, b, c);
        // white barge boards
        mb.beam([gx + n * 0.03, h - 0.05, z0 - ov], [gx + n * 0.03, h + ph + 0.08, K.z], 0.06, 0.05, COL.white);
        mb.beam([gx + n * 0.03, h - 0.05, z1 + ov], [gx + n * 0.03, h + ph + 0.08, K.z], 0.06, 0.05, COL.white);
      }
      for (const s of [-1, 1]) {
        const za = K.z + s * (K.d / 2 + ov), ya = h - 0.08 - ov * ph / (K.d / 2);
        // the roof slab (dark) and a thick layer of snow on top
        const p0 = [x0 - ov, ya, za], p1 = [x1 + ov, ya, za], p2 = [x1 + ov, h + ph, K.z], p3 = [x0 - ov, h + ph, K.z];
        if (s > 0) mb.quad(p0, p1, p2, p3, COL.roof); else mb.quad(p1, p0, p3, p2, COL.roof);
        const up = 0.2;
        const q = [[x0 - ov - 0.05, ya + up * 0.6, za + s * 0.04], [x1 + ov + 0.05, ya + up * 0.6, za + s * 0.04], [x1 + ov + 0.05, h + ph + up, K.z], [x0 - ov - 0.05, h + ph + up, K.z]];
        if (s > 0) mb.quad(q[0], q[1], q[2], q[3], COL.roofSnow); else mb.quad(q[1], q[0], q[3], q[2], COL.roofSnow);
        // the snow's front edge (a lip that catches the light)
        mb.quad([q[0][0], ya - 0.02, q[0][2]], [q[1][0], ya - 0.02, q[1][2]], q[1], q[0], COL.roofSnow);
      }
      // chimney
      mb.aabb(K.x + 2.0, h + 0.9, K.z - 0.9, K.x + 2.6, h + ph + 0.9, K.z - 0.3, [0.32, 0.3, 0.3, 0]);
      mb.aabb(K.x + 1.95, h + ph + 0.9, K.z - 0.95, K.x + 2.65, h + ph + 1.05, K.z - 0.25, COL.roofSnow);
      this.chimney = [K.x + 2.3, h + ph + 1.1, K.z - 0.6];
      // front: windows (warm glass + white frames + mullions), the door, the porch
      const fz = z1 + 0.02;
      for (const wx of [-2.7, -1.25, 2.6]) {
        const cx = K.x + wx, wy0 = 0.95, wy1 = 2.0, hw = 0.48;
        mb.quad([cx - hw, wy0, fz], [cx + hw, wy0, fz], [cx + hw, wy1, fz], [cx - hw, wy1, fz], COL.glass);
        for (const [a, b] of [[[cx - hw - 0.07, wy0 - 0.07], [cx + hw + 0.07, wy0]], [[cx - hw - 0.07, wy1], [cx + hw + 0.07, wy1 + 0.07]], [[cx - hw - 0.07, wy0], [cx - hw, wy1]], [[cx + hw, wy0], [cx + hw + 0.07, wy1]], [[cx - 0.025, wy0], [cx + 0.025, wy1]], [[cx - hw, (wy0 + wy1) / 2 - 0.025], [cx + hw, (wy0 + wy1) / 2 + 0.025]]]) {
          mb.aabb(a[0], a[1], fz, b[0], b[1], fz + 0.05, COL.white);
        }
        // the window's light glow + the light falling out on the snow
        this.glow([cx, (wy0 + wy1) / 2, fz + 0.12], [1, 0.66, 0.32], 0.75, 0.55, 2);
      }
      // door
      const dx = K.x + 0.6;
      mb.aabb(dx - 0.45, 0.27, fz, dx + 0.45, 2.15, fz + 0.04, [0.3, 0.17, 0.08, 0]);
      mb.aabb(dx - 0.52, 0.27, fz, dx - 0.45, 2.22, fz + 0.06, COL.white); mb.aabb(dx + 0.45, 0.27, fz, dx + 0.52, 2.22, fz + 0.06, COL.white); mb.aabb(dx - 0.52, 2.15, fz, dx + 0.52, 2.22, fz + 0.06, COL.white);
      mb.quad([dx - 0.18, 1.55, fz + 0.045], [dx + 0.18, 1.55, fz + 0.045], [dx + 0.18, 1.95, fz + 0.045], [dx - 0.18, 1.95, fz + 0.045], COL.glass);
      // porch: deck, posts, little roof with snow, the lamp
      mb.aabb(K.x - 1.6, 0.0, z1, K.x + 2.4, 0.28, z1 + 1.6, COL.woodD);
      for (const px of [K.x - 1.5, K.x + 2.3]) mb.aabb(px - 0.06, 0.28, z1 + 1.42, px + 0.06, 2.45, z1 + 1.54, COL.white);
      mb.box([K.x + 0.4, 2.55, z1 + 0.85], [1, 0, 0], V3.norm([], [0, 0.94, 0.33]), V3.norm([], [0, -0.33, 0.94]), 2.2, 0.05, 0.95, COL.roof);
      mb.box([K.x + 0.4, 2.64, z1 + 0.82], [1, 0, 0], V3.norm([], [0, 0.94, 0.33]), V3.norm([], [0, -0.33, 0.94]), 2.25, 0.06, 0.95, COL.roofSnow);
      this.glow([K.x + 0.0, 2.3, z1 + 1.35], [1, 0.75, 0.45], 0.14, 1.4, 3);
      this.glow([K.x + 0.0, 2.3, z1 + 1.35], [1, 0.7, 0.4], 1.5, 0.6, 0);
      // the club sign over the porch
      this.sign('club', [K.x - 1.7, 2.75, z1 + 0.06], [K.x + 2.5, 2.75, z1 + 0.06], 0.42, false, [1, 1, 1, 1]);
      // firewood stack and a bench on the porch
      mb.aabb(x1 + 0.2, 0, z0 + 0.4, x1 + 0.7, 1.1, z1 - 0.4, [0.36, 0.24, 0.14, 0]);
      mb.aabb(x1 + 0.18, 1.1, z0 + 0.35, x1 + 0.75, 1.2, z1 - 0.35, COL.roofSnow);
      // the scoreboard on two posts with a lamp (its face is a live texture, drawn by the renderer)
      const B = this.board;
      for (const s of [-1, 1]) mb.aabb(B.x + s * 1.55 - 0.06, -0.05, B.z - 0.06, B.x + s * 1.55 + 0.06, 3.0, B.z + 0.06, COL.woodD);
      mb.aabb(B.x - 1.6, 1.25, B.z - 0.08, B.x + 1.6, 2.85, B.z - 0.02, COL.woodD);
      mb.aabb(B.x - 1.65, 2.85, B.z - 0.12, B.x + 1.65, 2.95, B.z + 0.02, COL.roofSnow);
      this.boardQuad = { a: [B.x - 1.45, 1.35, B.z], b: [B.x + 1.45, 1.35, B.z], h: 1.4 };
      mb.beam([B.x, 2.95, B.z], [B.x, 3.25, B.z + 0.9], 0.02, 0.02, COL.iron);
      this.glow([B.x, 3.22, B.z + 0.95], [1, 0.9, 0.75], 0.1, 1.2, 3);
      // the fire pit: a ring of stones, logs, flames (glows), people around it in the crowd
      const F = this.fire;
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; mb.aabb(F[0] + Math.cos(a) * 0.62 - 0.12, -0.02, F[2] + Math.sin(a) * 0.62 - 0.12, F[0] + Math.cos(a) * 0.62 + 0.12, 0.2, F[2] + Math.sin(a) * 0.62 + 0.12, [0.25, 0.25, 0.27, 0]); }
      for (let i = 0; i < 4; i++) { const a = i * 0.8; mb.beam([F[0] - Math.cos(a) * 0.45, 0.05, F[2] - Math.sin(a) * 0.45], [F[0] + Math.cos(a) * 0.1, 0.42, F[2] + Math.sin(a) * 0.1], 0.05, 0.05, [0.2, 0.12, 0.06, 0.2]); }
      this.glow([F[0], 0.55, F[2]], [1, 0.5, 0.15], 0.45, 1.2, 1, 0.1);
      this.glow([F[0] + 0.15, 0.5, F[2] - 0.1], [1, 0.45, 0.12], 0.35, 1.0, 1, 0.6);
      this.glow([F[0], 0.7, F[2]], [1, 0.5, 0.2], 2.4, 0.5, 0);
      // a small woodshed beside the clubhouse
      mb.aabb(x0 - 2.6, 0, z0 + 0.6, x0 - 0.5, 1.7, z1 - 0.8, [0.34, 0.22, 0.13, 0]);
      mb.box([x0 - 1.55, 1.85, (z0 + z1) / 2 - 0.1], [1, 0, 0], V3.norm([], [0, 1, 0.25]), V3.norm([], [0, -0.25, 1]), 1.25, 0.12, 2.2, COL.roofSnow);
      // a flag pole with a long pennant (vimpel)
      mb.cyl([K.x + 5.2, 0, z1 + 1.5], 0.06, 0.04, 7.5, 6, COL.white);
      this.pennant = [K.x + 5.2, 7.4, z1 + 1.5];
    }
    // benches behind the banks with spectators; the crowd billboards (sitting, in blankets)
    buildBenches() {
      const mb = this.near, r = G.RNG(7);
      const dens = this.Q.crowd;
      const rows = [];
      for (const side of [-1, 1]) for (const [y0, y1] of [[-30, -19], [-14, -2.5], [2.5, 8]]) rows.push({ side, y0, y1 });
      for (const R of rows) {
        const x = R.side * 5.0;
        for (let sy = R.y0; sy < R.y1; sy += 2.2) {
          const z0 = -sy, z1 = -(sy + 1.8);
          mb.aabb(x - 0.22, 0.38, Math.min(z0, z1), x + 0.22, 0.45, Math.max(z0, z1), COL.bench);
          for (const zz of [z0, z1]) mb.aabb(x - 0.18, -0.02, zz - 0.05, x + 0.18, 0.38, zz + 0.05, COL.woodD);
          // 1-3 people per bench, facing the sheet
          const n = 1 + Math.floor(r() * 3 * dens);
          for (let k = 0; k < n; k++) {
            if (r() > 0.85 * dens + 0.1) continue;
            const z = G.lerp(z0, z1, (k + 0.5) / 3 + (r() - 0.5) * 0.1);
            this.fan([x + R.side * 0.05, 0.08, z], R.side < 0 ? 0.25 : 0.75, true);
          }
          // some standing behind
          if (r() < 0.45 * dens) this.fan([x + R.side * (0.9 + r() * 0.8), 0.0, -(sy + r() * 2)], R.side < 0 ? 0.25 : 0.75, false);
        }
      }
      // around the fire pit and on the porch
      const F = this.fire;
      for (let i = 0; i < 6; i++) { const a = 0.6 + (i / 6) * TAU; this.fan([F[0] + Math.cos(a) * 1.5, 0, F[2] + Math.sin(a) * 1.5], ((Math.atan2(-Math.sin(a), -Math.cos(a)) + TAU) % TAU) / TAU - 0.25, false); }
      for (let i = 0; i < 3; i++) this.fan([this.club.x - 1.0 + i * 1.1, 0.28, this.club.z + this.club.d / 2 + 1.0], 0.0, false);
      // behind the far end, watching the house
      for (let i = 0; i < 9; i++) this.fan([-3.2 + i * 0.95 + (r() - 0.5) * 0.3, 0.0, -C.END - 2.6 - r() * 1.2], 0.0, false);
    }
    // a spectator billboard (atlas: CROWD_COLS x CROWD_ROWS, calm left half / cheering right half); yaw 0..1 turns
    fan(p, yaw, sit) {
      const r = this.rng, mb = this.crowdB, T = G.CTEX;
      const nCol = T.CROWD_COLS, nRow = T.CROWD_ROWS;
      const sitRows = T.SIT_ROWS;
      const row = sit ? Math.floor(r() * sitRows) : sitRows + Math.floor(r() * (nRow - sitRows));
      const col = Math.floor(r() * nCol);
      const u0 = col / (nCol * 2), u1 = (col + 1) / (nCol * 2), v0 = row / nRow, v1 = (row + 1) / nRow;
      const w = 0.78, h = 1.56;
      // the crowd shader: right = (cos(yaw*2pi), 0, sin(yaw*2pi)); face the sheet
      const aux = [r(), r(), yaw + (r() - 0.5) * 0.03, 0];
      const lg = this.bake(p[0], p[1] + 1, p[2], -Math.sign(p[0] || 1) * 0.6, 0.6, 0.3, 1);
      mb.need(4);
      const a = mb.vCrowd(p[0], p[1], p[2], -w / 2, 0, u0, v1, aux, lg), b = mb.vCrowd(p[0], p[1], p[2], w / 2, 0, u1, v1, aux, lg);
      const c = mb.vCrowd(p[0], p[1], p[2], w / 2, h, u1, v0, aux, lg), d = mb.vCrowd(p[0], p[1], p[2], -w / 2, h, u0, v0, aux, lg);
      mb.quadI(a, b, c, d);
      this.fans = (this.fans || 0) + 1;
    }
    // spruces on the shore (and a few on an island), a lit cabin across the lake
    buildForest() {
      const mb = this.lake, r = G.RNG(77), H = this.lakeH;
      const dens = this.Q.trees;
      let n = 0;
      for (let k = 0; k < 2600 * dens; k++) {
        const a = r() * TAU, rad = 205 + Math.pow(r(), 0.8) * 380;
        const x = Math.cos(a) * rad / 0.8, z = Math.sin(a) * rad / 0.6 + 15;
        if (Math.hypot(x, z) > 690) continue;
        const gy = H(x, z);
        const dist = Math.hypot(x, z);
        const h = (8 + r() * 10) * (1 - 0.2 * G.smooth((dist - 300) / 300));
        this.tree([x, gy - 0.3, z], h, r);
        n++;
      }
      // a small island far out to the right, with a few trees
      for (let k = 0; k < 18; k++) { const x = 95 + r() * 22, z = -120 + r() * 14; this.tree([x, -0.2, z], 6 + r() * 6, r); }
      mb.cyl([105, -0.6, -113], 14, 9, 1.3, 9, COL.snow);
      this.trees = n;
      // a cabin across the lake with a lit window
      const cx = -60, cz = -200, cy = H(cx, cz);
      mb.aabb(cx - 3, cy, cz - 2, cx + 3, cy + 2.6, cz + 2, [0.45, 0.1, 0.08, 0]);
      mb.box([cx, cy + 3.2, cz], [1, 0, 0], [0, 1, 0], [0, 0, 1], 3.4, 0.7, 2.4, COL.roofSnow, { taperZ: 0.1 });
      this.glow([cx - 1, cy + 1.3, cz + 2.05], [1, 0.7, 0.35], 1.2, 0.9, 2);
      this.glow([cx + 1.4, cy + 1.3, cz + 2.05], [1, 0.7, 0.35], 1.0, 0.7, 2);
    }
    tree(p, h, r) {
      const mb = this.lake, n = 6, tiers = 2;
      const L = [0, 0, 0, 0.78];
      const rot = r() * 3;
      mb.need(tiers * (n + 1));
      for (let t = 0; t < tiers; t++) {
        const f0 = 0.08 + t * 0.36, f1 = Math.min(1.03, f0 + (t === tiers - 1 ? 0.62 : 0.5));
        const rad = h * 0.27 * (1 - t / (tiers + 0.5)) * (0.9 + r() * 0.2);
        const apex = mb.vWorld(p[0], p[1] + h * f1, p[2], 0, 1, 0, COL.spruceSnow, [0, 0, 0, 1]);
        const ring = [];
        for (let i = 0; i < n; i++) {
          const a = rot + (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          ring.push(mb.vWorld(p[0] + ca * rad, p[1] + h * f0 - (i % 2) * 0.3, p[2] + sa * rad, ca, 0.55, sa, i % 2 ? COL.spruce : [0.15, 0.22, 0.2, 0], L));
        }
        for (let i = 0; i < n; i++) mb.tri(apex, ring[i], ring[(i + 1) % n]);
      }
    }
    buildMountains() {
      const mb = this.far;
      const r = G.RNG(11);
      [[6200, 900, 0.55], [4200, 650, 0.7], [2600, 420, 0.85]].forEach(([R, amp, shade], ri) => {
        const n = 200, pts = [], ph = r() * 10;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU;
          // higher to the north (-z, behind the far house) where the aurora hangs
          const north = Math.max(0, -Math.sin(a));
          let hgt = amp * (0.3 + 0.6 * Math.abs(this.noise2(a * 3.1 + ph, ri * 7.3))) + amp * 0.5 * Math.pow(Math.abs(this.noise2(a * 9 + ph * 2, ri)), 1.5) + north * amp * 0.35;
          pts.push([Math.cos(a) * R, hgt - 60, Math.sin(a) * R]);
        }
        mb.need((n + 1) * 3);
        const rows = [[], [], []];
        for (let i = 0; i <= n; i++) {
          const p = pts[i];
          const toC = V3.norm([], [-p[0], 0, -p[2]]);
          const pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(n, i + 1)];
          const tilt = (pb[1] - pa[1]) / (2 * R * TAU / n);
          const side = V3.norm([], V3.cross([], toC, [0, 1, 0]));
          const nrm = V3.norm([], V3.add([], V3.add([], toC, [0, 0.9, 0]), V3.scale([], side, -tilt * 1.2)));
          const snow = [0.78 * shade, 0.83 * shade, 0.92 * shade, 0], rock = [0.22 * shade, 0.25 * shade, 0.3 * shade, 0], base = [0.07, 0.09, 0.13, 0];
          rows[0].push(mb.vWorld(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], snow, [0, 0, 0, 1]));
          const m = [p[0] + toC[0] * R * 0.02, p[1] * 0.55 - 40, p[2] + toC[2] * R * 0.02];
          rows[1].push(mb.vWorld(m[0], m[1], m[2], nrm[0], nrm[1] * 0.6, nrm[2], ri === 2 ? rock : snow, [0, 0, 0, 0.8]));
          rows[2].push(mb.vWorld(p[0] + toC[0] * R * 0.05, -120, p[2] + toC[2] * R * 0.05, toC[0], 0.3, toC[2], base, [0, 0, 0, 0.5]));
        }
        for (let i = 0; i < n; i++) { mb.quadI(rows[1][i], rows[0][i], rows[0][i + 1], rows[1][i + 1]); mb.quadI(rows[2][i], rows[1][i], rows[1][i + 1], rows[2][i + 1]); }
      });
    }
    buildSky() {
      const mb = new G.MeshBuilder('world');
      const n = 28, m = 14, grid = [];
      for (let j = 0; j <= m; j++) {
        const el = -0.3 + (j / m) * (Math.PI / 2 + 0.3), row = [];
        mb.need(n + 1);
        for (let i = 0; i <= n; i++) { const az = (i / n) * TAU; row.push(mb.vWorld(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el), 0, 1, 0, [0, 0, 0, 0], [0, 0, 0, 0])); }
        grid.push(row);
      }
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) mb.quadI(grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]);
      this.skyB = mb;
      const st = new G.MeshBuilder('pts'), r = G.RNG(3);
      st.need(2600);
      for (let i = 0; i < 2600; i++) {
        const z = r() * 0.97 + 0.03, a = r() * TAU, rr = Math.sqrt(1 - z * z);
        const big = Math.pow(r(), 6);
        st.point(st.vPts(Math.cos(a) * rr, z, Math.sin(a) * rr, r(), big, 0.25 + 0.75 * Math.pow(r(), 2) + big * 0.5, 0));
      }
      this.starsB = st;
    }
    // aurora: big curtains to the north (behind the far house) and one arching overhead
    buildAurora() {
      const mb = new G.MeshBuilder('fx'), r = G.RNG(31);
      const curtains = [
        { c: [300, 0, -5200], len: 10000, ang: 0.08, h0: 1300, h1: 3600, I: 1.0 },
        { c: [-2200, 0, -3300], len: 6500, ang: -0.45, h0: 1100, h1: 2900, I: 0.8 },
        { c: [2600, 0, -2600], len: 6000, ang: 0.62, h0: 1200, h1: 3100, I: 0.7 },
        { c: [0, 0, -900], len: 7000, ang: 0.1, h0: 2600, h1: 4800, I: 0.5 },
      ];
      for (const Cc of curtains) {
        const n = 90, dir = [Math.cos(Cc.ang), 0, Math.sin(Cc.ang)], perp = [-dir[2], 0, dir[0]];
        mb.need((n + 1) * 2);
        const a = [], b = [];
        const ph = r() * 10;
        for (let i = 0; i <= n; i++) {
          const f = i / n, s = (f - 0.5) * Cc.len;
          const bend = Math.sin(f * 3.1 + ph) * Cc.len * 0.06 + Math.sin(f * 7.3 + ph) * Cc.len * 0.02;
          const x = Cc.c[0] + dir[0] * s + perp[0] * bend, z = Cc.c[2] + dir[2] * s + perp[2] * bend;
          a.push(mb.vFx(x, Cc.h0 + Math.sin(f * 5 + ph) * 150, z, f, 0, [1, 1, 1, 1], perp[0], perp[2], ph, Cc.I));
          b.push(mb.vFx(x, Cc.h1 + Math.sin(f * 4 + ph) * 300, z, f, 1, [1, 1, 1, 1], perp[0], perp[2], ph, Cc.I));
        }
        for (let i = 0; i < n; i++) mb.quadI(a[i], a[i + 1], b[i + 1], b[i]);
      }
      this.auroraB = mb;
    }
    upload() {
      const E = G.gl3d;
      this.meshes = {
        ice: E.mesh(this.iceB.data()), near: E.mesh(this.near.data()), lake: E.mesh(this.lake.data()), far: E.mesh(this.far.data()),
        glows: E.mesh(this.fxB.data()), crowd: E.mesh(this.crowdB.data()), signs: E.mesh(this.texB.data()),
        sky: E.mesh(this.skyB.data()), stars: E.mesh(this.starsB.data()), aurora: E.mesh(this.auroraB.data()),
      };
      this.counts = {};
      for (const k in this.meshes) this.counts[k] = Math.round(this.meshes[k].tris);
      this.iceB = this.near = this.lake = this.far = this.fxB = this.crowdB = this.texB = this.skyB = this.starsB = this.auroraB = null;
      return this;
    }
    // lights that matter for a point (people, stones): the strongest few, as { dir, col }
    lightsAt(p, n) {
      const res = [];
      for (const L of this.lights) {
        const dx = L.p[0] - p[0], dy = L.p[1] - p[1], dz = L.p[2] - p[2], d2 = dx * dx + dy * dy + dz * dz;
        const e = L.I / (1 + d2 / (L.R * L.R));
        if (e < 0.02) continue;
        const d = Math.sqrt(d2);
        res.push({ e, dir: [dx / d, dy / d, dz / d], col: L.col, L, d });
      }
      res.sort((a, b) => b.e - a.e);
      return res.slice(0, n || 2);
    }
  }
  G.CurlVenue = CurlVenue;
})();
