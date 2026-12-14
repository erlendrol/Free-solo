'use strict';
// Loads the game's pure-logic modules into node (no DOM): hills, the jump simulation, controls, bots, scoring.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function load(extra) {
  const root = path.join(__dirname, '..', 'js');
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.window = ctx;
  vm.createContext(ctx);
  // KAL (language and name from the calendar; Norwegian in node), as index.html loads it before everything else
  vm.runInContext(fs.readFileSync(path.join(root, 'lang.js'), 'utf8'), ctx, { filename: 'lang.js' });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'core-node.js'), 'utf8'), ctx, { filename: 'core-node.js' });
  for (const f of ['hill.js', 'jump.js', 'controls.js', 'bots.js', 'tour.js'].concat(extra || [])) {
    const p = path.join(root, f);
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
  }
  return ctx.window.G;
};
