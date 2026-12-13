'use strict';
/* FIGURE — the sculpting kit every athlete is made of (the ski jumper, the biathletes, the curlers).
   A body part is a LOFT: a row of cross-sections (rings) skinned with smooth normals, so limbs are round and tapered,
   joints are rounded caps that overlap, a torso has hips, a waist and shoulders, and a head has a jaw. Hard things
   (skis, a rifle, a broom head) are lofts with a rectangular section and flat faces.
   Everything is written as quads of 4 vertices in the engine's 'world' layout, so one fixed index pattern serves
   any pose. A sink is anything with { f32, u8, i8, n, cap } over a 24-byte-stride buffer: G.Fig.Sink (own mesh) or
   the biathlon DynBuf. If the sink has shade(nx, ny, nz, out) the light is computed here per vertex (a_lig = light
   / 4, gloss in alpha); otherwise a_lig.r = gloss and the 'jumper' program lights the mesh.
   Colours are [r, g, b] (0..1). A painter (i, j, a) may return a colour for the quad between rings i and i + 1 on
   side j; a = where the quad's middle is around the ring, as a fraction of a turn from the u axis towards the v axis
   (0 = +u, 0.25 = +v, 0.5 = -u, 0.75 = -v). For a limb, i counts from the first ring of its profile.
   F.lod: 2 = close-up, 1 = normal, 0 = far away (few sides, no caps, no small parts). */
