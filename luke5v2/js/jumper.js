'use strict';
/* JUMPER — the athlete: an articulated low-poly model (helmet + visor, suit with stripes, bib, gloves, boots, skis with
   bent tips) posed by forward kinematics from the jump state, plus a Verlet rag doll for crashes (skis release and
   tumble on their own). Written into one dynamic vertex buffer per frame (~500 vertices).
   Body frame: origin at the bindings (the physics point), x along the skis, y up from the skis, z to the right. */
(function () {
  const G = window.G;
  const V3 = G.v3;
  const D2R = Math.PI / 180;

  // segment lengths (m)
  const SEG = { shin: 0.47, thigh: 0.46, torso: 0.56, neck: 0.12, head: 0.13, uarm: 0.31, farm: 0.3, hip: 0.13, sh: 0.2, ski: 2.5, skiFront: 1.43 };
  G.JSEG = SEG;

  const lerp = (a, b, t) => a + (b - a) * t;
  // pose parameters (degrees): ankle (shin lean forward from ski-normal), knee (bend), hip (bend: torso relative to
  // thigh), torsoX (extra), head (pitch), sh (shoulder: arm angle from the torso, + = forward), elb (bend), spread
  // (arms out sideways), vee (half angle of the V), tele (telemark split, m), skiGap (lateral half gap, m), roll
  const POSES = {
    sit: { ankle: 20, knee: 100, hip: 95, head: 10, sh: 35, elb: 40, spread: 12, vee: 0, tele: 0, skiGap: 0.12, roll: 0 },
    tuck: { ankle: 42, knee: 118, hip: 152, head: -55, sh: -12, elb: 5, spread: 6, vee: 0, tele: 0, skiGap: 0.12, roll: 0 },
    stand: { ankle: 12, knee: 18, hip: 15, head: 0, sh: 8, elb: 15, spread: 12, vee: 0, tele: 0, skiGap: 0.13, roll: 0 },
    extend: { ankle: 30, knee: 22, hip: 70, head: -40, sh: 25, elb: 10, spread: 10, vee: 2, tele: 0, skiGap: 0.12, roll: 0 },
    fly: { ankle: 62, knee: 6, hip: 8, head: -70, sh: -6, elb: 3, spread: 15, vee: 17, tele: 0, skiGap: 0.1, roll: 0 },
    prep: { ankle: 35, knee: 30, hip: 30, head: -25, sh: 40, elb: 10, spread: 70, vee: 2, tele: 0.15, skiGap: 0.13, roll: 0 },
    tele: { ankle: 25, knee: 75, hip: 35, head: -10, sh: 30, elb: 10, spread: 78, vee: 0, tele: 0.55, skiGap: 0.13, roll: 0 },
    two: { ankle: 40, knee: 95, hip: 70, head: -20, sh: 35, elb: 20, spread: 60, vee: 0, tele: 0, skiGap: 0.16, roll: 0 },
    hand: { ankle: 45, knee: 115, hip: 95, head: -15, sh: 70, elb: 10, spread: 50, vee: 0, tele: 0, skiGap: 0.18, roll: 0 },
    cheer: { ankle: 10, knee: 12, hip: 8, head: 10, sh: 160, elb: 25, spread: 35, vee: 0, tele: 0, skiGap: 0.14, roll: 0 },
    wave: { ankle: 8, knee: 10, hip: 6, head: 5, sh: 40, elb: 30, spread: 20, vee: 0, tele: 0, skiGap: 0.15, roll: 0 },
  };
  G.JPOSES = POSES;
  G.mixPose = (a, b, t, out) => { out = out || {}; for (const k in a) out[k] = lerp(a[k], b[k] == null ? a[k] : b[k], t); return out; };

  // ---------- the model ----------
  class Jumper {
    constructor(look) {
      look = look || {};
      this.look = Object.assign({ suit: [0.78, 0.08, 0.12], suit2: [0.95, 0.95, 0.97], suit3: [0.1, 0.2, 0.55], helmet: [0.95, 0.95, 0.97], ski: [0.95, 0.95, 0.95], skiTip: [0.8, 0.1, 0.12], bib: [0.97, 0.97, 0.97] }, look);
      this.mb = new G.MeshBuilder('world', { cap: 1024 });
      this.parts = [];
      this.J = {};            // joints in body frame
      this.W = {};            // joints in world space
      this.rag = null;
      this.mesh = null;
    }
    // joints in the body frame from a pose; telemark: + = left foot forward
    solve(P) {
      const J = this.J;
      const dirAt = (deg) => [Math.sin(deg * D2R), Math.cos(deg * D2R)];   // angle from the ski normal towards +x
      for (const side of [-1, 1]) {
        const k = side < 0 ? 'l' : 'r';
        const fx = (side < 0 ? 1 : -1) * P.tele * 0.5;
        const foot = [fx, 0.06, side * P.skiGap];
        // telemark: front leg more upright, back leg knee down
        const front = P.tele > 0.05 ? (side < 0 ? 1 : -1) : 0;
        const ank = P.ankle + front * -12 * Math.min(1, P.tele / 0.4);
        const kn = P.knee + front * -20 * Math.min(1, P.tele / 0.4);
        const sd = dirAt(ank), td = dirAt(ank - kn);
        const ankle = [foot[0], foot[1] + 0.08, foot[2]];
        const knee = [ankle[0] + sd[0] * SEG.shin, ankle[1] + sd[1] * SEG.shin, ankle[2]];
        const hipj = [knee[0] + td[0] * SEG.thigh, knee[1] + td[1] * SEG.thigh, side * SEG.hip];
        J[k + 'foot'] = foot; J[k + 'ankle'] = ankle; J[k + 'knee'] = knee; J[k + 'hip'] = hipj;
      }
      const pel = V3.lerp([], J.lhip, J.rhip, 0.5); pel[2] = 0;
      const thighDeg = (P.ankle - P.knee);
      const tor = dirAt(thighDeg + P.hip);
      const chest = [pel[0] + tor[0] * SEG.torso, pel[1] + tor[1] * SEG.torso, 0];
      const hd = dirAt(thighDeg + P.hip + P.head);
      const neck = [chest[0] + tor[0] * SEG.neck, chest[1] + tor[1] * SEG.neck, 0];
      const head = [neck[0] + hd[0] * SEG.head * 0.9, neck[1] + hd[1] * SEG.head * 0.9, 0];
      J.pel = pel; J.chest = chest; J.neck = neck; J.head = head; J.torDeg = thighDeg + P.hip; J.headDeg = thighDeg + P.hip + P.head;
      for (const side of [-1, 1]) {
        const k = side < 0 ? 'l' : 'r';
        const sh = [chest[0] - tor[0] * 0.05, chest[1] - tor[1] * 0.05, side * SEG.sh];
        // the arm: angle from the torso axis (+ = forward/up), spread out sideways
        const a = (J.torDeg + 180 - P.sh) * D2R, sp = P.spread * D2R;
        const ad = [Math.sin(a) * Math.cos(sp), Math.cos(a) * Math.cos(sp), side * Math.sin(sp)];
        const elbow = V3.madd([], sh, ad, SEG.uarm);
        const b = a + P.elb * D2R * (P.sh > 90 ? -1 : 1);
        const fd = [Math.sin(b) * Math.cos(sp * 0.7), Math.cos(b) * Math.cos(sp * 0.7), side * Math.sin(sp * 0.7)];
        const hand = V3.madd([], elbow, fd, SEG.farm);
        J[k + 'sh'] = sh; J[k + 'elb'] = elbow; J[k + 'hand'] = hand;
      }
      J.vee = P.vee; J.roll = P.roll || 0; J.tele = P.tele;
      return J;
    }
    // world transform of the body frame: feet point p, ski pitch th (deg), yaw (deg, around y), roll (deg)
    place(p, th, yaw, roll) {
      const c = Math.cos(th * D2R), s = Math.sin(th * D2R);
      let fwd = [c, s, 0], up = [-s, c, 0], right = [0, 0, 1];
      if (yaw) { const cy = Math.cos(yaw * D2R), sy = Math.sin(yaw * D2R); fwd = [fwd[0] * cy, fwd[1], fwd[0] * -sy + fwd[2]]; fwd = V3.norm(fwd, fwd); right = V3.norm([], V3.cross([], fwd, up)); up = V3.cross([], right, fwd); }
      if (roll) { const cr = Math.cos(roll * D2R), sr = Math.sin(roll * D2R); const u2 = V3.add([], V3.scale([], up, cr), V3.scale([], right, sr)); right = V3.norm([], V3.cross([], fwd, u2)); up = u2; }
      this.F = { p, fwd, up, right };
      return this.F;
    }
    toWorld(q, out) {
      const F = this.F;
      out = out || [0, 0, 0];
      out[0] = F.p[0] + F.fwd[0] * q[0] + F.up[0] * q[1] + F.right[0] * q[2];
      out[1] = F.p[1] + F.fwd[1] * q[0] + F.up[1] * q[1] + F.right[1] * q[2];
      out[2] = F.p[2] + F.fwd[2] * q[0] + F.up[2] * q[1] + F.right[2] * q[2];
      return out;
    }
    // world joints (+ skis) from the solved body-frame joints
    worldJoints() {
      const J = this.J, W = this.W;
      for (const k in J) if (Array.isArray(J[k])) W[k] = this.toWorld(J[k], W[k]);
      // skis: from the binding forward/back, yawed out by the V, tips bent up
      for (const side of [-1, 1]) {
        const k = side < 0 ? 'l' : 'r', foot = J[k + 'foot'];
        const v = J.vee * D2R * side;
        const dir = [Math.cos(v), 0, Math.sin(v)];
        const tail = [foot[0] - dir[0] * (SEG.ski - SEG.skiFront), 0.02, foot[2] - dir[2] * (SEG.ski - SEG.skiFront)];
        const tip = [foot[0] + dir[0] * SEG.skiFront, 0.02, foot[2] + dir[2] * SEG.skiFront];
        W[k + 'tail'] = this.toWorld(tail, W[k + 'tail']); W[k + 'tip'] = this.toWorld(tip, W[k + 'tip']);
        W[k + 'skiR'] = this.toWorld([-dir[2], 0, dir[0]], [0, 0, 0]); V3.sub(W[k + 'skiR'], W[k + 'skiR'], this.F.p);
      }
      W.up = this.F.up; W.fwd = this.F.fwd; W.right = this.F.right;
      return W;
    }
    // ---------- mesh ----------
    build(W, ghost) {
      const mb = this.mb, L = this.look;
      mb.chunks.length = 0; mb.newChunk(1024);
      const col = (c, gloss) => [c[0], c[1], c[2], 0];
      const gl = (g) => [g, 0, 0, 1];      // a_lig.r = gloss for the jumper shader
      // a limb: tapered box between a and b with radii ra, rb (square section), oriented by a hint vector
      const limb = (a, b, ra, rb, c, g, hint) => {
        const ax = V3.sub([], b, a), len = V3.len(ax);
        if (len < 1e-4) return;
        V3.scale(ax, ax, 1 / len);
        const h = hint || W.right;
        let az = V3.cross([], ax, h); if (V3.len(az) < 1e-3) az = V3.cross([], ax, [0, 1, 0]); V3.norm(az, az);
        const ay = V3.cross([], az, ax);
        const c0 = V3.lerp([], a, b, 0.5);
        mb.light = gl(g || 0.15);
        mb.box(c0, ax, ay, az, len / 2 + Math.min(ra, rb) * 0.4, ra, ra, col(c), { taperX: 1, taperZ: 1 });
        mb.light = null;
      };
      // a rounded segment: an 8-sided tapered tube with smooth normals (elliptic section w x d), open ends
      // (every face is a quad, so the fixed quad index pattern still fits)
      const tube = (a, b, w0, d0, w1, d1, c, g, hint, n) => {
        n = n || 8;
        const ax = V3.sub([], b, a), len = V3.len(ax);
        if (len < 1e-4) return;
        V3.scale(ax, ax, 1 / len);
        const h = hint || W.right;
        let az = V3.norm([], V3.cross([], h, ax)); if (!isFinite(az[0]) || V3.len(az) < 0.5) az = V3.norm([], V3.cross([], [0, 1, 0], ax));
        const ay = V3.cross([], ax, az);
        mb.light = gl(g || 0.2);
        // extend a little past both joints so neighbours overlap (no gaps at the elbows and knees)
        const A = V3.madd([], a, ax, -Math.min(w0, d0) * 0.5), B = V3.madd([], b, ax, Math.min(w1, d1) * 0.35);
        const ring = (P, w, d, k) => { const ca = Math.cos(k / n * Math.PI * 2), sa = Math.sin(k / n * Math.PI * 2); return [P[0] + az[0] * ca * w + ay[0] * sa * d, P[1] + az[1] * ca * w + ay[1] * sa * d, P[2] + az[2] * ca * w + ay[2] * sa * d, az[0] * ca / w + ay[0] * sa / d, az[1] * ca / w + ay[1] * sa / d, az[2] * ca / w + ay[2] * sa / d]; };
        const C = col(c);
        mb.need(n * 4);
        for (let k = 0; k < n; k++) {
          const p0 = ring(A, w0, d0, k), p1 = ring(A, w0, d0, k + 1), p2 = ring(B, w1, d1, k + 1), p3 = ring(B, w1, d1, k);
          const i0 = mb.vWorld(p0[0], p0[1], p0[2], p0[3], p0[4], p0[5], C), i1 = mb.vWorld(p1[0], p1[1], p1[2], p1[3], p1[4], p1[5], C);
          const i2 = mb.vWorld(p2[0], p2[1], p2[2], p2[3], p2[4], p2[5], C), i3 = mb.vWorld(p3[0], p3[1], p3[2], p3[3], p3[4], p3[5], C);
          mb.quadI(i0, i1, i2, i3);
        }
        mb.light = null;
      };
      // tapered torso / segments via box with taper along y: use a beam-like box where "top" = b end
      const seg = (a, b, w0, d0, w1, d1, c, g, hint) => {
        const ax = V3.sub([], b, a), len = V3.len(ax);
        if (len < 1e-4) return;
        V3.scale(ax, ax, 1 / len);
        const h = hint || W.right;
        let az = V3.norm([], V3.cross([], h, ax)); if (!isFinite(az[0])) az = [0, 0, 1];
        const ax2 = V3.cross([], ax, az);
        mb.light = gl(g || 0.2);
        mb.box(V3.lerp([], a, b, 0.5), ax2, ax, az, d0, len / 2, w0, col(c), { taperX: d1 / d0, taperZ: w1 / w0 });
        mb.light = null;
      };
      const suit = L.suit, s2 = L.suit2, s3 = L.suit3;
      // skis
      for (const k of ['l', 'r']) {
        const t0 = W[k + 'tail'], t1 = W[k + 'tip'];
        const d = V3.norm([], V3.sub([], t1, t0)), up = W.up, r = V3.norm([], V3.cross([], d, up));
        const u2 = V3.cross([], r, d);
        const len = V3.dist(t0, t1);
        mb.light = gl(0.6);
        mb.box(V3.lerp([], t0, t1, 0.47), d, u2, r, len * 0.47, 0.018, 0.058, col(L.ski));
        // bent tip
        const tipA = V3.madd([], t1, d, -0.12), tipB = V3.madd(V3.madd([], t1, d, 0.1), u2, 0.09);
        const td = V3.norm([], V3.sub([], tipB, tipA)), tu = V3.norm([], V3.cross([], r, td));
        mb.box(V3.lerp([], tipA, tipB, 0.5), td, tu, r, V3.dist(tipA, tipB) / 2, 0.018, 0.058, col(L.skiTip));
        // the binding / boot
        const foot = W[k + 'foot'], ank = W[k + 'ankle'];
        mb.light = gl(0.5);
        mb.box(V3.madd(V3.lerp([], foot, ank, 0.3), d, 0.03), d, u2, r, 0.16, 0.08, 0.06, col([0.08, 0.08, 0.1]));
        mb.light = null;
      }
      // legs: rounded, a white stripe down the outside of the thigh, boots
      for (const k of ['l', 'r']) {
        const sd = k === 'l' ? -1 : 1;
        tube(W[k + 'ankle'], W[k + 'knee'], 0.058, 0.064, 0.066, 0.072, suit, 0.25);
        tube(W[k + 'knee'], W[k + 'hip'], 0.072, 0.08, 0.088, 0.095, suit, 0.25);
        const off = V3.scale([], W.right, sd * 0.082);
        tube(V3.add([], W[k + 'knee'], off), V3.add([], W[k + 'hip'], V3.scale([], W.right, sd * 0.095)), 0.008, 0.03, 0.008, 0.034, s2, 0.3, null, 4);
      }
      // torso: wider at the shoulders, a coloured band, the bib with a number field
      const fwdT = V3.norm([], V3.sub([], W.chest, W.pel));
      const front = V3.norm([], V3.cross([], W.right, fwdT));
      tube(W.pel, W.chest, 0.15, 0.105, 0.185, 0.11, suit, 0.28, W.right, 10);
      tube(V3.madd([], W.pel, fwdT, 0.18), V3.madd([], W.pel, fwdT, 0.27), 0.158, 0.11, 0.165, 0.112, s3, 0.3, W.right, 10);
      tube(V3.madd([], V3.lerp([], W.pel, W.chest, 0.4), front, 0.07), V3.madd([], V3.lerp([], W.pel, W.chest, 0.88), front, 0.074), 0.11, 0.045, 0.12, 0.045, L.bib, 0.1, W.right, 6);
      // arms + gloves
      for (const k of ['l', 'r']) {
        tube(W[k + 'sh'], W[k + 'elb'], 0.047, 0.047, 0.041, 0.041, suit, 0.25, front);
        tube(W[k + 'elb'], W[k + 'hand'], 0.04, 0.04, 0.034, 0.034, suit, 0.25, front);
        const hd = V3.norm([], V3.sub([], W[k + 'hand'], W[k + 'elb']));
        tube(W[k + 'hand'], V3.madd([], W[k + 'hand'], hd, 0.11), 0.042, 0.024, 0.03, 0.018, [0.06, 0.06, 0.08], 0.3, front, 6);
      }
      // neck, a round helmet (three bands), the visor
      const hdir = V3.norm([], V3.sub([], W.head, W.neck));
      tube(W.chest, W.neck, 0.05, 0.05, 0.045, 0.045, suit, 0.2);
      const hc = V3.madd([], W.head, hdir, 0.03);
      tube(V3.madd([], hc, hdir, -0.11), V3.madd([], hc, hdir, -0.03), 0.07, 0.075, 0.11, 0.12, L.helmet, 0.9, W.right, 10);
      tube(V3.madd([], hc, hdir, -0.03), V3.madd([], hc, hdir, 0.06), 0.11, 0.12, 0.1, 0.11, L.helmet, 0.9, W.right, 10);
      tube(V3.madd([], hc, hdir, 0.06), V3.madd([], hc, hdir, 0.13), 0.1, 0.11, 0.035, 0.04, L.suit3 || L.helmet, 0.9, W.right, 10);
      const hf = V3.norm([], V3.cross([], W.right, hdir));
      tube(V3.madd(V3.madd([], hc, hf, 0.085), hdir, -0.035), V3.madd(V3.madd([], hc, hf, 0.09), hdir, 0.035), 0.09, 0.035, 0.085, 0.03, [0.04, 0.05, 0.09], 1.0, W.right, 6);
      return mb;
    }
    // every part is made of box faces (quads), so one fixed quad index pattern serves any pose
    upload() {
      const c = this.mb.chunks[0], S = G.LAYOUT.world.stride;
      if (!this.mesh) this.mesh = G.gl3d.mesh({ layout: 'world', chunks: [{ buf: new ArrayBuffer(2000 * S), idx: makeIdx(2000) }] }, true);
      const n = Math.min(c.n, 2000);
      G.gl3d.updateMesh(this.mesh, new Uint8Array(c.buf, 0, n * S));
      this.count = (n >> 2) * 6;
    }
    draw() { if (this.mesh && this.count) G.gl3d.draw(this.mesh, null, this.count); }

    // ---------- rag doll ----------
    startRag(W, vel, spin, seed) {
      const names = ['pel', 'chest', 'head', 'lsh', 'rsh', 'lhand', 'rhand', 'lhip', 'rhip', 'lknee', 'rknee', 'lfoot', 'rfoot', 'ltail', 'ltip', 'rtail', 'rtip'];
      const R = (this.rag = { names, p: [], o: [], m: [], t: 0, ski: [true, true], seed: G.RNG(seed || 7), rest: 0, settled: 0 });
      const c = W.chest;
      names.forEach((n, i) => {
        const p = (W[n] || W.pel).slice();
        R.p.push(p);
        // previous position = minus velocity (plus a spin around the chest: tumble)
        const rel = V3.sub([], p, c);
        const sp = [-rel[1] * spin, rel[0] * spin, 0];
        R.o.push([p[0] - (vel[0] + sp[0]) / 120, p[1] - (vel[1] + sp[1]) / 120, p[2] - (vel[2] + sp[2]) / 120]);
        R.m.push(n === 'pel' || n === 'chest' ? 3 : 1);
      });
      const ix = (n) => names.indexOf(n);
      const C = [];
      const add = (a, b, k) => { const ia = ix(a), ib = ix(b); C.push([ia, ib, V3.dist(R.p[ia], R.p[ib]), k == null ? 1 : k]); };
      [['pel', 'chest'], ['chest', 'head'], ['chest', 'lsh'], ['chest', 'rsh'], ['lsh', 'rsh'], ['pel', 'lsh'], ['pel', 'rsh'], ['head', 'lsh'], ['head', 'rsh'],
        ['lsh', 'lhand'], ['rsh', 'rhand'], ['pel', 'lhip'], ['pel', 'rhip'], ['lhip', 'rhip'], ['chest', 'lhip'], ['chest', 'rhip'],
        ['lhip', 'lknee'], ['rhip', 'rknee'], ['lknee', 'lfoot'], ['rknee', 'rfoot'], ['ltail', 'ltip'], ['rtail', 'rtip']].forEach(([a, b]) => add(a, b));
      // knees can't bend backwards much: a soft hip-foot limit
      add('lhip', 'lfoot', 0.25); add('rhip', 'rfoot', 0.25);
      R.C = C;
      R.bind = [[ix('lfoot'), ix('ltail'), ix('ltip')], [ix('rfoot'), ix('rtail'), ix('rtip')]];
      R.bindLen = R.bind.map(([f, t, p]) => [V3.dist(R.p[f], R.p[t]), V3.dist(R.p[f], R.p[p])]);
      return R;
    }
    // step the rag doll at 120 Hz on the hill (ground = landing profile, flat across)
    stepRag(H, dt, onImpact) {
      const R = this.rag;
      if (!R) return;
      R.t += dt;
      const g = 9.81 * dt * dt;
      for (let i = 0; i < R.p.length; i++) {
        const p = R.p[i], o = R.o[i];
        const vx = (p[0] - o[0]) * 0.999, vy = (p[1] - o[1]) * 0.999, vz = (p[2] - o[2]) * 0.999;
        o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
        p[0] += vx; p[1] += vy - g; p[2] += vz;
      }
      for (let it = 0; it < 6; it++) {
        for (const [a, b, L, k] of R.C) {
          const pa = R.p[a], pb = R.p[b];
          const dx = pb[0] - pa[0], dy = pb[1] - pa[1], dz = pb[2] - pa[2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          if (k < 1 && d < L) continue;   // limits only pull
          const diff = (d - L) / d * k, wa = R.m[b] / (R.m[a] + R.m[b]), wb = 1 - wa;
          pa[0] += dx * diff * wa; pa[1] += dy * diff * wa; pa[2] += dz * diff * wa;
          pb[0] -= dx * diff * wb; pb[1] -= dy * diff * wb; pb[2] -= dz * diff * wb;
        }
        // skis stay in the bindings until a hard knock releases them
        R.bind.forEach(([f, t, p], s) => {
          if (!R.ski[s]) return;
          for (const [q, L] of [[t, R.bindLen[s][0]], [p, R.bindLen[s][1]]]) {
            const pa = R.p[f], pb = R.p[q];
            const dx = pb[0] - pa[0], dy = pb[1] - pa[1], dz = pb[2] - pa[2];
            const d = Math.hypot(dx, dy, dz) || 1e-6, diff = (d - L) / d * 0.5;
            pa[0] += dx * diff; pa[1] += dy * diff; pa[2] += dz * diff;
            pb[0] -= dx * diff; pb[1] -= dy * diff; pb[2] -= dz * diff;
          }
        });
        // the snow
        for (let i = 0; i < R.p.length; i++) {
          const p = R.p[i], o = R.o[i];
          const gy = H.groundY(p[0]) + (i === 2 ? 0.12 : 0.05);
          if (p[1] < gy) {
            const b = H.slope(Math.max(0, p[0]));
            const nx = Math.sin(b), ny = Math.cos(b);
            const vx = p[0] - o[0], vy = p[1] - o[1], vz = p[2] - o[2];
            const vn = vx * nx + vy * ny;
            if (it === 0 && vn < -0.04 && onImpact) onImpact(p, -vn / dt, i);
            if (it === 0 && vn < -0.06 && (i === 11 || i === 12)) { const s = i === 11 ? 0 : 1; if (R.ski[s] && R.seed() < 0.75) R.ski[s] = false; }
            p[1] = gy;
            // a small bounce; skis glide, bodies drag in the snow
            const fr = i >= 13 ? 0.015 : 0.09, f = 1 - fr;
            const tx = vx - vn * nx, ty = vy - vn * ny;
            const nv = vn < 0 ? -vn * (i >= 13 ? 0.3 : 0.12) : vn;
            o[0] = p[0] - (tx * f + nv * nx); o[1] = p[1] - (ty * f + nv * ny); o[2] = p[2] - vz * f;
          }
        }
      }
      // settled?
      let ke = 0; for (let i = 0; i < R.p.length; i++) ke += Math.abs(R.p[i][0] - R.o[i][0]) + Math.abs(R.p[i][1] - R.o[i][1]);
      R.speed = ke / R.p.length / dt;
      if (R.speed < 0.6) R.settled += dt; else R.settled = 0;
    }
    ragJoints() {
      const R = this.rag, W = this.W;
      R.names.forEach((n, i) => { W[n] = R.p[i]; });
      // derived joints for the mesh
      W.neck = V3.lerp([], W.chest, W.head, 0.4);
      for (const k of ['l', 'r']) {
        W[k + 'ankle'] = V3.lerp([], W[k + 'knee'], W[k + 'foot'], 0.85);
        W[k + 'elb'] = V3.lerp([], W[k + 'sh'], W[k + 'hand'], 0.5);
        W[k + 'elb'][1] -= 0.05;
      }
      const up = V3.norm([], V3.sub([], W.chest, W.pel));
      const right = V3.norm([], V3.sub([], W.rsh, W.lsh));
      W.up = up; W.right = right; W.fwd = V3.norm([], V3.cross([], up, right));
      return W;
    }
  }
  function makeIdx(nv) {
    const idx = new Uint16Array(nv / 4 * 6);
    for (let i = 0, v = 0; i < idx.length; i += 6, v += 4) { idx[i] = v; idx[i + 1] = v + 1; idx[i + 2] = v + 2; idx[i + 3] = v; idx[i + 4] = v + 2; idx[i + 5] = v + 3; }
    return idx;
  }
  G.Jumper = Jumper;

  // ---------- pose from a jump frame ----------
  // f: replay frame [t, phase, x, y, th, tr, prep, alpha, kmh, cmd, landType, tucked, vx, vy]; o: { tPhase, outT, comp }
  const tmpPose = {};
  G.poseFor = function (f, o) {
    const ph = f[1], tr = f[5], prep = f[6], cmd = f[9], lt = f[10];
    const P = tmpPose;
    switch (ph) {
      case 0: return G.mixPose(POSES.sit, POSES.sit, 0, P);
      case 1: {
        if (!f[11]) return G.mixPose(POSES.stand, POSES.tuck, 0.25, P);
        const P1 = G.mixPose(POSES.tuck, POSES.tuck, 0, P);
        // squeezed in the transition curve
        P1.knee += (o.comp || 0) * 10; P1.ankle += (o.comp || 0) * 4;
        return P1;
      }
      case 2: {
        // explosive extension during the first ~0.25 s, then the V opens with the transition
        const ext = G.clamp((o.airT || 0) / 0.18, 0, 1);
        const base = G.mixPose(POSES.tuck, POSES.extend, G.smooth(ext), {});
        const fly = G.mixPose(POSES.fly, POSES.fly, 0, {});
        // lean: forward (low commanded angle) = flatter body over the skis, back = hips bent, sitting into the air
        const lean = G.clamp((cmd - 30) / 18, -0.6, 1);
        fly.hip += lean * 22; fly.ankle -= lean * 14; fly.knee += lean * 10; fly.head += lean * 10; fly.spread += lean * 6;
        const m = G.mixPose(base, fly, G.smooth(tr), {});
        const out = G.mixPose(m, POSES.prep, G.smooth(prep), P);
        out.roll = (o.wobble || 0);
        return out;
      }
      case 3: {
        const t = o.tPhase || 0;
        const L = lt === 1 ? POSES.tele : lt === 2 ? POSES.two : POSES.hand;
        if (t < 1.4) {
          const k = G.smooth(t / 0.12);
          const m = G.mixPose(POSES.prep, L, k, {});
          m.knee += Math.max(0, (o.comp || 0) * 18 * (1 - t / 0.4));
          return G.mixPose(m, m, 0, P);
        }
        const k = G.smooth((t - 1.4) / 1.0);
        const end = o.cheer ? POSES.cheer : POSES.wave;
        return G.mixPose(L, t > 2.4 ? end : POSES.stand, k, P);
      }
      default: return G.mixPose(POSES.stand, POSES.wave, G.smooth(((o.tPhase || 0) - 1) / 1), P);
    }
  };
})();
