'use strict';
/* CURLING PEOPLE — the players on the ice (jackets in team colours, knitted hats with pompoms, brooms), sculpted with
   the figure kit (figure.js) and posed from a few hand-made key poses (in the hack, the slide, standing, watching,
   cheering, the skip holding the broom as the target) and two procedural ones (sweeping: the brush follows the real
   strokes, the legs walk with the stone; walking). Everything goes into one dynamic mesh per frame (engine 'world'
   layout, drawn with the engine's jumper program: a_lig.r = gloss); a figure that stands still in a key pose is
   copied from the last frame. Local frame of a figure: r (right), u (up), f (forward). */
(function () {
  const G = window.G;
  const V3 = G.v3, F = G.Fig, UP = [0, 1, 0];
  const GLOVE = [0.08, 0.08, 0.09], SHOE = [0.07, 0.07, 0.08], SOLE = [0.45, 0.45, 0.48], HANDLE = [0.12, 0.12, 0.14], PAD = [0.1, 0.1, 0.11];

  const TEAM = [
    { jacket: [0.62, 0.07, 0.07], jacket2: [0.95, 0.95, 0.95], pants: [0.08, 0.08, 0.1], hat: [0.95, 0.95, 0.95], pom: [0.75, 0.08, 0.08] },
    { jacket: [0.08, 0.12, 0.3], jacket2: [0.98, 0.76, 0.08], pants: [0.1, 0.1, 0.12], hat: [0.98, 0.76, 0.08], pom: [0.08, 0.12, 0.3] },
  ];
  G.CURL_TEAMLOOK = TEAM;
  const SKIN = [0.9, 0.7, 0.56];

  const K = {
    stand: { pel: [0, 0.95, 0], chest: [0, 1.36, 0.02], head: [0, 1.6, 0.03], lsh: [-0.2, 1.42, 0], rsh: [0.2, 1.42, 0], lel: [-0.25, 1.14, 0.05], rel: [0.25, 1.14, 0.05], lha: [-0.22, 0.92, 0.13], rha: [0.27, 1.0, 0.12], lhip: [-0.1, 0.93, 0], rhip: [0.1, 0.93, 0], lkn: [-0.11, 0.5, 0.04], rkn: [0.11, 0.5, 0.04], lft: [-0.12, 0.05, 0.02], rft: [0.12, 0.05, 0.02], b0: [0.28, 1.36, 0.13], b1: [0.31, 0.03, 0.2] },
    watch: { pel: [0, 0.95, 0], chest: [0, 1.36, 0.02], head: [0, 1.6, 0.05], lsh: [-0.2, 1.42, 0], rsh: [0.2, 1.42, 0], lel: [-0.24, 1.18, 0.12], rel: [0.24, 1.18, 0.12], lha: [-0.05, 1.22, 0.22], rha: [0.07, 1.2, 0.22], lhip: [-0.1, 0.93, 0], rhip: [0.1, 0.93, 0], lkn: [-0.12, 0.5, 0.04], rkn: [0.13, 0.5, 0.02], lft: [-0.15, 0.05, 0.03], rft: [0.16, 0.05, -0.02], b0: [0.05, 1.26, 0.22], b1: [0.3, 0.03, 0.35] },
    cheer: { pel: [0, 0.98, 0], chest: [0, 1.4, 0.0], head: [0, 1.64, 0.0], lsh: [-0.2, 1.46, 0], rsh: [0.2, 1.46, 0], lel: [-0.33, 1.72, 0.02], rel: [0.33, 1.72, 0.02], lha: [-0.36, 2.02, 0.05], rha: [0.36, 2.02, 0.05], lhip: [-0.1, 0.96, 0], rhip: [0.1, 0.96, 0], lkn: [-0.13, 0.52, 0.05], rkn: [0.13, 0.52, 0.05], lft: [-0.15, 0.05, 0.02], rft: [0.15, 0.05, 0.02], b0: [0.36, 2.1, 0.05], b1: [0.55, 3.0, 0.1] },
    hack: { pel: [0, 0.55, -0.28], chest: [0, 0.88, 0.04], head: [0, 1.04, 0.2], lsh: [-0.19, 0.95, 0.04], rsh: [0.19, 0.95, 0.04], lel: [-0.38, 0.62, 0.18], rel: [0.17, 0.62, 0.32], lha: [-0.5, 0.36, 0.32], rha: [0.06, 0.2, 0.6], lhip: [-0.1, 0.55, -0.27], rhip: [0.1, 0.55, -0.29], lkn: [-0.13, 0.55, 0.18], rkn: [0.14, 0.32, -0.12], lft: [-0.12, 0.05, 0.02], rft: [0.13, 0.07, -0.5], b0: [-0.44, 0.64, 0.04], b1: [-0.62, 0.03, 0.62] },
    slide: { pel: [0, 0.42, -0.12], chest: [0, 0.66, 0.36], head: [0, 0.78, 0.55], lsh: [-0.19, 0.72, 0.38], rsh: [0.19, 0.72, 0.38], lel: [-0.42, 0.5, 0.3], rel: [0.18, 0.46, 0.64], lha: [-0.6, 0.3, 0.32], rha: [0.06, 0.2, 0.86], lhip: [-0.1, 0.42, -0.1], rhip: [0.1, 0.42, -0.14], lkn: [-0.13, 0.44, 0.34], rkn: [0.15, 0.2, -0.56], lft: [-0.11, 0.05, 0.12], rft: [0.17, 0.05, -1.02], b0: [-0.48, 0.58, 0.06], b1: [-0.66, 0.03, 0.62] },
    after: { pel: [0, 0.5, -0.1], chest: [0, 0.82, 0.3], head: [0, 0.98, 0.45], lsh: [-0.19, 0.88, 0.3], rsh: [0.19, 0.88, 0.3], lel: [-0.4, 0.6, 0.25], rel: [0.25, 0.62, 0.5], lha: [-0.58, 0.36, 0.3], rha: [0.2, 0.5, 0.75], lhip: [-0.1, 0.5, -0.1], rhip: [0.1, 0.5, -0.12], lkn: [-0.13, 0.5, 0.3], rkn: [0.15, 0.22, -0.5], lft: [-0.11, 0.05, 0.1], rft: [0.17, 0.05, -0.95], b0: [-0.48, 0.66, 0.06], b1: [-0.66, 0.03, 0.62] },
    skip: { pel: [0, 0.62, -0.05], chest: [0, 0.98, 0.18], head: [0, 1.2, 0.3], lsh: [-0.19, 1.04, 0.16], rsh: [0.19, 1.04, 0.16], lel: [-0.2, 0.86, 0.38], rel: [0.22, 0.68, 0.34], lha: [-0.04, 0.9, 0.5], rha: [0.03, 0.55, 0.52], lhip: [-0.12, 0.6, -0.05], rhip: [0.12, 0.6, -0.05], lkn: [-0.2, 0.52, 0.32], rkn: [0.2, 0.52, 0.32], lft: [-0.2, 0.05, 0.05], rft: [0.2, 0.05, 0.05], b0: [-0.01, 1.08, 0.48], b1: [0.02, 0.03, 0.6] },
  };
  G.CURL_POSES = K;
  const NAMES = Object.keys(K.stand);
  // (an id on each hand-made pose, not enumerable: copies and blends do not carry it)
  Object.keys(K).forEach((k, i) => Object.defineProperty(K[k], 'id', { value: i + 1 }));

  // two-bone placement of an elbow/knee between a and c with segment lengths l1, l2, bending towards `bend`
  function ik(a, c, l1, l2, bend) {
    const d = V3.sub([], c, a), L = Math.min(V3.len(d), l1 + l2 - 1e-4);
    V3.norm(d, d);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let b = V3.sub([], bend, V3.scale([], d, V3.dot(bend, d))); V3.norm(b, b);
    return [a[0] + d[0] * x + b[0] * h, a[1] + d[1] * x + b[1] * h, a[2] + d[2] * x + b[2] * h];
  }

  class People {
    constructor() { this.sink = new F.Sink(40000); this.count = 0; this.cache = []; }
    // the sweeping pose: brush (local) is where the broom head is on the ice; ph = walking phase
    sweepPose(brush, side, ph, intensity) {
      const P = {};
      const lean = 0.18 + 0.12 * intensity;
      P.pel = [0, 0.88, 0]; P.chest = [0, 1.24, 0.1 + lean]; P.head = [0, 1.45, 0.2 + lean];
      P.lsh = [-0.19, 1.3, 0.08 + lean]; P.rsh = [0.19, 1.3, 0.08 + lean];
      P.lhip = [-0.1, 0.86, 0]; P.rhip = [0.1, 0.86, 0];
      const st = Math.sin(ph), ct = Math.cos(ph);
      P.lft = [-0.13, 0.05 + Math.max(0, ct) * 0.06, st * 0.26]; P.rft = [0.13, 0.05 + Math.max(0, -ct) * 0.06, -st * 0.26];
      P.lkn = ik(P.lhip, P.lft, 0.46, 0.46, [0, 0, 1]); P.rkn = ik(P.rhip, P.rft, 0.46, 0.46, [0, 0, 1]);
      // the broom: head on the ice at the brush point, handle leaning back to the sweeper's side
      const top = V3.add([], brush, V3.scale([], V3.norm([], [side * 0.42 - brush[0] * 0.4, 1.05, -0.55]), 1.3));
      P.b1 = brush; P.b0 = top;
      P.lha = V3.lerp([], brush, top, side > 0 ? 0.45 : 0.82); P.rha = V3.lerp([], brush, top, side > 0 ? 0.82 : 0.45);
      P.lel = ik(P.lsh, P.lha, 0.3, 0.3, [-0.6, -0.6, 0.2]); P.rel = ik(P.rsh, P.rha, 0.3, 0.3, [0.6, -0.6, 0.2]);
      return P;
    }
    walkPose(ph) {
      const P = JSON.parse(JSON.stringify(K.stand));
      const st = Math.sin(ph), ct = Math.cos(ph);
      P.lft = [-0.12, 0.05 + Math.max(0, ct) * 0.08, st * 0.3]; P.rft = [0.12, 0.05 + Math.max(0, -ct) * 0.08, -st * 0.3];
      P.lkn = ik(P.lhip, P.lft, 0.45, 0.45, [0, 0, 1]); P.rkn = ik(P.rhip, P.rft, 0.45, 0.45, [0, 0, 1]);
      P.lha = [-0.24, 0.92, -st * 0.15 + 0.05]; P.lel = ik(P.lsh, P.lha, 0.3, 0.3, [0, 0, -1]);
      return P;
    }
    static blend(A, B, k) { const P = {}; for (const n of NAMES) P[n] = V3.lerp([], A[n], B[n], k); return P; }
    // list: [{ team, x, z, yaw, pose (object of joints, local), broom }]
    build(list) {
      const S = this.sink.begin(), B = F.Sink.STRIDE;
      const lod = G.q().fig >= 2 ? 2 : 1;
      for (let i = 0; i < list.length; i++) {
        const p = list[i], n0 = S.n;
        // a figure standing still in one of the hand-made poses is copied from the last frame instead of rebuilt
        const key = p.pose.id ? p.pose.id + '|' + (p.team || 0) + '|' + p.x + '|' + p.z + '|' + p.yaw + '|' + lod + '|' + (p.broom !== false) : '';
        const c = this.cache[i] || (this.cache[i] = { key: '', bytes: null, n: 0 });
        if (key && c.key === key && n0 + c.n <= S.cap) { S.u8.set(c.bytes.subarray(0, c.n * B), n0 * B); S.n = n0 + c.n; continue; }
        F.lod = lod;
        this.figure(S, p);
        c.key = '';
        if (key && !S.full) {
          const len = (S.n - n0) * B;
          if (!c.bytes || c.bytes.length < len) c.bytes = new Uint8Array(len);
          c.bytes.set(S.u8.subarray(n0 * B, S.n * B)); c.n = S.n - n0; c.key = key;
        }
      }
      return this;
    }
    // one player, sculpted with the figure kit (figure.js): a jacket with the shoulders, the placket and the cuffs
    // in the team's second colour, trousers, curling shoes, gloves, a knitted hat with a pompom, the broom
    figure(S, p) {
      const T = TEAM[p.team || 0], J = p.pose, lod = F.lod;
      const fw = [Math.sin(p.yaw), 0, -Math.cos(p.yaw)], rt = [Math.cos(p.yaw), 0, Math.sin(p.yaw)];
      const W = (l) => [p.x + rt[0] * l[0] + fw[0] * l[2], l[1], p.z + rt[2] * l[0] + fw[2] * l[2]];
      const w = {};
      for (const n of NAMES) w[n] = W(J[n]);
      // legs and shoes
      for (const s of ['l', 'r']) {
        const hip = w[s + 'hip'], kn = w[s + 'kn'], ft = w[s + 'ft'];
        // the knee's hinge gives the leg its own side
        const n = V3.cross([], V3.sub([], ft, kn), V3.sub([], kn, hip)), nl = V3.len(n), q = Math.min(1, nl / 0.04) / (nl || 1);
        const hint = [rt[0] * 0.35 + n[0] * q, n[1] * q, rt[2] * 0.35 + n[2] * q];
        // the foot: flat on the ice under a standing shin; along the shin (toe down, sole up) when the leg trails
        const sd = V3.norm([], V3.sub([], ft, kn));
        const k = G.smooth(G.clamp((sd[1] + 0.85) / 0.25, 0, 1)), th = k * Math.atan2(-sd[1], sd[0] * fw[0] + sd[2] * fw[2]), ct = Math.cos(th), st = Math.sin(th);
        const sf = [fw[0] * ct, -st, fw[2] * ct], su = [fw[0] * st, ct, fw[2] * st];
        const ankle = [ft[0], ft[1] + 0.03 * (1 - k), ft[2]];
        F.leg(S, V3.lerp([], w.pel, hip, 0.85), kn, ankle, hint, 'loose', T.pants, 0.12);
        F.shoe(S, V3.madd([], ankle, su, -0.075), sf, su, rt, SHOE, 0.4, { len: 0.27, w: 0.05, h: 0.075, back: 0.085, soleCol: SOLE });
      }
      // the jacket
      const shc = V3.lerp([], w.lsh, w.rsh, 0.5);
      F.torso(S, w.pel, shc, V3.sub([], w.rhip, w.lhip), V3.sub([], w.rsh, w.lsh), 'loose', T.jacket, 0.18, { paint: (i, j, a) => (i >= 7 || Math.abs(a - 0.25) < 0.02 ? T.jacket2 : null) });
      const ax = [F.TOR.ax[0], F.TOR.ax[1], F.TOR.ax[2]], front = [F.TOR.v[0], F.TOR.v[1], F.TOR.v[2]];
      // arms (cuffs in the second colour), gloves
      for (const s of ['l', 'r']) {
        const el = w[s + 'el'], ha = w[s + 'ha'];
        F.arm(S, w[s + 'sh'], el, ha, rt, 'loose', T.jacket, 0.18, { upper: { paint: (i) => (i < 1 ? T.jacket2 : null) }, fore: { paint: (i) => (i >= 2 ? T.jacket2 : null) } });
        const hd = V3.norm([], V3.sub([], ha, el));
        let palm = V3.cross([], hd, rt); if (V3.len(palm) < 0.2) palm = [front[0], front[1], front[2]];
        F.hand(S, ha, hd, V3.norm(palm, palm), GLOVE, 0.3, false);
      }
      // the head: it looks ahead even when the body leans; a knitted hat with a band and a pompom
      const up0 = V3.norm([], V3.sub([], w.head, w.chest));
      const hu = V3.norm([], [up0[0] * 0.5, up0[1] * 0.5 + 0.7, up0[2] * 0.5]);
      const hr = V3.norm([], V3.cross([], fw, hu)), hf = V3.cross([], hu, hr);
      F.head(S, V3.madd([], w.head, hu, 0.02), hu, hr, hf, { k: 1.1, skin: SKIN, neck: V3.madd([], shc, ax, 0.02), neckCol: T.jacket2, hat: { col: T.hat, band: T.pom, pom: T.pom } });
      // the broom: the handle with a grip, the head with its pad (flat on the ice, or square to the handle in the air)
      if (p.broom !== false) {
        const b0 = w.b0, b1 = w.b1;
        const hd = V3.norm([], V3.sub([], b0, b1));
        let across = V3.cross([], hd, UP);
        if (V3.len(across) < 0.2) across = [rt[0], rt[1], rt[2]];
        V3.norm(across, across);
        F.tube(S, b0, b1, 0.014, 0.013, 6, HANDLE, 0.7);
        if (lod === 2) F.tube(S, b0, V3.madd([], b0, hd, -0.3), 0.017, 0.017, 6, T.jacket2, 0.3);
        const hc = [T.jacket[0] * 0.8 + 0.1, T.jacket[1] * 0.8 + 0.1, T.jacket[2] * 0.8 + 0.1];
        if (b1[1] < 0.15) {
          const along = V3.norm([], V3.cross([], across, UP)), c = [b1[0], 0.036, b1[2]];
          F.box(S, c, across, UP, along, 0.115, 0.022, 0.04, hc, 0.25);
          F.box(S, [c[0], 0.008, c[2]], across, UP, along, 0.11, 0.008, 0.036, PAD, 0.1);
        } else {
          const along = V3.cross([], across, hd);
          F.box(S, b1, across, hd, along, 0.115, 0.022, 0.04, hc, 0.25);
          F.box(S, V3.madd([], b1, hd, -0.03), across, hd, along, 0.11, 0.008, 0.036, PAD, 0.1);
        }
      }
    }
    upload() { this.sink.upload(); this.count = this.sink.count; }
    draw() { this.sink.draw(); }
  }
  G.CurlPeople = People;
})();
