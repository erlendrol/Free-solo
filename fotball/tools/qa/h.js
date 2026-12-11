// shared headless harness: loads the engine from a dir (default: fotball/, two folders up) into globals
global.window = globalThis;
const store = {};
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
global.performance = global.performance || { now: () => Date.now() };
const fs = require('fs');
const dir = process.env.QA_DIR || require('path').join(__dirname, '..', '..');
for (const f of ['core', 'input', 'font', 'audio', 'music', 'data', 'sprites', 'match']) {
  eval(fs.readFileSync(`${dir}/js/${f}.js`, 'utf8'));
}
const G = window.G;
function team(id) { return G.TEAMS.find((t) => t.id === id); }
function pad(i = 0) { return G.input.pads[i]; }
function setPad(p, o) {
  p.prevA = p.a; p.prevB = p.b;
  p.x = o.x || 0; p.y = o.y || 0; p.a = !!o.a; p.b = !!o.b;
  p.aP = p.a && !p.prevA; p.bP = p.b && !p.prevB; p.aR = !p.a && p.prevA; p.bR = !p.b && p.prevB;
}
function step(M, n = 1, padState) {
  for (let i = 0; i < n; i++) { if (padState) setPad(pad(0), typeof padState === 'function' ? padState(i) : padState); M.update(1 / 60); }
}
module.exports = { G, team, pad, setPad, step };
