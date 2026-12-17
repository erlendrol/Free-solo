'use strict';
// Loads the game's pure-logic modules into node (no DOM): data, maps, the simulation and the test player. Norwegian.
// Evaluated in node's own global scope (a vm context makes every global lookup slow).
const fs = require('fs');
const path = require('path');

module.exports = function load(extra) {
  const root = path.join(__dirname, '..', 'js');
  globalThis.window = globalThis;
  const files = ['lang.js', 'base.js', 'data.js', 'maps.js', 'sim.js', 'bot.js'].concat(extra || []);
  for (const f of files) {
    const p = path.join(root, f);
    if (!fs.existsSync(p)) continue;
    (0, eval)(fs.readFileSync(p, 'utf8') + '\n//# sourceURL=' + f);
  }
  return globalThis.G;
};
