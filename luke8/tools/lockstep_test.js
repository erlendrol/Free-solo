'use strict';
// The night on several devices without a network: one host and two guests, each with its own copy of the night and a
// test player, messages delayed and jumbled a little. Checks that every copy ends exactly like the host's, that the
// fingerprints agree on the way, that a copy that goes astray is put right (a snapshot), and that speed and pause
// carry over.   node luke8/tools/lockstep_test.js [map] [seed]
const G = require('./load')(['netgame.js']);
const [map = 'square', seedA = '11'] = process.argv.slice(2);
G.time = 0; G.log = () => {};
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };

// a tiny network: every message is copied (JSON) and arrives 30-90 ms later, in order per link
let clock = 0;
const queue = [];
let rnd = 1;
const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
function post(to, from, m) { const last = queue.filter((q) => q.to === to && q.from === from).reduce((a, q) => Math.max(a, q.at), 0); queue.push({ at: Math.max(last, clock + 0.03 + rand() * 0.06), to, from, m: JSON.parse(JSON.stringify(m)) }); }

function run(opts) {
  clock = 0; queue.length = 0;
  const n = 3, cfg = { map, level: 1, seed: +seedA, n, endless: false };
  const st = { t: 'start', v: 1, id: 77, cfg, who: [{ seat: 0, name: 'A' }, { seat: 1, name: 'B' }, { seat: 2, name: 'C' }] };
  const peers = ['g1', 'g2'];
  const nodes = [];
  // the host
  const hostRoom = { broadcast: (m) => peers.forEach((id) => post(id, 'host', m)), send: (id, m) => post(id, 'host', m), toHost() {} };
  const NH = { host: true, room: hostRoom, night: st, seatOf: (peer) => peers.indexOf(peer) + 1 };
  for (let p = 0; p < n; p++) {
    const sim = new G.Sim(cfg);
    const scene = { sim, drain() { sim.ev.length = 0; } };
    const net = p === 0 ? NH : { host: false, room: { toHost: (m) => post('host', peers[p - 1], m), send() {}, broadcast() {} }, seatOf: () => p };
    G.nattvakt = net;
    const coop = new G.Coop(scene, { cfg, me: p, st });
    const bot = new G.Bot(sim, p, 0.9);
    bot.send = (c) => coop.cmd(c);
    if (p > 0) bot.noCall = true;
    nodes.push({ sim, coop, bot, id: p === 0 ? 'host' : peers[p - 1] });
  }
  const H = nodes[0];
  let frames = 0, spoiled = false, paused = false;
  while (frames < 60 * 60 * 12) {
    const dt = 1 / 60 + (rand() - 0.5) * 0.006;
    clock += dt; G.time = clock; frames++;
    // deliver
    queue.sort((a, b) => a.at - b.at);
    while (queue.length && queue[0].at <= clock) {
      const q = queue.shift();
      const node = nodes.find((x) => x.id === q.to);
      node.coop.msg(q.from, q.m);
    }
    for (const x of nodes) { if (!x.sim.s.over) x.bot.tick(dt); x.coop.update(dt); }
    // speed 3x for a while, a pause, and one copy going astray
    if (opts.speed && frames === 600) H.coop.setSpeed(3);
    if (opts.speed && frames === 2400) H.coop.setSpeed(2);
    if (opts.pause && frames === 3000) { H.coop.setPause(true); paused = true; }
    if (opts.pause && frames === 3300) {
      ok(nodes[1].coop.paused && Math.abs(nodes[1].sim.s.n - H.sim.s.n) < 30, 'guest sees the pause and stands still with the host (' + nodes[1].sim.s.n + ' / ' + H.sim.s.n + ')');
      H.coop.setPause(false); paused = false;
    }
    if (opts.spoil && frames === 1800 && !spoiled) { nodes[2].sim.s.gold[2] += 37; spoiled = true; }
    if (H.sim.s.over && nodes.every((x) => x.sim.s.n >= H.sim.s.n) && queue.length === 0) break;
  }
  // let the guests catch up with the last messages
  for (let i = 0; i < 600 && nodes.some((x) => x.sim.s.n < H.sim.s.n); i++) {
    clock += 1 / 60; queue.sort((a, b) => a.at - b.at);
    while (queue.length && queue[0].at <= clock) { const q = queue.shift(); nodes.find((x) => x.id === q.to).coop.msg(q.from, q.m); }
    for (const x of nodes) x.coop.update(1 / 60);
  }
  const s = H.sim.s;
  console.log(`  ${map}: ${s.over || 'running'} after ${(s.n / 60).toFixed(0)} s, cookies ${s.cookies}/${s.cookiesMax}, towers ${s.towers.length} (by ${[0, 1, 2].map((p) => s.towers.filter((t) => t.owner === p).length).join('/')}), speed ${H.coop.speed}`);
  const hh = H.sim.hash();
  nodes.slice(1).forEach((x, i) => ok(x.sim.s.n === s.n && x.sim.hash() === hh, `guest ${i + 1} ends exactly like the host (step ${x.sim.s.n}, astray ${x.coop.stats.desync}, copies ${x.coop.stats.snaps}, late ${x.coop.stats.late})`));
  return nodes;
}

console.log('plain:');
let N = run({});
ok(N.slice(1).every((x) => x.coop.stats.desync === 0), 'no copy went astray');
ok(N[0].sim.s.towers.some((t) => t.owner === 1) && N[0].sim.s.towers.some((t) => t.owner === 2), 'the guests built defenders of their own');
console.log('speed and pause:');
N = run({ speed: true, pause: true });
console.log('a copy goes astray:');
N = run({ spoil: true });
ok(N[2].coop.stats.desync >= 1 && N[2].coop.stats.snaps >= 1, 'the spoiled copy was found and replaced');
console.log(fails ? 'FAIL ' + fails : 'ALL OK');
process.exit(fails ? 1 : 0);
