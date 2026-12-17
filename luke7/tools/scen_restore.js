'use strict';
// Save and continue, the training ground, every sound: node luke7/tools/cdp.js luke7/tools/scen_restore.js <outdir> 1280 690 1 1
module.exports = async (page, base) => {
  await page.goto(base + 'luke7/?fresh=1', 2000);
  await page.tap(640, 300); // a user gesture: sound may start
  await page.eval(`G.setScene('play', { cfg: { theme: 'munkholmen', seed: 5, firstTeam: 1, teams: [{ faction: 'nisse', color: 0, ctrl: 'human' }, { faction: 'troll', color: 1, ctrl: 'cpu', level: 2 }] }, mode: 'free' }); 1`);
  for (let i = 0; i < 40; i++) { if (await page.eval('G.scene.m.canAct()')) break; await page.sleep(500); }
  const before = await page.eval("JSON.stringify({ turn: G.scene.m.b.turn, cur: G.scene.m.b.cur.id, hp: G.scene.m.b.chars.map((c) => c.hp), wind: G.scene.m.b.wind })");
  console.log('before', before);
  await page.goto(base + 'luke7/', 2500);
  const btn = await page.eval("G.scene.buttons.map((b) => typeof b.label === 'function' ? b.label() : b.label).join(' | ')");
  console.log('title buttons', btn);
  await page.eval('G.scene.buttons[0].action(); 1');
  await page.sleep(1500);
  const after = await page.eval("JSON.stringify({ turn: G.scene.m.b.turn, cur: G.scene.m.b.cur.id, hp: G.scene.m.b.chars.map((c) => c.hp), wind: G.scene.m.b.wind })");
  console.log('after ', after);
  console.log(before === after ? 'RESTORE OK' : 'RESTORE DIFFERS');
  await page.shot('r1_restored');
  // the training ground
  await page.eval("G.setScene('play', { cfg: G.CAMP.cfg(0), mode: 'camp', camp: 0 }); 1");
  await page.sleep(2500);
  await page.shot('r2_practice');
  // knock the targets over by hand (a hit is a hit): a snowball onto each target
  for (let k = 0; k < 5; k++) {
    const ok = await page.eval(`(() => { const m = G.scene.m, b = m.b; if (!m.canAct()) return 'wait ' + b.phase; const t = b.chars.find((c) => !c.dead && b.teams[c.team].ctrl === 'none'); if (!t) return 'none'; const c = b.cur; c.x = t.x - 40; c.y = t.y; c.ground = false; return 'ok'; })()`);
    await page.sleep(400);
    const thr = await page.eval(`(() => { const m = G.scene.m, b = m.b; if (!m.canAct()) return 'wait'; let best = null; const t = b.chars.find((c) => !c.dead && b.teams[c.team].ctrl === 'none'); for (let a = -1.4; a < 0.2; a += 0.02) for (let p = 0.1; p <= 1; p += 0.05) { const g = m.guide('snowball', a, p); const x = g[g.length - 2], y = g[g.length - 1]; const d = Math.hypot(x - t.x, y - t.y + 10); if (!best || d < best.d) best = { a, p, d }; } b.wind = 0; return m.doThrow(best.a, best.p) ? 'threw ' + best.d.toFixed(1) : 'no'; })()`);
    console.log('practice', k, ok, thr);
    for (let i = 0; i < 30; i++) { await page.sleep(400); if (await page.eval('G.scene.m.canAct() || G.scene.state === "result"')) break; }
  }
  await page.sleep(3000);
  console.log('practice state', await page.eval("JSON.stringify({ st: G.scene.state, over: G.scene.m.b.over, res: G.scene.result && { stars: G.scene.result.stars, won: G.scene.result.won } , camp: G.store.get('camp') })"));
  await page.shot('r3_practice_result');
  // every sound once
  const snd = await page.eval(`(() => { G.audio.unlock(); const list = ['select','blip','back','pick','throw','splat','boom','ice','drill','glass','bounce','tick','fuse','launch','roll','avalanche','build','splash','thud','step','ko','bury','crate','pickup','turn','myturn','timeout','warn','storm','moon','gold','win','star','lose']; for (const s of list) G.audio.sfx(s, { k: 1 }); for (const v of ['hey','ouch','hup','noo','yay','hmm','oh']) for (const p of [0.58, 1, 1.38]) G.audio.voice(v, p, 0, 1); G.audio.music(true, 1); return G.audio.ctx ? G.audio.ctx.state : 'no ctx'; })()`);
  console.log('audio', snd);
  await page.sleep(2500);
  console.log('music', await page.eval('JSON.stringify(G.audio.mus)'));
};
