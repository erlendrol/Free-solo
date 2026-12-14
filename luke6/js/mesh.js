'use strict';
/* MESH BUILDER — accumulates vertices for one layout into chunks (< 65536 vertices each, so 16-bit indices work on
   every GPU) and offers shapes: quads, boxes and tapered boxes on an arbitrary basis, cylinders, cones, strips.
   For the 'world' layout every vertex gets its light baked by this.bake(p, n) -> [r, g, b, sky] (0..1; r,g,b are
   floodlight irradiance / LIGHT_SCALE) unless a light is given explicitly. Colours are [r, g, b, emissive]. */
(function () {
  const G = window.G;
  const MAXV = 65000;
  G.LIGHT_SCALE = 4;    // baked light bytes cover 0..4

  class MeshBuilder {
    constructor(layout, o) {
      o = o || {};
      this.layoutName = layout;
      this.L = G.LAYOUT[layout];
      this.S = this.L.stride;
      this.chunks = [];
      this.bake = o.bake || null;
      this.col = [1, 1, 1, 0];
      this.light = null;          // fixed light for the next vertices (else baked)
      this.aux = [0, 0, 0, 0];
      this.mat = 0;               // material (0..7, shader patterns: see shaders.js)
      this.newChunk(o.cap || 4096);
    }
    newChunk(cap) {
      this.c = { cap, n: 0, buf: new ArrayBuffer(cap * this.S), idx: [], };
      this.mkViews();
      this.chunks.push(this.c);
    }
    mkViews() { const b = this.c.buf; this.f32 = new Float32Array(b); this.u8 = new Uint8Array(b); this.i8 = new Int8Array(b); }
    grow() {
      const c = this.c, nb = new ArrayBuffer(c.cap * 2 * this.S);
      new Uint8Array(nb).set(new Uint8Array(c.buf));
      c.buf = nb; c.cap *= 2; this.mkViews();
    }
    // make room for n vertices of one primitive in the same chunk
    need(n) { if (this.c.n + n > MAXV) this.newChunk(4096); while (this.c.n + n > this.c.cap) this.grow(); }
    get count() { return this.c.n; }
    // ---- raw vertex writers (return the index in the current chunk) ----
    vWorld(x, y, z, nx, ny, nz, col, lig) {
      const c = this.c, i = c.n++, o = i * this.S, f = o >> 2;
      this.f32[f] = x; this.f32[f + 1] = y; this.f32[f + 2] = z;
      const l = Math.hypot(nx, ny, nz) || 1;
      this.i8[o + 12] = Math.round(nx / l * 127); this.i8[o + 13] = Math.round(ny / l * 127); this.i8[o + 14] = Math.round(nz / l * 127); this.i8[o + 15] = this.mat * 16;
      const C = col || this.col;
      this.u8[o + 16] = C[0] * 255 + 0.5; this.u8[o + 17] = C[1] * 255 + 0.5; this.u8[o + 18] = C[2] * 255 + 0.5; this.u8[o + 19] = (C[3] || 0) * 255 + 0.5;
      const Lg = lig || this.light || (this.bake ? this.bake(x, y, z, nx / l, ny / l, nz / l) : G.NOLIGHT);
      this.u8[o + 20] = Math.min(255, Lg[0] * 255 + 0.5); this.u8[o + 21] = Math.min(255, Lg[1] * 255 + 0.5); this.u8[o + 22] = Math.min(255, Lg[2] * 255 + 0.5); this.u8[o + 23] = Math.min(255, Lg[3] * 255 + 0.5);
      if (this.S > 24) { const A = this.aux; this.f32[f + 6] = A[0]; this.f32[f + 7] = A[1]; this.f32[f + 8] = A[2]; this.f32[f + 9] = A[3]; }
      return i;
    }
    vFx(x, y, z, u, v, col, a0, a1, a2, a3) {
      const c = this.c, i = c.n++, o = i * this.S, f = o >> 2;
      this.f32[f] = x; this.f32[f + 1] = y; this.f32[f + 2] = z; this.f32[f + 3] = u; this.f32[f + 4] = v;
      const C = col || this.col;
      this.u8[o + 20] = G.clamp(C[0], 0, 1) * 255 + 0.5; this.u8[o + 21] = G.clamp(C[1], 0, 1) * 255 + 0.5; this.u8[o + 22] = G.clamp(C[2], 0, 1) * 255 + 0.5; this.u8[o + 23] = G.clamp(C[3] == null ? 1 : C[3], 0, 1) * 255 + 0.5;
      this.f32[f + 6] = a0 || 0; this.f32[f + 7] = a1 || 0; this.f32[f + 8] = a2 || 0; this.f32[f + 9] = a3 || 0;
      return i;
    }
    vCrowd(x, y, z, ox, oy, u, v, a, lig) {
      const c = this.c, i = c.n++, o = i * this.S, f = o >> 2;
      this.f32[f] = x; this.f32[f + 1] = y; this.f32[f + 2] = z; this.f32[f + 3] = ox; this.f32[f + 4] = oy; this.f32[f + 5] = u; this.f32[f + 6] = v;
      for (let k = 0; k < 4; k++) this.u8[o + 28 + k] = G.clamp(a[k], 0, 1) * 255 + 0.5;
      for (let k = 0; k < 4; k++) this.u8[o + 32 + k] = G.clamp(lig[k], 0, 1) * 255 + 0.5;
      return i;
    }
    vPts(x, y, z, a0, a1, a2, a3) {
      const c = this.c, i = c.n++, o = i * this.S, f = o >> 2;
      this.f32[f] = x; this.f32[f + 1] = y; this.f32[f + 2] = z;
      this.u8[o + 12] = G.clamp(a0, 0, 1) * 255 + 0.5; this.u8[o + 13] = G.clamp(a1, 0, 1) * 255 + 0.5; this.u8[o + 14] = G.clamp(a2, 0, 1) * 255 + 0.5; this.u8[o + 15] = G.clamp(a3, 0, 1) * 255 + 0.5;
      return i;
    }
    tri(a, b, c) { this.c.idx.push(a, b, c); }
    quadI(a, b, c, d) { this.c.idx.push(a, b, c, a, c, d); }
    point(i) { this.c.idx.push(i); }
    // ---- shapes (world layout) ----
    // a flat quad from 4 corners (counter-clockwise seen from the front), normal computed
    quad(p0, p1, p2, p3, col, n) {
      this.need(4);
      if (!n) {
        const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
        n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      }
      const a = this.vWorld(p0[0], p0[1], p0[2], n[0], n[1], n[2], col), b = this.vWorld(p1[0], p1[1], p1[2], n[0], n[1], n[2], col);
      const c = this.vWorld(p2[0], p2[1], p2[2], n[0], n[1], n[2], col), d = this.vWorld(p3[0], p3[1], p3[2], n[0], n[1], n[2], col);
      this.quadI(a, b, c, d);
    }
    // a box centred at c with axes ax, ay, az (unit) and half sizes hx, hy, hz; taper scales the top (+y) face
    box(c, ax, ay, az, hx, hy, hz, col, o) {
      o = o || {};
      const tx = o.taperX == null ? 1 : o.taperX, tz = o.taperZ == null ? 1 : o.taperZ;
      const P = (sx, sy, sz) => {
        const kx = sy > 0 ? tx : 1, kz = sy > 0 ? tz : 1;
        return [c[0] + ax[0] * sx * hx * kx + ay[0] * sy * hy + az[0] * sz * hz * kz, c[1] + ax[1] * sx * hx * kx + ay[1] * sy * hy + az[1] * sz * hz * kz, c[2] + ax[2] * sx * hx * kx + ay[2] * sy * hy + az[2] * sz * hz * kz];
      };
      const faces = [
        [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]],      // +x
        [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]],  // -x
        [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]],      // +y
        [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]],  // -y
        [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],      // +z
        [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],  // -z
      ];
      for (let f = 0; f < 6; f++) {
        if (o.skip && o.skip[f]) continue;
        const q = faces[f].map((s) => P(s[0], s[1], s[2]));
        this.quad(q[0], q[1], q[2], q[3], o.cols ? o.cols[f] : col);
      }
    }
    // axis-aligned box from min to max corner
    aabb(x0, y0, z0, x1, y1, z1, col, o) {
      this.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [1, 0, 0], [0, 1, 0], [0, 0, 1], (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, col, o);
    }
    // a beam (thin box) from a to b with half width w (and half depth d), "up" hint
    beam(a, b, w, d, col, up) {
      const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const L = Math.hypot(ax[0], ax[1], ax[2]) || 1;
      ax[0] /= L; ax[1] /= L; ax[2] /= L;
      let u = up || (Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
      const az = G.v3.norm([], G.v3.cross([], ax, u));
      const ay = G.v3.cross([], az, ax);
      this.box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], ax, ay, az, L / 2, w, d == null ? w : d, col);
    }
    // vertical cylinder / cone: base centre, radius r0 at the bottom, r1 at the top, height h, n sides
    cyl(c, r0, r1, h, n, col, o) {
      o = o || {};
      this.need(n * 4 + 2 * n + 2);
      const top = o.colTop || col;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2 + (o.rot || 0), a1 = ((i + 1) / n) * Math.PI * 2 + (o.rot || 0);
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const sl = (r0 - r1) / h;
        const n0 = [c0, sl, s0], n1 = [c1, sl, s1];
        const a = this.vWorld(c[0] + c0 * r0, c[1], c[2] + s0 * r0, n0[0], n0[1], n0[2], col);
        const b = this.vWorld(c[0] + c1 * r0, c[1], c[2] + s1 * r0, n1[0], n1[1], n1[2], col);
        const d = this.vWorld(c[0] + c1 * r1, c[1] + h, c[2] + s1 * r1, n1[0], n1[1], n1[2], top);
        const e = this.vWorld(c[0] + c0 * r1, c[1] + h, c[2] + s0 * r1, n0[0], n0[1], n0[2], top);
        this.quadI(a, e, d, b);
      }
      if (o.cap !== false && r1 > 0.001) {
        const ct = this.vWorld(c[0], c[1] + h, c[2], 0, 1, 0, top);
        const ring = [];
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (o.rot || 0); ring.push(this.vWorld(c[0] + Math.cos(a) * r1, c[1] + h, c[2] + Math.sin(a) * r1, 0, 1, 0, top)); }
        for (let i = 0; i < n; i++) this.tri(ct, ring[(i + 1) % n], ring[i]);
      }
    }
    // a tube along a polyline of points with radius r (for railings, cables)
    tube(pts, r, n, col) {
      for (let i = 0; i < pts.length - 1; i++) this.beam(pts[i], pts[i + 1], r, r, col);
    }
    // finish: plain object for G.gl3d.mesh
    data() {
      return { layout: this.layoutName, chunks: this.chunks.filter((c) => c.n).map((c) => ({ buf: c.buf.slice(0, c.n * this.S), idx: new Uint16Array(c.idx) })) };
    }
    get verts() { return this.chunks.reduce((s, c) => s + c.n, 0); }
    get tris() { return this.chunks.reduce((s, c) => s + c.idx.length, 0) / 3; }
  }
  G.MeshBuilder = MeshBuilder;
  G.NOLIGHT = [0, 0, 0, 1];
})();
