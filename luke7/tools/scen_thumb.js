'use strict';
// The calendar pictures (560x420 webp) from a real frame: a battle on Bakklandet with a snowball in the air and the logo.
//   node luke7/tools/cdp.js luke7/tools/scen_thumb.js <outdir> 800 600 2 0
// writes kalender/img/luke7.webp and luke7-en.webp (the logo is the game's name, so the English one has its own).
const fs = require('fs');
const path = require('path');
module.exports = async (page, base) => {
  for (const lang of ['no', 'en']) {
    await page.goto(base + 'luke7/?fresh=1&q=high&lang=' + lang, 2200);
    await page.eval(`(() => {
      G.setScene('play', { cfg: { theme: 'bakklandet', seed: 4, firstTeam: 0, wind: 0, crates: false, per: 2, teams: [{ faction: 'nisse', color: 0, ctrl: 'human' }, { faction: 'troll', color: 1, ctrl: 'cpu', level: 1 }, { faction: 'snomann', color: 2, ctrl: 'cpu', level: 1 }, { faction: 'pepper', color: 3, ctrl: 'cpu', level: 1 }] }, mode: 'free' });
      const s = G.scene;
      // only the world and the logo: no buttons, no panels
      s.render = function (ctx) {
        const m = this.m, W = G.W, H = G.H, UI = G.ui;
        m.draw(ctx, 1 / 60, false);
        const g = ctx.createLinearGradient(0, 0, 0, H * 0.36); g.addColorStop(0, 'rgba(4,8,24,0.55)'); g.addColorStop(1, 'rgba(4,8,24,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.36);
        const size = Math.min(W / (UI.logoRatio() * 1.12), H * 0.16);
        UI.logo(ctx, W / 2, H * 0.15, size, 0.4);
      };
      return 1; })()`);
    for (let i = 0; i < 30; i++) { if (await page.eval('G.scene.m.canAct()')) break; await page.sleep(200); }
    // the elf throws: find a throw that lands near an enemy, then freeze the moment the ball is halfway
    const r = await page.eval(`(() => { const m = G.scene.m, b = m.b, c = b.cur; b.wind = 0; let best = null;
      const foes = b.chars.filter((o) => o.team !== c.team && !o.dead && Math.abs(o.x - c.x) > 160 && Math.abs(o.x - c.x) < 520);
      for (const t of foes) for (let a = -Math.PI + 0.25; a < -0.25; a += 0.01) for (let p = 0.3; p <= 1; p += 0.02) {
        const gd = m.guide('snowball', a, p); const x = gd[gd.length - 2], y = gd[gd.length - 1];
        const d = Math.hypot(x - t.x, y - (t.y - 12)); if (!best || d < best.d - 0.01 || (Math.abs(d - best.d) < 2 && Math.abs(a + Math.PI / 2) > Math.abs(best.a + Math.PI / 2))) best = { a, p, d, t: t.id, n: gd.length };
      }
      return best; })()`);
    console.log(lang, 'throw', JSON.stringify(r));
    await page.eval(`G.scene.m.doThrow(${r.a}, ${r.p}) && 1`);
    // wait until it is about at the top of its arc
    for (let i = 0; i < 60; i++) { const vy = await page.eval('(G.scene.m.b.proj[0] || {}).vy'); if (vy == null || vy > -20) break; await page.sleep(30); }
    await page.eval(`(() => { const m = G.scene.m, v = m.view, b = m.b, p = b.proj[0], c = b.chars[${0}], t = b.chars[${r.t}];
      // frame the thrower, the ball and the target
      const xs = [b.cur.x, t.x, p ? p.x : b.cur.x], ys = [b.cur.y - 20, t.y - 20, p ? p.y : b.cur.y];
      const x0 = Math.min(...xs) - 90, x1 = Math.max(...xs) + 90, y0 = Math.min(...ys) - 120, y1 = Math.max(...ys) + 70;
      const z = Math.min(G.W / (x1 - x0), G.H / (y1 - y0), 2.2);
      v.free = 99; v.cam.z = v.tgt.z = v.userZ = z; v.cam.x = v.tgt.x = (x0 + x1) / 2; v.cam.y = v.tgt.y = (y0 + y1) / 2 - 30 / z; v.clampCam(v.cam);
      G.paused = true; m.update = function () {}; m.b.update = function () {}; return z; })()`);
    await page.sleep(500);
    const webp = await page.eval(`(() => { const src = G.canvas; let s = src, w = s.width, h = s.height;
      while (w / 2 >= 560) { const c = document.createElement('canvas'); c.width = w / 2; c.height = h / 2; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, c.width, c.height); s = c; w = c.width; h = c.height; }
      const c = document.createElement('canvas'); c.width = 560; c.height = 420; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, 560, 420);
      return c.toDataURL('image/webp', 0.88); })()`);
    const out = path.resolve(__dirname, '../../kalender/img/luke7' + (lang === 'en' ? '-en' : '') + '.webp');
    fs.writeFileSync(out, Buffer.from(webp.split(',')[1], 'base64'));
    console.log('wrote', out, fs.statSync(out).size, 'bytes');
    await page.shot('thumb_' + lang);
  }
};
