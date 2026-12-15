'use strict';
// Loads the game's pure-logic modules into node (no DOM): terrain, maps, rules, CPU players. Norwegian (KAL in node).
// Evaluated in node's own global scope (a vm context makes every global lookup slow: ~50x for the terrain code).
const fs = require('fs');
const path = require('path');

module.exports = function load(extra) {
  const root = path.join(__dirname, '..', 'js');
  globalThis.window = globalThis;
  const files = ['lang.js', 'base.js', 'terrain.js', 'maps.js', 'data.js', 'sim.js', 'ai.js', 'campaign.js'].concat(extra || []);
  for (const f of files) {
    const p = path.join(root, f);
    if (!fs.existsSync(p)) continue;
    (0, eval)(fs.readFileSync(p, 'utf8') + '\n//# sourceURL=' + f);
  }
  return globalThis.G;
};
