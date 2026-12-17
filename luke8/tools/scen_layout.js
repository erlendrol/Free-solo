'use strict';
// Every screen at the sizes that matter: Tab S6 lying and standing, a phone lying and standing, a PC.
//   node luke8/tools/cdp.js luke8/tools/scen_layout.js <outdir> 1280 800 1 1
module.exports = async (page, base) => {
  const sizes = [[1280, 800, 'tab_land'], [800, 1232, 'tab_port'], [844, 390, 'phone_land'], [390, 844, 'phone_port']];
  await page.goto(base + 'luke8/?fresh=1&all=1', 3000);
  await page.eval("G.store.set('seen', Object.keys(G.FOES).map((k) => 'f:' + k).concat(G.TOWER_ORDER.map((k) => 't:' + k))); 1");
  // a night under way: the helper has built, the fifth wave is on the road
  await page.eval(`(() => { G.setScene('play', { mi: 7, level: 1, mode: 'camp' }); const S = G.scene; const b = new G.Bot(S.sim, 0, 1); for (let i = 0; i < 60 * 75; i++) { b.tick(1 / 60); S.sim.step(); S.drain(); } S.banner = null; return S.sim.s.towers.length; })()`);
  for (const [w, h, name] of sizes) {
    await page.view(w, h, 1, true);
    await page.sleep(500);
    await page.eval('G.resize(true); 1');
    await page.sleep(400);
    await page.eval("G.scene.closeSel(); 1");
    await page.shot(name + '_1play');
    await page.eval(`(() => { const S = G.scene, M = S.sim.M; for (let j = 0; j < M.rows; j++) for (let i = 0; i < M.cols; i++) if (M.canBuild(i, j) && !S.sim.towerAt(i, j) && M.near[j * M.cols + i] < 2) { S.setSel({ kind: 'tile', i, j, pick: 'smithy' }); return 1; } return 0; })()`);
    await page.sleep(300);
    await page.shot(name + '_2build');
    await page.eval("(() => { const S = G.scene, t = S.sim.s.towers.find((q) => q.type === 'snow') || S.sim.s.towers[0]; S.setSel({ kind: 'tower', id: t.id }); return 1; })()");
    await page.sleep(300);
    await page.shot(name + '_3tower');
    await page.eval("G.scene.closeSel(); 1");
  }
  for (const [w, h, name] of sizes) {
    await page.view(w, h, 1, true);
    await page.sleep(300);
    for (const sc of ['title', 'nights', 'help', 'settings']) {
      await page.eval(`G.setScene('${sc}', {}); G.resize(true); 1`);
      await page.sleep(500);
      await page.shot(name + '_' + sc);
    }
  }
};
