'use strict';
// Loads the game's pure-logic modules into node (no DOM): core utilities, data, the four event simulations
// (with their bots) and the championship logic.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function load(extra) {
  const root = path.join(__dirname, '..', 'js');
  const noop = () => {};
  const ctx = {
    console, Math, Date, JSON, performance: { now: () => Date.now() },
    document: { addEventListener: noop, hidden: false },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop, key: () => null, length: 0 },
    navigator: {},
    setTimeout, clearTimeout,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['core.js', 'data.js', 'sim_hopp.js', 'sim_skoyter.js', 'sim_skiskyting.js', 'sim_slalam.js', 'champ.js'].concat(extra || [])) {
    const p = path.join(root, f);
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
  }
  return ctx.window.G;
};
