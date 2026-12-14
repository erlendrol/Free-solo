'use strict';
/* SKISKYTING — dynamic geometry rebuilt every frame into ONE buffer (one draw call): the athletes (figures sculpted
   with the figure kit, posed procedurally: V2 skating with double poling on every stroke, V1 on the climbs, tuck,
   gliding, prone and standing at the range, the finish), the hit flaps on the targets, the wind flags and streamers,
   and the elk. Light is computed on the CPU from the nearest floodlights + moon/sky ambient (written into a_lig):
   per vertex for the athletes, per face for the rest.
   Everything is quads (4 vertices, a fixed index pattern), so the index buffer never changes. */
(function () {
  const G = window.G;
  const BI = G.BI;
  const V3 = G.v3;

  BI.ENV = {
    fog: [0.03, 0.044, 0.075], glow: [0.13, 0.1, 0.07], zen: [0.004, 0.008, 0.024], hor: [0.04, 0.065, 0.11], town: [0.2, 0.12, 0.05],
    moonDir: V3.norm([], [-0.45, 0.42, -0.6]), moonCol: [0.11, 0.13, 0.19], sky: [0.035, 0.05, 0.085], gnd: [0.05, 0.055, 0.07], aur: [0.03, 0.16, 0.08],
  };

  class DynBuf {
    constructor(cap) {
      this.cap = cap; this.S = G.LAYOUT.world.stride;
      this.buf = new ArrayBuffer(cap * this.S);
      this.f32 = new Float32Array(this.buf); this.u8 = new Uint8Array(this.buf); this.i8 = new Int8Array(this.buf);
      const idx = new Uint16Array((cap / 4) * 6);
      for (let q = 0, v = 0; q < idx.length; q += 6, v += 4) { idx[q] = v; idx[q + 1] = v + 1; idx[q + 2] = v + 2; idx[q + 3] = v; idx[q + 4] = v + 2; idx[q + 5] = v + 3; }
      this.mesh = G.gl3d.mesh({ layout: 'world', chunks: [{ buf: new ArrayBuffer(cap * this.S), idx }] }, true);
      this.n = 0; this.lit = null; this.full = false;
      this.amb = [0, 0, 0];
      this.lf = new Float64Array(8 * 6); this.ln = 0;
    }
    begin() { this.n = 0; this.full = false; }
    // lighting context for the next object: lights [{dir, c:[r,g,b]}], gloss 0..1
    // (kept as a flat table too: shade() runs for every vertex of every figure)
    light(lights, gloss) {
      this.lit = lights; this.gloss = gloss || 0;
      const n = lights ? Math.min(8, lights.length) : 0, T = this.lf;
      for (let i = 0; i < n; i++) { const s = lights[i], o = i * 6; T[o] = s.dir[0]; T[o + 1] = s.dir[1]; T[o + 2] = s.dir[2]; T[o + 3] = s.c[0]; T[o + 4] = s.c[1]; T[o + 5] = s.c[2]; }
      this.ln = n * 6;
    }
    shade(nx, ny, nz, out) {
      const E = BI.ENV, sky = 0.5 + 0.5 * ny, m = Math.max(0, nx * E.moonDir[0] + ny * E.moonDir[1] + nz * E.moonDir[2]);
      let r = (E.gnd[0] + (E.sky[0] - E.gnd[0]) * sky) * 1.3 + E.moonCol[0] * m, g = (E.gnd[1] + (E.sky[1] - E.gnd[1]) * sky) * 1.3 + E.moonCol[1] * m, b = (E.gnd[2] + (E.sky[2] - E.gnd[2]) * sky) * 1.3 + E.moonCol[2] * m;
      const T = this.lf;
      for (let i = 0, e = this.ln; i < e; i += 6) {
        let d = nx * T[i] + ny * T[i + 1] + nz * T[i + 2];
        d = (d > 0 ? d : 0) * 0.85 + 0.15;
        r += T[i + 3] * d; g += T[i + 4] * d; b += T[i + 5] * d;
      }
      out[0] = r; out[1] = g; out[2] = b;
      return out;
    }
    quad(p0, p1, p2, p3, n, col) {
      if (this.n + 4 > this.cap) { this.full = true; return; }
      const L = this.shade(n[0], n[1], n[2], this.amb), S = this.S, f = this.f32, u = this.u8, s = this.i8;
      const nl = Math.hypot(n[0], n[1], n[2]) || 1;
      const nx = Math.round(n[0] / nl * 127), ny = Math.round(n[1] / nl * 127), nz = Math.round(n[2] / nl * 127);
      const lr = Math.min(255, L[0] * 64), lg = Math.min(255, L[1] * 64), lb = Math.min(255, L[2] * 64), gl = this.gloss * 255;
      const cr = col[0] * 255, cg = col[1] * 255, cb = col[2] * 255, ce = (col[3] || 0) * 255;
      const P = [p0, p1, p2, p3];
      for (let k = 0; k < 4; k++) {
        const i = this.n++, o = i * S, fo = o >> 2, p = P[k];
        f[fo] = p[0]; f[fo + 1] = p[1]; f[fo + 2] = p[2];
        s[o + 12] = nx; s[o + 13] = ny; s[o + 14] = nz; s[o + 15] = 0;
        u[o + 16] = cr; u[o + 17] = cg; u[o + 18] = cb; u[o + 19] = ce;
        u[o + 20] = lr; u[o + 21] = lg; u[o + 22] = lb; u[o + 23] = gl;
      }
    }
    // a box centred at c with unit axes ax, ay, az and half sizes; skip = bitmask of faces to leave out
    box(c, ax, ay, az, hx, hy, hz, col, skip) {
      const P = (sx, sy, sz) => [c[0] + ax[0] * sx * hx + ay[0] * sy * hy + az[0] * sz * hz, c[1] + ax[1] * sx * hx + ay[1] * sy * hy + az[1] * sz * hz, c[2] + ax[2] * sx * hx + ay[2] * sy * hy + az[2] * sz * hz];
      const a = P(-1, -1, -1), b = P(1, -1, -1), cc = P(1, 1, -1), d = P(-1, 1, -1), e = P(-1, -1, 1), f = P(1, -1, 1), g = P(1, 1, 1), h = P(-1, 1, 1);
      const nax = [-ax[0], -ax[1], -ax[2]], nay = [-ay[0], -ay[1], -ay[2]], naz = [-az[0], -az[1], -az[2]];
      skip = skip || 0;
      if (!(skip & 1)) this.quad(b, cc, g, f, ax, col);
      if (!(skip & 2)) this.quad(e, h, d, a, nax, col);
      if (!(skip & 4)) this.quad(d, h, g, cc, ay, col);
      if (!(skip & 8)) this.quad(a, b, f, e, nay, col);
      if (!(skip & 16)) this.quad(e, f, g, h, az, col);
      if (!(skip & 32)) this.quad(a, d, cc, b, naz, col);
    }
    // a limb from a to b: half widths w (sideways) and d (front/back); 'side' hint = a vector across
    seg(a, b, w, d, col, side) {
      const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const L = Math.hypot(ax[0], ax[1], ax[2]) || 1e-3;
      ax[0] /= L; ax[1] /= L; ax[2] /= L;
      let s = side || [0, 0, 1];
      let ay = V3.cross([], s, ax);
      if (Math.hypot(ay[0], ay[1], ay[2]) < 1e-3) ay = V3.cross([], [0, 1, 0.01], ax);
      V3.norm(ay, ay);
      const az = V3.cross([], ax, ay);
      this.box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], ax, ay, az, L / 2, d, w, col);
    }
    // a tapered limb: cross-section (w0, d0) at a, (w1, d1) at b
    frustum(a, b, w0, d0, w1, d1, col, side) {
      const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const L = Math.hypot(ax[0], ax[1], ax[2]) || 1e-3;
      ax[0] /= L; ax[1] /= L; ax[2] /= L;
      let ay = V3.cross([], side || [0, 0, 1], ax);
      if (Math.hypot(ay[0], ay[1], ay[2]) < 1e-3) ay = V3.cross([], [0, 1, 0.01], ax);
      V3.norm(ay, ay);
      const az = V3.cross([], ax, ay);
      const P = (c, sy, sz, w, d) => [c[0] + ay[0] * sy * d + az[0] * sz * w, c[1] + ay[1] * sy * d + az[1] * sz * w, c[2] + ay[2] * sy * d + az[2] * sz * w];
      const a0 = P(a, -1, -1, w0, d0), a1 = P(a, 1, -1, w0, d0), a2 = P(a, 1, 1, w0, d0), a3 = P(a, -1, 1, w0, d0);
      const b0 = P(b, -1, -1, w1, d1), b1 = P(b, 1, -1, w1, d1), b2 = P(b, 1, 1, w1, d1), b3 = P(b, -1, 1, w1, d1);
      const nz = [-az[0], -az[1], -az[2]], ny = [-ay[0], -ay[1], -ay[2]];
      this.quad(a0, b0, b1, a1, nz, col);
      this.quad(a1, b1, b2, a2, ay, col);
      this.quad(a2, b2, b3, a3, az, col);
      this.quad(a3, b3, b0, a0, ny, col);
      this.quad(b0, b3, b2, b1, ax, col);
    }
    upload() { if (this.n) G.gl3d.updateMesh(this.mesh, new Uint8Array(this.buf, 0, this.n * this.S)); }
    draw() { if (this.n) G.gl3d.draw(this.mesh, null, (this.n / 4) * 6); }
  }
  BI.DynBuf = DynBuf;

  // ---------- the athlete ----------
  const lerp = G.lerp;
  const F = G.Fig, UP = [0, 1, 0];
  // p + a * s + b * t (+ c * u)
  const off = (p, a, s, b, t, c, u) => (c ? [p[0] + a[0] * s + b[0] * t + c[0] * u, p[1] + a[1] * s + b[1] * t + c[1] * u, p[2] + a[2] * s + b[2] * t + c[2] * u] : [p[0] + a[0] * s + b[0] * t, p[1] + a[1] * s + b[1] * t, p[2] + a[2] * s + b[2] * t]);
  const SKIN = [0.92, 0.72, 0.6], GLOVE = [0.09, 0.09, 0.11], BOOT = [0.14, 0.14, 0.16], SOLE = [0.04, 0.04, 0.05], POLE = [0.13, 0.13, 0.14], GRIP = [0.72, 0.72, 0.75];
  const SKI = [0.92, 0.92, 0.94], SKI_BASE = [0.04, 0.04, 0.05], PLATE = [0.15, 0.15, 0.17];
  const RIFLE = [0.07, 0.07, 0.08], STOCK = [0.42, 0.25, 0.12], BIB = [0.97, 0.97, 0.97], NUM = [0.07, 0.07, 0.1], LENS = [0.95, 0.5, 0.1], STRAP = [0.1, 0.1, 0.12];

  // joints in the body frame (x forward, y up, z right) for a pose state
  // st: { mode: 'skate'|'v1'|'tuck'|'glide'|'stand'|'prone'|'shoot'|'cheer'|'bent', ph (stroke phase 0..1), leg (+1 right push / -1 left),
  //       lean, effort, k (blend to the next pose), aim: [yaw, pitch] for shooting }
  function skate(o, J) {
    const p = o.ph, leg = o.leg || 1, climb = o.mode === 'v1' ? 1 : 0;
    const eff = G.clamp(o.effort == null ? 0.7 : o.effort, 0, 1.4);
    // the push leg extends out to the side and back during 0..0.6, recovers 0.6..1
    const ext = p < 0.6 ? Math.sin((p / 0.6) * Math.PI * 0.5) : 1 - G.smooth((p - 0.6) / 0.4);
    const lift = p > 0.6 ? Math.sin(((p - 0.6) / 0.4) * Math.PI) * 0.12 : 0;
    const shift = (0.5 - Math.abs(p - 0.3)) * 0.22 * leg * -1 * (0.6 + 0.4 * eff);
    const crouch = 0.12 + 0.07 * eff + climb * 0.06 + (p < 0.3 ? Math.sin(p / 0.3 * Math.PI) * 0.06 : 0);
    const pelvis = [-0.05 - climb * 0.05, 0.98 - crouch, shift];
    const lean = (22 + 14 * eff + climb * 10 + (p < 0.35 ? Math.sin(p / 0.35 * Math.PI) * 14 : 0)) * Math.PI / 180;
    for (const sd of [-1, 1]) {
      const k = sd < 0 ? 'l' : 'r';
      const pushing = sd === leg;
      const hip = [pelvis[0], pelvis[1], pelvis[2] + sd * 0.11];
      let foot;
      if (pushing) foot = [-0.08 - ext * (0.32 - climb * 0.12), 0.08 + lift, sd * (0.13 + ext * (0.42 - climb * 0.1))];
      else foot = [0.06, 0.08, sd * 0.1 + shift * 0.9];
      const L = Math.hypot(hip[0] - foot[0], hip[1] - foot[1], hip[2] - foot[2]);
      const bend = Math.sqrt(Math.max(0, 0.47 * 0.47 - (L / 2) * (L / 2)));
      const mid = V3.lerp([], hip, foot, 0.5);
      const knee = [mid[0] + bend * 0.95, mid[1] + bend * 0.2, mid[2]];
      J[k + 'hip'] = hip; J[k + 'knee'] = knee; J[k + 'foot'] = foot;
      // the ski: points out in the V (the pushing ski further), tip lifted on the recovery
      const yaw = sd * ((pushing ? 16 + ext * 6 : 10) + climb * 8) * Math.PI / 180;
      J[k + 'ski'] = [Math.cos(yaw), pushing ? lift * 0.6 : 0, Math.sin(yaw)];
    }
    const chest = [pelvis[0] + Math.sin(lean) * 0.52, pelvis[1] + Math.cos(lean) * 0.52, pelvis[2] * 0.6];
    J.pelvis = pelvis; J.chest = chest;
    J.head = [chest[0] + Math.sin(lean - 0.5) * 0.24, chest[1] + Math.cos(lean - 0.5) * 0.24, chest[2]];
    // double poling: hands high in front at the plant (p = 0), pushed back past the hips by p = 0.38, then swing up
    let hx, hy;
    if (p < 0.38) { const u = G.smooth(p / 0.38); hx = lerp(0.42, -0.42, u); hy = lerp(1.35 - crouch, 0.72, u); }
    else { const u = G.smooth((p - 0.38) / 0.62); hx = lerp(-0.42, 0.42, u); hy = lerp(0.72, 1.35 - crouch, u) + Math.sin(u * Math.PI) * 0.12; }
    for (const sd of [-1, 1]) {
      const k = sd < 0 ? 'l' : 'r';
      const sh = [chest[0] - 0.02, chest[1] - 0.04, chest[2] + sd * 0.2];
      const hand = [hx + pelvis[0] + 0.1, hy, sd * (0.28 + (p < 0.38 ? 0.04 : 0.1))];
      const mid = V3.lerp([], sh, hand, 0.5);
      J[k + 'sh'] = sh; J[k + 'hand'] = hand; J[k + 'elb'] = [mid[0] - 0.06, mid[1] - 0.04, mid[2] + sd * 0.1];
      // the pole: planted at the start of the push, its tip stays (in world terms it moves back with the skier)
      let tip;
      if (p < 0.38) tip = [lerp(0.15, -0.75, p / 0.38), 0.02, sd * 0.38];
      else { const u = (p - 0.38) / 0.62; tip = [lerp(-0.95, 0.0, u), 0.25 + Math.sin(u * Math.PI) * 0.35, sd * 0.4]; }
      J[k + 'tip'] = tip;
    }
    J.rifle = 'back';
  }
  function still(o, J, kind) {
    const tuck = kind === 'tuck', bent = kind === 'bent', cheer = kind === 'cheer';
    const crouch = tuck ? 0.42 : bent ? 0.18 : 0.06;
    const pelvis = [tuck ? -0.18 : -0.06, 0.98 - crouch, 0];
    const lean = (tuck ? 72 : bent ? 55 : cheer ? 2 : 10) * Math.PI / 180;
    for (const sd of [-1, 1]) {
      const k = sd < 0 ? 'l' : 'r';
      const hip = [pelvis[0], pelvis[1], sd * 0.11];
      const foot = [tuck ? 0.08 : 0.02, 0.08, sd * (tuck ? 0.14 : 0.13)];
      const L = Math.hypot(hip[0] - foot[0], hip[1] - foot[1]);
      const bend = Math.sqrt(Math.max(0, 0.47 * 0.47 - (L / 2) * (L / 2)));
      const mid = V3.lerp([], hip, foot, 0.5);
      J[k + 'hip'] = hip; J[k + 'knee'] = [mid[0] + bend, mid[1] + bend * 0.15, mid[2]]; J[k + 'foot'] = foot;
      J[k + 'ski'] = [1, 0, sd * (o.splay || 0)];
    }
    const chest = [pelvis[0] + Math.sin(lean) * 0.52, pelvis[1] + Math.cos(lean) * 0.52, 0];
    J.pelvis = pelvis; J.chest = chest;
    J.head = [chest[0] + Math.sin(lean - (tuck ? 1.1 : 0.3)) * 0.24, chest[1] + Math.cos(lean - (tuck ? 1.1 : 0.3)) * 0.24, 0];
    for (const sd of [-1, 1]) {
      const k = sd < 0 ? 'l' : 'r';
      const sh = [chest[0] - 0.02, chest[1] - 0.04, sd * 0.2];
      let hand, tip;
      if (tuck) { hand = [chest[0] + 0.28, chest[1] - 0.3, sd * 0.18]; tip = [hand[0] - 1.5, hand[1] + 0.35, sd * 0.3]; }
      else if (cheer) { const w = Math.sin((o.t || 0) * 7 + sd) * 0.08; hand = [chest[0] + 0.1, chest[1] + 0.62 + w, sd * 0.42]; tip = [hand[0] - 0.4, hand[1] + 1.2, sd * 0.7]; }
      else if (bent) { hand = [chest[0] + 0.32, 0.95, sd * 0.26]; tip = [hand[0] + 0.25, 0.02, sd * 0.34]; }
      else { hand = [pelvis[0] + 0.12, 0.88, sd * 0.32]; tip = [hand[0] - 0.55, 0.05, sd * 0.42]; }
      const mid = V3.lerp([], sh, hand, 0.5);
      J[k + 'sh'] = sh; J[k + 'hand'] = hand; J[k + 'elb'] = [mid[0] - (tuck ? -0.1 : 0.05), mid[1] - 0.05, mid[2] + sd * 0.08]; J[k + 'tip'] = tip;
    }
    J.rifle = 'back';
  }
  // prone: lying on the mat towards +x, rifle at the shoulder; standing: side-on, rifle at the shoulder
  function shoot(o, J, prone) {
    const ay = (o.aim ? o.aim[1] : 0), az = (o.aim ? o.aim[0] : 0);
    if (prone) {
      const y = 0.12;
      J.pelvis = [-0.55, y + 0.06, 0.04]; J.chest = [0.0, y + 0.16, 0.0]; J.head = [0.24, y + 0.3, -0.05];
      for (const sd of [-1, 1]) {
        const k = sd < 0 ? 'l' : 'r';
        J[k + 'hip'] = [-0.55, y + 0.05, sd * 0.12]; J[k + 'knee'] = [-1.0, y, sd * (0.22 + (sd > 0 ? 0.08 : 0))]; J[k + 'foot'] = [-1.42, y + 0.05, sd * 0.3];
        J[k + 'ski'] = [-0.2, 0.05, sd * 0.98];
        J[k + 'sh'] = [-0.02, y + 0.2, sd * 0.2];
      }
      J.lelb = [0.3, 0.06, -0.08]; J.lhand = [0.52, 0.22, -0.02];
      J.relb = [0.05, 0.05, 0.3]; J.rhand = [0.2, 0.25, 0.05];
      // the poles lie beside the mat
      J.ltip = [-0.85, 0.035, 0.52]; J.rtip = [-0.8, 0.035, 0.6]; J.poleDir = [1, 0, 0];
      J.rifle = 'aim'; J.rifleA = [0.0, 0.28, 0.04]; J.rifleB = [1.05 + az * 0, 0.31 + ay, 0.0 + az];
    } else {
      // side-on (the body faces +z, its left side to the targets): the hips towards the targets and the shoulders
      // back over the rear foot, the left elbow on the hip under the rifle, the skis across the lane
      J.pelvis = [0.05, 0.99, 0]; J.chest = [-0.05, 1.5, 0]; J.head = [-0.02, 1.72, 0.055];
      for (const sd of [-1, 1]) {
        const k = sd < 0 ? 'l' : 'r';
        J[k + 'hip'] = [0.05 - sd * 0.11, 0.97, 0]; J[k + 'knee'] = [0.02 - sd * 0.19, 0.525, 0.04]; J[k + 'foot'] = [-sd * 0.24, 0.08, 0];
        J[k + 'ski'] = [0, 0, 1];
      }
      J.lsh = [0.14, 1.47, 0]; J.rsh = [-0.24, 1.47, 0];
      J.lelb = [0.16, 1.14, 0.1]; J.lhand = [0.26, 1.435, 0.09];
      J.relb = [-0.22, 1.3, 0.3]; J.rhand = [-0.02, 1.44, 0.1];
      J.ltip = [-0.52, 0.035, -0.7]; J.rtip = [-0.6, 0.035, -0.66]; J.poleDir = [0, 0, 1];
      J.rifle = 'aim'; J.rifleA = [-0.2, 1.49, 0.09]; J.rifleB = [0.85, 1.52 + ay, 0.09 + az];
    }
  }
  BI.poseJoints = function (o) {
    const J = {};
    if (o.mode === 'skate' || o.mode === 'v1') skate(o, J);
    else if (o.mode === 'prone') shoot(o, J, true);
    else if (o.mode === 'standing') shoot(o, J, false);
    else still(o, J, o.mode);
    return J;
  };
  // blend two joint sets (k = 0..1)
  BI.blendJoints = function (A, B, k) {
    if (k <= 0) return A; if (k >= 1) return B;
    const J = {};
    for (const key in A) { const a = A[key], b = B[key]; J[key] = Array.isArray(a) && Array.isArray(b) ? V3.lerp([], a, b, k) : b === undefined ? a : k < 0.5 ? a : b; }
    for (const key in B) if (!(key in A)) J[key] = B[key];
    return J;
  };

  // write an athlete into the buffer, sculpted with the figure kit (figure.js): a tight racing suit in the nation's
  // three colours, the bib with the start number, hat and glasses, gloves, boots, skating skis, poles, the rifle.
  // place = { x, y, z, hx, hz, grade, roll }, look = { suit: [3 colours], hat, ski, num },
  // detail: 2 = close-up, 1 = normal, 0 = far away
  const SKI_PROF = [[0, 0.02, 0.005, 0.006], [0.1, 0.022, 0, 0.008], [0.72, 0.022, 0, 0.01], [1.05, 0.022, 0, 0.01], [1.5, 0.022, 0, 0.007], [1.7, 0.021, 0.01, 0.005], [1.8, 0.018, 0.032, 0.004], [1.87, 0.012, 0.06, 0.004]];
  function rifle(D, a, b, up, lod) {
    const d = V3.sub([], b, a), L = V3.len(d) || 1e-3;
    V3.scale(d, d, 1 / L);
    let r = V3.cross([], d, up); if (V3.len(r) < 1e-3) r = [0, 0, 1]; V3.norm(r, r);
    const u2 = V3.cross([], r, d);
    // the stock: a deep butt, the grip, the fore-end; then the action and the barrel
    F.plank(D, a, d, u2, r, [[0, 0.016, -0.032, 0.05], [0.1 * L, 0.016, -0.026, 0.04], [0.27 * L, 0.014, -0.012, 0.022], [0.36 * L, 0.018, -0.012, 0.03], [0.6 * L, 0.016, -0.008, 0.02], [0.66 * L, 0.012, -0.004, 0.012]], STOCK, 0.35);
    F.tube(D, off(a, d, 0.24 * L, u2, 0.014), off(a, d, L, u2, 0.014), 0.014, 0.009, 6, RIFLE, 0.7);
    if (lod === 2) {
      // the sights, the magazine and the spare ones in the stock
      F.box(D, off(a, d, 0.34 * L, u2, 0.04), r, u2, d, 0.007, 0.014, 0.012, RIFLE, 0.5);
      F.box(D, off(a, d, 0.985 * L, u2, 0.036), r, u2, d, 0.009, 0.014, 0.012, RIFLE, 0.5);
      F.box(D, off(a, d, 0.43 * L, u2, -0.05), r, u2, d, 0.011, 0.022, 0.03, RIFLE, 0.5);
    }
  }
  BI.drawSkier = function (D, J, place, look, detail) {
    const hx = place.hx, hz = place.hz, rx = -hz, rz = hx;
    const g = (place.grade || 0) * BI.VEX, roll = place.roll || 0;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const W = (p) => {
      // local -> world (slope: feet follow the ground; roll leans the body into the turn)
      const y = p[1], z = p[2] * cr - y * sr * 0.6, yy = y * cr + p[2] * sr * 0.6;
      return [place.x + hx * p[0] + rx * z, place.y + yy + p[0] * g, place.z + hz * p[0] + rz * z];
    };
    const dir = (v) => [hx * v[0] + rx * v[2], v[1] + v[0] * g, hz * v[0] + rz * v[2]];
    const side = [rx, 0, rz];
    const C = look.suit, C0 = C[0], C1 = C[1], C2 = C[2];
    const lod = detail == null ? 2 : detail;
    const aim = J.rifle === 'aim';
    F.lod = lod;
    // skis, bindings and boots
    for (const k of ['l', 'r']) {
      const d = V3.norm([], dir(J[k + 'ski'])), fw = W(J[k + 'foot']);
      let r = V3.cross([], d, UP); if (V3.len(r) < 1e-3) r = [side[0], side[1], side[2]]; V3.norm(r, r);
      const u2 = V3.cross([], r, d);
      const sole = V3.madd([], fw, u2, -0.045);
      const tc = look.ski || C0;
      F.plank(D, off(sole, d, -0.85, u2, -0.012), d, u2, r, SKI_PROF, SKI, 0.6, (i, j) => (j === 2 ? SKI_BASE : j === 0 && (i >= 4 || i === 0) ? tc : j === 0 && i === 2 ? PLATE : null));
      if (lod === 2) F.box(D, off(sole, d, 0.17, u2, 0.006), r, u2, d, 0.026, 0.008, 0.03, PLATE, 0.5);
      F.shoe(D, sole, d, u2, r, BOOT, 0.4, { len: 0.29, w: 0.047, h: 0.08, back: 0.105, soleCol: SOLE });
    }
    // legs: the knee's hinge gives each leg its own side; a stripe down the outside
    const pel = W(J.pelvis), ch = W(J.chest), hd = W(J.head);
    for (const k of ['l', 'r']) {
      const hip = W(J[k + 'hip']), knee = W(J[k + 'knee']), foot = W(J[k + 'foot']);
      const n = V3.cross([], V3.sub([], foot, knee), V3.sub([], knee, hip)), nl = V3.len(n), w = Math.min(1, nl / 0.04) / (nl || 1);
      const hint = [side[0] * 0.35 + n[0] * w, side[1] * 0.35 + n[1] * w, side[2] * 0.35 + n[2] * w];
      const a0 = k === 'l' ? 0.5 : 0;
      // (not over the joints, and not where the thigh meets the hips: overlapping parts keep one colour)
      const on = (a) => Math.abs(((a - a0 + 1.5) % 1) - 0.5) < 0.09;
      F.leg(D, V3.lerp([], pel, hip, 0.8), knee, foot, hint, 'tight', C0, 0.35, {
        thigh: { paint: (i, j, a, cap) => (i > 0 && !cap && on(a) ? C1 : null) }, shin: { paint: (i, j, a, cap) => (!cap && on(a) ? C1 : null) },
      });
    }
    // the trunk: the second colour down the flanks, the third over the shoulders, the bib front and back
    const lsh = W(J.lsh), rsh = W(J.rsh);
    const shc = V3.lerp([], lsh, rsh, 0.5);
    F.torso(D, pel, shc, V3.sub([], W(J.rhip), W(J.lhip)), V3.sub([], rsh, lsh), 'tight', C0, 0.35, {
      paint: (i, j, a) => {
        const flank = Math.min(Math.abs(a), Math.abs(a - 0.5), Math.abs(a - 1)) < 0.07;
        if (i >= 6) return C2;
        if (i >= 2 && i <= 4 && !flank) return BIB;
        return flank && i > 1 ? C1 : null;
      },
      far: (i, j, a) => (i >= 2 ? C2 : Math.min(Math.abs(a), Math.abs(a - 0.5), Math.abs(a - 1)) < 0.07 ? C1 : BIB),
    });
    const T = F.TOR, ax = [T.ax[0], T.ax[1], T.ax[2]], front = [T.v[0], T.v[1], T.v[2]], tr = [T.u[0], T.u[1], T.u[2]], tl = T.len;
    if (look.num != null && lod === 2) {
      const mid = V3.madd([], pel, ax, tl * 0.44), left = V3.scale([], tr, -1);
      F.number(D, mid, left, front, ax, 0.155, 0.108, 0.12, look.num, 0.105, NUM);
      F.number(D, mid, tr, V3.scale([], front, -1), ax, 0.155, 0.1, 0.105, look.num, 0.105, NUM);
    }
    if (!aim) {
      // the rifle on the back, muzzle up, in its harness
      const a = off(pel, front, -0.15, tr, -0.1, ax, 0.02), b = off(shc, front, -0.16, tr, 0.13, ax, 0.34);
      rifle(D, a, b, V3.scale([], front, -1), lod);
      if (lod === 2) for (const sd of [-1, 1]) {
        // the harness: a strap over each shoulder
        F.start(4);
        for (const [t, f] of [[0.66, -0.122], [0.84, -0.132], [1.03, -0.06], [1.01, 0.09], [0.82, 0.138], [0.68, 0.134]]) {
          const c = off(pel, ax, tl * t, tr, sd * 0.115, front, f);
          F.ring(c[0], c[1], c[2], tr[0], tr[1], tr[2], front[0], front[1], front[2], 0.016, 0.006, 0, null, true);
        }
        F.skin(D, STRAP, 0.2, { flat: true });
      }
    }
    // the head: it looks where the skier is going (along the rifle when aiming)
    const up0 = V3.norm([], V3.sub([], hd, ch));
    let hf, hu;
    if (aim) { hf = V3.norm([], V3.sub([], W(J.rifleB), W(J.rifleA))); hu = [up0[0] * 0.4, up0[1] * 0.4 + 0.75, up0[2] * 0.4]; }
    else { hf = dir([1, 0, 0]); hu = [up0[0], up0[1] + 0.35, up0[2]]; }
    const hr = V3.norm([], V3.cross([], hf, hu));
    hu = V3.cross([], hr, hf); V3.norm(hu, hu);
    // (nod with the neck: the face follows the head's own up)
    const nod = V3.dot(up0, hf) * 0.5;
    hf = V3.norm([], [hf[0] - hu[0] * nod, hf[1] - hu[1] * nod, hf[2] - hu[2] * nod]); hu = V3.cross([], hr, hf);
    const hc = V3.lerp([], ch, hd, 0.76);
    F.head(D, hc, hu, hr, hf, { k: 1.08, skin: SKIN, neck: V3.madd([], shc, ax, 0.03), neckCol: C0, hat: { col: look.hat || C1, band: C2 }, glasses: LENS });
    // arms: the forearms in the second colour, gloves
    for (const k of ['l', 'r']) {
      const sh = k === 'l' ? lsh : rsh, el = W(J[k + 'elb']), hn = W(J[k + 'hand']);
      const a0 = k === 'l' ? 0.5 : 0;
      F.arm(D, sh, el, hn, side, 'tight', C0, 0.35, { upper: { paint: (i, j, a, cap) => (i < 1 ? C2 : !cap && Math.abs(((a - a0 + 1.5) % 1) - 0.5) < 0.09 ? C1 : null) }, foreCol: C1 });
      const fd = V3.norm([], V3.sub([], hn, el));
      let palm = V3.cross([], fd, side); if (V3.len(palm) < 0.2) palm = [front[0], front[1], front[2]];
      F.hand(D, hn, fd, V3.norm(palm, palm), GLOVE, 0.3, false);
      // poles: in the hands, or laid down beside the mat while shooting
      if (J[k + 'tip']) {
        let p0 = hn, p1 = W(J[k + 'tip']);
        if (aim) { p0 = p1; p1 = V3.add([], p0, V3.scale([], dir(J.poleDir || [1, 0, 0]), 1.5)); }
        F.tube(D, p0, p1, 0.009, 0.006, 5, POLE, 0.5);
        if (lod === 2) {
          const fr = F.frame(p0, p1, side), l = fr.len;
          const at = (t) => [p0[0] + fr.ax[0] * t, p0[1] + fr.ax[1] * t, p0[2] + fr.ax[2] * t];
          F.tube(D, at(aim ? 1.34 : -0.07), at(aim ? 1.5 : 0.09), 0.015, 0.014, 6, GRIP, 0.3);
          F.ball(D, at(aim ? 0.08 : l - 0.08), fr.u, fr.v, fr.ax, 0.04, 0.04, 0.007, 6, 2, POLE, 0.3);
        }
      }
    }
    if (aim) rifle(D, W(J.rifleA), W(J.rifleB), hu, lod);
  };

  // the hit flap: a white disc (an octagon from 3 quads) at c, radius r, facing +z
  BI.drawDisc = function (D, c, r, col) {
    const k = 0.4142 * r, z = c[2];
    D.quad([c[0] - r, c[1] - k, z], [c[0] + r, c[1] - k, z], [c[0] + r, c[1] + k, z], [c[0] - r, c[1] + k, z], [0, 0, 1], col);
    D.quad([c[0] - r, c[1] + k, z], [c[0] + r, c[1] + k, z], [c[0] + k, c[1] + r, z], [c[0] - k, c[1] + r, z], [0, 0, 1], col);
    D.quad([c[0] - k, c[1] - r, z], [c[0] + k, c[1] - r, z], [c[0] + r, c[1] - k, z], [c[0] - r, c[1] - k, z], [0, 0, 1], col);
  };
  // a flag on a pole top p, streaming with the wind (w: m/s along +x), t time, size w x h, colour stripes
  BI.drawFlag = function (D, p, wx, t, fw, fh, cols, seed) {
    const n = 5, sp = Math.min(1, Math.abs(wx) / 4.5), dirx = wx >= 0 ? 1 : -1;
    const droop = 1 - sp;
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const wave = Math.sin(t * (5 + sp * 7) - u * 5 + seed) * 0.12 * u * (0.3 + sp) * fw;
      const x = p[0] + dirx * u * fw * (0.25 + 0.75 * sp), y = p[1] - u * fw * droop * 0.85, z = p[2] + wave;
      const row = [[x, y, z], [x, y - fh, z + wave * 0.3]];
      if (prev) {
        const c = cols[Math.min(cols.length - 1, Math.floor((i - 1) / n * cols.length))];
        D.quad(prev[0], row[0], row[1], prev[1], [0, 0.2, 1], c);
      }
      prev = row;
    }
  };

  // the elk: body, legs (walk cycle), neck, head with a long muzzle, palmate antlers
  BI.drawElk = function (D, place, st) {
    const hx = place.hx, hz = place.hz, rx = -hz, rz = hx;
    const W = (p) => [place.x + hx * p[0] + rx * p[2], place.y + p[1], place.z + hz * p[0] + rz * p[2]];
    const side = [rx, 0, rz];
    const BR = [0.17, 0.11, 0.075, 0], BRD = [0.09, 0.06, 0.045, 0], LEG = [0.36, 0.3, 0.25, 0], ANT = [0.66, 0.6, 0.5, 0], NOSE = [0.12, 0.08, 0.06, 0];
    const w = st.walk || 0, t = st.t || 0;
    const fwd0 = [hx, 0, hz];
    // the body: deep chest, a hump over the shoulders, a lighter belly, short tail
    D.frustum(W([-1.05, 1.62, 0]), W([0.75, 1.78, 0]), 0.33, 0.38, 0.38, 0.5, BR, [0, 1, 0]);
    D.frustum(W([0.35, 1.95, 0]), W([0.95, 2.18, 0]), 0.26, 0.2, 0.22, 0.14, BRD, [0, 1, 0]);
    for (const [fx, sd, ph] of [[0.62, -1, 0], [0.62, 1, Math.PI], [-0.85, -1, Math.PI], [-0.85, 1, 0]]) {
      const sw = Math.sin(t * 4.5 + ph) * 0.28 * w;
      const top = W([fx, 1.45, sd * 0.2]), knee = W([fx + sw * 0.45 + (fx < 0 ? -0.08 : 0.04), 0.78, sd * 0.22]), hoof = W([fx + sw, 0.06, sd * 0.22]);
      D.frustum(top, knee, 0.085, 0.11, 0.05, 0.06, BRD, fwd0);
      D.frustum(knee, hoof, 0.045, 0.05, 0.035, 0.045, LEG, fwd0);
    }
    const look = st.look || 0;
    const nb = W([0.85, 1.95, 0]);
    const hp = W([1.45, 2.15 + Math.sin(t * 0.7) * 0.03, Math.sin(look) * 0.45]);
    D.frustum(nb, hp, 0.22, 0.28, 0.14, 0.17, BRD, side);
    const fwd = V3.norm([], [hx * Math.cos(look) + rx * Math.sin(look), -0.62, hz * Math.cos(look) + rz * Math.sin(look)]);
    const muz = V3.madd([], hp, fwd, 0.7);
    D.frustum(hp, muz, 0.13, 0.15, 0.09, 0.12, BR, side);
    D.box(muz, side, [0, 1, 0], fwd, 0.08, 0.07, 0.05, NOSE);
    // the bell under the throat
    const bell = V3.madd([], hp, [0, -1, 0], 0.38);
    D.seg(V3.madd([], hp, [0, -1, 0], 0.12), bell, 0.03, 0.05, BRD, side);
    // ears and palmate antlers
    for (const sd of [-1, 1]) {
      const ear = V3.madd([], hp, side, sd * 0.13); ear[1] += 0.1;
      D.seg(ear, V3.madd([], V3.madd([], ear, side, sd * 0.14), [0, 1, 0], 0.08), 0.025, 0.04, BR, fwd);
      const base = V3.madd([], hp, side, sd * 0.1); base[1] += 0.16;
      const palm = V3.madd([], base, side, sd * 0.5); palm[1] += 0.28;
      D.seg(base, palm, 0.028, 0.028, ANT, fwd);
      D.box(V3.madd([], palm, side, sd * 0.12), V3.norm([], [side[0] * sd, 0.35, side[2] * sd]), fwd, [0, 1, 0], 0.34, 0.2, 0.022, ANT);
      for (let i = 0; i < 4; i++) { const tip = V3.madd([], V3.madd([], palm, side, sd * (0.05 + i * 0.1)), fwd, -0.12); tip[1] += 0.18; D.seg(V3.madd([], palm, side, sd * (0.05 + i * 0.1)), tip, 0.015, 0.015, ANT, fwd); }
    }
  };
})();
