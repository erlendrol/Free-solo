'use strict';
// A first look: title, the nights, a night (build by tapping, start, speed up), pause, the end, help, settings.
//   node luke8/tools/cdp.js luke8/tools/scen_smoke.js <outdir> [w] [h] [dpr] [touch]
module.exports = async (page, base) => {
  await page.goto(base + 'luke8/?fresh=1', 3500);
  await page.shot('01_title');
  await page.eval("G.setScene('play', { mi: 1, level: 1, mode: 'camp' }); 1");
  await page.sleep(900);
  await page.shot('03_card');
  // the rest without the cards
  await page.eval("G.store.set('seen', Object.keys(G.FOES).map((k) => 'f:' + k).concat(G.TOWER_ORDER.map((k) => 't:' + k))); 1");
  await page.eval("G.setScene('nights', {}); 1");
  await page.sleep(700);
  await page.shot('02_nights');
  await page.eval("G.setScene('play', { mi: 1, level: 1, mode: 'camp' }); 1");
  await page.sleep(900);
  await page.shot('04_play');
  // tap a free spot next to the road, pick the snowball nisse, build
  const spot = await page.eval(`(() => { const S = G.scene, M = S.sim.M; let best = null; for (let j = 0; j < M.rows; j++) for (let i = 0; i < M.cols; i++) if (M.canBuild(i, j) && M.near[j * M.cols + i] < 1.5 && (!best || Math.abs(i - 12) + Math.abs(j - 7) < best.d)) best = { i, j, d: Math.abs(i - 12) + Math.abs(j - 7) }; const [x, y] = S.world.P(best.i + 0.5, best.j + 0.5); return { x, y, i: best.i, j: best.j }; })()`);
  console.log('spot', JSON.stringify(spot));
  await page.tap(spot.x, spot.y);
  await page.sleep(300);
  await page.shot('05_palette');
  const pal = await page.eval(`(() => { const b = G.scene.buttons.find((q) => q.id === 'pal' && q.type === 'snow'); return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null; })()`);
  await page.tap(pal.x, pal.y);
  await page.sleep(300);
  await page.shot('06_pick');
  await page.tap(pal.x, pal.y);
  await page.sleep(400);
  console.log('towers', await page.eval('G.scene.sim.s.towers.length'));
  // a lantern next to it, by command
  await page.eval(`(() => { const S = G.scene, M = S.sim.M; let n = 0; for (let j = 0; j < M.rows && n < 3; j++) for (let i = 0; i < M.cols && n < 3; i++) if (M.canBuild(i, j) && !S.sim.towerAt(i, j) && M.near[j * M.cols + i] < 1.5) { S.send({ k: 'build', type: n ? 'snow' : 'lantern', i, j }); n++; } return n; })()`);
  // start, and let the night run at 3×
  await page.eval("G.scene.next(); G.scene.speed = 3; 1");
  await page.sleep(6000);
  await page.shot('07_night');
  // the tower menu
  await page.eval("(() => { const S = G.scene, t = S.sim.s.towers[0]; S.setSel({ kind: 'tower', id: t.id }); return 1; })()");
  await page.sleep(300);
  await page.shot('08_tower');
  await page.eval("G.scene.closeSel(); G.scene.sunAim(); 1");
  await page.sleep(300);
  await page.shot('09_sunaim');
  await page.eval("G.scene.closeSel(); G.scene.setPause(true); 1");
  await page.sleep(300);
  await page.shot('10_pause');
  await page.eval("G.scene.setPause(false); 1");
  // let a helper play to the end at full speed
  await page.eval("(() => { const S = G.scene; S.bot = new G.Bot(S.sim, 0, 1); const old = S.update.bind(S); S.update = function (dt) { for (let i = 0; i < 3; i++) S.bot.tick(1 / 60); old(dt); }; return 1; })()");
  for (let i = 0; i < 100; i++) { const r = await page.eval('!!G.scene.result'); if (r) break; await page.sleep(1000); }
  await page.sleep(2500);
  await page.shot('11_result');
  console.log('result', await page.eval('JSON.stringify(G.scene.result)'));
  await page.eval("G.setScene('help', {}); 1");
  await page.sleep(400);
  await page.shot('12_help');
  await page.eval("G.scene.page = G.scene.nRules; 1");
  await page.sleep(300);
  await page.shot('13_help_def');
  await page.eval("G.scene.page = G.scene.nRules + 1; 1");
  await page.sleep(300);
  await page.shot('14_help_foes');
  await page.eval("G.setScene('settings', {}); 1");
  await page.sleep(300);
  await page.shot('15_settings');
  await page.eval("G.setScene('net', {}); 1");
  await page.sleep(300);
  await page.shot('16_net');
  await page.eval("G.setScene('title', {}); 1");
  await page.sleep(500);
  await page.shot('17_title_again');
  console.log('fps', await page.eval('JSON.stringify(G.stats(120))'));
};
