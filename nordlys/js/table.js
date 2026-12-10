'use strict';
/* Table layout data (internal pixels, 256 x 640, y grows towards the player).
   Pure data + small geometry helpers; also loaded by the headless test tools. */
(function () {
  const G = (window.G = window.G || {});

  function arc(cx, cy, r, a0, a1, stepDeg) {
    const pts = [];
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (stepDeg || 6)));
    for (let i = 0; i <= n; i++) {
      const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return pts;
  }

  // n targets spread along the face e->f, standing `off` px in front of it (towards the playfield)
  function bank(e, f, n, off, ids) {
    const dx = f[0] - e[0], dy = f[1] - e[1], len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len, nx = uy, ny = -ux; // left normal of e->f faces the playfield here
    const gap = 2, w = (len - gap * (n + 1)) / n;
    const out = [];
    for (let i = 0; i < n; i++) {
      const t0 = gap + i * (w + gap), t1 = t0 + w;
      out.push({
        id: ids[i],
        a: [e[0] + ux * t0 - nx * off, e[1] + uy * t0 - ny * off],
        b: [e[0] + ux * t1 - nx * off, e[1] + uy * t1 - ny * off],
      });
    }
    return out;
  }

  // top of the cabinet: rounded corners and a flat ceiling, so a launched ball leaves the curve
  // and drops into the top lanes depending on its speed
  const TOP = [[8, 64], ...arc(52, 64, 44, 180, 270, 6).slice(1), ...arc(200, 68, 48, 270, 360, 6)];

  const T = {
    W: 256, H: 640,
    drainY: 652,
    ballR: 4.5,

    // ---------- solid walls (polylines; rad = half thickness for collision) ----------
    walls: [
      // outer boundary: left wall, top arch, shooter lane, lane bottom, inner lane wall
      { id: 'outer', rad: 2, e: 0.35, style: 'rail',
        pts: [[8, 660], ...TOP, [248, 628], [232, 628], [232, 174]] },
      // left orbit inner wall
      { id: 'orbitWall', rad: 1.5, e: 0.4, style: 'guide', pts: [[34, 173], [34, 336]] },
      // top lane guides
      { id: 'lg1', rad: 2, e: 0.5, style: 'lane', pts: [[84, 50], [84, 78]] },
      { id: 'lg2', rad: 2, e: 0.5, style: 'lane', pts: [[108, 50], [108, 78]] },
      { id: 'lg3', rad: 2, e: 0.5, style: 'lane', pts: [[132, 50], [132, 78]] },
      { id: 'lg4', rad: 2, e: 0.5, style: 'lane', pts: [[156, 50], [156, 78]] },
      // ski jump ramp base (solid block on the playfield level, entrance open at the bottom)
      // the ski jump hill: solid from the orbit wall to the ramp (nothing can hide under the in-run)
      { id: 'rampBase', rad: 1.5, e: 0.4, style: 'rampbase', pts: [[34, 173], [80, 205], [80, 284], [46, 284], [46, 302], [34, 336]] },
      { id: 'mouthR', rad: 1.5, e: 0.4, style: 'guide', pts: [[80, 284], [80, 302]] },
      // a short lip left of the chimney that steers near misses into the saucer
      { id: 'saucerLip', rad: 1.5, e: 0.25, style: 'guide', pts: [[192.5, 225.4], [185, 236]] },
      // flared ramp mouth: guides near misses into the ski jump
      { id: 'funnelR', rad: 1.5, e: 0.3, style: 'guide', pts: [[88, 317], [80, 302]] },
      // right block: cabin roof, saucer pocket, drop target backing
      { id: 'cabin', rad: 1.5, e: 0.4, style: 'cabin',
        pts: [[232, 191], [194, 204], ...arc(200, 236, 13, -125, 20, 10), [200, 283], [224, 315], [232, 321]] },
      // centre "LYS" target holder (peaked top so nothing can rest on it)
      { id: 'lysBlock', rad: 1.5, e: 0.4, style: 'block', pts: [[99, 216], [99, 210], [120, 202], [141, 210], [141, 216], [99, 216]] },
      // outlane / inlane separators
      { id: 'sepL', rad: 1.5, e: 0.4, style: 'guide', pts: [[24, 452], [24, 540], [80, 579]] },
      { id: 'sepR', rad: 1.5, e: 0.4, style: 'guide', pts: [[216, 452], [216, 540], [160, 579]] },
      // slingshot bodies (the kicking faces are separate)
      { id: 'slingLbody', rad: 1.5, e: 0.3, style: 'slingbody', pts: [[66, 550], [42, 532], [42, 482]] },
      { id: 'slingRbody', rad: 1.5, e: 0.3, style: 'slingbody', pts: [[174, 550], [198, 532], [198, 482]] },
    ],

    // ---------- rubber posts ----------
    posts: [
      { x: 34, y: 338, r: 3, e: 0.6 },   // orbit wall end
      { x: 46, y: 302, r: 2.5, e: 0.6 },  // ramp mouth corner / funnel end
      { x: 88, y: 317, r: 2.5, e: 0.6 },
      { x: 24, y: 452, r: 3, e: 0.6 },   // separator tops
      { x: 216, y: 452, r: 3, e: 0.6 },
      { x: 42, y: 482, r: 3, e: 0.6 },   // sling corners
      { x: 42, y: 532, r: 3, e: 0.6 },
      { x: 66, y: 550, r: 3, e: 0.6 },
      { x: 198, y: 482, r: 3, e: 0.6 },
      { x: 198, y: 532, r: 3, e: 0.6 },
      { x: 174, y: 550, r: 3, e: 0.6 },
    ],

    // ---------- active elements ----------
    bumpers: [
      { id: 'b1', x: 96, y: 124, r: 11, kick: 470 },
      { id: 'b2', x: 144, y: 124, r: 11, kick: 470 },
      { id: 'b3', x: 120, y: 160, r: 11, kick: 470 },
    ],
    slings: [
      { id: 'slingL', a: [42, 482], b: [66, 550], kick: 420, side: -1 },
      { id: 'slingR', a: [174, 550], b: [198, 482], kick: 420, side: 1 },
    ],
    // drop targets ("presents") along the cabin's lower face, standing 3 px in front of it
    drops: bank([200, 283], [224, 315], 3, 3, ['d1', 'd2', 'd3']),
    standups: [
      { id: 'L', a: [101, 219.5], b: [112, 219.5], letter: 'L' },
      { id: 'Y', a: [114.5, 219.5], b: [125.5, 219.5], letter: 'Y' },
      { id: 'S', a: [128, 219.5], b: [139, 219.5], letter: 'S' },
      { id: 'K', a: [46.2, 313.2], b: [40.2, 326.8], letter: 'K' }, // on the hill face next to the orbit
    ],
    rollovers: [
      { id: 'J', x: 96, y: 66, r: 6, group: 'top' },
      { id: 'U', x: 120, y: 66, r: 6, group: 'top' },
      { id: 'Lt', x: 144, y: 66, r: 6, group: 'top' },
      { id: 'inL', x: 32, y: 500, r: 6, group: 'inlane' },
      { id: 'inR', x: 208, y: 500, r: 6, group: 'inlane' },
      { id: 'outL', x: 16, y: 520, r: 6, group: 'outlane' },
      { id: 'outR', x: 224, y: 520, r: 6, group: 'outlane' },
    ],
    // one-way gates: the ball may pass travelling along `dir`
    gates: [
      { id: 'laneGate', a: [232, 174], b: [248, 162], dir: [0, -1] },
      { id: 'orbitGate', a: [8, 160], b: [34, 168], dir: [0, -1] },
    ],
    // trigger lines (no collision); `dir` = direction that counts
    triggers: [
      { id: 'spinner', a: [10, 262], b: [32, 262], dir: [0, -1], both: true },
      { id: 'orbitIn', a: [10, 230], b: [32, 230], dir: [0, -1] },
      { id: 'orbitTop', a: [9, 176], b: [33, 176], dir: [0, -1] }, // past here the one-way gate sends it round
      { id: 'laneExit', a: [233, 150], b: [247, 150], dir: [0, -1] },
    ],
    spinner: { x: 21, y: 262, w: 20 },
    saucer: { id: 'saucer', x: 200, y: 236, capR: 13.5, maxV: 1100, eject: [-0.55, 0.83], ejectV: 300 },
    kickback: { x0: 8, x1: 24, y0: 572, y1: 600, v: -1080 },

    flippers: [
      { id: 'L', x: 82, y: 588, len: 34, r1: 6, r2: 3.5, side: 1 },
      { id: 'R', x: 158, y: 588, len: 34, r1: 6, r2: 3.5, side: -1 },
    ],
    flipRest: 0.52, flipUp: -0.44,

    plunger: { x: 240, x0: 234, x1: 246, y: 612, travel: 16 },
    laneZone: { x0: 232, x1: 248, y0: 176 },

    // ---------- ramp (ski jump): incline -> flight -> wire, followed as a rail ----------
    ramp: {
      entry: { a: [47.5, 298], b: [78.5, 298], dir: [0, -1] },
      incline: [[63, 299], [63, 260], [63, 222], [63, 210]],
      flight: { from: [63, 210], to: [212, 112], dur: 0.62 },
      wire: [[212, 112], [222, 122], [227, 142], [227, 300], [227, 410], [223, 432], [212, 446], [208, 456]],
      decel: 1150,
    },
  };

  // smooth the wire with Chaikin corner cutting (keeps the end points)
  function chaikin(pts, n) {
    for (let k = 0; k < n; k++) {
      const out = [pts[0]];
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
      }
      out.push(pts[pts.length - 1]);
      pts = out;
    }
    return pts;
  }
  T.ramp.wire = chaikin(T.ramp.wire, 3);
  T.arc = arc;
  T.top = TOP;
  G.TABLE = T;
})();
