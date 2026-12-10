'use strict';
/* Tiny software rasteriser for crisp pixel art (no anti-aliasing): shapes, ordered dithering, outlines. */
(function () {
  const G = window.G;

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

  // '#rrggbb' -> packed 0xAABBGGRR (little endian ImageData)
  const cache = new Map();
  function C(hex, a) {
    const key = hex + (a == null ? '' : ',' + a);
    let v = cache.get(key);
    if (v !== undefined) return v;
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    v = ((((a == null ? 255 : a) & 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
    cache.set(key, v);
    return v;
  }

  class Pix {
    constructor(w, h) {
      this.w = w; this.h = h;
      this.img = new ImageData(w, h);
      this.d = new Uint32Array(this.img.data.buffer);
    }
    set(x, y, c) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h || c == null) return;
      this.d[y * this.w + x] = c;
    }
    get(x, y) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
      return this.d[y * this.w + x];
    }
    // dithered set: chooses a or b by Bayer threshold for fraction t (0 -> a, 1 -> b)
    dset(x, y, a, b, t) {
      this.set(x, y, t > BAYER[(y & 3) * 4 + (x & 3)] ? b : a);
    }
    rect(x, y, w, h, c) {
      for (let j = Math.max(0, y | 0); j < Math.min(this.h, (y + h) | 0); j++)
        for (let i = Math.max(0, x | 0); i < Math.min(this.w, (x + w) | 0); i++) this.d[j * this.w + i] = c;
    }
    // fn(x, y) -> colour or null
    fill(x0, y0, x1, y1, fn) {
      for (let y = Math.max(0, y0 | 0); y < Math.min(this.h, Math.ceil(y1)); y++)
        for (let x = Math.max(0, x0 | 0); x < Math.min(this.w, Math.ceil(x1)); x++) {
          const c = fn(x, y);
          if (c != null) this.d[y * this.w + x] = c;
        }
    }
    disc(cx, cy, r, c) {
      this.fill(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, (x, y) => ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r ? c : null));
    }
    ring(cx, cy, r0, r1, c) {
      this.fill(cx - r1 - 1, cy - r1 - 1, cx + r1 + 1, cy + r1 + 1, (x, y) => {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        return d <= r1 && d > r0 ? c : null;
      });
    }
    capsule(ax, ay, bx, by, r, c) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      this.fill(Math.min(ax, bx) - r - 1, Math.min(ay, by) - r - 1, Math.max(ax, bx) + r + 1, Math.max(ay, by) + r + 1, (x, y) => {
        const px = x + 0.5, py = y + 0.5;
        let t = ((px - ax) * dx + (py - ay) * dy) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + dx * t - px, qy = ay + dy * t - py;
        return qx * qx + qy * qy <= r * r ? (typeof c === 'function' ? c(x, y, t) : c) : null;
      });
    }
    polyline(pts, r, c) {
      for (let i = 0; i + 1 < pts.length; i++) this.capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r, c);
    }
    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        this.set(x0, y0, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    }
    // polygon scanline fill at pixel centres; c may be fn(x,y)
    poly(pts, c) {
      let y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++) {
        const py = y + 0.5, xs = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if ((a[1] <= py && b[1] > py) || (b[1] <= py && a[1] > py)) xs.push(a[0] + ((py - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(this.w - 1, Math.floor(xs[k + 1] - 0.5)); x++) {
            const col = typeof c === 'function' ? c(x, y) : c;
            if (col != null) this.d[y * this.w + x] = col;
          }
        }
      }
    }
    // dark outline around all pixels where mask(colour) is true, drawn onto transparent/other pixels
    outline(col, mask, diag) {
      const w = this.w, h = this.h, d = this.d;
      const m = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) m[i] = mask(d[i]) ? 1 : 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (m[i]) continue;
        const n = (x > 0 && m[i - 1]) || (x < w - 1 && m[i + 1]) || (y > 0 && m[i - w]) || (y < h - 1 && m[i + w]) ||
          (diag && ((x > 0 && y > 0 && m[i - w - 1]) || (x < w - 1 && y > 0 && m[i - w + 1]) || (x > 0 && y < h - 1 && m[i + w - 1]) || (x < w - 1 && y < h - 1 && m[i + w + 1])));
        if (n) d[i] = col;
      }
    }
    // draw 5x7 / 3x5 bitmap text from G.font glyph data
    text(str, x, y, c, small) {
      const F = small ? G.font.small : G.font.big;
      let cx = x;
      for (const ch of String(str).toUpperCase()) {
        const g = F.glyph(ch);
        if (g) for (let r = 0; r < g.length; r++) for (let k = 0; k < g[r].length; k++) if (g[r][k]) this.set(cx + k, y + r, c);
        cx += F.adv;
      }
      return cx - x;
    }
    toCanvas() {
      const [cv, x] = G.makeCanvas(this.w, this.h);
      x.putImageData(this.img, 0, 0);
      return cv;
    }
    blitTo(other, ox, oy) {
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const c = this.d[y * this.w + x];
        if (c >>> 24) other.set(ox + x, oy + y, c);
      }
    }
  }

  G.Pix = Pix;
  G.C = C;
  G.BAYER = BAYER;
})();
