'use strict';
/* BOT — a player that plays a night by itself: used by the tools to test that every night can be won (and lost), and
   by the title screen's background. It only sends the same commands a player sends. Greedy: every half second it
   looks at what it can afford and does the thing that covers the most road for the money, with light where the
   map is dark; it keeps its nisse near the end of the roads and uses the bell and the sunbeam when things get busy.
   skill 0..1: how much of its porridge it dares to spend, and how well it thinks. */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const G = (root.G = root.G || {});

  class Bot {
    constructor(sim, p, skill) {
      this.sim = sim; this.p = p || 0; this.skill = skill == null ? 1 : skill;
      // where its commands go (on several devices: into the host's queue, so every device gets them); noCall: leaves
      // the waves to the players (when it plays for a player who has gone)
      this.send = (c) => this.sim.cmd(c, this.p);
      this.noCall = false;
      this.t = 0;
      const M = sim.M;
      // samples along every road, weighted towards the end (that is where a leak hurts)
      this.samples = [];
      for (const r of M.roads) for (let d = 0.25; d < r.len; d += 0.5) {
        const q = G.roadPos(r, d, 0, {});
        if (q.x < 0 || q.y < 0 || q.x > M.cols || q.y > M.rows) continue;
        this.samples.push({ x: q.x, y: q.y, w: 0.6 + 0.8 * (d / r.len), water: r.water });
      }
      for (const r of M.air) for (let d = 0.5; d < r.len; d += 0.7) { const q = G.roadPos(r, d, 0, {}); if (q.x > 0 && q.y > 0) this.samples.push({ x: q.x, y: q.y, w: 0.5, air: true }); }
      const kinds = new Set();
      for (const w of M.def.waves) for (const g of w.g) kinds.add(g.kind);
      this.kinds = kinds;
      this.dark = M.def.moon < 1;
      this.want = {
        lantern: this.dark ? 1 : 0,
        snow: 1,
        pot: 0.8,
        smithy: kinds.has('troll') || kinds.has('giant') ? 1.4 : 0.6,
        bell: kinds.has('troll') || kinds.has('giant') ? 1.1 : 0.7,
        fire: 1,
        rocket: kinds.has('rider') || kinds.has('lussi') ? 1.5 : 0.5,
      };
      // the nisse waits where the roads come together near the storehouse
      const r0 = M.roads.find((r) => !r.water) || M.roads[0];
      this.post = G.roadPos(r0, Math.max(0, r0.len - 4.5), 0.9, {});
    }
    litMap() {
      const L = this.sim.lights(), s = this.sim;
      return (x, y) => s.allLit() || s.litAt(x, y, L);
    }
    // how much of the road a defender of this type and level would cover at (x, y), with the light it would add
    cover(type, lv, x, y, lit) {
      const D = G.TOWERS[type], d = D.lv[lv];
      if (type === 'lantern') return 0;
      const r = d.range, r2 = r * r, own = (d.light || 0) * (d.light || 0);
      let v = 0;
      for (const q of this.samples) {
        if (q.air && !D.air) continue;
        if (q.water && (type === 'pot' || type === 'fire')) continue;
        const dx = q.x - x, dy = q.y - y, dd = dx * dx + dy * dy;
        if (dd > r2) continue;
        const seen = type === 'pot' || type === 'bell' || type === 'fire' || dd < own || lit(q.x, q.y);
        v += q.w * (seen ? 1 : 0.05) * (q.air ? 1.3 : 1);
      }
      return v;
    }
    // what a lantern at (x, y) would light that some defender can reach but not see
    lanternValue(x, y, r, lit) {
      const s = this.sim.s;
      let v = 0;
      const r2 = r * r;
      for (const q of this.samples) {
        if (q.air) continue;
        const dx = q.x - x, dy = q.y - y;
        if (dx * dx + dy * dy > r2 || lit(q.x, q.y)) continue;
        let reach = 0;
        for (const t of s.towers) {
          const d = G.TOWERS[t.type].lv[t.lv];
          if (!d.range || t.type === 'pot' || t.type === 'bell' || t.type === 'fire') continue;
          const ex = q.x - t.x, ey = q.y - t.y;
          if (ex * ex + ey * ey < d.range * d.range) reach += d.dmg ? d.dmg * (d.rate || 1) : 10;
        }
        v += q.w * Math.min(3, reach / 15);
      }
      return v;
    }
    // what is coming: hit points by kind over the creatures out now, those queued and the next two waves
    threat() {
      const sim = this.sim, s = sim.s, FD = G.FOES, w = {};
      let tot = 0, air = 0, crowd = 0;
      const add = (k, n) => { const v = FD[k].hp * n; w[k] = (w[k] || 0) + v; tot += v; if (FD[k].fly) air += v; crowd += n; };
      for (const f of s.foes) add(f.k, 1);
      for (const q of s.queue) add(q.kind, 1);
      for (let i = s.wi; i < Math.min(sim.waveCount(), s.wi + 3); i++) for (const g of sim.wave(i).g) add(g.kind, g.n);
      const res = (kind) => { if (!tot) return 1; let m = 0; for (const k in w) { const r = (FD[k].res || {})[kind]; m += (w[k] / tot) * (r == null ? 1 : r); } return m; };
      return { res, airShare: tot ? air / tot : 0, crowd: Math.min(2.2, 1 + crowd / 40) };
    }
    // damage per second worth of a defender (slow and stun counted as damage), for what is coming
    worth(type, lv, th) {
      const d = G.TOWERS[type].lv[lv];
      switch (type) {
        case 'snow': return d.dmg * d.rate * (d.twin ? 1.9 : 1) * th.res('snow') * (1 + th.airShare);
        case 'smithy': return d.dmg * d.rate * (1 + (d.bounce || 0) * 0.6) * th.res('steel') * (1 - th.airShare);
        case 'rocket': return d.dmg * d.rate * (d.volley || 1) * th.res('boom') * (1 + (th.crowd - 1) * 0.4) * (1 + 2 * th.airShare) * 0.55;
        case 'fire': return d.dps * th.res('fire') * th.crowd * 1.2 * (1 - th.airShare);
        case 'bell': return ((d.dmg / d.every) * th.res('sound') + (d.stun / d.every) * 34 * th.res('steel')) * th.crowd * (1 - th.airShare);
        case 'pot': return d.slow * 34 * th.crowd * (1 - th.airShare);
        default: return 0;
      }
    }
    think() {
      const sim = this.sim, s = sim.s, M = sim.M, p = this.p;
      const gold = s.gold[p] * (0.35 + 0.65 * this.skill);
      const lit = this.litMap(), th = this.threat();
      let best = null;
      const consider = (val, cost, c) => { if (cost > gold || val <= 0) return; const sc = val / cost; if (!best || sc > best.sc) best = { sc, c }; };
      // new defenders
      const types = sim.allowed;
      let lanterns = 0, fighters = 0;
      for (const t of s.towers) if (t.type === 'lantern') lanterns++; else fighters++;
      const moreLight = lanterns < fighters * 0.8 + 1;
      const worth0 = {};
      for (const ty of types) worth0[ty] = this.worth(ty, 0, th);
      for (let j = 0; j < M.rows; j++) for (let i = 0; i < M.cols; i++) {
        if (!M.canBuild(i, j) || sim.towerAt(i, j)) continue;
        const near = M.near[j * M.cols + i];
        if (near > 5) continue;
        const x = i + 0.5, y = j + 0.5;
        for (const ty of types) {
          if (ty === 'lantern' && (!this.dark || !moreLight)) continue;
          const cost = G.TOWERS[ty].lv[0].cost;
          if (cost > gold) continue;
          let v;
          if (ty === 'lantern') v = this.lanternValue(x, y, G.TOWERS.lantern.lv[0].light, lit) * 1.6;
          else {
            v = this.cover(ty, 0, x, y, lit) * worth0[ty] / 15;
            // do not pile the same kind on the same spot
            let same = 0;
            for (const t of s.towers) if (t.type === ty) { const dx = t.x - x, dy = t.y - y; if (dx * dx + dy * dy < 4) same++; }
            v /= 1 + same * (ty === 'pot' || ty === 'bell' ? 1.5 : 0.35);
          }
          consider(v, cost, { k: 'build', type: ty, i, j });
        }
      }
      // upgrades
      for (const t of s.towers) {
        if (t.lv >= 2) continue;
        const D = G.TOWERS[t.type], cost = D.lv[t.lv + 1].cost;
        let v;
        if (t.type === 'lantern') v = this.lanternValue(t.x, t.y, D.lv[t.lv + 1].light, lit) * 1.2 + (t.lv === 1 && this.kinds.has('troll') ? 8 : 0);
        else v = (this.cover(t.type, t.lv + 1, t.x, t.y, lit) * this.worth(t.type, t.lv + 1, th) - this.cover(t.type, t.lv, t.x, t.y, lit) * this.worth(t.type, t.lv, th)) / 15;
        consider(v * 1.1, cost, { k: 'up', id: t.id });
      }
      if (best && (best.sc > 0.02 || s.gold[p] > 150)) this.send(best.c);
    }
    tick(dt) {
      const sim = this.sim, s = sim.s, p = this.p;
      if (s.over) return;
      this.t += dt; this.age = (this.age || 0) + dt;
      if (!s.started && this.age > 1 && !this.noCall) this.send({ k: 'call' });
      if (this.t < 0.5) return;
      this.t = 0;
      this.think();
      const h = s.heroes[p];
      if (h && h.dead <= 0 && (Math.abs(h.tx - this.post.x) > 0.1 || Math.abs(h.ty - this.post.y) > 0.1)) this.send({ k: 'go', x: this.post.x, y: this.post.y });
      // powers: the bell when the end of the road gets crowded, the sunbeam on the thickest troll crowd
      if (this.skill > 0.4) {
        let close = 0, boss = false;
        for (const f of s.foes) { const r = sim.roadOf(f); if (r.len - f.d < 6) { close++; if (G.FOES[f.k].boss) boss = true; } }
        if ((close >= 6 || boss) && s.pw[p].bell <= 0) this.send({ k: 'bell' });
        if (s.pw[p].sun <= 0 && s.foes.length) {
          let bx = 0, by = 0, bv = 0;
          for (const f of s.foes) {
            let v = 0;
            for (const g of s.foes) { const dx = g.x - f.x, dy = g.y - f.y; if (dx * dx + dy * dy < 3) v += G.FOES[g.k].boss ? 6 : (G.FOES[g.k].res || {}).sun ? 3 : 1; }
            if (v > bv) { bv = v; bx = f.x; by = f.y; }
          }
          if (bv >= 5) this.send({ k: 'sun', x: Math.round(bx * 100) / 100, y: Math.round(by * 100) / 100 });
        }
      }
      // call the next wave early when all is quiet
      if (this.skill > 0.7 && !this.noCall && !s.foes.length && !s.queue.length && s.started && s.dawn < 0 && s.next > 6 && s.gold[p] < 60) this.send({ k: 'call' });
    }
  }
  G.Bot = Bot;
})();
