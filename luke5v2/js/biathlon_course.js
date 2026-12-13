'use strict';
/* SKISKYTING — the course (pure logic, also runs in node).
   A sprint: 3 laps through a floodlit night forest around a stadium with a 30-lane range, a penalty loop and the
   finish straight. Geometry is in GAME metres (what you see); every path has a scale D = real metres per game metre,
   and the race clock advances by dt x D while you ski, so the skier moves at a believable speed on screen while the
   clock and the physiology run in real units (10 km, ~25 min). Heights are drawn VEX times steeper than the physics
   gradient (TV flattens hills, games should not).
   Axes: x east, y up, z south. The range: mats at z = 0..4, targets 50 m north at z = -48, stands south of the track.
   Paths: start (start gate -> lap start L0), lap (L0 -> forest -> L1), range (L1 -> range lane past the mats -> L0),
   loop (the penalty loop, from and back to a junction on the range path), finish (L1 -> finish line -> run-out). */
(function () {
  const G = (window.G = window.G || {});
  const BI = (G.BI = G.BI || {});
  BI.VEX = 1.5; BI.RACE_KM = 10;
  BI.LANES = 30; BI.LANE_W = 2.75; BI.MAT_Z = 2.2; BI.TARGET_Z = -47.8; BI.RANGE_Z = 8;
  BI.laneX = (k) => (BI.LANES / 2 - k + 0.5) * BI.LANE_W;   // lane 1 east (right of the stands' view) ... 30 west

  // centripetal Catmull-Rom through [x, z, y] control points; pre/post = phantom neighbours for the end tangents
  function catmull(P, pre, post, per) {
    const pts = [pre || ext(P[0], P[1]), ...P, post || ext(P[P.length - 1], P[P.length - 2])];
    const out = [];
    const d = (a, b) => Math.pow(Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * 2) + 1e-6, 0.5);
    for (let i = 1; i < pts.length - 2; i++) {
      const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2];
      const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
      const n = per || 24;
      for (let k = 0; k < n; k++) {
        const t = t1 + (t2 - t1) * (k / n);
        const o = [];
        for (let c = 0; c < 3; c++) {
          const A1 = (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c];
          const A2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c];
          const A3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
          const B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2;
          const B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3;
          o.push((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2);
        }
        out.push(o);
      }
    }
    out.push(P[P.length - 1].slice());
    return out;
  }
  function ext(a, b) { return [a[0] * 2 - b[0], a[1] * 2 - b[1], a[2] * 2 - b[2]]; }

  // ---------- a path resampled every DS game metres ----------
  const DS = 0.5;
  class Path {
    constructor(id, ctrl, o) {
      o = o || {};
      this.id = id; this.closed = !!o.closed;
      let dense;
      if (o.closed) {
        const n = ctrl.length;
        dense = catmull(ctrl.concat([ctrl[0]]), ctrl[n - 1], ctrl[1], 28);
      } else dense = catmull(ctrl, o.pre, o.post, 24);
      // arc length of the dense polyline (in the ground plane + height)
      const L = [0];
      for (let i = 1; i < dense.length; i++) L.push(L[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1], dense[i][2] - dense[i - 1][2]));
      const len = L[L.length - 1];
      const n = Math.max(2, Math.round(len / DS) + 1);
      this.n = n; this.ds = len / (n - 1); this.len = len;
      this.x = new Float32Array(n); this.z = new Float32Array(n); this.y = new Float32Array(n);
      let j = 0;
      for (let i = 0; i < n; i++) {
        const s = i * this.ds;
        while (j < L.length - 2 && L[j + 1] < s) j++;
        const f = (s - L[j]) / Math.max(1e-9, L[j + 1] - L[j]);
        this.x[i] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f;
        this.z[i] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f;
        this.y[i] = dense[j][2] + (dense[j + 1][2] - dense[j][2]) * f;
      }
      // headings, gradient (physics = visual / VEX), curvature (1/m, + = turning left seen from above)
      this.hx = new Float32Array(n); this.hz = new Float32Array(n); this.grade = new Float32Array(n); this.curv = new Float32Array(n);
      const ix = (i) => (this.closed ? (i + n - 1) % (n - 1) : Math.max(0, Math.min(n - 1, i)));
      for (let i = 0; i < n; i++) {
        const a = ix(i - 2), b = ix(i + 2);
        let dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a];
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        this.hx[i] = dx; this.hz[i] = dz;
        const dh = Math.hypot(this.x[b] - this.x[a], this.z[b] - this.z[a]) || 1;
        this.grade[i] = (this.y[b] - this.y[a]) / dh / BI.VEX;
      }
      for (let i = 0; i < n; i++) {
        const a = ix(i - 4), b = ix(i + 4);
        const ca = Math.atan2(this.hz[a], this.hx[a]), cb = Math.atan2(this.hz[b], this.hx[b]);
        let da = cb - ca; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        const span = this.closed ? 8 * this.ds : (Math.min(n - 1, i + 4) - Math.max(0, i - 4)) * this.ds;
        this.curv[i] = -da / Math.max(this.ds, span);
      }
      // smooth the gradient a little (it is a derivative of a spline sampled every 0.5 m)
      const g2 = Float32Array.from(this.grade);
      for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -3; k <= 3; k++) { const q = this.closed ? ix(i + k) : Math.max(0, Math.min(n - 1, i + k)); s += g2[q]; c++; } this.grade[i] = s / c; }
      this.D = o.D || (o.real ? o.real / len : 1);
      this.real = len * this.D;
    }
    // interpolated sample at game distance s (clamped, or wrapped on a closed path)
    at(s, o) {
      o = o || {};
      if (this.closed) { s %= this.len; if (s < 0) s += this.len; } else s = Math.max(0, Math.min(this.len, s));
      const f = s / this.ds, i = Math.min(this.n - 2, Math.floor(f)), t = f - i;
      o.x = this.x[i] + (this.x[i + 1] - this.x[i]) * t;
      o.y = this.y[i] + (this.y[i + 1] - this.y[i]) * t;
      o.z = this.z[i] + (this.z[i + 1] - this.z[i]) * t;
      let hx = this.hx[i] + (this.hx[i + 1] - this.hx[i]) * t, hz = this.hz[i] + (this.hz[i + 1] - this.hz[i]) * t;
      const l = Math.hypot(hx, hz) || 1; o.hx = hx / l; o.hz = hz / l;
      o.grade = this.grade[i] + (this.grade[i + 1] - this.grade[i]) * t;
      o.curv = this.curv[i] + (this.curv[i + 1] - this.curv[i]) * t;
      o.s = s;
      return o;
    }
    // nearest sample index to a point (brute force, used at build time)
    nearest(x, z) { let best = 0, bd = 1e18; for (let i = 0; i < this.n; i++) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } } return { i: best, s: best * this.ds, d: Math.sqrt(bd) }; }
  }
  BI.Path = Path;

  // ---------- the course ----------
  // stadium lanes: the main track at z = 18 (finish straight, start), the range lane at z = 8 behind the mats
  const L0 = [-71, 12, 0], L1 = [54, 17.5, 0];
  // the forest lap (game metres, visual heights): out west, the long climb north, over the top, down to the creek,
  // the short steep "kneik", rolling ground in the north-east, the long descent with S-bends back to the stadium
  const LAP = [
    L0, [-80, 5, 0.2], [-86, -8, 0.8], [-89, -22, 2.0], [-89.5, -36, 3.8], [-88, -52, 6.2], [-84, -70, 8.8], [-76, -86, 10.6],
    [-62, -98, 11.2], [-44, -104, 10.8], [-26, -106, 9.2], [-10, -112, 6.6], [4, -122, 4.2], [17, -133, 2.6], [31, -139, 2.2],
    [43, -137, 3.2], [52, -129, 6.0], [59, -118, 8.6], [69, -107, 10.0], [81, -97, 10.2], [90, -82, 9.0], [93, -64, 7.0],
    [88, -48, 5.0], [93, -31, 3.0], [91, -13, 1.4], [82, 2, 0.6], [69, 13, 0.2], L1,
  ];
  const RANGE = [L1, [46, 13, 0], [39, 9, 0], [30, BI.RANGE_Z, 0], [0, BI.RANGE_Z, 0], [-30, BI.RANGE_Z, 0], [-45, BI.RANGE_Z, 0], [-55, BI.RANGE_Z, 0], [-63, 9.3, 0], L0];
  const START = [[-6, 18, 0], [-24, 18, 0], [-42, 17.8, 0], [-55, 16.6, 0], [-64, 14.6, 0], L0];
  const FINISH = [L1, [40, 18, 0], [20, 18, 0], [0, 18, 0], [-14, 18, 0], [-26, 18, 0]];
  // the penalty loop: an oval north of the range lane west of the mats, touching the lane at its south point (the
  // junction): you leave and rejoin the lane there, both times heading west
  const LOOPC = [-55, BI.RANGE_Z - 7], LOOPR = [9, 7];

  BI.makeCourse = function () {
    const C = {};
    const lapPost = LAP[1];
    C.lap = new Path('lap', LAP, { pre: RANGE[RANGE.length - 2], post: FINISH[1] });
    C.range = new Path('range', RANGE, { pre: LAP[LAP.length - 2], post: lapPost, D: 2.4 });
    C.start = new Path('start', START, { pre: [12, 18, 0], post: lapPost, D: 3 });
    C.finish = new Path('finish', FINISH, { pre: LAP[LAP.length - 2], post: [-40, 18, 0], D: 3 });
    // the junction: the loop's south point on the range lane
    C.sJ = C.range.nearest(LOOPC[0], BI.RANGE_Z).s;
    const lp = [];
    const N = 16;
    for (let i = 0; i < N; i++) { const a = Math.PI / 2 + (i / N) * Math.PI * 2; lp.push([LOOPC[0] + Math.cos(a) * LOOPR[0], LOOPC[1] + Math.sin(a) * LOOPR[1], 0]); }
    C.loop = new Path('loop', lp, { closed: true, real: 150 });
    // race distances: start + 3 laps + 2 range lanes + finish to the line = 10 km
    C.sFinish = C.finish.nearest(0, 18).s;
    const fixed = C.start.real + 2 * C.range.real + C.sFinish * C.finish.D;
    C.lap.D = (BI.RACE_KM * 1000 - fixed) / 3 / C.lap.len;
    C.lap.real = C.lap.len * C.lap.D;
    // where each lane's mat is on the range path (the skier stops beside it on the lane)
    C.laneS = [];
    for (let k = 1; k <= BI.LANES; k++) C.laneS[k] = C.range.nearest(BI.laneX(k), BI.RANGE_Z).s;
    C.L0 = L0; C.L1 = L1; C.loopC = LOOPC; C.loopR = LOOPR;
    // the race as a list of legs (path id, from, to (null = end), what happens at the end)
    C.legs = function (laneA, laneB) {
      return [
        { path: 'start', s0: 0, s1: null, kind: 'start' },
        { path: 'lap', s0: 0, s1: null, kind: 'lap', lap: 1 },
        { path: 'range', s0: 0, s1: C.laneS[laneA], kind: 'in', stage: 0, lane: laneA },
        { path: 'range', s0: C.laneS[laneA], s1: C.sJ, kind: 'out', stage: 0 },
        { path: 'range', s0: C.sJ, s1: null, kind: 'exit', stage: 0 },
        { path: 'lap', s0: 0, s1: null, kind: 'lap', lap: 2 },
        { path: 'range', s0: 0, s1: C.laneS[laneB], kind: 'in', stage: 1, lane: laneB },
        { path: 'range', s0: C.laneS[laneB], s1: C.sJ, kind: 'out', stage: 1 },
        { path: 'range', s0: C.sJ, s1: null, kind: 'exit', stage: 1 },
        { path: 'lap', s0: 0, s1: null, kind: 'lap', lap: 3 },
        { path: 'finish', s0: 0, s1: C.sFinish, kind: 'finish' },
      ];
    };
    // the TV's intermediate points: real km from the start of the race (sprint: halfway round each lap, the
    // range, and the finish)
    C.splits = [];
    let acc = C.start.real;
    for (let lap = 1; lap <= 3; lap++) {
      C.splits.push({ id: 'l' + lap + 'm', name: (acc / 1000 + C.lap.real * 0.45 / 1000).toFixed(1).replace('.', ',') + ' KM', leg: 1 + (lap - 1) * 4, s: C.lap.len * 0.45 });
      acc += C.lap.real;
      if (lap < 3) { C.splits.push({ id: 's' + lap, name: 'ETTER SKYTING ' + lap, leg: 4 + (lap - 1) * 4, s: 0, after: true }); acc += C.range.real; }
    }
    C.splits.push({ id: 'fin', name: 'MÅL', leg: 10, s: C.sFinish });
    C.paths = { start: C.start, lap: C.lap, range: C.range, loop: C.loop, finish: C.finish };
    // where the elk likes to stand (a small clearing at the forest edge on the flat top after the long climb)
    { const s = C.lap.len * 0.315, p = C.lap.at(s), side = -1, off = side * 6.2; C.elk = { s, side, p: [p.x - p.hz * off, p.y, p.z + p.hx * off], hd: [p.hx, p.hz] }; }
    // the lap's profile for the TV graphics (game s -> visual height)
    C.profile = [];
    for (let s = 0; s <= C.lap.len; s += 4) C.profile.push([s, C.lap.at(s).y]);
    return C;
  };
})();
