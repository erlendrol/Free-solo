'use strict';
/* FX — particles: snow spray (take-off dust, the landing, every knock of a crash, braking in the outrun), camera
   flashes in the crowd, and fireworks (rockets with trails that burst into coloured stars and light up the night). */
(function () {
  const G = window.G;
  class FX {
    constructor() { this.list = []; this.n = 0; this.rng = G.RNG(1234); this.flash = 0; this.rockets = []; }
    get(n) { this.n = this.list.length; return this; }
    add(p, v, o) {
      let q = this.list.find((x) => !x.alive);
      if (!q) { if (this.list.length >= 3000) return null; q = {}; this.list.push(q); }
      q.alive = true; q.p = p.slice(); q.v = v.slice(); q.life = o.life || 1; q.age = 0; q.c = o.c || [1, 1, 1]; q.a = 1; q.size = o.size || 0.12; q.bright = o.bright || 0.5;
      q.kind = o.kind || 0; q.drag = o.drag == null ? 1.5 : o.drag; q.g = o.g == null ? 9.81 : o.g; q.fade = o.fade || 'out'; q.grow = o.grow || 0;
      return q;
    }
    // a burst of snow at p, flying along dir (spread), speed v
    spray(p, dir, v, n, spread, o) {
      const r = this.rng;
      o = o || {};
      for (let i = 0; i < n; i++) {
        const s = v * (0.35 + r() * 0.8);
        const d = [dir[0] + (r() - 0.5) * spread, dir[1] + r() * spread * 0.8, dir[2] + (r() - 0.5) * spread * 1.4];
        this.add([p[0] + (r() - 0.5) * 0.4, p[1] + r() * 0.2, p[2] + (r() - 0.5) * 0.4], [d[0] * s, d[1] * s, d[2] * s], { life: 0.6 + r() * 0.9, size: (o.size || 0.12) * (0.6 + r()), bright: (o.bright || 0.55) * (0.6 + r() * 0.6), c: [0.95, 0.97, 1], drag: 2.2, g: 6, grow: 0.15 });
      }
    }
    // camera flashes among the fans (points in the stands)
    flashes(spots, n) {
      const r = this.rng;
      for (let i = 0; i < n && spots.length; i++) {
        const s = spots[Math.floor(r() * spots.length)];
        this.add([s[0] + (r() - 0.5) * 6, s[1] + 1.4 + r() * 2.5, s[2] + (r() - 0.5) * 2], [0, 0, 0], { life: 0.07 + r() * 0.05, size: 0.5, bright: 2.5, c: [1, 1, 1], kind: 1, drag: 0, g: 0 });
      }
    }
    // a firework rocket from p
    rocket(p, delay, col) {
      this.rockets.push({ p: p.slice(), v: [(this.rng() - 0.5) * 6, 38 + this.rng() * 14, (this.rng() - 0.5) * 6], t: -delay, col, fuse: 1.6 + this.rng() * 0.7 });
    }
    update(dt) {
      const r = this.rng;
      for (const k of this.rockets) {
        k.t += dt;
        if (k.t < 0 || k.done) continue;
        k.v[1] -= 9.81 * dt * 0.6;
        k.p[0] += k.v[0] * dt; k.p[1] += k.v[1] * dt; k.p[2] += k.v[2] * dt;
        this.add(k.p, [(r() - 0.5), -1, (r() - 0.5)], { life: 0.5, size: 0.5, bright: 0.8, c: [1, 0.75, 0.4], kind: 1, drag: 2, g: 2 });
        if (k.t > k.fuse) {
          k.done = true;
          const c = k.col;
          const n = 110;
          for (let i = 0; i < n; i++) {
            const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), sp = 16 + r() * 6;
            this.add(k.p, [Math.cos(a) * s * sp, u * sp, Math.sin(a) * s * sp], { life: 1.6 + r() * 0.9, size: 1.3, bright: 1.6, c, kind: 1, drag: 1.1, g: 4 });
          }
          this.flash = Math.max(this.flash, 0.6);
          if (this.onBoom) this.onBoom(k.p);
        }
      }
      this.rockets = this.rockets.filter((k) => !k.done);
      this.flash = Math.max(0, this.flash - dt * 1.8);
      for (const q of this.list) {
        if (!q.alive) continue;
        q.age += dt;
        if (q.age >= q.life) { q.alive = false; continue; }
        const d = Math.exp(-q.drag * dt);
        q.v[0] *= d; q.v[1] = q.v[1] * d - q.g * dt; q.v[2] *= d;
        q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt;
        const f = q.age / q.life;
        q.a = q.kind === 1 ? (1 - f) * (1 - f) : (1 - f);
        q.size += q.grow * dt;
      }
      this.n = this.list.length;
    }
    clear() { for (const q of this.list) q.alive = false; this.rockets.length = 0; this.flash = 0; }
  }
  G.FX = FX;
})();
