'use strict';
/* RENDER — one frame: sky, stars, aurora, far hills, (over the river: the town mirrored in the water), the town,
   the sleigh with its pilot, the loads and the rope, the water surface, soft shadows, the ghost and the sleigh's
   outline when a house hides it, then the additive layers (lamp glows, target beacons, snowfall, particles).
   Moving lights: the two rocket flames, the lantern and a flash (crashes, deliveries); the sleigh is also lit by the
   two street lamps nearest it. Also: projection of world points to the screen for the HUD. */
(function () {
  const G = window.G;
  const M = G.m4, V3 = G.v3;

  const ENV = {
    fog: [0.08, 0.095, 0.145], zen: [0.004, 0.007, 0.024], hor: [0.075, 0.08, 0.115], town: [0.14, 0.09, 0.05],
    // the moon lights the town from the front left; its disc hangs over the hills behind (only for looks)
    moonDir: V3.norm([], [-0.35, 0.55, 0.75]), moonDisc: V3.norm([], [0.45, 0.32, -0.83]), moonCol: [0.46, 0.53, 0.78], sky: [0.075, 0.095, 0.155], gnd: [0.04, 0.045, 0.06], aur: [0.03, 0.16, 0.08],
  };
  G.ENV = ENV;

  function noiseTex(n) {
    // tileable value noise, three octaves in r, g, b (+ a white noise channel)
    const [c, x] = G.makeCanvas(n, n), img = x.createImageData(n, n), r = G.RNG(11);
    const oct = (cells) => { const g = []; for (let i = 0; i < cells * cells; i++) g.push(r()); return (u, v) => {
      const X = u * cells, Y = v * cells, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
      const s = (t) => t * t * (3 - 2 * t), at = (i, j) => g[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
      const a = at(x0, y0), b = at(x0 + 1, y0), cc = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
      return (a + (b - a) * s(fx)) * (1 - s(fy)) + (cc + (d - cc) * s(fx)) * s(fy); }; };
    const o1 = oct(8), o2 = oct(16), o3 = oct(32), o4 = oct(64);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n, k = (j * n + i) * 4;
      img.data[k] = (o1(u, v) * 0.6 + o2(u, v) * 0.4) * 255;
      img.data[k + 1] = (o2(u, v) * 0.6 + o3(u, v) * 0.4) * 255;
      img.data[k + 2] = (o3(u, v) * 0.5 + o4(u, v) * 0.5) * 255;
      img.data[k + 3] = r() * 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  const LP = new Float32Array(24), LC = new Float32Array(24), LP3 = new Float32Array(12), LC3 = new Float32Array(12), LPo = new Float32Array(24), LCo = new Float32Array(24);
  const GHOST = [0.35, 0.85, 1];
  const ZERO24 = new Float32Array(24);
  const tmpM = M.new(), tmpM2 = M.new(), tmpM3 = M.new(), IDENT = M.new();

  const R = (G.R = {
    view: M.new(), proj: M.new(), vp: M.new(), t: 0, emis: 1, aurI: 1, storm: 0,
    init() {
      const E = G.gl3d;
      this.P = {};
      for (const k in G.SHADERS) { const S = G.SHADERS[k]; this.P[k] = E.program(k, S.vs, S.fs, S.layout); }
      this.noise = E.texture(noiseTex(256), { repeat: true });
      const N = 4096;
      this.parts = E.mesh({ layout: 'fx', chunks: [{ buf: new ArrayBuffer(N * G.LAYOUT.fx.stride), idx: (() => { const a = new Uint16Array(N); for (let i = 0; i < N; i++) a[i] = i; return a; })() }] }, true);
      this.partBuf = new ArrayBuffer(N * G.LAYOUT.fx.stride);
      this.partF = new Float32Array(this.partBuf); this.partU = new Uint8Array(this.partBuf);
      // the shadow blots: up to 8 quads rewritten every frame
      const SN = 8;
      this.shadeBuf = new ArrayBuffer(SN * 4 * G.LAYOUT.fx.stride);
      this.shadeF = new Float32Array(this.shadeBuf); this.shadeU = new Uint8Array(this.shadeBuf);
      this.shade = E.mesh({ layout: 'fx', chunks: [{ buf: this.shadeBuf.slice(0), idx: (() => { const a = new Uint16Array(SN * 6); for (let i = 0; i < SN; i++) a.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); return a; })() }] }, true);
      // a beacon: a vertical light column standing on its point (scaled by its height: 0.14 of it wide)
      const bB = new G.MeshBuilder('fx', { cap: 8 });
      const v0 = bB.vFx(-0.07, 0, 0.03, 0, 0, [1, 1, 1, 1], 0), v1 = bB.vFx(0.07, 0, 0.03, 1, 0, [1, 1, 1, 1], 0), v2 = bB.vFx(0.07, 1, 0.03, 1, 1, [1, 1, 1, 1], 0), v3 = bB.vFx(-0.07, 1, 0.03, 0, 1, [1, 1, 1, 1], 0);
      bB.quadI(v0, v1, v2, v3);
      this.beacon = E.mesh(bB.data());
      G.SLED.init();
      return true;
    },
    setLevel(W) {
      if (this.L && this.L.meshes) this.free(this.L.meshes);
      this.W = W;
      this.L = G.World3D.build(W);
      const sk = W.def.sky || {};
      this.aurI = sk.aur == null ? 1 : sk.aur; this.storm = sk.storm || 0; this.fogK = sk.fog || 1; this.snowK = sk.snow == null ? 0.6 : sk.snow;
    },
    free(Ms) {
      const gl = G.gl3d.gl;
      for (const k in Ms) { const m = Ms[k]; if (!m) continue; for (const c of m.chunks) { gl.deleteBuffer(c.vb); gl.deleteBuffer(c.ib); } const i = G.gl3d.meshes.indexOf(m); if (i >= 0) G.gl3d.meshes.splice(i, 1); }
    },
    // camera: { eye, at, fov } -> matrices
    camera(c, w, h) {
      M.lookAt(this.view, c.eye, c.at, [0, 1, 0]);
      M.persp(this.proj, c.fov * Math.PI / 180, w / h, c.near || 0.5, c.far || 3000);
      // a shifted lens (like an architect's camera): the view stays level, so towers stay upright, and the
      // picture is moved down to look at a point below the eye
      if (c.shift) this.proj[9] = -this.proj[5] * c.shift;
      M.mul(this.vp, this.proj, this.view);
      this.eye = c.eye; this.fov = c.fov; this.w = w; this.h = h;
      this.f = h / (2 * Math.tan(c.fov * Math.PI / 360));
    },
    toScreen(p, out) {
      const o = M.project([0, 0, 0, 0], this.vp, p);
      if (o[3] <= 0.05) return null;
      out = out || {};
      out.x = (o[0] * 0.5 + 0.5) * G.W; out.y = (1 - (o[1] * 0.5 + 0.5)) * G.H; out.z = o[3];
      return out;
    },
    // set the scene uniforms of the world program (lights: Float32Array(24) positions / colours)
    worldUniforms(P, lp, lc) {
      const E = G.gl3d, storm = this.storm;
      E.use(P);
      E.m4(P, 'u_vp', this.vp); E.m4(P, 'u_model', IDENT); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t);
      E.u3v(P, 'u_moonDir', ENV.moonDir); E.u3f(P, 'u_moonCol', ENV.moonCol[0] * (1 - storm * 0.6), ENV.moonCol[1] * (1 - storm * 0.6), ENV.moonCol[2] * (1 - storm * 0.6));
      const a = this.aurI * 0.25;
      E.u3f(P, 'u_skyCol', ENV.sky[0] + ENV.aur[0] * a + storm * 0.03, ENV.sky[1] + ENV.aur[1] * a + storm * 0.035, ENV.sky[2] + ENV.aur[2] * a + storm * 0.04);
      E.u3v(P, 'u_gndCol', ENV.gnd);
      E.u1f(P, 'u_emis', this.emis); E.u1f(P, 'u_mirror', -999); E.u1f(P, 'u_ghost', 0); E.u3v(P, 'u_ghostCol', GHOST);
      E.u1f(P, 'u_fogD', 0.011 * this.fogK); E.u1f(P, 'u_fogY', 0); E.u1f(P, 'u_fogS', 6);
      E.u3v(P, 'u_fogCol', this.fogCol);
      E.u4v(P, 'u_lp', lp); E.u4v(P, 'u_lc', lc);
      E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
      return P;
    },
    model(P, x, y, z, a, yaw, s) {
      // T(x, y, z) * Rz(a) * Ry(yaw) * S(s)
      M.rotZ(tmpM, a); M.rotY(tmpM2, yaw || 0); M.mul(tmpM3, tmpM, tmpM2);
      if (s && s !== 1) for (let i = 0; i < 12; i++) tmpM3[i] *= s;
      tmpM3[12] = x; tmpM3[13] = y; tmpM3[14] = z;
      G.gl3d.m4(P, 'u_model', tmpM3);
      return tmpM3;
    },
    // o: { sled: {x, y, a, yaw, tl, tr, gold, show}, cargo: [{C, x, y, a, show}], rope: [[x, y], ...] | null,
    //      ghost: {x, y, a, yaw, k, col} | null, beacons: [{x, y, h, col, a}], lights: [[x, y, z, r, cr, cg, cb] x up to 4],
    //      shades: [[x, y, w, a]], parts, snow: 0..1, wind,
    //      others: [{x, y, a, yaw, tl, tr, col, show, lights: [3 lights]}] (the other sleighs of a race),
    //      gates: [{x, y, r, yaw, kind: 'next' | 'fin' | 'later' | 'done'}] }
    frame(cam, o) {
      const E = G.gl3d, gl = E.gl, L = this.L, Q = G.q();
      const w = G.glCanvas.width, h = G.glCanvas.height;
      this.camera(cam, w, h);
      const storm = this.storm;
      this.fogCol = [ENV.fog[0] + storm * 0.06, ENV.fog[1] + storm * 0.07, ENV.fog[2] + storm * 0.085];
      // moving lights
      LP.fill(0); LC.fill(0);
      (o.lights || []).slice(0, 4).forEach((l, i) => { LP.set([l[0], l[1], l[2], l[3]], i * 4); LC.set([l[4], l[5], l[6], 1], i * 4); });
      E.begin(w, h, this.fogCol);
      // --- sky, stars, aurora ---
      E.depth(false, false); E.blend(null);
      let P = E.use(this.P.sky);
      E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye);
      E.u3f(P, 'u_zen', ENV.zen[0] + storm * 0.02, ENV.zen[1] + storm * 0.025, ENV.zen[2] + storm * 0.035);
      E.u3f(P, 'u_hor', ENV.hor[0] + storm * 0.05, ENV.hor[1] + storm * 0.06, ENV.hor[2] + storm * 0.07);
      E.u3v(P, 'u_town', ENV.town); E.u3v(P, 'u_moonDisc', ENV.moonDisc); E.u3v(P, 'u_aur', ENV.aur); E.u1f(P, 'u_aurI', this.aurI); E.u1f(P, 'u_storm', storm);
      E.draw(L.meshes.sky);
      E.blend('add');
      if (storm < 0.8) {
        P = E.use(this.P.stars); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_px', G.rs); E.u1f(P, 'u_k', 1 - storm);
        E.draw(L.meshes.stars, gl.POINTS);
        P = E.use(this.P.aurora); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_aurI', this.aurI * (1 - storm));
        E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
        E.draw(L.meshes.aurora);
      }
      // --- far hills ---
      E.blend(null); E.depth(true, true);
      P = this.worldUniforms(this.P.world, ZERO24, ZERO24);
      E.u1f(P, 'u_fogD', 0.0011 * this.fogK); E.u1f(P, 'u_fogS', 0);
      E.draw(L.meshes.far);
      // the landmarks behind the town (thin haze, so the floodlights still carry)
      if (L.meshes.mid) { E.u1f(P, 'u_fogD', 0.0026 * this.fogK); E.u1f(P, 'u_fogS', 6); E.draw(L.meshes.mid); }
      // --- the town mirrored in the river ---
      const water = L.meshes.water && Q.fx > 1 && o.mirror !== false ? L.water[0] : null;
      if (water) {
        P = this.worldUniforms(this.P.world, LP, LC);
        E.u1f(P, 'u_mirror', water.y);
        E.draw(L.meshes.world);
        if (L.meshes.mid) { E.u1f(P, 'u_fogD', 0.0028 * this.fogK); E.draw(L.meshes.mid); E.u1f(P, 'u_fogD', 0.011 * this.fogK); }
        if (o.sled && o.sled.show) this.drawSled(P, o.sled);
        E.u1f(P, 'u_mirror', -999);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        // (the far hills keep their depth lost; nothing near reaches them)
      }
      // --- the town ---
      P = this.worldUniforms(this.P.world, LP, LC);
      E.draw(L.meshes.world);
      // --- the sleigh's outline where houses hide it (drawn before the sleigh, so only the town can hide it) ---
      if (o.sled && o.sled.show) {
        E.blend('add'); E.depth(true, false);
        E.u1f(P, 'u_ghost', 0.55);
        gl.depthFunc(gl.GREATER);
        this.model(P, o.sled.x, o.sled.y, 0, o.sled.a, o.sled.yaw);
        E.draw(G.SLED.mesh.body); E.draw(G.SLED.mesh.pilot);
        for (const c of o.cargo || []) if (c.show && c.hooked) { this.model(P, c.x, c.y, 0, c.a || 0, 0, c.s || 1); E.draw(G.SLED.cargoMesh(c.C)); }
        gl.depthFunc(gl.LEQUAL);
        E.u1f(P, 'u_ghost', 0);
        E.blend(null); E.depth(true, true);
        E.m4(P, 'u_model', IDENT);
      }
      // --- the sleigh, the loads, the rope (lit by the moving lights and the two nearest lamps) ---
      if (o.sled && o.sled.show) {
        const near = L.nearest(o.sled.x, o.sled.y, 0, 2);
        const lp2 = LP.slice(0), lc2 = LC.slice(0);
        near.forEach((l, i) => { lp2.set([l.p[0], l.p[1], l.p[2], l.r], (4 + i) * 4); lc2.set([l.c[0], l.c[1], l.c[2], 1], (4 + i) * 4); });
        E.u4v(P, 'u_lp', lp2); E.u4v(P, 'u_lc', lc2);
        this.drawSled(P, o.sled);
      }
      // the other sleighs of a race: each lit by its own flames and lantern, the flash slot, and its nearest lamps
      for (const s of o.others || []) {
        if (!s.show) continue;
        LPo.fill(0); LCo.fill(0);
        (s.lights || []).slice(0, 3).forEach((l, i) => { LPo.set([l[0], l[1], l[2], l[3]], i * 4); LCo.set([l[4], l[5], l[6], 1], i * 4); });
        LPo.set(LP.subarray(12, 16), 12); LCo.set(LC.subarray(12, 16), 12);
        L.nearest(s.x, s.y, 0, 2).forEach((l, i) => { LPo.set([l.p[0], l.p[1], l.p[2], l.r], (4 + i) * 4); LCo.set([l.c[0], l.c[1], l.c[2], 1], (4 + i) * 4); });
        E.u4v(P, 'u_lp', LPo); E.u4v(P, 'u_lc', LCo);
        this.drawSled(P, s);
      }
      // the gates of a race: rings of light
      if (o.gates && o.gates.length) {
        E.u4v(P, 'u_lp', LP); E.u4v(P, 'u_lc', LC);
        const K = G.SLED.mesh.ring;
        for (const g of o.gates) { this.model(P, g.x, g.y, 0, 0, g.yaw || 0, g.r); E.draw(K[g.kind] || K.later); }
        E.m4(P, 'u_model', IDENT);
      }
      for (const c of o.cargo || []) {
        if (!c.show) continue;
        const near = L.nearest(c.x, c.y, 0, 2), lp2 = LP.slice(0), lc2 = LC.slice(0);
        near.forEach((l, i) => { lp2.set([l.p[0], l.p[1], l.p[2], l.r], (4 + i) * 4); lc2.set([l.c[0], l.c[1], l.c[2], 1], (4 + i) * 4); });
        E.u4v(P, 'u_lp', lp2); E.u4v(P, 'u_lc', lc2);
        E.u1f(P, 'u_emis', 1 + (c.glow || 0));
        this.model(P, c.x, c.y, 0, c.a || 0, c.yaw || 0, c.s || 1);
        E.draw(G.SLED.cargoMesh(c.C));
      }
      E.u1f(P, 'u_emis', this.emis);
      if (o.rope && o.rope.length > 1) {
        E.u4v(P, 'u_lp', LP); E.u4v(P, 'u_lc', LC);
        for (let i = 0; i < o.rope.length - 1; i++) {
          const a = o.rope[i], b = o.rope[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
          // the unit segment points along +y: rotate it onto a -> b and stretch it
          const ang = Math.atan2(-dx, dy);
          M.rotZ(tmpM, ang);
          tmpM[4] *= len; tmpM[5] *= len; tmpM[6] *= len;
          tmpM[12] = a[0]; tmpM[13] = a[1]; tmpM[14] = 0;
          E.m4(P, 'u_model', tmpM);
          E.draw(G.SLED.mesh.rope);
        }
      }
      E.m4(P, 'u_model', IDENT);
      // --- the water surface ---
      if (L.meshes.water) {
        E.blend('alpha'); E.depth(true, false);
        P = E.use(this.P.water);
        E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_fogD', 0.0021 * this.fogK); E.u3v(P, 'u_fogCol', this.fogCol);
        E.u4v(P, 'u_lp', LP); E.u4v(P, 'u_lc', LC);
        E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
        if (!water) { /* no mirror: the water is drawn darker and opaque */ }
        E.draw(L.meshes.water);
      }
      // --- soft shadows under the sleigh and the loads ---
      if (o.shades && o.shades.length) {
        const n = this.writeShades(o.shades);
        if (n) {
          E.updateMesh(this.shade, new Uint8Array(this.shadeBuf, 0, n * 4 * G.LAYOUT.fx.stride));
          E.blend('mul'); E.depth(true, false);
          P = E.use(this.P.shade); E.m4(P, 'u_vp', this.vp);
          gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
          E.draw(this.shade, null, n * 6);
          gl.disable(gl.POLYGON_OFFSET_FILL);
        }
      }
      // --- the ghost of the best run, and the sleigh's outline where houses hide it ---
      E.blend('add'); E.depth(true, false);
      if (o.ghost && o.ghost.k > 0.01) {
        P = this.worldUniforms(this.P.world, ZERO24, ZERO24);
        E.u1f(P, 'u_ghost', o.ghost.k); E.u3v(P, 'u_ghostCol', o.ghost.col || GHOST);
        this.model(P, o.ghost.x, o.ghost.y, 0, o.ghost.a, o.ghost.yaw);
        E.draw(G.SLED.mesh.body);
        E.draw(G.SLED.mesh.pilot);
      }
      // --- additive light: glows, beacons, snowfall, particles ---
      P = E.use(this.P.glow); E.m4(P, 'u_view', this.view); E.m4(P, 'u_proj', this.proj); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_pxw', 1000 / this.f); E.u1f(P, 'u_k', 1 - storm * 0.45); E.u1f(P, 'u_fogS', 6); E.u1f(P, 'u_fogD', 0.009 * this.fogK);
      E.draw(L.meshes.glows);
      if (o.beacons && o.beacons.length) {
        P = E.use(this.P.beacon); E.m4(P, 'u_vp', this.vp); E.u1f(P, 'u_time', this.t);
        for (const b of o.beacons) { E.u4f(P, 'u_at', b.x, b.y, 0, b.h); E.u3v(P, 'u_col', b.col); E.u1f(P, 'u_a', b.a); E.draw(this.beacon); }
      }
      if (Q.snow > 0 && o.snow !== 0) {
        P = E.use(this.P.snowfall);
        E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t);
        const at = cam.at;
        E.u3f(P, 'u_ctr', at[0], at[1], at[2] + 6);
        E.u3f(P, 'u_wind', (o.wind || 0) * 1.1, 0, 0.2); E.u1f(P, 'u_box', 44); E.u1f(P, 'u_size', 0.05 * this.f); E.u1f(P, 'u_amb', 0.07 + storm * 0.05); E.u1f(P, 'u_fall', 1.1 + storm * 0.8);
        LP3.set(LP.subarray(0, 12)); LC3.set(LC.subarray(0, 12));
        E.u4v(P, 'u_lp', LP3); E.u4v(P, 'u_lc', LC3);
        const n = Math.round(L.meshes.snowfall.chunks[0].n * Q.snow * G.clamp((o.snow == null ? 1 : o.snow) * this.snowK, 0, 1));
        if (n > 0) E.draw(L.meshes.snowfall, gl.POINTS, n);
      }
      if (o.parts && o.parts.n) {
        const n = this.writeParts(o.parts);
        if (n) {
          E.updateMesh(this.parts, new Uint8Array(this.partBuf, 0, n * G.LAYOUT.fx.stride));
          P = E.use(this.P.part); E.m4(P, 'u_vp', this.vp); E.u1f(P, 'u_px', this.f);
          E.draw(this.parts, gl.POINTS, n);
        }
      }
      E.depth(true, true); E.blend(null);
    },
    drawSled(P, s) {
      const E = G.gl3d, K = G.SLED.mesh;
      const m = this.model(P, s.x, s.y, 0, s.a, s.yaw);
      E.draw(s.col != null ? K.bodyCol[s.col] || K.body : s.gold ? K.bodyGold : K.body);
      // the pilot leans a little against the tilt
      const lean = -s.a * 0.25 + (s.lean || 0);
      this.model(P, s.x, s.y, 0, s.a, s.yaw);
      M.rotZ(tmpM, lean * Math.cos(s.yaw)); M.mul(tmpM2, m, tmpM); E.m4(P, 'u_model', tmpM2);
      E.draw(K.pilot);
      const pil = M.copy(M.new(), tmpM2);
      // levers and arms: the lever on the near side drives the rear pod
      const near = Math.cos(s.yaw) > 0 ? s.tl : s.tr, far = Math.cos(s.yaw) > 0 ? s.tr : s.tl;
      for (const [z, on] of [[0.25, near], [-0.25, far]]) {
        const th = 0.15 + on * 0.45;
        M.rotZ(tmpM, -th); tmpM[12] = 0.45; tmpM[13] = 0.17; tmpM[14] = z;
        M.mul(tmpM2, m, tmpM); E.m4(P, 'u_model', tmpM2); E.draw(K.lever);
        const tx = 0.45 + Math.sin(th) * 0.45, ty = 0.17 + Math.cos(th) * 0.45, sx = -0.05, sy = 0.78;
        const ang = Math.atan2(ty - sy, tx - sx) - Math.atan2(-0.16, 0.47);
        M.rotZ(tmpM, ang); tmpM[12] = sx; tmpM[13] = sy; tmpM[14] = z;
        M.mul(tmpM2, pil, tmpM); E.m4(P, 'u_model', tmpM2); E.draw(K.arm);
      }
    },
    writeShades(list) {
      const S = G.LAYOUT.fx.stride, f = this.shadeF, u = this.shadeU;
      let n = 0;
      for (const q of list) {
        if (n >= 8) break;
        const [x, y, w, a] = q, d = w * 0.6;
        const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let k = 0; k < 4; k++) {
          const o = (n * 4 + k) * S, fo = o >> 2;
          f[fo] = x + cs[k][0] * w; f[fo + 1] = y + 0.02; f[fo + 2] = cs[k][1] * d; f[fo + 3] = cs[k][0]; f[fo + 4] = cs[k][1];
          u[o + 20] = 0; u[o + 21] = 0; u[o + 22] = 0; u[o + 23] = G.clamp(a, 0, 1) * 255;
        }
        n++;
      }
      return n;
    },
    writeParts(ps) {
      const S = G.LAYOUT.fx.stride, f = this.partF, u = this.partU;
      let n = 0;
      for (const q of ps.list) {
        if (!q.alive) continue;
        if (n >= 4096) break;
        const o = n * S, fo = o >> 2;
        f[fo] = q.p[0]; f[fo + 1] = q.p[1]; f[fo + 2] = q.p[2]; f[fo + 3] = 0; f[fo + 4] = 0;
        u[o + 20] = G.clamp(q.c[0], 0, 1) * 255; u[o + 21] = G.clamp(q.c[1], 0, 1) * 255; u[o + 22] = G.clamp(q.c[2], 0, 1) * 255; u[o + 23] = G.clamp(q.a, 0, 1) * 255;
        f[fo + 6] = q.size; f[fo + 7] = q.bright; f[fo + 8] = q.kind; f[fo + 9] = 0;
        n++;
      }
      return n;
    },
  });
})();
