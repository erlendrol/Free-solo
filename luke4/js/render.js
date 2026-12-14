'use strict';
/* World renderer: classic pseudo-3D (4 m segments, curves accumulated, hills projected), drawn far to near in
   one WebGL batch so hills hide what is behind them. Road, snow banks, rails and tunnel walls are lit per pixel
   (headlights, lamp pools, wet reflections, glitter); sprites get their light from the same model per sprite. */
(function () {
  const G = window.G;
  const SEG = G.SEG, F = G.SF;
  const A = G.art;
  const CAMD = 5.6, CAMH = 2.2;
  const GROUND_COL = [[0.9, 0.93, 1.0, 1], [0.86, 0.9, 0.98, 1], [0.44, 0.53, 0.68, 0.3], [0.6, 0.62, 0.67, 0.5], [0.72, 0.8, 0.92, 0.7]];
  const LAMPC = { sodium: [1.0, 0.6, 0.26, 1.45], led: [0.8, 0.88, 1.0, 1.15], warm: [1.0, 0.78, 0.5, 1.3], tunnel: [1.0, 0.76, 0.46, 1.15] };

  const R = (G.render = {
    ok: false, look: null, next: null, fade: 0, carTex: null, car: null, parts: [], flakes: [], bgFar: 0, bgNear: 0, bgSky: 0,
    shake: 0, camX: 0, init() {
      if (!G.gl.init(G.glCanvas)) return false;
      const t0 = performance.now();
      A.build();
      this.atlas = G.gl.texture(A.canvas, { mips: true });
      const [ac] = G.makeCanvas(A.auroraSize[0], A.auroraSize[1]);
      this.auroraTex = G.gl.texture(ac, { mips: false, repeat: false });
      G.log('atlas ' + Math.round(performance.now() - t0) + ' ms');
      G.gl.onRestore = () => { this.atlas = G.gl.texture(A.canvas, { mips: true }); const [c2] = G.makeCanvas(A.auroraSize[0], A.auroraSize[1]); this.auroraTex = G.gl.texture(c2, { mips: false }); const id = this.look && this.look.id; this.look = null; this.next = null; if (id) this.setLeg(id); if (this.car) this.setCar(this.car.id, this.car.color, true); const ks = [...this.others.keys()]; this.others.clear(); this.setOthers(ks.map((k) => k.split('|'))); };
      this.ok = true;
      return true;
    },
    setCar(id, color, force) {
      if (!force && this.car && this.car.id === id && this.car.color === color) return;
      const P = A.paintCar(id, color);
      if (this.carTex) G.gl.free(this.carTex);
      this.carTex = G.gl.texture(P.canvas, { mips: true });
      this.car = Object.assign(P, { id, color });
      P.canvas.width = 1; P.canvas.height = 1;      // the pixels live on the GPU now
    },
    // the other cars in a race on several devices: a half-size painting per car and colour ([[id, color], ...])
    others: new Map(), ghostScr: new Map(), late: [],
    setOthers(list) {
      const want = new Set(list.map(([id, color]) => id + '|' + color));
      for (const [k, P] of this.others) if (!want.has(k)) { G.gl.free(P.tex); this.others.delete(k); }
      for (const [id, color] of list) {
        const k = id + '|' + color;
        if (this.others.has(k) || !A.MODELS[id]) continue;
        const P = A.paintCar(id, color, 0.5);
        P.tex = G.gl.texture(P.canvas, { mips: true });
        P.canvas.width = 1; P.canvas.height = 1;
        this.others.set(k, P);
      }
    },
    // the look of a leg: sky, fog, ambient, two mountain layers
    buildLook(legId, step) {
      const def = G.LEGS[legId], S = G.SKIES[def.sky];
      const L = { id: legId, S, fog: S.fog, fogD: S.fogD * (1 + def.snow * 0.6), amb: S.amb, snow: def.snow, wind: def.wind, aurora: S.aurora || 0, sky: null, far: null, near: null };
      return L;
    },
    paintLookPart(L, part) {
      if (part === 0) L.sky = G.gl.texture(A.paintSky(L.S === G.SKIES.city ? 'city' : G.LEGS[L.id].sky), { repeat: true, mips: false });
      else if (part === 1) L.far = G.gl.texture(A.paintHills(L.id, 'far', L.fog), { repeat: true, mips: false });
      else L.near = G.gl.texture(A.paintHills(L.id, 'near', L.fog), { repeat: true, mips: false });
    },
    freeLook(L) { if (!L) return; G.gl.free(L.sky); G.gl.free(L.far); G.gl.free(L.near); },
    setLeg(legId) {
      if (this.look && this.look.id === legId) return;
      if (this.next && this.next.id === legId && this.next.sky && this.next.far && this.next.near) { this.freeLook(this.look); this.look = this.next; this.next = null; this.fade = 0; return; }
      this.freeLook(this.look);
      const L = this.buildLook(legId);
      for (let k = 0; k < 3; k++) this.paintLookPart(L, k);
      this.look = L; this.fade = 0;
      this.flakes.length = 0;
    },
    // paint the next leg a piece per frame before we get there
    prepareNext(legId) {
      if (!legId || (this.look && this.look.id === legId)) return;
      if (!this.next || this.next.id !== legId) { this.freeLook(this.next); this.next = this.buildLook(legId); this.next.part = 0; }
      if (this.next.part < 3) { this.paintLookPart(this.next, this.next.part); this.next.part++; }
    },
    reset() { this.parts.length = 0; this.flakes.length = 0; this.shake = 0; this.camInit = false; },

    // ---------------- light model (the same as the shader) ----------------
    head(x, z) {
      const U = this.U, d = z - U.head[1];
      if (d < -1) return 0;
      const dd = Math.max(d, 0), bx = x - (U.head[0] + U.head[2] * dd), w = 1.15 + dd * 0.17;
      return Math.exp(-bx * bx / (w * w * 1.3)) / (1 + dd * dd * 0.0003) * G.smooth((d + 1) / 4.5) * U.head[3];
    },
    lampAt(zone, pos, z, L) {
      if (pos[3] <= 0 || z < zone[0] - 32 || z > zone[1] + 32) return 0;
      const zz = z + this.U.cam[0] - zone[3];
      const f = zz / zone[2];
      const dz = (f - Math.floor(f) - 0.5) * zone[2], r2 = pos[2] * pos[2], d1 = L - pos[0], d2 = L - pos[1];
      const e = Math.exp(-(dz * dz + d1 * d1) / r2) + Math.exp(-(dz * dz + d2 * d2) / r2);
      const mg = Math.min(30, zone[2] * 0.6);
      const m = G.smooth((z - zone[0] + mg) / mg) * (1 - G.smooth((z - zone[1]) / mg));
      return e * m * pos[3];
    },
    light(x, L, z, tint, boost, noLamps) {
      const U = this.U, h = this.head(x, z) * (boost || 1);
      const l0 = noLamps ? 0 : this.lampAt(U.lz0, U.lp0, z, L) * 0.8, l1 = noLamps ? 0 : this.lampAt(U.lz1, U.lp1, z, L) * 0.8;
      const t = tint || [1, 1, 1];
      return G.rgba(t[0] * (U.amb[0] + h + U.lc0[0] * l0 + U.lc1[0] * l1), t[1] * (U.amb[1] + h * 0.95 + U.lc0[1] * l0 + U.lc1[1] * l1), t[2] * (U.amb[2] + h * 0.86 + U.lc0[2] * l0 + U.lc1[2] * l1), 1);
    },

    // ---------------- per frame ----------------
    update(dt, d) {
      if (!this.look) return;
      const p = d.p, T = d.track;
      const k = T.curve[T.seg(p.z)];
      this.bgFar -= k * p.v * dt * 0.05;
      this.bgNear -= k * p.v * dt * 0.12;
      this.bgSky -= k * p.v * dt * 0.02;
      this.shake = Math.max(0, this.shake - dt * 2.5);
      if (this.next && this.next.part < 3) this.prepareNext(this.next.id);
      this.stepParts(dt, d);
    },
    addShake(a) { this.shake = Math.min(1.2, this.shake + a); },

    frame(d, opts) {
      if (!this.ok || !G.gl.ok || !this.look) return;
      opts = opts || {};
      const gl = G.gl, T = d.track, p = d.p;
      const W = G.glCanvas.width, H = G.glCanvas.height;
      const look = this.look;
      // ---- camera ----
      const portrait = H > W * 1.05;
      const f = portrait ? W * 1.02 : Math.min(W * 0.78, H * 1.22);
      const cx = W / 2;
      const hy = H * (portrait ? 0.47 : 0.42);
      const camZ = p.z - CAMD;
      const carAbsX = p.x + d.branchOffset(p.z);
      if (!this.camInit) { this.camX = carAbsX; this.camInit = true; }
      this.camX += (carAbsX - this.camX) * Math.min(1, (opts.dt || 1 / 60) * 6);
      const off0 = d.segOffset(T.seg(camZ), camZ);
      const camX = this.camX + (d.branchOffset(camZ) - off0) * 0;
      const shx = this.shake ? (Math.random() - 0.5) * this.shake * 0.08 : 0, shy = this.shake ? (Math.random() - 0.5) * this.shake * 0.06 : 0;
      const camY = T.yAt(Math.max(0, camZ)) + CAMH + shy;
      // ---- lighting uniforms ----
      const zones = [];
      for (const zn of T.lampZones) { if (zn.z1 > camZ - 60 && zn.z0 < camZ + 900) zones.push(zn); if (zones.length >= 2) break; }
      const zoneU = (zn) => {
        if (!zn) return [[0, 0, 1, 0], [1e3, 1e3, 1, 0], [0, 0, 0]];
        const i = T.seg(Math.max(zn.z0, Math.min(zn.z1 - 1, camZ + 20)));
        const hw = T.halfW[i];
        const c = LAMPC[zn.col] || LAMPC.sodium;
        const pos = zn.tunnel ? [0, 1e3, 7.5, 1.0] : (T.flags[i] & F.STREET) ? [hw + 0.4, -(hw + 0.4), 9, 0.9] : zn.divided ? [-(hw + 1.3) + 4.6, 1e3, 11, 1.0] : [hw + 1.6 - 5.2, 1e3, 11, 1.0];
        return [[zn.z0 - camZ, zn.z1 - camZ, zn.sp, -zn.sp / 2], pos, [c[0] * c[3], c[1] * c[3], c[2] * c[3]]];
      };
      const z0 = zoneU(zones[0]), z1 = zoneU(zones[1]);
      const fadeT = this.fade;
      const mixv = (a, b) => (this.next && fadeT > 0 ? a.map((v, i) => v + (b[i] - v) * fadeT) : a);
      const nx = this.next || look;
      const fog = mixv(look.fog, nx.fog), amb = mixv(look.amb, nx.amb);
      const inTunnel = !!(T.flags[T.seg(camZ + 2)] & F.TUNNEL);
      const headI = d.state === 'count' && !opts.attract ? 1.1 : 1.25;
      const carXc = carAbsX - camX;
      // the beams follow the road a little ahead of the car, plus the drift angle
      const kAhead = T.curve[T.seg(p.z + 10)];
      const slope = kAhead * 14 + Math.sin(p.yaw) * 0.9;
      const surfWet = T.surf[T.seg(p.z + 20)] === 0 ? 1 : 0;
      this.wet = this.wet == null ? surfWet : this.wet + (surfWet - this.wet) * 0.03;
      const U = (this.U = {
        fog: inTunnel ? [0.06, 0.05, 0.04] : fog, fogD: inTunnel ? 0.004 : G.lerp(look.fogD, nx.fogD, this.next ? fadeT : 0), amb: inTunnel ? [0.2, 0.19, 0.18] : amb,
        head: [carXc, CAMD + 1.6, slope, headI], lz0: z0[0], lp0: z0[1], lc0: z0[2], lz1: z1[0], lp1: z1[1], lc1: z1[2],
        cam: [camZ, this.camX, G.time, this.wet * 0.9], hgt: [CAMH, 9.5], clear: inTunnel ? [0.05, 0.05, 0.05] : fog,
      });
      gl.begin(W, H, U);
      const res = { W, H, f, cx, hy, camZ, camX, camY, portrait };
      this.view = res;
      // ---- sky, aurora, mountains ----
      if (!inTunnel) {
        this.drawBack(look, 1, res, d);
        if (this.next && fadeT > 0 && this.next.sky && this.next.far && this.next.near) this.drawBack(this.next, fadeT, res, d);
      }
      // ---- the road, far to near ----
      gl.use(this.atlas);
      this.drawRoad(d, res, opts);
      // ---- the car ----
      if (!opts.noCar) this.drawCar(d, res, opts);
      // another player's car nearer the camera than ours (just behind, beside) goes over ours
      if (this.late.length) { for (const [c, a, b] of this.late) this.ghostCar(d, res, c, a, b, true); this.late.length = 0; }
      gl.use(this.atlas);
      this.drawParts(d, res);
      this.drawSnow(d, res, opts);
      // vignette
      if (!G.lowFx()) gl.sprite(0, 0, W, H, A.frames.vignette, 1, G.rgba(0, 0, 0, 0.8), 2);
      if (opts.flash) gl.sprite(0, 0, W, H, A.frames.white, 1, G.rgba(opts.flash[0] * opts.flash[3], opts.flash[1] * opts.flash[3], opts.flash[2] * opts.flash[3], 0), 2);
      gl.flush();
    },

    drawBack(L, alpha, res, d) {
      const gl = G.gl, { W, H, hy } = res;
      const a = alpha;
      // sky: 1024x512 texture over the top down to just below the horizon, repeating sideways
      const sh = hy + H * 0.04;
      gl.use(L.sky);
      const su = this.bgSky, sw = Math.min(0.92, W / (sh * 3.2));
      gl.sprite(0, 0, W, sh, { u0: su, v0: 0, u1: su + sw, v1: 1 }, 1, G.rgba(a, a, a, a), 2);
      // aurora (additive, live)
      if (L.aurora > 0 && !G.lowFx() || (L.aurora > 0 && G.frame % 2 === 0)) {
        if (!this.auroraT || G.time - this.auroraT > (G.lowFx() ? 0.07 : 0.045) || G.time < this.auroraT) {
          this.auroraT = G.time;
          G.gl.updatePixels(this.auroraTex, A.auroraSize[0], A.auroraSize[1], A.paintAurora(G.time, L.aurora));
        }
      }
      if (L.aurora > 0) {
        gl.use(this.auroraTex);
        const ah = H * 0.42, ay = hy - H * 0.47;
        const k = L.aurora * a;
        gl.sprite(-W * 0.1, ay, W * 1.2, ah, { u0: (this.bgSky * 0.5) % 1 + 0.001, v0: 0, u1: (this.bgSky * 0.5) % 1 + 0.999, v1: 1 }, 1, G.rgba(k, k, k, 0), 2);
      }
      // mountains
      const hf = H * (res.portrait ? 0.26 : 0.36), hn = H * (res.portrait ? 0.2 : 0.27);
      gl.use(L.far);
      let tw = 2048 * (hf / 512);
      gl.sprite(0, hy - hf + 2, W, hf + H * 0.01, { u0: this.bgFar, v0: 0, u1: this.bgFar + W / tw, v1: 1 }, 1, G.rgba(a, a, a, a), 2);
      gl.use(L.near);
      tw = 2048 * (hn / 512);
      gl.sprite(0, hy - hn + H * 0.012, W, hn + H * 0.012, { u0: this.bgNear, v0: 0, u1: this.bgNear + W / tw, v1: 1 }, 1, G.rgba(a, a, a, a), 2);
    },

    drawRoad(d, res, opts) {
      const gl = G.gl, T = d.track, p = d.p, FR = A.frames;
      const { W, H, f, cx, hy, camZ, camX, camY } = res;
      const N = opts.dist || G.q().dist;
      const i0 = Math.floor(camZ / SEG);
      // ---- edges: E[0] is just in front of the camera, E[j] the start of segment i0 + j ----
      const n = Math.min(N, T.n - i0 - 1);
      if (n < 2) return;
      const E = this.E || (this.E = []);
      let xc = 0, dx = 0;
      const k0 = T.curve[Math.max(0, i0)];
      for (let j = 0; j <= n; j++) {
        let z, i;
        if (j === 0) { z = 0.7; i = i0; }
        else { z = (i0 + j) * SEG - camZ; i = i0 + j; }
        if (j === 1) { const dd = z; xc = 0.5 * k0 * dd * dd; dx = k0 * dd; }
        else if (j > 1) { const kk = T.curve[i - 1]; xc += dx * SEG + 0.5 * kk * SEG * SEG; dx += kk * SEG; }
        const e = E[j] || (E[j] = {});
        const ii = Math.min(T.n - 1, Math.max(0, i));
        const off = d.segOffset(ii, camZ);
        const y = j === 0 ? T.yAt(camZ + 0.7) : T.y[ii];
        const s = f / z;
        e.z = z; e.s = s; e.i = ii; e.xc = xc + off; e.y = y; e.off = off;
        e.sx = cx + (xc + off - camX) * s; e.sy = hy + (camY - y) * s;
        e.ghost = T.fork[ii] ? d.segOffset(ii, camZ) === 0 ? 0 : -2 * off : 0;
      }
      // traffic (and the other players' cars) by segment
      const buckets = this.buckets || (this.buckets = new Map());
      buckets.clear();
      this.ghostScr.clear();
      const put = (c) => {
        const j = Math.floor(c.z / SEG) - i0;
        if (j < 0 || j >= n) return;
        if (!buckets.has(j)) buckets.set(j, []);
        buckets.get(j).push(c);
      };
      for (const c of d.traffic) put(c);
      if (d.ghosts) for (const c of d.ghosts) put(c);
      const wf = FR.white;
      const amb = this.U.amb;
      for (let j = n - 1; j >= 0; j--) {
        const a = E[j], b = E[j + 1];
        const i = a.i, fl = T.flags[i];
        if (b.sy >= a.sy - 0.01 && !(fl & F.TUNNEL)) { this.drawSprites(d, res, j, a, b, buckets); continue; }   // facing away (behind a crest)
        if (b.sy > H + 50 && a.sy > H + 50) continue;
        const hw = T.halfW[i];
        const tunnel = fl & F.TUNNEL;
        // world x of the screen edges (camera space) at both depths, road-relative x too
        const xa0 = (0 - cx) / a.s, xa1 = (W - cx) / a.s, xb0 = (0 - cx) / b.s, xb1 = (W - cx) / b.s;
        const ra = a.xc - camX, rb = b.xc - camX;          // road centre, camera space
        // ---- ground: left of the road, right of the road (only out to where the road and its banks begin,
        // so the road does not paint over ground near the camera) ----
        if (!tunnel && b.sy < a.sy) {
          const gl0 = GROUND_COL[T.gl[i]], gr0 = GROUND_COL[T.gr[i]];
          const ge = (fl & F.BRIDGE) || a.ghost ? 0 : hw + 3.5;
          const la = Math.max(0, Math.min(W, a.sx - ge * a.s)), lb = Math.max(0, Math.min(W, b.sx - ge * b.s));
          const rA = Math.max(0, Math.min(W, a.sx + ge * a.s)), rB = Math.max(0, Math.min(W, b.sx + ge * b.s));
          const wl = (x, e) => (x - cx) / e.s;
          if (la > 0 || lb > 0) gl.surf(0, la, a.sy, a.z, 0, lb, b.sy, b.z, wf, G.rgba(gl0[0], gl0[1], gl0[2], gl0[3]), xa0, wl(la, a), xb0, wl(lb, b), xa0 - ra, wl(la, a) - ra, xb0 - rb, wl(lb, b) - rb);
          if (rA < W || rB < W) gl.surf(rA, W, a.sy, a.z, rB, W, b.sy, b.z, wf, G.rgba(gr0[0], gr0[1], gr0[2], gr0[3]), wl(rA, a), xa1, wl(rB, b), xb1, wl(rA, a) - ra, xa1 - ra, wl(rB, b) - rb, xb1 - rb);
        }
        const roadAt = (e, L) => e.sx + L * e.s;
        // ---- snow banks ----
        if (!tunnel && !(fl & F.BRIDGE)) {
          const bw = 3.6;
          gl.surf(roadAt(a, -hw - bw), roadAt(a, -hw), a.sy, a.z, roadAt(b, -hw - bw), roadAt(b, -hw), b.sy, b.z, FR.bank.flip, 0xffffffff, ra - hw - bw, ra - hw, rb - hw - bw, rb - hw, -hw - bw, -hw, -hw - bw, -hw);
          gl.surf(roadAt(a, hw), roadAt(a, hw + bw), a.sy, a.z, roadAt(b, hw), roadAt(b, hw + bw), b.sy, b.z, FR.bank, 0xffffffff, ra + hw, ra + hw + bw, rb + hw, rb + hw + bw, hw, hw + bw, hw, hw + bw);
        }
        // ---- the road ----
        const lanes = T.lanes[i] + T.opp[i];
        const surf = T.surf[i];
        const rf = surf === 0 ? (lanes >= 4 ? FR.r_wet4 : lanes === 3 ? FR.r_wet3 : FR.r_wet2) : surf === 1 ? FR.r_slush2 : (fl & F.STREET ? FR.r_snow1 : FR.r_snow2);
        const drawRoadAt = (ex) => {
          const sa = ex ? ex * a.s : 0, sb = ex ? ex * b.s : 0;
          gl.surf(roadAt(a, -hw) + sa, roadAt(a, hw) + sa, a.sy, a.z, roadAt(b, -hw) + sb, roadAt(b, hw) + sb, b.sy, b.z, rf, 0xffffffff, ra - hw + ex, ra + hw + ex, rb - hw + ex, rb + hw + ex, -hw, hw, -hw, hw);
          this.drawMarks(T, i, a, b, ra + ex, rb + ex, hw, lanes, fl, ex);
        };
        drawRoadAt(0);
        if (a.ghost && b.ghost) {
          // the other branch of the fork, and the snow between them
          const ga = a.ghost, gb = b.ghost;
          const mid0 = Math.min(ga, 0) + hw, mid1 = Math.max(ga, 0) - hw;
          if (mid1 > mid0) gl.surf(a.sx + mid0 * a.s, a.sx + mid1 * a.s, a.sy, a.z, b.sx + (Math.min(gb, 0) + hw) * b.s, b.sx + (Math.max(gb, 0) - hw) * b.s, b.sy, b.z, wf, G.rgba(0.9, 0.93, 1, 1), ra + mid0, ra + mid1, rb + mid0, rb + mid1, mid0, mid1, mid0, mid1);
          const sa = ga * a.s, sb = gb * b.s;
          gl.surf(roadAt(a, -hw) + sa, roadAt(a, hw) + sa, a.sy, a.z, roadAt(b, -hw) + sb, roadAt(b, hw) + sb, b.sy, b.z, rf, 0xffffffff, ra - hw + ga, ra + hw + ga, rb - hw + gb, rb + hw + gb, -hw + ga, hw + ga, -hw + gb, hw + gb);
          this.drawMarks(T, i, a, b, ra + ga, rb + gb, hw, lanes, fl, ga);
        }
        // ---- rails ----
        const railOn = (fl & F.RAILS) || (fl & F.DIVIDED) || (fl & F.BRIDGE);
        if (railOn && !tunnel) {
          const rail = (L, h0, h1) => {
            const xa = roadAt(a, L), xb = roadAt(b, L);
            gl.wall(xa, a.sy - h0 * a.s, a.sy - h1 * a.s, a.z, xb, b.sy - h0 * b.s, b.sy - h1 * b.s, b.z, FR.rail, 0xffffffff, ra + L, rb + L, L, L);
          };
          if (fl & F.DIVIDED || fl & F.BRIDGE) rail(-hw - 0.55, 0.15, 0.95);
          if (fl & F.RAILS || fl & F.BRIDGE) rail(hw + 0.55, 0.15, 0.95);
        }
        // ---- tunnel walls and ceiling ----
        if (tunnel) {
          const wL = -hw - 0.3, wR = hw + 0.3, WH = 4.6, CH = 6.4;
          const tw = FR.twall, tc = FR.tceil;
          // floor strip outside the road (a kerb)
          gl.surf(roadAt(a, wL), roadAt(a, wR), a.sy, a.z, roadAt(b, wL), roadAt(b, wR), b.sy, b.z, wf, G.rgba(0.55, 0.56, 0.6, 0.2), ra + wL, ra + wR, rb + wL, rb + wR, wL, wR, wL, wR);
          gl.surf(roadAt(a, -hw), roadAt(a, hw), a.sy, a.z, roadAt(b, -hw), roadAt(b, hw), b.sy, b.z, rf, 0xffffffff, ra - hw, ra + hw, rb - hw, rb + hw, -hw, hw, -hw, hw);
          this.drawMarks(T, i, a, b, ra, rb, hw, lanes, fl, 0);
          gl.wall(roadAt(a, wL), a.sy, a.sy - WH * a.s, a.z, roadAt(b, wL), b.sy, b.sy - WH * b.s, b.z, tw, 0xffffffff, ra + wL, rb + wL, wL, wL);
          gl.wall(roadAt(a, wR), a.sy, a.sy - WH * a.s, a.z, roadAt(b, wR), b.sy, b.sy - WH * b.s, b.z, tw, 0xffffffff, ra + wR, rb + wR, wR, wR);
          // the ceiling: two slopes up to the crown
          this.ceil(a, b, wL, 0, WH, CH, ra, rb, tc);
          this.ceil(a, b, 0, wR, CH, WH, ra, rb, tc);
          // the portal as seen from outside
          if ((fl & F.PORTAL) && j > 0) this.portal(a, res, hw, ra);
        }
        // ---- sprites and traffic standing on this segment ----
        this.drawSprites(d, res, j, a, b, buckets);
      }
    },
    // one slope of a tunnel ceiling, from (L0, h0) to (L1, h1) across, between depths a and b
    ceil(a, b, L0, L1, h0, h1, ra, rb, fr) {
      const gl = G.gl;
      const xa0 = a.sx + L0 * a.s, xa1 = a.sx + L1 * a.s, ya0 = a.sy - h0 * a.s, ya1 = a.sy - h1 * a.s;
      const xb0 = b.sx + L0 * b.s, xb1 = b.sx + L1 * b.s, yb0 = b.sy - h0 * b.s, yb1 = b.sy - h1 * b.s;
      if (gl.n >= 15990) gl.flush();
      const qa = 1 / a.z, qb = 1 / b.z, o = gl.n * 4 * 9, S = 9, col = 0xffffffff;
      gl.v(o, xb0, yb0, fr.u0 * qb, fr.v0 * qb, qb, (rb + L0) * qb, L0 * qb, 1, col);
      gl.v(o + S, xb1, yb1, fr.u1 * qb, fr.v0 * qb, qb, (rb + L1) * qb, L1 * qb, 1, col);
      gl.v(o + 2 * S, xa1, ya1, fr.u1 * qa, fr.v1 * qa, qa, (ra + L1) * qa, L1 * qa, 1, col);
      gl.v(o + 3 * S, xa0, ya0, fr.u0 * qa, fr.v1 * qa, qa, (ra + L0) * qa, L0 * qa, 1, col);
      gl.n++;
    },
    // the mountain face around a tunnel mouth (seen from outside)
    portal(a, res, hw, ra) {
      const gl = G.gl, FR = A.frames, { W } = res;
      const oL = a.sx + (-hw - 0.3) * a.s, oR = a.sx + (hw + 0.3) * a.s, yC = a.sy - 6.4 * a.s, yT = a.sy - 18 * a.s, yG = a.sy;
      // the hillside around the mouth: rock in tiles of 6 m (snow streaks in the texture), a forest edge on top
      const rock = FR.rock, col = this.light(ra, 0, a.z, [0.55, 0.58, 0.66], 0.15, true), T = 6 * a.s;
      const x0 = Math.max(-T, oL - 120 * a.s), x1 = Math.min(W + T, oR + 120 * a.s);
      let n = 0;
      for (let y = yT; y < yG - 0.5 && n < 400; y += T) {
        const th = Math.min(T, yG - y);
        for (let x = oL - Math.ceil((oL - x0) / T) * T; x < x1 && n < 400; x += T) {
          if (x + T <= oL || x >= oR || y + th <= yC) {
            // clip the tile against the opening
            const cx0 = x, cx1 = x + T;
            if (y + th > yC && cx1 > oL && cx0 < oR) continue;
            gl.sprite(x, y, T + 0.5, th + 0.5, th < T ? { u0: rock.u0, v0: rock.v0, u1: rock.u1, v1: rock.v0 + (rock.v1 - rock.v0) * (th / T) } : rock, a.z, col, 0);
            n++;
          } else if (y < yC) {
            const th2 = Math.min(th, yC - y);
            gl.sprite(x, y, T + 0.5, th2 + 0.5, { u0: rock.u0, v0: rock.v0, u1: rock.u1, v1: rock.v0 + (rock.v1 - rock.v0) * (th2 / T) }, a.z, col, 0);
            n++;
          }
        }
      }
      // the side pieces next to the opening (partial tiles)
      const hl = FR.hill, hwid = 170 * a.s, hh = hwid * (hl.h / hl.w);
      gl.sprite(a.sx - hwid / 2, yT - hh * 0.66, hwid, hh, hl, a.z, this.light(ra, 0, a.z, [0.85, 0.88, 0.95], 0.15, true), 0);
      // concrete frame
      const wf = FR.white, cc = this.light(ra, 0, a.z, [0.85, 0.86, 0.88], 0.5, true);
      gl.sprite(oL - 0.7 * a.s, yC - 0.8 * a.s, oR - oL + 1.4 * a.s, 0.8 * a.s, wf, a.z, cc, 0);
      gl.sprite(oL - 0.7 * a.s, yC, 0.7 * a.s, yG - yC, wf, a.z, cc, 0);
      gl.sprite(oR, yC, 0.7 * a.s, yG - yC, wf, a.z, cc, 0);
      gl.sprite(oL - 0.9 * a.s, yC - 1.1 * a.s, oR - oL + 1.8 * a.s, 0.35 * a.s, wf, a.z, this.light(ra, 0, a.z, [0.95, 0.97, 1]), 0);
    },
    drawMarks(T, i, a, b, ra, rb, hw, lanes, fl, ex) {
      const gl = G.gl, FR = A.frames, pf = FR.paint;
      if (fl & F.STREET) return;
      const snow = T.surf[i] === 2, dim = snow ? 0.55 : 1;
      const Y = G.rgba(0.95 * dim, 0.72 * dim, 0.16 * dim, 0.3), Wc = G.rgba(0.92 * dim, 0.92 * dim, 0.92 * dim, 0.3);
      const line = (L, w, col) => {
        const xa = a.sx + (L + ex) * a.s, xb = b.sx + (L + ex) * b.s;
        gl.surf(xa - w * a.s, xa + w * a.s, a.sy, a.z, xb - w * b.s, xb + w * b.s, b.sy, b.z, pf, col, ra + L - w, ra + L + w, rb + L - w, rb + L + w, L - w, L + w, L - w, L + w);
      };
      const tot = lanes;
      if (fl & F.DIVIDED || fl & F.FORK) {
        line(-hw + 0.5, 0.08, Y); line(hw - 0.5, 0.08, Wc);
        if (i % 3 !== 2) for (let j = 1; j < tot; j++) line(-tot * 1.8 + j * 3.6, 0.075, Wc);
      } else {
        line(-hw + 0.45, 0.07, Wc); line(hw - 0.45, 0.07, Wc);
        const curvy = Math.abs(T.curve[i]) > 1 / 650;
        if (curvy || i % 3 === 0) line(0, 0.07, Y);
      }
    },

    drawSprites(d, res, j, a, b, buckets) {
      const T = d.track, gl = G.gl, FR = A.frames, { W, H, camX } = res;
      const list = T.sprites[a.i];
      if (list && j > 0) {
        for (const sp of list) this.sprite(d, res, sp, a);
      }
      const cars = buckets.get(j);
      if (cars) {
        cars.sort((p, q) => (q.z - p.z));
        for (const c of cars) if (c.ghost) this.ghostCar(d, res, c, a, b); else this.trafficCar(d, res, c, a, b);
      }
    },

    // one roadside thing
    sprite(d, res, sp, e) {
      const gl = G.gl, FR = A.frames, { W, H, camX } = res;
      const kind = sp[0], sc = sp[2], ex = sp[3];
      const x = ex === 'g' ? sp[1] - e.off : sp[1];      // things in the gore between the fork's branches
      const s = e.s, z = e.z;
      if (z < 1.2) return;
      const wx = e.xc + x;                       // world x (camera road frame)
      const sx = res.cx + (wx - camX) * s, sy = e.sy;
      const xc = wx - camX;
      let f = FR[kind];
      // things with text or several parts
      switch (kind) {
        case 'stedskilt': return this.textSign(d, res, e, x, [this.placeName(d, e.i, ex)], FR.signblue, 2.4, 0.42);
        case 'avstand': return this.textSign(d, res, e, x, this.distLines(d, e.i, ex), FR.signblue, 2.2, 0.3);
        case 'gantry': return this.gantry(d, res, e, ex);
        case 'maal': return this.arch(d, res, e, ex);
        case 'board': f = FR['board' + (ex | 0)]; break;
        case 'rekkehus': {
          const tints = [[0.95, 0.95, 0.93], [0.86, 0.72, 0.42], [0.62, 0.2, 0.16], [0.56, 0.62, 0.7]];
          const fw = FR.rekkehus_w, w = fw.mw * s, h = fw.mh * s;
          if (sx + w / 2 < 0 || sx - w / 2 > W || h < 1) return;
          gl.sprite(sx - w / 2, sy - h, w, h, fw, z, this.light(xc, x, z, tints[ex & 3]), 0);
          break;
        }
        default: break;
      }
      if (!f) return;
      const w = f.mw * sc * s, h = f.mh * sc * s;
      if (sx + w / 2 < -W * 0.1 || sx - w / 2 > W * 1.1 || h < 0.8) return;
      const flip = x < 0 && (kind === 'lamp' || kind === 'stikk' || kind === 'moskus' && !ex);
      const fr = flip ? f.flip : f;
      const left = sx - w / 2, top = sy - h;
      const big = f.mw > 40;
      const col = big ? this.light(xc, x, z, null, 0.15) : this.light(xc, x, z);
      if (kind === 'tlamp') {
        const y = sy - 6.2 * s;
        gl.sprite(sx - w / 2, y, w, h, f, z, G.rgba(1, 0.9, 0.7, 1), 3);
        gl.sprite(sx - w * 1.2, y - w * 0.4, w * 2.4, w * 1.0, FR.glow, z, G.rgba(0.55, 0.42, 0.25, 0), 3);
        return;
      }
      if (kind === 'rwy') { const g = 0.6 * s; gl.sprite(sx - g, sy - g, g * 2, g * 2, FR.glow, z, G.rgba(0.6, 0.75, 1, 0), 3); return; }
      gl.sprite(left, top, w, h, fr, z, col, 0);
      // lit and glowing parts
      if (kind === 'stikk' || kind === 'stolpe') {
        const hb = this.head(xc, z);
        if (hb > 0.03) { const k = Math.min(1, hb * 2.6); gl.sprite(left, top, w, h, flip ? FR[kind + '_r'].flip : FR[kind + '_r'], z, G.rgba(k, k * 0.98, k * 0.9, k * 0.3), 3); }
      } else if (kind === 'lamp' || kind === 'lamp2') {
        const lc = LAMPC[this.lampColAt(d, e.i)] || LAMPC.sodium;
        for (const hd of f.head) {
          const hx = left + (flip ? 1 - hd[0] : hd[0]) * w, hyy = top + hd[1] * h;
          const g = 3.2 * s;
          gl.sprite(hx - g * 0.3, hyy - g * 0.06, g * 0.6, g * 0.16, FR.lamphead, z, G.rgba(lc[0], lc[1], lc[2], 1), 3);
          gl.sprite(hx - g * 1.3, hyy - g * 1.25, g * 2.6, g * 2.6, FR.glow, z, G.rgba(lc[0] * 0.5, lc[1] * 0.5, lc[2] * 0.5, 0), 3);
          const ch = 9.6 * s;
          gl.sprite(hx - ch * 0.42, hyy, ch * 0.84, ch, FR.cone, z, G.rgba(lc[0] * 0.5, lc[1] * 0.5, lc[2] * 0.5, 0), 3);
        }
      } else if (f.win) {
        const g = f.glowWin;
        const wc = g ? G.rgba(1, 0.82, 0.55, 0) : G.rgba(1, 0.86, 0.6, 1);
        const lim = f.win.length;
        for (let k = 0; k < lim; k++) {
          const wv = f.win[k];
          const ww = wv[2] * w, wh = wv[3] * h;
          if (g) { const gg = Math.max(ww, wh) * 2.6; gl.sprite(left + wv[0] * w + ww / 2 - gg / 2, top + wv[1] * h + wh / 2 - gg / 2, gg, gg, FR.glow, z, wc, 3); }
          else gl.sprite(left + wv[0] * w - ww * 0.1, top + wv[1] * h - wh * 0.1, ww * 1.2, wh * 1.2, FR.window, z, wc, 3);
        }
        if (f.porch) for (const pp of f.porch) { const gg = 2.2 * s; gl.sprite(left + pp[0] * w - gg / 2, top + pp[1] * h - gg / 2, gg, gg, FR.glow, z, G.rgba(1, 0.8, 0.5, 0), 3); }
        if (f.sign) { const sg = f.sign; gl.sprite(left + sg[0] * w, top + sg[1] * h, sg[2] * w, sg[3] * h, FR.white, z, G.rgba(0.95, 0.25, 0.25, 1), 3); }
        if (f.star) { const st = f.star, gg = 1.8 * s; gl.sprite(left + st[0] * w - gg / 2, top + st[1] * h - gg / 2, gg, gg, FR.glow, z, G.rgba(1, 0.92, 0.6, 0), 3); gl.sprite(left + st[0] * w - gg * 0.12, top + st[1] * h - gg * 0.12, gg * 0.24, gg * 0.24, FR.white, z, G.rgba(1, 0.95, 0.75, 1), 3); }
        if (f.candles) { const cd = f.candles; for (let k = 0; k < 5; k++) { const gg = 0.45 * s; gl.sprite(left + (cd[0] - 0.04 + k * 0.02) * w - gg / 2, top + (cd[1] - Math.abs(k - 2) * 0.012) * h - gg / 2, gg, gg, FR.glow, z, G.rgba(1, 0.8, 0.45, 0), 3); } }
      }
      if (f.flood) {
        const fc = f.floodCol || [1, 0.8, 0.55];
        for (const fp of f.flood) { const gg = w * 0.45; gl.sprite(left + fp[0] * w - gg / 2, top + fp[1] * h - gg * 1.2, gg, gg * 1.25, FR.cone.flip ? FR.glow : FR.glow, z, G.rgba(fc[0] * 0.45, fc[1] * 0.45, fc[2] * 0.45, 0), 3); }
        // floodlit: lift the sprite itself
        gl.sprite(left, top, w, h, fr, z, G.rgba(fc[0] * 0.55, fc[1] * 0.55, fc[2] * 0.55, 0), 3);
      }
      if (f.rose) { const rs = f.rose, gg = rs[2] * w * 2.4; gl.sprite(left + rs[0] * w - gg / 2, top + rs[1] * h - gg / 2, gg, gg, FR.glow, z, G.rgba(1, 0.55, 0.3, 0), 3); gl.sprite(left + rs[0] * w - gg * 0.2, top + rs[1] * h - gg * 0.2, gg * 0.4, gg * 0.4, FR.dot, z, G.rgba(1, 0.7, 0.4, 0), 3); }
      if (f.red && (Math.floor(G.time * 1.2) % 2 === 0)) for (const rp of f.red) { const gg = Math.max(2, w * 0.25); gl.sprite(left + rp[0] * w - gg / 2, top + rp[1] * h - gg / 2, gg, gg, FR.glow, z, G.rgba(1, 0.1, 0.05, 0), 3); }
      if (kind === 'board') { for (const fx of [0.25, 0.75]) { const gg = 2.6 * s; gl.sprite(left + fx * w - gg / 2, top - gg * 0.3, gg, gg, FR.glow, z, G.rgba(0.9, 0.85, 0.7, 0), 3); } gl.sprite(left, top, w, h * 0.7, fr, z, G.rgba(0.28, 0.27, 0.24, 0), 3); }
      if (f.chimney) this.smokeFrom(d, e, x, f, sc);
    },
    lampColAt(d, i) { const z = i * SEG; for (const zn of d.track.lampZones) if (z >= zn.z0 - 4 && z < zn.z1 + 4) return zn.col; return 'sodium'; },
    placeName(d, i, k) {
      const T = d.track, leg = T.legs[T.legOf[i]];
      const pl = leg.places[k];
      return pl ? pl.name : '';
    },
    distLines(d, i, k) {
      const T = d.track, li = T.legOf[i], leg = T.legs[li];
      const out = [];
      const zHere = i * SEG - T.legStart[li] * SEG;
      for (let q = k + 1; q < leg.places.length && out.length < 2; q++) {
        const km = Math.max(1, Math.round((leg.places[q].z - zHere) / leg.len * leg.def.km));
        out.push(leg.places[q].name + '  ' + km);
      }
      // kilometres to Trondheim from here
      let km = leg.def.km * (1 - zHere / leg.len);
      for (let q = li + 1; q < T.legs.length; q++) km += T.legs[q].def.km;
      if (!out.some((s) => s.indexOf('TRONDHEIM') === 0)) out.push('TRONDHEIM  ' + Math.max(1, Math.round(km)));
      return out;
    },
    // a blue sign with white text on posts, at lateral x; lines of text; text height (m)
    textSign(d, res, e, x, lines, board, hgt, th) {
      const gl = G.gl, FR = A.frames, s = e.s, z = e.z;
      const wx = e.xc + x, xc = wx - res.camX, sx = res.cx + xc * s;
      if (z < 2) return;
      let tw = 0;
      for (const l of lines) tw = Math.max(tw, A.textW(l));
      const bw = (tw * th + 0.5) * s, bh = (lines.length * th * 1.25 + 0.35) * s;
      if (sx + bw < 0 || sx - bw > res.W || bh < 1.5) return;
      const top = e.sy - (hgt + lines.length * th * 1.25 + 0.35) * s;
      const col = this.light(xc, x, z, null, 1.6);
      const pc = this.light(xc, x, z);
      gl.sprite(sx - bw * 0.32, top + bh, 0.12 * s, e.sy - top - bh, FR.signpost, z, pc, 0);
      gl.sprite(sx + bw * 0.32 - 0.12 * s, top + bh, 0.12 * s, e.sy - top - bh, FR.signpost, z, pc, 0);
      gl.sprite(sx - bw / 2, top, bw, bh, board, z, col, 0);
      this.text(lines, sx - bw / 2 + 0.25 * s, top + 0.2 * s, th * s, z, col);
    },
    text(lines, x, y, size, z, col) {
      const gl = G.gl;
      if (size < 2.5) return;
      lines.forEach((l, k) => {
        let cx = x;
        const yy = y + k * size * 1.25;
        for (const ch of l) {
          const g = A.glyph[ch] || A.glyph[' '];
          if (ch !== ' ') gl.sprite(cx - size * 0.04, yy - size * 0.18, g.w * size, g.h * size, g.f, z, col, 0);
          cx += g.adv * size;
        }
      });
    },
    gantry(d, res, e, which) {
      const gl = G.gl, FR = A.frames, s = e.s, z = e.z, T = d.track;
      if (z < 2) return;
      const hw = T.halfW[e.i];
      const x0 = res.cx + (e.xc - hw - 1.2 - res.camX) * s, x1 = res.cx + (e.xc + hw + 1.2 - res.camX) * s;
      const yb = e.sy - 6.2 * s, yt = e.sy - 9.4 * s;
      const pc = this.light(e.xc - res.camX, 0, z);
      gl.sprite(x0 - 0.2 * s, yt, 0.4 * s, e.sy - yt, FR.signpost, z, pc, 0);
      gl.sprite(x1 - 0.2 * s, yt, 0.4 * s, e.sy - yt, FR.signpost, z, pc, 0);
      gl.sprite(x0, yt + 0.2 * s, x1 - x0, 0.3 * s, FR.white, z, this.light(0, 0, z, [0.5, 0.52, 0.56]), 0);
      const col = this.light(e.xc - res.camX, 0, z, null, 1.8);
      const th = 0.42;
      const panel = (cxm, lines, shield, arrow) => {
        let tw = 0; for (const l of lines) tw = Math.max(tw, A.textW(l));
        const bw = (tw * th + 1.9) * s, bh = (lines.length * th * 1.25 + 0.5) * s;
        const px = res.cx + (e.xc + cxm - res.camX) * s - bw / 2;
        gl.sprite(px, yt + 0.5 * s, bw, bh, FR.signblue, z, col, 0);
        gl.sprite(px + 0.25 * s, yt + 0.75 * s, (shield === FR.shieldE ? 0.9 : 0.6) * s, 0.6 * s, shield, z, col, 0);
        gl.sprite(px + bw - 0.85 * s, yt + 0.75 * s, 0.6 * s, 0.6 * s, arrow, z, col, 0);
        this.text(lines, px + 1.2 * s, yt + 0.75 * s, th * s, z, col);
      };
      panel(-hw * 0.5, ['HAMAR', 'LILLEHAMMER', 'TRONDHEIM'], FR.shieldE, FR.arrowL);
      panel(hw * 0.5, ['ELVERUM', 'TYNSET', 'TRONDHEIM'], FR.shield3, FR.arrowR);
    },
    arch(d, res, e, finish) {
      const gl = G.gl, FR = A.frames, s = e.s, z = e.z, T = d.track;
      if (z < 1.5) return;
      const hw = T.halfW[e.i];
      const x0 = res.cx + (e.xc - hw - 1.2 - res.camX) * s, x1 = res.cx + (e.xc + hw + 1.2 - res.camX) * s;
      const pc = this.light(e.xc - res.camX, 0, z);
      const pw = 0.9 * s, ph = 7.2 * s;
      gl.sprite(x0 - pw / 2, e.sy - ph, pw, ph, FR.maalpost, z, pc, 0);
      gl.sprite(x1 - pw / 2, e.sy - ph, pw, ph, FR.maalpost, z, pc, 0);
      const by = e.sy - 7.4 * s, bh = 1.5 * s;
      const red = finish ? G.rgba(0.85, 0.55, 0.12, 1) : G.rgba(0.75, 0.08, 0.1, 1);
      gl.sprite(x0, by, x1 - x0, bh, FR.white, z, red, 3);
      const txt = finish ? 'HJEMME' : 'SJEKKPUNKT';
      const th = 0.9 * s, tw = A.textW(txt) * th;
      this.text([txt], (x0 + x1) / 2 - tw / 2, by + 0.25 * s, th, z, G.rgba(1, 0.97, 0.9, 1));
      // bulbs along the banner
      const nb = 14;
      for (let k = 0; k <= nb; k++) {
        const bx = x0 + (x1 - x0) * (k / nb), on = ((k + Math.floor(G.time * 6)) % 2) === 0;
        const g = 0.9 * s;
        gl.sprite(bx - g / 2, by - g / 2, g, g, FR.glow, z, on ? G.rgba(1, 0.85, 0.4, 0) : G.rgba(0.4, 0.3, 0.15, 0), 3);
        gl.sprite(bx - g / 2, by + bh - g / 2, g, g, FR.glow, z, !on ? G.rgba(1, 0.85, 0.4, 0) : G.rgba(0.4, 0.3, 0.15, 0), 3);
      }
    },
    smokeFrom(d, e, x, f, sc) {
      if (G.lowFx() || this.parts.length > 260 || Math.random() > 0.08) return;
      const c = f.chimney, w = f.mw * sc, h = f.mh * sc;
      this.parts.push({ k: 'smoke', z: e.i * SEG, x: x + (c[0] - 0.5) * w, y: (1 - c[1]) * h, vx: 0.4, vy: 0.6 + Math.random() * 0.3, vz: 0, life: 4, t: 0, s: 0.8, a: 0.35, world: true });
    },

    trafficCar(d, res, c, a, b) {
      const gl = G.gl, FR = A.frames, T = d.track;
      const t = (c.z - a.i * SEG) / SEG;
      const z = a.z + (b.z - a.z) * t;
      if (z < 0.9) return;
      const s = res.f / z;
      const xcR = a.xc + (b.xc - a.xc) * t;
      const y = a.y + (b.y - a.y) * t;
      const sx = res.cx + (xcR + c.x - res.camX) * s, sy = res.hy + (res.camY - y) * s;
      const name = c.opp ? (c.kind === 'truck' ? 'truckF' : c.kind === 'suv' || c.kind === 'van' ? 'suvF' : 'carF') : c.kind;
      const fb = FR[name + '_b'], fd = FR[name + '_d'], fl = FR[name + '_l'];
      const w = fb.mw * s, h = fb.mh * s;
      if (sx + w < 0 || sx - w > res.W) return;
      const xc = xcR + c.x - res.camX;
      const tint = c.kind === 'truck' || c.kind === 'bus' ? [0.86, 0.87, 0.88] : c.kind === 'plough' || c.kind === 'timber' ? [0.9, 0.62, 0.12] : G.hex(c.color);
      const bob = Math.sin(G.time * 9 + c.seed * 20) * 0.01 * s;
      const left = sx - w / 2, top = sy - h + bob;
      gl.sprite(sx - w * 0.62, sy - w * 0.08, w * 1.24, w * 0.22, FR.shadow, z, G.rgba(0, 0, 0, 0.8), 0);
      gl.sprite(left, top, w, h, fb, z, this.light(xc, c.x, z, tint, 1.4), 0);
      gl.sprite(left, top, w, h, fd, z, this.light(xc, c.x, z, null, 1.4), 0);
      if (c.opp) {
        gl.sprite(left, top, w, h, fl, z, G.rgba(1, 1, 0.95, 1), 3);
        for (const hp of fb.heads) {
          const fx = left + hp[0] * w, fy = top + hp[1] * h, g = Math.max(6, 2.4 * s) * (1 + 40 / (z + 20));
          gl.sprite(fx - g, fy - g * 0.6, g * 2, g * 1.2, FR.glow, z, G.rgba(0.9, 0.9, 0.85, 0), 3);
          gl.sprite(fx - g * 3, fy - g * 0.35, g * 6, g * 0.7, FR.flare, z, G.rgba(0.35, 0.35, 0.34, 0), 3);
        }
      } else {
        const br = c.braking ? 1 : 0.62;
        gl.sprite(left, top, w, h, fl, z, G.rgba(br, br, br, 1), 3);
        const tl = fb.tails || [];
        for (const tp of tl) { const g = Math.max(3, (c.braking ? 1.5 : 0.9) * s); gl.sprite(left + tp[0] * w - g, top + tp[1] * h - g * 0.7, g * 2, g * 1.4, FR.glow, z, G.rgba(0.9 * br, 0.08, 0.04, 0), 3); }
        if (this.wet > 0.3) for (const tp of tl) { const g = 0.5 * s; gl.sprite(left + tp[0] * w - g * 0.5, sy, g, g * 3.2, FR.streak, z, G.rgba(0.6 * this.wet, 0.05, 0.03, 0), 3); }
        if (c.kind === 'plough') {
          const on = Math.floor(G.time * 5) % 2;
          for (let k = 0; k < fb.beacons.length; k++) { const bp = fb.beacons[k], g = 3.2 * s * (k === on ? 1 : 0.35); gl.sprite(left + bp[0] * w - g, top + bp[1] * h - g, g * 2, g * 2, FR.glow, z, G.rgba(1, 0.55, 0.05, 0), 3); }
          if (Math.random() < 0.6 && this.parts.length < 300) this.parts.push({ k: 'drift', z: c.z - c.len / 2, x: c.x + (Math.random() - 0.3) * 3, y: 0.8, vx: 1.5 + Math.random() * 3, vy: 1.5 + Math.random(), vz: c.v * 0.6, life: 1.6, t: 0, s: 3 + Math.random() * 2, a: 0.5, world: true });
        }
      }
    },

    // another player's car (a race on several devices): the half-size painting of its car, in its pose and lights.
    // In the fork it is on its own branch (side), drawn on our branch or on the one that bends away.
    ghostCar(d, res, c, a, b, late) {
      const gl = G.gl, FR = A.frames, P = this.others.get(c.key);
      if (!P) return;
      const t = G.clamp((c.z - a.i * SEG) / SEG, 0, 1);
      const z = a.z + (b.z - a.z) * t;
      if (z < 1.2) return;
      if (!late && z < CAMD - 0.2) { this.late.push([c, a, b]); return; }
      const s = res.f / z;
      const off = a.off || 0, xcR = a.xc + (b.xc - a.xc) * t + off * (c.side * d.side - 1);
      const y = a.y + (b.y - a.y) * t;
      const xc = xcR + c.x - res.camX;
      const sx = res.cx + xc * s, sy = res.hy + (res.camY - y) * s;
      const cell = P.cell, w = (cell.w / cell.sc) * s, h = (cell.h / cell.sc) * s;
      if (sx + w < 0 || sx - w > res.W) return;
      const pose = G.clamp(Math.round(c.yaw / 0.11), -2, 2) + 2;
      const left = sx - w / 2, top = sy - (cell.gy / cell.h) * h;
      gl.sprite(sx - w * 0.42, sy - w * 0.05, w * 0.84, w * 0.13, FR.shadow, z, G.rgba(0, 0, 0, 0.85), 0);
      gl.use(P.tex);
      gl.sprite(left, top, w, h, P.frames[pose], z, this.light(xc, c.x, z, null, 1.25), 0);
      const li = c.brake ? 1 : 0.7;
      gl.sprite(left, top, w, h, P.lights[pose], z, G.rgba(li, li, li, 1), 3);
      gl.use(this.atlas);
      const M = P.meta[pose];
      for (const tp of M.tails) { const g = w * (c.brake ? 0.16 : 0.09); gl.sprite(left + tp[0] * w - g, top + tp[1] * h - g * 0.6, g * 2, g * 1.2, FR.glow, z, G.rgba(c.brake ? 0.9 : 0.5, 0.06, 0.03, 0), 3); }
      if (c.brake && M.brake3) { const b3 = M.brake3, bw = b3[2] * cell.sc / cell.w * w; gl.sprite(left + b3[0] * w - bw, top + b3[1] * h - bw * 0.3, bw * 2, bw * 0.6, FR.glow, z, G.rgba(0.6, 0.05, 0.02, 0), 3); }
      this.ghostScr.set(c.i, { x: sx, y: top, w, z });
    },

    // ---------------- the player's car ----------------
    drawCar(d, res, opts) {
      const gl = G.gl, p = d.p, FR = A.frames, C = this.car;
      if (!C) return;
      const s = res.f / CAMD;
      const carAbs = p.x + d.branchOffset(p.z);
      const sx = res.cx + (carAbs - res.camX) * s + (this.shake ? (Math.random() - 0.5) * this.shake * 4 : 0);
      const roadY = d.track.yAt(p.z);
      let sy = res.hy + (res.camY - roadY) * s;
      // a little life: bumps with speed, a dip when braking, shaking in the snow bank
      const v = p.v;
      sy += Math.sin(G.time * 23) * Math.min(1, v / 60) * 0.004 * s + (p.offroad ? Math.sin(G.time * 41) * 0.012 * s : 0) - p.brake * 0.01 * s;
      const pose = G.clamp(Math.round(p.yaw / 0.11), -2, 2) + 2;
      const cell = C.cell, w = (cell.w / cell.sc) * s, h = (cell.h / cell.sc) * s;
      const left = sx - w / 2, top = sy - (cell.gy / cell.h) * h;
      const xc = carAbs - res.camX;
      // shadow (and the pool of light from our own headlights in front of the car is in the road shader)
      gl.use(this.atlas);
      gl.sprite(sx - w * 0.42, sy - w * 0.05, w * 0.84, w * 0.13, FR.shadow, CAMD, G.rgba(0, 0, 0, 0.9), 2);
      // the beams in the falling snow (additive, faint)
      const snowy = (this.look.snow || 0) * (G.lowFx() ? 0.6 : 1);
      if (snowy > 0.05) {
        const bh = sy - res.hy + h * 0.2, bw = w * 1.6;
        gl.sprite(sx - bw / 2 + Math.sin(p.yaw) * w * 0.4, res.hy - h * 0.05, bw, bh * 0.75, FR.beam, 30, G.rgba(0.35 * snowy, 0.34 * snowy, 0.3 * snowy, 0), 2);
      }
      gl.use(this.carTex);
      const U = this.U;
      const lz = this.lampAt(U.lz0, U.lp0, CAMD, p.x) + this.lampAt(U.lz1, U.lp1, CAMD, p.x);
      const lc = U.lc0;
      const k = 1.0;
      const col = G.rgba(Math.min(1, (U.amb[0] * 1.5 + lc[0] * lz * 0.7 + 0.08) * k), Math.min(1, (U.amb[1] * 1.5 + lc[1] * lz * 0.7 + 0.08) * k), Math.min(1, (U.amb[2] * 1.5 + lc[2] * lz * 0.7 + 0.1) * k), 1);
      gl.sprite(left, top, w, h, C.frames[pose], CAMD, col, 2);
      const braking = p.brake > 0.05 || d.state === 'finish';
      const li = braking ? 1 : 0.7;
      gl.sprite(left, top, w, h, C.lights[pose], CAMD, G.rgba(li, li, li, 1), 2);
      gl.use(this.atlas);
      const M = C.meta[pose];
      for (const tp of M.tails) {
        const g = w * (braking ? 0.16 : 0.08);
        gl.sprite(left + tp[0] * w - g, top + tp[1] * h - g * 0.6, g * 2, g * 1.2, FR.glow, CAMD, G.rgba(braking ? 0.9 : 0.45, 0.06, 0.03, 0), 2);
      }
      if (braking && M.brake3) { const b3 = M.brake3, bw = b3[2] * cell.sc / cell.w * w; gl.sprite(left + b3[0] * w - bw / 2, top + b3[1] * h - 0.006 * h * 4, bw, 0.012 * h * 4, FR.white, CAMD, G.rgba(1, 0.12, 0.06, 1), 2); gl.sprite(left + b3[0] * w - bw, top + b3[1] * h - bw * 0.3, bw * 2, bw * 0.6, FR.glow, CAMD, G.rgba(0.6, 0.05, 0.02, 0), 2); }
      // wet road: the tail lights reflected
      if (this.wet > 0.3) for (const tp of M.tails) { const g = w * 0.03; gl.sprite(left + tp[0] * w - g, sy + w * 0.035, g * 2, w * 0.1, FR.streak, CAMD, G.rgba(0.1 * this.wet * li, 0.01, 0.005, 0), 2); }
      // exhaust: vapour in the cold, a flash of flame on overrun
      this.exhaustPos = M.exhaust.map((e) => [left + e[0] * w, top + e[1] * h]);
      this.carScreen = { sx, sy, w, h, left, top, s };
      if (this.flame > 0) {
        for (const e of this.exhaustPos) { const g = w * 0.06 * this.flame; gl.sprite(e[0] - g, e[1] - g * 0.6, g * 2, g * 1.2, FR.glow, CAMD, G.rgba(1, 0.55, 0.15, 0), 2); }
        this.flame = Math.max(0, this.flame - (opts.dt || 1 / 60) * 8);
      }
    },
    backfire() { this.flame = 1; },

    // ---------------- particles ----------------
    stepParts(dt, d) {
      const P = this.parts, p = d.p;
      for (let k = P.length - 1; k >= 0; k--) {
        const q = P[k];
        q.t += dt;
        if (q.t >= q.life) { P[k] = P[P.length - 1]; P.pop(); continue; }
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.k === 'spray') q.vy -= 9 * dt;
        if (q.y < 0) { q.y = 0; q.vy = 0; }
      }
      // emitters on the car: snow spray in the bank or when sliding; tyre smoke when spinning
      const n = G.lowFx() ? 1 : 2;
      if (p.v > 6 && (p.offroad || p.slide > 0.25 || p.spinT > 0 || p.spinWheels > 0.4) && P.length < 320) {
        for (let k = 0; k < n; k++) {
          const side = Math.random() < 0.5 ? -1 : 1;
          P.push({ k: p.offroad ? 'spray' : 'smoke', z: p.z - 1.8, x: p.x + d.branchOffset(p.z) + side * 0.75, y: 0.15, vx: (Math.random() - 0.5) * 3 + side * 1.2, vy: p.offroad ? 2 + Math.random() * 3 : 0.5, vz: p.v * (0.55 + Math.random() * 0.2), life: p.offroad ? 0.7 : 0.8, t: 0, s: p.offroad ? 0.6 + Math.random() * 0.5 : 0.55, a: p.offroad ? 0.7 : 0.2, world: true });
        }
      }
      // cold exhaust vapour when slow
      if (!d.spec.ev && p.v < 8 && Math.random() < 0.35 && P.length < 320 && this.exhaustPos) {
        const M = this.car && this.car.meta[2];
        if (M) for (const e of M.exhaust) P.push({ k: 'vapour', z: p.z - 1.9, x: p.x + d.branchOffset(p.z) + (e[0] - 0.5) * 2.55, y: 0.25, vx: (Math.random() - 0.5) * 0.3, vy: 0.35 + Math.random() * 0.25, vz: p.v * 0.8 + 0.2, life: 1.3, t: 0, s: 0.14, a: 0.13, world: true });
      }
    },
    drawParts(d, res) {
      const gl = G.gl, FR = A.frames, P = this.parts;
      const T = d.track;
      for (const q of P) {
        const z = q.z - res.camZ;
        if (z < 0.6 || z > 400) continue;
        const s = res.f / z;
        const i = T.seg(q.z);
        const xcRoad = this.roadXc(d, res, q.z);
        const y = T.yAt(q.z) + q.y;
        const sx = res.cx + (xcRoad + q.x - res.camX) * s, sy = res.hy + (res.camY - y) * s;
        const life = q.t / q.life;
        const sz = q.s * (1 + life * (q.k === 'smoke' ? 2.5 : q.k === 'vapour' ? 1.6 : 0.8)) * s;
        const a = q.a * (1 - life);
        const fr = q.k === 'drift' ? FR.drift : q.k === 'spray' ? FR.dot : FR.smoke;
        const l = this.head(sx > -1e6 ? xcRoad + q.x - res.camX : 0, z) * 0.8 + this.U.amb[0] * 1.4;
        const c = Math.min(1, l);
        gl.sprite(sx - sz / 2, sy - sz / 2, sz, sz, fr, z, G.rgba(c * a, c * a, c * a * 1.05, a), 0);
      }
    },
    // road centre (camera space, curve-accumulated) at world z, from the edge table
    roadXc(d, res, z) {
      const E = this.E, i0 = Math.floor(res.camZ / SEG);
      const j = Math.floor(z / SEG) - i0;
      if (!E || j < 1 || j + 1 >= E.length || !E[j + 1]) { const k = d.track.curve[d.track.seg(res.camZ)]; const dz = z - res.camZ; return 0.5 * k * dz * dz; }
      const t = (z - (i0 + j) * SEG) / SEG;
      return E[j].xc + (E[j + 1].xc - E[j].xc) * t;
    },
    // falling snow, in camera space: streaks that rush past in the headlights
    drawSnow(d, res, opts) {
      const gl = G.gl, FR = A.frames, L = this.look;
      const rate = (L.snow || 0) * (G.lowFx() ? 0.55 : 1) * (d.track.flags[d.track.seg(d.p.z)] & F.TUNNEL ? 0 : 1);
      const want = Math.round(rate * 260);
      const FL = this.flakes, p = d.p, dt = opts.dt || 1 / 60;
      while (FL.length < want) FL.push({ x: (Math.random() - 0.5) * 40, y: Math.random() * 14 - 2, z: 2 + Math.random() * 70, s: 0.03 + Math.random() * 0.05 });
      if (FL.length > want) FL.length = want;
      const wind = (L.wind || 0) * 9;
      const vz = p.v;
      for (const q of FL) {
        q.z -= vz * dt; q.y -= 1.3 * dt; q.x += (wind + Math.sin(G.time * 0.7 + q.s * 90) * 0.6) * dt - p.vx * dt * 0.5;
        if (q.z < 0.8 || q.y < -CAMH || Math.abs(q.x) > 24) { q.z = 20 + Math.random() * 55; q.x = (Math.random() - 0.5) * 40 - wind * 1.5; q.y = Math.random() * 12 - 1.5; }
        const s = res.f / q.z, sx = res.cx + q.x * s, sy = res.hy - q.y * s;
        if (sx < -20 || sx > res.W + 20 || sy < -20 || sy > res.H + 20) continue;
        const sz = Math.max(1.2, q.s * s);
        // streak length: how far it moves on screen in ~1/50 s
        const z2 = q.z + vz * 0.02 + 0.01, s2 = res.f / z2;
        const sx2 = res.cx + (q.x - wind * 0.02) * s2, sy2 = res.hy - (q.y + 0.026) * s2;
        const lit = Math.min(1, 0.25 + this.head(q.x - (this.U.head[0]) * 0 + q.x * 0, q.z) * 1.6);
        const a = 0.75 * lit;
        const c = G.rgba(a, a, a * 1.04, a * 0.9);
        const dx = sx - sx2, dy = sy - sy2;
        if (dx * dx + dy * dy > sz * sz * 2) {
          const len = Math.sqrt(dx * dx + dy * dy), nx = -dy / len * sz * 0.5, ny = dx / len * sz * 0.5;
          gl.quad(sx2 + nx, sy2 + ny, sx2 - nx, sy2 - ny, sx - nx, sy - ny, sx + nx, sy + ny, FR.dot, q.z, c, 3);
        } else gl.sprite(sx - sz / 2, sy - sz / 2, sz, sz, FR.dot, q.z, c, 3);
      }
      // drifting snow low over the road on windy stretches
      if (L.wind > 0.4 && !G.lowFx()) {
        const T = d.track, windy = T.flags[T.seg(p.z + 30)] & F.WIND;
        if (windy) for (let k = 0; k < 6; k++) {
          const z = 6 + ((k * 13 + G.time * 9) % 60), s = res.f / z;
          const xx = ((G.time * 7 + k * 31) % 30) - 15;
          const sy = res.hy + (res.camY - d.track.yAt(res.camZ + z) - 0.3) * s;
          gl.sprite(res.cx + (xx - 6) * s, sy - 0.6 * s, 12 * s, 0.9 * s, FR.drift, z, G.rgba(0.35, 0.37, 0.4, 0.35), 0);
        }
      }
    },
  });
})();
