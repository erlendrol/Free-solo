'use strict';
// Loads the game's pure-logic modules into node (no DOM): terrain, world (+ bot) and progress.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function load() {
  const root = path.join(__dirname, '..', 'js');
  const ctx = { window: {}, console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  for (const f of ['terrain.js', 'world.js', 'progress.js', 'race.js']) {
    const p = path.join(root, f);
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
  }
  return ctx.window.G;
};
