'use strict';
/* AI — the CPU players aim by trying throws in their head with the same flight model as the real ones (a coarse
   sweep over angle and power for each thing they carry, then a finer look around the best few), score where each
   lands (damage to the other teams, a bonus for knocking someone into the fjord, a penalty for hurting their own),
   and then throw with a hand that shakes more or less: EASY misjudges the wind and has a shaky hand, MEDIUM is
   decent, HARD rarely misses and knows its whole arsenal. When nothing can be hit from where it stands, it walks a
   little first. The search runs as a generator, a slice per frame, so the picture never stalls.
   Pure logic; runs in node. */
(function () {
  const G = (typeof window !== 'undefined' ? window : globalThis).G;
  const HH = G.CHH;
  const LEVELS = [
    { arms: ['snowball', 'cone'], sa: 0.06, sp: 0.05, wind: 0.5, cost: 0 },
    { arms: ['snowball', 'iceball', 'cone', 'rocket', 'bauble'], sa: 0.032, sp: 0.028, wind: 0.85, cost: 1 },
    { arms: ['snowball', 'iceball', 'cone', 'rocket', 'bauble', 'avalanche', 'gold'], sa: 0.01, sp: 0.01, wind: 1, cost: 1 },
  ];
  const COST = { snowball: 0, iceball: 4, cone: 3, rocket: 7, bauble: 5, avalanche: 6, gold: 10 };
  G.AI = { LEVELS };

  // fly one throw in the head: where does it go off, and what does it hit?
  function simulate(b, c, id, angle, power, wind, dt) {
    const W = G.WP[id], Tr = b.T, face = Math.cos(angle) < 0 ? -1 : 1;
    const sp = W.speed * (W.thrust ? 0.35 + 0.65 * power : power);
    const p = { k: id, x: c.x + face * 5, y: c.y - HH + 7, vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp, t: 0, owner: c.id, drilled: 0, mode: null, R: 7, dir: face };
    let r = null;
    for (let i = 0; i < 6 / dt && !r; i++) {
      if (p.mode === 'roll') { r = G.rollStep(p, Tr, dt); if (r && r.e === 'stop') r.e = 'boom'; }
      else if (p.mode === 'rest') r = G.restStep(p, Tr, dt);
      else { r = G.projStep(p, Tr, wind, dt, b.chars); if (r && (r.e === 'bounce' || r.e === 'land')) r = null; }
      if (p.path) p.path.length = 0;
    }
    return r || { e: 'out', x: p.x, y: p.y };
  }
  // how good is it to have this go off at (x, y)?
  function score(b, c, id, r) {
    if (r.e === 'water' || r.e === 'out' || r.e === 'moon') return { s: -5, d: 1e9 };
    const W = G.WP[id];
    let spec = W.boom;
    if (id === 'bauble') spec = { r: 26, dmg: 36, kb: 200 };
    if (id === 'avalanche') spec = { r: 34, dmg: 20, kb: 150 };
    let s = 0, near = 1e9;
    const Tr = b.T;
    for (const o of b.chars) {
      if (o.dead || o.hp <= 0) continue;
      const cx = o.x, cy = o.y - HH / 2;
      const dist = Math.hypot(cx - r.x, cy - r.y);
      const enemy = o.team !== c.team;
      if (enemy) near = Math.min(near, dist);
      const d = Math.max(0, dist - 8), R = spec.r + 12;
      if (d >= R) continue;
      const k = 1 - d / R;
      const dmg = Math.round(spec.dmg * (0.35 + 0.65 * k));
      if (enemy) {
        s += Math.min(dmg, o.hp) + (dmg >= o.hp ? 35 : 0);
        // pushed towards the water or off the edge?
        const dir = Math.sign(cx - r.x) || 1;
        let fall = 0;
        for (let k2 = 1; k2 <= 6; k2++) { const xx = cx + dir * k2 * 14; if (xx < 0 || xx >= Tr.w || Tr.surface(Math.round(xx), Math.round(o.y - 20)) >= Tr.water) { fall = 1; break; } }
        if (fall && spec.kb * k > 180) s += 30 + o.hp * 0.3;
        if (id === 'avalanche') s += 12;
      } else s -= (o === c ? 1.6 : 1.25) * dmg + (dmg >= o.hp ? 40 : 0);
    }
    return { s, d: near };
  }
  function gauss(rng) { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(G.TAU * v); }

  // the planner: a generator; yields while it works, returns { w, angle, power, score }
  G.AI.planner = function* (b, c, lvl, rng) {
    const L = LEVELS[G.clamp(lvl, 0, 2)], tm = b.teams[c.team];
    const wind = b.wind * L.wind;
    const arms = L.arms.filter((id) => tm.ammo[id] !== 0 && tm.ammo[id] != null && G.WP[id]);
    const best = [];
    const keep = (cand) => { best.push(cand); best.sort((a, z) => z.v - a.v); if (best.length > 4) best.pop(); };
    const enemyDir = (() => { let sx = 0; for (const o of b.chars) if (!o.dead && o.team !== c.team) sx += Math.sign(o.x - c.x); return sx >= 0 ? 1 : -1; })();
    for (const id of arms) {
      const cost = L.cost ? COST[id] || 0 : 0;
      const nA = 44, nP = 12;
      for (let ia = 0; ia < nA; ia++) {
        // the upper half, plus some downward throws to both sides
        const angle = -Math.PI - 0.45 + (ia / (nA - 1)) * (Math.PI + 0.9);
        for (let ip = 0; ip < nP; ip++) {
          const power = 0.22 + (ip / (nP - 1)) * 0.78;
          const r = simulate(b, c, id, angle, power, wind, 1 / 60);
          const sc = score(b, c, id, r);
          keep({ id, angle, power, v: sc.s - cost - sc.d * 0.012, raw: sc.s });
        }
      }
      yield 1;
    }
    // finer look around the best few, with the real step
    let top = best[0] || { id: 'snowball', angle: -Math.PI / 2 - enemyDir * 0.7, power: 0.6, v: -1e9, raw: -1e9 };
    for (const cand of best.slice(0, 3)) {
      for (let da = -2; da <= 2; da++) for (let dp = -2; dp <= 2; dp++) {
        const angle = cand.angle + da * 0.018, power = G.clamp(cand.power + dp * 0.022, 0.08, 1);
        const r = simulate(b, c, cand.id, angle, power, wind, G.DT);
        const sc = score(b, c, cand.id, r);
        const v = sc.s - (L.cost ? COST[cand.id] || 0 : 0) - sc.d * 0.012;
        if (v > top.v) top = { id: cand.id, angle, power, v, raw: sc.s };
      }
      yield 1;
    }
    // the hand shakes
    const angle = top.angle + gauss(rng) * L.sa, power = G.clamp(top.power + gauss(rng) * L.sp, 0.1, 1);
    return { w: top.id, angle, power, score: top.raw };
  };
  // somewhere better to stand? walks along the ground in the head; returns a target x or null
  G.AI.scout = function (b, c, lvl, rng) {
    if (lvl < 1) return null;
    const Tr = b.T;
    const tryWalk = (dir, steps) => {
      const g = { x: c.x, y: c.y, ground: true };
      for (let i = 0; i < steps; i++) {
        if (!b.stepWalk(g, dir)) return null;
        if (!g.ground || g.y >= Tr.water - 8) return null;
      }
      return g.x;
    };
    const opts = [];
    for (const dir of [-1, 1]) for (const n of [40, 80]) { const x = tryWalk(dir, n); if (x != null) opts.push(x); }
    if (!opts.length) return null;
    return opts[Math.floor(rng() * opts.length)];
  };
})();
