'use strict';
// A contact sheet of screenshots: CONTACT="dir|a.png,b.png,..." node luke7/tools/cdp.js luke7/tools/scen_contact.js <outdir> 1600 1000
const fs = require('fs');
const path = require('path');
module.exports = async (page, base) => {
  const [dir, list] = process.env.CONTACT.split('|');
  const files = list.split(',');
  const imgs = files.map((f) => 'data:image/png;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64'));
  await page.goto(base + 'luke7/tools/icons.html', 500);
  await page.eval(`(() => { document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#222;display:flex;flex-wrap:wrap;gap:6px;padding:6px;align-content:flex-start';
    const cols = ${+(process.env.COLS || 3)}, w = Math.floor((innerWidth - 6 * (cols + 1)) / cols);
    ${JSON.stringify(imgs)}.forEach((s, i) => { const d = document.createElement('div'); d.style.cssText = 'color:#fff;font:12px sans-serif;width:' + w + 'px'; d.textContent = ${JSON.stringify(files)}[i]; const im = new Image(); im.src = s; im.style.width = w + 'px'; im.style.display = 'block'; d.appendChild(im); document.body.appendChild(d); }); return 1; })()`);
  await page.sleep(600);
  await page.shot('contact');
};
