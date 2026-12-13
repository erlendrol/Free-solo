'use strict';
/* WORLD — turns a level into meshes. The play plane (z = 0) runs through the middle of everything; houses have their
   gable towards the camera (+z), are as deep as they are wide, and are cut exactly like their collision polygons, so
   what you see is what you hit. Around the play plane: the street with snowbanks in front, rows of houses behind,
   far landmarks (the cathedral, the telecom tower, the old bridge), hills with town lights, the sky.
   Light: every lamp, lit window and Christmas light is a small point light baked into the vertices it reaches
   (Lights.bake); emissive surfaces glow by themselves; billboards (glows) add the bloom. */
(function () {
  const G = window.G;
  const W3 = (G.World3D = {});
  const TAU = Math.PI * 2;
  const MAT = { plain: 0, snow: 1, wood: 2, brick: 3, plaster: 4, roof: 5, stone: 6, glass: 7 };
  W3.MAT = MAT;
  const WARM = [1, 0.74, 0.42], SODIUM = [1, 0.66, 0.34], TRIM = [0.9, 0.88, 0.82], SNOW = [0.9, 0.93, 0.98], DARKWOOD = [0.2, 0.13, 0.08];
  const XMAS = [[1, 0.2, 0.15], [1, 0.75, 0.2], [0.25, 0.9, 0.35], [0.3, 0.55, 1], [1, 0.95, 0.85]];
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

  // ---------- baked lights ----------
  class Lights {
    constructor() { this.list = []; this.grid = new Map(); this.out = [0, 0, 0, 1]; }
    add(x, y, z, c, r) {
      const L = { p: [x, y, z], c, r, r2: r * r };
      this.list.push(L);
      const a = Math.floor((x - r) / 16), b = Math.floor((x + r) / 16);
      for (let k = a; k <= b; k++) { let g = this.grid.get(k); if (!g) this.grid.set(k, (g = [])); g.push(L); }
      return L;
    }
    bake(x, y, z, nx, ny, nz) {
      let r = 0, g = 0, b = 0;
      const cell = this.grid.get(Math.floor(x / 16));
      if (cell) for (const L of cell) {
        const dx = L.p[0] - x, dy = L.p[1] - y, dz = L.p[2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > L.r2) continue;
        const d = Math.sqrt(d2) || 1e-3;
        let att = 1 - d2 / L.r2; att *= att;
        const f = att * Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15);
        r += L.c[0] * f; g += L.c[1] * f; b += L.c[2] * f;
      }
      const o = this.out;
      o[0] = r / G.LIGHT_SCALE; o[1] = g / G.LIGHT_SCALE; o[2] = b / G.LIGHT_SCALE;
      o[3] = this.skyK * (0.55 + 0.45 * (0.5 + 0.5 * ny)) * (ny < -0.5 ? 0.6 : 1);
      return o;
    }
  }
  W3.Lights = Lights;

  // ---------- shape helpers on a MeshBuilder ('world' layout) ----------
  // a subdivided parallelogram from p0 along U (nu cells) and V (nv cells); normal = U x V
  function grid(B, p0, p1, p3, nu, nv, col) {
    const U = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], V = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
    const n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    nu = Math.max(1, nu | 0); nv = Math.max(1, nv | 0);
    B.need((nu + 1) * (nv + 1));
    const base = B.count;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv;
      B.vWorld(p0[0] + U[0] * a + V[0] * b, p0[1] + U[1] * a + V[1] * b, p0[2] + U[2] * a + V[2] * b, n[0], n[1], n[2], col);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; B.quadI(k, k + 1, k + nu + 2, k + nu + 1); }
  }
  const cells = (len, step) => Math.max(1, Math.round(len / step));
  // an axis-aligned box; faces: which to draw (f front +z, b back, l -x, r +x, t top, d bottom)
  function box(B, x0, y0, z0, x1, y1, z1, col, faces, step) {
    faces = faces || 'fblrt'; step = step || 0;
    const sx = (l) => step ? cells(l, step) : 1;
    if (faces.indexOf('f') >= 0) grid(B, [x0, y0, z1], [x1, y0, z1], [x0, y1, z1], sx(x1 - x0), sx(y1 - y0), col);
    if (faces.indexOf('b') >= 0) grid(B, [x1, y0, z0], [x0, y0, z0], [x1, y1, z0], sx(x1 - x0), sx(y1 - y0), col);
    if (faces.indexOf('l') >= 0) grid(B, [x0, y0, z0], [x0, y0, z1], [x0, y1, z0], sx(z1 - z0), sx(y1 - y0), col);
    if (faces.indexOf('r') >= 0) grid(B, [x1, y0, z1], [x1, y0, z0], [x1, y1, z1], sx(z1 - z0), sx(y1 - y0), col);
    if (faces.indexOf('t') >= 0) grid(B, [x0, y1, z1], [x1, y1, z1], [x0, y1, z0], sx(x1 - x0), sx(z1 - z0), col);
    if (faces.indexOf('d') >= 0) grid(B, [x0, y0, z0], [x1, y0, z0], [x0, y0, z1], 1, 1, col);
  }
  // a gable (triangle on top of a wall) facing +z (or -z with back = true), in bands so the light is smooth
  function gable(B, x0, x1, y0, y1, z, col, back, bands) {
    const xm = (x0 + x1) / 2, n = bands || 3;
    for (let j = 0; j < n; j++) {
      const a = j / n, b = (j + 1) / n;
      const ya = y0 + (y1 - y0) * a, yb = y0 + (y1 - y0) * b;
      const la = x0 + (xm - x0) * a, ra = x1 - (x1 - xm) * a, lb = x0 + (xm - x0) * b, rb = x1 - (x1 - xm) * b;
      if (!back) B.quad([la, ya, z], [ra, ya, z], [rb, yb, z], [lb, yb, z], col, [0, 0, 1]);
      else B.quad([ra, ya, z], [la, ya, z], [lb, yb, z], [rb, yb, z], col, [0, 0, -1]);
    }
  }
  // a vertical cylinder made of quads (n sides), optionally tapering
  function cyl(B, x, y, z, r0, r1, h, n, col, cap) { B.cyl([x, y, z], r0, r1, h, n, col, { cap: cap !== false }); }
  W3.grid = grid; W3.box = box;

  // ---------- glow billboards ----------
  class Glows {
    constructor() { this.B = new G.MeshBuilder('fx', { cap: 2048 }); }
    // c: [r, g, b] (intensity in alpha), min size (m), size per distance, flicker 0..1
    add(x, y, z, c, a, min, per, flick) {
      const B = this.B, ph = Math.random();
      B.need(4);
      const i0 = B.vFx(x, y, z, -1, -1, [c[0], c[1], c[2], a], min, per || 0.004, flick || 0, ph);
      B.vFx(x, y, z, 1, -1, [c[0], c[1], c[2], a], min, per || 0.004, flick || 0, ph);
      B.vFx(x, y, z, 1, 1, [c[0], c[1], c[2], a], min, per || 0.004, flick || 0, ph);
      B.vFx(x, y, z, -1, 1, [c[0], c[1], c[2], a], min, per || 0.004, flick || 0, ph);
      B.quadI(i0, i0 + 1, i0 + 2, i0 + 3);
    }
  }

  // ---------- one house-ish thing: windows ----------
  // a window on a +z facade at (cx, cy) w x h; lit: light colour or null; deco 'star' | 'candles'
  function windowAt(ctx, cx, cy, z, w, h, lit, deco) {
    const B = ctx.B;
    B.mat = MAT.plain;
    box(B, cx - w / 2 - 0.09, cy - h / 2 - 0.09, z, cx + w / 2 + 0.09, cy + h / 2 + 0.09, z + 0.05, TRIM, 'f');
    B.mat = MAT.glass;
    const glass = lit ? [lit[0] * 0.95, lit[1] * 0.85, lit[2] * 0.7, 0.26 + ctx.r() * 0.16] : [0.05, 0.07, 0.11, 0];
    B.quad([cx - w / 2, cy - h / 2, z + 0.07], [cx + w / 2, cy - h / 2, z + 0.07], [cx + w / 2, cy + h / 2, z + 0.07], [cx - w / 2, cy + h / 2, z + 0.07], glass, [0, 0, 1]);
    B.mat = MAT.plain;
    // the cross (sprosser)
    box(B, cx - 0.035, cy - h / 2, z + 0.07, cx + 0.035, cy + h / 2, z + 0.1, TRIM, 'f');
    box(B, cx - w / 2, cy + h * 0.12 - 0.035, z + 0.07, cx + w / 2, cy + h * 0.12 + 0.035, z + 0.1, TRIM, 'f');
    // sill with snow
    box(B, cx - w / 2 - 0.15, cy - h / 2 - 0.16, z, cx + w / 2 + 0.15, cy - h / 2 - 0.08, z + 0.22, TRIM, 'ft');
    B.mat = MAT.snow;
    box(B, cx - w / 2 - 0.12, cy - h / 2 - 0.08, z + 0.02, cx + w / 2 + 0.12, cy - h / 2 - 0.02, z + 0.2, SNOW, 'ft');
    B.mat = MAT.plain;
    if (lit) {
      ctx.lights.add(cx, cy - 0.2, z + 1.1, mul3(lit, 0.55), 5.5);
      ctx.glows.add(cx, cy, z + 0.25, lit, 0.1, w * 0.9, 0.002);
      if (deco === 'star') {
        // an advent star hanging in the window
        const s = Math.min(w, h) * 0.32, sy = cy + h * 0.1;
        B.mat = MAT.plain;
        const pts = [];
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s * 0.45 : s; pts.push([cx + Math.cos(a) * rr, sy - Math.sin(a) * rr]); }
        B.need(11);
        const c0 = B.vWorld(cx, sy, z + 0.12, 0, 0, 1, [1, 0.85, 0.55, 1]);
        const ring = pts.map((p) => B.vWorld(p[0], p[1], z + 0.12, 0, 0, 1, [1, 0.8, 0.5, 0.9]));
        for (let i = 0; i < 10; i++) B.tri(c0, ring[i], ring[(i + 1) % 10]);
        ctx.glows.add(cx, sy, z + 0.3, [1, 0.8, 0.5], 0.9, s * 2.6, 0.003);
      } else if (deco === 'candles') {
        // the electric candle arch (seven lights)
        const bw = w * 0.82, by = cy - h / 2 + 0.06;
        B.mat = MAT.plain;
        box(B, cx - bw / 2, by, z + 0.1, cx + bw / 2, by + 0.08, z + 0.16, [0.55, 0.42, 0.2], 'f');
        for (let i = 0; i < 7; i++) {
          const t = i / 6 - 0.5, px = cx + t * bw * 0.86, ph = by + 0.08 + (0.32 - t * t * 0.9) * h * 0.55;
          box(B, px - 0.025, by + 0.08, z + 0.12, px + 0.025, ph, z + 0.15, [0.85, 0.82, 0.75], 'f');
          ctx.glows.add(px, ph + 0.04, z + 0.25, [1, 0.8, 0.45], 0.7, 0.22, 0.0018, 0.12);
        }
      }
    }
  }
  // Christmas lights along a line (bulbs: glows + a little baked light)
  function lightString(ctx, a, b, n) {
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = XMAS[(i + ctx.k) % XMAS.length];
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI * n) * 0.0, z = a[2] + (b[2] - a[2]) * t;
      ctx.glows.add(x, y, z, c, 0.9, 0.22, 0.0016, 0.25);
      if (i % 3 === 0) ctx.lights.add(x, y - 0.3, z + 0.4, mul3(c, 0.18), 3.2);
    }
  }

  // ---------- item builders ----------
  const BUILD = {};
  // shared by houses and wharves: walls, gable, roof with snow, bargeboards, windows, chimneys
  function gabled(ctx, it, y0, opt) {
    const B = ctx.B, x0 = it.x, x1 = it.x + it.w, xm = x0 + it.w / 2, h = it.h, eave = y0 + h, ridge = eave + it.rh;
    const d = it.depth, zf = d / 2, zb = -d / 2, ov = 0.45, ovz = 0.5, tp = it.rh / (it.w / 2);
    const wall = it.col;
    B.mat = MAT.wood;
    grid(B, [x0, y0, zf], [x1, y0, zf], [x0, eave, zf], cells(it.w, 2), cells(h, 2), wall);
    gable(B, x0, x1, eave, ridge, zf, wall, false, 3);
    grid(B, [x0, y0, zb], [x0, y0, zf], [x0, eave, zb], cells(d, 2.5), cells(h, 2.5), wall);
    grid(B, [x1, y0, zf], [x1, y0, zb], [x1, eave, zf], cells(d, 2.5), cells(h, 2.5), wall);
    // corner boards
    B.mat = MAT.plain;
    box(B, x0 - 0.06, y0, zf - 0.2, x0 + 0.16, eave, zf + 0.04, TRIM, 'fl');
    box(B, x1 - 0.16, y0, zf - 0.2, x1 + 0.06, eave, zf + 0.04, TRIM, 'fr');
    // roof planes
    const rc = it.roof === 'red' ? [0.35, 0.1, 0.08] : [0.16, 0.16, 0.17];
    const xl = x0 - ov, yl = eave - ov * tp, xr = x1 + ov;
    B.mat = MAT.roof;
    grid(B, [xl, yl, zb - ovz], [xl, yl, zf + ovz], [xm, ridge, zb - ovz], cells(d, 2.5), 2, rc);
    grid(B, [xr, yl, zf + ovz], [xr, yl, zb - ovz], [xm, ridge, zf + ovz], cells(d, 2.5), 2, rc);
    // snow on the roof (a slab a little above each plane, with its own front edge)
    const sn = 0.28, s = Math.sin(Math.atan(tp)), c = Math.cos(Math.atan(tp));
    B.mat = MAT.snow;
    const lift = (x, y, dir) => [x - dir * s * sn, y + c * sn];
    const aL = lift(xl + 0.15, yl + 0.15 * tp, 1), bL = lift(xm, ridge, 1), aR = lift(xr - 0.15, yl + 0.15 * tp, -1), bR = lift(xm, ridge, -1);
    grid(B, [aL[0], aL[1], zb - ovz + 0.1], [aL[0], aL[1], zf + ovz - 0.05], [bL[0], bL[1], zb - ovz + 0.1], cells(d, 2.5), 2, SNOW);
    grid(B, [aR[0], aR[1], zf + ovz - 0.05], [aR[0], aR[1], zb - ovz + 0.1], [bR[0], bR[1], zf + ovz - 0.05], cells(d, 2.5), 2, SNOW);
    // front edges of the snow and the roof (seen from the camera): two bands along the rake
    const zE = zf + ovz;
    B.quad([xl, yl, zE], [xm, ridge, zE], [bL[0], bL[1], zE - 0.05], [aL[0], aL[1], zE - 0.05], SNOW, [0, 0, 1]);
    B.quad([xm, ridge, zE], [xr, yl, zE], [aR[0], aR[1], zE - 0.05], [bR[0], bR[1], zE - 0.05], SNOW, [0, 0, 1]);
    B.mat = MAT.plain;
    // bargeboards
    const bb = 0.26;
    B.quad([xl, yl - bb, zE + 0.02], [xm, ridge - bb, zE + 0.02], [xm, ridge, zE + 0.02], [xl, yl, zE + 0.02], TRIM, [0, 0, 1]);
    B.quad([xm, ridge - bb, zE + 0.02], [xr, yl - bb, zE + 0.02], [xr, yl, zE + 0.02], [xm, ridge, zE + 0.02], TRIM, [0, 0, 1]);
    // icicles along the eaves' front corners
    for (const ex of [xl + 0.2, xr - 0.6]) for (let i = 0; i < 3; i++) { const ix = ex + i * 0.18, il = 0.25 + ctx.r() * 0.45; B.quad([ix, yl - 0.02, zE], [ix + 0.08, yl - 0.02, zE], [ix + 0.04, yl - il, zE], [ix + 0.04, yl - il, zE], [0.75, 0.85, 0.95, 0.04], [0, 0, 1]); }
    // Christmas lights along the rake
    if (it.xmas === 'string') { lightString(ctx, [xl + 0.3, yl - 0.18, zE + 0.08], [xm, ridge - 0.2, zE + 0.08], 9); lightString(ctx, [xm, ridge - 0.2, zE + 0.08], [xr - 0.3, yl - 0.18, zE + 0.08], 9); }
    return { x0, x1, xm, eave, ridge, zf, zb, tp };
  }
  function chimneys(ctx, it, zf) {
    const B = ctx.B;
    for (const ch of it.chim || []) {
      const w = ch.w, x0 = ch.x - w / 2, x1 = ch.x + w / 2, zc0 = -w * 0.55, zc1 = w * 0.55;
      B.mat = MAT.brick;
      box(B, x0, ch.y0, zc0, x1, ch.top - 0.2, zc1, [0.5, 0.22, 0.17], 'flrb', 0.8);
      B.mat = MAT.stone;
      box(B, x0 - 0.1, ch.top - 0.2, zc0 - 0.1, x1 + 0.1, ch.top, zc1 + 0.1, [0.42, 0.41, 0.4], 'flrbt');
      // the opening: dark, and a snow rim on the cap
      B.mat = MAT.plain;
      B.quad([x0 + 0.12, ch.top + 0.005, zc1 - 0.12], [x1 - 0.12, ch.top + 0.005, zc1 - 0.12], [x1 - 0.12, ch.top + 0.005, zc0 + 0.12], [x0 + 0.12, ch.top + 0.005, zc0 + 0.12], [0.02, 0.015, 0.012], [0, 1, 0]);
      B.mat = MAT.snow;
      box(B, x0 - 0.1, ch.top, zc1 - 0.02, x1 + 0.1, ch.top + 0.12, zc1 + 0.1, SNOW, 'ft');
      if (ch.zone) {
        // the band in the delivery colour, glowing a little
        const tc = G.TAG[ch.tag] || G.TAG.red;
        B.mat = MAT.plain;
        box(B, x0 - 0.03, ch.top - 0.75, zc0 - 0.03, x1 + 0.03, ch.top - 0.45, zc1 + 0.03, [tc[0], tc[1], tc[2], 0.3], 'flr');
        ctx.zoneChims.push({ x: ch.x, y: ch.top, z: zc1, tag: ch.tag, zone: ch.zone });
      }
      if (ch.smoke) ctx.smoke.push([ch.x, ch.top + 0.2, 0]);
      B.mat = MAT.plain;
    }
  }
  BUILD.house = (ctx, it) => {
    const B = ctx.B, g = gabled(ctx, it, it.base, {});
    const zf = g.zf + 0.001;
    // windows: floors on the long wall, one in the gable; a door
    const floors = Math.max(1, Math.floor((it.h - 0.4) / 2.7)), per = Math.max(1, Math.floor((it.w - 1.2) / 2.3));
    const doorAt = per >= 2 ? Math.floor(per / 2) : -1;
    for (let f = 0; f < floors; f++) for (let i = 0; i < per; i++) {
      const cx = it.x + (i + 0.5) * it.w / per, cy = it.base + 1.45 + f * 2.7;
      if (f === 0 && i === doorAt) continue;
      const lit = ctx.r() < it.lights ? (ctx.r() < 0.18 ? [0.75, 0.82, 1] : WARM) : null;
      const deco = lit && it.xmas && it.xmas !== 'string' && f === 0 && !ctx.done[it.k] ? (ctx.done[it.k] = it.xmas) : null;
      windowAt(ctx, cx, cy, zf, 0.95, 1.3, lit, deco);
    }
    if (it.rh > 1.8) windowAt(ctx, it.x + it.w / 2, it.base + it.h + it.rh * 0.38, zf, 0.7, 0.85, ctx.r() < 0.6 ? WARM : null);
    if (doorAt >= 0 || per === 1) {
      const dx = per === 1 ? it.x + it.w * 0.7 : it.x + (doorAt + 0.5) * it.w / per;
      B.mat = MAT.wood;
      box(B, dx - 0.5, it.base, zf, dx + 0.5, it.base + 2.1, zf + 0.06, [0.24, 0.12, 0.08], 'f');
      B.mat = MAT.plain;
      box(B, dx - 0.75, it.base + 2.15, zf, dx + 0.75, it.base + 2.3, zf + 0.7, TRIM, 'ftb');
      B.mat = MAT.snow; box(B, dx - 0.72, it.base + 2.3, zf + 0.02, dx + 0.72, it.base + 2.42, zf + 0.68, SNOW, 'ft');
      B.mat = MAT.stone; box(B, dx - 0.7, it.base - 0.2, zf, dx + 0.7, it.base + 0.2, zf + 0.9, [0.45, 0.45, 0.45], 'ft');
      B.mat = MAT.plain;
      // a wreath on the door and the lamp over it
      ctx.glows.add(dx + 0.85, it.base + 2.0, zf + 0.25, WARM, 0.6, 0.35, 0.002);
      ctx.lights.add(dx + 0.6, it.base + 2.0, zf + 1.0, mul3(WARM, 0.9), 6);
      box(B, dx - 0.25, it.base + 1.35, zf + 0.06, dx + 0.25, it.base + 1.85, zf + 0.12, [0.1, 0.3, 0.15], 'f');
    }
    chimneys(ctx, it, zf);
  };
  BUILD.wharf = (ctx, it) => {
    const B = ctx.B;
    // stilts and the floor beams
    B.mat = MAT.wood;
    for (let i = 0; i <= 4; i++) for (const sz of [it.depth / 2 - 0.4, 0, -it.depth / 2 + 0.4]) {
      const sx = it.x + 0.35 + (it.w - 0.7) * i / 4;
      box(B, sx - 0.2, it.base - 1.5, sz - 0.2, sx + 0.2, it.fl, sz + 0.2, DARKWOOD, 'flr');
    }
    box(B, it.x - 0.1, it.fl - 0.5, -it.depth / 2, it.x + it.w + 0.1, it.fl, it.depth / 2 + 0.1, [0.25, 0.17, 0.1], 'flr');
    const g = gabled(ctx, it, it.fl, {});
    const zf = g.zf + 0.001;
    // the loading doors up the gable, the hoist beam, a couple of windows each side
    const xm = g.xm, tot = it.h + it.rh * 0.5;
    B.mat = MAT.wood;
    for (let y = it.fl + 0.6; y + 1.6 < it.fl + tot; y += 2.6) {
      box(B, xm - 0.6, y, zf, xm + 0.6, y + 1.6, zf + 0.06, [0.18, 0.11, 0.07], 'f');
      B.mat = MAT.plain; box(B, xm - 0.7, y - 0.08, zf, xm + 0.7, y + 1.68, zf + 0.04, TRIM, 'f'); B.mat = MAT.wood;
    }
    if (it.hoist) { B.mat = MAT.wood; box(B, xm - 0.14, g.ridge - 0.9, zf - 0.2, xm + 0.14, g.ridge - 0.62, zf + 1.6, DARKWOOD, 'flrtd'); B.mat = MAT.plain; }
    const floors = Math.max(1, Math.floor((it.h - 0.5) / 2.6));
    for (let f = 0; f < floors; f++) for (const side of [-1, 1]) {
      const cx = xm + side * it.w * 0.3, cy = it.fl + 1.5 + f * 2.6;
      const lit = ctx.r() < it.lights ? WARM : null;
      const deco = lit && it.xmas && it.xmas !== 'string' && !ctx.done[it.k] ? (ctx.done[it.k] = it.xmas) : null;
      windowAt(ctx, cx, cy, zf, 0.8, 1.1, lit, deco);
    }
    chimneys(ctx, it, zf);
    // reflections of the lit windows wobble in the river (glows just above the water)
    ctx.glows.add(xm, it.base + 0.05, zf + 2, WARM, 0.15, 1.2, 0.002, 0.3);
  };
  BUILD.block = (ctx, it) => {
    const B = ctx.B, x0 = it.x, x1 = it.x + it.w, y0 = it.base, y1 = it.base + it.h, zf = it.depth / 2, zb = -it.depth / 2;
    const col = it.col;
    B.mat = it.brick ? MAT.brick : MAT.plaster;
    grid(B, [x0, y0, zf], [x1, y0, zf], [x0, y1, zf], cells(it.w, 2.2), cells(it.h, 2.2), col);
    grid(B, [x0, y0, zb], [x0, y0, zf], [x0, y1, zb], cells(it.depth, 3), cells(it.h, 3), col);
    grid(B, [x1, y0, zf], [x1, y0, zb], [x1, y1, zf], cells(it.depth, 3), cells(it.h, 3), col);
    // roof: tar felt under snow, a parapet with snow on it
    B.mat = MAT.snow;
    grid(B, [x0, y1 + 0.02, zf], [x1, y1 + 0.02, zf], [x0, y1 + 0.02, zb], cells(it.w, 3), cells(it.depth, 3), [0.86, 0.89, 0.94]);
    B.mat = MAT.stone;
    const cor = mix3(col, [0.9, 0.9, 0.88], 0.4);
    box(B, x0 - 0.15, y1 - 0.5, zf - 0.1, x1 + 0.15, y1, zf + 0.35, cor, 'ftlr');
    box(B, x0 - 0.15, y1 - 0.5, zb, x0 + 0.25, y1 + 0.25, zf, cor, 'ltr');
    box(B, x1 - 0.25, y1 - 0.5, zb, x1 + 0.15, y1 + 0.25, zf, cor, 'rtl');
    B.mat = MAT.snow;
    box(B, x0 - 0.1, y1, zf - 0.05, x1 + 0.1, y1 + 0.16, zf + 0.3, SNOW, 'ft');
    B.mat = MAT.plain;
    // windows: floors above the shop level
    const shop = it.shop && it.h > 6, f0 = shop ? 1 : 0, floors = Math.max(1, Math.floor((it.h - 0.6) / 3.1));
    const per = Math.max(1, Math.floor((it.w - 1) / 2.6));
    for (let f = f0; f < floors; f++) for (let i = 0; i < per; i++) {
      const cx = x0 + (i + 0.5) * it.w / per, cy = y0 + 1.7 + f * 3.1;
      if (cy + 1 > y1 - 0.6) continue;
      const lit = ctx.r() < it.lights ? (ctx.r() < 0.15 ? [0.7, 0.8, 1] : ctx.r() < 0.3 ? [1, 0.62, 0.35] : WARM) : null;
      const deco = lit && it.xmas && it.xmas !== 'string' && !ctx.done[it.k] ? (ctx.done[it.k] = it.xmas) : null;
      windowAt(ctx, cx, cy, zf + 0.001, 1.05, 1.5, lit, deco);
    }
    if (shop) {
      // shop windows: wide and warm, a canopy, a sign
      const n = Math.max(1, Math.floor(it.w / 6));
      for (let i = 0; i < n; i++) {
        const cx = x0 + (i + 0.5) * it.w / n, w = it.w / n - 1.6;
        B.mat = MAT.glass;
        B.quad([cx - w / 2, y0 + 0.5, zf + 0.05], [cx + w / 2, y0 + 0.5, zf + 0.05], [cx + w / 2, y0 + 2.6, zf + 0.05], [cx - w / 2, y0 + 2.6, zf + 0.05], [1, 0.78, 0.5, 0.42], [0, 0, 1]);
        B.mat = MAT.plain;
        ctx.lights.add(cx, y0 + 1.2, zf + 1.5, mul3(WARM, 1.1), 8);
        ctx.glows.add(cx, y0 + 1.6, zf + 0.4, WARM, 0.12, w * 0.8, 0.002);
      }
      box(B, x0, y0 + 2.8, zf, x1, y0 + 3.0, zf + 0.12, mix3(col, [0.2, 0.2, 0.2], 0.5), 'f');
    }
    if (it.xmas === 'string') lightString(ctx, [x0 + 0.2, y1 - 0.65, zf + 0.42], [x1 - 0.2, y1 - 0.65, zf + 0.42], Math.round(it.w * 1.2));
    chimneys(ctx, it, zf);
  };
  BUILD.pad = (ctx, it) => {
    const B = ctx.B, x0 = it.x0, x1 = it.x1, y = it.y, z0 = -3.2, z1 = 3.2;
    B.mat = MAT.wood;
    box(B, x0, y - 0.05, z0, x1, y + 0.35, z1, [0.42, 0.28, 0.16], 'flrt', 1.5);
    // painted marks: a ring of runway lights (gold at home, green where there is fuel)
    const lc = it.home ? [1, 0.78, 0.3] : it.fuel ? [0.35, 1, 0.5] : [0.6, 0.8, 1];
    for (let i = 0; i <= 6; i++) { const x = x0 + 0.3 + (x1 - x0 - 0.6) * i / 6; ctx.glows.add(x, y + 0.42, z1 - 0.1, lc, 0.85, 0.16, 0.0016); }
    for (const px of [x0 + 0.2, x1 - 0.2]) {
      B.mat = MAT.plain;
      box(B, px - 0.07, y + 0.35, z1 - 0.4, px + 0.07, y + 1.5, z1 - 0.26, [0.15, 0.15, 0.15], 'flr');
      box(B, px - 0.16, y + 1.5, z1 - 0.48, px + 0.16, y + 1.85, z1 - 0.18, [1, 0.8, 0.5, 0.8], 'flrt');
      ctx.glows.add(px, y + 1.68, z1 - 0.1, WARM, 0.9, 0.5, 0.0025, 0.05);
      ctx.lights.add(px, y + 1.7, z1 + 0.3, mul3(WARM, 1.1), 7);
    }
    if (it.fuel) {
      // a red fuel barrel at the end of the deck
      B.mat = MAT.plain;
      cyl(B, x1 - 0.9, y + 0.35, -2.2, 0.38, 0.38, 0.95, 10, [0.6, 0.08, 0.06]);
    }
    if (it.poles) { B.mat = MAT.wood; for (const px of [x0 + 0.5, x1 - 0.5]) for (const pz of [z0 + 0.5, z1 - 0.5]) box(B, px - 0.2, it.ground - 0.5, pz - 0.2, px + 0.2, y - 0.05, pz + 0.2, DARKWOOD, 'flr'); }
    B.mat = MAT.snow;
    box(B, x0 + 0.1, y + 0.35, z0 + 0.1, x0 + 0.9, y + 0.5, z1 - 0.1, SNOW, 'ft');
    B.mat = MAT.plain;
  };
  BUILD.ground = (ctx, it) => {
    const B = ctx.B, zb = -80, zf = 34;
    for (let i = 0; i < it.pts.length - 1; i++) {
      const a = it.pts[i], b = it.pts[i + 1], steep = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) * 2;
      if (steep) {
        // a quay wall
        B.mat = MAT.stone;
        grid(B, [a[0], a[1], zf], [b[0], b[1], zf], [a[0], a[1], zb], 1, 12, [0.36, 0.36, 0.36]);
        continue;
      }
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // behind the houses: plain snow; in front: the street (packed snow) between snowbanks
      B.mat = MAT.snow;
      grid(B, [a[0], a[1], -9], [b[0], b[1], -9], [a[0], a[1], zb], cells(len, 4), 6, SNOW);
      if (it.street && !it.quay) {
        grid(B, [a[0], a[1], 8], [b[0], b[1], 8], [a[0], a[1], -9], cells(len, 3), 4, [0.8, 0.84, 0.9]);
        B.mat = MAT.plain;
        grid(B, [a[0], a[1] + 0.01, 18], [b[0], b[1] + 0.01, 18], [a[0], a[1] + 0.01, 8], cells(len, 3), 3, [0.36, 0.38, 0.42]);
        B.mat = MAT.snow;
        grid(B, [a[0], a[1], zf], [b[0], b[1], zf], [a[0], a[1], 18], cells(len, 4), 3, SNOW);
        // snowbanks along the street
        for (const zc of [8.2, 17.8]) {
          grid(B, [a[0], a[1], zc + 0.9], [b[0], b[1], zc + 0.9], [a[0], a[1] + 0.55, zc], cells(len, 3), 1, SNOW);
          grid(B, [a[0], a[1] + 0.55, zc], [b[0], b[1] + 0.55, zc], [a[0], a[1], zc - 0.9], cells(len, 3), 1, SNOW);
        }
      } else {
        B.mat = MAT.snow;
        grid(B, [a[0], a[1], zf], [b[0], b[1], zf], [a[0], a[1], -9], cells(len, 4), 6, it.quay ? [0.82, 0.85, 0.9] : SNOW);
      }
      // the front edge (seen when the camera is low)
      B.mat = MAT.snow;
      grid(B, [a[0], a[1] - 14, zf], [b[0], b[1] - 14, zf], [a[0], a[1], zf], cells(len, 4), 2, [0.7, 0.74, 0.8]);
    }
    B.mat = MAT.plain;
  };
  BUILD.water = (ctx, it) => { ctx.water.push(it); };
  BUILD.lamp = (ctx, it) => {
    const B = ctx.B, x = it.x, y = it.base, z = 7.3;
    B.mat = MAT.plain;
    box(B, x - 0.08, y, z - 0.08, x + 0.08, y + 5.2, z + 0.08, [0.1, 0.11, 0.12], 'flr');
    box(B, x - 0.08, y + 5.1, z - 0.08, x + 0.08, y + 5.22, z + 1.3, [0.1, 0.11, 0.12], 'flrt');
    box(B, x - 0.25, y + 4.9, z + 1.0, x + 0.25, y + 5.1, z + 1.5, [1, 0.8, 0.5, 1], 'flrd');
    ctx.glows.add(x, y + 4.95, z + 1.25, SODIUM, 1, 0.7, 0.003);
    ctx.lights.add(x, y + 4.6, z + 1.3, mul3(SODIUM, 2.4), 15);
    // a wreath of lights round the pole
    B.mat = MAT.snow; box(B, x - 0.1, y + 5.22, z - 0.1, x + 0.1, y + 5.3, z + 1.3, SNOW, 't'); B.mat = MAT.plain;
  };
  BUILD.spruce = (ctx, it) => {
    const B = ctx.B, r = G.RNG(Math.round(it.seed * 13) + 7);
    const tiers = 4, zc = it.zc != null ? it.zc : 0;
    B.mat = MAT.plain;
    cyl(B, it.x, it.base - 0.3, zc, 0.22, 0.18, it.h * 0.25, 6, [0.22, 0.14, 0.08]);
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y = it.base + it.h * (0.15 + t * 0.72), rr = it.w / 2 * (1 - t * 0.72), hh = it.h * 0.36;
      cyl(B, it.x, y, zc, rr, 0.05, hh, 8, [0.06 + r() * 0.03, 0.16 + r() * 0.05, 0.1], false);
      B.mat = MAT.snow;
      cyl(B, it.x, y + hh * 0.42, zc, rr * 0.62, 0.04, hh * 0.5, 8, SNOW, false);
      B.mat = MAT.plain;
      if (it.lights) for (let k = 0; k < 7; k++) { const a = r() * TAU; ctx.glows.add(it.x + Math.cos(a) * rr * 0.8, y + 0.3, zc + Math.abs(Math.sin(a)) * rr * 0.8, XMAS[k % 5], 0.85, 0.18, 0.0015, 0.3); }
    }
  };
  BUILD.xtree = (ctx, it) => {
    const B = ctx.B, r = G.RNG(99);
    B.mat = MAT.plain;
    box(B, it.x - 0.5, it.base, -0.5, it.x + 0.5, it.base + 1.2, 0.5, [0.3, 0.2, 0.12]);
    const tiers = 7;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y = it.base + 1.2 + (it.h - 1.2) * t * 0.92, rr = it.w / 2 * (1 - t * 0.9), hh = (it.h - 1.2) * 0.22;
      cyl(B, it.x, y, 0, rr, 0.1, hh, 12, [0.05, 0.17, 0.09], false);
      B.mat = MAT.snow; cyl(B, it.x, y + hh * 0.5, 0, rr * 0.55, 0.05, hh * 0.45, 12, SNOW, false); B.mat = MAT.plain;
      for (let k = 0; k < 10 + (tiers - i) * 3; k++) { const a = r() * TAU; ctx.glows.add(it.x + Math.cos(a) * rr * 0.85, y + 0.2 + r() * 0.4, Math.sin(a) * rr * 0.85, k % 3 ? [1, 0.85, 0.55] : XMAS[k % 5], 0.9, 0.22, 0.0016, 0.2); }
      ctx.lights.add(it.x, y + 1, rr + 1.5, mul3(WARM, 0.8), 7);
    }
  };
  BUILD.stand = (ctx, it) => {
    const B = ctx.B; B.mat = MAT.stone;
    cyl(B, it.x, it.base, 0, 1.6, 1.5, 0.6, 12, [0.4, 0.4, 0.42]);
    B.mat = MAT.plain;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ctx.glows.add(it.x + Math.cos(a) * 1.7, it.base + 0.7, Math.sin(a) * 1.7, [0.3, 1, 0.5], 0.8, 0.18, 0.0016, 0.3); }
  };
  BUILD.column = (ctx, it) => {
    const B = ctx.B, x = it.x, y = it.base;
    B.mat = MAT.stone;
    box(B, x - 2.6, y - 0.5, -2.6, x + 2.6, y + 3.6, 2.6, [0.5, 0.5, 0.5], 'flrt');
    cyl(B, x, y + 3.6, 0, 0.95, 0.85, 15.9, 14, [0.62, 0.62, 0.6]);
    // the king on top (a simple standing figure with a raised hand)
    B.mat = MAT.plain;
    cyl(B, x, y + 19.5, 0, 0.55, 0.38, 2.1, 10, [0.3, 0.42, 0.38]);
    cyl(B, x, y + 21.6, 0, 0.26, 0.22, 0.55, 10, [0.3, 0.42, 0.38]);
    box(B, x + 0.3, y + 21.0, -0.1, x + 0.45, y + 22.6, 0.1, [0.3, 0.42, 0.38]);
    B.mat = MAT.snow; box(B, x - 2.5, y + 3.6, -2.5, x + 2.5, y + 3.8, 2.5, SNOW, 'ft'); B.mat = MAT.plain;
    for (const [lx, lz] of [[-5, 4], [5, 4]]) ctx.lights.add(x + lx, y + 0.5, lz, [3, 2.6, 2], 26);
  };
  BUILD.truck = (ctx, it) => {
    const B = ctx.B, x = it.x, y = it.base;
    B.mat = MAT.plain;
    box(B, x, y + 0.7, -1.2, x + 15, y + 1.6, 1.2, [0.2, 0.35, 0.5]);
    box(B, x + 15, y + 0.7, -1.25, x + 19.5, y + 3.4, 1.25, [0.75, 0.15, 0.1]);
    B.mat = MAT.glass;
    B.quad([x + 18.4, y + 2.1, 1.26], [x + 19.4, y + 2.1, 1.26], [x + 19.4, y + 3.1, 1.26], [x + 18.4, y + 3.1, 1.26], [0.06, 0.08, 0.1, 0], [0, 0, 1]);
    B.mat = MAT.plain;
    for (const wx of [x + 2.5, x + 5, x + 12, x + 17.5]) { box(B, wx - 0.55, y, 0.9, wx + 0.55, y + 1.1, 1.35, [0.05, 0.05, 0.05], 'flrt'); }
    ctx.glows.add(x + 19.6, y + 1.1, 0.9, [1, 0.95, 0.8], 0.8, 0.3, 0.002);
    ctx.glows.add(x + 19.4, y + 3.5, 1, [1, 0.6, 0.1], 0.9, 0.2, 0.002, 1);
  };
  BUILD.ship = (ctx, it) => {
    const B = ctx.B, x = it.x, y = it.base, dk = it.deck;
    B.mat = MAT.plain;
    // the hull: dark blue with a red waterline
    B.quad([x + 4, y - 4, 4], [x + 92, y - 4, 4], [x + 100, dk, 4.5], [x, dk, 4.5], [0.08, 0.12, 0.22], [0, -0.1, 1]);
    B.quad([x + 2, y + 0.3, 4.4], [x + 97, y + 0.3, 4.4], [x + 97.5, y + 1, 4.45], [x + 1.5, y + 1, 4.45], [0.5, 0.08, 0.06], [0, 0, 1]);
    grid(B, [x, dk, 4.5], [x + 100, dk, 4.5], [x, dk, -4.5], 12, 2, [0.35, 0.3, 0.26]);
    B.mat = MAT.plaster;
    box(B, x + 4, dk, -4, x + 24, dk + 9, 4, [0.88, 0.88, 0.86], 'flrt', 2.5);
    B.mat = MAT.glass;
    for (let i = 0; i < 6; i++) { const wx = x + 6 + i * 3; B.quad([wx, dk + 6, 4.02], [wx + 2, dk + 6, 4.02], [wx + 2, dk + 7.4, 4.02], [wx, dk + 7.4, 4.02], i % 2 ? [1, 0.8, 0.5, 0.35] : [0.06, 0.08, 0.1, 0], [0, 0, 1]); }
    B.mat = MAT.plain;
    box(B, x + 11, dk + 9, -2, x + 17, dk + 14.5, 2, [0.7, 0.1, 0.08], 'flr');
    box(B, x + 88.6, dk, -0.4, x + 89.4, dk + 16, 0.4, [0.8, 0.8, 0.8], 'flr');
    // lights along the stays and the deck
    lightString(ctx, [x + 17, dk + 14, 0.5], [x + 89, dk + 16, 0.5], 22);
    lightString(ctx, [x + 89, dk + 16, 0.5], [x + 99, dk + 0.5, 0.5], 6);
    for (let i = 0; i < 4; i++) ctx.lights.add(x + 30 + i * 18, dk + 6, 5, mul3(WARM, 1.3), 13);
  };
  BUILD.crane = (ctx, it) => {
    const B = ctx.B, x = it.x, y = it.base, h = it.h;
    B.mat = MAT.plain;
    const yc = [0.85, 0.6, 0.1];
    for (const [ox, oz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) box(B, x + ox - 0.2, y, oz - 0.2, x + ox + 0.2, y + h, oz + 0.2, yc, 'flr');
    for (let yy = y + 2; yy < y + h; yy += 3) { box(B, x - 1.9, yy, 1.6, x + 1.9, yy + 0.2, 2, yc, 'f'); B.beam([x - 1.8, yy, 1.9], [x + 1.8, yy + 3, 1.9], 0.07, 0.07, yc); }
    box(B, x + it.j0, y + h, -0.8, x + it.j1, y + h + 1.3, 0.8, yc, 'flrtd');
    box(B, x - 2.5, y + h - 4, -2.2, x + 2.5, y + h, 2.2, [0.8, 0.8, 0.78], 'flrt');
    ctx.glows.add(x + it.j0 + 0.5, y + h + 1.6, 0.8, [1, 0.15, 0.1], 1, 0.3, 0.0025, 1);
    ctx.glows.add(x, y + h + 1.6, 0.8, [1, 0.15, 0.1], 1, 0.3, 0.0025, 1);
    // the hook cable
    box(B, x + it.j0 + 4, y + h - 9, -0.04, x + it.j0 + 4.08, y + h, 0.04, [0.1, 0.1, 0.1], 'f');
    box(B, x + it.j0 + 3.6, y + h - 9.6, -0.3, x + it.j0 + 4.5, y + h - 9, 0.3, [0.2, 0.2, 0.2]);
  };
  BUILD.mast = (ctx, it) => {
    const B = ctx.B, x = it.x, y = it.base, h = it.h;
    B.mat = MAT.plain;
    box(B, x - 0.8, y, -0.8, x + 0.8, y + h, 0.8, [0.75, 0.75, 0.75], 'flr', 4);
    for (let yy = y + 10; yy < y + h; yy += 15) ctx.glows.add(x, yy, 0.9, [1, 0.12, 0.08], 1, 0.4, 0.003, 0.8);
    ctx.glows.add(x, y + h + 0.3, 0.9, [1, 0.12, 0.08], 1, 0.5, 0.003, 0.9);
  };
  // the cathedral seen from the north (also used far away: o.z shifts it back, o.k scales it)
  function cathedral(ctx, x, base, o) {
    o = o || {};
    const B = ctx.B, z = o.z || 0, k = o.k || 1, play = !o.z;
    const S = (v) => v * k;
    const stone = [0.52, 0.53, 0.52], cop = [0.25, 0.5, 0.42], dz = S(12);
    const X = (v) => x + S(v), Y = (v) => base + S(v);
    const lod = play ? 2.5 : 8;
    B.mat = MAT.stone;
    // west front, nave, central tower, choir, octagon
    box(B, X(0), Y(-1), z - dz, X(22), Y(30), z + dz, stone, 'flrb', lod);
    box(B, X(22), Y(-1), z - S(9), X(72), Y(20), z + S(9), stone, 'flt', lod);
    box(B, X(72), Y(-1), z - S(10), X(90), Y(50), z + S(10), stone, 'flr', lod);
    box(B, X(90), Y(-1), z - S(8), X(114), Y(19), z + S(8), stone, 'ftr', lod);
    box(B, X(114), Y(-1), z - S(7), X(128), Y(22), z + S(7), stone, 'ftr', lod);
    // west towers
    for (const tx of [1, 17]) box(B, X(tx), Y(29), z - S(2), X(tx + 4), Y(44), z + S(2), stone, 'flrt', lod);
    // roofs: copper (nave ridge along x at the play plane)
    B.mat = MAT.roof;
    const roofLong = (x0, x1, eave, ridge, half) => {
      grid(B, [X(x0), Y(eave), z + S(half)], [X(x1), Y(eave), z + S(half)], [X(x0), Y(ridge), z], cells(S(x1 - x0), 4), 2, cop);
      grid(B, [X(x1), Y(eave), z - S(half)], [X(x0), Y(eave), z - S(half)], [X(x1), Y(ridge), z], cells(S(x1 - x0), 4), 2, cop);
    };
    roofLong(22, 72, 20, 31, 9.5); roofLong(90, 114, 19, 27, 8.5);
    // spire and pinnacles
    cyl(B, X(81), Y(49.8), z, S(4.5), S(0.15), S(42), 8, cop);
    cyl(B, X(3), Y(44), z, S(2.2), S(0.1), S(8), 8, cop); cyl(B, X(19), Y(44), z, S(2.2), S(0.1), S(8), 8, cop);
    cyl(B, X(121), Y(22), z, S(7.8), S(0.5), S(11), 8, cop);
    // snow on the roofs
    B.mat = MAT.snow;
    grid(B, [X(22), Y(20.3), z + S(9.3)], [X(72), Y(20.3), z + S(9.3)], [X(22), Y(31.1), z + S(0.4)], cells(S(50), 5), 1, SNOW);
    grid(B, [X(90), Y(19.3), z + S(8.3)], [X(114), Y(19.3), z + S(8.3)], [X(90), Y(27.1), z + S(0.4)], cells(S(24), 5), 1, SNOW);
    box(B, X(72), Y(50), z - S(10), X(90), Y(50.25), z + S(10), SNOW, 't');
    box(B, X(0), Y(30), z - dz, X(22), Y(30.25), z + dz, SNOW, 't');
    B.mat = MAT.plain;
    // lit windows: lancets along the nave and choir (warm and coloured), the rose window in the west front's side
    const lancet = (cx, cy, w, h, zz, col) => {
      B.mat = MAT.glass;
      B.quad([cx - w / 2, cy, zz], [cx + w / 2, cy, zz], [cx + w / 2, cy + h, zz], [cx - w / 2, cy + h, zz], [col[0], col[1], col[2], 0.38], [0, 0, 1]);
      B.quad([cx - w / 2, cy + h, zz], [cx + w / 2, cy + h, zz], [cx, cy + h + w * 0.7, zz], [cx, cy + h + w * 0.7, zz], [col[0], col[1], col[2], 0.38], [0, 0, 1]);
      B.mat = MAT.plain;
    };
    const glassCol = (i) => [[1, 0.75, 0.4], [0.5, 0.55, 1], [1, 0.45, 0.3], [0.5, 0.9, 0.7]][i % 4];
    for (let i = 0; i < 9; i++) lancet(X(25 + i * 5.3), Y(5), S(1.6), S(9), z + S(9) + 0.02, glassCol(i));
    for (let i = 0; i < 4; i++) lancet(X(93 + i * 5.5), Y(5), S(1.6), S(9), z + S(8) + 0.02, glassCol(i + 2));
    for (let i = 0; i < 3; i++) lancet(X(76 + i * 5), Y(32), S(1.3), S(9), z + S(10) + 0.02, glassCol(i + 1));
    // the rose window on the west front (seen on its north face here: a big round glow)
    B.mat = MAT.glass;
    const rx = X(11), ry = Y(21), rr = S(4.6);
    B.need(25);
    const c0 = B.vWorld(rx, ry, z + dz + 0.03, 0, 0, 1, [1, 0.6, 0.35, 0.55]);
    const ring = [];
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, cc = glassCol(i); ring.push(B.vWorld(rx + Math.cos(a) * rr, ry + Math.sin(a) * rr, z + dz + 0.03, 0, 0, 1, [cc[0], cc[1], cc[2], 0.5])); }
    for (let i = 0; i < 24; i++) B.tri(c0, ring[i], ring[(i + 1) % 24]);
    B.mat = MAT.plain;
    for (let i = 0; i < 3; i++) lancet(X(5 + i * 6), Y(3), S(1.8), S(10), z + dz + 0.02, glassCol(i));
    // buttresses along the nave
    B.mat = MAT.stone;
    for (let i = 0; i <= 10; i++) box(B, X(22.3 + i * 4.9), Y(-1), z + S(9), X(23.3 + i * 4.9), Y(16), z + S(10.6), stone, 'flrt');
    B.mat = MAT.plain;
    // floodlights at the foot of the walls
    const fl = [1.0, 0.86, 0.66];
    const I = play ? 1 : 2.5;
    for (let i = 0; i < 7; i++) ctx.lights.add(X(8 + i * 19), Y(1), z + S(17), mul3(fl, 7 * I), S(38));
    ctx.lights.add(X(81), Y(48), z + S(26), mul3(fl, 7 * I), S(60));
    ctx.glows.add(X(11), Y(21), z + dz + 1, [1, 0.6, 0.4], 0.35, S(7), 0.002);
  }
  BUILD.church = (ctx, it) => cathedral(ctx, it.x, it.base, {});
  // the telecom tower (also far away)
  function tower(ctx, x, base, o) {
    o = o || {};
    const B = ctx.B, z = o.z || 0, k = o.k || 1, S = (v) => v * k, Y = (v) => base + S(v);
    const con = [0.72, 0.72, 0.7];
    B.mat = MAT.plaster;
    cyl(B, x, Y(-1), z, S(3.5), S(3.2), S(67), 16, con);
    cyl(B, x, Y(66), z, S(9), S(9), S(8), 24, [0.55, 0.55, 0.56]);
    B.mat = MAT.glass;
    cyl(B, x, Y(68.5), z, S(9.05), S(9.05), S(3), 24, [1, 0.8, 0.5, 0.35], false);
    B.mat = MAT.plaster;
    cyl(B, x, Y(74), z, S(2.6), S(2.4), S(18), 12, con);
    B.mat = MAT.plain;
    cyl(B, x, Y(92), z, S(0.7), S(0.45), S(32), 8, [0.85, 0.85, 0.85]);
    B.mat = MAT.snow; cyl(B, x, Y(74), z, S(8.9), S(8.5), S(0.3), 24, SNOW); B.mat = MAT.plain;
    for (const yy of [60, 92, 105, 124]) ctx.glows.add(x, Y(yy), z + S(3.6), [1, 0.1, 0.06], 1, S(1.2), 0.003, 0.9);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.glows.add(x + Math.cos(a) * S(9.2), Y(70), z + Math.sin(a) * S(9.2), WARM, 0.5, S(1.2), 0.0018); }
    ctx.lights.add(x, Y(2), z + S(12), [3.5, 3.2, 2.8], S(40));
    ctx.lights.add(x, Y(64), z + S(16), [2, 1.8, 1.5], S(26));
  }
  BUILD.tower = (ctx, it) => tower(ctx, it.x, it.base, {});
  // the old town bridge from the side, far behind (red wooden truss on piers, with its portal)
  function bridge(ctx, x0, x1, z) {
    const B = ctx.B, red = [0.55, 0.12, 0.09], y = 6, L = x1 - x0, n = Math.max(2, Math.round(L / 20));
    B.mat = MAT.wood;
    box(B, x0, y - 1.2, z - 3, x1, y, z + 3, red, 'flt', 5);
    for (let xx = x0; xx <= x1; xx += 4.2) box(B, xx - 0.12, y, z + 2.8, xx + 0.12, y + 1.2, z + 3, red, 'f');
    box(B, x0, y + 1.2, z + 2.8, x1, y + 1.4, z + 3.05, red, 'f');
    B.mat = MAT.snow; box(B, x0, y, z - 2.8, x1, y + 0.12, z + 2.8, SNOW, 't');
    B.mat = MAT.stone;
    for (let i = 1; i < n; i++) { const px = x0 + L * i / n; box(B, px - 1.6, -3, z - 2.6, px + 1.6, y - 1.2, z + 2.6, [0.4, 0.4, 0.4], 'flr'); }
    B.mat = MAT.wood;
    // the portal at the near end
    box(B, x0 - 1.2, y, z - 3.2, x0, y + 7, z + 3.2, red, 'flr');
    box(B, x0 - 1.5, y + 6.5, z + 2.6, x0 + 6, y + 8, z + 3.4, red, 'flrt');
    B.mat = MAT.plain;
    for (let xx = x0 + 4; xx < x1; xx += 10) { ctx.glows.add(xx, y + 2.2, z + 3.3, SODIUM, 0.9, 0.5, 0.002); ctx.lights.add(xx, y + 2, z + 4, mul3(SODIUM, 1.4), 9); }
  }

  // ---------- background: rows of houses behind, hills with town lights, the sky ----------
  function backRows(ctx, W) {
    const B = ctx.B, r = ctx.r, x0 = W.x0 - 150, x1 = W.x1 + 150;
    const gy = (x) => { let y = 0; const g = W.groundAt ? W.groundAt(x) : 0; y = g; return y; };
    for (const row of [{ z: -44, d: 10, hs: [6, 14] }, { z: -78, d: 12, hs: [8, 19] }, { z: -125, d: 14, hs: [10, 26] }]) {
      let x = x0 + r() * 8;
      while (x < x1) {
        const w = 8 + r() * 10, h = row.hs[0] + r() * (row.hs[1] - row.hs[0]), base = Math.max(-1, gy(x + w / 2)), zf = row.z + row.d / 2;
        if (W.waterY(x) != null && W.groundAt(x) < -1.5 || W.waterY(x + w) != null && W.groundAt(x + w) < -1.5) { x += 6; continue; }
        const col = mix3([[0.55, 0.15, 0.12], [0.78, 0.56, 0.2], [0.86, 0.84, 0.78], [0.62, 0.6, 0.56], [0.74, 0.5, 0.44]][Math.floor(r() * 5)], [0.3, 0.3, 0.35], 0.3);
        B.mat = MAT.plaster;
        const gab = r() < 0.55;
        box(B, x, base - 2, row.z - row.d / 2, x + w, base + h, zf, col, 'flr');
        if (gab) {
          const rh = w * 0.35;
          gable(B, x, x + w, base + h, base + h + rh, zf, col, false, 1);
          B.mat = MAT.snow;
          B.quad([x - 0.3, base + h - 0.1, row.z - row.d / 2], [x - 0.3, base + h - 0.1, zf + 0.3], [x + w / 2, base + h + rh + 0.15, zf + 0.3], [x + w / 2, base + h + rh + 0.15, row.z - row.d / 2], SNOW);
          B.quad([x + w + 0.3, base + h - 0.1, zf + 0.3], [x + w + 0.3, base + h - 0.1, row.z - row.d / 2], [x + w / 2, base + h + rh + 0.15, row.z - row.d / 2], [x + w / 2, base + h + rh + 0.15, zf + 0.3], SNOW);
        } else { B.mat = MAT.snow; box(B, x, base + h, row.z - row.d / 2, x + w, base + h + 0.2, zf, SNOW, 't'); }
        B.mat = MAT.glass;
        const per = Math.max(1, Math.floor(w / 2.6)), floors = Math.max(1, Math.floor(h / 3));
        for (let f = 0; f < floors; f++) for (let i = 0; i < per; i++) {
          if (r() > 0.32) continue;
          const cx = x + (i + 0.5) * w / per, cy = base + 1.6 + f * 3;
          const c = r() < 0.2 ? [0.7, 0.8, 1] : WARM;
          B.quad([cx - 0.5, cy - 0.65, zf + 0.03], [cx + 0.5, cy - 0.65, zf + 0.03], [cx + 0.5, cy + 0.65, zf + 0.03], [cx - 0.5, cy + 0.65, zf + 0.03], [c[0], c[1] * 0.9, c[2] * 0.75, 0.2 + r() * 0.15], [0, 0, 1]);
          if (r() < 0.12) ctx.glows.add(cx, cy, zf + 0.3, c, 0.1, 1.2, 0.0015);
        }
        if (r() < 0.12) lightString(ctx, [x + 0.3, base + h - 0.5, zf + 0.2], [x + w - 0.3, base + h - 0.5, zf + 0.2], Math.round(w));
        B.mat = MAT.plain;
        x += w + 0.5 + r() * 4;
      }
    }
  }
  // the town spreading out behind, all the way to the hills: a snowy plain (hazed like the rows of houses) dotted
  // with windows and street lights, which shine through the haze
  function townPlain(ctx, W) {
    const B = ctx.B, r = G.RNG(57), cx = (W.x0 + W.x1) / 2;
    B.mat = MAT.snow;
    const gz = [-82, -140, -220, -330, -480, -700], gx = 26;
    for (let j = 0; j < gz.length - 1; j++) for (let i = 0; i < gx; i++) {
      const xa = cx - 2600 + i * 5200 / gx, xb = xa + 5200 / gx;
      const k = 0.75 + r() * 0.4;
      B.quad([xa, -0.6, gz[j]], [xb, -0.6, gz[j]], [xb, -0.6, gz[j + 1]], [xa, -0.6, gz[j + 1]], [0.36 * k, 0.4 * k, 0.5 * k], [0, 1, 0]);
    }
    B.mat = MAT.plain;
    for (let i = 0; i < 520; i++) {
      // clustered: most lights near the middle, thinning out sideways
      const x = cx + (r() + r() + r() - 1.5) * 1100, z = -95 - Math.pow(r(), 1.4) * 560;
      ctx.glows.add(x, 0.6 + r() * 6, z, r() < 0.75 ? WARM : r() < 0.5 ? [0.8, 0.9, 1] : XMAS[Math.floor(r() * 5)], 0.9 + r() * 0.7, 0.3, 0.012, 0.04);
    }
    // streets: lines of sodium lamps running into the distance
    for (let k = 0; k < 16; k++) {
      const x0 = cx + (r() - 0.5) * 1400, z0 = -90 - r() * 80, ang = -Math.PI / 2 + (r() - 0.5) * 1.3, len = 150 + r() * 350;
      for (let d = 0; d < len; d += 14) ctx.glows.add(x0 + Math.cos(ang) * d, 0.9, z0 + Math.sin(ang) * d, SODIUM, 1.1, 0.3, 0.01, 0);
    }
  }
  function farHills(ctx, W, def) {
    const B = ctx.B, r = G.RNG(31), cx = (W.x0 + W.x1) / 2;
    B.mat = MAT.snow;
    for (const ring of [{ z: -700, h: 160, c: [0.5, 0.55, 0.65] }, { z: -1300, h: 300, c: [0.42, 0.47, 0.58] }]) {
      let prev = null;
      for (let i = 0; i <= 40; i++) {
        const x = cx - 2600 + i * 130, y = ring.h * (0.45 + 0.35 * Math.sin(i * 0.37 + ring.z) + 0.2 * Math.sin(i * 1.3 + 2)) + (r() - 0.5) * 20;
        if (prev) B.quad([prev[0], -5, ring.z], [x, -5, ring.z], [x, y, ring.z], [prev[0], prev[1], ring.z], ring.c, [0, 0.3, 1]);
        prev = [x, y];
        // town lights scattered on the lower slopes
        if (ring.z === -700) for (let k = 0; k < 7; k++) { const lx = x + (r() - 0.5) * 130, ly = 2 + r() * y * 0.45; ctx.glows.add(lx, ly, ring.z + 5, r() < 0.8 ? WARM : [0.8, 0.9, 1], 0.6, 0.06, 0.0011, 0.1); }
      }
    }
    // the fjord's far shore lights, low
    for (let i = 0; i < 160; i++) ctx.glows.add(cx - 1800 + r() * 3600, 1 + r() * 18, -420 - r() * 160, r() < 0.85 ? SODIUM : WARM, 0.7, 0.05, 0.001, 0.05);
  }

  // bake the lights into a finished builder (every vertex: position + normal -> light bytes)
  function bakeAll(B, lights) {
    const S = B.S;
    for (const c of B.chunks) {
      const f = new Float32Array(c.buf), i8 = new Int8Array(c.buf), u8 = new Uint8Array(c.buf);
      for (let i = 0; i < c.n; i++) {
        const o = i * S, fo = o >> 2;
        const L = lights.bake(f[fo], f[fo + 1], f[fo + 2], i8[o + 12] / 127, i8[o + 13] / 127, i8[o + 14] / 127);
        u8[o + 20] = Math.min(255, L[0] * 255 + 0.5); u8[o + 21] = Math.min(255, L[1] * 255 + 0.5); u8[o + 22] = Math.min(255, L[2] * 255 + 0.5); u8[o + 23] = Math.min(255, L[3] * 255 + 0.5);
      }
    }
  }
  // a low hill far away (under the telecom tower), snow with a few lights
  function hill(ctx, x, z, r, h, y0) {
    const B = ctx.B, n = 16, m = 5, pt = (i, j) => { const a = Math.PI * i / n, d = r * (1 - j / m); const k = 1 - (d / r) * (d / r); return [x + Math.cos(a) * d, y0 + h * Math.sqrt(Math.max(0, k)), z - Math.sin(a) * d * 0.6]; };
    B.mat = MAT.snow;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) B.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), [0.8, 0.84, 0.9]);
    B.mat = MAT.plain;
    const r2 = G.RNG(Math.round(x));
    for (let k = 0; k < 40; k++) { const a = r2() * Math.PI, d = r * (0.3 + r2() * 0.65); const p = pt(0, 0); const yy = y0 + h * Math.sqrt(Math.max(0, 1 - (d / r) * (d / r))); ctx.glows.add(x + Math.cos(a) * d, yy + 1, z - Math.sin(a) * d * 0.6 + 2, r2() < 0.8 ? WARM : [0.8, 0.9, 1], 0.55, 0.1, 0.0012, 0.05); }
  }
  // a forest behind the play plane (the mountain level): rows of snowy spruces on the slope
  function forestRows(ctx, W) {
    const B = ctx.B, r = ctx.r;
    for (const zr of [-16, -28, -44, -64, -90]) {
      for (let x = W.x0 - 80; x < W.x1 + 80; x += 3 + r() * 5) {
        const h = 6 + r() * 8, base = W.groundAt(x) - 0.5, zc = zr + (r() - 0.5) * 8, w = h * 0.42;
        B.mat = MAT.plain;
        cyl(B, x, base + h * 0.12, zc, w / 2, 0.05, h * 0.88, 6, [0.05, 0.13, 0.09], false);
        B.mat = MAT.snow;
        cyl(B, x, base + h * 0.45, zc, w * 0.3, 0.04, h * 0.5, 6, SNOW, false);
      }
    }
    B.mat = MAT.plain;
  }

  // ---------- the whole level ----------
  W3.build = function (W) {
    const def = W.def, lights = new Lights(), glows = new Glows();
    lights.skyK = 1;
    const B = new G.MeshBuilder('world', { cap: 65000 });
    const ctx = { B, lights, glows, r: G.RNG(1234 + W.id.length * 77), done: {}, k: 0, zoneChims: [], smoke: [], water: [] };
    W.groundAt = (x) => { let y = -2; for (const it of W.items) if (it.t === 'ground') for (let i = 0; i < it.pts.length - 1; i++) { const a = it.pts[i], b = it.pts[i + 1]; if (x >= a[0] && x <= b[0] && b[0] > a[0]) y = Math.max(y, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } return y; };
    for (const it of W.items) { ctx.k = it.k; const f = BUILD[it.t]; if (f) f(ctx, it); }
    const bg = def.bg || {};
    // the landmarks far behind get their own mesh: they are drawn with a thinner haze than the rows of houses
    const midB = new G.MeshBuilder('world', { cap: 65000 });
    ctx.B = midB;
    if (bg.cathedral) cathedral(ctx, bg.cathedral[0], 0, { z: bg.cathedral[1], k: 1 });
    if (bg.tower) { hill(ctx, bg.tower[0], bg.tower[1], 260, 50, -2); tower(ctx, bg.tower[0], 49, { z: bg.tower[1], k: 1 }); }
    if (bg.bridge) {
      // the old town bridge across the river (the river runs into the picture): it spans the water under bg.bridge[0]
      const w = W.water.find((q) => bg.bridge[0] > q.x0 && bg.bridge[0] < q.x1);
      let x0 = bg.bridge[0] - 42, x1 = bg.bridge[0] + 42;
      if (w) { for (const it of W.items) if (it.t === 'ground') for (let i = 0; i < it.pts.length - 1; i++) { const a = it.pts[i], b = it.pts[i + 1]; if (Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) * 2) { const qx = (a[0] + b[0]) / 2; if (qx < bg.bridge[0]) x0 = Math.max(x0 - 999, qx); else x1 = qx; } } }
      bridge(ctx, x0, x1, bg.bridge[1]);
    }
    ctx.B = B;
    if (bg.city) forestRows(ctx, W); else backRows(ctx, W);
    townPlain(ctx, W);
    bakeAll(B, lights);
    bakeAll(midB, lights);
    const main = B;
    // the far layer (no lights of its own reach it; fogged lightly)
    const farB = new G.MeshBuilder('world', { bake: () => [0, 0, 0, 1], cap: 8192 });
    ctx.B = farB;
    farHills(ctx, W, def);
    // sky dome and stars
    const sky = new G.MeshBuilder('world', { bake: () => G.NOLIGHT, cap: 4096 });
    for (let j = 0; j < 8; j++) for (let i = 0; i < 24; i++) {
      const p = (a, e) => [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
      const a0 = i / 24 * TAU, a1 = (i + 1) / 24 * TAU, e0 = -0.3 + j / 8 * (Math.PI / 2 + 0.3), e1 = -0.3 + (j + 1) / 8 * (Math.PI / 2 + 0.3);
      sky.quad(p(a0, e0), p(a1, e0), p(a1, e1), p(a0, e1), [1, 1, 1], [0, 1, 0]);
    }
    const stars = new G.MeshBuilder('pts', { cap: 2048 });
    const rs = G.RNG(77);
    for (let i = 0; i < 1400; i++) {
      const a = rs() * TAU, e = Math.asin(rs() * 0.98);
      stars.point(stars.vPts(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a), rs(), rs() * rs(), 0.3 + rs() * 0.7, 0));
    }
    // aurora curtains over the hills behind the town
    const aur = new G.MeshBuilder('fx', { cap: 2048 });
    const ra = G.RNG(5);
    for (let c = 0; c < 4; c++) {
      const ang0 = -Math.PI / 2 + (ra() - 0.5) * 1.4, span = 0.6 + ra() * 0.7, R = 2400 + ra() * 1600, H0 = 260 + ra() * 260, H1 = H0 + 500 + ra() * 600;
      const n = 30, inten = 0.5 + ra() * 0.6, ph = ra() * 10;
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const t = i / n, a = ang0 + (t - 0.5) * span;
        const x = Math.cos(a) * R, z = Math.sin(a) * R;
        const sx = -Math.sin(a) * 0.5, sz = Math.cos(a) * 0.5;
        const v0 = aur.vFx(x, H0, z, t, 0, [1, 1, 1, 1], sx, sz, ph, inten), v1 = aur.vFx(x, H1, z, t, 1, [1, 1, 1, 1], sx, sz, ph, inten);
        if (prev) aur.quadI(prev[0], v0, v1, prev[1]);
        prev = [v0, v1];
      }
    }
    // snowfall points (a box around the camera)
    const snow = new G.MeshBuilder('pts', { cap: 6000 });
    const rn = G.RNG(9);
    for (let i = 0; i < 5000; i++) snow.point(snow.vPts(rn(), rn(), rn(), rn(), rn(), rn(), 0));
    // water surfaces
    const water = new G.MeshBuilder('world', { bake: () => G.NOLIGHT, cap: 256 });
    for (const w of ctx.water) water.quad([w.x0, w.y, 40], [w.x1, w.y, 40], [w.x1, w.y, -90], [w.x0, w.y, -90], [0, 0, 0], [0, 1, 0]);
    const E = G.gl3d;
    const M = {
      world: E.mesh(main.data()), mid: midB.count ? E.mesh(midB.data()) : null, far: E.mesh(farB.data()), sky: E.mesh(sky.data()), stars: E.mesh(stars.data()), aurora: E.mesh(aur.data()),
      glows: E.mesh(glows.B.data()), snowfall: E.mesh(snow.data()), water: ctx.water.length ? E.mesh(water.data()) : null,
    };
    G.log('world ' + W.id + ': ' + main.verts + ' verts, ' + (main.tris | 0) + ' tris, ' + lights.list.length + ' lights, ' + (glows.B.verts / 4) + ' glows');
    return { meshes: M, lights, zoneChims: ctx.zoneChims, smoke: ctx.smoke, water: ctx.water, verts: main.verts, nLights: lights.list.length,
      // the static lights nearest a point (for lighting the sleigh and the loads)
      nearest(x, y, z, n) {
        const out = [], cell = lights.grid.get(Math.floor(x / 16)) || [];
        for (const L of cell) { const d = Math.hypot(L.p[0] - x, L.p[1] - y, L.p[2] - z); if (d < L.r) out.push([d / L.r - (L.c[0] + L.c[1]) * 0.05, L]); }
        out.sort((a, b) => a[0] - b[0]);
        return out.slice(0, n).map((q) => q[1]);
      },
    };
  };
})();
