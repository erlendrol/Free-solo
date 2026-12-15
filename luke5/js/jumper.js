'use strict';
/* JUMPER — the athlete: an articulated figure (helmet and goggles, a jump suit with panels, the bib and its start
   number, gloves, high boots in their bindings, long skis with bent tips) posed by forward kinematics from the jump
   state, plus a Verlet rag doll for crashes (skis release and tumble on their own). The body is sculpted with the
   figure kit (figure.js) into one dynamic vertex buffer per frame (about 6000 vertices).
   Body frame: origin at the bindings (the physics point), x along the skis, y up from the skis, z to the right. */
(function () {
  const G = window.G;
  const V3 = G.v3, F = G.Fig;
  const D2R = Math.PI / 180;
  const SKIN = [0.9, 0.7, 0.58], GLOVE = [0.07, 0.07, 0.09], BOOT = [0.1, 0.1, 0.12], SOLE = [0.03, 0.03, 0.035], LENS = [0.1, 0.14, 0.26], NUM = [0.06, 0.06, 0.08];
  const SKI_BASE = [0.03, 0.03, 0.04], SKI_EDGE = [0.16, 0.16, 0.18], SKI_PLATE = [0.12, 0.12, 0.14], BIND = [0.7, 0.7, 0.72], BIND2 = [0.5, 0.5, 0.54];
  const CUFF = [[0, 0.058, 0.066, 0.004], [0.45, 0.06, 0.066, 0.004], [0.85, 0.062, 0.066, 0.004], [1, 0.057, 0.06, 0.004]];
  // p + a * s + b * t (+ c * u)
  const off = (p, a, s, b, t, c, u) => (c ? [p[0] + a[0] * s + b[0] * t + c[0] * u, p[1] + a[1] * s + b[1] * t + c[1] * u, p[2] + a[2] * s + b[2] * t + c[2] * u] : [p[0] + a[0] * s + b[0] * t, p[1] + a[1] * s + b[1] * t, p[2] + a[2] * s + b[2] * t]);

  // segment lengths (m). The skis as today's jumpers have them: 145 % of the body height (the figure stands about
  // 1.88 m), the binding as far back as the rules allow (tip to boot toe 57 % of the ski; the toe is 0.22 m in front
  // of the binding point), so 1.77 m of ski in front of the binding and 0.95 m behind it
  const SEG = { shin: 0.47, thigh: 0.46, torso: 0.56, neck: 0.12, head: 0.13, uarm: 0.31, farm: 0.3, hip: 0.13, sh: 0.2, ski: 2.72, skiFront: 1.77 };
  G.JSEG = SEG;

  const lerp = (a, b, t) => a + (b - a) * t;
  // pose parameters (degrees): ankle (shin lean forward from ski-normal), knee (bend), hip (bend: torso relative to
  // thigh), torsoX (extra), head (pitch), sh (shoulder: arm angle from the torso, + = forward), elb (bend), spread
  // (arms out sideways), vee (half angle of the V), tele (telemark split, m), skiGap (lateral half gap at the boots,
  // m), roll. The V turns each ski about its binding, so the tails come skiGap - sin(vee) x 0.95 m from the middle: in
  // flight a V of 31 degrees as today's jumpers fly it, the legs spread so the tails stay a hand apart (no crossed skis)
  const POSES = {
    sit: { ankle: 20, knee: 100, hip: 95, head: 10, sh: 35, elb: 40, spread: 12, vee: 0, tele: 0, skiGap: 0.12, roll: 0 },
    tuck: { ankle: 42, knee: 118, hip: 152, head: -55, sh: -12, elb: 5, spread: 6, vee: 0, tele: 0, skiGap: 0.12, roll: 0 },
    stand: { ankle: 12, knee: 18, hip: 15, head: 0, sh: 8, elb: 15, spread: 12, vee: 0, tele: 0, skiGap: 0.13, roll: 0 },
    extend: { ankle: 30, knee: 22, hip: 70, head: -40, sh: 25, elb: 10, spread: 10, vee: 2, tele: 0, skiGap: 0.12, roll: 0 },
    fly: { ankle: 62, knee: 6, hip: 8, head: -70, sh: -6, elb: 3, spread: 15, vee: 15.5, tele: 0, skiGap: 0.385, roll: 0 },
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
      this.sink = new F.Sink(12000);
      this.J = {};            // joints in body frame
      this.W = {};            // joints in world space
      this.rag = null;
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
        // (seen from the front the leg runs straight from the hip to the boot, also with the boots wide apart)
        const knee = [ankle[0] + sd[0] * SEG.shin, ankle[1] + sd[1] * SEG.shin, lerp(ankle[2], side * SEG.hip, SEG.shin / (SEG.shin + SEG.thigh))];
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
    // the athlete from the world joints, sculpted with the figure kit (figure.js): a jump suit with side panels and
    // a yoke, the bib with the start number, helmet and goggles, gloves, high boots in their bindings, the skis
    build(W, ghost) {
      const S = this.sink.begin(), L = this.look;
      const right = W.right, suit = L.suit, s2 = L.suit2, s3 = L.suit3;
      // (full detail, except on the lowest quality step and for the ghost)
      F.lod = ghost || G.q().fig < 1 ? 1 : 2;
      // skis, bindings and boots (each ski has its own frame: the V turns them)
      for (const k of ['l', 'r']) {
        const t0 = W[k + 'tail'], t1 = W[k + 'tip'];
        const d = V3.norm([], V3.sub([], t1, t0)), r = V3.norm([], V3.cross([], d, W.up)), u2 = V3.cross([], r, d);
        const len = V3.dist(t0, t1), bind = len - SEG.skiFront;
        const base = V3.madd([], t0, u2, -0.008);
        const sprof = [[0, 0.044, 0.012, 0.004], [0.06, 0.054, 0.003, 0.006], [0.5, 0.056, 0, 0.007], [bind - 0.22, 0.054, 0, 0.008], [bind + 0.32, 0.054, 0, 0.008], [len * 0.8, 0.057, 0, 0.006],
          [len - 0.3, 0.058, 0.002, 0.006], [len - 0.17, 0.058, 0.014, 0.005], [len - 0.07, 0.055, 0.042, 0.005], [len + 0.02, 0.046, 0.088, 0.004], [len + 0.09, 0.03, 0.128, 0.004]];
        // top: the ski's colour with coloured ends and a dark plate under the boot; dark edges, a black base
        F.plank(S, base, d, u2, r, sprof, L.ski, 0.7, (i, j) => (j === 2 ? SKI_BASE : j !== 0 ? SKI_EDGE : i === 3 ? SKI_PLATE : i <= 0 || i >= 6 ? L.skiTip : i === 5 ? s3 : null));
        const foot = W[k + 'foot'], ank = W[k + 'ankle'];
        const sole = V3.madd([], foot, u2, -0.034);
        // the binding: a toe piece, a heel block and the rod that holds the heel
        F.box(S, off(sole, d, 0.235, u2, 0.012), r, u2, d, 0.04, 0.014, 0.03, BIND, 0.6);
        F.box(S, off(sole, d, -0.135, u2, 0.016), r, u2, d, 0.03, 0.018, 0.022, BIND, 0.6);
        F.tube(S, off(sole, d, -0.14, u2, 0.03), off(sole, d, -0.3, u2, 0.004), 0.006, 0.006, 5, BIND2, 0.8);
        // the boot: a shoe with a high cuff up the shin
        F.shoe(S, sole, d, u2, r, L.boot || BOOT, 0.45, { len: 0.31, w: 0.054, h: 0.105, back: 0.1, soleCol: SOLE });
        const sh = V3.norm([], V3.sub([], W[k + 'knee'], ank));
        F.limb(S, V3.madd([], ank, sh, -0.06), V3.madd([], ank, sh, 0.15), right, CUFF, 10, L.boot || BOOT, 0.45, 0, 1, { paint: (i) => (i === 2 ? s2 : null) });
      }
      // legs: a stripe down the outside, the hips a little closer than the physics has them
      for (const k of ['l', 'r']) {
        const a0 = k === 'l' ? 0.5 : 0;
        // (not over the joints, and not where the thigh meets the hips: overlapping parts keep one colour)
        const on = (a) => Math.abs(((a - a0 + 1.5) % 1) - 0.5) < 0.085;
        F.leg(S, V3.lerp([], W.pel, W[k + 'hip'], 0.74), W[k + 'knee'], W[k + 'ankle'], right, 'suit', suit, 0.22, {
          thigh: { paint: (i, j, a, cap) => (i > 0 && !cap && on(a) ? s2 : null) }, shin: { paint: (i, j, a, cap) => (!cap && on(a) ? s2 : null) },
        });
      }
      // the trunk: panels down the flanks, a yoke over the shoulders, the bib front and back
      const shc = V3.lerp([], W.lsh, W.rsh, 0.5);
      const bib = L.bib;
      F.torso(S, W.pel, shc, right, V3.sub([], W.rsh, W.lsh), 'suit', suit, 0.22, {
        paint: (i, j, a) => {
          const side = Math.min(Math.abs(a), Math.abs(a - 0.5), Math.abs(a - 1)) < 0.07;
          if (i >= 6) return s3;
          if (i >= 3 && !side && (Math.abs(a - 0.25) < 0.15 || Math.abs(a - 0.75) < 0.15)) return bib;
          return side && i > 1 ? s2 : null;
        },
      });
      const T = F.TOR, mid = V3.madd([], W.pel, T.ax, T.len * 0.68);
      if (L.num != null && !ghost) {
        F.number(S, mid, V3.scale([], T.u, -1), T.v, T.ax, 0.18, 0.13, 0.14, L.num, 0.13, NUM);
        F.number(S, mid, T.u, V3.scale([], T.v, -1), T.ax, 0.18, 0.115, 0.12, L.num, 0.13, NUM);
      }
      // arms and gloves
      for (const k of ['l', 'r']) {
        const a0 = k === 'l' ? 0.5 : 0;
        const stripe = (i, j, a, cap) => (!cap && Math.abs(((a - a0 + 1.5) % 1) - 0.5) < 0.09 ? s2 : null);
        F.arm(S, W[k + 'sh'], W[k + 'elb'], W[k + 'hand'], right, 'suit', suit, 0.22, { upper: { paint: (i, j, a, cap) => (i < 1 ? s3 : stripe(i, j, a, cap)) }, fore: { paint: stripe } });
        const hd = V3.norm([], V3.sub([], W[k + 'hand'], W[k + 'elb']));
        let palm = V3.cross([], hd, right); if (V3.len(palm) < 0.2) palm = T.v;
        F.hand(S, W[k + 'hand'], hd, V3.norm(palm, palm), GLOVE, 0.3, true);
      }
      // the head: the collar, the face under the goggles, the helmet
      const hup = V3.norm([], V3.sub([], W.head, W.neck));
      let hr = V3.madd([], right, hup, -V3.dot(right, hup)); V3.norm(hr, hr);
      const hf = V3.cross([], hup, hr);
      const hc = V3.madd([], W.neck, hup, 0.06);
      F.head(S, hc, hup, hr, hf, { k: 1.14, skin: L.skin || SKIN, neck: V3.madd([], shc, T.ax, T.len * 0.1), neckCol: suit, helmet: { col: L.helmet, stripe: s3, lens: LENS } });
      return S;
    }
    upload() { this.sink.upload(); }
    draw() { this.sink.draw(); }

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
