'use strict';
// Node tests for the competition logic: competitors, start lists, heats, hopp rounds, ranks with ties,
// medals, the medal table, saving/loading, records and totals; plus whole championships run by CPU only.
// usage: node luke5/tools/champ_test.js
const G = require('./load.js')(['views.js'].filter(() => false));
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };

// a tiny store (like localStorage) for the tests
function memStore() { const d = {}; return { get: (k, def) => (k in d ? JSON.parse(d[k]) : def), set: (k, v) => { d[k] = JSON.stringify(v); }, del: (k) => { delete d[k]; }, raw: d }; }

console.log('competitors');
{
  const c = G.makeCompetitors([true, false, true, false], 5);
  ok(c.length === 4 && c[0].human && c[2].human && !c[1].human && !c[3].human, 'players and CPU rivals in the right seats');
  ok(c[1].name !== c[3].name && c[1].town && c[3].town, `two different rivals: ${c[1].name} (${c[1].town}), ${c[3].name} (${c[3].town})`);
  ok(JSON.stringify(G.makeCompetitors([true, false, false, false], 9)) === JSON.stringify(G.makeCompetitors([true, false, false, false], 9)), 'the same seed gives the same rivals');
  const none = new G.Champ({ humans: [false, false, false, false] });
  ok(none.humans[0] === true, 'at least one player (seat 1 becomes a player)');
}
console.log('ranks, ties, medals');
{
  const L = G.rankList('skoyter', [{ seat: 0, value: 38.2 }, { seat: 1, value: 37.9 }, { seat: 2, value: 38.2 }, { seat: 3, value: 120, dnf: true }]);
  ok(L.map((r) => r.seat).join() === '1,0,2,3' && L[1].rank === 2 && L[2].rank === 2 && L[3].medal === 0, 'times: lowest first, equal times share the place, DNF last without a medal');
  ok(L[0].medal === 1 && L[1].medal === 2 && L[2].medal === 2, 'tied silver: two silver medals (no bronze)');
  const J = G.rankList('hopp', [{ seat: 0, value: 220.5 }, { seat: 1, value: 240 }, { seat: 2, value: 199 }, { seat: 3, value: 231.4 }]);
  ok(J.map((r) => r.seat).join() === '1,3,0,2' && J[0].pts === 5 && J[3].pts === 1, 'points: highest first, placing points 5-3-2-1');
}
console.log('start lists, heats, hopp rounds');
{
  const c = new G.Champ({ humans: [true, false, true, false], seed: 3 });
  ok(c.startOrder('slalam').join() === '1,3,0,2', 'CPU rivals start first, players after (so they know what to beat)');
  const h = c.heats();
  ok(h.length === 2 && h.flat().sort().join() === '0,1,2,3', `two heats with everyone once: ${JSON.stringify(h)}`);
  ok(h[1].includes(0) && h[1].includes(2), 'the two players race each other (last heat, head to head)');
  const c1 = new G.Champ({ humans: [false, true, false, false], seed: 3 });
  const h1 = c1.heats();
  ok(h1[1].includes(1) && !c1.humans[h1[0][0]] && !c1.humans[h1[0][1]], 'one player: CPU-only heat first, then the player against a rival');
  // hopp: two rounds, the second in reverse order of the first
  c.beginEvent();
  ok(c.event === 'hopp' && c.partial.round === 1, 'the championship starts with SKIHOPP, round 1');
  const tot = [101.2, 120.4, 95.0, 110.8];
  for (const s of c.partial.order) c.addJump(s, { total: tot[s], dist: 100 });
  ok(c.hoppRoundDone(), 'round 1 complete');
  c.nextHoppRound();
  ok(c.partial.order.join() === '2,0,3,1', `round 2 order: worst first, leader last (${c.partial.order.join()})`);
  for (const s of c.partial.order) { c.addJump(s, { total: tot[s], dist: 100 }); c.addResult(s, { value: c.hoppTotal(s) }); }
  ok(c.eventComplete(), 'event complete when all four have a result');
  const list = c.finishEvent();
  ok(list[0].seat === 1 && list[0].value === 240.8 && c.event === 'skoyter', 'results ranked, next event is SKØYTER');
}
console.log('save and load');
{
  const c = new G.Champ({ humans: [true, true, false, false], seed: 11, level: 2 });
  c.beginEvent(); c.addJump(2, { total: 99, dist: 98 });
  const j = JSON.parse(JSON.stringify(c.toJSON()));
  const d = G.Champ.load(j);
  ok(d && d.level === 2 && d.partial.jumps[2][0].total === 99 && d.comp[2].name === c.comp[2].name, 'round trip keeps level, rivals and the event in progress');
  ok(G.Champ.load(null) === null && G.Champ.load({ v: 2 }) === null && G.Champ.load({ v: 1, comp: [], events: [] }) === null && G.Champ.load({ v: 1, comp: c.comp, events: ['tull'] }) === null, 'broken saves are rejected');
}
console.log('records and totals');
{
  const st = memStore(), R = new G.Records(st);
  ok(R.add('hopp', 112.5, 'RØD', 1) === 1 && R.add('hopp', 108, 'BLÅ', 1) === 2 && R.add('hopp', 120, 'GULL', 2) === 1, 'longer jumps are better');
  ok(R.add('skoyter', 38.1, 'RØD', 1) === 1 && R.add('skoyter', 36.5, 'BLÅ', 1) === 1 && R.best('skoyter').value === 36.5, 'shorter times are better');
  for (let i = 0; i < 8; i++) R.add('slalam', 40 + i, 'X', 0);
  ok(R.d.slalam.length === 5 && R.add('slalam', 60, 'Y', 0) === 0, 'top five per event');
  const R2 = new G.Records(st);
  ok(R2.best('hopp').value === 120 && R2.d.skoyter.length === 2, 'records saved and loaded');
  st.set('records', { hopp: [{ value: 'x' }, null, { value: 100, name: 'OK' }] });
  ok(new G.Records(st).d.hopp.length === 1, 'broken record entries are dropped');
  const T = new G.Totals(st); T.add('gold'); T.add('gold'); T.add('champs');
  ok(new G.Totals(st).d.gold === 2 && new G.Totals(st).d.champs === 1, 'totals counted and saved');
}
console.log('whole championships, CPU only (the same adapters the game uses)');
{
  // the event adapters live in events.js (DOM-free); load them with stubs for the parts that draw
  const fs = require('fs'), vm = require('vm'), path = require('path');
  const ctx = vm.createContext(Object.assign({}, { window: { G }, G, Math, JSON, console }));
  ctx.window.G.totals = new G.Totals(null); ctx.window.G.records = new G.Records(null);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'events.js'), 'utf8'), ctx);
  let bad = 0, medals = 0, n = 0;
  for (let k = 0; k < 6; k++) {
    for (const lvl of [0, 1, 2]) {
      const c = new G.Champ({ humans: [false, false, false, false], seed: 100 + k, level: lvl });
      c.humans = [false, false, false, false];          // pure CPU (the constructor insists on a player)
      while (!c.over) {
        const ev = c.event, ad = G.EV[ev];
        c.beginEvent();
        let guard = 0;
        for (;;) {
          const turn = ad.next(c);
          if (!turn || ++guard > 20) break;
          if (turn.kind === 'cpusim') { ad.recordSim(c, turn, ad.simulate(c, turn)); continue; }
          // a CPU jump (normally watched): run the jump with its bot
          const s = new G.HoppSim({ seed: k * 10 + turn.seats[0] + turn.round, startDelay: 0.1 });
          const b = new G.HoppBot(s, lvl, 3 + k, c.comp[turn.seats[0]].skill);
          let t = 0; while (s.phase !== 'done' && t < 40) { b.update(1 / 120); s.update(1 / 120); t += 1 / 120; }
          ad.record(c, turn, { result: () => s.result });
        }
        if (!c.eventComplete()) { bad++; break; }
        const list = c.finishEvent();
        if (list.length !== 4 || list.some((r) => !isFinite(r.value))) bad++;
        medals += list.filter((r) => r.medal).length; n++;
      }
      const tb = c.table();
      if (tb.length !== 4 || tb[0].rank !== 1) bad++;
    }
  }
  ok(bad === 0, `18 championships (6 seeds x 3 levels): every event completes with four finite results`);
  ok(medals >= n * 3 - 2, `medals per event: ${(medals / n).toFixed(2)} (3, more only with ties)`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
