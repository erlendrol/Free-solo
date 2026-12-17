'use strict';
// The calendar pictures (560x420 webp) from a real frame: a night on Bakklandet with a troll walking into the light,
// the defenders at work, and the logo.   node luke8/tools/cdp.js luke8/tools/scen_thumb.js <outdir> 800 600 2 0
// writes kalender/img/luke8.webp and luke8-en.webp (the logo is the game's name, so the English one has its own).
const fs = require('fs');
const path = require('path');
const MAP = process.env.THUMB_MAP || 'fort', SEED = +(process.env.THUMB_SEED || 8);
module.exports = async (page, base) => {
  for (const lang of ['no', 'en']) {
    await page.goto(base + 'luke8/?fresh=1&q=high&lang=' + lang, 2200);
    // the helper plays the night until a troll stands in the light near the storehouse, with plenty going on
    const r = await page.eval(`(() => {
      const sim = new G.Sim({ map: '${MAP}', level: 1, seed: ${SEED}, n: 1 }), bot = new G.Bot(sim, 0, 1), M = sim.M;
      let best = null;
      for (let i = 0; i < 60 * 260 && !sim.s.over; i++) {
        bot.tick(G.DT); sim.step(); sim.ev.length = 0;
        if (i % 20 || i < 60 * 60) continue;
        for (const f of sim.s.foes) {
          if (f.k !== 'troll' || !f.lit || f.hp < f.hpMax * 0.5) continue;
          const d = Math.hypot(f.x - M.stab.x, f.y - M.stab.y);
          const near = sim.s.foes.filter((g) => g.lit && Math.hypot(g.x - f.x, g.y - f.y) < 5).length;
          const score = near * 2 + sim.s.towers.length * 0.3 - Math.abs(d - 4.5);
          if (d > 2.5 && d < 7 && (!best || score > best.score)) best = { score, n: sim.s.n, id: f.id };
        }
      }
      return JSON.stringify(best); })()`);
    const best = JSON.parse(r);
    console.log(lang, 'moment', r);
    await page.eval(`(() => {
      const sim = new G.Sim({ map: '${MAP}', level: 1, seed: ${SEED}, n: 1 }), bot = new G.Bot(sim, 0, 1);
      const F = G.fx; G.fx.reset();
      while (sim.s.n < ${best.n} - 90) { bot.tick(G.DT); sim.step(); sim.ev.length = 0; }
      const B = G.BACK; B.sim = sim; B.bot = bot; B.world = new G.World(sim); B.t = 0; B.acc = 0;
      // the last second and a half with its effects (snowballs in the air, sparks)
      B.fit = function () {
        const w = this.world, M = w.M, f = sim.foe(${best.id}) || M.stab;
        w.setArea({ x: 0, y: 0, w: G.W, h: G.H });
        w.zoom = G.clamp((Math.max(G.W / M.cols, G.H / M.rows) / w.z0) * 1.55, 1, w.maxZoom());
        w.z = w.z0 * w.zoom;
        w.cx = (M.stab.x + f.x) / 2; w.cy = (M.stab.y + f.y) / 2 - 1.2;
        w.place(); w.settle();
      };
      B.fit();
      for (let i = 0; i < 90; i++) B.update(G.DT);
      B.fit();
      B.update = function () {};
      const s = G.scene;
      s.update = function () {};
      s.render = function (ctx) {
        const W = G.W, H = G.H, UI = G.ui;
        B.render(ctx);
        const g = ctx.createLinearGradient(0, 0, 0, H * 0.4); g.addColorStop(0, 'rgba(4,8,26,0.7)'); g.addColorStop(1, 'rgba(4,8,26,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.4);
        const size = Math.min(W / (UI.logoRatio() * 1.34), H * 0.15);
        UI.logo(ctx, W * 0.53, H * 0.17, size, 0.4);
      };
      return 1; })()`);
    await page.sleep(700);
    const webp = await page.eval(`(() => { const src = G.canvas; let s = src, w = s.width, h = s.height;
      while (w / 2 >= 560) { const c = document.createElement('canvas'); c.width = w / 2; c.height = h / 2; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, c.width, c.height); s = c; w = c.width; h = c.height; }
      const c = document.createElement('canvas'); c.width = 560; c.height = 420; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, 560, 420);
      return c.toDataURL('image/webp', 0.88); })()`);
    const out = path.resolve(__dirname, '../../kalender/img/luke8' + (lang === 'en' ? '-en' : '') + '.webp');
    fs.writeFileSync(out, Buffer.from(webp.split(',')[1], 'base64'));
    console.log('wrote', out, fs.statSync(out).size, 'bytes');
    await page.shot('thumb_' + lang);
  }
};
