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
