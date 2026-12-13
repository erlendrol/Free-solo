'use strict';
/* SKISKYTING — renderer: sky, stars, aurora (+ the storm curtain overhead when it is earned), mountains, the town,
   terrain + structures, the forest, the trail/stadium snow, the crowd, signs, the big screen, all dynamic things
   (one buffer), soft shadows (multiplied), then the additive light (beams, glows, snowfall, particles) and, at the
   range, the view through the rear sight. ~17-19 draw calls. Shares only gl3d/m4/MeshBuilder with the ski jump. */
(function () {
  const G = window.G;
  const BI = G.BI;
  const M = G.m4, V3 = G.v3;

  const R = (BI.R = {
    view: M.new(), proj: M.new(), vp: M.new(), t: 0, flood: 1, emis: 1, aurI: 0.75, storm: 0, cheer: 0, fogD: 0.0042,
    init() {
      const E = G.gl3d;
      this.P = G.biPrograms();
      this.noise = E.texture(G.TEX.noise(256), { repeat: true });
      this.crowdTex = E.texture(G.TEX.crowd(), {});
      this.dyn = new BI.DynBuf(32000);
      const fxS = G.LAYOUT.fx.stride;
      // particles (points) and shadows (quads)
      this.parts = E.mesh({ layout: 'fx', chunks: [{ buf: new ArrayBuffer(3000 * fxS), idx: (() => { const a = new Uint16Array(3000); for (let i = 0; i < 3000; i++) a[i] = i; return a; })() }] }, true);
      this.partBuf = new ArrayBuffer(3000 * fxS); this.partF = new Float32Array(this.partBuf); this.partU = new Uint8Array(this.partBuf);
      const SQ = 400;
      this.shade = E.mesh({ layout: 'fx', chunks: [{ buf: new ArrayBuffer(SQ * 4 * fxS), idx: (() => { const a = new Uint16Array(SQ * 6); for (let q = 0, v = 0; q < a.length; q += 6, v += 4) a.set([v, v + 1, v + 2, v, v + 2, v + 3], q); return a; })() }] }, true);
      this.shadeBuf = new ArrayBuffer(SQ * 4 * fxS); this.shadeF = new Float32Array(this.shadeBuf); this.shadeU = new Uint8Array(this.shadeBuf); this.shadeN = 0; this.shadeCap = SQ;
      // the sight: one full-screen quad
      const mb = new G.MeshBuilder('fx');
      mb.need(4);
      const a = mb.vFx(-1, -1, 0, 0, 0), b = mb.vFx(1, -1, 0, 1, 0), c = mb.vFx(1, 1, 0, 1, 1), d = mb.vFx(-1, 1, 0, 0, 1);
      mb.quadI(a, b, c, d);
      this.sightMesh = E.mesh(mb.data());
      // the big screen's picture
      [this.screenCanvas, this.screenCtx] = G.makeCanvas(512, 288);
      this.screenTex = E.texture(this.screenCanvas, { mips: false });
      return true;
    },
    setVenue(V) {
      this.V = V;
      // the big screen quad (its own texture)
      const sc = V.screen, mb = new G.MeshBuilder('fx');
      mb.need(4);
      const c = [1, 1, 1, 1], a = sc.corners[0], b = sc.corners[1], h = sc.h;
      const i0 = mb.vFx(a[0], a[1], a[2], 0, 1, c, 1), i1 = mb.vFx(b[0], b[1], b[2], 1, 1, c, 1), i2 = mb.vFx(b[0], b[1] + h, b[2], 1, 0, c, 1), i3 = mb.vFx(a[0], a[1] + h, a[2], 0, 0, c, 1);
      mb.quadI(i0, i1, i2, i3);
      this.screenMesh = G.gl3d.mesh(mb.data());
    },
    updateScreen() { G.gl3d.updateTexture(this.screenTex, this.screenCanvas); },
    camera(c, w, h) {
      const up = [0, 1, 0];
      let u = up;
      if (c.roll) {
        const f = V3.norm([], V3.sub([], c.at, c.eye)), r = V3.norm([], V3.cross([], f, up)), uu = V3.cross([], r, f);
        const cr = Math.cos(c.roll * Math.PI / 180), sr = Math.sin(c.roll * Math.PI / 180);
        u = V3.add([], V3.scale([], uu, cr), V3.scale([], r, sr));
      }
      M.lookAt(this.view, c.eye, c.at, u);
      M.persp(this.proj, c.fov * Math.PI / 180, w / h, c.near || 0.25, c.far || 9000);
      M.mul(this.vp, this.proj, this.view);
      this.eye = c.eye; this.w = w; this.h = h; this.fov = c.fov;
      this.f = h / (2 * Math.tan(c.fov * Math.PI / 360));
    },
    toScreen(p) {
      const o = M.project([0, 0, 0, 0], this.vp, p);
      if (o[3] <= 0.05) return null;
      return { x: (o[0] * 0.5 + 0.5) * G.W, y: (1 - (o[1] * 0.5 + 0.5)) * G.H, z: o[3] };
    },
    sceneUniforms(P, fogD) {
      const E = G.gl3d, ENV = BI.ENV;
      E.use(P);
      E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t);
      E.u3v(P, 'u_moonDir', ENV.moonDir); E.u3v(P, 'u_moonCol', ENV.moonCol);
      const a = this.aurI * (0.6 + this.storm * 2);
      E.u3f(P, 'u_skyCol', ENV.sky[0] + ENV.aur[0] * a * 0.3, ENV.sky[1] + ENV.aur[1] * a * 0.3, ENV.sky[2] + ENV.aur[2] * a * 0.3);
      E.u3v(P, 'u_gndCol', ENV.gnd);
      E.u1f(P, 'u_flood', this.flood); E.u1f(P, 'u_emis', this.emis);
      E.u1f(P, 'u_fogD', fogD == null ? this.fogD : fogD); E.u1f(P, 'u_fogH', 4);
      E.u4f(P, 'u_glowC', 0, 0, -10, 140); E.u3v(P, 'u_glowCol', ENV.glow); E.u3v(P, 'u_fogCol', ENV.fog);
      return P;
    },
    // shadows: { p (ground point), dir (unit, horizontal), len, w, k, grade }
    beginShadows() { this.shadeN = 0; },
    shadow(p, dx, dz, len, w, k, gy) {
      if (this.shadeN >= this.shadeCap) return;
      const S = G.LAYOUT.fx.stride, f = this.shadeF, u = this.shadeU;
      const rx = -dz, rz = dx;
      const corners = [[-0.35, -1], [1, -1], [1, 1], [-0.35, 1]];
      const uvs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < 4; i++) {
        const along = corners[i][0] * len, acr = corners[i][1] * w;
        const o = (this.shadeN * 4 + i) * S, fo = o >> 2;
        f[fo] = p[0] + dx * along + rx * acr; f[fo + 2] = p[2] + dz * along + rz * acr;
        f[fo + 1] = p[1] + 0.04 + (gy || 0) * along;
        f[fo + 3] = uvs[i][0] * 0.75 + 0.25 * (i === 0 || i === 3 ? 1 : 0); f[fo + 4] = uvs[i][1];
        u[o + 20] = 0; u[o + 21] = 0; u[o + 22] = 0; u[o + 23] = G.clamp(k, 0, 1) * 255;
      }
      this.shadeN++;
    },
    // o: { dyn (filled DynBuf), parts (G.FX), sight: { k, cx, cy, ap, ring:[in,out], eye:[x,y] }, snow, wind, noScreen }
    frame(cam, o) {
      const E = G.gl3d, gl = E.gl, V = this.V, Q = G.q();
      o = o || {};
      const w = G.glCanvas.width, h = G.glCanvas.height;
      this.camera(cam, w, h);
      this.fogD = o.fogD || 0.0042;
      E.begin(w, h, BI.ENV.fog);
      // --- sky ---
      E.depth(false, false); E.blend(null);
      let P = this.sceneUniforms(this.P.sky);
      const ENV = BI.ENV;
      E.u3v(P, 'u_zen', ENV.zen); E.u3v(P, 'u_hor', ENV.hor); E.u3v(P, 'u_town', ENV.town); E.u3f(P, 'u_townDir', 0.75, 0, 0.66); E.u3v(P, 'u_aur', ENV.aur); E.u1f(P, 'u_aurI', this.aurI * (1 + this.storm * 2.5));
      E.draw(V.meshes.sky);
      E.blend('add');
      P = E.use(this.P.stars); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_px', G.rs);
      E.draw(V.meshes.stars, gl.POINTS);
      P = E.use(this.P.aurora); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_aurI', this.aurI * (1 + this.storm * 2)); E.u1f(P, 'u_storm', this.storm);
      E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
      E.draw(V.meshes.aurora);
      if (this.storm > 0.01) { E.u1f(P, 'u_aurI', this.storm * 1.5); E.draw(V.meshes.storm); }
      E.blend(null);
      P = this.sceneUniforms(this.P.world, 0.00011);
      E.draw(V.meshes.far);
      E.blend('add');
      P = E.use(this.P.glow); E.m4(P, 'u_view', this.view); E.m4(P, 'u_proj', this.proj); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_flood', this.flood); E.u1f(P, 'u_emis', this.emis); E.u1f(P, 'u_pxw', 1000 / this.f);
      E.draw(V.meshes.town);
      // --- opaque ---
      E.blend(null); E.depth(true, true);
      P = this.sceneUniforms(this.P.world);
      E.draw(V.meshes.world);
      E.draw(V.meshes.trees);
      P = this.sceneUniforms(this.P.trail);
      E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0); E.u1f(P, 'u_detail', Q.id === 'HIGH' ? 1 : Q.id === 'MEDIUM' ? 0.8 : 0.3);
      E.draw(V.meshes.snow);
      P = this.sceneUniforms(this.P.crowd);
      E.u1f(P, 'u_cheer', this.cheer);
      E.bindTex(0, this.crowdTex); E.u1i(P, 'u_tex', 0);
      E.draw(V.meshes.crowd);
      P = this.sceneUniforms(this.P.tex);
      E.bindTex(0, V.signTex); E.u1i(P, 'u_tex', 0);
      E.draw(V.meshes.signs);
      if (!o.noScreen) { E.bindTex(0, this.screenTex); E.draw(this.screenMesh); }
      if (o.dyn && o.dyn.n) {
        o.dyn.upload();
        P = this.sceneUniforms(this.P.dyn);
        o.dyn.draw();
      }
      // --- shadows (multiplied onto the snow) ---
      if (this.shadeN) {
        E.updateMesh(this.shade, new Uint8Array(this.shadeBuf, 0, this.shadeN * 4 * G.LAYOUT.fx.stride));
        E.depth(true, false); E.blend('mul');
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -4);
        P = E.use(this.P.shade); E.m4(P, 'u_vp', this.vp);
        E.draw(this.shade, null, this.shadeN * 6);
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      // --- additive light ---
      E.depth(true, false); E.blend('add');
      if (Q.beams > 0) {
        P = E.use(this.P.beam); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_flood', this.flood * Q.beams * (o.beamK == null ? 1 : o.beamK)); E.u1f(P, 'u_time', this.t);
        E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
        E.draw(V.meshes.beams);
      }
      P = E.use(this.P.glow); E.m4(P, 'u_view', this.view); E.m4(P, 'u_proj', this.proj); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_flood', this.flood); E.u1f(P, 'u_emis', this.emis); E.u1f(P, 'u_pxw', 1000 / this.f);
      E.draw(V.meshes.glows);
      const snowK = o.snow == null ? 1 : o.snow;
      if (Q.snow > 0 && snowK > 0) {
        P = E.use(this.P.snowfall);
        E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t);
        E.u3f(P, 'u_wind', (o.wind || 0) * 0.7, 0, 0.3); E.u1f(P, 'u_box', o.snowBox || 40); E.u1f(P, 'u_size', 0.045 * this.f * (o.snowSize || 1)); E.u1f(P, 'u_amb', 0.07 * snowK); E.u1f(P, 'u_fall', 0.85);
        const bp = this.bp || (this.bp = new Float32Array(24)), bd = this.bd || (this.bd = new Float32Array(24));
        bp.fill(0); bd.fill(0);
        const eye = this.eye;
        const near = V.beams.map((b) => [b, V3.dist(b.p, eye) + V3.dist(V3.madd([], b.p, b.d, 10), eye)]).sort((a, b) => a[1] - b[1]).slice(0, 6);
        near.forEach(([b], i) => { bp.set([b.p[0], b.p[1], b.p[2], b.I * this.flood * 0.5 * snowK], i * 4); bd.set([b.d[0], b.d[1], b.d[2], b.cos], i * 4); });
        E.u4v(P, 'u_bp', bp); E.u4v(P, 'u_bd', bd);
        const n = Math.round(V.meshes.snowfall.chunks[0].n * Q.snow);
        E.draw(V.meshes.snowfall, gl.POINTS, n);
      }
      if (o.parts) {
        const n = this.writeParts(o.parts);
        if (n) {
          E.updateMesh(this.parts, new Uint8Array(this.partBuf, 0, n * G.LAYOUT.fx.stride));
          P = E.use(this.P.part); E.m4(P, 'u_vp', this.vp); E.u1f(P, 'u_px', this.f);
          E.draw(this.parts, gl.POINTS, n);
        }
      }
      // --- the sight ---
      const S = o.sight;
      if (S && S.k > 0.001) {
        E.depth(false, false);
        E.blend('custom'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA);
        P = E.use(this.P.sight);
        const k = G.rs;
        E.u2f(P, 'u_res', w, h); E.u2f(P, 'u_c', S.cx * k, h - S.cy * k); E.u1f(P, 'u_ap', S.ap * k); E.u2f(P, 'u_ring', S.ring[0] * k, S.ring[1] * k);
        E.u1f(P, 'u_k', S.k); E.u2f(P, 'u_eye', S.eye[0] * k, -S.eye[1] * k); E.u1f(P, 'u_time', this.t);
        E.draw(this.sightMesh);
        E.blendMode = -1;
      }
      E.depth(true, true); E.blend(null);
    },
    writeParts(ps) {
      const S = G.LAYOUT.fx.stride, f = this.partF, u = this.partU;
      let n = 0;
      for (const q of ps.list) {
        if (!q.alive) continue;
        if (n >= 3000) break;
        const o = n * S, fo = o >> 2;
        f[fo] = q.p[0]; f[fo + 1] = q.p[1]; f[fo + 2] = q.p[2]; f[fo + 3] = 0; f[fo + 4] = 0;
        u[o + 20] = q.c[0] * 255; u[o + 21] = q.c[1] * 255; u[o + 22] = q.c[2] * 255; u[o + 23] = G.clamp(q.a, 0, 1) * 255;
        f[fo + 6] = q.size; f[fo + 7] = q.bright; f[fo + 8] = q.kind; f[fo + 9] = 0;
        n++;
      }
      return n;
    },
  });
})();
