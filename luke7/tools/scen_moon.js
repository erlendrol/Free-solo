'use strict';
// The thing up in the sky: a rocket that reaches it, pictures on the way, and the reward afterwards.
//   node luke7/tools/cdp.js luke7/tools/scen_moon.js <outdir> 1280 690 1 1
module.exports = async (page, base) => {
  await page.goto(base + 'luke7/?fresh=1', 2000);
  await page.eval(`G.setScene('play', { cfg: { theme: 'graakallen', seed: 31, firstTeam: 0, wind: 0, teams: [{ faction: 'nisse', color: 0, ctrl: 'human' }, { faction: 'troll', color: 1, ctrl: 'cpu', level: 1 }] }, mode: 'free' }); 1`);
  for (let i = 0; i < 30; i++) { if (await page.eval('G.scene.m.canAct()')) break; await page.sleep(300); }
  const found = await page.eval(`(() => { const m = G.scene.m, b = m.b, c = b.cur, W = G.WP.rocket; b.team().ammo.rocket = 2;
    for (let a = -Math.PI + 0.2; a < -0.2; a += 0.002) for (const pw of [0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
      const face = Math.cos(a) < 0 ? -1 : 1, hx = c.x + face * 5, hy = c.y - 26 + 7, sp = W.speed * (0.35 + 0.65 * pw);
      const p = { k: 'rocket', x: hx, y: hy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, owner: c.id, drilled: 0, mode: null, x0: hx, y0: hy, R: 7, dir: face, hitChars: [] };
      for (let i = 0; i < 8 * 120; i++) { const r = G.projStep(p, b.T, 0, 1 / 120, b.chars); if (r) { if (r.e === 'moon') return { a, pw }; break; } }
    } return null; })()`);
  console.log('aim', JSON.stringify(found));
  if (!found) return;
  await page.eval(`(() => { const m = G.scene.m; m.setWeapon('rocket'); m.b.wind = 0; return m.doThrow(${found.a}, ${found.pw}); })()`);
  const sh = [0.6, 1.2, 1.8, 2.4, 3.2];
  let last = 0;
  let hitShot = false;
  for (let i = 0; i < 40; i++) {
    console.log(await page.eval("(() => { const m = G.scene.m, b = m.b, v = m.view, p = b.proj[0]; return JSON.stringify({ t: b.phaseT.toFixed(2), ph: b.phase, p: p && [p.x | 0, p.y | 0], cam: [v.cam.x | 0, v.cam.y | 0, v.cam.z.toFixed(2)], moon: G.sky.moonScreen && [G.sky.moonScreen.x | 0, G.sky.moonScreen.y | 0], b2: m.banner2 && m.banner2.text, hit: b.moonHit }); })()"));
    if (i === 6 || i === 9 || i === 12) await page.shot('moon_' + i);
    if (!hitShot && await page.eval('G.scene.m.b.moonHit')) { hitShot = true; await page.sleep(300); await page.shot('moon_hit'); await page.sleep(1200); await page.shot('moon_hit2'); break; }
    await page.sleep(150);
  }
  await page.sleep(2500);
  console.log('after', await page.eval("JSON.stringify({ gold: G.store.get('gold'), banner: G.scene.m.banner && G.scene.m.banner.text, arsenal: G.scene.m.arsenal(0) })"));
};
