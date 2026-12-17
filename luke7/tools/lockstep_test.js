'use strict';
// The battle on several devices, without the network: node luke7/tools/lockstep_test.js [battles per map]
// A "host" plays whole battles CPU against CPU through stamped commands (the way the network game does); a
// "guest" builds its own battle from the same settings and replays only the commands, at their steps, in
// uneven slices (as messages arrive). Their fingerprints must agree at the start of every turn. A third device
// takes an exact copy (snapshot) in the middle of a turn, after going astray on purpose, and must agree from then on.
const load = require('./load');
const G = load();
const n = +(process.argv[2] || 1);
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL', m); };

function cfgFor(th, k) {
  const nt = 2 + (k % 3);
  const teams = [];
  for (let i = 0; i < nt; i++) teams.push({ faction: G.FACTION_IDS[i], color: i, ctrl: i === 0 ? 'human' : 'cpu', level: (k + i) % 3, name: i === 0 ? 'ERLEND' : undefined, ammo: i === 0 ? { gold: 1 } : undefined });
  return { theme: th, seed: 4242 + k * 131 + th.length, teams, per: 3, hp: 100, turnTime: 45, sudden: 6, wind: 1, crates: true };
}
const base = (b) => ({ t: b.T.t.slice(), c: b.T.c.slice() });

let battles = 0, turnsChecked = 0, snaps = 0, snapKB = 0;
for (const th of G.Maps.THEMES) {
  for (let k = 0; k < n; k++) {
    const cfg = cfgFor(th, k);
    const host = new G.Battle(JSON.parse(JSON.stringify(cfg)));
    const guest = new G.Battle(JSON.parse(JSON.stringify(cfg)));
    const hb = base(host), gb = base(guest);
    if (host.hash() !== guest.hash()) fail(th + ': not the same battle from the same settings');
    const log = [], hashes = new Map();
    const rng = G.RNG(cfg.seed);
    let planner = null, plan = null, walkT = 0, jumped = -1, third = null, thirdAt = -1, tb = null;
    // the host: an AI that sometimes walks and jumps first, then throws; every command stamped
    const issue = (c) => { if (host.cmd(JSON.parse(JSON.stringify(c)))) log.push([host.n, c]); };
    let guard = 0;
    while (!host.over && guard++ < 400000 && host.turn < 140) {
      if (host.phase === 'act' && host.cur) {
        const tm = host.team();
        if (jumped !== host.turn && rng() < 0.002) { jumped = host.turn; issue({ k: 'jump', b: rng() < 0.3, f: rng() < 0.5 ? -1 : 1 }); }
        else if (walkT <= 0 && rng() < 0.004) { walkT = 0.2 + rng() * 0.5; issue({ k: 'walk', d: rng() < 0.5 ? -1 : 1 }); }
        if (walkT > 0) { walkT -= G.DT; if (walkT <= 0) issue({ k: 'walk', d: 0 }); }
        else {
          if (!planner && !plan) planner = G.AI.planner(host, host.cur, tm.level, rng);
          if (planner) { const r = planner.next(); if (r.done) { plan = r.value; planner = null; } }
          if (plan && host.cur.ground) { const w = tm.ammo[plan.w] ? plan.w : 'snowball'; issue({ k: 'throw', w, a: plan.angle, p: plan.power }); plan = null; }
        }
      } else { planner = null; plan = null; walkT = 0; }
      if (host.turn === 9 && host.phase === 'act' && host.phaseT > 0.3 && !host.over && rng() < 0.001) issue({ k: 'skip' });
      host.tick();
      if (host.newTurn) { host.newTurn = false; hashes.set(host.n, host.hash()); }
      // a third device joins in the middle of turn 4: it has gone astray (another battle entirely), then takes a copy
      if (!third && host.turn === 4 && host.phase === 'fly') {
        third = new G.Battle(JSON.parse(JSON.stringify(Object.assign({}, cfg))));
        tb = base(third);
        for (let i = 0; i < 300; i++) third.tick();
        third.cmd({ k: 'throw', w: 'rocket', a: -1, p: 1 });
        for (let i = 0; i < 400; i++) third.tick();
        const json = JSON.stringify(host.snap(hb));
        snaps++; snapKB += json.length / 1024;
        third.applySnap(JSON.parse(json), tb);
        thirdAt = host.n;
        if (third.hash() !== host.hash()) fail(th + ': the copy is not the same battle');
      }
    }
    if (!host.over) fail(th + ' seed ' + cfg.seed + ' did not end (turn ' + host.turn + ')');
    // the guest replays the log in uneven slices
    const end = host.n;
    let li = 0, gr = G.RNG(7), bad = 0;
    const replay = (b, from, chk) => {
      let j = 0;
      while (j < log.length && log[j][0] < from) j++;
      while (b.n < end) {
        const slice = 1 + Math.floor(gr() * 9);
        for (let s = 0; s < slice && b.n < end; s++) {
          while (j < log.length && log[j][0] === b.n) { b.cmd(JSON.parse(JSON.stringify(log[j][1]))); j++; }
          b.tick();
          if (b.newTurn) {
            b.newTurn = false;
            const h = hashes.get(b.n);
            if (chk) turnsChecked++;
            if (h !== b.hash()) { if (!bad++) fail(th + ': ' + chk + ' differs at step ' + b.n + ' (turn ' + b.turn + ')'); }
          }
        }
      }
    };
    replay(guest, 0, 'guest');
    if (third) replay(third, thirdAt, 'copy');
    if (guest.over !== host.over || guest.winner !== host.winner) fail(th + ': the guest saw another ending');
    if (third && (third.winner !== host.winner)) fail(th + ': the copy saw another ending');
    battles++;
    console.log(th.padEnd(11), 'seed', cfg.seed, cfg.teams.length + ' sides', 'turns', String(host.turn).padStart(3), 'commands', String(log.length).padStart(4), 'winner', host.winner, bad ? 'ASTRAY' : 'same');
  }
}
console.log('\n' + battles + ' battles, ' + turnsChecked + ' turn starts compared, ' + snaps + ' copies (' + (snapKB / Math.max(1, snaps)).toFixed(0) + ' KB each)');
console.log(fails ? fails + ' FAILED' : 'ALL OK');
process.exit(fails ? 1 : 0);
