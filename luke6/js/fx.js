'use strict';
/* FX — particles (a fixed pool, drawn as points): the rocket flames, snow blown up by the downwash, chimney smoke,
   sparks when the sleigh scrapes, glitter when a load is delivered, the burst when a hidden star is taken, the crash,
   steam from the porridge pot, and fireworks over the town at the very end. Additive: kind 0 = soft disc,
   kind 1 = glow. Sizes in metres. */
(function () {
  const G = window.G;
  const N = 3000;
  class FX {
    constructor() {
      this.list = []; for (let i = 0; i < N; i++) this.list.push({ alive: false, p: [0, 0, 0], v: [0, 0, 0], c: [1, 1, 1], a: 1, size: 0.2, bright: 1, kind: 0, life: 1, t: 0, drag: 0, grav: 0, grow: 0, fade: 1, a0: 1, s0: 0.2, flick: 0 });
      this.i = 0; this.n = 0; this.r = Math.random;
    }
    clear() { for (const q of this.list) q.alive = false; this.n = 0; }
    add(x, y, z, vx, vy, vz, o) {
      let q = null;
      for (let k = 0; k < 64; k++) { const c = this.list[this.i]; this.i = (this.i + 1) % N; if (!c.alive) { q = c; break; } }
      if (!q) { q = this.list[this.i]; this.i = (this.i + 1) % N; }
      q.alive = true; q.p[0] = x; q.p[1] = y; q.p[2] = z; q.v[0] = vx; q.v[1] = vy; q.v[2] = vz;
      const c = o.c || [1, 1, 1];
      q.c[0] = c[0]; q.c[1] = c[1]; q.c[2] = c[2];
      q.a0 = q.a = o.a == null ? 1 : o.a; q.s0 = q.size = o.size || 0.2; q.bright = o.bright == null ? 1 : o.bright; q.kind = o.kind || 0;
      q.life = o.life || 1; q.t = 0; q.drag = o.drag || 0; q.grav = o.grav || 0; q.grow = o.grow || 0; q.fade = o.fade == null ? 1 : o.fade;
      q.cool = o.cool || null; q.flick = o.flick || 0;
      return q;
    }
    update(dt, wind) {
      let n = 0;
      for (const q of this.list) {
        if (!q.alive) continue;
        q.t += dt;
        if (q.t >= q.life) { q.alive = false; continue; }
        const k = q.t / q.life;
        q.v[1] -= q.grav * dt;
        const d = Math.exp(-q.drag * dt);
        q.v[0] = (q.v[0] - (wind || 0)) * d + (wind || 0); q.v[1] *= d; q.v[2] *= d;
        q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt;
        q.size = q.s0 * (1 + q.grow * k);
        q.a = q.a0 * (q.fade ? (1 - k) * (1 - k * q.fade * 0) : 1) * (q.flick ? 0.6 + 0.4 * Math.sin(q.t * 40 + q.s0 * 100) : 1);
        // flames cool from yellow-white to deep red
        if (q.cool) { q.c[0] = G.lerp(q.cool[0][0], q.cool[1][0], k); q.c[1] = G.lerp(q.cool[0][1], q.cool[1][1], k); q.c[2] = G.lerp(q.cool[0][2], q.cool[1][2], k); }
        n++;
      }
      this.n = n;
    }
    // ---------- emitters ----------
    // a rocket flame from (x, y) along (dx, dy) (unit), power 0..1
    flame(x, y, dx, dy, pw, sv) {
      const r = this.r, sp = 7 + pw * 6;
      for (let i = 0; i < 2; i++) {
        const j = (r() - 0.5) * 0.35;
        this.add(x + (r() - 0.5) * 0.12, y + (r() - 0.5) * 0.12, (r() - 0.5) * 0.15, (dx + j * dy) * sp + sv[0], (dy - j * dx) * sp + sv[1], (r() - 0.5) * 0.6,
          { kind: 1, size: 0.32 + pw * 0.3, life: 0.12 + r() * 0.1, a: 0.55 * pw, bright: 1, drag: 3, grow: -0.4, cool: [[1, 0.85, 0.5], [0.9, 0.18, 0.05]] });
      }
      if (r() < 0.5 * pw) this.add(x, y, 0, dx * sp * 0.8 + sv[0], dy * sp * 0.8 + sv[1], 0, { kind: 1, size: 0.16, life: 0.07, a: 0.9 * pw, c: [1, 1, 0.9] });
    }
    // snow blown up where the flames hit the ground
    downwash(x, y, k, dir) {
      const r = this.r;
      for (let i = 0; i < 3; i++) {
        const s = (r() < 0.5 ? -1 : 1), vx = s * (2 + r() * 5) * k + dir;
        this.add(x + (r() - 0.5) * 0.8, y + 0.1, (r() - 0.5) * 2, vx, 0.6 + r() * 2.2 * k, (r() - 0.5) * 2, { kind: 0, size: 0.35 + r() * 0.5, life: 0.7 + r() * 0.8, a: 0.12 * k + 0.03, c: [0.75, 0.82, 0.95], drag: 1.6, grav: 1.2, grow: 1.5 });
      }
    }
    smoke(x, y) {
      const r = this.r;
      this.add(x + (r() - 0.5) * 0.4, y, (r() - 0.5) * 0.4, (r() - 0.5) * 0.2, 0.7 + r() * 0.4, 0, { kind: 0, size: 0.5, life: 4 + r() * 2, a: 0.05, c: [0.65, 0.62, 0.6], drag: 0.6, grow: 3 });
    }
    steam(x, y) { const r = this.r; this.add(x + (r() - 0.5) * 0.3, y, 0.2, (r() - 0.5) * 0.3, 0.6 + r() * 0.3, 0, { kind: 0, size: 0.25, life: 1.4, a: 0.12, c: [0.9, 0.92, 1], drag: 1, grow: 2.5 }); }
    sparks(x, y, n, vx, vy) {
      const r = this.r;
      for (let i = 0; i < n; i++) this.add(x, y, 0.3, (vx || 0) + (r() - 0.5) * 6, (vy || 0) + r() * 4, (r() - 0.5) * 3, { kind: 1, size: 0.1, life: 0.3 + r() * 0.4, a: 1, c: [1, 0.7, 0.3], grav: 9, drag: 0.5 });
    }
    // glitter and colour when a load arrives
    deliver(x, y, col) {
      const r = this.r;
      for (let i = 0; i < 70; i++) {
        const a = r() * Math.PI * 2, s = 1.5 + r() * 5;
        const c = r() < 0.5 ? col : r() < 0.5 ? [1, 0.85, 0.4] : [1, 1, 1];
        this.add(x, y, 0.4, Math.cos(a) * s, Math.sin(a) * s + 3, (r() - 0.5) * 3, { kind: 1, size: 0.12 + r() * 0.12, life: 0.9 + r() * 0.9, a: 1, c, grav: 4, drag: 1.4, flick: 1 });
      }
      for (let i = 0; i < 16; i++) this.add(x, y, 0.4, (r() - 0.5) * 1.5, 1 + r() * 3, 0, { kind: 0, size: 0.6, life: 1.6, a: 0.14, c: [0.85, 0.88, 0.95], drag: 1, grow: 2 });
    }
    star(x, y) {
      const r = this.r;
      for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2, s = 3 + r() * 6; this.add(x, y, 0.3, Math.cos(a) * s, Math.sin(a) * s, (r() - 0.5) * 2, { kind: 1, size: 0.16, life: 1 + r(), a: 1, c: [1, 0.85, 0.35], drag: 2, flick: 1 }); }
      this.add(x, y, 0.3, 0, 0, 0, { kind: 1, size: 5, life: 0.5, a: 0.8, c: [1, 0.9, 0.6] });
    }
    crash(x, y, vx, vy) {
      const r = this.r;
      this.add(x, y, 0.5, 0, 0, 0, { kind: 1, size: 7, life: 0.35, a: 1, c: [1, 0.7, 0.35] });
      for (let i = 0; i < 80; i++) { const a = r() * Math.PI * 2, s = 2 + r() * 9; this.add(x, y, 0.3, Math.cos(a) * s + vx * 0.3, Math.sin(a) * s + 2 + vy * 0.2, (r() - 0.5) * 4, { kind: 1, size: 0.14 + r() * 0.2, life: 0.5 + r() * 1.2, a: 1, c: [1, 0.55 + r() * 0.3, 0.2], grav: 8, drag: 0.6 }); }
      for (let i = 0; i < 30; i++) this.add(x + (r() - 0.5) * 2, y + (r() - 0.5) * 2, 0, (r() - 0.5) * 3, 1 + r() * 2, 0, { kind: 0, size: 1.2, life: 2.5, a: 0.1, c: [0.6, 0.55, 0.5], drag: 1, grow: 3 });
      // the parcels from the sack fly out (bright little squares of colour)
      for (let i = 0; i < 12; i++) { const c = [[1, 0.2, 0.2], [0.3, 0.6, 1], [0.3, 1, 0.45], [1, 0.8, 0.3]][i % 4]; this.add(x, y, 0.3, (r() - 0.5) * 10, 3 + r() * 6, (r() - 0.5) * 2, { kind: 0, size: 0.35, life: 1.6, a: 0.8, c, grav: 9, drag: 0.3, fade: 0.3 }); }
    }
    splash(x, y) {
      const r = this.r;
      for (let i = 0; i < 60; i++) this.add(x + (r() - 0.5) * 2, y, (r() - 0.5) * 2, (r() - 0.5) * 5, 3 + r() * 7, (r() - 0.5) * 3, { kind: 0, size: 0.3, life: 1.2, a: 0.35, c: [0.6, 0.75, 0.95], grav: 12, drag: 0.4 });
    }
    // one firework shell bursting at (x, y)
    firework(x, y, col) {
      const r = this.r, n = 140, z = -12 - r() * 25;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, e = Math.acos(r() * 2 - 1), s = 10 + r() * 3;
        this.add(x, y, z, Math.cos(a) * Math.sin(e) * s, Math.cos(e) * s, Math.sin(a) * Math.sin(e) * s, { kind: 1, size: 0.7, bright: 1.8, life: 1.7 + r() * 0.9, a: 1, c: col, grav: 3, drag: 1.2, flick: r() < 0.3 ? 1 : 0 });
      }
      this.add(x, y, z, 0, 0, 0, { kind: 1, size: 18, life: 0.45, a: 0.7, c: col });
    }
    trail(x, y) { this.add(x, y, 0, (this.r() - 0.5) * 0.5, -1, 0, { kind: 1, size: 0.18, life: 0.5, a: 0.7, c: [1, 0.85, 0.5] }); }
  }
  G.FX = FX;
})();
