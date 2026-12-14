'use strict';
/* 5x7 pixel font (monospace, 6px advance) with glyph cache */
(function () {
  const G = window.G;
  const RAW = {
    A: '.###. #...# #...# ##### #...# #...# #...#',
    B: '####. #...# #...# ####. #...# #...# ####.',
    C: '.###. #...# #.... #.... #.... #...# .###.',
    D: '####. #...# #...# #...# #...# #...# ####.',
    E: '##### #.... #.... ####. #.... #.... #####',
    F: '##### #.... #.... ####. #.... #.... #....',
    G: '.###. #...# #.... #.### #...# #...# .####',
    H: '#...# #...# #...# ##### #...# #...# #...#',
    I: '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
    J: '..### ...#. ...#. ...#. #..#. #..#. .##..',
    K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
    L: '#.... #.... #.... #.... #.... #.... #####',
    M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
    N: '#...# #...# ##..# #.#.# #..## #...# #...#',
    O: '.###. #...# #...# #...# #...# #...# .###.',
    P: '####. #...# #...# ####. #.... #.... #....',
    Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
    R: '####. #...# #...# ####. #.#.. #..#. #...#',
    S: '.#### #.... #.... .###. ....# ....# ####.',
    T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    U: '#...# #...# #...# #...# #...# #...# .###.',
    V: '#...# #...# #...# #...# #...# .#.#. ..#..',
    W: '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
    X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
    Z: '##### ....# ...#. ..#.. .#... #.... #####',
    '0': '.###. #...# #..## #.#.# ##..# #...# .###.',
    '1': '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
    '2': '.###. #...# ....# ...#. ..#.. .#... #####',
    '3': '##### ...#. ..#.. ...#. ....# #...# .###.',
    '4': '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
    '5': '##### #.... ####. ....# ....# #...# .###.',
    '6': '..##. .#... #.... ####. #...# #...# .###.',
    '7': '##### ....# ...#. ..#.. .#... .#... .#...',
    '8': '.###. #...# #...# .###. #...# #...# .###.',
    '9': '.###. #...# #...# .#### ....# ...#. .##..',
    '.': '..... ..... ..... ..... ..... .##.. .##..',
    ',': '..... ..... ..... ..... .##.. ..#.. .#...',
    ':': '..... .##.. .##.. ..... .##.. .##.. .....',
    ';': '..... .##.. .##.. ..... .##.. ..#.. .#...',
    '!': '..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..',
    '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
    '-': '..... ..... ..... ##### ..... ..... .....',
    "'": '..#.. ..#.. .#... ..... ..... ..... .....',
    '"': '.#.#. .#.#. .#.#. ..... ..... ..... .....',
    '/': '....# ....# ...#. ..#.. .#... #.... #....',
    '(': '...#. ..#.. .#... .#... .#... ..#.. ...#.',
    ')': '.#... ..#.. ...#. ...#. ...#. ..#.. .#...',
    '+': '..... ..#.. ..#.. ##### ..#.. ..#.. .....',
    '%': '##... ##..# ...#. ..#.. .#... #..## ...##',
    '&': '.##.. #..#. #.#.. .#... #.#.# #..#. .##.#',
    '=': '..... ..... ##### ..... ##### ..... .....',
    '<': '...#. ..#.. .#... #.... .#... ..#.. ...#.',
    '>': '.#... ..#.. ...#. ....# ...#. ..#.. .#...',
    '*': '..... #.#.# .###. ##### .###. #.#.# .....',
    '_': '..... ..... ..... ..... ..... ..... #####',
    '#': '.#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.',
    '£': '..##. .#..# .#... ###.. .#... .#... #####',
    '^': '..#.. .###. #.#.# ..#.. ..#.. ..#.. .....',
    '|': '..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    'Æ': '.#### #.#.. #.#.. ####. #.#.. #.#.. #.###',
    'Ø': '.###. #..## #.#.# #.#.# #.#.# ##..# .###.',
    'Å': '..#.. ..... .###. #...# ##### #...# #...#',
    '@': '.###. #...# #.### #.#.# #.##. #.... .###.',
    // little icons (lowercase letters are free since text is upper-cased)
    '~': '..... ..... .#... #.#.# ...#. ..... .....',
  };
  const GLYPHS = {};
  for (const ch in RAW) {
    GLYPHS[ch] = RAW[ch].split(' ').filter(Boolean).map((r) => r.split('').map((c) => c === '#'));
  }

  const cache = new Map();

  function glyphCanvas(ch, color, scale) {
    const key = ch + '|' + (Array.isArray(color) ? color.join(',') : color) + '|' + scale;
    let c = cache.get(key);
    if (c) return c;
    const g = GLYPHS[ch] || GLYPHS['?'];
    const [cv, x] = G.makeCanvas(5 * scale, 7 * scale);
    for (let r = 0; r < 7; r++) {
      x.fillStyle = Array.isArray(color) ? color[Math.min(r, color.length - 1)] : color;
      for (let col = 0; col < 5; col++) if (g[r][col]) x.fillRect(col * scale, r * scale, scale, scale);
    }
    cache.set(key, cv);
    if (cache.size > 4000) cache.clear();
    return cv;
  }

  G.font = {
    ADV: 6,
    has: (ch) => !!GLYPHS[ch],
    // a typed name (the player's, from the calendar) in letters this font can draw: ÆØÅ stay, Ä/Ö -> Æ/Ø,
    // other accents are dropped (É -> E), anything else without a glyph is left out; at most `max` characters
    fold(text, max = 16) {
      const MAP = { 'Ä': 'Æ', 'Ö': 'Ø', 'Ł': 'L', 'Đ': 'D', 'Ð': 'D', 'Þ': 'TH', 'Œ': 'OE', 'ẞ': 'SS' };
      let out = '';
      for (const ch of String(text || '').toUpperCase()) {
        const s = ch === ' ' || (GLYPHS[ch] && ch !== '~') ? ch : MAP[ch] || ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        for (const b of s) if (b === ' ' || (GLYPHS[b] && b !== '~')) out += b;
      }
      return out.replace(/\s+/g, ' ').trim().slice(0, max).trim();
    },
    width(text, scale = 1) {
      text = String(text);
      return text.length ? text.length * 6 * scale - scale : 0;
    },
    /**
     * draw(ctx, text, x, y, color, {scale, align:'left'|'center'|'right', shadow, wave:fn(i)->dy})
     */
    draw(ctx, text, x, y, color = '#fff', opts = {}) {
      text = String(text).toUpperCase();
      const scale = opts.scale || 1;
      const w = this.width(text, scale);
      let sx = x;
      if (opts.align === 'center') sx = x - Math.floor(w / 2);
      else if (opts.align === 'right') sx = x - w;
      sx = Math.round(sx);
      y = Math.round(y);
      const adv = 6 * scale;
      if (opts.shadow) {
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          if (ch === ' ') continue;
          const dy = opts.wave ? opts.wave(i) : 0;
          ctx.drawImage(glyphCanvas(ch, opts.shadow, scale), sx + i * adv + scale, y + dy + scale);
        }
      }
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ') continue;
        const dy = opts.wave ? opts.wave(i) : 0;
        const col = typeof color === 'function' ? color(i) : color;
        ctx.drawImage(glyphCanvas(ch, col, scale), sx + i * adv, y + dy);
      }
      return w;
    },
    glyph: glyphCanvas,
  };
})();
