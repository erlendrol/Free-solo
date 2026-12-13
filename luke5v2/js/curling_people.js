'use strict';
/* CURLING PEOPLE — the players on the ice as low-poly figures (jackets in team colours, knitted hats with pompoms,
   brooms), posed from a few hand-made key poses (in the hack, the slide, standing, watching, cheering, the skip
   holding the broom as the target) and two procedural ones (sweeping: the brush follows the real strokes, the legs
   walk with the stone; walking). Everything goes into one dynamic mesh per frame (engine 'world' layout, drawn with
   the engine's jumper program: a_lig.r = gloss). Local frame of a figure: r (right), u (up), f (forward). */
(function () {
  const G = window.G;
  const V3 = G.v3;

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

  // two-bone placement of an elbow/knee between a and c with segment lengths l1, l2, bending towards `bend`
  function ik(a, c, l1, l2, bend) {
    const d = V3.sub([], c, a), L = Math.min(V3.len(d), l1 + l2 - 1e-4);
    V3.norm(d, d);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let b = V3.sub([], bend, V3.scale([], d, V3.dot(bend, d))); V3.norm(b, b);
    return [a[0] + d[0] * x + b[0] * h, a[1] + d[1] * x + b[1] * h, a[2] + d[2] * x + b[2] * h];
  }

  class People {
    constructor() { this.mb = new G.MeshBuilder('world', { cap: 4096 }); this.count = 0; }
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
    // list: [{ team, x, z, yaw, pose (object of joints, local) }]
    build(list) {
      const mb = this.mb;
      mb.chunks.length = 0; mb.newChunk(4096);
      for (const p of list) this.figure(p);
      return this;
    }
    figure(p) {
      const mb = this.mb, T = TEAM[p.team || 0], J = p.pose;
      const fw = [Math.sin(p.yaw), 0, -Math.cos(p.yaw)], rt = [Math.cos(p.yaw), 0, Math.sin(p.yaw)];
      const W = (l) => [p.x + rt[0] * l[0] + fw[0] * l[2], l[1], p.z + rt[2] * l[0] + fw[2] * l[2]];
      const w = {};
      for (const n of NAMES) w[n] = W(J[n]);
      const gl = (g) => [g, 0, 0, 1];
      const seg = (a, b, w0, d0, w1, d1, c, g, hint) => {
        const ax = V3.sub([], b, a), len = V3.len(ax);
        if (len < 1e-4) return;
        V3.scale(ax, ax, 1 / len);
        let az = V3.cross([], hint || rt, ax); if (V3.len(az) < 1e-3) az = V3.cross([], [0, 1, 0], ax); V3.norm(az, az);
        const ax2 = V3.cross([], ax, az);
        mb.light = gl(g || 0.15);
        mb.box(V3.lerp([], a, b, 0.5), ax2, ax, az, d0, len / 2, w0, [c[0], c[1], c[2], 0], { taperX: d1 / d0, taperZ: w1 / w0 });
        mb.light = null;
      };
      // legs and boots
      for (const s of ['l', 'r']) {
        seg(w[s + 'hip'], w[s + 'kn'], 0.075, 0.08, 0.065, 0.07, T.pants, 0.12);
        seg(w[s + 'kn'], w[s + 'ft'], 0.06, 0.065, 0.055, 0.06, T.pants, 0.12);
        const toe = V3.madd([], w[s + 'ft'], fw, 0.13);
        seg([w[s + 'ft'][0] - fw[0] * 0.05, 0.04, w[s + 'ft'][2] - fw[2] * 0.05], [toe[0], 0.04, toe[2]], 0.05, 0.04, 0.045, 0.035, [0.06, 0.06, 0.07], 0.4, [0, 1, 0]);
      }
      // torso: jacket with a white/yellow band, hips
      const up = V3.norm([], V3.sub([], w.chest, w.pel));
      seg(w.pel, V3.madd([], w.chest, up, 0.06), 0.16, 0.11, 0.2, 0.12, T.jacket, 0.18);
      seg(V3.lerp([], w.pel, w.chest, 0.55), V3.lerp([], w.pel, w.chest, 0.68), 0.165, 0.115, 0.185, 0.12, T.jacket2, 0.2);
      // arms, gloves
      for (const s of ['l', 'r']) {
        seg(w[s + 'sh'], w[s + 'el'], 0.05, 0.05, 0.045, 0.045, T.jacket, 0.18);
        seg(w[s + 'el'], w[s + 'ha'], 0.045, 0.045, 0.04, 0.04, T.jacket, 0.18);
        const hd = V3.norm([], V3.sub([], w[s + 'ha'], w[s + 'el']));
        seg(w[s + 'ha'], V3.madd([], w[s + 'ha'], hd, 0.09), 0.045, 0.03, 0.04, 0.03, [0.08, 0.08, 0.09], 0.3);
      }
      // head, knitted hat with a band, pompom
      const hu = V3.norm([], V3.sub([], w.head, w.chest));
      const neck = V3.madd([], w.chest, hu, 0.05);
      seg(neck, V3.madd([], w.head, hu, 0.04), 0.085, 0.09, 0.09, 0.1, SKIN, 0.1);
      seg(V3.madd([], w.head, hu, 0.02), V3.madd([], w.head, hu, 0.12), 0.1, 0.105, 0.085, 0.09, T.hat, 0.1);
      seg(V3.madd([], w.head, hu, 0.015), V3.madd([], w.head, hu, 0.045), 0.103, 0.108, 0.103, 0.108, T.pom, 0.1);
      seg(V3.madd([], w.head, hu, 0.12), V3.madd([], w.head, hu, 0.19), 0.04, 0.04, 0.035, 0.035, T.pom, 0.1);
      // broom: handle + brush head (flat, across)
      if (p.broom !== false) {
        const b0 = w.b0, b1 = w.b1;
        seg(b0, b1, 0.014, 0.014, 0.014, 0.014, [0.12, 0.12, 0.14], 0.7);
        const hd = V3.norm([], V3.sub([], b0, b1));
        let across = V3.norm([], V3.cross([], hd, [0, 1, 0]));
        if (!isFinite(across[0]) || V3.len(across) < 0.5) across = rt;
        const c = [b1[0], 0.035, b1[2]];
        mb.light = gl(0.2);
        const along = V3.norm([], V3.cross([], across, [0, 1, 0]));
        mb.box(c, across, [0, 1, 0], along, 0.115, 0.03, 0.04, [T.jacket[0] * 0.8 + 0.1, T.jacket[1] * 0.8 + 0.1, T.jacket[2] * 0.8 + 0.1, 0]);
        mb.box([c[0], 0.008, c[2]], across, [0, 1, 0], along, 0.11, 0.008, 0.036, [0.1, 0.1, 0.11, 0]);
        mb.light = null;
      }
    }
    upload() {
      const c = this.mb.chunks[0], S = G.LAYOUT.world.stride;
      const cap = 6000;
      if (!this.mesh) {
        const idx = new Uint16Array(cap / 4 * 6);
        for (let q = 0; q < cap / 4; q++) { const b = q * 4, o = q * 6; idx[o] = b; idx[o + 1] = b + 1; idx[o + 2] = b + 2; idx[o + 3] = b; idx[o + 4] = b + 2; idx[o + 5] = b + 3; }
        this.mesh = G.gl3d.mesh({ layout: 'world', chunks: [{ buf: new ArrayBuffer(cap * S), idx }] }, true);
      }
      const n = Math.min(c.n, cap);
      G.gl3d.updateMesh(this.mesh, new Uint8Array(c.buf, 0, n * S));
      this.count = (n >> 2) * 6;
    }
    draw() { if (this.mesh && this.count) G.gl3d.draw(this.mesh, null, this.count); }
  }
  G.CurlPeople = People;
})();
