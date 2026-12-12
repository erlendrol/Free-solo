'use strict';
/* Event adapters: for each event, who goes next (a player's turn, a CPU jump to watch, or CPU results that
   are simulated at once), how a run is made (also the demo behind the intro card) and how its result is
   recorded in the competition. */
(function () {
  const G = window.G;
  const seedOf = (c, ev, k) => ((c.seed * 31 + ev.length * 977 + k * 7919) >>> 0) || 1;
  const lbl = (c, seat) => { const C = c.comp[seat]; return C.human ? C.name : C.name + ' · ' + C.town; };
  G.compLabel = lbl;

  G.EV = {
    hopp: {
      controls: [['TRYKK', 'på kanten'], ['HOLD / SLIPP', 'balanse i lufta'], ['TRYKK', 'før landing = telemark']],
      next(c) {
        const P = c.partial;
        for (const seat of P.order) if (!(P.jumps[seat] && P.jumps[seat][P.round - 1])) return { kind: c.humans[seat] ? 'human' : 'cpuwatch', seats: [seat], round: P.round };
        if (P.round === 1) { c.nextHoppRound(); return this.next(c); }
        return null;
      },
      leader(c, seat) {
        const P = c.partial;
        let best = null;
        for (let s = 0; s < 4; s++) {
          if (s === seat) continue;
          const J = P.jumps[s];
          if (!J || !J[P.round - 1]) continue;
          const tot = c.hoppTotal(s);
          if (!best || tot > best.tot) best = { tot, seat: s };
        }
        if (!best) return null;
        const mine = P.round === 2 ? (P.jumps[seat] && P.jumps[seat][0] ? P.jumps[seat][0].total : 0) : 0;
        const need = best.tot - mine + 0.1 - 54;
        const dist = G.HILL.K + (need - 60) / 1.8;
        return { dist: G.clamp(Math.ceil(dist * 2) / 2, 50, 150), seat: best.seat };
      },
      makeRun(c, turn, demo) {
        const seat = turn.seats[0];
        return new G.HoppRun({ seat, human: c.humans[seat] && !demo, demo, level: c.level, skill: c.comp[seat].skill, seed: demo ? (Math.random() * 1e6) | 0 : seedOf(c, 'hopp', seat * 2 + turn.round), leader: demo ? null : this.leader(c, seat), firstTime: !demo && G.totals.d.events < 2 && turn.round === 1, bib: seat + 1 });
      },
      record(c, turn, run) {
        const seat = turn.seats[0], r = run.result();
        c.addJump(seat, { dist: r.dist, total: r.total, style: r.style, judges: r.judges, kind: r.kind, fall: r.fall });
        if (c.partial.round === 2 || (c.partial.jumps[seat] || []).length === 2) {
          const J = c.partial.jumps[seat];
          if (J[0] && J[1]) c.addResult(seat, { value: Math.round((J[0].total + J[1].total) * 10) / 10, d1: J[0].dist, d2: J[1].dist, falls: (J[0].fall ? 1 : 0) + (J[1].fall ? 1 : 0) });
        }
        return { seat, main: G.fmtNum(r.dist, 1) + ' m', sub: G.fmtNum(r.total, 1) + ' poeng', detail: r, rec: r.dist };
      },
      display(r) { return G.fmtNum(r.value, 1) + ' p'; },
      cols: ['1. omg', '2. omg'],
      colVals(r) { return [G.fmtNum(r.d1, 1) + ' m', G.fmtNum(r.d2, 1) + ' m']; },
      recordValue: (r) => r.dist, recordFmt: (v) => G.fmtNum(v, 1) + ' m', recordHigh: true,
    },

    skoyter: {
      controls: [['VENSTRE – HØYRE', 'i takt'], ['HOLD', 'gjennom svingen'], ['SLIPP', 'ut av svingen']],
      next(c) {
        const P = c.partial, heats = c.heats();
        for (let i = 0; i < heats.length; i++) {
          const h = heats[i];
          if (P.done[h[0]] && P.done[h[1]]) continue;
          const hum = h.some((s) => c.humans[s]);
          return { kind: hum ? 'human' : 'cpusim', seats: h, heat: i };
        }
        return null;
      },
      makeRun(c, turn, demo) {
        return new G.SkateRun({ seats: turn.seats, humans: turn.seats.map((s) => c.humans[s] && !demo), demo, level: c.level, skills: turn.seats.map((s) => c.comp[s].skill), seed: demo ? (Math.random() * 1e6) | 0 : seedOf(c, 'skoyter', turn.heat), names: turn.seats.map((s) => c.comp[s].name), best: demo ? null : bestDone(c) });
      },
      simulate(c, turn) {
        const sim = new G.SkateSim({ seed: seedOf(c, 'skoyter', turn.heat) });
        const bots = turn.seats.map((s, i) => new G.SkateBot(sim, i, c.level, seedOf(c, 'sk', s), c.comp[s].skill));
        let n = 0;
        while (sim.phase !== 'over' && n < 120 * 200) { for (const b of bots) b.update(); sim.step(1 / 120); n++; }
        return turn.seats.map((s, i) => ({ seat: s, time: sim.sk[i].time, split: sim.sk[i].split }));
      },
      recordSim(c, turn, res) {
        const out = [];
        for (const r of res) { c.addResult(r.seat, { value: r.time, split: r.split, dnf: r.time >= 120 }); out.push({ seat: r.seat, main: G.fmtTime(r.time), sub: '100 m: ' + G.fmtTime(r.split) }); }
        return out;
      },
      record(c, turn, run) { return this.recordSim(c, turn, run.results()); },
      display(r) { return r.dnf ? 'BRUTT' : G.fmtTime(r.value); },
      cols: ['100 m'],
      colVals(r) { return [G.fmtTime(r.split)]; },
      recordValue: (r) => r.time, recordFmt: (v) => G.fmtTime(v), recordHigh: false,
    },

    skiskyting: {
      controls: [['VENSTRE – HØYRE', 'i takt'], ['HOLD', 'i nedoverbakker'], ['HOLD – SLIPP', 'skyt på skytebanen']],
      next(c) {
        const P = c.partial;
        for (const seat of P.order) if (!P.done[seat]) return { kind: c.humans[seat] ? 'human' : 'cpusim', seats: [seat] };
        return null;
      },
      ghost(c) {
        let best = null;
        for (const s of Object.keys(c.partial.done)) { const r = c.partial.done[s]; if (r.trace && (!best || r.value < best.value)) best = r; }
        return best ? { trace: best.trace, seat: best.seat, value: best.value } : null;
      },
      makeRun(c, turn, demo) {
        const seat = turn.seats[0];
        return new G.BiathlonRun({ seat, human: c.humans[seat] && !demo, demo, level: c.level, skill: c.comp[seat].skill, seed: demo ? (Math.random() * 1e6) | 0 : seedOf(c, 'skiskyting', seat), ghost: demo ? null : this.ghost(c), name: c.comp[seat].name, firstTime: !demo && G.totals.d.events < 3 });
      },
      simulate(c, turn) {
        const seat = turn.seats[0];
        const r = G.simBiathlon(c.level, seedOf(c, 'skiskyting', seat), c.comp[seat].skill);
        return [{ seat, time: r.time, misses: r.misses, shots: r.shots, trace: r.trace }];
      },
      recordSim(c, turn, res) {
        const out = [];
        for (const r of res) { c.addResult(r.seat, { value: r.time, misses: r.misses, shots: r.shots, trace: thin(r.trace), dnf: r.time >= 300 }); out.push({ seat: r.seat, main: G.fmtTime(r.time, 1), sub: r.misses ? r.misses + ' bom' : 'fullt hus!' }); }
        return out;
      },
      record(c, turn, run) { return this.recordSim(c, turn, run.results()); },
      display(r) { return r.dnf ? 'BRUTT' : G.fmtTime(r.value, 1); },
      cols: ['Skudd'],
      colVals(r) { return [(r.shots || []).map((h) => (h ? '●' : '○')).join('')]; },
      recordValue: (r) => r.time, recordFmt: (v) => G.fmtTime(v, 1), recordHigh: false,
    },

    slalam: {
      controls: [['HOLD VENSTRE', 'sving venstre'], ['HOLD HØYRE', 'sving høyre'], ['SLIPP', 'fart (hukende)']],
      next(c) {
        const P = c.partial;
        for (const seat of P.order) if (!P.done[seat]) return { kind: c.humans[seat] ? 'human' : 'cpusim', seats: [seat] };
        return null;
      },
      course(c) { return G.makeSlalomCourse(seedOf(c, 'slalam', 99)); },
      ghost(c) {
        let best = null;
        for (const s of Object.keys(c.partial.done)) { const r = c.partial.done[s]; if (r.trace && (!best || r.value < best.value)) best = r; }
        return best ? { trace: best.trace, seat: best.seat, value: best.value } : null;
      },
      makeRun(c, turn, demo) {
        const seat = turn.seats[0];
        return new G.SlalomRun({ seat, human: c.humans[seat] && !demo, demo, level: c.level, skill: c.comp[seat].skill, course: this.course(c), seed: demo ? (Math.random() * 1e6) | 0 : seedOf(c, 'slalam', seat), ghost: demo ? null : this.ghost(c), name: c.comp[seat].name });
      },
      simulate(c, turn) {
        const seat = turn.seats[0];
        const r = G.simSlalom(this.course(c), c.level, seedOf(c, 'slalam', seat), c.comp[seat].skill);
        return [{ seat, time: r.time, raw: r.raw, missed: r.missed, trace: r.trace }];
      },
      recordSim(c, turn, res) {
        const out = [];
        for (const r of res) { c.addResult(r.seat, { value: r.time, raw: r.raw, missed: r.missed, trace: thin(r.trace), dnf: r.raw >= 150 }); out.push({ seat: r.seat, main: G.fmtTime(r.time), sub: r.missed ? r.missed + ' port bommet (+' + r.missed * G.SLALOM.PEN + ' s)' : 'alle porter' }); }
        return out;
      },
      record(c, turn, run) { return this.recordSim(c, turn, run.results()); },
      display(r) { return r.dnf ? 'BRUTT' : G.fmtTime(r.value); },
      cols: ['Porter'],
      colVals(r) { return [r.missed ? '−' + r.missed : '✓']; },
      recordValue: (r) => r.time, recordFmt: (v) => G.fmtTime(v), recordHigh: false,
    },
  };
  // keep saved traces small (every second sample)
  function thin(tr) { if (!tr) return null; const o = []; for (let i = 0; i < tr.length; i += 2) o.push(tr[i]); if (tr.length && o[o.length - 1] !== tr[tr.length - 1]) o.push(tr[tr.length - 1]); return o; }
  function bestDone(c) {
    let best = null;
    for (const s of Object.keys(c.partial.done)) { const r = c.partial.done[s]; if (!r.dnf && (!best || r.value < best.value)) best = r; }
    return best ? { time: best.value, seat: best.seat } : null;
  }
})();
