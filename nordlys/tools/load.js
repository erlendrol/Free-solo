'use strict';
// Loads the game's pure-logic modules into node (no DOM): table, physics, rules.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function load(opts = {}) {
  const root = path.join(__dirname, '..', 'js');
  const ctx = { window: {}, console, Math, Date, performance: { now: () => Date.now() } };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  const files = ['table.js', 'physics.js'].concat(opts.rules ? ['rules.js'] : []);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  return ctx.window.G;
};
