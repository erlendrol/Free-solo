'use strict';
// Loads the game's pure-logic modules into node (no DOM): data, track, sim (+ bots), progress, engine model.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function load() {
  const root = path.join(__dirname, '..', 'js');
  const ctx = { window: {}, console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  for (const f of ['core-node.js', 'data.js', 'track.js', 'sim.js', 'progress.js', 'enginemodel.js']) {
    const p = f === 'core-node.js' ? path.join(__dirname, f) : path.join(root, f);
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
  }
  return ctx.window.G;
};
