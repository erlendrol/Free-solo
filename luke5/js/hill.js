'use strict';
/* HILLS — profile geometry for each venue, built from a handful of FIS-like parameters. Pure logic (runs in node).
   Metres. x horizontal (downhill), y up, z lateral (0 = centre line). The take-off edge is at (0, 0).
   Inrun: sampled by arc length s from the edge upwards (s >= 0): table (alpha) -> circular transition (r1) -> straight
   (gamma). Landing hill: from the base point (0, -s) under the edge, sampled by arc length l, which is also the measured
   distance of a jump: knoll (slope angle easing up to betaP at lP), landing area (slowly flattening to betaL at HS),
   transition (r2) to the flat outrun and a counter-slope that stops the jumper. K and HS are arc lengths. */
(function () {
  const G = (window.G = window.G || {});
  const D2R = Math.PI / 180;
  const DS = 0.25;          // sampling step along the profiles (m)
  const DX = 0.25;          // uniform x grid for lookups (m)

  // Original venues (no real hills). gatePts/windHead/windTail are points per gate step and per m/s, calibrated with
  // the bots so that compensation is roughly fair (see tools/jump_test.js).
  G.HILL_DEFS = [
    {
      id: 'normal', name: 'NORMALBAKKEN', en: 'NORMAL HILL', place: 'FROSTHEIM', K: 95, HS: 106, kPts: 60, meter: 2.0,
      inrun: { gamma: 34, alpha: 10.5, table: 6.2, r1: 90, gate0: 70, gateStep: 0.7, gates: 28, ref: 14 },
      land: { s: 2.6, target: 100, cm: 3.6, u1: 0.38, u2: 0.55, fall: 1.4, bL: 33, r2: 95, flat: 80, rise: 9, riseLen: 36 },
      width: [[0, 12], [0.5, 18], [1, 23], [1.15, 26], [1.9, 60]],
      gatePts: 4.5, windHead: 7.0, windTail: 8.5, record: 108.5,
    },
    {
      id: 'stor', name: 'STORBAKKEN', en: 'LARGE HILL', place: 'FROSTHEIM', K: 125, HS: 140, kPts: 60, meter: 1.8,
      inrun: { gamma: 35, alpha: 11, table: 6.8, r1: 105, gate0: 84, gateStep: 0.8, gates: 30, ref: 15 },
      land: { s: 3.0, target: 131, cm: 4.0, u1: 0.36, u2: 0.55, fall: 1.4, bL: 33.5, r2: 115, flat: 90, rise: 9, riseLen: 40 },
      width: [[0, 13], [0.5, 20], [1, 26], [1.12, 29], [1.85, 68]],
      gatePts: 6.0, windHead: 9.0, windTail: 10.9, record: 143.5,
    },
    {
      id: 'fly', name: 'FLYVEBAKKEN', en: 'FLYING HILL', place: 'FROSTHEIM', K: 200, HS: 240, kPts: 120, meter: 1.2,
      inrun: { gamma: 38, alpha: 11.5, table: 8.0, r1: 125, gate0: 100, gateStep: 0.9, gates: 28, ref: 14 },
      land: { s: 4.0, target: 214, cm: 5.0, u1: 0.3, u2: 0.57, fall: 1.4, bL: 33, r2: 150, flat: 110, rise: 9, riseLen: 46 },
      width: [[0, 15], [0.5, 26], [1, 36], [1.2, 42], [1.75, 90]],
      gatePts: 6.9, windHead: 9.6, windTail: 11.6, record: 246.5,
    },
  ];

  function buildInrun(I) {
    const a0 = I.alpha * D2R, a1 = I.gamma * D2R;
    const sT = I.table, sC = sT + I.r1 * (a1 - a0);
    const top = I.gate0 + (I.gates - 1) * I.gateStep + 9;         // the start house sits a little above the top gate
    const angAt = (s) => (s <= sT ? a0 : s <= sC ? a0 + (s - sT) / I.r1 : a1);
    const n = Math.ceil(top / DS) + 1;
    const x = new Float64Array(n), y = new Float64Array(n), a = new Float64Array(n), k = new Float64Array(n);
    a[0] = a0; k[0] = 0;
    for (let i = 1; i < n; i++) {
      const sm = (i - 0.5) * DS, am = angAt(sm);
      x[i] = x[i - 1] - Math.cos(am) * DS;
      y[i] = y[i - 1] + Math.sin(am) * DS;
      a[i] = angAt(i * DS);
      k[i] = i * DS > sT && i * DS <= sC ? 1 / I.r1 : 0;
    }
    return { x, y, a, k, n, top: (n - 1) * DS, sT, sC };
  }

  // The landing profile is designed under a reference flight (as real hill profiles are): ref = {x[], y[]} of a
  // perfect jump at the reference gate in free air. Under it the hill keeps a clearance c(x) that rises from s (the
  // table edge height) to cm, holds, and falls to 0 where the reference jump lands (arc length = target). After that the
  // slope eases to betaL at HS, then the transition (r2), the flat outrun and the counter-slope (analytic).
  function buildLanding(def, ref, weak, target) {
    const L = def.land, HS = def.HS;
    const interp = (R, x) => {
      const X = R.x, Y = R.y;
      if (x <= X[0]) return Y[0];
      let lo = 0, hi = X.length - 1;
      if (x >= X[hi]) return Y[hi] + (Y[hi] - Y[hi - 1]) / (X[hi] - X[hi - 1]) * (x - X[hi]);
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (X[m] < x) lo = m; else hi = m; }
      return Y[lo] + (Y[hi] - Y[lo]) * (x - X[lo]) / (X[hi] - X[lo]);
    };
    const yRef = (x) => interp(ref, x);
    // clearance: rises from s to cm (and never less than what a weak take-off needs to clear the knoll by 0.6 m),
    // holds, then falls to 0 at the landing point
    const clr0 = (x, xt) => {
      const u = x / xt;
      if (u < L.u1) { const v = 1 - u / L.u1; return L.s + (L.cm - L.s) * (1 - v * v); }
      return L.cm;
    };
    const tab = (xt) => {
      const n = 200, c = new Float64Array(n + 1);
      let run = 0;
      for (let i = 0; i <= n; i++) {
        const x = xt * L.u2 * i / n;
        const need = weak ? yRef(x) - interp(weak, x) + 0.6 * (1 - G.smooth((x / xt - L.u1 * 0.8) / (L.u2 - L.u1 * 0.8))) : 0;
        run = Math.max(run, clr0(x, xt), Math.min(need, L.cm * 1.8));
        c[i] = run;
      }
      return c;
    };
    let ctab = null, cxt = 0;
    const clr = (x, xt) => {
      if (cxt !== xt) { ctab = tab(xt); cxt = xt; }
      const u = x / xt;
      const plateau = ctab[ctab.length - 1];
      if (u < L.u2) { const f = u / L.u2 * (ctab.length - 1), i = Math.min(ctab.length - 2, Math.floor(f)); return ctab[i] + (ctab[i + 1] - ctab[i]) * (f - i); }
      return plateau * (1 - Math.pow(Math.min(1, (u - L.u2) / (1 - L.u2)), L.fall));
    };
    const arc = (xt) => { let l = 0, py = yRef(0) - clr(0, xt); const n = 400; for (let i = 1; i <= n; i++) { const x = xt * i / n, y = yRef(x) - clr(x, xt); l += Math.hypot(xt / n, y - py); py = y; } return l; };
    let xt = target * 0.8;
    for (let it = 0; it < 8; it++) xt *= target / arc(xt);
    // sample the designed part by arc length
    const y0 = yRef(0) - clr(0, xt);
    const xs = [0], ys = [y0], ls = [0];
    {
      const n = Math.ceil(xt / 0.05);
      let l = 0, py = y0, next = DS;
      for (let i = 1; i <= n; i++) {
        const x = xt * i / n, y = yRef(x) - clr(x, xt);
        const dl = Math.hypot(xt / n, y - py);
        while (l + dl >= next) { const f = (next - l) / dl; xs.push(x - xt / n * (1 - f)); ys.push(py + (y - py) * f); ls.push(next); next += DS; }
        l += dl; py = y;
      }
    }
    // smooth the slope angle along the arc (corners in the clearance curve would be kinks in the snow), re-integrate
    {
      const m = xs.length, b = new Float64Array(m);
      for (let i = 0; i < m - 1; i++) b[i] = Math.atan2(ys[i] - ys[i + 1], xs[i + 1] - xs[i]);
      b[m - 1] = b[m - 2];
      const w = Math.round(4 / DS);
      for (let pass = 0; pass < 3; pass++) {
        const c = Float64Array.from(b);
        for (let i = 0; i < m; i++) { let sum = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(m - 1, i + w); j++) { sum += c[j]; n++; } b[i] = sum / n; }
      }
      for (let i = 1; i < m; i++) { xs[i] = xs[i - 1] + Math.cos(b[i - 1]) * DS; ys[i] = ys[i - 1] - Math.sin(b[i - 1]) * DS; }
    }
    const lt = ls[ls.length - 1];
    const k = xs.length - 1;
    const bt = Math.atan2(ys[k - 1] - ys[k], xs[k] - xs[k - 1]);
    const bL = L.bL * D2R;
    const lHS = Math.max(HS, lt + 1), lTr = lHS + L.r2 * bL, lFlat = lTr + L.flat, lEnd = lFlat + L.riseLen + 40;
    const beta = (l) => {
      if (l < lHS) return bt + (bL - bt) * G.smooth((l - lt) / (lHS - lt));
      if (l < lTr) return bL - (l - lHS) / L.r2;
      if (l < lFlat) return 0;
      return -L.rise * D2R * G.smooth((l - lFlat) / L.riseLen);
    };
    let x = xs[k], y = ys[k];
    for (let l = lt + DS; l <= lEnd; l += DS) {
      const bm = beta(l - DS / 2);
      x += Math.cos(bm) * DS; y -= Math.sin(bm) * DS;
      xs.push(x); ys.push(y); ls.push(l);
    }
    const n = xs.length;
    const X = new Float64Array(xs), Y = new Float64Array(ys), Lr = new Float64Array(ls), B = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); B[i] = Math.atan2(Y[a] - Y[b], X[b] - X[a]); }
    return { x: X, y: Y, b: B, l: Lr, n, lTr, lFlat, lEnd, xt, lt, bt };
  }

  class Hill {
    constructor(def) {
      this.def = def;
      // (the name in the interface; the sign in the arena keeps the Norwegian def.name, see tex.js)
      Object.assign(this, { id: def.id, name: KAL.t(def.name, def.en), K: def.K, HS: def.HS, kPts: def.kPts, meter: def.meter });
      this.I = buildInrun(def.inrun);
      this.gates = def.inrun.gates; this.refGate = def.inrun.ref;
      this.gateStep = def.inrun.gateStep;
    }
    // the landing hill is designed from a reference flight (see G.designHills in jump.js)
    design(ref, weak, target) {
      const def = this.def;
      this.ref = ref;
      this.L = buildLanding(def, ref, weak, target == null ? def.land.target : target);
      // uniform x grid over the landing hill
      const L = this.L, xMax = L.x[L.n - 1];
      const m = Math.floor(xMax / DX) + 1;
      const gy = new Float64Array(m), gb = new Float64Array(m), gl = new Float64Array(m);
      let j = 0;
      for (let i = 0; i < m; i++) {
        const x = i * DX;
        while (j < L.n - 2 && L.x[j + 1] < x) j++;
        const f = G.clamp((x - L.x[j]) / Math.max(1e-9, L.x[j + 1] - L.x[j]), 0, 1);
        gy[i] = L.y[j] + (L.y[j + 1] - L.y[j]) * f;
        gb[i] = L.b[j] + (L.b[j + 1] - L.b[j]) * f;
        gl[i] = L.l[j] + (L.l[j + 1] - L.l[j]) * f;
      }
      this.gy = gy; this.gb = gb; this.gl = gl; this.gm = m; this.xMax = (m - 1) * DX;
      this.kX = this.xAt(def.K); this.hsX = this.xAt(def.HS);
      this.kY = this.groundY(this.kX); this.hsY = this.groundY(this.hsX);
      // the flat outrun runs from outX (end of the transition) to outEndX (start of the counter-slope)
      this.outX = this.xAt(L.lTr); this.outY = this.groundY(this.outX);
      this.outEndX = this.xAt(L.lFlat);
      this.endX = this.xMax;
      // anemometers along the landing hill (fraction of K)
      this.sensors = [0.35, 0.6, 0.85, 1.05, def.HS / def.K + 0.03].map((f) => this.xAt(def.K * f));
      return this;
    }
    // ---- inrun (s = arc length from the edge, upwards) ----
    gateS(g) { const I = this.def.inrun; return I.gate0 + (G.clamp(g, 1, I.gates) - 1) * I.gateStep; }
    inrun(s) {
      const I = this.I, f = G.clamp(s, 0, I.top) / DS, i = Math.min(I.n - 2, Math.floor(f)), t = f - i;
      return { x: I.x[i] + (I.x[i + 1] - I.x[i]) * t, y: I.y[i] + (I.y[i + 1] - I.y[i]) * t, a: I.a[i] + (I.a[i + 1] - I.a[i]) * t, k: I.k[i] };
    }
    // ---- landing hill (by horizontal x) ----
    _gi(x) { const f = G.clamp(x, 0, this.xMax) / DX; const i = Math.min(this.gm - 2, Math.floor(f)); return [i, f - i]; }
    groundY(x) {
      if (x < 0) return this.gy[0];                 // under the table: the knoll base
      const [i, t] = this._gi(x); return this.gy[i] + (this.gy[i + 1] - this.gy[i]) * t;
    }
    slope(x) { if (x < 0) return this.gb[0]; const [i, t] = this._gi(x); return this.gb[i] + (this.gb[i + 1] - this.gb[i]) * t; }
    dist(x) { if (x <= 0) return 0; const [i, t] = this._gi(x); return this.gl[i] + (this.gl[i + 1] - this.gl[i]) * t; }
    xAt(l) {
      const a = this.gl;
      let lo = 0, hi = this.gm - 1;
      if (l <= 0) return 0;
      if (l >= a[hi]) return this.xMax;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] < l) lo = m; else hi = m; }
      return (lo + (l - a[lo]) / Math.max(1e-9, a[hi] - a[lo])) * DX;
    }
    // ground point and slope by arc length l
    atDist(l) { const x = this.xAt(l); return { x, y: this.groundY(x), b: this.slope(x) }; }
    // half width of the prepared landing hill at x
    halfWidth(x) {
      const l = this.dist(x) / this.K, W = this.def.width;
      if (l <= W[0][0]) return W[0][1] / 2;
      for (let i = 1; i < W.length; i++) if (l <= W[i][0]) return G.lerp(W[i - 1][1], W[i][1], (l - W[i - 1][0]) / (W[i][0] - W[i - 1][0])) / 2;
      return W[W.length - 1][1] / 2;
    }
    // points for a distance
    distPoints(d) { return Math.max(0, this.kPts + (d - this.K) * this.meter); }
  }
  G.Hill = Hill;
  G.HILLS = {};
  for (const d of G.HILL_DEFS) G.HILLS[d.id] = new Hill(d);   // landing hills are designed once jump.js has loaded
})();
