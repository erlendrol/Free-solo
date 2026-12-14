'use strict';
// Loads the game's pure-logic modules into node (no DOM): the flight model, the rules, the robot pilot, the levels.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function load(extra) {
  const root = path.join(__dirname, '..', 'js');
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.window = ctx;
  vm.createContext(ctx);
  // the language (KAL: the names of the levels and courses; Norwegian in node)
  vm.runInContext(fs.readFileSync(path.join(root, 'lang.js'), 'utf8'), ctx, { filename: 'lang.js' });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'core-node.js'), 'utf8'), ctx, { filename: 'core-node.js' });
  for (const f of ['sim.js', 'levels.js'].concat(extra || [])) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  return ctx.window.G;
};
