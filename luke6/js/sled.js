'use strict';
/* SLED — the rocket sleigh (seen from the side: runners with a curl at the front, a red tub with gold trim, the
   gift sack, a lantern on a pole, two brass rocket pods between the runners, and the pilot: a nisse in flying goggles
   with a lever for each engine), the loads (gifts in their ribbon colour, the star for the tree top, the Christmas
   tree, a crate, the porridge pot), the rope and the hook. Meshes are built once in local coordinates (x forward,
   y up, z towards the camera) and placed with u_model every frame; they get no baked light (only the sky term), so
   the moving lights (flames, lantern, the nearest street lamps) do all the lighting. The pilot's arms and the levers
   are separate small meshes so they can move. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  const SK = (G.SLED = {});
  const SKY = [0, 0, 0, 1];
  const RED = [0.6, 0.06, 0.05], DRED = [0.36, 0.03, 0.03], GOLD = [0.95, 0.68, 0.22], BRASS = [0.78, 0.55, 0.22], IRON = [0.14, 0.14, 0.15];
  const SKIN = [0.95, 0.68, 0.55], WHITE = [0.95, 0.95, 0.93], BEARD = [0.97, 0.97, 0.95], SACK = [0.45, 0.3, 0.16], DARK = [0.06, 0.05, 0.05];

  const mb = () => { const B = new G.MeshBuilder('world', { cap: 4096 }); B.light = SKY; return B; };
  // a prism: a convex counter-clockwise profile in x-y, from z0 to z1
  function prism(B, pts, z0, z1, col, colSide) {
    const n = pts.length;
    B.need(n * 2);
    const f = [], b = [];
    for (const p of pts) f.push(B.vWorld(p[0], p[1], z1, 0, 0, 1, col));
    for (const p of pts) b.push(B.vWorld(p[0], p[1], z0, 0, 0, -1, col));
    for (let i = 1; i < n - 1; i++) { B.tri(f[0], f[i], f[i + 1]); B.tri(b[0], b[i + 1], b[i]); }
    for (let i = 0; i < n; i++) {
      const a = pts[i], c = pts[(i + 1) % n], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1;
      B.quad([a[0], a[1], z0], [c[0], c[1], z0], [c[0], c[1], z1], [a[0], a[1], z1], colSide || col, [dy / l, -dx / l, 0]);
    }
  }
  // a ball (latitude-longitude), optionally squashed: sx, sy, sz radii
  function ball(B, c, sx, sy, sz, col, nu, nv) {
    nu = nu || 12; nv = nv || 8;
    B.need((nu + 1) * (nv + 1));
    const base = B.count;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, ph = -Math.PI / 2 + v * Math.PI, cp = Math.cos(ph), sp = Math.sin(ph);
      for (let i = 0; i <= nu; i++) {
        const th = i / nu * TAU, ct = Math.cos(th), st = Math.sin(th);
        B.vWorld(c[0] + ct * cp * sx, c[1] + sp * sy, c[2] + st * cp * sz, ct * cp / sx, sp / sy, st * cp / sz, col);
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; B.quadI(k, k + nu + 1, k + nu + 2, k + 1); }
  }
  // a tube along points (round-ish: a beam per segment)
  function rod(B, pts, r, col) { for (let i = 0; i < pts.length - 1; i++) B.beam(pts[i], pts[i + 1], r, r, col); }
  // a horizontal cylinder along z (wheels, rolls)
  function cylZ(B, c, r, z0, z1, n, col) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU, a1 = (i + 1) / n * TAU;
      B.quad([c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r, z1], [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r, z0], [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r, z0], [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r, z1], col, [Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2), 0]);
    }
    B.need(n + 1);
    const ct = B.vWorld(c[0], c[1], z1, 0, 0, 1, col), ring = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU; ring.push(B.vWorld(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z1, 0, 0, 1, col)); }
    for (let i = 0; i < n; i++) B.tri(ct, ring[i], ring[(i + 1) % n]);
  }
  SK.prism = prism; SK.ball = ball;

  // ---------- the sleigh body (everything that does not move) ----------
  // pal: { body, side, trim } (the red one by default; the golden sleigh; the colours of players 2-4)
  function buildBody(pal) {
    const B = mb();
    pal = pal || {};
    const body = pal.body || RED, trim = pal.trim || GOLD, side = pal.side || DRED;
    B.mat = 0;
    // runners (both sides): from the low back over the long flat to the curl at the front
    const run = [[-1.6, -0.6], [-1.45, -0.8], [-1.2, -0.88], [1.25, -0.88], [1.55, -0.8], [1.78, -0.55], [1.85, -0.25], [1.72, -0.05], [1.55, -0.12], [1.58, -0.3]];
    for (const z of [-0.46, 0.46]) {
      rod(B, run.map((p) => [p[0], p[1], z]), 0.045, trim);
      // struts
      for (const x of [-1.0, 0, 1.0]) rod(B, [[x, -0.86, z], [x + 0.05, -0.42, z]], 0.04, IRON);
      rod(B, [[-0.45, -0.86, z], [-0.2, -0.45, z]], 0.03, IRON); rod(B, [[0.45, -0.86, z], [0.2, -0.45, z]], 0.03, IRON);
    }
    // the tub: floor, front cowl, backrest, low side walls
    B.mat = 2;
    prism(B, [[-1.3, -0.5], [1.15, -0.5], [1.15, -0.02], [-1.3, -0.02]], -0.55, 0.55, body, side);
    prism(B, [[0.85, -0.5], [1.2, -0.5], [1.55, 0.1], [1.15, 0.55], [0.85, 0.35]], -0.55, 0.55, body, side);
    prism(B, [[-1.35, -0.5], [-0.95, -0.5], [-0.9, 0.55], [-1.05, 0.85], [-1.38, 0.7]], -0.55, 0.55, body, side);
    for (const z of [[-0.56, -0.46], [0.46, 0.56]]) prism(B, [[-0.95, -0.05], [0.86, -0.05], [0.86, 0.3], [-0.92, 0.36]], z[0], z[1], body, side);
    B.mat = 0;
    // gold trim: the rims and a scroll on the side
    const rimF = [[-1.38, 0.7], [-1.05, 0.88], [-0.9, 0.58], [-0.92, 0.38], [0.86, 0.32], [0.86, 0.38], [1.15, 0.58], [1.58, 0.1], [1.22, -0.52], [-1.32, -0.52], [-1.38, 0.7]];
    for (const z of [-0.575, 0.575]) rod(B, rimF.map((p) => [p[0], p[1], z]), 0.035, trim);
    for (let i = 0; i < 18; i++) {
      const t = i / 18 * TAU * 1.4, r = 0.06 + i * 0.012;
      B.aabb(-0.25 + Math.cos(t) * r - 0.02, -0.22 + Math.sin(t) * r - 0.02, 0.575, -0.25 + Math.cos(t) * r + 0.02, -0.22 + Math.sin(t) * r + 0.02, 0.6, trim);
      B.aabb(0.35 - Math.cos(t) * r - 0.02, -0.22 + Math.sin(t) * r - 0.02, 0.575, 0.35 - Math.cos(t) * r + 0.02, -0.22 + Math.sin(t) * r + 0.02, 0.6, trim);
    }
    // seat cushion
    B.aabb(-0.92, -0.02, -0.45, -0.25, 0.12, 0.45, [0.12, 0.2, 0.4]);
    // the gift sack on the backrest (peeks out over it), with two parcels sticking out
    ball(B, [-0.72, 0.55, 0], 0.34, 0.42, 0.42, SACK, 10, 7);
    B.aabb(-0.68, 0.82, -0.12, -0.42, 1.05, 0.12, [0.15, 0.45, 0.25]);
    B.aabb(-0.95, 0.85, 0.05, -0.75, 1.0, 0.25, [0.75, 0.15, 0.12]);
    rod(B, [[-0.55, 0.92, -0.13], [-0.55, 0.92, 0.13]], 0.02, GOLD);
    // the lantern pole at the front (the lantern itself glows: emissive)
    rod(B, [[1.2, 0.5, 0.35], [1.35, 1.0, 0.35], [1.6, 1.08, 0.35]], 0.025, IRON);
    rod(B, [[1.6, 1.08, 0.35], [1.6, 0.98, 0.35]], 0.012, IRON);
    B.aabb(1.52, 0.72, 0.27, 1.68, 0.96, 0.43, [1, 0.8, 0.45, 0.85]);
    B.aabb(1.5, 0.96, 0.25, 1.7, 1.0, 0.45, IRON); B.aabb(1.5, 0.69, 0.25, 1.7, 0.72, 0.45, IRON);
    // the rocket pods between the runners (brass, copper bands, dark nozzles)
    for (const x of [-1.05, 1.05]) {
      B.cyl([x, -0.58, 0], 0.22, 0.24, 0.42, 12, BRASS);
      B.cyl([x, -0.42, 0], 0.255, 0.255, 0.06, 12, [0.7, 0.3, 0.15]);
      B.cyl([x, -0.25, 0], 0.255, 0.255, 0.05, 12, [0.7, 0.3, 0.15]);
      B.cyl([x, -0.76, 0], 0.16, 0.2, 0.18, 12, [0.18, 0.16, 0.15], { cap: false });
    }
    // the hook under the middle
    rod(B, [[0, -0.5, 0], [0, -0.86, 0]], 0.025, IRON);
    for (let i = 0; i < 8; i++) { const a0 = Math.PI * 0.1 + i / 8 * Math.PI * 1.4, a1 = Math.PI * 0.1 + (i + 1) / 8 * Math.PI * 1.4; B.beam([Math.cos(a0) * 0.09, -0.95 + Math.sin(a0) * 0.09, 0], [Math.cos(a1) * 0.09, -0.95 + Math.sin(a1) * 0.09, 0], 0.018, 0.018, IRON); }
    return B;
  }
  // ---------- the pilot (seated, facing +x): torso, head, beard, hat, goggles; arms separately ----------
  function buildPilot() {
    const B = mb();
    // legs (in the tub, mostly hidden) and the torso
    B.aabb(-0.35, 0.05, -0.28, 0.45, 0.3, 0.28, [0.5, 0.06, 0.05]);
    ball(B, [-0.12, 0.55, 0], 0.32, 0.42, 0.32, [0.68, 0.08, 0.06], 12, 8);
    B.aabb(-0.42, 0.18, -0.33, 0.2, 0.28, 0.33, [0.12, 0.08, 0.05]);         // belt
    B.aabb(0.14, 0.19, -0.06, 0.22, 0.27, 0.06, GOLD);                        // buckle
    ball(B, [-0.1, 0.92, 0], 0.26, 0.09, 0.26, WHITE, 10, 5);                 // fur collar
    // head
    ball(B, [-0.08, 1.1, 0], 0.2, 0.21, 0.19, SKIN, 12, 8);
    ball(B, [0.11, 1.07, 0], 0.06, 0.05, 0.05, [0.95, 0.5, 0.45], 8, 5);      // nose
    // the beard: a white wedge down the front, the moustache
    prism(B, [[-0.05, 0.92], [0.22, 0.98], [0.2, 1.05], [-0.02, 1.08]], -0.17, 0.17, BEARD);
    prism(B, [[0.04, 0.72], [0.2, 0.92], [0.0, 0.98]], -0.13, 0.13, BEARD);
    ball(B, [0.12, 1.02, 0], 0.06, 0.035, 0.15, BEARD, 8, 4);
    // the hat: brim of fur, a cone bent back with a pompom
    B.cyl([-0.08, 1.2, 0], 0.22, 0.22, 0.08, 12, WHITE);
    B.cyl([-0.08, 1.28, 0], 0.2, 0.08, 0.26, 12, [0.7, 0.07, 0.06]);
    B.beam([-0.1, 1.52, 0], [-0.32, 1.42, 0], 0.07, 0.07, [0.7, 0.07, 0.06]);
    ball(B, [-0.38, 1.38, 0], 0.08, 0.08, 0.08, WHITE, 8, 5);
    // flying goggles on the hat (brass rims, blue glass)
    for (const z of [-0.1, 0.1]) { B.aabb(0.02, 1.2, z - 0.07, 0.14, 1.3, z + 0.07, BRASS); B.aabb(0.14, 1.215, z - 0.05, 0.15, 1.285, z + 0.05, [0.35, 0.7, 1, 0.25]); }
    B.aabb(-0.25, 1.21, -0.19, 0.02, 1.25, 0.19, [0.2, 0.14, 0.08]);
    // eyes
    for (const z of [-0.07, 0.07]) B.aabb(0.1, 1.12, z - 0.02, 0.13, 1.15, z + 0.02, DARK);
    return B;
  }
  // one arm with its lever (pivot at the shoulder, lever pivot on the floor): drawn twice, at z -0.25 and +0.25
  function buildArm() {
    const B = mb();
    rod(B, [[0, 0, 0], [0.22, -0.2, 0], [0.42, -0.16, 0]], 0.075, [0.68, 0.08, 0.06]);
    ball(B, [0.47, -0.16, 0], 0.075, 0.075, 0.075, WHITE, 8, 5);
    return B;
  }
  function buildLever() {
    const B = mb();
    rod(B, [[0, 0, 0], [0, 0.45, 0]], 0.025, IRON);
    ball(B, [0, 0.47, 0], 0.05, 0.05, 0.05, [0.85, 0.1, 0.08], 8, 5);
    return B;
  }

  // ---------- loads ----------
  function buildGift(tag) {
    const B = mb(), c = G.TAG[tag] || G.TAG.red;
    const box = [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75], rib = tag === 'gold' ? [0.8, 0.1, 0.1] : [1, 0.85, 0.35];
    B.aabb(-0.42, -0.42, -0.38, 0.42, 0.3, 0.38, box);
    B.aabb(-0.45, 0.28, -0.41, 0.45, 0.42, 0.41, [box[0] * 0.9, box[1] * 0.9, box[2] * 0.9]);
    B.aabb(-0.08, -0.43, -0.42, 0.08, 0.43, 0.42, rib); B.aabb(-0.46, 0.27, -0.06, 0.46, 0.43, 0.06, rib); B.aabb(-0.43, -0.43, -0.06, 0.43, 0.27, 0.06, rib);
    ball(B, [-0.14, 0.5, 0], 0.14, 0.08, 0.06, rib, 8, 4); ball(B, [0.14, 0.5, 0], 0.14, 0.08, 0.06, rib, 8, 4);
    return B;
  }
  function buildStar() {
    const B = mb(), pts = [];
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.22 : 0.52; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    // a fat star: front and back faces bulge to a ridge in the middle
    const col = [1, 0.82, 0.35, 0.8];
    for (const zs of [1, -1]) for (let i = 0; i < 10; i++) {
      const a = pts[i], b = pts[(i + 1) % 10];
      B.need(3);
      const c0 = B.vWorld(0, 0, 0.14 * zs, 0, 0, zs, col), c1 = B.vWorld(a[0], a[1], 0, a[0] * 0.3, a[1] * 0.3, zs, col), c2 = B.vWorld(b[0], b[1], 0, b[0] * 0.3, b[1] * 0.3, zs, col);
      if (zs > 0) B.tri(c0, c1, c2); else B.tri(c0, c2, c1);
    }
    B.cyl([0, -0.6, 0], 0.05, 0.05, 0.12, 6, IRON);
    return B;
  }
  function buildTree() {
    const B = mb(), r = G.RNG(3);
    B.cyl([0, -1.25, 0], 0.12, 0.1, 0.5, 6, [0.25, 0.15, 0.08]);
    for (let i = 0; i < 4; i++) {
      const y = -0.95 + i * 0.5, rr = 0.95 * (1 - i * 0.22);
      B.cyl([0, y, 0], rr, 0.05, 0.85, 10, [0.07 + r() * 0.03, 0.3, 0.11], { cap: false });
      B.mat = 1; B.cyl([0, y + 0.5, 0], rr * 0.42, 0.04, 0.28, 10, [0.9, 0.93, 0.98], { cap: false }); B.mat = 0;
    }
    // a few glass baubles that catch the light
    const BC = [[1, 0.15, 0.1, 0.5], [1, 0.75, 0.2, 0.5], [0.3, 0.5, 1, 0.5], [1, 1, 1, 0.4]];
    for (let i = 0; i < 12; i++) {
      const t = r(), a = i * 2.4, y = -0.9 + t * 1.6, rr = 0.9 * (1 - (y + 0.95) / 2.3) + 0.04;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr, q = 0.07;
      B.aabb(x - q, y - q, z - q, x + q, y + q, z + q, BC[i % 4]);
    }
    // a net around it (the way trees are delivered) and the tied top
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; rod(B, [[Math.cos(a) * 0.98, -0.95, Math.sin(a) * 0.98], [Math.cos(a) * 0.05, 1.25, Math.sin(a) * 0.05]], 0.012, [0.85, 0.85, 0.8]); }
    return B;
  }
  function buildCrate(tag) {
    const B = mb(), c = G.TAG[tag] || G.TAG.red, wood = [0.55, 0.38, 0.2];
    B.mat = 2;
    B.aabb(-0.72, -0.72, -0.72, 0.72, 0.62, 0.72, wood);
    B.mat = 0;
    for (const y of [-0.72, 0.5]) B.aabb(-0.75, y, -0.75, 0.75, y + 0.14, 0.75, [0.35, 0.22, 0.12]);
    for (const x of [-0.75, 0.6]) B.aabb(x, -0.72, -0.75, x + 0.15, 0.62, 0.75, [0.35, 0.22, 0.12]);
    B.aabb(-0.35, -0.3, 0.73, 0.35, 0.2, 0.76, [c[0], c[1], c[2], 0.25]);
    // the rope sling over the top
    rod(B, [[-0.72, 0.62, 0], [0, 0.75, 0], [0.72, 0.62, 0]], 0.03, [0.8, 0.7, 0.5]);
    return B;
  }
  function buildPot() {
    const B = mb();
    B.cyl([0, -0.42, 0], 0.32, 0.46, 0.62, 14, [0.12, 0.12, 0.13]);
    B.cyl([0, 0.2, 0], 0.47, 0.47, 0.06, 14, [0.18, 0.18, 0.19]);
    B.cyl([0, 0.26, 0], 0.44, 0.08, 0.12, 14, [0.2, 0.2, 0.21]);
    ball(B, [0, 0.4, 0], 0.07, 0.05, 0.07, BRASS, 8, 4);
    // the handle arc (the rope hangs it by this)
    const arc = [];
    for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; arc.push([Math.cos(a) * 0.5, 0.2 + Math.sin(a) * 0.35, 0]); }
    rod(B, arc, 0.022, IRON);
    // a red ribbon round the pot (it is a Christmas present too)
    B.cyl([0, -0.05, 0], 0.43, 0.44, 0.08, 14, [0.85, 0.1, 0.08]);
    return B;
  }
  // ---------- the gates of a race (built per course, in world coordinates; K.shape says where everything goes) ----------
  // Two candy-striped poles pointing away from the gap, a lamp on each tip, and on each pole near the tip a flag with
  // the gate's number in lit blocks (the finish: chequered). The next gate also gets a string of little lights across
  // the gap. Three looks: next (gold flags), later (blue), done (dim green).
  const FONT = {
    0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
    3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
    6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '001', '010', '010'], 8: ['111', '101', '111', '101', '111'],
    9: ['111', '101', '111', '001', '111'],
  };
  const LOOK = {
    next: { cloth: [1, 0.76, 0.22, 0.5], ink: [0.32, 0.05, 0.02, 0], lamp: [1, 0.85, 0.4, 0.95], pole: 0.22, white: [1, 1, 1, 0.65] },
    later: { cloth: [0.16, 0.3, 0.78, 0.16], ink: [0.92, 0.95, 1, 0.55], lamp: [0.7, 0.8, 1, 0.35], pole: 0.08, white: [1, 1, 1, 0.3] },
    done: { cloth: [0.14, 0.3, 0.2, 0.04], ink: [0.55, 0.8, 0.62, 0.1], lamp: [0.45, 0.85, 0.55, 0.12], pole: 0.02, white: [0.7, 0.75, 0.72, 0.06] },
  };
  function buildGate(g, kind) {
    const B = mb(), L = LOOK[kind], fin = g.fin;
    const RED_P = [0.85, 0.08, 0.06, L.pole], WHITE_P = [0.95, 0.95, 0.92, L.pole];
    const FW = 2.2, FH = 1.7, PX = 0.22;
    for (const p of g.poles) {
      // the pole, in red and white stripes of 0.4 m
      const n = Math.max(1, Math.round(p.len / 0.4));
      for (let k = 0; k < n; k++) {
        const s0 = p.len * k / n, s1 = p.len * (k + 1) / n;
        B.beam([p.x + p.ox * s0, p.y + p.oy * s0, 0], [p.x + p.ox * s1, p.y + p.oy * s1, 0], 0.075, 0.075, k % 2 ? WHITE_P : RED_P);
      }
      // the lamp on the tip; a smaller one where a free pole ends
      ball(B, [p.x, p.y, 0], 0.3, 0.3, 0.3, L.lamp, 10, 6);
      if (!p.anchored) ball(B, [p.x + p.ox * p.len, p.y + p.oy * p.len, 0], 0.2, 0.2, 0.2, L.lamp, 8, 5);
      // the flag: along the pole from 0.3 m off the tip, out to the side (vertical poles: the way the race goes;
      // level poles: hanging down)
      const vert = p.oy !== 0, sx = vert ? g.nx * g.dir || 1 : 0, sy = vert ? 0 : -1;
      const along = (s, w) => [p.x + p.ox * s + sx * w, p.y + p.oy * s + sy * w];
      const s0 = 0.3, s1 = 0.3 + (vert ? FH : FW), w1 = vert ? FW : FH;
      // corners of the cloth (as a thin box), and a frame to place the number on it (u right, v up on screen)
      const c0 = along(s0, 0.08), c1 = along(s1, 0.08), c2 = along(s1, w1), c3 = along(s0, w1);
      const xs = [c0[0], c1[0], c2[0], c3[0]], ys = [c0[1], c1[1], c2[1], c3[1]];
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if (fin) {
        // chequered: 5 x 4 squares
        const nu = 5, nv = 4;
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
          const col = (i + j) % 2 ? [0.04, 0.04, 0.05, 0] : L.white;
          B.aabb(x0 + (x1 - x0) * i / nu, y0 + (y1 - y0) * j / nv, -0.03, x0 + (x1 - x0) * (i + 1) / nu, y0 + (y1 - y0) * (j + 1) / nv, 0.03, col);
        }
      } else {
        B.aabb(x0, y0, -0.03, x1, y1, 0.03, L.cloth);
        // the number, in blocks on the front (and the back, mirrored so it reads right from behind too: not needed,
        // the camera is always in front)
        const txt = String(g.i + 1), w = txt.length * 3 * PX + (txt.length - 1) * PX, h = 5 * PX;
        let cx = (x0 + x1) / 2 - w / 2;
        const cy = (y0 + y1) / 2 + h / 2;
        for (const ch of txt) {
          const F = FONT[ch];
          for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
            if (F[r][c] !== '1') continue;
            const qx = cx + c * PX, qy = cy - (r + 1) * PX;
            B.quad([qx, qy, 0.035], [qx + PX, qy, 0.035], [qx + PX, qy + PX, 0.035], [qx, qy + PX, 0.035], L.ink, [0, 0, 1]);
          }
          cx += 4 * PX;
        }
      }
    }
    // a string of little lights across the gap of the next gate
    if (kind === 'next') {
      const n = Math.max(2, Math.round(g.gap / 0.8));
      for (let k = 1; k < n; k++) {
        const t = k / n;
        ball(B, [G.lerp(g.a[0], g.b[0], t), G.lerp(g.a[1], g.b[1], t), 0], 0.09, 0.09, 0.09, fin ? [1, 0.4, 0.3, 0.8] : [1, 0.92, 0.7, 0.8], 6, 4);
      }
    }
    return B;
  }
  // the meshes of a course's gates (kept: the same course looks the same every race)
  const gateCache = {};
  SK.gates = function (W) {
    const id = W.course.id;
    if (!gateCache[id]) {
      const E = G.gl3d;
      gateCache[id] = W.gates.map((g) => ({ next: E.mesh(buildGate(g, 'next').data()), later: E.mesh(buildGate(g, 'later').data()), done: E.mesh(buildGate(g, 'done').data()) }));
    }
    return gateCache[id];
  };
  // the players' colours (duel and race): 1 red (the usual sleigh), 2 blue, 3 green, 4 purple
  G.PLAYERS = [
    { name: KAL.t('RØD', 'RED'), css: '#ff6a5a', col: [1, 0.36, 0.3] },
    { name: KAL.t('BLÅ', 'BLUE'), css: '#6aa8ff', col: [0.38, 0.62, 1] },
    { name: KAL.t('GRØNN', 'GREEN'), css: '#6ee08a', col: [0.4, 0.9, 0.5] },
    { name: KAL.t('LILLA', 'PURPLE'), css: '#c98aff', col: [0.78, 0.52, 1] },
  ];
  const PAL = [null, { body: [0.1, 0.24, 0.62], side: [0.05, 0.12, 0.36] }, { body: [0.08, 0.42, 0.16], side: [0.04, 0.24, 0.09] }, { body: [0.4, 0.12, 0.58], side: [0.23, 0.06, 0.34] }];
  // the rope: a unit segment along y (scaled each frame)
  function buildRope() { const B = mb(); B.aabb(-0.022, 0, -0.022, 0.022, 1, 0.022, [0.75, 0.62, 0.42]); return B; }
  // the beacon over a target: vertical light column (fx layout), unit size, scaled by u_model? (built per zone in render)

  SK.init = function () {
    const E = G.gl3d, M = (B) => E.mesh(B.data());
    SK.mesh = {
      body: M(buildBody()), bodyGold: M(buildBody({ body: [0.85, 0.62, 0.18], trim: [1, 0.92, 0.6], side: [0.7, 0.5, 0.15] })), pilot: M(buildPilot()), arm: M(buildArm()), lever: M(buildLever()),
      star: M(buildStar()), tree: M(buildTree()), pot: M(buildPot()), rope: M(buildRope()),
      gift: {}, crate: {},
    };
    for (const t in G.TAG) { SK.mesh.gift[t] = M(buildGift(t)); SK.mesh.crate[t] = M(buildCrate(t)); }
    SK.mesh.bodyCol = PAL.map((p) => (p ? M(buildBody(p)) : SK.mesh.body));
  };
  SK.cargoMesh = (C) => C.kind === 'gift' ? SK.mesh.gift[C.tag] || SK.mesh.gift.red : C.kind === 'crate' ? SK.mesh.crate[C.tag] || SK.mesh.crate.red : SK.mesh[C.kind];
})();
