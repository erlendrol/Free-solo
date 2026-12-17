'use strict';
// Prints every map as letters: . free (buildable)  # road  ~ water  H house  T tree  S storehouse  M landmark
//   node luke8/tools/mapdump.js [id]
const G = require('./load')();
const ch = ['.', '#', '~', 'H', 'T', 'S', 'M'];
for (const D of G.MAPS) {
  if (process.argv[2] && D.id !== process.argv[2]) continue;
  const M = G.buildMap(D.id);
  console.log(`== ${D.n} ${D.id}  buildable ${M.buildable}  roads ${M.roads.map((r) => r.len.toFixed(1) + (r.water ? 'w' : '')).join(' ')}  lights ${M.lights.length}`);
  for (let j = 0; j < G.ROWS; j++) { let s = ''; for (let i = 0; i < G.COLS; i++) s += ch[M.cell(i, j)]; console.log('  ' + s); }
}
