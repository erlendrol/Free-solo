'use strict';
/* RENDER — draws a frame of the arena: sky, stars, aurora, mountains, town, the world (terrain, structures, forest),
   the hill snow (with the jumper's shadows and the TV lines), the crowd, signs, the jumper(s), then the additive
   layers (floodlight beams, glows, snowfall, particles). About 16-20 draw calls. Also projects points to the screen
   for the 2D TV graphics. */
(function () {
  const G = window.G;
  const M = G.m4, V3 = G.v3;

  const ENV = {
    fog: [0.032, 0.046, 0.08], glow: [0.11, 0.09, 0.065], zen: [0.004, 0.008, 0.025], hor: [0.045, 0.07, 0.115], town: [0.2, 0.12, 0.05],
    moonDir: V3.norm([], [0.62, 0.3, 0.5]), moonCol: [0.11, 0.13, 0.19], sky: [0.035, 0.05, 0.085], gnd: [0.05, 0.055, 0.07], aur: [0.03, 0.16, 0.08],
  };
  G.ENV = ENV;

  const R = (G.R = {
    view: M.new(), proj: M.new(), vp: M.new(), sh0: M.new(), sh1: M.new(), tmp: M.new(), tmp2: M.new(),
    t: 0, cheer: 0, wave: 0, flood: 1, emis: 1, aurI: 0.8, storm: 0, lines: [125, 140, 0, 0], lineA: [1, 0, 0, 0], lines2: [0, 0, 0, 0], mark: 0,
    init() {
      const E = G.gl3d;
      this.P = {};
      for (const k in G.SHADERS) { const S = G.SHADERS[k]; this.P[k] = E.program(k, S.vs, S.fs, S.layout); }
      this.noise = E.texture(G.TEX.noise(256), { repeat: true });
      this.crowdTex = E.texture(G.TEX.crowd(), {});
      this.signTex = E.texture(G.TEX.signs(G.HILL_DEFS), {});
      this.shadowRT = E.target(256, 256);
      this.parts = G.gl3d.mesh({ layout: 'fx', chunks: [{ buf: new ArrayBuffer(4096 * G.LAYOUT.fx.stride), idx: (() => { const a = new Uint16Array(4096); for (let i = 0; i < 4096; i++) a[i] = i; return a; })() }] }, true);
      this.partBuf = new ArrayBuffer(4096 * G.LAYOUT.fx.stride);
      this.partF = new Float32Array(this.partBuf); this.partU = new Uint8Array(this.partBuf);
      return true;
    },
    setVenue(V) {
      this.V = V; this.lines[0] = V.H.K; this.lines[1] = V.H.HS;
      this.lines2 = V.H.id === 'fly' ? [150, 250, 1, 0] : [0, 0, 0, 0];
      // the hill-record LED board (a small dynamic texture)
      if (!this.recTex) { const [c] = G.makeCanvas(512, 128); this.recCanvas = c; this.recTex = G.gl3d.texture(c, { mips: false }); }
      this.recKey = '';
    },
    // repaint the record board when the record changes
    recordBoard(d, who) {
      const key = d + '|' + who;
      if (key === this.recKey) return;
      this.recKey = key;
      const c = this.recCanvas, x = c.getContext('2d');
      x.fillStyle = '#04060f'; x.fillRect(0, 0, 512, 128);
      x.fillStyle = '#ffd36a'; x.fillRect(0, 0, 512, 6); x.fillRect(0, 122, 512, 6);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = "900 30px system-ui, Roboto, Arial, sans-serif"; x.fillStyle = '#ffd36a'; x.fillText('BAKKEREKORD', 256, 30);
      x.font = "900 54px system-ui, Roboto, Arial, sans-serif"; x.fillStyle = '#ffffff'; x.fillText(G.fmtD(d), 256, 76);
      x.font = "800 18px system-ui, Roboto, Arial, sans-serif"; x.fillStyle = '#a9c8ff'; x.fillText(who || '', 256, 110);
      G.gl3d.updateTexture(this.recTex, c);
    },
    // camera: { eye, at, up, fov (deg), roll (deg) } -> matrices
    camera(c, w, h) {
      const up = c.up || [0, 1, 0];
      let u = up;
      if (c.roll) {
        const f = V3.norm([], V3.sub([], c.at, c.eye)), r = V3.norm([], V3.cross([], f, up)), uu = V3.cross([], r, f);
        const cr = Math.cos(c.roll * Math.PI / 180), sr = Math.sin(c.roll * Math.PI / 180);
        u = V3.add([], V3.scale([], uu, cr), V3.scale([], r, sr));
      }
      M.lookAt(this.view, c.eye, c.at, u);
      // in portrait, widen the vertical field of view so the horizontal coverage stays close to landscape
      let fov = c.fov;
      const asp = w / h;
      if (asp < 1.25) fov = Math.min(84, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.25 / asp) * 180 / Math.PI);
      M.persp(this.proj, fov * Math.PI / 180, asp, c.near || 0.3, c.far || 5000);
      c = Object.assign({}, c, { fov });
      M.mul(this.vp, this.proj, this.view);
      this.eye = c.eye; this.w = w; this.h = h; this.fov = c.fov;
      this.f = h / (2 * Math.tan(c.fov * Math.PI / 360));    // pixels per metre at 1 m
    },
    // world point -> CSS pixels on screen (null if behind)
    toScreen(p) {
      const o = M.project([0, 0, 0, 0], this.vp, p);
      if (o[3] <= 0.05) return null;
      return { x: (o[0] * 0.5 + 0.5) * G.W, y: (1 - (o[1] * 0.5 + 0.5)) * G.H, z: o[3] };
    },
    sceneUniforms(P) {
      const E = G.gl3d;
      E.use(P);
      E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t);
      E.u3v(P, 'u_moonDir', ENV.moonDir); E.u3v(P, 'u_moonCol', ENV.moonCol);
      const a = this.aurI * (0.6 + this.storm);
      E.u3f(P, 'u_skyCol', ENV.sky[0] + ENV.aur[0] * a * 0.25, ENV.sky[1] + ENV.aur[1] * a * 0.25, ENV.sky[2] + ENV.aur[2] * a * 0.25);
      E.u3v(P, 'u_gndCol', ENV.gnd);
      E.u1f(P, 'u_flood', this.flood); E.u1f(P, 'u_emis', this.emis);
      E.u1f(P, 'u_fogD', 0.00042); E.u1f(P, 'u_fogH', this.V ? this.V.H.outY : 0);
      E.u4f(P, 'u_glowC', this.V ? this.V.cx : 0, 0, 0, 260); E.u3v(P, 'u_glowCol', ENV.glow); E.u3v(P, 'u_fogCol', ENV.fog);
      return P;
    },
    // o: { jumper (Jumper with a built mesh), ghost (Jumper), parts: [...], beatOn... }
    frame(cam, o) {
      const E = G.gl3d, gl = E.gl, V = this.V, Q = G.q(), K = this.skip || {};
      o = o || {};
      const w = G.glCanvas.width, h = G.glCanvas.height;
      this.camera(cam, w, h);
      // --- the jumper's light and shadows (two strongest floodlights where he is) ---
      let l0 = null, l1 = null;
      if (o.jumper && o.jumperPos) {
        const L = V.lightAt(o.jumperPos);
        l0 = L[0] || null; l1 = L[1] || null;
        o.jumper.upload();
        if (o.ghost) o.ghost.upload();
      }
      const shOn = !!(o.jumper && l0 && Q.shadow > 0 && this.shadowRT && o.jumperPos[0] > -6 && o.shadows !== false);
      if (shOn) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowRT.fb);
        gl.viewport(0, 0, this.shadowRT.w, this.shadowRT.h);
        gl.clearColor(0, 0, 0, 0); gl.colorMask(true, true, true, true); gl.clear(gl.COLOR_BUFFER_BIT);
        E.depth(false, false); E.blend('add');
        const P = E.use(this.P.shadowMask);
        const lights = [l0, Q.shadow > 1 ? l1 : null];
        lights.forEach((l, i) => {
          const m = i ? this.sh1 : this.sh0;
          if (!l) { M.ident(m); m[0] = m[5] = m[10] = 0; m[12] = 9; return; }
          const lp = V3.madd([], o.jumperPos, l.dir, 40);
          M.lookAt(this.tmp, lp, o.jumperPos, Math.abs(l.dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]);
          M.ortho(this.tmp2, -2.6, 2.6, -2.6, 2.6, 1, 200);
          M.mul(m, this.tmp2, this.tmp);
          gl.colorMask(i === 0, i === 1, false, false);
          E.m4(P, 'u_lm', m); E.u4f(P, 'u_c', 1, 1, 1, 1);
          o.jumper.draw();
        });
        gl.colorMask(true, true, true, true);
      }
      // --- main pass ---
      E.begin(w, h, ENV.fog);
      // sky (no depth), stars, aurora, mountains, town
      E.depth(false, false); E.blend(null);
      let P = this.sceneUniforms(this.P.sky);
      E.u3v(P, 'u_zen', ENV.zen); E.u3v(P, 'u_hor', ENV.hor); E.u3v(P, 'u_town', ENV.town); E.u3f(P, 'u_townDir', 1, 0, 0); E.u3v(P, 'u_aur', ENV.aur); E.u1f(P, 'u_aurI', this.aurI * (1 + this.storm * 0.8));
      if (!K.sky) E.draw(V.meshes.sky);
      E.blend('add');
      P = E.use(this.P.stars); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_px', G.rs);
      E.draw(V.meshes.stars, gl.POINTS);
      P = E.use(this.P.aurora); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_aurI', this.aurI * (1 + this.storm * 0.9)); E.u1f(P, 'u_storm', this.storm);
      E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
      if (!K.aurora) E.draw(V.meshes.aurora);
      E.blend(null);
      P = this.sceneUniforms(this.P.world);
      E.u1f(P, 'u_fogD', 0.00011);
      if (!K.far) E.draw(V.meshes.far);
      E.blend('add');
      P = E.use(this.P.glow); E.m4(P, 'u_view', this.view); E.m4(P, 'u_proj', this.proj); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_flood', this.flood); E.u1f(P, 'u_emis', this.emis); E.u1f(P, 'u_pxw', 1000 / this.f);
      E.draw(V.meshes.town);
      // --- opaque world ---
      E.blend(null); E.depth(true, true);
      P = this.sceneUniforms(this.P.world);
      if (!K.world) E.draw(V.meshes.world);
      P = this.sceneUniforms(this.P.snow);
      E.m4(P, 'u_sh0', this.sh0); E.m4(P, 'u_sh1', this.sh1); E.u1f(P, 'u_shOn', shOn ? 1 : 0);
      E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
      E.bindTex(1, shOn ? this.shadowRT : null); E.u1i(P, 'u_shadow', 1);
      E.u4v(P, 'u_lines', this.lines); E.u4v(P, 'u_lineA', this.lineA); E.u1f(P, 'u_mark', this.mark); E.u4v(P, 'u_lines2', this.lines2);
      if (!K.snow) E.draw(V.meshes.snow);
      E.bindTex(1, null);
      P = this.sceneUniforms(this.P.crowd);
      E.u1f(P, 'u_cheer', this.cheer); E.u1f(P, 'u_wave', this.wave);
      E.bindTex(0, this.crowdTex); E.u1i(P, 'u_tex', 0);
      if (!K.crowd) E.draw(V.meshes.crowd);
      P = this.sceneUniforms(this.P.tex);
      E.bindTex(0, this.signTex); E.u1i(P, 'u_tex', 0);
      E.draw(V.meshes.signs);
      if (V.meshes.record && this.recTex) { E.bindTex(0, this.recTex); E.draw(V.meshes.record); }
      if (o.jumper) {
        P = this.sceneUniforms(this.P.jumper);
        const lc = (l, k) => l ? V3.scale([], [1, 0.95, 0.86], Math.min(2.2, l.e * 4 * k) * this.flood) : [0, 0, 0];
        E.u3v(P, 'u_l0d', l0 ? l0.dir : [0, 1, 0]); E.u3v(P, 'u_l0c', lc(l0, 1));
        E.u3v(P, 'u_l1d', l1 ? l1.dir : [0, 1, 0]); E.u3v(P, 'u_l1c', lc(l1, 1));
        E.u1f(P, 'u_ghost', 0);
        o.jumper.draw();
        if (o.ghost && o.ghostOn) {
          E.blend('add'); E.depth(true, false);
          E.u1f(P, 'u_ghost', o.ghostOn);
          o.ghost.draw();
          E.blend(null); E.depth(true, true);
        }
      }
      // --- additive light ---
      E.depth(true, false); E.blend('add');
      if (Q.beams > 0 && !K.beams) {
        P = E.use(this.P.beam); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_flood', this.flood * Q.beams); E.u1f(P, 'u_time', this.t);
        E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
        // (beams are ordered landing hill first: the lower steps draw only those)
        const bc = V.meshes.beams.chunks[0];
        E.draw(V.meshes.beams, null, Q.beams >= 1 ? null : Math.round(bc.n * 12 / 18 / 3) * 3);
      }
      P = E.use(this.P.glow); E.m4(P, 'u_view', this.view); E.m4(P, 'u_proj', this.proj); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_flood', this.flood); E.u1f(P, 'u_emis', this.emis); E.u1f(P, 'u_pxw', 1000 / this.f);
      if (!K.glows) E.draw(V.meshes.glows);
      // snowfall, lit by the beams nearest the camera
      if (Q.snow > 0 && o.snow !== 0 && !K.snowfall) {
        P = E.use(this.P.snowfall);
        E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t);
        E.u3f(P, 'u_wind', -(o.wind || 0) * 0.8, 0, 0.25); E.u1f(P, 'u_box', 46); E.u1f(P, 'u_size', 0.05 * this.f); E.u1f(P, 'u_amb', 0.06 * (o.snow == null ? 1 : o.snow)); E.u1f(P, 'u_fall', 0.9);
        const bp = new Float32Array(24), bd = new Float32Array(24);
        const near = V.beams.map((b) => [b, V3.dist(b.p, this.eye) + V3.dist(V3.madd([], b.p, b.d, 40), this.eye)]).sort((a, b) => a[1] - b[1]).slice(0, 6);
        near.forEach(([b], i) => { bp.set([b.p[0], b.p[1], b.p[2], b.I * this.flood * 0.25 * (o.snow == null ? 1 : o.snow)], i * 4); bd.set([b.d[0], b.d[1], b.d[2], b.cos], i * 4); });
        E.u4v(P, 'u_bp', bp); E.u4v(P, 'u_bd', bd);
        const n = Math.round(V.meshes.snowfall.chunks[0].n * Q.snow);
        E.draw(V.meshes.snowfall, gl.POINTS, n);
      }
      // particles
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
    // particles: { n, list: [{p, c:[r,g,b,a], size, bright, kind}] }
    writeParts(ps) {
      const S = G.LAYOUT.fx.stride, f = this.partF, u = this.partU;
      let n = 0;
      for (const q of ps.list) {
        if (!q.alive) continue;
        if (n >= 4096) break;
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
