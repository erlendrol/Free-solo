'use strict';
// Writes icons/icon-192.png, icon-512.png and icon-maskable-512.png from tools/icons.html.
//   node luke8/tools/cdp.js luke8/tools/scen_icons.js luke8/icons 1100 560
const fs = require('fs');
const path = require('path');
module.exports = async (page, base) => {
  await page.goto(base + 'luke8/tools/icons.html', 1500);
  const r = await page.eval('JSON.stringify(window.ICONS)');
  const I = JSON.parse(r);
  const dir = path.resolve(__dirname, '../icons');
  for (const [k, f] of [['i192', 'icon-192.png'], ['i512', 'icon-512.png'], ['m512', 'icon-maskable-512.png']]) {
    fs.writeFileSync(path.join(dir, f), Buffer.from(I[k].split(',')[1], 'base64'));
    console.log('wrote', f);
  }
  await page.shot('icons');
};
