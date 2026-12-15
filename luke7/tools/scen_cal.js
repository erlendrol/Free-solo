'use strict';
// The calendar with door 7: it shows, it opens, and it leads to the game and back again.
//   node luke7/tools/cdp.js luke7/tools/scen_cal.js <outdir> 1280 800 1 1
module.exports = async (page, base) => {
  // a name and a language already chosen (else the form asks first), no doors opened yet
  await page.goto(base + 'index.html?fresh=1', 1500);
  await page.eval("KAL.set('no', 'Test'); 1");
  await page.goto(base + 'index.html', 2500);
  console.log('who form open', await page.eval("document.body.classList.contains('who-open')"));
  const info = await page.eval("JSON.stringify([...document.querySelectorAll('.door')].map((d) => [d.dataset.n, d.className, d.getAttribute('href')]))");
  console.log('doors', info);
  const r = JSON.parse(await page.eval("(() => { const d = document.querySelector('.door[data-n=\"7\"]'); d.scrollIntoView({ block: 'center' }); const r = d.getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2, label: d.getAttribute('aria-label') }); })()"));
  console.log('door 7', JSON.stringify(r));
  await page.sleep(400);
  await page.shot('cal_before');
  await page.tap(r.x, r.y); await page.sleep(2600);
  await page.shot('cal_opened');
  console.log('class after open', await page.eval("document.querySelector('.door[data-n=\"7\"]').className"));
  const img = await page.eval("(() => { const im = document.querySelector('.door[data-n=\"7\"] img'); return im ? im.currentSrc + ' ' + im.naturalWidth + 'x' + im.naturalHeight : 'no img'; })()");
  console.log('thumb', img);
  const r2 = JSON.parse(await page.eval("(() => { const r = document.querySelector('.door[data-n=\"7\"]').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); })()"));
  await page.tap(r2.x, r2.y); await page.sleep(3000);
  console.log('now at', await page.eval('location.pathname + " " + document.title + " " + (window.G ? G.sceneName : "")'));
  await page.shot('game_title');
  await page.eval("G.toCalendar(); 1"); await page.sleep(2000);
  console.log('back at', await page.eval('location.pathname + " " + document.title'));
  // English
  await page.goto(base + 'index.html?lang=en', 2500);
  console.log('en', await page.eval("(() => { const d = document.querySelector('.door[data-n=\"7\"]'); const im = d.querySelector('img'); return d.getAttribute('aria-label') + ' | ' + (im ? im.getAttribute('src') : ''); })()"));
};
