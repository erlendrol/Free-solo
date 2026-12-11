'use strict';
/* Table layout data (table units, 256 x 880, y grows towards the player).
   Pure data + small geometry helpers; also loaded by the headless test tools.

   Zones (top to bottom):
     y   20-172  sky: J-U-L top lanes, three pop bumpers, the top of the sleigh loop
     y  172-412  upper playfield (the town): upper-left flipper + its lane, the cathedral lock,
                 the snowball (captive ball), the upper-right flipper + its lane, the sleigh toy
     y  412-600  main shots: sleigh loop (left orbit), ski jump ramp, bells, bridge ramp, chimney (VUK), presents
     y  600-880  tree, slingshots, inlanes/outlanes, main flippers, apron
   Over the table (no collision, drawn with depth): the ski jump flight + wire, the bridge, the chimney wireform,
   GRÅKALLBANEN (a tram line on a viaduct from the centre lane over the town, spiralling down round the Tyholt tower
   into the ski jump wire) and the reindeer sleigh that carries a ball from the tram station down the chimney. */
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
    const ux = dx / len, uy = dy / len, nx = uy, ny = -ux;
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

  // smooth a path with Chaikin corner cutting (keeps the end points)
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

  // top of the cabinet: rounded corners and a flat ceiling, so a launched ball leaves the curve
  // and drops into the top lanes depending on its speed
  const TOP = [[8, 64], ...arc(52, 64, 44, 180, 270, 6).slice(1), ...arc(200, 68, 48, 270, 360, 6)];

  // the snowball (captive ball) channel: axis from the rest spot up towards the top target
  const SNOW = (() => {
    const ang = (40 * Math.PI) / 180, L = 30;
    const ux = Math.cos(ang), uy = -Math.sin(ang), nx = -uy, ny = ux;
    const m = [156, 318];
    const half = 4.5 + 1.5 + 0.7;
    const p = (s, o) => [m[0] + ux * s + nx * o, m[1] + uy * s + ny * o];
    return {
      m, ux, uy, nx, ny, L, half,
      walls: [[p(-2, -half), p(L + 6.5, -half), p(L + 6.5, half), p(-2, half)]],
      top: [p(L + 5.5, -half + 1.6), p(L + 5.5, half - 1.6)],
    };
  })();

  const T = {
    W: 256, H: 880,
    drainY: 892,
    ballR: 4.5,

    // ---------- solid walls (polylines; rad = half thickness for collision) ----------
    walls: [
      // outer boundary: left wall, top arch, shooter lane, lane bottom, inner lane wall
      { id: 'outer', rad: 2, e: 0.35, style: 'rail', pts: [[8, 900], ...TOP, [248, 868], [232, 868], [232, 174]] },
      // sleigh loop (left orbit) inner wall, all the way up to the one-way gate
      { id: 'orbitWall', rad: 1.5, e: 0.4, style: 'guide', pts: [[34, 173], [34, 576]] },
      // top lane guides
      { id: 'lg1', rad: 2, e: 0.5, style: 'lane', pts: [[84, 50], [84, 78]] },
      { id: 'lg2', rad: 2, e: 0.5, style: 'lane', pts: [[108, 50], [108, 78]] },
      { id: 'lg3', rad: 2, e: 0.5, style: 'lane', pts: [[132, 50], [132, 78]] },
      { id: 'lg4', rad: 2, e: 0.5, style: 'lane', pts: [[156, 50], [156, 78]] },
      // upper-left flipper lane guide (the cathedral leans on it)
      { id: 'ulGuide', rad: 1.5, e: 0.4, style: 'guide', pts: [[60, 158], [60, 356]] },
      // the cathedral: a roof that sheds balls to the right and an alcove with the lock at the back
      { id: 'domeRoof', rad: 1.5, e: 0.35, style: 'dome', pts: [[60, 178], [101, 186], [104, 190]] },
      { id: 'domeFloor', rad: 1.5, e: 0.35, style: 'dome', pts: [[60, 240], [97, 228]] },
      // upper-right flipper lane guide
      { id: 'urGuide', rad: 1.5, e: 0.4, style: 'guide', pts: [[204, 184], [204, 238]] },
      // snowball channel
      { id: 'snowCh', rad: 1.5, e: 0.3, style: 'snow', pts: SNOW.walls[0] },
      // ski jump hill: solid from the orbit wall to the ramp (nothing can hide under the in-run)
      { id: 'rampBase', rad: 1.5, e: 0.4, style: 'rampbase', pts: [[34, 410], [80, 445], [80, 524], [46, 524], [46, 542], [34, 576]] },
      { id: 'mouthR', rad: 1.5, e: 0.4, style: 'guide', pts: [[80, 524], [80, 542]] },
      // a short lip left of the chimney that steers near misses into it
      { id: 'saucerLip', rad: 1.5, e: 0.25, style: 'guide', pts: [[192.5, 465.4], [185, 476]] },
      // flared ski jump mouth
      { id: 'funnelR', rad: 1.5, e: 0.3, style: 'guide', pts: [[88, 557], [80, 542]] },
      // right block: cabin roof, chimney pocket, present (drop target) backing
      { id: 'cabin', rad: 1.5, e: 0.4, style: 'cabin',
        pts: [[232, 431], [194, 444], ...arc(200, 476, 13, -125, 20, 10), [200, 523], [224, 555], [232, 561]] },
      // centre bell holder (peaked top so nothing can rest on it)
      { id: 'lysBlock', rad: 1.5, e: 0.4, style: 'block', pts: [[102, 456], [102, 450], [121, 442], [141, 450], [141, 456], [102, 456]] },
      // the tram lane (between the ski jump hill and the bells): right-hand guide
      { id: 'tramR', rad: 1.5, e: 0.4, style: 'guide', pts: [[102, 456], [102, 474]] },
      // the reindeer stable on the right side of the town (R-E-N targets on its left face; peaked roof)
      { id: 'stable', rad: 1.5, e: 0.4, style: 'stable', pts: [[190, 328], [201, 318], [213, 327], [213, 368], [203, 368], [190, 328]] },
      // bridge ramp mouth: left post wall
      { id: 'bridgeL', rad: 1.5, e: 0.4, style: 'guide', pts: [[141, 456], [153, 469]] },
      // outlane / inlane separators
      { id: 'sepL', rad: 1.5, e: 0.4, style: 'guide', pts: [[24, 692], [24, 780], [80, 819]] },
      { id: 'sepR', rad: 1.5, e: 0.4, style: 'guide', pts: [[216, 692], [216, 780], [160, 819]] },
      // slingshot bodies (the kicking faces are separate)
      { id: 'slingLbody', rad: 1.5, e: 0.3, style: 'slingbody', pts: [[66, 790], [42, 772], [42, 722]] },
      { id: 'slingRbody', rad: 1.5, e: 0.3, style: 'slingbody', pts: [[174, 790], [198, 772], [198, 722]] },
    ],

    // ---------- rubber posts ----------
    posts: [
      { x: 34, y: 578, r: 3, e: 0.6 },   // orbit wall end
      { x: 46, y: 542, r: 2.5, e: 0.6 },  // ramp mouth corner / funnel end
      { x: 88, y: 557, r: 2.5, e: 0.6 },
      { x: 60, y: 358, r: 2.5, e: 0.6 },  // upper-left lane guide ends
      { x: 60, y: 157, r: 2.5, e: 0.6 },
      { x: 204, y: 240, r: 2.5, e: 0.6 }, // upper-right lane guide end
      { x: 104, y: 191, r: 2.5, e: 0.6 }, // cathedral door posts
      { x: 98, y: 228, r: 2.5, e: 0.6 },
      { x: 153, y: 470, r: 2.5, e: 0.6 }, // bridge mouth post
      { x: 102, y: 475, r: 2.5, e: 0.6 }, // tram lane post
      { x: 24, y: 692, r: 3, e: 0.6 },   // separator tops
      { x: 216, y: 692, r: 3, e: 0.6 },
      { x: 42, y: 722, r: 3, e: 0.6 },   // sling corners
      { x: 42, y: 772, r: 3, e: 0.6 },
      { x: 66, y: 790, r: 3, e: 0.6 },
      { x: 198, y: 722, r: 3, e: 0.6 },
      { x: 198, y: 772, r: 3, e: 0.6 },
      { x: 174, y: 790, r: 3, e: 0.6 },
    ],

    // ---------- active elements ----------
    bumpers: [
      { id: 'b1', x: 96, y: 124, r: 11, kick: 470 },
      { id: 'b2', x: 144, y: 124, r: 11, kick: 470 },
      { id: 'b3', x: 120, y: 160, r: 11, kick: 470 },
    ],
    slings: [
      { id: 'slingL', a: [42, 722], b: [66, 790], kick: 420, side: -1 },
      { id: 'slingR', a: [174, 790], b: [198, 722], kick: 420, side: 1 },
    ],
    // drop targets ("presents") along the cabin's lower face, standing 3 px in front of it
    drops: bank([200, 523], [224, 555], 3, 3, ['d1', 'd2', 'd3']),
    standups: [
      // the three bells under the wharf houses (light the cathedral lock)
      { id: 'L', a: [104, 459.5], b: [114.3, 459.5], letter: 'L' },
      { id: 'Y', a: [116.3, 459.5], b: [126.7, 459.5], letter: 'Y' },
      { id: 'S', a: [128.7, 459.5], b: [139, 459.5], letter: 'S' },
      { id: 'K', a: [46.2, 553.2], b: [40.2, 566.8], letter: 'K' }, // on the hill face next to the orbit
      // R-E-N (reindeer) on the stable's face: the upper-left flipper's long shot
      ...bank([190, 328], [203, 368], 3, 3.2, ['R', 'E', 'N']).map((t) => Object.assign(t, { letter: t.id, group: 'ren' })),
    ],
    rollovers: [
      { id: 'J', x: 96, y: 66, r: 6, group: 'top' },
      { id: 'U', x: 120, y: 66, r: 6, group: 'top' },
      { id: 'Lt', x: 144, y: 66, r: 6, group: 'top' },
      { id: 'inL', x: 32, y: 740, r: 6, group: 'inlane' },
      { id: 'inR', x: 208, y: 740, r: 6, group: 'inlane' },
      { id: 'outL', x: 16, y: 760, r: 6, group: 'outlane' },
      { id: 'outR', x: 224, y: 760, r: 6, group: 'outlane' },
      { id: 'ulLane', x: 47, y: 330, r: 6, group: 'upper' },
      { id: 'urLane', x: 218, y: 214, r: 6, group: 'upper' },
    ],
    // one-way gates: the ball may pass travelling along `dir`
    gates: [
      { id: 'laneGate', a: [232, 174], b: [248, 162], dir: [0, -1] },
      { id: 'orbitGate', a: [8, 160], b: [34, 168], dir: [0, -1] },
    ],
    // trigger lines (no collision); `dir` = direction that counts
    triggers: [
      { id: 'spinner', a: [10, 502], b: [32, 502], dir: [0, -1], spin: 0 },
      { id: 'tramSpin', a: [81, 483], b: [101, 483], dir: [0, -1], spin: 1 },
      // reindeer boost: the sleigh lane pulls a ball that makes it this far round the top loop
      { id: 'boost', a: [10, 530], b: [32, 530], dir: [0, -1], boost: 830 },
      { id: 'orbitIn', a: [10, 470], b: [32, 470], dir: [0, -1] },
      { id: 'orbitTop', a: [9, 178], b: [33, 178], dir: [0, -1] }, // past here the one-way gate sends it round
      { id: 'laneExit', a: [233, 150], b: [247, 150], dir: [0, -1] },
    ],
    spinner: { x: 21, y: 502, w: 20 },
    spinners: [{ id: 'spinner', x: 21, y: 502, w: 20 }, { id: 'tramSpin', x: 91, y: 483, w: 19 }],
    // the chimney: a scoop whose up-kicker (VUK) sends the ball up a wireform to the upper-right flipper
    saucer: { id: 'saucer', x: 200, y: 476, capR: 13.5, maxV: 1100 },
    // the cathedral lock (hole at the back of the alcove)
    lock: { x: 76, y: 207, capR: 13, maxV: 1300, eject: [0.93, 0.36], ejectV: 260 },
    kickback: { x0: 8, x1: 24, y0: 812, y1: 840, v: -1080 },

    // flippers: group 0 = left button, 1 = right button
    flippers: [
      { id: 'L', x: 82, y: 828, len: 34, r1: 6, r2: 3.5, side: 1, group: 0, rest: 0.52, up: -0.44 },
      { id: 'R', x: 158, y: 828, len: 34, r1: 6, r2: 3.5, side: -1, group: 1, rest: 0.52, up: -0.44 },
      { id: 'UL', x: 37, y: 393, len: 27, r1: 5, r2: 3, side: 1, group: 0, rest: 0.5, up: -0.42, upper: true, e: 0.1 },
      { id: 'UR', x: 226, y: 266, len: 27, r1: 5, r2: 3, side: -1, group: 1, rest: 0.5, up: -0.42, upper: true, e: 0.1 },
    ],
    flipRest: 0.52, flipUp: -0.44,

    plunger: { x: 240, x0: 234, x1: 246, y: 852, travel: 16 },
    laneZone: { x0: 232, x1: 248, y0: 176 },

    // the snowball: a captive ball in a short channel; topping it hits the target at the far end
    captive: { m: SNOW.m, u: [SNOW.ux, SNOW.uy], L: SNOW.L, r: 4.5, top: SNOW.top, half: SNOW.half },

    // the sleigh: a moving toy target crossing the town on a track (kinematic capsule)
    sleighToy: { y: 204, x0: 122, x1: 176, len: 16, rad: 4, speed: 26 },

    // ---------- ramps / wireforms (followed as rails; z = height above the playfield for drawing) ----------
    ramp: {
      // the ski jump: in-run -> flight over the town -> landing on a wire down the right side to the right inlane
      entry: { a: [47.5, 538], b: [78.5, 538], dir: [0, -1] },
      incline: [[63, 539], [63, 500], [63, 462], [63, 450]],
      flight: { from: [63, 450], to: [212, 112], dur: 0.82 },
      wire: [[212, 112], [228, 120], [238, 138], [240, 170], [240, 600], [237, 640], [226, 672], [214, 688], [208, 696]],
      decel: 1150,
    },
    bridge: {
      // Bybrua: a plastic ramp with a red portal at the mouth, crossing the town to the upper-left flipper lane
      entry: { a: [155, 452], b: [186, 452], dir: [0, -1] },
      incline: [[170, 453], [169, 420], [167, 392]],
      path: [[167, 392], [166, 372], [160, 352], [146, 330], [124, 304], [100, 276], [80, 250], [64, 226], [53, 206], [47, 192], [45, 186], [44, 190], [44, 198]],
      decel: 1150, vRun: 300,
    },
    vuk: {
      // from the chimney up a wireform to the top of the upper-right lane
      path: [[200, 476], [210, 462], [219, 446], [224, 420], [226, 380], [226, 300], [225, 250], [223, 222], [220, 204], [218, 196], [216, 196], [215, 200]],
      v: 430,
    },
  };

  // ---------- GRÅKALLBANEN: the tram line over the town ----------
  // the run climbs from the lane mouth over the bridge to the station by the Tyholt tower, then a helix spirals
  // down round the tower and joins the ski jump wire (back to the right inlane)
  const HX = 182, HY = 112;
  const tramRun = chaikin([[91, 444], [91.5, 425], [96, 396], [106, 362], [119, 325], [133, 288], [146, 252], [156, 218], [163, 186], [167, 156], [168.6, 132], [169, 118], [169, 112]], 3);
  const helix = [];
  for (let a = 180; a <= 675; a += 7.5) {
    const u = (a - 180) / 495, r = 13.5 - u * 2.5, t = (a * Math.PI) / 180;
    helix.push([HX + r * Math.cos(t), HY + r * Math.sin(t)]);
  }
  const hEnd = helix[helix.length - 1];
  const tramOut = chaikin([hEnd, [hEnd[0] + 5, hEnd[1] + 4.6], [200, 110], [206, 112.4], [212, 112]], 2).slice(1);
  T.tram = {
    entry: { a: [81.5, 474], b: [100.5, 474], dir: [0, -1] },
    incline: [[91, 476], [91, 460], [91, 444]],
    run: tramRun, helix, path: tramRun.concat(helix.slice(1), tramOut),
    helixC: [HX, HY], helixR: 13.5,
    stationI: tramRun.length - 1, helixEndI: tramRun.length - 2 + helix.length,
    decel: 1700, vRun: 250, vHelix: 300,
    zIncline: 14, zTop: 30, zOut: 10,
  };

  // ---------- the reindeer sleigh: parked by the moon, waits at the tram station when lit, carries the ball
  // over the town and drops it down the chimney ----------
  T.sleigh = {
    home: [196, 66], station: [169, 112],
    // take off to the right, loop round in front of the moon, sweep over the sky and the town, down the chimney
    deliver: chaikin([[169, 112], [184, 104], [198, 94], [204, 82], [194, 72], [170, 72], [138, 78], [106, 86], [80, 102], [62, 128], [58, 160], [68, 196], [90, 234], [120, 274], [150, 316], [178, 358], [198, 402], [206, 436], [204, 460], [200, 474]], 3),
    back: chaikin([[200, 474], [212, 440], [222, 380], [224, 300], [218, 220], [208, 150], [200, 100], [196, 66]], 3),
    toStation: chaikin([[196, 66], [180, 74], [164, 90], [162, 104], [169, 112]], 2),
    v: 250, vBack: 300,
    zHome: 44, zStation: 34, zPeak: 52, zDrop: 14,
  };

  // ---------- depth: a part at height z is drawn PZ units higher (towards the player's eye) and a little larger;
  // its shadow falls down and to the right ----------
  T.proj = { dy: 0.5, ds: 1 / 60, shx: 1.2, shy: 2, shzx: 0.3, shzy: 0.25 };
  // heights along each rail (shared by the physics and the art)
  T.rz = {
    skiIncline: (s, len) => (s / len) * 10,
    skiWire: (s, len) => Math.max(0, 10 * (1 - s / len)),
    bridgeIncline: (s, len) => (s / len) * 14,
    bridgeRun: (s, len) => Math.max(0, Math.min(14, (len - s) * 0.45)),
    vuk: (s, len) => Math.min(12, s * 0.5, (len - s) * 0.5),
    tramIncline: (s, len) => (s / len) * T.tram.zIncline,
    // climbs to the station, then the helix and the link down to the ski wire
    tramPath: (s, len, st) => (s <= st ? T.tram.zIncline + (T.tram.zTop - T.tram.zIncline) * Math.min(1, s / st) * (2 - Math.min(1, s / st)) : T.tram.zTop + (T.tram.zOut - T.tram.zTop) * ((s - st) / (len - st))),
  };

  T.ramp.wire = chaikin(T.ramp.wire, 3);
  T.bridge.path = chaikin(T.bridge.path, 3);
  T.vuk.path = chaikin(T.vuk.path, 3);
  T.arc = arc;
  T.top = TOP;
  T.chaikin = chaikin;
  G.TABLE = T;
})();
