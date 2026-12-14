'use strict';
/* TOUR — rivals, the contest (two rounds, jury gate, standings, the line to beat), records and the ghost.
   Pure logic (runs in node). The rivals are the same bots as in the tests, each with a skill blend between 'good'
   and 'expert', a personality (how they fly, how they take off) and a form that changes per event. */
(function () {
  const G = (window.G = window.G || {});

  // fictional jumpers (no real athletes); look = suit colours
  G.RIVALS = [
    { id: 'kuusela', name: 'VEIKKO KUUSELA', nat: 'FIN', skill: 0.95, pers: 'veteran', look: { suit: [0.95, 0.95, 0.97], suit2: [0.1, 0.25, 0.7], suit3: [0.1, 0.25, 0.7], helmet: [0.1, 0.25, 0.7] } },
    { id: 'bymarka', name: 'SINDRE BYMARKA', nat: 'NOR', skill: 0.9, pers: 'flyer', look: { suit: [0.72, 0.08, 0.12], suit2: [0.95, 0.95, 0.97], suit3: [0.08, 0.15, 0.45], helmet: [0.72, 0.08, 0.12] } },
    { id: 'hagleitner', name: 'ANTON HAGLEITNER', nat: 'AUT', skill: 0.86, pers: 'takeoff', look: { suit: [0.85, 0.1, 0.12], suit2: [0.95, 0.95, 0.95], suit3: [0.85, 0.1, 0.12], helmet: [0.95, 0.95, 0.95] } },
    { id: 'morioka', name: 'TAKERU MORIOKA', nat: 'JPN', skill: 0.82, pers: 'flyer', look: { suit: [0.95, 0.95, 0.97], suit2: [0.8, 0.05, 0.15], suit3: [0.1, 0.1, 0.15], helmet: [0.8, 0.05, 0.15] } },
    { id: 'wierchowski', name: 'KAMIL WIERCHOWSKI', nat: 'POL', skill: 0.78, pers: 'steady', look: { suit: [0.95, 0.95, 0.97], suit2: [0.85, 0.1, 0.18], suit3: [0.85, 0.1, 0.18], helmet: [0.95, 0.95, 0.97] } },
    { id: 'brandstatt', name: 'LUKAS BRANDSTÄTT', nat: 'GER', skill: 0.74, pers: 'takeoff', look: { suit: [0.12, 0.12, 0.14], suit2: [0.85, 0.1, 0.1], suit3: [0.95, 0.8, 0.1], helmet: [0.12, 0.12, 0.14] } },
    { id: 'kranjcan', name: 'MATEJ KRANJČAN', nat: 'SLO', skill: 0.7, pers: 'flyer', look: { suit: [0.1, 0.35, 0.75], suit2: [0.95, 0.95, 0.97], suit3: [0.2, 0.6, 0.3], helmet: [0.95, 0.95, 0.97] } },
    { id: 'osterberg', name: 'JONAS ÖSTERBERG', nat: 'SWE', skill: 0.64, pers: 'steady', look: { suit: [0.1, 0.35, 0.7], suit2: [0.98, 0.8, 0.05], suit3: [0.98, 0.8, 0.05], helmet: [0.98, 0.8, 0.05] } },
    { id: 'lade', name: 'AKSEL LADE', nat: 'NOR', skill: 0.58, pers: 'young', look: { suit: [0.08, 0.15, 0.45], suit2: [0.95, 0.95, 0.97], suit3: [0.72, 0.08, 0.12], helmet: [0.08, 0.15, 0.45] } },
    { id: 'grakall', name: 'EIRIK GRÅKALL', nat: 'NOR', skill: 0.5, pers: 'young', look: { suit: [0.95, 0.95, 0.97], suit2: [0.72, 0.08, 0.12], suit3: [0.08, 0.15, 0.45], helmet: [0.72, 0.08, 0.12] } },
  ];
  G.PLAYER = { id: 'you', name: KAL.t('DU', 'YOU'), nat: 'NOR', look: { suit: [0.78, 0.08, 0.12], suit2: [0.95, 0.95, 0.97], suit3: [0.1, 0.2, 0.55], helmet: [0.95, 0.95, 0.97] } };
  G.HILL_RECORD = { normal: { d: 108.5, who: 'VEIKKO KUUSELA' }, stor: { d: 143.5, who: 'ANTON HAGLEITNER' }, fly: { d: 246.5, who: 'VEIKKO KUUSELA' } };

  // a rival's bot skill: blend + personality + form
  G.rivalSkill = function (R, form) {
    const f = G.clamp(R.skill + (form || 0), 0, 1);
    const S = G.blendSkill('good', 'expert', f);
    if (R.pers === 'takeoff') { S.tSd *= 0.75; S.tBias = 0; }
    if (R.pers === 'flyer') { S.planMix = Math.min(1, (S.planMix || f) + 0.15); S.gain *= 1.1; S.prep = [S.prep[0] - 0.05, S.prep[1]]; }
    if (R.pers === 'steady') { S.aNoise *= 0.8; S.planMix = (S.planMix || f) * 0.85; }
    if (R.pers === 'young') { S.tSd *= 1.25; S.retouch = [S.retouch[0] * 1.1, S.retouch[1]]; }
    if (R.pers === 'veteran') { S.wait = true; S.prep = [0.42, 0.05]; }
    return S;
  };

  // conditions for a round: mean wind (+ head), gustiness, temperature, snowfall
  G.makeConditions = function (rng, hillId) {
    const fly = hillId === 'fly';
    return { wind: +((rng() - 0.35) * (fly ? 1.8 : 1.6)).toFixed(2), gust: +(0.25 + rng() * 0.45).toFixed(2), temp: Math.round(-4 - rng() * 14), snow: rng() < 0.6 ? 0.5 + rng() * 0.5 : 0.15 };
  };

  // the jury picks the gate so the strongest rivals land a little short of HS in these conditions
  // (one batch of simulated top jumps at the reference gate, then the calibrated metres per gate)
  const M_PER_GATE = { normal: 2.25, stor: 3.3, fly: 5.75 };
  G.juryGate = function (H, cond, seed) {
    const ref = G.blendSkill('good', 'expert', 0.92);
    const d = [];
    for (let i = 0; i < 7; i++) d.push(G.botJump({ hill: H, gate: H.refGate, seed: seed * 31 + i * 7, cond, skill: ref }).result.dist);
    d.sort((a, b) => a - b);
    const over = d[3] - H.HS * 0.965;
    return G.clamp(H.refGate - Math.ceil(over / (M_PER_GATE[H.id] || 3)), 1, H.gates);
  };

  class Contest {
    // o: { hill: id, seed, rounds (1|2), rivals (n), mode: 'contest' }
    constructor(o) {
      o = o || {};
      this.hillId = o.hill || 'stor'; this.seed = o.seed || ((Date.now() / 1000) | 0); this.rounds = o.rounds || 2;
      const H = G.HILLS[this.hillId];
      const rng = G.RNG(this.seed);
      const n = Math.min(G.RIVALS.length, o.rivals || 10);
      this.field = G.RIVALS.slice(0, n).map((R) => ({ id: R.id, form: +((rng() - 0.5) * 0.16).toFixed(3) }));
      this.field.push({ id: 'you', form: 0 });
      this.cond = [];
      for (let r = 0; r < this.rounds; r++) this.cond.push(G.makeConditions(rng, this.hillId));
      this.gate = this.cond.map((c, r) => G.juryGate(H, c, this.seed + r));
      this.round = 0; this.pos = 0;
      // round 1: weakest first, the player 4th from the end; round 2: reverse standings
      const sorted = this.field.slice().sort((a, b) => this.strength(a) - this.strength(b));
      const you = sorted.findIndex((e) => e.id === 'you');
      const p = sorted.splice(you, 1)[0];
      sorted.splice(Math.max(0, sorted.length - 3), 0, p);
      this.order = [sorted.map((e) => e.id)];
      this.res = {};                // id -> [round results]
      for (const e of this.field) this.res[e.id] = [];
    }
    strength(e) { return e.id === 'you' ? 0.7 : (G.RIVALS.find((r) => r.id === e.id).skill + e.form); }
    rival(id) { return id === 'you' ? G.PLAYER : G.RIVALS.find((r) => r.id === id); }
    get hill() { return G.HILLS[this.hillId]; }
    current() { return this.order[this.round][this.pos] || null; }
    // run CPU jumps until it is the player's turn (or the round ends). Returns the jumps done.
    runCpu() {
      const done = [];
      while (this.round < this.rounds) {
        const id = this.current();
        if (id == null) { if (!this.nextRound()) break; continue; }
        if (id === 'you') break;
        const R = this.rival(id), e = this.field.find((f) => f.id === id);
        const J = G.botJump({ hill: this.hill, gate: this.gate[this.round], seed: this.seed * 13 + this.round * 101 + this.pos * 7 + 1, cond: this.cond[this.round], skill: G.rivalSkill(R, e.form) });
        this.record(id, J.result, J);
        done.push({ id, r: J.result });
      }
      return done;
    }
    record(id, r, J) {
      this.res[id][this.round] = { dist: r.dist, total: r.total, landing: r.landing, fall: r.fall, marks: r.marks, wind: r.wind, gate: r.gate };
      if (J && id !== 'you') {
        // keep the leader's jump as a ghost for the second round
        const lead = this.leader();
        if (lead && lead.id === id) this.leadRec = G.Ghost.pack(J.rec);
      }
      this.pos++;
      if (this.pos >= this.order[this.round].length) this.nextRound();
    }
    nextRound() {
      if (this.round >= this.rounds - 1) { this.round = this.rounds; return false; }
      this.round++; this.pos = 0;
      // the second round in reverse order of the standings (leader last)
      this.order.push(this.standings().map((s) => s.id).reverse());
      return true;
    }
    finished() { return this.round >= this.rounds; }
    total(id) { return this.res[id].reduce((s, r) => s + (r ? r.total : 0), 0); }
    standings() {
      const rows = this.field.map((e) => ({ id: e.id, name: this.rival(e.id).name, nat: this.rival(e.id).nat, total: +this.total(e.id).toFixed(1), jumps: this.res[e.id].filter(Boolean).length, res: this.res[e.id] }));
      rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
      let rank = 0, prev = null;
      rows.forEach((r, i) => { if (r.total !== prev) rank = i + 1; r.rank = rank; prev = r.total; });
      return rows;
    }
    leader() { const s = this.standings().filter((r) => r.jumps > 0); return s[0] || null; }
    // the distance the player needs to lead after this jump (expected style 54, current wind/gate compensation)
    toBeat(windNow) {
      const L = this.standings().filter((r) => r.id !== 'you' && r.jumps > 0)[0];
      if (!L) return null;
      const H = this.hill, mine = this.total('you');
      const need = L.total - mine + 0.1;
      const gateComp = (H.refGate - this.gate[Math.min(this.round, this.rounds - 1)]) * H.def.gatePts;
      const w = windNow == null ? 0 : windNow;
      const windComp = w > 0 ? -w * H.def.windHead : -w * H.def.windTail;
      const distPts = need - 54 - gateComp - windComp;
      const d = H.K + (distPts - H.kPts) / H.meter;
      return { d: Math.max(H.K * 0.5, Math.ceil(d * 2) / 2), who: L.name, pts: L.total };
    }
    save() { return { hill: this.hillId, seed: this.seed, rounds: this.rounds, field: this.field, cond: this.cond, gate: this.gate, round: this.round, pos: this.pos, order: this.order, res: this.res }; }
    static load(o) {
      try {
        if (!o || !G.HILLS[o.hill] || !Array.isArray(o.order)) return null;
        const C = Object.create(Contest.prototype);
        Object.assign(C, { hillId: o.hill, seed: o.seed, rounds: o.rounds, field: o.field, cond: o.cond, gate: o.gate, round: o.round, pos: o.pos, order: o.order, res: o.res });
        return C;
      } catch (e) { return null; }
    }
  }
  G.Contest = Contest;

  // ---------- records (top 5 per hill) ----------
  G.Records = {
    all() { return (G.store && G.store.get('records', {})) || {}; },
    list(hill) { return (this.all()[hill] || []).slice(); },
    best(hill) { return this.list(hill)[0] || null; },
    // returns the rank (1..5) or 0
    add(hill, e) {
      const all = this.all(), L = (all[hill] || []).slice();
      L.push(e); L.sort((a, b) => b.dist - a.dist || b.total - a.total);
      const rank = L.indexOf(e) + 1;
      all[hill] = L.slice(0, 5);
      if (G.store) G.store.set('records', all);
      return rank <= 5 ? rank : 0;
    },
  };
  // ---------- ghost: a jump's frames, thinned to 30 Hz and rounded ----------
  G.Ghost = {
    pack(rec) {
      const out = [];
      for (let i = 0; i < rec.length; i += 2) { const f = rec[i]; out.push([+f[0].toFixed(3), f[1], +f[2].toFixed(2), +f[3].toFixed(2), +f[4].toFixed(1), +f[5].toFixed(2), +f[6].toFixed(2), +f[7].toFixed(1), +f[8].toFixed(1), +f[9].toFixed(1), f[10], f[11]]); }
      return out;
    },
    save(hill, rec, meta) { const all = (G.store && G.store.get('ghosts', {})) || {}; all[hill] = { meta, f: this.pack(rec) }; if (G.store) G.store.set('ghosts', all); },
    load(hill) { const all = (G.store && G.store.get('ghosts', {})) || {}; return all[hill] || null; },
    // the frame at time t (seconds after its edge), interpolated
    at(f, t) {
      if (!f || !f.length) return null;
      let lo = 0, hi = f.length - 1;
      if (t <= f[0][0]) return f[0];
      if (t >= f[hi][0]) return f[hi];
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (f[m][0] < t) lo = m; else hi = m; }
      const a = f[lo], b = f[hi], u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return a.map((v, i) => (i === 1 || i >= 10 ? (u < 0.5 ? v : b[i]) : v + (b[i] - v) * u));
    },
  };
})();
