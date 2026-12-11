'use strict';
/* Dot-matrix display: 96x24 amber dots, text in three sizes, a queue of short animated shows. */
(function () {
  const G = window.G;
  const W = 96, H = 24;
  const COLS = ['#1c0c05', '#5a2508', '#a8480c', '#ff8a1e', '#ffd88a'];

  const D = (G.dmd = {
    W, H,
    buf: new Uint8Array(W * H),
    shows: [],
    cur: null,
    t: 0,
    idle: null, // fn(D, t) drawing the default view

    clear() { this.buf.fill(0); },
    dot(x, y, v) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      if (v > this.buf[y * W + x]) this.buf[y * W + x] = v;
    },
    put(x, y, v) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) this.buf[y * W + x] = v; },
    rect(x, y, w, h, v) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.put(i, j, v); },
    frame(v) { for (let i = 0; i < W; i++) { this.dot(i, 0, v); this.dot(i, H - 1, v); } for (let j = 0; j < H; j++) { this.dot(0, j, v); this.dot(W - 1, j, v); } },

    // size: 's' 3x5, 'b' 5x7, 'h' 5x7 doubled (10x14)
    textW(str, size) {
      str = String(str);
      if (!str.length) return 0;
      if (size === 's') return str.length * 4 - 1;
      if (size === 'h') {
        let w = 0;
        for (const ch of str) w += ch === ',' || ch === '.' ? 4 : 11;
        return w - 1;
      }
      return str.length * 6 - 1;
    },
    text(str, x, y, v, size, align) {
      str = String(str).toUpperCase();
      const w = this.textW(str, size);
      if (align === 'c') x = Math.round(x - w / 2);
      else if (align === 'r') x = x - w;
      const F = size === 's' ? G.font.small : G.font.big;
      let cx = x;
      for (const ch of str) {
        const g = F.glyph(ch);
        if (size === 'h') {
          if (ch === ',' || ch === '.') {
            // compact punctuation for big numbers
            this.dot(cx, y + 12, v); this.dot(cx + 1, y + 12, v); this.dot(cx, y + 13, v); this.dot(cx + 1, y + 13, v);
            if (ch === ',') { this.dot(cx + 1, y + 14, v); this.dot(cx, y + 15, v); }
            cx += 4; continue;
          }
          if (g) for (let r = 0; r < 7; r++) for (let k = 0; k < 5; k++) if (g[r][k]) {
            this.dot(cx + k * 2, y + r * 2, v); this.dot(cx + k * 2 + 1, y + r * 2, v);
            this.dot(cx + k * 2, y + r * 2 + 1, v); this.dot(cx + k * 2 + 1, y + r * 2 + 1, v);
          }
          cx += 11;
        } else {
          if (g) for (let r = 0; r < g.length; r++) for (let k = 0; k < g[r].length; k++) if (g[r][k]) this.dot(cx + k, y + r, v);
          cx += F.adv;
        }
      }
      return w;
    },
    // biggest font that fits the width
    fitText(str, y, v, maxW) {
      maxW = maxW || W - 2;
      if (this.textW(str, 'h') <= maxW) return this.text(str, W / 2, y, v, 'h', 'c');
      if (this.textW(str, 'b') <= maxW) return this.text(str, W / 2, y + 3, v, 'b', 'c');
      return this.text(str, W / 2, y + 4, v, 's', 'c');
    },

    show(name, dur, fn, prio) {
      prio = prio || 1;
      const s = { name, dur, fn, prio, t: 0 };
      if (!this.cur || prio >= this.cur.prio) {
        if (this.cur && this.cur.prio > 1 && this.cur.t < this.cur.dur * 0.5 && prio <= this.cur.prio) this.shows.unshift(this.cur);
        this.cur = s;
      } else {
        this.shows.push(s);
        if (this.shows.length > 4) this.shows.shift();
      }
    },
    cancelAll() { this.shows = []; this.cur = null; },
    busy() { return !!this.cur; },

    update(dt) {
      this.t += dt;
      if (this.cur) {
        this.cur.t += dt;
        if (this.cur.t >= this.cur.dur) {
          this.cur = null;
          if (this.shows.length) { this.shows.sort((a, b) => b.prio - a.prio); this.cur = this.shows.shift(); }
        }
      }
      this.clear();
      if (this.cur) this.cur.fn(this, this.cur.t, this.cur.dur);
      else if (this.idle) this.idle(this, this.t);
    },

    // ---------- rendering into the main canvas ----------
    _cv: null, _px: null, _pitch: 0,
    draw(ctx, x, y, pitch) {
      if (!G.retro()) { this.drawModern(ctx, x, y, pitch); return; }
      if (this._pitch !== pitch || !this._cv) {
        const [cv] = G.makeCanvas(W * pitch, H * pitch);
        this._cv = cv; this._img = new ImageData(W * pitch, H * pitch); this._u = new Uint32Array(this._img.data.buffer); this._pitch = pitch;
        this._pal = COLS.map((h) => G.C(h));
        this._bg = G.C('#0b0503');
      }
      const u = this._u, pal = this._pal, PW = W * pitch;
      u.fill(this._bg);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const v = this.buf[j * W + i];
        const c = pal[v];
        if (pitch === 1) u[j * PW + i] = c;
        else u[(j * pitch) * PW + i * pitch] = c;
      }
      this._cv.getContext('2d').putImageData(this._img, 0, 0);
      ctx.drawImage(this._cv, x, y);
    },
    // round, softly glowing dots at device resolution; only re-rasterised when the picture changes
    drawModern(ctx, x, y, pitch) {
      const k = G.k, pk = Math.max(2, Math.min(8, Math.round(pitch * k))), dk = pitch * k / pk;
      const M = this._m;
      if (!M || M.pk !== pk) {
        const [cv, c2] = G.makeCanvas(W * pk, H * pk);
        const img = c2.createImageData(W * pk, H * pk);
        const [small, sx] = G.makeCanvas(W, H);
        const simg = sx.createImageData(W, H);
        // one tile per brightness level
        const lv = [[24, 12, 8], [110, 44, 10], [200, 92, 16], [255, 150, 40], [255, 226, 150]];
        const bg = [12, 6, 4];
        const tiles = lv.map((c, li) => {
          const t = new Uint32Array(pk * pk);
          const r0 = pk * 0.43;
          for (let j = 0; j < pk; j++) for (let i = 0; i < pk; i++) {
            const d = Math.hypot(i + 0.5 - pk / 2, j + 0.5 - pk / 2);
            let m = G.clamp((r0 - d) / Math.max(0.8, pk * 0.12) + 0.5, 0, 1);
            if (li === 0) m *= 0.8;
            const hl = li >= 3 ? Math.max(0, 1 - Math.hypot(i + 0.5 - pk * 0.38, j + 0.5 - pk * 0.36) / (pk * 0.22)) * 0.35 : 0;
            const r = Math.min(255, bg[0] + (c[0] - bg[0]) * m + 255 * hl), g = Math.min(255, bg[1] + (c[1] - bg[1]) * m + 230 * hl), b = Math.min(255, bg[2] + (c[2] - bg[2]) * m + 160 * hl);
            t[j * pk + i] = (255 << 24) | (b << 16) | (g << 8) | r;
          }
          return t;
        });
        const glowCol = lv.map((c, li) => (li < 2 ? 0 : (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]));
        this._m = { pk, cv, c2, img, u: new Uint32Array(img.data.buffer), tiles, small, sx, simg, su: new Uint32Array(simg.data.buffer), glowCol, prev: new Uint8Array(W * H).fill(255) };
      }
      const m = this._m;
      // re-raster only the dots that changed, then upload just that rectangle
      const PW = W * pk, u = m.u, buf = this.buf, prev = m.prev;
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const idx = j * W + i, v = buf[idx];
        if (prev[idx] === v) continue;
        prev[idx] = v;
        if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
        const t = m.tiles[v];
        let o = j * pk * PW + i * pk, q = 0;
        for (let r = 0; r < pk; r++, o += PW) for (let c = 0; c < pk; c++) u[o + c] = t[q++];
        m.su[idx] = m.glowCol[v];
      }
      if (x1 >= 0) {
        m.c2.putImageData(m.img, 0, 0, x0 * pk, y0 * pk, (x1 - x0 + 1) * pk, (y1 - y0 + 1) * pk);
        m.sx.putImageData(m.simg, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const X = Math.round(x * k), Y = Math.round(y * k), Wd = Math.round(W * pk * dk), Hd = Math.round(H * pk * dk);
      // bezel
      ctx.fillStyle = '#05050a';
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(X - 3 * k, Y - 3 * k, Wd + 6 * k, Hd + 6 * k, 3 * k); else ctx.rect(X - 3 * k, Y - 3 * k, Wd + 6 * k, Hd + 6 * k); ctx.fill();
      ctx.strokeStyle = '#3a3040'; ctx.lineWidth = Math.max(1, k * 0.6); ctx.stroke();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(m.cv, X, Y, Wd, Hd);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45;
      const pd = pk * dk;
      ctx.drawImage(m.small, X - pd * 0.5, Y - pd * 0.5, Wd + pd, Hd + pd);
      ctx.globalAlpha = 0.2;
      ctx.drawImage(m.small, X - pd * 2, Y - pd * 2, Wd + pd * 4, Hd + pd * 4);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      // glass sheen
      const g = ctx.createLinearGradient(0, Y, 0, Y + Hd);
      g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(0.45, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = g; ctx.fillRect(X, Y, Wd, Hd);
      ctx.restore();
    },
  });

  // ---------- reusable shows ----------
  const blink = (t, hz) => Math.floor(t * (hz || 6)) % 2 === 0;
  D.flash = function (line1, line2, dur, prio) {
    D.show(line1, dur || 1.6, (d, t) => {
      const v = blink(t, 7) || t > 0.8 ? 4 : 2;
      if (line2) { d.fitText(line1, 1, v); d.text(line2, W / 2, 17, 3, 's', 'c'); }
      else d.fitText(line1, 5, v);
    }, prio || 2);
  };
  D.two = function (l1, l2, dur, prio) {
    D.show(l1, dur || 1.8, (d, t) => {
      const k = Math.min(1, t * 5);
      d.text(l1, W / 2, Math.round(-8 + 10 * k), 4, 'b', 'c');
      d.text(l2, W / 2, 13, t > 0.25 ? 3 : 0, 'b', 'c');
    }, prio || 2);
  };
  D.scroll = function (str, speed, prio) {
    const w = D.textW(str, 'h');
    const dur = (W + w) / (speed || 60);
    D.show(str, dur, (d, t) => { d.text(str, Math.round(W - t * (speed || 60)), 5, 4, 'h'); }, prio || 1);
  };
})();
