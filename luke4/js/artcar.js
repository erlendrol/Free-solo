'use strict';
/* Vehicles. Traffic (rear and front views) goes into the atlas as three layers: body (tinted per car), details
   (glass, tyres, plates) and lights (emissive). The player's car is painted larger into its own texture: five
   yaw poses from behind, each with a light layer, from a few measurements per model (no real makes). */
(function () {
  const G = window.G;
  const A = G.art;
  const TAU = Math.PI * 2;
  const FONT = "Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

  // ---------------- traffic ----------------
  A.paintTraffic = function (def) {
    const { rr, lg, rg, poly } = A.h;
    // a generic rear: body silhouette from half-widths at heights (metres), painted in px/m scale k
    const car = (name, mw, mh, shape, opts) => {
      const k = 128 / Math.max(mw, mh * 0.62);
      const W = Math.ceil(mw * k) + 8, H = Math.ceil(mh * k) + 6;
      const X = (m) => W / 2 + m * k, Y = (m) => H - 3 - m * k;
      const outline = (c, sc) => {
        c.beginPath();
        shape.forEach(([hx, y], i) => (i ? c.lineTo(X(hx * sc), Y(y)) : c.moveTo(X(hx * sc), Y(y))));
        for (let i = shape.length - 1; i >= 0; i--) c.lineTo(X(-shape[i][0] * sc), Y(shape[i][1]));
        c.closePath();
      };
      const tails = [];
      def(name + '_b', W, H, mw, mh, (c) => {
        outline(c, 1);
        c.fillStyle = '#e6e6e6'; c.fill();
        c.save(); outline(c, 1); c.clip();
        c.fillStyle = lg(c, 0, Y(mh), 0, Y(0), [[0, 'rgba(255,255,255,0.5)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.35)']]); c.fillRect(0, 0, W, H);
        c.fillStyle = lg(c, 0, 0, W, 0, [[0, 'rgba(0,0,0,0.25)'], [0.15, 'rgba(0,0,0,0)'], [0.85, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.25)']]); c.fillRect(0, 0, W, H);
        c.restore();
      });
      def(name + '_d', W, H, mw, mh, (c) => {
        // tyres
        c.fillStyle = '#121316';
        for (const s of [-1, 1]) { rr(c, X(s * (mw / 2 - 0.22)) - 0.13 * k, Y(0.34), 0.26 * k, 0.34 * k, 4); c.fill(); }
        // glass
        if (opts.glass) {
          const [b, t, y0, y1] = opts.glass;
          c.fillStyle = lg(c, 0, Y(y1), 0, Y(y0), [[0, '#2b3443'], [1, '#0d1118']]);
          poly(c, [[X(-b), Y(y0)], [X(-t), Y(y1)], [X(t), Y(y1)], [X(b), Y(y0)]]); c.fill();
          c.fillStyle = 'rgba(200,220,255,0.12)'; poly(c, [[X(-b * 0.4), Y(y0)], [X(-t * 0.1), Y(y1)], [X(t * 0.15), Y(y1)], [X(-b * 0.15), Y(y0)]]); c.fill();
          c.fillStyle = 'rgba(240,245,253,0.9)'; c.fillRect(X(-t), Y(y1) - 4, (2 * t) * k, 4);     // snow on the roof
        }
        // bumper
        c.fillStyle = '#2a2c31'; rr(c, X(-mw / 2 + 0.06), Y(opts.bumper || 0.42), (mw - 0.12) * k, ((opts.bumper || 0.42) - 0.2) * k, 4); c.fill();
        // plate
        c.fillStyle = '#f4f4f0'; rr(c, X(-0.26), Y(opts.plate || 0.5), 0.52 * k, 0.11 * k, 2); c.fill();
        c.fillStyle = '#2a4fa0'; c.fillRect(X(-0.26), Y(opts.plate || 0.5), 0.05 * k, 0.11 * k);
        c.fillStyle = '#1a1a1a'; c.font = `700 ${Math.round(0.08 * k)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(opts.plateTxt || 'EL 24 121', X(0.02), Y((opts.plate || 0.5) - 0.055));
        // salt and slush on the lower part
        c.fillStyle = 'rgba(160,150,135,0.35)'; c.fillRect(X(-mw / 2), Y(0.36), mw * k, 0.16 * k);
        if (opts.extra) opts.extra(c, X, Y, k, W, H);
      });
      def(name + '_l', W, H, mw, mh, (c) => {
        c.fillStyle = '#ff2a1a';
        for (const [x0, y0, x1, y1] of opts.lights) {
          rr(c, X(x0), Y(y1), (x1 - x0) * k, (y1 - y0) * k, 3); c.fill();
          rr(c, X(-x1), Y(y1), (x1 - x0) * k, (y1 - y0) * k, 3); c.fill();
          tails.push([(W / 2 + ((x0 + x1) / 2) * k) / W, (H - 3 - ((y0 + y1) / 2) * k) / H]);
          tails.push([(W / 2 - ((x0 + x1) / 2) * k) / W, (H - 3 - ((y0 + y1) / 2) * k) / H]);
        }
        c.fillStyle = 'rgba(255,240,220,0.7)'; c.fillRect(X(-0.2), Y((opts.plate || 0.5) + 0.02), 0.4 * k, 0.02 * k);
        if (opts.extraL) opts.extraL(c, X, Y, k);
      });
      A.frames[name + '_b'].tails = tails;
    };
    car('car', 1.82, 1.46, [[0.82, 0.22], [0.9, 0.5], [0.88, 0.8], [0.8, 0.92], [0.66, 1.0], [0.56, 1.4], [0, 1.46]], { glass: [0.64, 0.5, 0.98, 1.36], lights: [[0.56, 0.78, 0.86, 0.92]], plate: 0.56 });
    car('estate', 1.86, 1.52, [[0.84, 0.22], [0.91, 0.5], [0.9, 0.84], [0.84, 0.96], [0.74, 1.0], [0.66, 1.46], [0, 1.52]], { glass: [0.7, 0.62, 1.0, 1.42], lights: [[0.7, 0.66, 0.9, 1.3]], plate: 0.56 });
    car('suv', 1.95, 1.78, [[0.86, 0.3], [0.96, 0.6], [0.95, 1.0], [0.86, 1.1], [0.78, 1.14], [0.7, 1.7], [0, 1.78]], { glass: [0.74, 0.66, 1.16, 1.62], lights: [[0.74, 0.86, 0.95, 1.2]], plate: 0.66, bumper: 0.5 });
    car('van', 2.0, 2.15, [[0.92, 0.3], [0.98, 0.6], [0.98, 2.0], [0.9, 2.15], [0, 2.15]], { glass: [0.8, 0.8, 1.5, 1.95], lights: [[0.84, 0.5, 0.98, 1.1]], plate: 0.5, bumper: 0.5,
      extra: (c, X, Y, k) => { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(X(-0.01), Y(1.95), 0.02 * k, 1.5 * k); } });
    car('truck', 2.55, 4.0, [[1.24, 0.6], [1.27, 0.7], [1.27, 3.95], [1.22, 4.0], [0, 4.0]], { lights: [[0.82, 0.62, 1.2, 0.78]], plate: 0.72, bumper: 0.66,
      extra: (c, X, Y, k, W, H) => {
        c.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 1; i < 8; i++) c.fillRect(X(-1.27 + i * 0.32), Y(3.9), 2, 3.1 * k);
        c.fillStyle = '#2a2c31'; c.fillRect(X(-0.02), Y(3.9), 0.04 * k, 3.1 * k);
        c.fillStyle = 'rgba(160,150,135,0.45)'; c.fillRect(X(-1.27), Y(1.5), 2.54 * k, 0.8 * k);
        // red/white contour markings (retroreflective)
        for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#d22' : '#eee'; c.fillRect(X(-1.2 + i * 0.2), Y(0.95), 0.2 * k, 0.07 * k); }
        c.fillStyle = 'rgba(240,245,253,0.95)'; c.fillRect(X(-1.27), Y(4.0), 2.54 * k, 0.06 * k);
      } });
    car('timber', 2.55, 3.6, [[1.24, 0.6], [1.27, 0.7], [1.27, 1.1], [0, 1.1]], { lights: [[0.82, 0.62, 1.2, 0.78]], plate: 0.72, bumper: 0.66,
      extra: (c, X, Y, k) => {
        c.fillStyle = '#3a3d44'; c.fillRect(X(-1.25), Y(3.4), 0.1 * k, 2.3 * k); c.fillRect(X(1.15), Y(3.4), 0.1 * k, 2.3 * k);
        for (let row = 0; row < 7; row++) for (let i = 0; i < 9 - (row % 2); i++) {
          const x = -1.08 + i * 0.27 + (row % 2) * 0.135, y = 1.25 + row * 0.3;
          c.fillStyle = '#6b4c33'; c.beginPath(); c.arc(X(x), Y(y), 0.14 * k, 0, TAU); c.fill();
          c.fillStyle = '#c99d6c'; c.beginPath(); c.arc(X(x), Y(y), 0.11 * k, 0, TAU); c.fill();
        }
        c.fillStyle = 'rgba(240,245,253,0.95)'; c.fillRect(X(-1.1), Y(3.35), 2.2 * k, 0.1 * k);
      } });
    car('bus', 2.55, 3.45, [[1.22, 0.4], [1.27, 0.6], [1.27, 3.3], [1.18, 3.45], [0, 3.45]], { glass: [1.1, 1.08, 2.3, 3.1], lights: [[0.9, 0.7, 1.2, 1.25]], plate: 0.7, bumper: 0.6,
      extra: (c, X, Y, k) => { c.fillStyle = '#1d2026'; c.fillRect(X(-0.9), Y(2.0), 1.8 * k, 0.9 * k); for (let i = 0; i < 10; i++) { c.fillStyle = '#3a3d44'; c.fillRect(X(-0.85), Y(1.95 - i * 0.08), 1.7 * k, 0.03 * k); } } });
    car('plough', 3.1, 3.4, [[1.0, 0.7], [1.05, 0.8], [1.05, 3.0], [0.95, 3.1], [0, 3.1]], { lights: [[0.7, 0.75, 1.0, 0.95]], plate: 0.85, bumper: 0.8, plateTxt: 'BRØYTING',
      extra: (c, X, Y, k) => {
        // sand spreader, yellow cab glimpsed above, the blade sticking out to the right, chevrons
        c.fillStyle = '#e0a41c'; c.fillRect(X(-1.0), Y(3.0), 2.0 * k, 1.1 * k);
        c.fillStyle = '#2b2d33'; c.fillRect(X(-0.8), Y(1.85), 1.6 * k, 0.8 * k);
        c.fillStyle = '#3a3d44'; poly(c, [[X(1.0), Y(0.9)], [X(1.55), Y(0.25)], [X(1.55), Y(0.85)], [X(1.0), Y(1.25)]]); c.fill();
        for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f2c21a' : '#1a1a1a'; poly(c, [[X(-1.0 + i * 0.25), Y(1.6)], [X(-0.85 + i * 0.25), Y(1.6)], [X(-0.95 + i * 0.25), Y(1.2)], [X(-1.1 + i * 0.25), Y(1.2)]]); c.fill(); }
        c.fillStyle = '#333'; c.fillRect(X(-0.75), Y(3.4), 0.3 * k, 0.4 * k); c.fillRect(X(0.45), Y(3.4), 0.3 * k, 0.4 * k);
      },
      extraL: (c, X, Y, k) => { c.fillStyle = '#ffa21a'; rr(c, X(-0.75), Y(3.38), 0.3 * k, 0.22 * k, 6); c.fill(); rr(c, X(0.45), Y(3.38), 0.3 * k, 0.22 * k, 6); c.fill(); } });
    A.frames.plough_b.beacons = [[(A.frames.plough_b.w / 2 - 0.6 * (128 / 3.1)) / A.frames.plough_b.w, 0.07], [(A.frames.plough_b.w / 2 + 0.6 * (128 / 3.1)) / A.frames.plough_b.w, 0.07]];
    // fronts (oncoming): headlights as the light layer
    const front = (name, mw, mh, shape, glass, lamps) => {
      const k = 128 / Math.max(mw, mh * 0.62);
      const W = Math.ceil(mw * k) + 8, H = Math.ceil(mh * k) + 6;
      const X = (m) => W / 2 + m * k, Y = (m) => H - 3 - m * k;
      const heads = [];
      def(name + '_b', W, H, mw, mh, (c) => {
        c.beginPath(); shape.forEach(([hx, y], i) => (i ? c.lineTo(X(hx), Y(y)) : c.moveTo(X(hx), Y(y)))); for (let i = shape.length - 1; i >= 0; i--) c.lineTo(X(-shape[i][0]), Y(shape[i][1])); c.closePath();
        c.fillStyle = '#dadada'; c.fill();
      });
      def(name + '_d', W, H, mw, mh, (c) => {
        const [b, t, y0, y1] = glass;
        c.fillStyle = '#111620'; poly(c, [[X(-b), Y(y0)], [X(-t), Y(y1)], [X(t), Y(y1)], [X(b), Y(y0)]]); c.fill();
        c.fillStyle = '#1b1d22'; rr(c, X(-0.4), Y(0.62), 0.8 * k, 0.2 * k, 3); c.fill();
        c.fillStyle = '#121316'; for (const s of [-1, 1]) { rr(c, X(s * (mw / 2 - 0.22)) - 0.13 * k, Y(0.32), 0.26 * k, 0.32 * k, 4); c.fill(); }
        c.fillStyle = 'rgba(240,245,253,0.9)'; c.fillRect(X(-t), Y(y1) - 4, 2 * t * k, 4);
      });
      def(name + '_l', W, H, mw, mh, (c) => {
        for (const [x0, y0, x1, y1] of lamps) {
          for (const s of [-1, 1]) { c.fillStyle = '#ffffff'; rr(c, X(s > 0 ? x0 : -x1), Y(y1), (x1 - x0) * k, (y1 - y0) * k, 4); c.fill(); heads.push([(W / 2 + s * ((x0 + x1) / 2) * k) / W, (H - 3 - ((y0 + y1) / 2) * k) / H]); }
        }
      });
      A.frames[name + '_b'].heads = heads;
    };
    front('carF', 1.82, 1.46, [[0.84, 0.25], [0.9, 0.55], [0.86, 0.8], [0.66, 0.95], [0.56, 1.4], [0, 1.46]], [0.7, 0.52, 0.98, 1.34], [[0.56, 0.64, 0.84, 0.76]]);
    front('suvF', 1.95, 1.78, [[0.88, 0.3], [0.96, 0.6], [0.94, 1.0], [0.8, 1.1], [0.7, 1.7], [0, 1.78]], [0.76, 0.66, 1.12, 1.62], [[0.6, 0.8, 0.9, 0.94]]);
    front('truckF', 2.55, 3.4, [[1.2, 0.4], [1.25, 0.6], [1.25, 3.2], [1.1, 3.4], [0, 3.4]], [1.12, 1.08, 1.7, 2.9], [[0.8, 0.7, 1.15, 0.86]]);
  };

  // ---------------- the player's car ----------------
  // Measurements (metres, half-widths at heights) per model. lights: tail light shapes; brake3: third brake light;
  // exhaust: tips [x, y, rx, ry]; glass: [bottom half-width, top half-width, y0, y1]; bubble: double-bubble roof.
  const MODELS = {
    jerv: {
      body: [[0.8, 0.17], [0.9, 0.3], [0.95, 0.5], [0.92, 0.62], [0.84, 0.74], [0.74, 0.8], [0.58, 0.86], [0.47, 1.18], [0.3, 1.25], [0, 1.27]],
      glass: [0.4, 0.33, 0.9, 1.14], deck: 0.8,
      lights: [{ k: 'oval', x: 0.66, y: 0.66, w: 0.33, h: 0.11 }], brake3: [0, 1.2, 0.3, 0.025],
      exhaust: [[0.08, 0.25, 0.07, 0.045], [-0.08, 0.25, 0.07, 0.045]], spoiler: [0.6, 0.8, 0.84], plate: [0, 0.43],
      diffuser: 0.5, vents: true,
    },
    falk: {
      body: [[0.78, 0.18], [0.88, 0.36], [0.91, 0.52], [0.88, 0.66], [0.8, 0.8], [0.68, 0.88], [0.6, 0.92], [0.5, 1.2], [0.36, 1.26], [0.2, 1.29], [0.05, 1.26], [0, 1.26]],
      glass: [0.6, 0.4, 0.9, 1.18], deck: 0.86, bubble: true,
      lights: [{ k: 'L', x0: 0.42, x1: 0.86, y: 0.76, h: 0.075, drop: 0.16 }], brake3: [0, 1.2, 0.22, 0.02],
      exhaust: [[0.5, 0.23, 0.055, 0.05], [0.37, 0.23, 0.055, 0.05], [-0.37, 0.23, 0.055, 0.05], [-0.5, 0.23, 0.055, 0.05]], spoiler: [0.5, 0.86, 0.885], plate: [0, 0.6],
      diffuser: 0.3,
    },
    orn: {
      body: [[0.8, 0.18], [0.9, 0.34], [0.92, 0.48], [0.9, 0.64], [0.86, 0.78], [0.8, 0.84], [0.7, 0.88], [0.56, 1.26], [0.3, 1.32], [0, 1.33]],
      glass: [0.64, 0.5, 0.9, 1.24], deck: 0.84,
      lights: [{ k: 'split', x0: 0.5, x1: 0.88, y0: 0.62, y1: 0.77 }], brake3: [0, 1.22, 0.34, 0.02],
      exhaust: [[0.52, 0.22, 0.05, 0.045], [0.41, 0.22, 0.05, 0.045], [-0.41, 0.22, 0.05, 0.045], [-0.52, 0.22, 0.05, 0.045]], spoiler: [0.62, 0.84, 0.86], plate: [0, 0.45],
      diffuser: 0.2, trunk: true,
    },
    stille: {
      body: [[0.82, 0.2], [0.93, 0.36], [0.97, 0.52], [0.93, 0.68], [0.86, 0.8], [0.74, 0.86], [0.6, 0.9], [0.48, 1.28], [0.3, 1.34], [0, 1.36]],
      glass: [0.56, 0.42, 0.92, 1.26], deck: 0.86,
      lights: [{ k: 'bar', x: 0.86, y: 0.78, h: 0.045 }], brake3: [0, 1.28, 0.3, 0.018],
      exhaust: [], spoiler: null, plate: [0, 0.46], diffuser: 0.6,
    },
  };
  A.MODELS = MODELS;
  const CW = 816, CH = 448, SC = 320;            // cell size, pixels per metre
  A.CAR_CELL = { w: CW, h: CH, sc: SC, gy: CH - 10 };

  // k < 1: a smaller copy (the other cars in a race on several devices); the frames are fractions of the sheet, so
  // they are the same at any k
  A.paintCar = function (carId, color, k) {
    const M = MODELS[carId];
    const { rr, lg, rg, poly } = A.h;
    k = k || 1;
    const [cv, c] = G.makeCanvas(4096 * k, 1024 * k);
    if (k !== 1) c.scale(k, k);
    const base = G.hex(color);
    const shade = (f, a) => `rgba(${Math.round(G.clamp(base[0] * f, 0, 1) * 255)},${Math.round(G.clamp(base[1] * f, 0, 1) * 255)},${Math.round(G.clamp(base[2] * f, 0, 1) * 255)},${a == null ? 1 : a})`;
    const frames = [], lightsF = [], meta = [];
    for (let pi = 0; pi < 5; pi++) {
      const pose = pi - 2;
      const ox = pi * CW, oy = 0;
      const sx = 1 - Math.abs(pose) * 0.045, shift = pose * 0.075;
      const X = (m) => ox + CW / 2 + (m * sx + shift) * SC, Y = (m) => oy + CH - 10 - m * SC;
      const XL = (m) => X(m), LY = (m) => Y(m) + CH;     // light layer one row down
      const sideDir = pose > 0 ? -1 : 1;                 // which flank we see
      const sideW = Math.abs(pose) * 0.085;
      // the body outline, rounded through the measured points (quadratic curves via the midpoints)
      const outline = (cc, yoff, grow) => {
        const B = M.body, pts = [];
        for (const [hx, y] of B) pts.push([X(hx + (grow || 0)), Y(y) + yoff]);
        for (let i = B.length - 1; i >= 0; i--) pts.push([X(-B[i][0] - (grow || 0)), Y(B[i][1]) + yoff]);
        const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        cc.beginPath();
        const m0 = mid(pts[n - 1], pts[0]);
        cc.moveTo(m0[0], m0[1]);
        for (let i = 0; i < n; i++) { const p1 = pts[i], m = mid(p1, pts[(i + 1) % n]); cc.quadraticCurveTo(p1[0], p1[1], m[0], m[1]); }
        cc.closePath();
      };
      c.save();
      c.beginPath(); c.rect(ox, oy, CW, CH); c.clip();
      // tyres (rear), and the front tyre peeking out on the flank we see
      for (const s of [-1, 1]) {
        c.fillStyle = '#0d0e11'; rr(c, X(s * 0.76) - 0.15 * SC, Y(0.38), 0.3 * SC, 0.38 * SC, 14); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.07)'; for (let k = 0; k < 5; k++) c.fillRect(X(s * 0.76) - 0.12 * SC + k * 0.06 * SC, Y(0.3), 0.025 * SC, 0.26 * SC);
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(X(s * 0.76) - 0.15 * SC + 4, Y(0.38) + 6, 3, 0.3 * SC);
      }
      if (pose) { c.fillStyle = '#0d0e11'; rr(c, X(sideDir * (0.84 + sideW * 2.2)) - 0.1 * SC, Y(0.3), 0.2 * SC, 0.3 * SC, 10); c.fill(); }
      // the flank (lower body only), seen when the car is yawed
      if (pose) {
        const B = M.body.filter(([, y]) => y <= M.deck + 0.04);
        const pts = [];
        for (const [hx, y] of B) pts.push([X(sideDir * (hx - 0.02)), Y(y)]);
        for (let i = B.length - 1; i >= 0; i--) { const [hx, y] = B[i]; pts.push([X(sideDir * (hx + sideW * 1.5 * Math.min(1, (y + 0.2) / 0.7))), Y(y) + 3]); }
        const n = pts.length, mid = (p1, p2) => [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
        c.beginPath();
        const m0 = mid(pts[n - 1], pts[0]); c.moveTo(m0[0], m0[1]);
        for (let i = 0; i < n; i++) { const p1 = pts[i], m = mid(p1, pts[(i + 1) % n]); c.quadraticCurveTo(p1[0], p1[1], m[0], m[1]); }
        c.closePath();
        c.fillStyle = lg(c, 0, Y(M.deck), 0, Y(0.15), [[0, shade(0.8)], [0.5, shade(0.62)], [1, shade(0.4)]]); c.fill();
      }
      // body
      outline(c, 0);
      c.fillStyle = shade(1); c.fill();
      c.save(); outline(c, 0); c.clip();
      c.fillStyle = lg(c, 0, Y(1.3), 0, Y(0.15), [[0, 'rgba(255,255,255,0.28)'], [0.38, 'rgba(255,255,255,0.12)'], [0.42, 'rgba(0,0,0,0)'], [0.7, 'rgba(0,0,0,0.12)'], [1, 'rgba(0,0,0,0.5)']]);
      c.fillRect(ox, oy, CW, CH);
      c.fillStyle = lg(c, X(-0.95), 0, X(0.95), 0, [[0, 'rgba(0,0,0,0.42)'], [0.12, 'rgba(0,0,0,0.05)'], [0.5, 'rgba(255,255,255,0.05)'], [0.88, 'rgba(0,0,0,0.05)'], [1, 'rgba(0,0,0,0.42)']]);
      c.fillRect(ox, oy, CW, CH);
      // a long highlight along the shoulder, and the reflection of the sky on the deck
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(X(-0.82), Y(M.deck - 0.04), 1.64 * SC * sx, 3);
      c.fillStyle = 'rgba(190,210,255,0.14)'; c.fillRect(X(-0.8), Y(M.deck + 0.02), 1.6 * SC * sx, 0.05 * SC);
      c.restore();
      // the glasshouse
      const [gb, gt, gy0, gy1] = M.glass;
      c.fillStyle = lg(c, 0, Y(gy1), 0, Y(gy0), [[0, '#39455a'], [0.5, '#1a2130'], [1, '#0b0e14']]);
      poly(c, [[X(-gb), Y(gy0)], [X(-gt), Y(gy1)], [X(gt), Y(gy1)], [X(gb), Y(gy0)]]); c.fill();
      c.fillStyle = 'rgba(210,225,255,0.16)'; poly(c, [[X(-gb * 0.55), Y(gy0)], [X(-gt * 0.1), Y(gy1)], [X(gt * 0.18), Y(gy1)], [X(-gb * 0.25), Y(gy0)]]); c.fill();
      c.fillStyle = 'rgba(210,225,255,0.08)'; poly(c, [[X(gb * 0.35), Y(gy0)], [X(gt * 0.55), Y(gy1)], [X(gt * 0.68), Y(gy1)], [X(gb * 0.5), Y(gy0)]]); c.fill();
      // the roof seen from slightly above: a soft sheen; mirrors sticking out at the base of the glass
      c.fillStyle = lg(c, 0, Y(M.body[M.body.length - 1][1]), 0, Y(gy1), [[0, 'rgba(255,255,255,0.32)'], [1, 'rgba(255,255,255,0.04)']]);
      poly(c, [[X(-gt * 1.05), Y(gy1)], [X(-gt * 0.7), Y(M.body[M.body.length - 1][1] - 0.01)], [X(gt * 0.7), Y(M.body[M.body.length - 1][1] - 0.01)], [X(gt * 1.05), Y(gy1)]]); c.fill();
      for (const sd of [-1, 1]) {
        const mx = X(sd * (gb + 0.2)), my = Y(gy0 + 0.08);
        c.fillStyle = '#15171c'; c.fillRect(Math.min(mx, X(sd * gb)), my - 0.008 * SC, Math.abs(X(sd * gb) - mx), 0.016 * SC);
        c.fillStyle = shade(0.85); rr(c, mx - 0.055 * SC, my - 0.035 * SC, 0.11 * SC, 0.07 * SC, 5); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(mx - 0.045 * SC, my - 0.03 * SC, 0.09 * SC, 2);
      }
      // a crease between the upper body and the bumper
      c.save(); outline(c, 0); c.clip();
      c.fillStyle = 'rgba(0,0,0,0.38)'; c.fillRect(X(-0.95), Y(0.37), 1.9 * SC * sx, 3);
      c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(X(-0.95), Y(0.37) - 3, 1.9 * SC * sx, 2);
      c.restore();
      // third brake light housing, dark
      if (M.brake3) { const [bx, by, bw, bh] = M.brake3; c.fillStyle = '#2a1010'; rr(c, X(bx - bw / 2), Y(by + bh / 2), bw * SC * sx, bh * SC, 3); c.fill(); }
      // roof: snow dusting, the double bubble
      c.fillStyle = 'rgba(240,245,253,0.92)';
      const rt = M.body[M.body.length - 1][1];
      c.beginPath(); c.ellipse(X(0), Y(rt) + 2, gt * SC * sx * 0.9, 5, 0, Math.PI, TAU); c.fill();
      if (M.bubble) { c.fillStyle = shade(0.75); c.fillRect(X(-0.015), Y(rt), 0.03 * SC, 0.05 * SC); }
      // engine vents (mid-engine cover)
      if (M.vents) { for (let i = 0; i < 7; i++) { c.fillStyle = 'rgba(0,0,0,0.55)'; rr(c, X(-0.3 + i * 0.09), Y(0.84) - 2, 0.06 * SC * sx, 0.035 * SC, 3); c.fill(); } }
      // trunk shut line
      if (M.trunk) { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(X(-0.62), Y(0.86)); c.lineTo(X(-0.66), Y(0.58)); c.lineTo(X(0.66), Y(0.58)); c.lineTo(X(0.62), Y(0.86)); c.stroke(); }
      // spoiler lip
      if (M.spoiler) { const [sw, y0, y1] = M.spoiler; c.fillStyle = shade(0.82); rr(c, X(-sw), Y(y1), 2 * sw * SC * sx, (y1 - y0) * SC + 3, 3); c.fill(); c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(X(-sw), Y(y1), 2 * sw * SC * sx, 2); }
      // tail lights (off state: dark red glass with a chrome rim)
      const lightPath = (cc, L, yo, grow) => {
        cc.beginPath();
        const g = grow || 0;
        for (const s of [-1, 1]) {
          if (L.k === 'oval') { cc.ellipse(X(s * L.x), Y(L.y) + yo, (L.w / 2 + g) * SC * sx, (L.h / 2 + g) * SC, 0, 0, TAU); }
          else if (L.k === 'L') {
            const xa = X(s * L.x0), xb = X(s * L.x1);
            const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
            cc.rect(x0 - g * SC, Y(L.y + L.h / 2 + g) + yo, x1 - x0 + 2 * g * SC, (L.h + 2 * g) * SC);
            const ox2 = s > 0 ? x1 - 0.07 * SC : x0;
            cc.rect(ox2 - g * SC, Y(L.y) + yo, 0.07 * SC + 2 * g * SC, (L.drop + g) * SC);
          } else if (L.k === 'split') {
            const xa = X(s * L.x0), xb = X(s * L.x1);
            cc.rect(Math.min(xa, xb) - g * SC, Y(L.y1 + g) + yo, Math.abs(xb - xa) + 2 * g * SC, (L.y1 - L.y0 + 2 * g) * SC);
          }
        }
        if (L.k === 'bar') { cc.rect(X(-L.x) - g * SC, Y(L.y + L.h / 2 + g) + yo, 2 * L.x * SC * sx + 2 * g * SC, (L.h + 2 * g) * SC); cc.rect(X(-L.x), Y(L.y + 0.09) + yo, 0.12 * SC, 0.1 * SC); cc.rect(X(L.x) - 0.12 * SC, Y(L.y + 0.09) + yo, 0.12 * SC, 0.1 * SC); }
      };
      for (const L of M.lights) {
        lightPath(c, L, 0, 0.012); c.fillStyle = '#c7ccd4'; c.fill();
        const ly = L.y != null ? L.y : (L.y0 + L.y1) / 2;
        lightPath(c, L, 0, 0); c.fillStyle = lg(c, 0, Y(ly + 0.08), 0, Y(ly - 0.08), [[0, '#6a1410'], [1, '#2a0606']]); c.fill();
      }
      // lower bumper, diffuser, exhausts, plate
      c.fillStyle = '#16171b';
      rr(c, X(-M.diffuser - 0.2), Y(0.3), (2 * M.diffuser + 0.4) * SC * sx, 0.14 * SC, 8); c.fill();
      for (let i = -3; i <= 3; i++) { c.fillStyle = '#2a2c32'; c.fillRect(X(i * M.diffuser / 3.5), Y(0.3), 4, 0.12 * SC); }
      for (const [ex, ey, erx, ery] of M.exhaust) {
        c.fillStyle = lg(c, 0, Y(ey + ery), 0, Y(ey - ery), [[0, '#e8ebf0'], [0.5, '#8d939c'], [1, '#cfd4da']]);
        c.beginPath(); c.ellipse(X(ex), Y(ey), erx * SC * sx, ery * SC, 0, 0, TAU); c.fill();
        c.fillStyle = '#050506'; c.beginPath(); c.ellipse(X(ex), Y(ey), erx * SC * sx * 0.72, ery * SC * 0.7, 0, 0, TAU); c.fill();
      }
      const [px, py] = M.plate;
      c.fillStyle = '#f5f5f1'; rr(c, X(px - 0.26), Y(py + 0.06), 0.52 * SC * sx, 0.11 * SC, 4); c.fill();
      c.fillStyle = '#2546a0'; c.fillRect(X(px - 0.26), Y(py + 0.06), 0.055 * SC, 0.11 * SC);
      c.fillStyle = '#d33'; c.fillRect(X(px - 0.255), Y(py + 0.045), 0.045 * SC, 0.03 * SC);
      c.fillStyle = '#111'; c.font = `800 ${Math.round(0.075 * SC)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('JUL 24', X(px + 0.025), Y(py) + 1);
      // salt spray and a little snow on the lower edges
      c.save(); outline(c, 0); c.clip();
      c.fillStyle = lg(c, 0, Y(0.42), 0, Y(0.16), [[0, 'rgba(150,140,125,0)'], [1, 'rgba(150,140,125,0.4)']]); c.fillRect(ox, Y(0.42), CW, 0.26 * SC);
      c.restore();
      c.restore();
      // ---- light layer (second row) ----
      c.save();
      c.beginPath(); c.rect(ox, CH, CW, CH); c.clip();
      for (const L of M.lights) {
        lightPath(c, L, CH, 0.008); c.fillStyle = 'rgba(255,40,20,0.55)'; c.fill();
        lightPath(c, L, CH, 0); c.fillStyle = '#ff2a12'; c.fill();
        lightPath(c, L, CH, -0.018); c.fillStyle = '#ff9a7a'; c.fill();
      }
      c.fillStyle = 'rgba(255,245,230,0.85)'; c.fillRect(X(px - 0.2), Y(py + 0.075) + CH, 0.4 * SC * sx, 3);
      c.restore();
      const f = (x, y) => ({ u0: (x + 0.5) / 4096, v0: (y + 0.5) / 1024, u1: (x + CW - 0.5) / 4096, v1: (y + CH - 0.5) / 1024 });
      frames.push(f(ox, 0)); lightsF.push(f(ox, CH));
      // glow positions (fractions of the cell) for brake halos, third light and exhaust tips
      const fx = (m) => (CW / 2 + (m * sx + shift) * SC) / CW, fy = (m) => (CH - 10 - m * SC) / CH;
      const tails = [];
      for (const L of M.lights) {
        if (L.k === 'bar') { for (const t of [-0.8, -0.4, 0, 0.4, 0.8]) tails.push([fx(t * L.x), fy(L.y)]); }
        else { const lx = L.x != null ? L.x : (L.x0 + L.x1) / 2, ly = L.y != null ? L.y : (L.y0 + L.y1) / 2; tails.push([fx(-lx), fy(ly)], [fx(lx), fy(ly)]); }
      }
      meta.push({ tails, brake3: M.brake3 ? [fx(M.brake3[0]), fy(M.brake3[1]), M.brake3[2] * sx] : null, exhaust: M.exhaust.map(([ex, ey]) => [fx(ex), fy(ey)]) });
    }
    return { canvas: cv, frames, lights: lightsF, meta, cell: { w: CW, h: CH, sc: SC, gy: CH - 10 } };
  };
})();
