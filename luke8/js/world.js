'use strict';
/* WORLD — the night as the eye sees it. A map is painted once into a picture (snow, ice, the roads, houses, trees,
   landmarks; with a forest round the edge) at the size it is shown; on top of it, every frame: the defenders, the
   creatures, the nisses and what they throw (sorted so what stands lower on the screen covers what stands higher),
   then the darkness: a small picture of the night with a soft hole cut for every light, stretched over the map.
   What stands in the dark only shows its eyes. Then warm glows, the dawn, and the snow falling.
   Camera: the map fits the area the game gives it; it can be zoomed (pinch, wheel) and moved when zoomed. */
(function () {
  const G = window.G, A = G.art, P = A.P, TAU = Math.PI * 2;
  const MG = 2;   // tiles of forest painted round the map
  const DR = 8;   // pixels per tile in the picture of the darkness
  const BIG = { giant: 1, lussi: 1 };
  // the figures are drawn a little larger than their pictures' boxes, so they read well on a map of 24 x 15 tiles
  const TS = 1.2, FS = 1.35, HS = 1.3;
  const EYES = {
    tusse: [[0.02, -0.3], [0.08, -0.31]], bukk: [[-0.01, -0.53], [0.06, -0.53]], troll: [[-0.01, -0.66], [0.08, -0.66]],
    nokk: [[0.15, -0.29], [0.11, -0.3]], draug: [[-0.03, -0.56], [0.04, -0.56]],
  };
  const LIGHTCOL = { lamp: 'rgba(255,176,90,0.5)', stab: 'rgba(255,170,90,0.55)', window: 'rgba(255,166,80,0.42)', lantern: 'rgba(255,180,96,0.5)', fire: 'rgba(255,120,40,0.6)', hero: 'rgba(255,200,130,0.42)', boom: 'rgba(255,120,220,0.6)', sun: 'rgba(255,240,190,0.7)', tower: 'rgba(255,200,140,0.3)' };

  class World {
    constructor(sim) {
      this.sim = sim; this.M = sim.M;
      this.zoom = 1; this.cx = this.M.cols / 2; this.cy = this.M.rows / 2;
      this.area = { x: 0, y: 0, w: G.W, h: G.H };
      this.z = 32; this.z0 = 32; this.ox = 0; this.oy = 0; this.sq = 32;
      this.st = null; this.stS = 0;
      [this.dk, this.dkx] = G.makeCanvas((this.M.cols + 2 * MG) * DR, (this.M.rows + 2 * MG) * DR);
      this.flakes = []; this.time = 0; this.pinching = false;
      this.P = (x, y) => [this.ox + x * this.z, this.oy + y * this.z];
      this.sel = null;
      this.myHero = 0;
      this.colors = ['#d1262f', '#2b6fd1', '#2f9a4a', '#c88a12'];
      this.dawnK = 1;
      this.fx = true;   // false: a preview, without the shared effects
      this.routes();
    }
    // ---------- camera ----------
    setArea(r) { this.area = r; this.fit(); }
    fit() {
      const r = this.area, M = this.M;
      this.z0 = Math.max(4, Math.min(r.w / M.cols, r.h / M.rows));
      this.zoom = G.clamp(this.zoom, 1, this.maxZoom());
      this.place();
      this.settle();
    }
    maxZoom() { return Math.max(1.2, Math.min(3.5, 70 / this.z0)); }
    place() {
      const r = this.area, M = this.M, z = (this.z = this.z0 * this.zoom);
      const vw = r.w / z, vh = r.h / z;
      this.cx = vw >= M.cols ? M.cols / 2 : G.clamp(this.cx, vw / 2 - 0.4, M.cols - vw / 2 + 0.4);
      this.cy = vh >= M.rows ? M.rows / 2 : G.clamp(this.cy, vh / 2 - 0.4, M.rows - vh / 2 + 0.4);
      this.ox = r.x + r.w / 2 - this.cx * z;
      this.oy = r.y + r.h / 2 - this.cy * z;
    }
    // the size the pictures are painted at (only changes when the zoom has come to rest)
    settle() {
      this.sq = Math.max(8, Math.round(this.z / 3) * 3);
      const want = Math.min(80, Math.max(24, Math.ceil(this.z * G.rs)));
      if (!this.st || want > this.stS * 1.2 || want < this.stS * 0.6) { this.stS = want; this.st = null; }
    }
    zoomAt(sx, sy, k) {
      const [tx, ty] = this.toTile(sx, sy);
      this.zoom = G.clamp(this.zoom * k, 1, this.maxZoom());
      this.z = this.z0 * this.zoom;
      // keep the point under the finger where it was
      this.cx = tx - (sx - this.area.x - this.area.w / 2) / this.z;
      this.cy = ty - (sy - this.area.y - this.area.h / 2) / this.z;
      this.place();
    }
    pan(dx, dy) { this.cx -= dx / this.z; this.cy -= dy / this.z; this.place(); }
    toTile(sx, sy) { return [(sx - this.ox) / this.z, (sy - this.oy) / this.z]; }
    inMap(sx, sy) { const [x, y] = this.toTile(sx, sy); return x >= 0 && y >= 0 && x < this.M.cols && y < this.M.rows; }
    // look at a spot (e.g. the hero) when zoomed in
    lookAt(x, y) { this.cx = x; this.cy = y; this.place(); }

    // ---------- the roads as the creatures see them (for the arrows) ----------
    routes() {
      const M = this.M;
      this.marks = M.roads.map((r) => {
        const pts = [];
        for (let d = 0.2; d < r.len - 0.3; d += 0.9) pts.push(G.roadPos(r, d, 0, {}));
        let entry = null;
        for (let d = 0; d < r.len; d += 0.1) { const q = G.roadPos(r, d, 0, {}); if (q.x > 0.3 && q.y > 0.3 && q.x < M.cols - 0.3 && q.y < M.rows - 0.3) { entry = q; break; } }
        return { pts, entry, water: r.water };
      });
    }

    // ---------- the map picture ----------
    buildStatic() {
      const M = this.M, D = M.def, S = this.stS;
      const W = (M.cols + 2 * MG) * S, H = (M.rows + 2 * MG) * S;
      const [c, x] = G.makeCanvas(W, H);
      x.translate(MG * S, MG * S);
      const rnd = G.RNG(D.seed * 7 + 3);
      // the snow
      const g = x.createLinearGradient(0, -MG * S, 0, (M.rows + MG) * S);
      g.addColorStop(0, '#e9f0fa'); g.addColorStop(1, '#d6e1f1');
      x.fillStyle = g; x.fillRect(-MG * S, -MG * S, W, H);
      for (let i = 0; i < 300; i++) {
        const px = (rnd() * (M.cols + 2 * MG) - MG) * S, py = (rnd() * (M.rows + 2 * MG) - MG) * S, rx = (0.4 + rnd() * 1.4) * S;
        P.ell(x, px, py, rx, rx * 0.32, rnd() < 0.55 ? 'rgba(255,255,255,0.45)' : 'rgba(160,180,220,0.13)');
      }
      for (let i = 0; i < 500; i++) P.circ(x, (rnd() * (M.cols + 2 * MG) - MG) * S, (rnd() * (M.rows + 2 * MG) - MG) * S, S * 0.012, 'rgba(255,255,255,0.9)');
      // water: the fjord is open sea, everything else is ice
      for (const poly of D.water || []) {
        x.save();
        x.beginPath(); poly.forEach(([px, py], i) => (i ? x.lineTo(px * S, py * S) : x.moveTo(px * S, py * S))); x.closePath();
        const sea = D.id === 'fjord';
        if (sea) {
          const sg = x.createLinearGradient(0, -MG * S, 0, 5 * S); sg.addColorStop(0, '#132a46'); sg.addColorStop(1, '#22476c');
          x.fillStyle = sg; x.fill();
          x.clip();
          for (let i = 0; i < 70; i++) { const wx = (rnd() * 28 - 2) * S, wy = (rnd() * 6.5 - 2) * S, ww = (0.2 + rnd() * 0.4) * S; x.beginPath(); x.moveTo(wx - ww, wy); x.quadraticCurveTo(wx, wy - ww * 0.3, wx + ww, wy); x.strokeStyle = 'rgba(150,200,240,0.28)'; x.lineWidth = S * 0.03; x.stroke(); }
        } else {
          x.fillStyle = '#9fbcd9'; x.fill();
          x.clip();
          for (let i = 0; i < 40; i++) P.ell(x, (rnd() * 26 - 1) * S, (rnd() * 17 - 1) * S, (0.5 + rnd()) * S, (0.2 + rnd() * 0.3) * S, 'rgba(210,228,245,0.45)');
          x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = Math.max(1, S * 0.02);
          for (let i = 0; i < 60; i++) { let cx = (rnd() * 26 - 1) * S, cy = (rnd() * 17 - 1) * S; x.beginPath(); x.moveTo(cx, cy); for (let k = 0; k < 3; k++) { cx += (rnd() - 0.5) * S * 0.9; cy += (rnd() - 0.5) * S * 0.6; x.lineTo(cx, cy); } x.stroke(); }
        }
        x.restore();
        x.beginPath(); poly.forEach(([px, py], i) => (i ? x.lineTo(px * S, py * S) : x.moveTo(px * S, py * S))); x.closePath();
        x.strokeStyle = sea ? 'rgba(245,250,255,0.95)' : '#f2f7fd'; x.lineWidth = S * (sea ? 0.2 : 0.14); x.lineJoin = 'round'; x.stroke();
        x.strokeStyle = 'rgba(70,100,140,0.45)'; x.lineWidth = S * 0.04; x.stroke();
      }
      const ext = (r) => { const p = r.pts.slice(), a = p[0], b = p[1], dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; p[0] = [a[0] + (dx / l) * 2.5, a[1] + (dy / l) * 2.5]; return p; };
      const stroke = (pts, w, col) => { x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px * S, py * S) : x.moveTo(px * S, py * S))); x.lineWidth = w * S; x.strokeStyle = col; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); };
      // the nix's way: a channel of open water in the ice
      for (const r of M.roads) if (r.water) { const p = ext(r); stroke(p, 0.95, 'rgba(235,244,252,0.8)'); stroke(p, 0.72, '#1a3654'); stroke(p, 0.42, '#0f2640'); }
      // the trodden roads
      for (const r of M.roads) {
        if (r.water) continue;
        const p = ext(r);
        stroke(p, 1.4, 'rgba(120,140,185,0.2)'); stroke(p, 1.2, '#cdd7e8'); stroke(p, 0.98, '#c0cbe0');
        const er = G.makeRoad(p);
        for (const side of [-0.22, 0.22]) {
          const q = [];
          for (let d = 0; d <= er.len; d += 0.25) { const o = G.roadPos(er, d, side, {}); q.push([o.x, o.y]); }
          stroke(q, 0.07, 'rgba(150,165,200,0.55)');
        }
        for (let d = 0; d < r.len; d += 0.33) { const o = G.roadPos(r, d, (Math.floor(d * 3) % 2 ? 0.12 : -0.12) + (rnd() - 0.5) * 0.3, {}); P.ell(x, o.x * S, o.y * S, S * 0.045, S * 0.03, 'rgba(130,148,185,0.35)'); }
      }
      // bridges
      for (const b of D.bridges || []) {
        const [bx, by, bw, bh] = b.map((v) => v * S);
        x.fillStyle = '#7a5434'; x.fillRect(bx, by, bw, bh);
        x.strokeStyle = 'rgba(40,25,15,0.5)'; x.lineWidth = Math.max(1, S * 0.03);
        for (let px = bx + S * 0.18; px < bx + bw; px += S * 0.2) { x.beginPath(); x.moveTo(px, by); x.lineTo(px, by + bh); x.stroke(); }
        x.fillStyle = 'rgba(240,246,255,0.75)'; x.fillRect(bx, by + bh * 0.3, bw, bh * 0.4);
        for (const ry of [by, by + bh]) { P.rect(x, bx, ry - S * 0.06, bw, S * 0.1, '#4a3020'); P.rect(x, bx, ry - S * 0.08, bw, S * 0.04, '#f2f7fd'); for (let px = bx; px <= bx + bw; px += S * 0.8) P.rect(x, px - S * 0.04, ry - S * 0.22, S * 0.08, S * 0.2, '#4a3020'); }
      }
      // ground-level landmarks
      for (const m of D.marks || []) {
        if (m.kind === 'fort') { x.save(); x.translate(m.x * S, m.y * S); A.fort(x, S, m.r); x.restore(); }
        if (m.kind === 'island') { x.save(); x.translate(m.x * S, (m.y + 0.2) * S); A.island(x, S, m.r); x.restore(); }
      }
      // everything that stands up, back to front
      const obj = [];
      for (const [i, h] of (D.houses || []).entries()) obj.push({ y: h[1] + h[3], f: () => { x.save(); x.translate(h[0] * S, h[1] * S); A.house(x, S, h[2], h[3], h[4], i); x.restore(); } });
      for (let j = 0; j < M.rows; j++) for (let i = 0; i < M.cols; i++) {
        if (M.cell(i, j) !== G.CELL.TREE) continue;
        const k = G.hash2(i, j, D.seed), tx = i + 0.5 + (k - 0.5) * 0.3, ty = j + 0.85 + (G.hash2(j, i, D.seed) - 0.5) * 0.2;
        obj.push({ y: ty, f: () => { x.save(); x.translate(tx * S, ty * S); A.tree(x, S, k * 0.8); x.restore(); } });
      }
      // the forest round the map (not on the roads in or on the water)
      const extRoads = M.roads.map((r) => G.makeRoad(ext(r)));
      for (let j = -MG; j < M.rows + MG; j++) for (let i = -MG; i < M.cols + MG; i++) {
        if (i >= 0 && j >= 0 && i < M.cols && j < M.rows) continue;
        const cx = i + 0.5, cy = j + 0.5;
        if (G.hash2(i + 50, j + 50, D.seed) > 0.6) continue;
        let near = 9;
        for (const r of extRoads) near = Math.min(near, G.roadDist(r, cx, cy));
        if (near < 1.4) continue;
        if ((D.water || []).some((p) => G.inPoly(cx, cy, p))) continue;
        const k = G.hash2(i, j, D.seed + 1), ty = j + 0.85;
        obj.push({ y: ty, f: () => { x.save(); x.translate((cx + (k - 0.5) * 0.3) * S, ty * S); A.tree(x, S, 0.4 + k * 0.6); x.restore(); } });
      }
      for (const l of D.lamps || []) obj.push({ y: l[1], f: () => { x.save(); x.translate(l[0] * S, l[1] * S); A.lamp(x, S); x.restore(); } });
      for (const gv of D.graves || []) obj.push({ y: gv[1], f: () => { x.save(); x.translate(gv[0] * S, (gv[1] + 0.2) * S); A.grave(x, S); x.restore(); } });
      obj.push({ y: M.stab.y + 0.85, f: () => { x.save(); x.translate(M.stab.x * S, (M.stab.y + 0.85) * S); A.stab(x, S); x.restore(); } });
      for (const m of D.marks || []) {
        if (m.kind === 'fort') { const b = m.block[0]; obj.push({ y: b[1] + b[3], f: () => { x.save(); x.translate((b[0] + b[2] / 2) * S, (b[1] + b[3]) * S); A.keep(x, S); x.restore(); } }); }
        if (m.kind === 'cathedral') obj.push({ y: 4.6, f: () => { x.save(); x.translate(m.x * S, 4.55 * S); A.cathedral(x, S); x.restore(); } });
        if (m.kind === 'statue') obj.push({ y: m.y + 0.5, f: () => { x.save(); x.translate(m.x * S, (m.y + 0.5) * S); A.column(x, S); x.restore(); } });
      }
      obj.sort((a, b) => a.y - b.y);
      for (const o of obj) o.f();
      this.st = c;
    }

    // ---------- the darkness ----------
    darkness() {
      const s = this.sim.s, D = this.M.def;
      const base = 0.87 - 0.67 * Math.min(1, D.moon);
      let k = 1;
      if (s.sunrise >= 0) k = 0;
      else if (s.dawn >= 0) k = G.clamp((s.dawn - 9) / Math.max(10, s.dawnT * 0.6), 0, 1);
      this.dawnK = G.damp(this.dawnK, k, 2.5, 1 / 60);
      return base * this.dawnK + 0.04 * (1 - this.dawnK);
    }
    // every light this frame: [x, y, r, intensity, colour kind]
    lightList() {
      const s = this.sim.s, M = this.M, out = [], t = this.time;
      for (const l of M.lights) out.push([l.x, l.y, l.r, 1, l.kind]);
      for (const tw of s.towers) {
        const d = G.TOWERS[tw.type].lv[tw.lv];
        if (!d.light || tw.snuff > 0) continue;
        const fl = tw.type === 'fire' ? 0.92 + 0.08 * Math.sin(t * 9 + tw.id) : tw.type === 'lantern' ? 0.95 + 0.05 * Math.sin(t * 7 + tw.id * 3) : 1;
        out.push([tw.x, tw.y, d.light * fl, 1, tw.type === 'fire' ? 'fire' : tw.type === 'lantern' ? 'lantern' : 'tower']);
      }
      for (const h of s.heroes) if (h.dead <= 0) out.push([h.x, h.y, G.HERO.light, 1, 'hero']);
      for (const f of s.flashes) out.push([f.x, f.y, f.r * Math.min(1, f.t * 3), Math.min(1, f.t * 2), f.k]);
      return out;
    }

    // ---------- one frame ----------
    update(dt) {
      this.time += dt;
      const q = G.q().snow, A2 = this.area, want = Math.round(70 * q * Math.min(2, (A2.w * A2.h) / 6e5));
      while (this.flakes.length < want) this.flakes.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.6, v: 0.03 + Math.random() * 0.05, p: Math.random() * 6 });
      if (this.flakes.length > want) this.flakes.length = want;
      for (const f of this.flakes) { f.y += f.v * dt * (0.6 + f.s * 0.3); f.x += Math.sin(this.time * 0.7 + f.p) * 0.006 * dt; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); } }
    }
    draw(ctx) {
      const s = this.sim.s, M = this.M, z = this.z, t = this.time;
      if (!this.st) this.buildStatic();
      let sx = 0, sy = 0;
      if (G.fx.shake && this.fx) { sx = (Math.random() - 0.5) * G.fx.shake * z; sy = (Math.random() - 0.5) * G.fx.shake * z; this.ox += sx; this.oy += sy; }
      const W = (M.cols + 2 * MG) * z, H = (M.rows + 2 * MG) * z, X0 = this.ox - MG * z, Y0 = this.oy - MG * z;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.st, X0, Y0, W, H);
      this.drawRoutes(ctx);
      this.drawSelection(ctx, false);
      if (this.fx) G.fx.drawGround(ctx, this);
      // standing things, back to front
      const items = [];
      for (const tw of s.towers) items.push([tw.y + 0.32, 0, tw]);
      for (const f of s.foes) items.push([f.y + 0.15 + (f.air ? 0.6 : 0), 1, f]);
      s.heroes.forEach((h, p) => items.push([h.y + 0.1, 2, h, p]));
      for (const st of s.statues) items.push([st.y + 0.15, 3, st]);
      items.sort((a, b) => a[0] - b[0]);
      for (const it of items) {
        if (it[1] === 0) this.drawTower(ctx, it[2]);
        else if (it[1] === 1) this.drawFoe(ctx, it[2]);
        else if (it[1] === 2) this.drawHero(ctx, it[2], it[3]);
        else this.drawStatue(ctx, it[2]);
      }
      this.drawShots(ctx);
      if (this.fx) G.fx.draw(ctx, this);
      // the night
      const dark = this.darkness(), L = this.lightList();
      const dx = this.dkx, DW = this.dk.width, DH = this.dk.height;
      dx.globalCompositeOperation = 'copy';
      dx.fillStyle = `rgba(4,8,30,${dark.toFixed(3)})`; dx.fillRect(0, 0, DW, DH);
      dx.globalCompositeOperation = 'destination-out';
      const blob = A.blob();
      for (const [lx, ly, lr, a] of L) { const r = lr * 1.22 * DR; dx.globalAlpha = a; dx.drawImage(blob, (lx + MG) * DR - r, (ly + MG) * DR - r, r * 2, r * 2); }
      dx.globalAlpha = 1; dx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.dk, X0, Y0, W, H);
      // warm glows
      ctx.globalCompositeOperation = 'lighter';
      const glow = Math.max(0.25, dark);
      for (const [lx, ly, lr, a, kind] of L) {
        const col = LIGHTCOL[kind] || LIGHTCOL.tower, [px, py] = this.P(lx, ly), r = lr * z * (kind === 'window' ? 0.9 : 0.75);
        ctx.globalAlpha = a * glow * (kind === 'tower' ? 0.4 : 0.62);
        ctx.drawImage(A.glow(col), px - r, py - r * 0.75, r * 2, r * 1.5);
        if (kind === 'lamp') { const hr = z * 0.5; ctx.drawImage(A.glow('rgba(255,236,180,0.9)'), px - hr, py - z * 1.1 - hr, hr * 2, hr * 2); }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      this.drawEyes(ctx, dark);
      this.drawBars(ctx);
      if (this.fx) G.fx.drawBeams(ctx, this);
      this.drawSelection(ctx, true);
      if (this.fx) G.fx.drawWords(ctx, this);
      this.drawDawn(ctx);
      if (sx || sy) { this.ox -= sx; this.oy -= sy; }
    }
    drawSnow(ctx) {
      const r = this.area;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const f of this.flakes) { const d = f.s * G.u; ctx.fillRect(r.x + f.x * r.w, r.y + f.y * r.h, d, d); }
    }
    drawDawn(ctx) {
      const s = this.sim.s, r = this.area;
      if (s.dawn < 0 && s.sunrise < 0) return;
      const k = s.sunrise >= 0 ? 1 : 1 - this.dawnK;
      if (k <= 0.01) return;
      const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w * 0.3, r.y + r.h);
      g.addColorStop(0, `rgba(255,170,140,${0.16 * k})`); g.addColorStop(1, `rgba(255,220,170,${0.06 * k})`);
      ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
      if (s.sunrise >= 0) {
        // the first sunbeam sweeps over the map
        const p = Math.min(1, s.sunrise / 2.2), bx = r.x - r.w * 0.3 + p * r.w * 1.6;
        ctx.globalCompositeOperation = 'lighter';
        const b = ctx.createLinearGradient(bx - r.w * 0.25, 0, bx + r.w * 0.25, 0);
        b.addColorStop(0, 'rgba(255,200,120,0)'); b.addColorStop(0.5, `rgba(255,214,150,${0.35 * (1 - p * 0.6)})`); b.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = b; ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // where the roads go (stronger before the night starts) and where the next creatures come from
    drawRoutes(ctx) {
      const s = this.sim.s, z = this.z, t = this.time;
      const a = s.started ? 0.16 : 0.5;
      ctx.fillStyle = `rgba(90,110,170,${a})`;
      for (const m of this.marks) {
        const off = (t * 1.2) % 0.9;
        for (let i = 0; i < m.pts.length; i++) {
          const q = m.pts[i];
          const [px, py] = this.P(q.x + q.ux * off, q.y + q.uy * off), w = z * 0.13;
          ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(q.uy, q.ux));
          ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(-w * 0.6, -w * 0.9); ctx.lineTo(-w * 0.2, 0); ctx.lineTo(-w * 0.6, w * 0.9); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
      // the doors the next wave comes in by
      const next = this.nextRoads();
      this.marks.forEach((m, i) => {
        if (!m.entry || !next.has(i)) return;
        const [px, py] = this.P(m.entry.x, m.entry.y), pulse = 0.6 + 0.4 * Math.sin(t * 5);
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#ff6a5a'; ctx.lineWidth = Math.max(2, z * 0.07);
        ctx.beginPath(); ctx.arc(px, py, z * 0.45, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      });
    }
    nextRoads() {
      const sim = this.sim, s = sim.s, set = new Set();
      if (s.wi < sim.waveCount() && s.dawn < 0) for (const g of sim.wave(s.wi).g) if (!G.FOES[g.kind].fly) set.add(Math.min(g.p, this.M.roads.length - 1));
      return set;
    }

    // ---------- sprites ----------
    spr(key, w, h, ax, ay, draw) { return A.sprite(key, this.sq, w, h, ax, ay, draw); }
    put(ctx, e, x, y, flip, alpha, sc) {
      const k = (this.z / this.sq) * (sc || 1), [px, py] = this.P(x, y);
      if (alpha != null && alpha < 1) ctx.globalAlpha = alpha;
      if (flip) { ctx.save(); ctx.translate(px, py); ctx.scale(-1, 1); ctx.drawImage(e.c, -e.ox * k, -e.oy * k, e.w * k, e.h * k); ctx.restore(); }
      else ctx.drawImage(e.c, px - e.ox * k, py - e.oy * k, e.w * k, e.h * k);
      if (alpha != null && alpha < 1) ctx.globalAlpha = 1;
    }
    drawTower(ctx, tw) {
      const t = this.time, type = tw.type, lv = tw.lv;
      let key, st = {}, tt = 0;
      const f4 = Math.floor((t * 8 + tw.id) % 4);
      switch (type) {
        case 'lantern': key = tw.snuff > 0 ? 'off' : 'f' + f4; st.snuff = tw.snuff; tt = f4 * 0.37; st.seed = 0; break;
        case 'snow': { const th = tw.act > 0 ? Math.min(2, Math.floor((0.25 - tw.act) / 0.084)) : -1; key = (th >= 0 ? 'T' + th : 'I') + (tw.id % 2); st.act = th >= 0 ? 0.25 - th * 0.084 - 0.01 : 0; st.twin = tw.id % 2; break; }
        case 'pot': key = 'f' + f4; tt = f4 * 0.15; break;
        case 'smithy': key = 'f' + f4 + (tw.act > 0.1 ? 'H' : ''); tt = f4 * 0.2; st.act = tw.act > 0.1 ? 0.22 : 0; break;
        case 'bell': { const sw = tw.act > 0 ? Math.round(Math.sin(t * 20) * tw.act * 3) : 0; key = 's' + sw; st.act = sw ? 1 : 0; tt = sw ? Math.asin(G.clamp(sw / 3 / 0.5, -1, 1)) / 20 : 0; break; }
        case 'fire': { const f6 = Math.floor((t * 10 + tw.id) % 6); key = tw.snuff > 0 ? 'off' : 'f' + f6; st.snuff = tw.snuff; tt = f6 * 0.19; break; }
        case 'rocket': key = tw.act > 0.15 ? 'F' : 'R'; st.act = tw.act > 0.15 ? 0.2 : 0; break;
        default: key = '';
      }
      const e = this.spr('tw|' + type + '|' + lv + '|' + key, 1.9, 3, 0.95, 2.6, (c, s) => A.tower(c, s, type, lv, tt, st));
      this.put(ctx, e, tw.x, tw.y + 0.32, type === 'snow' && tw.aim < 0 && lv < 2, null, TS);
      // level pips
      if (lv > 0) { const [px, py] = this.P(tw.x, tw.y + 0.5); for (let i = 0; i < lv; i++) P.circ(ctx, px + (i - (lv - 1) / 2) * this.z * 0.14, py, Math.max(1.5, this.z * 0.045), lv === 2 ? '#ffd34a' : '#ffffff'); }
      // a chilled defender shivers: frost on it
      if (tw.chill) { const [px, py] = this.P(tw.x, tw.y - 0.1); ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 6); P.circ(ctx, px, py, this.z * 0.35, 'rgba(180,240,220,0.25)'); ctx.globalAlpha = 1; }
    }
    drawFoe(ctx, f) {
      const k = f.k, big = BIG[k], fr = Math.floor(f.d * 2.6) % 8, heads = k === 'giant' ? f.heads : 0;
      const box = big ? [3.4, 3.6, 1.7, 3.1] : [1.9, 2, 0.95, 1.55];
      const e = this.spr('foe|' + k + '|' + fr + '|' + heads, box[0], box[1], box[2], box[3], (c, s) => A.foe(c, s, k, fr / 8, fr * 0.13, { heads }));
      const flip = f.ux < -0.01;
      this.put(ctx, e, f.x, f.y + 0.15, flip, null, FS);
      if (f.hit > 0 && f.lit) { ctx.globalCompositeOperation = 'lighter'; this.put(ctx, e, f.x, f.y + 0.15, flip, f.hit * 3, FS); ctx.globalCompositeOperation = 'source-over'; }
    }
    drawStatue(ctx, st) { const e = this.spr('statue|' + st.k, 3.4, 3.6, 1.7, 3.1, (c, s) => A.statue(c, s, st.k)); this.put(ctx, e, st.x, st.y + 0.15, st.face < 0, null, FS); }
    drawHero(ctx, h, p) {
      const z = this.z;
      if (h.dead > 0) {
        const [px, py] = this.P(h.x, h.y);
        P.ell(ctx, px, py, z * 0.28, z * 0.13, '#f4f8ff');
        ctx.save(); ctx.translate(px, py - z * 0.08); ctx.rotate(-0.5);
        ctx.beginPath(); ctx.moveTo(-z * 0.12, 0); ctx.quadraticCurveTo(-z * 0.05, -z * 0.25, -z * 0.2, -z * 0.3); ctx.quadraticCurveTo(z * 0.02, -z * 0.2, z * 0.12, 0); ctx.closePath(); ctx.fillStyle = this.colors[p]; ctx.fill();
        ctx.restore();
        G.ui.text(ctx, Math.ceil(h.dead) + '', px, py - z * 0.5, { size: Math.max(11, z * 0.3), weight: 900, align: 'center', color: '#ffe6a8' });
        return;
      }
      const moving = Math.abs(h.tx - h.x) + Math.abs(h.ty - h.y) > 0.03;
      const fr = moving ? Math.floor(h.walk * 5) % 6 : 0, th = h.cd > 0.45 ? 1 : 0;
      if (this.sel && this.sel.hero && p === this.myHero) {
        const [px, py] = this.P(h.x, h.y + 0.05);
        ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = Math.max(2, z * 0.05); ctx.globalAlpha = 0.7 + 0.3 * Math.sin(this.time * 6);
        ctx.beginPath(); ctx.ellipse(px, py, z * 0.38 * HS, z * 0.2 * HS, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      }
      const e = this.spr('hero|' + p + '|' + fr + '|' + th, 1.4, 1.9, 0.7, 1.55, (c, s) => A.hero(c, s, { walk: fr / 5 / 7 * TAU, x: 0, y: 0, tx: moving ? 1 : 0, ty: 0, face: 1, cd: th ? 0.5 : 0 }, 0.3, this.colors[p]));
      this.put(ctx, e, h.x, h.y + 0.1, h.face < 0, null, HS);
      if (moving && p === this.myHero) { const [qx, qy] = this.P(h.tx, h.ty); P.line(ctx, qx, qy, qx, qy - z * 0.4, '#5a3a24', Math.max(1.5, z * 0.035)); A.P.poly(ctx, [[qx, qy - z * 0.4], [qx + z * 0.25, qy - z * 0.32], [qx, qy - z * 0.24]], this.colors[p]); }
    }
    drawShots(ctx) {
      const s = this.sim.s, z = this.z, t = this.time;
      for (const b of s.shots) {
        const tot = Math.hypot(b.tx - b.x0, b.ty - b.y0) || 1, done = Math.hypot(b.x - b.x0, b.y - b.y0), pr = G.clamp(done / tot, 0, 1);
        const arc = 4 * pr * (1 - pr) * (0.25 + 0.12 * tot) * (b.k === 'rocket' ? 0.6 : 1);
        const [px, py] = this.P(b.x, b.y - arc);
        if (b.k === 'snow' || b.k === 'hero') { P.circ(ctx, px, py, Math.max(2, z * 0.075), '#ffffff'); P.circ(ctx, px - z * 0.02, py - z * 0.02, Math.max(1, z * 0.03), '#e8f2ff'); }
        else if (b.k === 'shoe') {
          ctx.save(); ctx.translate(px, py); ctx.rotate(b.age * 16);
          ctx.beginPath(); ctx.arc(0, 0, z * 0.1, 0.3, Math.PI - 0.3, true); ctx.strokeStyle = '#d8dde8'; ctx.lineWidth = Math.max(2, z * 0.05); ctx.stroke();
          ctx.restore();
        } else if (b.k === 'rocket') {
          const ang = Math.atan2(b.ty - b.y, b.tx - b.x) - (1 - 2 * pr) * 0.6;
          ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
          P.rect(ctx, -z * 0.18, -z * 0.035, z * 0.24, z * 0.07, '#ff4f6a'); A.P.poly(ctx, [[z * 0.06, -z * 0.04], [z * 0.14, 0], [z * 0.06, z * 0.04]], '#ffffff');
          ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(A.glow('rgba(255,200,90,0.9)'), -z * 0.42, -z * 0.12, z * 0.28, z * 0.24); ctx.globalCompositeOperation = 'source-over';
          ctx.restore();
          if (Math.random() < 0.6) G.fx.add({ x: b.x, y: b.y - arc, h: 0, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, vh: 0, life: 0.35, s: 0.04, c: Math.random() < 0.5 ? '#ffd36a' : '#ff8a4a', g: 0, drag: 2, glow: true });
        }
      }
    }
    // eyes in the dark (the hulder has none: you do not see her at all)
    drawEyes(ctx, dark) {
      if (dark < 0.3) return;
      const s = this.sim.s, z = this.z, t = this.time;
      ctx.globalCompositeOperation = 'lighter';
      for (const f of s.foes) {
        if (f.lit) continue;
        const k = f.k;
        let pairs;
        if (k === 'giant') { const hx = [-0.16, 0.02, 0.2].slice(0, Math.max(1, f.heads)); pairs = hx.map((x) => [[(x - 0.01) * 1.6, -1.06], [(x + 0.08) * 1.6, -1.06]]); }
        else if (EYES[k]) pairs = [EYES[k]];
        else continue;
        const blink = Math.sin(t * 1.3 + f.id * 7.1) > 0.96 ? 0.15 : 1;
        const col = A.EYES[k], flip = f.ux < -0.01 ? -1 : 1, r = Math.max(2.2, z * 0.07 * FS);
        ctx.globalAlpha = Math.min(1, (dark - 0.3) * 2.5) * blink;
        for (const pr of pairs) for (const [ex, ey] of pr) {
          const [px, py] = this.P(f.x + ex * flip * FS, f.y + 0.15 + ey * FS);
          ctx.drawImage(A.glow(hexA(col, 0.95)), px - r * 2, py - r * 2, r * 4, r * 4);
          P.circ(ctx, px, py, r * 0.45, '#ffffff');
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    // health bars and states over what can be seen
    drawBars(ctx) {
      const s = this.sim.s, z = this.z, t = this.time;
      for (const f of s.foes) {
        if (!f.lit) continue;
        const d = G.FOES[f.k], big = BIG[f.k];
        const top = f.y + 0.15 - (big ? 2.0 : f.air ? 1.25 : d.size * 1.45 + 0.25) * FS;
        const [px, py] = this.P(f.x, top);
        if (f.hp < f.hpMax && !big) {
          const w = z * 0.6, h = Math.max(3, z * 0.08);
          ctx.fillStyle = 'rgba(10,14,40,0.75)'; ctx.fillRect(px - w / 2 - 1, py - 1, w + 2, h + 2);
          const k = Math.max(0, f.hp / f.hpMax);
          ctx.fillStyle = k > 0.5 ? '#7de07a' : k > 0.25 ? '#ffd34a' : '#ff5a4a'; ctx.fillRect(px - w / 2, py, w * k, h);
        }
        if (f.stun > 0) for (let i = 0; i < 3; i++) { const a = t * 5 + (i * TAU) / 3; G.starPath(ctx, px + Math.cos(a) * z * 0.22, py - z * 0.12 + Math.sin(a) * z * 0.06, z * 0.07, z * 0.03, 5, a); ctx.fillStyle = '#ffe36a'; ctx.fill(); }
        else if (f.slow > 0 && !d.noslow) { P.ell(ctx, px, py - z * 0.1, z * 0.12, z * 0.05, '#f3e3b0'); P.circ(ctx, px + z * 0.02, py - z * 0.12, z * 0.025, '#f2c14a'); }
        if (f.burn > 0) A.flames(ctx, px, py + z * 0.05, z * 0.08, z * 0.16, t + f.id, false);
      }
      for (const h of s.heroes) {
        if (h.dead > 0 || h.hp >= h.hpMax) continue;
        const [px, py] = this.P(h.x, h.y + 0.1 - 1.25 * HS), w = z * 0.5, hh = Math.max(3, z * 0.07);
        ctx.fillStyle = 'rgba(10,14,40,0.75)'; ctx.fillRect(px - w / 2 - 1, py - 1, w + 2, hh + 2);
        ctx.fillStyle = '#6ad0ff'; ctx.fillRect(px - w / 2, py, (w * h.hp) / h.hpMax, hh);
      }
    }
    // tile highlight, range rings, the sunbeam's aim. top=false: under the sprites; true: over the darkness
    drawSelection(ctx, top) {
      const S = this.sel, z = this.z;
      if (!S) return;
      if (!top && S.tile) {
        const [i, j] = S.tile, [px, py] = this.P(i, j);
        // the free tiles round about, so it is clear where things can go
        if (S.grid) {
          ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
          for (let b = j - 3; b <= j + 3; b++) for (let a = i - 3; a <= i + 3; a++) if (this.M.canBuild(a, b) && !this.sim.towerAt(a, b)) { const [qx, qy] = this.P(a, b); ctx.strokeRect(qx + 2, qy + 2, z - 4, z - 4); }
        }
        G.ui.fillRR(ctx, px + 1, py + 1, z - 2, z - 2, z * 0.15, S.ok === false ? 'rgba(255,80,80,0.25)' : 'rgba(255,255,255,0.22)', S.ok === false ? '#ff6a5a' : '#ffffff', 2);
      }
      if (top && S.range) {
        const [px, py] = this.P(S.range.x, S.range.y);
        if (S.range.light) { ctx.setLineDash([z * 0.12, z * 0.12]); ctx.strokeStyle = 'rgba(255,220,130,0.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, S.range.light * z, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
        if (S.range.r) { ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, S.range.r * z, 0, TAU); ctx.fill(); ctx.stroke(); }
      }
      if (top && S.aim) {
        const [px, py] = this.P(S.aim.x, S.aim.y), r = G.POWERS.sun.radius * z;
        ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(this.time * 8);
        ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + this.time; P.line(ctx, px + Math.cos(a) * r * 0.75, py + Math.sin(a) * r * 0.75, px + Math.cos(a) * r * 0.95, py + Math.sin(a) * r * 0.95, '#ffe27a', 2); }
      }
    }
  }
  function hexA(hex, a) { const v = parseInt(hex.slice(1), 16); return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`; }
  G.World = World;
  G.World.MG = MG;
})();