(function () {
  const G = window.G;
  const F = (G.Fig = { lod: 2 });
  const STRIDE = 24, MAXR = 44, MAXN = 24;
  const P = new Float32Array(MAXR * MAXN * 3), CEN = new Float32Array(MAXR * 3);
  // (per ring vertex: the packed normal and the packed light)
  const NP = new Int32Array(MAXR * MAXN), LP = new Int32Array(MAXR * MAXN);
  const TAB = {};
  const tab = (n) => TAB[n] || (TAB[n] = { c: Float32Array.from({ length: n }, (_, j) => Math.cos((j + 0.5) / n * Math.PI * 2)), s: Float32Array.from({ length: n }, (_, j) => Math.sin((j + 0.5) / n * Math.PI * 2)) });
  let N = 8, nr = 0, CS = null, SN = null;
  const shd = [0, 0, 0];
  const byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);

  // ---------- a sink with its own dynamic mesh ----------
  class Sink {
    constructor(cap) {
      this.cap = cap; this.S = STRIDE;
      this.buf = new ArrayBuffer(cap * STRIDE);
      this.f32 = new Float32Array(this.buf); this.u8 = new Uint8Array(this.buf); this.i8 = new Int8Array(this.buf);
      this.n = 0; this.full = false; this.mesh = null; this.count = 0;
    }
    begin() { this.n = 0; this.full = false; return this; }
    upload() {
      if (!this.mesh) {
        const idx = new Uint16Array((this.cap >> 2) * 6);
        for (let q = 0, v = 0; q < idx.length; q += 6, v += 4) { idx[q] = v; idx[q + 1] = v + 1; idx[q + 2] = v + 2; idx[q + 3] = v; idx[q + 4] = v + 2; idx[q + 5] = v + 3; }
        this.mesh = G.gl3d.mesh({ layout: 'world', chunks: [{ buf: new ArrayBuffer(this.cap * STRIDE), idx }] }, true);
      }
      if (this.n) G.gl3d.updateMesh(this.mesh, new Uint8Array(this.buf, 0, this.n * STRIDE));
      this.count = (this.n >> 2) * 6;
    }
    draw() { if (this.mesh && this.count) G.gl3d.draw(this.mesh, null, this.count); }
  }
  Sink.STRIDE = STRIDE;
  F.Sink = Sink;

  // ---------- lofts ----------
  F.start = function (n) { N = Math.min(MAXN, n); nr = 0; const t = tab(N); CS = t.c; SN = t.s; };
  // a cross-section: centre c, unit axes u and v, half sizes ru and rv. sq > 0 makes it squarer (a ribcage, a
  // boot), flat < 1 squashes the -v half (a sole), rect = corners exactly at (+-ru, +-rv) for N = 4
  F.ring = function (cx, cy, cz, ux, uy, uz, vx, vy, vz, ru, rv, sq, flat, rect) {
    if (nr >= MAXR) return;
    const o = nr * N * 3;
    CEN[nr * 3] = cx; CEN[nr * 3 + 1] = cy; CEN[nr * 3 + 2] = cz;
    if (rect) { ru *= 1.41421356; rv *= 1.41421356; }
    for (let j = 0; j < N; j++) {
      let a = CS[j] * ru, b = SN[j] * rv;
      if (sq) { const k = 1 + sq * 4 * CS[j] * CS[j] * SN[j] * SN[j]; a *= k; b *= k; }
      if (flat != null && b < 0) b *= flat;
      P[o + j * 3] = cx + ux * a + vx * b; P[o + j * 3 + 1] = cy + uy * a + vy * b; P[o + j * 3 + 2] = cz + uz * a + vz * b;
    }
    nr++;
  };
  // skin the rings: col = base colour, gloss 0..1, o = { flat (hard faces), paint(i, j) -> colour or null }.
  // (the hot loop of every figure: a vertex is three floats and three packed words - normal, colour, light)
  const pack = (c) => byte(c[0]) | (byte(c[1]) << 8) | (byte(c[2]) << 16) | (c[3] ? byte(c[3]) << 24 : 0);
  F.skin = function (S, col, gloss, o) {
    if (nr < 2) return;
    const flat = o && o.flat, paint = o && o.paint;
    const lit = typeof S.shade === 'function';
    const f = S.f32, w = S.w32 || (S.w32 = new Int32Array(S.buf));
    const gb = byte(gloss || 0);
    // a_lig: lit here = (light / 4, gloss in alpha); lit by the shader = (gloss, 0, 0, 1)
    const plain = gb | (255 << 24), ga = gb << 24;
    if (!flat) {
      for (let i = 0; i < nr; i++) {
        const ia = (i > 0 ? i - 1 : i) * N * 3, ib = (i < nr - 1 ? i + 1 : i) * N * 3, io = i * N * 3, ci = i * 3;
        for (let j = 0; j < N; j++) {
          const ja = (j === 0 ? N - 1 : j - 1) * 3, jb = (j === N - 1 ? 0 : j + 1) * 3, jo = j * 3;
          const sx = P[ib + jo] - P[ia + jo], sy = P[ib + jo + 1] - P[ia + jo + 1], sz = P[ib + jo + 2] - P[ia + jo + 2];
          const tx = P[io + jb] - P[io + ja], ty = P[io + jb + 1] - P[io + ja + 1], tz = P[io + jb + 2] - P[io + ja + 2];
          let nx = ty * sz - tz * sy, ny = tz * sx - tx * sz, nz = tx * sy - ty * sx;
          let l = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (l < 1e-10) {
            // a pole: along the axis, away from the neighbouring ring
            const q = (i === 0 ? 1 : i - 1) * 3;
            nx = CEN[ci] - CEN[q]; ny = CEN[ci + 1] - CEN[q + 1]; nz = CEN[ci + 2] - CEN[q + 2];
            l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          } else if (nx * (P[io + jo] - CEN[ci]) + ny * (P[io + jo + 1] - CEN[ci + 1]) + nz * (P[io + jo + 2] - CEN[ci + 2]) < 0) l = -l;
          nx /= l; ny /= l; nz /= l;
          const q = i * N + j;
          NP[q] = ((nx * 127) & 255) | (((ny * 127) & 255) << 8) | (((nz * 127) & 255) << 16);
          if (lit) { S.shade(nx, ny, nz, shd); LP[q] = Math.min(255, shd[0] * 64) | (Math.min(255, shd[1] * 64) << 8) | (Math.min(255, shd[2] * 64) << 16) | ga; }
          else LP[q] = plain;
        }
      }
    }
    let n = S.n, last = col, cw = pack(col);
    const cap = S.cap;
    for (let i = 0; i < nr - 1; i++) {
      const r0 = i * N, r1 = r0 + N;
      for (let j = 0; j < N; j++) {
        if (n + 4 > cap) { S.full = true; S.n = n; return; }
        const j1 = j === N - 1 ? 0 : j + 1;
        if (paint) { const c = paint(i, j, j1 / N) || col; if (c !== last) { last = c; cw = pack(c); } }
        const qa = r0 + j, qb = r0 + j1, qd = r1 + j, qe = r1 + j1;
        const a = qa * 3, b = qb * 3, d = qd * 3, e = qe * 3;
        let k = n * 6;
        if (flat) {
          const ax = P[e] - P[a], ay = P[e + 1] - P[a + 1], az = P[e + 2] - P[a + 2], bx = P[d] - P[b], by = P[d + 1] - P[b + 1], bz = P[d + 2] - P[b + 2];
          let fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
          let l = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
          let mx = CEN[i * 3 + 3] - CEN[i * 3], my = CEN[i * 3 + 4] - CEN[i * 3 + 1], mz = CEN[i * 3 + 5] - CEN[i * 3 + 2];
          if (mx * mx + my * my + mz * mz < 1e-12) {
            // an end face (both rings in one plane): outwards is away from the rest of the loft
            const q = (i + 2 < nr ? i + 2 : i - 1) * 3, s = i + 2 < nr ? 1 : -1;
            mx = (CEN[i * 3] - CEN[q]) * s; my = (CEN[i * 3 + 1] - CEN[q + 1]) * s; mz = (CEN[i * 3 + 2] - CEN[q + 2]) * s;
          } else { mx = (P[a] + P[e]) * 0.5 - (CEN[i * 3] + CEN[i * 3 + 3]) * 0.5; my = (P[a + 1] + P[e + 1]) * 0.5 - (CEN[i * 3 + 1] + CEN[i * 3 + 4]) * 0.5; mz = (P[a + 2] + P[e + 2]) * 0.5 - (CEN[i * 3 + 2] + CEN[i * 3 + 5]) * 0.5; }
          if (fx * mx + fy * my + fz * mz < 0) l = -l;
          fx /= l; fy /= l; fz /= l;
          const nw = ((fx * 127) & 255) | (((fy * 127) & 255) << 8) | (((fz * 127) & 255) << 16);
          let lw = plain;
          if (lit) { S.shade(fx, fy, fz, shd); lw = Math.min(255, shd[0] * 64) | (Math.min(255, shd[1] * 64) << 8) | (Math.min(255, shd[2] * 64) << 16) | ga; }
          f[k] = P[a]; f[k + 1] = P[a + 1]; f[k + 2] = P[a + 2]; w[k + 3] = nw; w[k + 4] = cw; w[k + 5] = lw;
          f[k + 6] = P[b]; f[k + 7] = P[b + 1]; f[k + 8] = P[b + 2]; w[k + 9] = nw; w[k + 10] = cw; w[k + 11] = lw;
          f[k + 12] = P[e]; f[k + 13] = P[e + 1]; f[k + 14] = P[e + 2]; w[k + 15] = nw; w[k + 16] = cw; w[k + 17] = lw;
          f[k + 18] = P[d]; f[k + 19] = P[d + 1]; f[k + 20] = P[d + 2]; w[k + 21] = nw; w[k + 22] = cw; w[k + 23] = lw;
        } else {
          f[k] = P[a]; f[k + 1] = P[a + 1]; f[k + 2] = P[a + 2]; w[k + 3] = NP[qa]; w[k + 4] = cw; w[k + 5] = LP[qa];
          f[k + 6] = P[b]; f[k + 7] = P[b + 1]; f[k + 8] = P[b + 2]; w[k + 9] = NP[qb]; w[k + 10] = cw; w[k + 11] = LP[qb];
          f[k + 12] = P[e]; f[k + 13] = P[e + 1]; f[k + 14] = P[e + 2]; w[k + 15] = NP[qe]; w[k + 16] = cw; w[k + 17] = LP[qe];
          f[k + 18] = P[d]; f[k + 19] = P[d + 1]; f[k + 20] = P[d + 2]; w[k + 21] = NP[qd]; w[k + 22] = cw; w[k + 23] = LP[qd];
        }
        n += 4;
      }
    }
    S.n = n;
  };

  // ---------- frames ----------
  // the frame of a segment a -> b: AX along it, U = the side hint made perpendicular, VV = AX x U
  const AX = [0, 0, 0], U = [0, 0, 0], VV = [0, 0, 0];
  let LEN = 0;
  function frame(a, b, side) {
    let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
    LEN = Math.sqrt(x * x + y * y + z * z);
    if (LEN < 1e-6) { x = 0; y = 1; z = 0; LEN = 1e-6; } else { x /= LEN; y /= LEN; z /= LEN; }
    AX[0] = x; AX[1] = y; AX[2] = z;
    let d = side[0] * x + side[1] * y + side[2] * z;
    let ux = side[0] - x * d, uy = side[1] - y * d, uz = side[2] - z * d;
    let l = Math.sqrt(ux * ux + uy * uy + uz * uz);
    if (l < 1e-3) { // the hint is along the segment: any perpendicular will do
      const hx = Math.abs(y) < 0.9 ? 0 : 1, hy = Math.abs(y) < 0.9 ? 1 : 0;
      d = hx * x + hy * y; ux = hx - x * d; uy = hy - y * d; uz = -z * d; l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
    }
    U[0] = ux / l; U[1] = uy / l; U[2] = uz / l;
    VV[0] = y * U[2] - z * U[1]; VV[1] = z * U[0] - x * U[2]; VV[2] = x * U[1] - y * U[0];
  }
  F.frame = (a, b, side) => { frame(a, b, side); return { ax: AX.slice(), u: U.slice(), v: VV.slice(), len: LEN }; };

  // [how far out along the axis, radius] of the rings of a round end: close-up, and at normal detail
  const CAP2 = [[0.985, 0.17], [0.82, 0.57], [0.5, 0.87]], CAP1 = [[0.94, 0.34], [0.55, 0.84]];
  // a limb from a to b. prof = [[t, ru, rv, ov, ou], ...] with t 0..1 along the limb (ov/ou shift the ring along
  // v/u); caps: 1 = round the a end, 2 = round the b end; k scales every radius
  F.limb = function (S, a, b, side, prof, n, col, gloss, caps, k, o) {
    frame(a, b, side);
    const lod = F.lod;
    k = k || 1;
    const CAP = lod === 2 ? CAP2 : CAP1, nc = CAP.length;
    F.start(lod === 0 ? Math.max(4, Math.min(n, 5)) : lod === 1 ? Math.max(5, Math.round(n * 0.6)) : n);
    const ring = (q, back, kr) => {
      const t = q[0] * LEN + back, ov = (q[3] || 0) * k, ou = (q[4] || 0) * k;
      F.ring(a[0] + AX[0] * t + VV[0] * ov + U[0] * ou, a[1] + AX[1] * t + VV[1] * ov + U[1] * ou, a[2] + AX[2] * t + VV[2] * ov + U[2] * ou,
        U[0], U[1], U[2], VV[0], VV[1], VV[2], q[1] * k * kr, q[2] * k * kr);
    };
    const first = prof[0], last = prof[prof.length - 1];
    if ((caps & 1) && lod > 0) { const h = Math.min(first[1], first[2]) * k; for (let c = 0; c < nc; c++) ring(first, -h * CAP[c][0], CAP[c][1]); }
    if (lod === 0) { ring(first, 0, 1); ring(last, 0, 1); }
    else for (let i = 0; i < prof.length; i++) ring(prof[i], 0, 1);
    if ((caps & 2) && lod > 0) { const h = Math.min(last[1], last[2]) * k; for (let c = nc - 1; c >= 0; c--) ring(last, h * CAP[c][0], CAP[c][1]); }
    // (the painter's 4th argument: true on the rounded ends. Joints overlap their neighbours, so a stripe that
    // ran over them would flicker through the other limb)
    const paint = o && lod > 0 ? o.paint : null, off = (caps & 1) ? nc : 0, m = prof.length - 1;
    F.skin(S, col, gloss, paint ? { paint: (i, j, a) => paint(i - off, j, a, i < off || i - off >= m) } : null);
  };
  // a plain round tube (a pole, a handle, a barrel): no caps
  F.tube = function (S, a, b, r0, r1, n, col, gloss) {
    frame(a, b, [0.31, 0.9, 0.3]);
    F.start(F.lod === 0 ? Math.min(n, 4) : n);
    F.ring(a[0], a[1], a[2], U[0], U[1], U[2], VV[0], VV[1], VV[2], r0, r0);
    F.ring(b[0], b[1], b[2], U[0], U[1], U[2], VV[0], VV[1], VV[2], r1, r1);
    F.skin(S, col, gloss);
  };
  // an ellipsoid (or a dome of one): centre c, unit axes u, v, w with half sizes ru, rv, rw; the rings run along w
  // from latitude l0 to l1 (degrees, -90 = the -w pole, 90 = the +w pole); n sides, m ring steps
  F.ball = function (S, c, u, v, w, ru, rv, rw, n, m, col, gloss, l0, l1, o) {
    const lod = F.lod;
    if (lod === 0) { n = Math.min(n, 5); m = Math.min(m, 3); } else if (lod === 1) { n = Math.max(5, Math.round(n * 0.65)); m = Math.max(3, Math.round(m * 0.7)); }
    F.start(n);
    const a0 = (l0 == null ? -90 : l0) * Math.PI / 180, a1 = (l1 == null ? 90 : l1) * Math.PI / 180;
    for (let k = 0; k <= m; k++) {
      const la = a0 + (a1 - a0) * k / m, s = Math.sin(la), cc = Math.max(0, Math.cos(la));
      F.ring(c[0] + w[0] * s * rw, c[1] + w[1] * s * rw, c[2] + w[2] * s * rw, u[0], u[1], u[2], v[0], v[1], v[2], ru * cc, rv * cc);
    }
    F.skin(S, col, gloss, o);
  };
  // a box with flat faces: centre c, unit axes and half sizes; cols = optional per-side colours [+y, -x, -y, +x]
  F.box = function (S, c, ax, ay, az, hx, hy, hz, col, gloss, cols) {
    F.start(4);
    F.ring(c[0] - az[0] * hz, c[1] - az[1] * hz, c[2] - az[2] * hz, ax[0], ax[1], ax[2], ay[0], ay[1], ay[2], 0, 0);
    F.ring(c[0] - az[0] * hz, c[1] - az[1] * hz, c[2] - az[2] * hz, ax[0], ax[1], ax[2], ay[0], ay[1], ay[2], hx, hy, 0, null, true);
    F.ring(c[0] + az[0] * hz, c[1] + az[1] * hz, c[2] + az[2] * hz, ax[0], ax[1], ax[2], ay[0], ay[1], ay[2], hx, hy, 0, null, true);
    F.ring(c[0] + az[0] * hz, c[1] + az[1] * hz, c[2] + az[2] * hz, ax[0], ax[1], ax[2], ay[0], ay[1], ay[2], 0, 0);
    F.skin(S, cols ? cols[0] : col, gloss, { flat: true, paint: cols ? (i, j) => (i === 1 ? cols[j] : col) : null });
  };
  // a plank along a path (a ski, a rifle stock): starts at p, runs along d (unit) with `up` and `side` (unit);
  // prof = [[s (m along d), half width, lift (m along up), half thickness], ...]; faces: 0 = top, 1 = -side, 2 = bottom, 3 = +side
  F.plank = function (S, p, d, up, side, prof, col, gloss, paint) {
    F.start(4);
    const lod = F.lod, m = prof.length - 1;
    for (let i = 0; i <= m; i++) {
      if (lod === 0 && i > 0 && i < m && i !== (m >> 1)) continue;
      const q = prof[i];
      const x = p[0] + d[0] * q[0] + up[0] * q[2], y = p[1] + d[1] * q[0] + up[1] * q[2], z = p[2] + d[2] * q[0] + up[2] * q[2];
      if (i === 0 && lod > 0) F.ring(x, y, z, side[0], side[1], side[2], up[0], up[1], up[2], 0, 0);       // closed ends
      F.ring(x, y, z, side[0], side[1], side[2], up[0], up[1], up[2], q[1], q[3], 0, null, true);
      if (i === m && lod > 0) F.ring(x, y, z, side[0], side[1], side[2], up[0], up[1], up[2], 0, 0);
    }
    // (the painter counts ring steps from the first real ring)
    const off = lod > 0 ? 1 : 0;
    F.skin(S, col, gloss, { flat: true, paint: paint ? (i, j) => paint(i - off, j) : null });
  };

  // ---------- the body ----------
  // profiles: [t, ru (across), rv (front-back), ov]. For limbs that run away from the trunk, +v is the BACK.
  const PROF = {
    // a racing suit (tight): the muscles show
    tight: {
      thigh: [[0, 0.094, 0.104, 0.004], [0.28, 0.093, 0.104, 0.008], [0.62, 0.077, 0.086, 0.004], [0.9, 0.061, 0.066, 0], [1, 0.058, 0.062, 0]],
      shin: [[0, 0.058, 0.062, 0], [0.14, 0.056, 0.063, 0.005], [0.36, 0.059, 0.069, 0.012], [0.7, 0.045, 0.05, 0.005], [1, 0.039, 0.043, 0]],
      uarm: [[0, 0.058, 0.062, 0], [0.3, 0.053, 0.058, 0.003], [0.7, 0.045, 0.047, 0], [1, 0.041, 0.042, 0]],
      farm: [[0, 0.041, 0.042, 0], [0.25, 0.044, 0.046, 0], [0.7, 0.035, 0.037, 0], [1, 0.03, 0.033, 0]],
      torso: [[-0.2, 0.11, 0.088, -0.004], [-0.07, 0.172, 0.114, -0.004], [0.1, 0.168, 0.114, 0], [0.36, 0.146, 0.102, 0.004], [0.6, 0.164, 0.114, 0.008], [0.8, 0.184, 0.122, 0.01], [0.95, 0.192, 0.108, 0.004], [1.05, 0.136, 0.082, 0], [1.14, 0.068, 0.062, 0]],
    },
    // a jump suit: smooth and a little roomy, the same thickness all over
    suit: {
      thigh: [[0, 0.098, 0.108, 0.004], [0.3, 0.097, 0.106, 0.006], [0.65, 0.086, 0.092, 0.002], [0.9, 0.075, 0.08, 0], [1, 0.072, 0.076, 0]],
      shin: [[0, 0.072, 0.076, 0], [0.3, 0.07, 0.077, 0.008], [0.7, 0.062, 0.066, 0.004], [1, 0.058, 0.06, 0]],
      uarm: [[0, 0.066, 0.07, 0], [0.3, 0.06, 0.064, 0.002], [1, 0.05, 0.052, 0]],
      farm: [[0, 0.05, 0.052, 0], [0.3, 0.05, 0.052, 0], [1, 0.04, 0.042, 0]],
      torso: [[-0.2, 0.12, 0.096, -0.004], [-0.07, 0.19, 0.124, -0.004], [0.1, 0.186, 0.126, 0], [0.36, 0.162, 0.116, 0.004], [0.6, 0.172, 0.124, 0.008], [0.8, 0.19, 0.13, 0.01], [0.95, 0.2, 0.116, 0.004], [1.05, 0.15, 0.09, 0], [1.14, 0.074, 0.066, 0]],
    },
    // a jacket and trousers
    loose: {
      thigh: [[0, 0.088, 0.096, 0.004], [0.3, 0.086, 0.094, 0.004], [0.7, 0.076, 0.082, 0.002], [1, 0.07, 0.074, 0]],
      shin: [[0, 0.07, 0.074, 0], [0.4, 0.066, 0.07, 0.004], [1, 0.062, 0.066, 0.002]],
      uarm: [[0, 0.06, 0.062, 0], [0.4, 0.056, 0.058, 0.002], [1, 0.05, 0.051, 0]],
      farm: [[0, 0.05, 0.051, 0], [0.4, 0.05, 0.051, 0], [0.84, 0.046, 0.048, 0], [1, 0.044, 0.046, 0]],
      torso: [[-0.3, 0.165, 0.118, -0.004], [-0.22, 0.176, 0.126, -0.004], [-0.06, 0.174, 0.126, -0.002], [0.12, 0.168, 0.122, 0], [0.38, 0.16, 0.116, 0.004], [0.6, 0.168, 0.122, 0.008], [0.8, 0.182, 0.126, 0.01], [0.95, 0.188, 0.11, 0.004], [1.06, 0.128, 0.084, 0], [1.13, 0.064, 0.06, 0]],
    },
  };
  F.PROF = PROF;
  const SKIN_D = [0.62, 0.4, 0.34], EYE = [0.05, 0.05, 0.07], LIP = [0.6, 0.3, 0.28];

  // a leg: hip -> knee -> ankle. right = the body's right; paint* as in skin()
  F.leg = function (S, hip, knee, ankle, right, style, col, gloss, o) {
    const p = PROF[style];
    F.limb(S, hip, knee, right, p.thigh, 12, col, gloss, 3, 1, o && o.thigh);
    F.limb(S, knee, ankle, right, p.shin, 10, (o && o.shinCol) || col, gloss, 1, 1, o && o.shin);
  };
  // an arm: shoulder -> elbow -> wrist
  F.arm = function (S, sh, el, wrist, side, style, col, gloss, o) {
    const p = PROF[style];
    F.limb(S, sh, el, side, p.uarm, 10, col, gloss, 3, 1, o && o.upper);
    F.limb(S, el, wrist, side, p.farm, 8, (o && o.foreCol) || col, gloss, 1, 1, o && o.fore);
  };
  // the trunk from the pelvis to the shoulder line (shc), twisting from the hips' right to the shoulders' right.
  // +v is the FRONT. Returns nothing; F.TOR keeps the last frame: { ax, u (shoulders' right), v (front), len }
  const TOR = (F.TOR = { ax: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], len: 0.5 });
  F.torso = function (S, pel, shc, rightHip, rightSh, style, col, gloss, o) {
    const prof = PROF[style].torso, lod = F.lod;
    frame(pel, shc, rightSh);
    const u1 = [U[0], U[1], U[2]];
    TOR.u[0] = U[0]; TOR.u[1] = U[1]; TOR.u[2] = U[2]; TOR.v[0] = VV[0]; TOR.v[1] = VV[1]; TOR.v[2] = VV[2];
    frame(pel, shc, rightHip);
    const u0 = [U[0], U[1], U[2]];
    TOR.ax[0] = AX[0]; TOR.ax[1] = AX[1]; TOR.ax[2] = AX[2]; TOR.len = LEN;
    F.start(lod === 0 ? 6 : lod === 1 ? 10 : 16);
    const k = (o && o.k) || 1, sq = lod === 0 ? 0 : 0.1;
    for (let i = 0; i < prof.length; i++) {
      if (lod === 0 && i !== 1 && i !== 3 && i !== 6 && i !== prof.length - 1) continue;
      const q = prof[i], t = Math.max(0, Math.min(1, q[0]));
      // the hips' side at the bottom, the shoulders' at the top
      let ux = u0[0] + (u1[0] - u0[0]) * t, uy = u0[1] + (u1[1] - u0[1]) * t, uz = u0[2] + (u1[2] - u0[2]) * t;
      const l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l;
      // the front = axis x side
      const vx = AX[1] * uz - AX[2] * uy, vy = AX[2] * ux - AX[0] * uz, vz = AX[0] * uy - AX[1] * ux;
      const s = q[0] * LEN, ov = q[3] || 0;
      F.ring(pel[0] + AX[0] * s + vx * ov, pel[1] + AX[1] * s + vy * ov, pel[2] + AX[2] * s + vz * ov, ux, uy, uz, vx, vy, vz, q[1] * k, q[2] * k, sq);
    }
    // (far away the trunk is three bands - hips, chest, shoulders - with their own painter: o.far(band, j, a))
    F.skin(S, col, gloss, lod > 0 ? o : o && o.far ? { paint: o.far } : null);
  };
  // a mitten or glove at the wrist, pointing along dir (unit); palm = a unit vector across the palm's width
  F.hand = function (S, wrist, dir, palm, col, gloss, big) {
    const k = big ? 1.25 : 1, lod = F.lod;
    let d = palm[0] * dir[0] + palm[1] * dir[1] + palm[2] * dir[2];
    let ux = palm[0] - dir[0] * d, uy = palm[1] - dir[1] * d, uz = palm[2] - dir[2] * d;
    const l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l;
    const u = [ux, uy, uz], v = [dir[1] * uz - dir[2] * uy, dir[2] * ux - dir[0] * uz, dir[0] * uy - dir[1] * ux];
    const c = [wrist[0] + dir[0] * 0.075 * k, wrist[1] + dir[1] * 0.075 * k, wrist[2] + dir[2] * 0.075 * k];
    F.ball(S, c, u, v, dir, 0.044 * k, 0.026 * k, 0.085 * k, 8, 5, col, gloss);
    if (lod === 2) {
      // the thumb, and a cuff over the wrist
      const t = [c[0] + ux * 0.04 * k - dir[0] * 0.02, c[1] + uy * 0.04 * k - dir[1] * 0.02, c[2] + uz * 0.04 * k - dir[2] * 0.02];
      F.ball(S, t, u, v, dir, 0.016 * k, 0.017 * k, 0.038 * k, 6, 3, col, gloss);
    }
    if (big && lod > 0) F.tube(S, [wrist[0] - dir[0] * 0.05, wrist[1] - dir[1] * 0.05, wrist[2] - dir[2] * 0.05], [wrist[0] + dir[0] * 0.02, wrist[1] + dir[1] * 0.02, wrist[2] + dir[2] * 0.02], 0.044, 0.046, 8, col, gloss);
  };
  // a shoe or boot: p = on the ground under the ankle; fwd, up, side are unit vectors.
  // o = { len (m), w (half width), h (height of the instep), back (how far the heel is behind p), soleCol }
  // [along the shoe 0..1, width, height]: heel, instep, ball, toe
  const SHOE = [[0, 0.62, 0.7], [0.1, 0.9, 0.98], [0.3, 1, 1.2], [0.55, 1, 0.95], [0.8, 0.94, 0.62], [0.95, 0.74, 0.46], [1, 0.4, 0.3]];
  F.shoe = function (S, p, fwd, up, side, col, gloss, o) {
    const len = o.len || 0.29, w = o.w || 0.05, h = o.h || 0.07, back = o.back == null ? 0.09 : o.back, lod = F.lod;
    const n = lod === 0 ? 4 : lod === 1 ? 6 : 8;
    F.start(n);
    const hx = p[0] - fwd[0] * back, hy = p[1] - fwd[1] * back, hz = p[2] - fwd[2] * back;
    // each ring is flat underneath: its middle sits a third of the way up and the lower half is squashed
    const put = (x, k, kh) => { const H = h * kh, cy = H * 0.35; F.ring(hx + fwd[0] * x + up[0] * cy, hy + fwd[1] * x + up[1] * cy, hz + fwd[2] * x + up[2] * cy, side[0], side[1], side[2], up[0], up[1], up[2], w * k, H * 0.65, 0.14, 0.54); };
    put(-0.012, 0, SHOE[0][2]);
    for (let i = 0; i < SHOE.length; i++) { if (lod === 0 ? i % 3 : lod === 1 && (i === 1 || i === 4)) continue; put(SHOE[i][0] * len, SHOE[i][1], SHOE[i][2]); }
    put(len + 0.008, 0, SHOE[SHOE.length - 1][2]);
    // the lowest sides are the sole
    const sc = o.soleCol;
    F.skin(S, col, gloss, sc ? { paint: (i, j) => { const a = (j + 1) / n; return a > 0.6 && a < 0.9 ? sc : null; } } : null);
  };

  // ---------- the head ----------
  // [height (-1 chin .. 1 crown), half width, half depth, forward shift]
  const HEAD = [[-1, 0.012, 0.014, 0.03], [-0.92, 0.034, 0.032, 0.028], [-0.72, 0.052, 0.056, 0.02], [-0.42, 0.066, 0.076, 0.01], [-0.12, 0.074, 0.089, 0.004], [0.18, 0.078, 0.096, 0], [0.5, 0.077, 0.095, -0.002], [0.76, 0.064, 0.08, -0.006], [0.93, 0.038, 0.048, -0.008], [1, 0, 0, -0.008]];
  const HH = 0.118;
  const tmpA = [0, 0, 0], tmpB = [0, 0, 0];
  const at = (c, r, u, f, x, y, z, out) => { out = out || [0, 0, 0]; out[0] = c[0] + r[0] * x + u[0] * y + f[0] * z; out[1] = c[1] + r[1] * x + u[1] * y + f[1] * z; out[2] = c[2] + r[2] * x + u[2] * y + f[2] * z; return out; };
  // tilt the up axis back (deg): returns [up2, fwd2]
  const tilt = (up, fwd, deg) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [[up[0] * c - fwd[0] * s, up[1] * c - fwd[1] * s, up[2] * c - fwd[2] * s], [fwd[0] * c + up[0] * s, fwd[1] * c + up[1] * s, fwd[2] * c + up[2] * s]]; };
  /* c = the centre of the head, up = towards the crown, right, fwd = where the face looks (all unit).
     o = { k (size, default 1), skin, neck: [base point] (drawn from there), neckCol, eyes (default true), hair: col,
           hat: { col, band, pom } (a knitted hat), helmet: { col, stripe, lens, strap } (a jump helmet with goggles),
           band: col (a headband over the ears), glasses: col } */
  F.head = function (S, c, up, right, fwd, o) {
    const lod = F.lod, skin = o.skin, n = lod === 0 ? 5 : lod === 1 ? 8 : 12;
    // (a bigger head: every measure below is along these three axes, so longer axes scale it all)
    if (o.k && o.k !== 1) { const k = o.k; up = [up[0] * k, up[1] * k, up[2] * k]; right = [right[0] * k, right[1] * k, right[2] * k]; fwd = [fwd[0] * k, fwd[1] * k, fwd[2] * k]; }
    if (o.neck) F.tube(S, o.neck, at(c, right, up, fwd, 0, -0.098, -0.016, tmpA), 0.064, 0.05, lod === 0 ? 4 : 8, o.neckCol || skin, 0.12);
    // the skull and the jaw
    F.start(n);
    for (let i = 0; i < HEAD.length; i++) {
      if (lod === 0 ? (i === 1 || i === 3 || i === 6 || i === 8) : lod === 1 && (i === 1 || i === 8)) continue;
      const q = HEAD[i];
      at(c, right, up, fwd, 0, q[0] * HH, q[3], tmpA);
      F.ring(tmpA[0], tmpA[1], tmpA[2], right[0], right[1], right[2], fwd[0], fwd[1], fwd[2], q[1], q[2]);
    }
    F.skin(S, skin, 0.14);
    const hel = o.helmet, hat = o.hat;
    if (lod === 2) {
      // nose, ears, eyes and a mouth
      F.ball(S, at(c, right, up, fwd, 0, -0.016, 0.094), right, fwd, up, 0.012, 0.016, 0.022, 6, 3, skin, 0.14);
      if (!hel && !hat && !o.band) for (const sd of [-1, 1]) F.ball(S, at(c, right, up, fwd, sd * 0.078, -0.004, -0.006), right, fwd, up, 0.008, 0.015, 0.024, 6, 3, skin, 0.1);
      if (o.eyes !== false && !hel) {
        for (const sd of [-1, 1]) F.ball(S, at(c, right, up, fwd, sd * 0.03, 0.024, 0.087), right, fwd, up, 0.011, 0.006, 0.0075, 6, 3, EYE, 0.8);
        for (const sd of [-1, 1]) F.ball(S, at(c, right, up, fwd, sd * 0.031, 0.043, 0.088), right, fwd, up, 0.016, 0.006, 0.004, 6, 2, o.hair || SKIN_D, 0.1);
      }
      F.ball(S, at(c, right, up, fwd, 0, -0.056, 0.079), right, fwd, up, 0.02, 0.008, 0.0045, 6, 2, LIP, 0.2);
    }
    if (hel) {
      // a jump helmet: the shell sits tilted back, so its rim runs from the forehead down over the ears to the
      // nape; goggles with a strap around it
      const [u2, f2] = tilt(up, fwd, 30);
      const hc = at(c, right, up, fwd, 0, 0.022, -0.02);
      F.ball(S, hc, right, f2, u2, 0.1, 0.13, 0.126, lod === 0 ? 6 : 14, lod === 0 ? 3 : 8, hel.col, 0.9, -26, 90,
        hel.stripe ? { paint: (i, j, a) => (Math.abs(a - 0.25) < 0.075 || Math.abs(a - 0.75) < 0.075 ? hel.stripe : null) } : null);
      if (lod > 0) {
        // the strap, the frame and the lens
        const gc = at(c, right, up, fwd, 0, 0.026, -0.027);
        F.start(lod === 1 ? 10 : 14);
        for (const [y, k] of [[-0.019, 0.99], [-0.016, 1.02], [0.016, 1.02], [0.019, 0.99]]) { at(gc, right, up, fwd, 0, y, 0, tmpA); F.ring(tmpA[0], tmpA[1], tmpA[2], right[0], right[1], right[2], fwd[0], fwd[1], fwd[2], 0.103 * k, 0.136 * k); }
        F.skin(S, hel.strap || [0.08, 0.08, 0.1], 0.3);
        F.ball(S, at(c, right, up, fwd, 0, 0.024, 0.076), right, fwd, up, 0.068, 0.036, 0.036, 10, 4, hel.lens || [0.1, 0.13, 0.22], 1);
        F.ball(S, at(c, right, up, fwd, 0, 0.024, 0.07), right, fwd, up, 0.077, 0.036, 0.042, 10, 4, hel.strap || [0.08, 0.08, 0.1], 0.4);
      }
    } else if (hat) {
      // a knitted hat with a turned-up band and a pompom
      const [u2, f2] = tilt(up, fwd, 14);
      const hc = at(c, right, up, fwd, 0, 0.012, -0.01);
      F.ball(S, hc, right, f2, u2, 0.088, 0.105, 0.128, lod === 0 ? 6 : 12, lod === 0 ? 3 : 6, hat.col, 0.06, 6, 90);
      if (lod > 0) {
        F.start(lod === 1 ? 9 : 12);
        for (const [y, k] of [[0.0, 1.0], [0.004, 1.07], [0.04, 1.06], [0.046, 0.97]]) { at(hc, right, u2, f2, 0, y, 0, tmpA); F.ring(tmpA[0], tmpA[1], tmpA[2], right[0], right[1], right[2], f2[0], f2[1], f2[2], 0.088 * k, 0.105 * k); }
        F.skin(S, hat.band || hat.col, 0.06);
      }
      if (hat.pom) F.ball(S, at(hc, right, u2, f2, 0, 0.145, 0), right, f2, u2, 0.042, 0.042, 0.042, 8, 5, hat.pom, 0.04);
    } else {
      if (o.hair) {
        const [u2, f2] = tilt(up, fwd, 30);
        F.ball(S, at(c, right, up, fwd, 0, 0.006, -0.014), right, f2, u2, 0.084, 0.1, 0.119, lod === 0 ? 6 : 12, lod === 0 ? 3 : 6, o.hair, 0.25, 2, 90);
      }
      if (o.band && lod > 0) {
        const bc = at(c, right, up, fwd, 0, 0.03, -0.004);
        F.start(lod === 1 ? 9 : 12);
        for (const [y, k] of [[-0.03, 1.0], [-0.026, 1.05], [0.026, 1.05], [0.03, 1.0]]) { at(bc, right, up, fwd, 0, y, 0, tmpA); F.ring(tmpA[0], tmpA[1], tmpA[2], right[0], right[1], right[2], fwd[0], fwd[1], fwd[2], 0.08 * k, 0.097 * k); }
        F.skin(S, o.band, 0.08);
      }
    }
    if (o.glasses && lod > 0 && !hel) {
      F.ball(S, at(c, right, up, fwd, 0, 0.026, 0.078), right, fwd, up, 0.07, 0.024, 0.02, 10, 3, o.glasses, 1);
    }
  };

  // ---------- numbers (a start number on a bib): 7-segment digits laid on the trunk's front or back ----------
  const SEG7 = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
  const SEGS = { a: [0, 1, 1, 1], b: [1, 1, 1, 0.5], c: [1, 0.5, 1, 0], d: [0, 0, 1, 0], e: [0, 0.5, 0, 0], f: [0, 1, 0, 0.5], g: [0, 0.5, 1, 0.5] };
  // c = the middle of the number on the body's axis, u = the reader's right (the body's left on its front, its
  // right on its back), v = out of the body, w = up; ru = the trunk's half width there, rv0 and rv1 = how far out
  // its surface is at the bottom and at the top of the digits; h = digit height
  F.number = function (S, c, u, v, w, ru, rv0, rv1, num, h, col) {
    if (F.lod < 2) return;
    const str = String(num), dw = h * 0.5, gap = h * 0.26, t = h * 0.09;
    const total = str.length * dw + (str.length - 1) * gap;
    const lit = typeof S.shade === 'function';
    const cr = byte(col[0]), cg = byte(col[1]), cb = byte(col[2]);
    const put = (x, y) => {
      // on the (slightly square) ellipse of the trunk, a few millimetres out
      const rv = rv0 + (rv1 - rv0) * (y / h + 0.5), k = Math.max(0.2, 1 - (x / ru) * (x / ru)), z = rv * Math.sqrt(k) * (1 + 0.4 * k * (1 - k)) + 0.005;
      const nx = x / (ru * ru), nz = z / (rv * rv), nl = Math.sqrt(nx * nx + nz * nz) || 1;
      const o8 = S.n * STRIDE, of = o8 >> 2;
      S.f32[of] = c[0] + u[0] * x + w[0] * y + v[0] * z; S.f32[of + 1] = c[1] + u[1] * x + w[1] * y + v[1] * z; S.f32[of + 2] = c[2] + u[2] * x + w[2] * y + v[2] * z;
      const ax = (u[0] * nx + v[0] * nz) / nl, ay = (u[1] * nx + v[1] * nz) / nl, az = (u[2] * nx + v[2] * nz) / nl;
      S.i8[o8 + 12] = ax * 127; S.i8[o8 + 13] = ay * 127; S.i8[o8 + 14] = az * 127; S.i8[o8 + 15] = 0;
      S.u8[o8 + 16] = cr; S.u8[o8 + 17] = cg; S.u8[o8 + 18] = cb; S.u8[o8 + 19] = 0;
      if (lit) { S.shade(ax, ay, az, shd); S.u8[o8 + 20] = Math.min(255, shd[0] * 64); S.u8[o8 + 21] = Math.min(255, shd[1] * 64); S.u8[o8 + 22] = Math.min(255, shd[2] * 64); S.u8[o8 + 23] = 20; }
      else { S.u8[o8 + 20] = 20; S.u8[o8 + 21] = 0; S.u8[o8 + 22] = 0; S.u8[o8 + 23] = 255; }
      S.n++;
    };
    for (let d = 0; d < str.length; d++) {
      const segs = SEG7[str[d]];
      if (!segs) continue;
      const x0 = -total / 2 + d * (dw + gap);
      for (const s of segs) {
        if (S.n + 4 > S.cap) { S.full = true; return; }
        const q = SEGS[s], xa = x0 + q[0] * dw, ya = (q[1] - 0.5) * h, xb = x0 + q[2] * dw, yb = (q[3] - 0.5) * h;
        if (ya === yb) { put(xa - t, ya - t); put(xb + t, ya - t); put(xb + t, ya + t); put(xa - t, ya + t); }
        else { put(xa - t, yb - t); put(xa + t, yb - t); put(xa + t, ya + t); put(xa - t, ya + t); }
      }
    }
  };
})();
