'use strict';
// Course generator invariants over many seeds.
// usage: node luke3/tools/terrain_test.js [seeds=2000] [length=6000]
const G = require('./load.js')();
const P = G.PHYS;
const SEEDS = +(process.argv[2] || 2000), LEN = +(process.argv[3] || 6000);
const fails = [];
const fail = (seed, msg) => { if (fails.length < 40) fails.push(`seed ${seed}: ${msg}`); };
const stat = { sections: {}, gaps: 0, gapW: [], cliffH: [], rocks: 0, houses: 0, chimneys: 0, rails: 0, items: 0, mMin: 9, mMax: -9, flights: 0, minClear: Infinity, chimneyOK: 0, chimneyTests: 0 };
const t0 = Date.now();

function flight(T, x, y, vx, vy) { return T.path(x, y, vx, vy, 1); }

for (let seed = 1; seed <= SEEDS; seed++) {
  const T = new G.Terrain(seed * 2654435761 >>> 0);
  // generate in chunks like the game does, keeping everything (no pruning) for the checks
  for (let x = 100; x < LEN; x += 37) T.ensure(x);
  const ps = T.pieces;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!(p.x1 > p.x0)) fail(seed, `piece ${i} has no length`);
    for (const k of ['x0', 'x1', 'y0', 'y1', 'm0', 'm1']) if (!isFinite(p[k])) fail(seed, `piece ${i} ${k} not finite`);
    if (p.kind === 'curve') {
      for (let s = 0; s <= 16; s++) {
        const x = p.x0 + ((p.x1 - p.x0) * s) / 16, m = G.pieceM(p, x), y = G.pieceY(p, x);
        if (!isFinite(m) || !isFinite(y)) { fail(seed, `NaN at x ${x.toFixed(1)}`); break; }
        if (m < stat.mMin) stat.mMin = m;
        if (m > stat.mMax) stat.mMax = m;
        if (m < -0.62 || m > 1.12) { fail(seed, `slope ${m.toFixed(2)} out of range at x ${x.toFixed(1)} (${p.surf})`); break; }
      }
    }
    if (i > 0) {
      const q = ps[i - 1];
      if (Math.abs(q.x1 - p.x0) > 1e-6) fail(seed, `pieces not contiguous at ${p.x0}`);
      const dy = p.y0 - q.y1;
      const step = T.cliffs.some((c) => Math.abs(c.x - p.x0) < 1e-6);
      if (q.kind !== 'gap' && p.kind !== 'gap') {
        if (step) { if (dy <= 0) fail(seed, `step up at ${p.x0.toFixed(1)}`); }
        else if (Math.abs(dy) > 1e-6) fail(seed, `height jump without a recorded drop at ${p.x0.toFixed(1)} (${dy})`);
        // only convex kinks: the slope may only get steeper (downwards) across a joint, unless it is a drop
        if (!step && p.m0 < q.m1 - 1e-9) fail(seed, `concave kink at ${p.x0.toFixed(1)} ${q.m1.toFixed(2)} -> ${p.m0.toFixed(2)}`);
      }
      if (q.kind === 'gap' && p.y0 < q.y0 - 1e-6) fail(seed, `gap landing above the lip at ${p.x0.toFixed(1)}`);
    }
  }
  // every gap is cleared by a sled at the minimum speed that does not jump
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (p.kind !== 'gap') continue;
    stat.gaps++;
    stat.gapW.push(p.x1 - p.x0);
    const q = ps[i - 1];
    const m = q.m1, c = 1 / Math.sqrt(1 + m * m);
    for (const v of [P.vmin, 14, 20, P.vmax, P.boostMax]) {
      for (const jump of [0, P.jump]) {
        const f = flight(T, p.x0, p.y0, v * c, v * m * c - jump);
        stat.flights++;
        if ((f.end !== 'land' && f.end !== 'extrap') || f.x < p.x1) { fail(seed, `gap at ${p.x0.toFixed(1)} w ${(p.x1 - p.x0).toFixed(1)}: v ${v} jump ${jump} -> ${f.end} at ${f.x && f.x.toFixed(1)}`); break; }
        stat.minClear = Math.min(stat.minClear, f.x - p.x1);
      }
    }
    // no gap may begin where a sled launched just before it could still be flying
  }
  for (const c of T.cliffs) if (c.kind === 'rock') stat.cliffH.push(c.y1 - c.y0);
  // rocks: never inside the landing zone of a launch (lip, drop, ridge, rail end) at any speed, jump or not
  const launches = [];
  for (let i = 1; i < ps.length; i++) {
    const q = ps[i - 1], p = ps[i];
    if (q.kind === 'gap') continue;
    if (p.kind === 'gap' || p.y0 > q.y1 + 0.02 || p.m0 > q.m1 + 0.03) launches.push({ x: q.x1, y: q.y1, m: q.m1 });
  }
  for (const pl of T.piles) launches.push({ x: pl.x, y: pl.y - 0.5, m: 0.2, vy: -10.5 });
  for (const k of T.rocks) {
    stat.rocks++;
    if (!(k.top < k.base) || !isFinite(k.top)) fail(seed, `bad rock ${JSON.stringify(k)}`);
    const sx = k.x0 - 1;
    const p = T.pieceAt(sx);
    if (!p || p.kind !== 'curve') fail(seed, `rock at ${k.x0.toFixed(1)} not on plain ground`);
    for (const L of launches) {
      if (L.x > k.x0 || L.x < k.x0 - 160) continue;
      for (const v of [P.vmin, 12, 16, 20, 24, P.boostMax]) {
        for (const jump of [0, P.jump]) {
          const c = 1 / Math.sqrt(1 + L.m * L.m);
          const f = flight(T, L.x, L.y, v * c, (L.vy != null ? L.vy : v * L.m * c) - jump);
          if (f.end === 'land' && f.x > k.x0 - 3.5 && f.x < k.x1 + 0.3) fail(seed, `rock at ${k.x0.toFixed(1)} in landing zone of launch at ${L.x.toFixed(1)} (v ${v}, jump ${jump}, lands ${f.x.toFixed(1)})`);
        }
      }
    }
  }
  // rocks far enough apart to jump each one (or close enough to jump them together)
  const rs = T.rocks.slice().sort((a, b) => a.x0 - b.x0);
  for (let i = 1; i < rs.length; i++) {
    const gapM = rs[i].x0 - rs[i - 1].x1;
    if (gapM > 1.6 && gapM < 30) fail(seed, `rocks ${gapM.toFixed(1)} m apart at ${rs[i].x0.toFixed(1)}`);
  }
  // chimneys: a sled riding over the ridge passes within the delivery window at any speed
  for (const h of T.houses) {
    stat.houses++;
    const ch = h.chimney;
    stat.chimneys++;
    const rp = T.pieceAt(h.xr1 - 0.01);
    const m = rp.surf === 'ridge' ? 0 : G.pieceM(rp, h.xr1 - 0.01);
    for (const v of [P.vmin, 14, 20, P.boostMax]) {
      const c = 1 / Math.sqrt(1 + m * m);
      const f = flight(T, h.xr1, h.yr, v * c, v * m * c);
      let at = null;
      for (let j = 1; j < f.length; j++) if (f[j - 1].x < ch.x && f[j].x >= ch.x) at = f[j].y;
      stat.chimneyTests++;
      if (at != null && at <= ch.top + 0.45 && at >= ch.top - 3.6) stat.chimneyOK++;
      else if (at == null && f.x != null && f.x < ch.x) stat.chimneyOK++; // landed on the roof before the chimney and slides past
    }
  }
  stat.rails += T.rails.length;
  stat.items += T.items.length;
  for (const it of T.items) if (!isFinite(it.x) || !isFinite(it.y)) fail(seed, 'item NaN');
  for (const s of T.sections) stat.sections[s.type] = (stat.sections[s.type] || 0) + 1;
  // determinism: the same seed gives the same course
  if (seed % 97 === 0) {
    const T2 = new G.Terrain(seed * 2654435761 >>> 0);
    T2.ensure(LEN);
    const a = T.pieces.slice(0, 200).map((p) => p.y1.toFixed(6)).join(), b = T2.pieces.slice(0, 200).map((p) => p.y1.toFixed(6)).join();
    if (a !== b) fail(seed, 'not deterministic');
  }
}
const q = (a, f) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.floor(a.length * f)].toFixed(2) : '-'; };
console.log(`${SEEDS} seeds x ${LEN} m in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('sections', JSON.stringify(stat.sections));
console.log(`gaps ${stat.gaps} (width p5 ${q(stat.gapW, 0.05)} p50 ${q(stat.gapW, 0.5)} max ${q(stat.gapW, 0.999)} m), ${stat.flights} test flights, smallest landing margin ${stat.minClear.toFixed(2)} m`);
console.log(`drops: height p50 ${q(stat.cliffH, 0.5)} max ${q(stat.cliffH, 0.999)} m; slopes ${stat.mMin.toFixed(2)}..${stat.mMax.toFixed(2)}`);
console.log(`rocks ${stat.rocks}, houses ${stat.houses}, chimneys over-the-ridge ok ${stat.chimneyOK}/${stat.chimneyTests}, rails ${stat.rails}, items ${stat.items}`);
console.log(fails.length ? 'FAILURES:\n' + fails.join('\n') : 'ALL OK');
process.exitCode = fails.length ? 1 : 0;
