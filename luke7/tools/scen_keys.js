'use strict';
// Keyboard and touch buttons in a battle: node luke7/tools/cdp.js luke7/tools/scen_keys.js <outdir> 1280 800 1 0
module.exports = async (page, base) => {
  const st = () => page.eval("(() => { const m = G.scene.m, b = m.b, c = b.cur; return JSON.stringify({ st: G.scene.state, ph: b.phase, x: +c.x.toFixed(1), y: +c.y.toFixed(1), face: c.face, elev: +(c.elev || 0).toFixed(2), w: m.weapon(b.team().i), pw: +(m.power || 0).toFixed(2), pick: !!G.scene.picker, ov: !!m.view.overview || m.view.userZ, air: !c.ground, team: b.team().i, cur: c.id }); })()");
  await page.goto(base + 'luke7/?fresh=1', 2000);
  await page.eval(`G.setScene('play', { cfg: { theme: 'torvet', seed: 12, firstTeam: 0, wind: 0, turnTime: 0, teams: [{ faction: 'nisse', color: 0, ctrl: 'human' }, { faction: 'troll', color: 1, ctrl: 'human' }] }, mode: 'free' }); 1`);
  for (let i = 0; i < 30; i++) { if (await page.eval('G.scene.m.canAct()')) break; await page.sleep(200); }
  console.log('start      ', await st());
  await page.key('ArrowRight', true); await page.sleep(700); await page.key('ArrowRight', false); await page.sleep(300);
  console.log('walk right ', await st());
  await page.key('ArrowLeft', true); await page.sleep(400); await page.key('ArrowLeft', false); await page.sleep(300);
  console.log('walk left  ', await st());
  await page.key('ArrowUp', true); await page.sleep(400); await page.key('ArrowUp', false);
  console.log('aim up     ', await st());
  await page.press('Tab'); console.log('tab        ', await st());
  await page.press('KeyE'); console.log('E          ', await st());
  await page.press('KeyQ'); await page.press('KeyQ'); console.log('Q Q        ', await st());
  await page.press('Digit3'); console.log('3          ', await st());
  await page.press('Digit1'); console.log('1          ', await st());
  await page.press('KeyX'); console.log('X picker   ', await st());
  await page.press('Escape'); console.log('Esc        ', await st());
  await page.press('KeyO'); await page.sleep(500); console.log('O overview ', await st()); await page.shot('k_overview');
  await page.press('KeyO'); await page.sleep(300);
  await page.press('Enter'); await page.sleep(150); console.log('jump       ', await st()); await page.sleep(1200);
  await page.press('Backspace'); await page.sleep(250); console.log('backflip   ', await st()); await page.shot('k_flip'); await page.sleep(1500);
  console.log('landed     ', await st());
  await page.press('Escape'); await page.sleep(200); console.log('pause      ', await st());
  await page.press('Escape'); await page.sleep(200); console.log('resume     ', await st());
  await page.key('Space', true); await page.sleep(800); console.log('charging   ', await st()); await page.shot('k_charge');
  await page.key('Space', false); await page.sleep(200); console.log('thrown     ', await st());
  for (let i = 0; i < 40; i++) { if (await page.eval('G.scene.m.canAct()')) break; await page.sleep(250); }
  console.log('next turn  ', await st());
  // the touch buttons: hold the right arrow, then the jump button for a back flip
  const hud = JSON.parse(await page.eval('JSON.stringify(G.scene.hud)'));
  const ctr = (r) => [r.x + r.w / 2, r.y + r.h / 2];
  const [rx, ry] = ctr(hud.right);
  await page.drag([[rx, ry], [rx + 1, ry]], 700, true); await page.release(rx + 1, ry); await page.sleep(300);
  console.log('touch walk ', await st());
  const [jx, jy] = ctr(hud.jump);
  await page.eval("(() => { const b = G.scene.m.b; b._ev = []; const e0 = b.emit; b.emit = function (e) { this._ev.push(e.e + (e.e === 'jump' ? ':' + this.cur.vy + ',' + this.cur.vx : '')); return e0.call(this, e); }; const c = b.cur, T = b.T; let free = 0; for (let y = Math.round(c.y) - 30; y > c.y - 140 && !T.box(Math.round(c.x) - 4, y, Math.round(c.x) + 4, y); y--) free++; return free; })()").then((f) => console.log('headroom above', f));
  await page.drag([[jx, jy], [jx, jy + 1]], 450, true); await page.release(jx, jy + 1); await page.sleep(120);
  console.log('touch flip ', await st(), await page.eval('JSON.stringify(G.scene.m.b._ev)'));
  await page.sleep(1500);
  const [wx, wy] = ctr(hud.weapon);
  await page.tap(wx, wy); await page.sleep(300); console.log('touch pick ', await st()); await page.shot('k_picker');
};
