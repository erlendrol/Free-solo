'use strict';
// Road builder invariants for every leg and both trips: no NaN, curvature and grade limits, widths, lamp
// spacing, sprites known, determinism, joints, checkpoints and the fork.
// usage: node luke4/tools/track_test.js
const load = require('./load.js');
const G = load();
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL ' + m); } };
const KNOWN = new Set(['gran', 'gran2', 'gran3', 'bjork', 'kratt', 'stein', 'varde', 'berg', 'moskus', 'tommer', 'stikk', 'stolpe', 'lamp', 'lamp2', 'tlamp', 'nisje',
  'elgskilt', 'fartsskilt', 'tunnelskilt', 'stedskilt', 'avstand', 'gantry', 'pute', 'chevron', 'board', 'maal', 'farmhouse', 'laave', 'house', 'house2', 'cabin', 'shop',
  'block', 'block2', 'office', 'hangar', 'rekkehus', 'hjem', 'skyline', 'skyline2', 'tower', 'terminal', 'vikingskip', 'skijump', 'stavkirke', 'slalom', 'kongsvoll',
  'timberstack', 'kviknekirke', 'tyholt', 'nidaros', 'rwy', 'vilt', 'gjerde', 'rondane']);
const stats = [];
for (const id of G.LEG_ORDER) {
  const L = G.buildLeg(id);
  const def = L.def;
  let kmax = 0, gmax = 0, nan = 0, wmin = 99, wmax = 0, spr = 0, bad = new Set(), over = 0;
  for (let i = 0; i < L.n; i++) {
    const k = L.curve[i], y = L.y[i], hw = L.halfW[i];
    if (!isFinite(k) || !isFinite(y) || !isFinite(hw)) nan++;
    // the limit of the loosest biome within the smoothing window (bends ease across biome borders)
    let lim = 0;
    for (let q = Math.max(0, i - 6); q <= Math.min(L.n - 1, i + 6); q++) {
      let l = G.BIOMES[L.biome[q]].curve;
      if (L.flags[q] & (G.SF.TUNNEL | G.SF.BRIDGE)) l = Math.min(l, 1 / 1400);
      lim = Math.max(lim, l);
    }
    if (Math.abs(k) > lim * 1.001 + 1e-9) over++;
    kmax = Math.max(kmax, Math.abs(k));
    gmax = Math.max(gmax, Math.abs(L.y[i + 1] - L.y[i]) / G.SEG);
    wmin = Math.min(wmin, hw); wmax = Math.max(wmax, hw);
    if (L.sprites[i]) for (const s of L.sprites[i]) { spr++; if (!KNOWN.has(s[0])) bad.add(s[0]); if (!isFinite(s[1]) || !isFinite(s[2])) nan++; }
  }
  ok(nan === 0, id + ': NaN ' + nan);
  ok(over === 0, id + ': curvature over the biome limit in ' + over + ' segments');
  ok(gmax <= 0.085, id + ': grade ' + gmax.toFixed(3));
  ok(wmin >= 3.5 && wmax <= 8.2, id + ': half width ' + wmin.toFixed(2) + '..' + wmax.toFixed(2));
  ok(bad.size === 0, id + ': unknown sprites ' + [...bad].join(','));
  ok(Math.abs(L.len - def.len) < 4, id + ': length ' + L.len);
  for (const z of L.lampZones) ok(z.sp % G.SEG === 0 && z.z1 > z.z0, id + ': lamp zone ' + JSON.stringify(z));
  // a tunnel is straight-ish and flat-ish and has portals
  for (const [s0, s1] of L.tunnels) { ok(L.flags[s0] & G.SF.PORTAL, id + ': portal'); for (let i = s0; i < s1; i++) ok(Math.abs(L.y[i + 1] - L.y[i]) / G.SEG < 0.03, id + ': tunnel grade'); }
  // determinism
  delete G.legCache[id];
  const L2 = G.buildLeg(id);
  let same = L2.n === L.n;
  for (let i = 0; i < L.n && same; i++) if (L2.curve[i] !== L.curve[i] || L2.y[i] !== L.y[i] || (L2.sprites[i] || []).length !== (L.sprites[i] || []).length) same = false;
  ok(same, id + ': deterministic');
  stats.push(`${id.padEnd(13)} ${(L.len / 1000).toFixed(1)} km  Rmin ${Math.round(1 / kmax)} m  grade ${(gmax * 100).toFixed(1)} %  half width ${wmin.toFixed(1)}-${wmax.toFixed(1)} m  sprites ${spr}  tunnels ${L.tunnels.length}  lamp zones ${L.lampZones.length}  places ${L.places.length}`);
}
for (const r of G.ROUTES) {
  const T = new G.Track(r.legs);
  ok(T.checkpoints.length === r.legs.length, r.id + ': checkpoints');
  for (let k = 1; k < T.checkpoints.length; k++) ok(T.checkpoints[k] > T.checkpoints[k - 1], r.id + ': checkpoints increase');
  let jump = 0;
  for (let i = 0; i < T.n; i++) jump = Math.max(jump, Math.abs(T.y[i + 1] - T.y[i]));
  ok(jump < 0.4, r.id + ': height step ' + jump.toFixed(2) + ' m per segment');
  ok(T.forkS > 0 && T.forkEnd > T.forkS && T.forkEnd === T.checkpoints[0], r.id + ': fork at the end of leg 1');
  ok(T.homeZ > T.checkpoints[T.checkpoints.length - 1] && T.homeZ < T.len, r.id + ': home after the finish');
  for (let k = 1; k < T.places.length; k++) ok(T.places[k].z >= T.places[k - 1].z, r.id + ': places in order');
  const km = T.legs.reduce((a, L) => a + L.def.km, 0);
  stats.push(`${r.id}: ${(T.len / 1000).toFixed(1)} km of road, ${km} real km, ${T.legs.reduce((a, L) => a + L.def.time, 0)} s on the clock, fork at ${T.forkS} m`);
}
// swapping the branch keeps leg 1 as it was
const T1 = new G.Track(G.ROUTES[0].legs), T2 = new G.Track(G.ROUTES[1].legs);
let same = true;
let dy = 0;
for (let i = 0; i < T1.legStart[1]; i++) { if (T1.curve[i] !== T2.curve[i]) same = false; dy = Math.max(dy, Math.abs(T1.y[i] - T2.y[i])); }
if (dy > 0.25) same = false;
ok(same, 'leg 1 identical on both routes');
console.log(stats.join('\n'));
console.log(fails ? fails + ' FAILED' : 'track_test ALL OK');
process.exit(fails ? 1 : 0);
