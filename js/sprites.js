'use strict';
/* Procedurally generated pixel sprites for players (cached, outlined) */
(function () {
  const G = window.G;
  const SW = 19, SH = 20, AX = 9, AY = 18; // canvas size + anchor (feet)
  const OUTLINE = [12, 14, 30, 200];
  const BOOT = '#1a1a1a';
  const GLOVE = '#f4f4f4';

  G.SKINS = ['#f1c7a3', '#e3b08a', '#c98d64', '#9a6541', '#5e3a24'];
  G.HAIRS = ['#2a1a10', '#5a3a1e', '#8a5a2a', '#d8b860', '#b04a1e', '#111111', '#7a7a7a'];

  const cache = new Map();
  const rgbaCache = {};
  function rgba(col) {
    if (rgbaCache[col]) return rgbaCache[col];
    const c = G.hexToRgb(col);
    return (rgbaCache[col] = [c[0], c[1], c[2], 255]);
  }

  function build(look, kind, view, frame) {
    const grid = new Array(SW * SH).fill(null);
    const set = (dx, dy, col) => {
      const x = AX + dx, y = AY + dy;
      if (x >= 0 && x < SW && y >= 0 && y < SH) grid[y * SW + x] = col;
    };
    const k = look.kit;
    const skin = look.skin, hair = look.hair;
    const sleeve = k.pattern === 'sleeves' ? k.shirt2 : k.shirt;
    const cuff = k.pattern === 'trim' ? k.shirt2 : sleeve;
    const hand = look.keeper ? GLOVE : skin;
    const shirtAt = (dx, dy, wide) => {
      switch (k.pattern) {
        case 'stripes': return (dx + (wide ? 2 : 1)) % 2 === 0 ? k.shirt : k.shirt2;
        case 'hoops': return (dy % 2 === 0) ? k.shirt : k.shirt2;
        case 'halves': return dx < 0 ? k.shirt : k.shirt2;
        case 'trim': return dy === -10 && Math.abs(dx) <= 1 ? k.shirt2 : k.shirt;
        default: return k.shirt;
      }
    };

    if (kind === 'run' || kind === 'celebrate') {
      if (view === 'd' || view === 'u') {
        // head
        for (let dx = -1; dx <= 1; dx++) {
          set(dx, -13, hair);
          set(dx, -12, view === 'u' ? hair : skin);
          set(dx, -11, view === 'u' ? hair : skin);
        }
        if (view === 'd') { set(-1, -12, G.shade(skin, -0.45)); set(1, -12, G.shade(skin, -0.45)); set(0, -14, hair); }
        else { set(0, -14, hair); set(0, -11, skin); }
        // body
        for (let dy = -10; dy <= -6; dy++) for (let dx = -2; dx <= 2; dx++) set(dx, dy, shirtAt(dx, dy, true));
        // arms
        if (kind === 'celebrate') {
          for (const s of [-1, 1]) { set(3 * s, -10, sleeve); set(3 * s, -11, sleeve); set(3 * s, -12, cuff); set(3 * s, -13, hand); }
        } else {
          const swing = frame === 1 ? 1 : frame === 3 ? -1 : 0;
          for (const s of [-1, 1]) {
            const o = -swing * s; // opposite arms swing opposite ways
            set(3 * s, -10 + o, sleeve); set(3 * s, -9 + o, sleeve); set(3 * s, -8 + o, cuff); set(3 * s, -7 + o, hand);
          }
        }
        // shorts
        for (let dy = -5; dy <= -4; dy++) for (let dx = -2; dx <= 2; dx++) set(dx, dy, k.shorts);
        // legs
        for (const s of [-1, 1]) {
          const lifted = (frame === 1 && s < 0) || (frame === 3 && s > 0);
          if (lifted) { set(s, -3, k.socks); set(s, -2, BOOT); }
          else { set(s, -3, skin); set(s, -2, k.socks); set(s, -1, BOOT); }
        }
      } else {
        const d = view === 'r' ? 1 : -1;
        for (let dx = -1; dx <= 1; dx++) set(dx, -13, hair);
        set(-d, -12, hair); set(0, -12, skin); set(d, -12, skin);
        set(-d, -11, hair); set(0, -11, skin); set(d, -11, skin);
        set(2 * d, -12, skin);
        set(d, -12, G.shade(skin, -0.45));
        set(d, -12, skin);
        set(d, -11, skin);
        set(0, -14, hair);
        for (let dy = -10; dy <= -6; dy++) for (let dx = -1; dx <= 1; dx++) set(dx, dy, shirtAt(dx, dy, false));
        // arm
        if (kind === 'celebrate') {
          set(0, -11, sleeve); set(d, -12, sleeve); set(d, -13, hand);
          set(d, -12, cuff);
        } else if (frame === 1) {
          set(0, -9, sleeve); set(d, -8, cuff); set(2 * d, -8, hand);
        } else if (frame === 3) {
          set(0, -9, sleeve); set(-d, -8, cuff); set(-2 * d, -8, hand);
        } else {
          set(0, -9, sleeve); set(0, -8, cuff); set(0, -7, hand);
        }
        for (let dy = -5; dy <= -4; dy++) for (let dx = -1; dx <= 1; dx++) set(dx, dy, k.shorts);
        if (frame === 1) {
          set(d, -3, skin); set(d, -2, k.socks); set(2 * d, -1, BOOT); set(d, -1, BOOT);
          set(-d, -3, skin); set(-2 * d, -2, k.socks); set(-2 * d, -3, BOOT);
        } else if (frame === 3) {
          set(d, -3, skin); set(2 * d, -2, k.socks); set(2 * d, -1, BOOT);
          set(-d, -3, skin); set(-d, -2, k.socks); set(-d, -1, BOOT);
        } else {
          set(0, -3, skin); set(0, -2, k.socks); set(0, -1, BOOT); set(d, -1, BOOT);
          set(-d, -3, skin); set(-d, -2, k.socks); set(-d, -1, BOOT);
        }
      }
    } else if (kind === 'lie' || kind === 'slide') {
      // horizontal body, head towards h
      const h = view === 'r' ? 1 : -1;
      // head
      for (let dy = -3; dy <= -1; dy++) { set(5 * h, dy, hair); set(4 * h, dy, dy === -2 ? skin : hair); }
      set(4 * h, -2, skin); set(4 * h, -3, skin);
      // body
      for (let i = 0; i <= 3; i++) for (let dy = -3; dy <= -1; dy++) set((3 - i) * h, dy, shirtAt(i - 1, dy - 7, false));
      // arms
      if (kind === 'slide') { set(2 * h, -4, sleeve); set(3 * h, -5, hand); }
      else { set(2 * h, -4, sleeve); set(1 * h, -4, hand); set(2 * h, 0, sleeve); set(1 * h, 0, hand); }
      // shorts
      for (let dy = -3; dy <= -1; dy++) { set(-1 * h, dy, k.shorts); set(-2 * h, dy, k.shorts); }
      // legs
      set(-3 * h, -3, skin); set(-4 * h, -3, k.socks); set(-5 * h, -3, k.socks); set(-6 * h, -3, BOOT);
      if (kind === 'slide') { set(-3 * h, -1, skin); set(-4 * h, -1, k.socks); set(-5 * h, -1, BOOT); }
      else { set(-3 * h, -1, skin); set(-4 * h, -1, k.socks); set(-5 * h, -1, k.socks); set(-6 * h, -1, BOOT); }
    } else if (kind === 'dive') {
      // vertical body; view 'u' = diving up-screen, 'd' = down-screen
      const up = view === 'u';
      const Y = (i) => (up ? -16 + i : -1 - i); // i=0 at hands end
      for (const s of [-1, 1]) { set(s * 2, Y(0), hand); set(s * 2, Y(1), cuff); set(s * 2, Y(2), sleeve); }
      for (let i = 2; i <= 4; i++) for (let dx = -1; dx <= 1; dx++) set(dx, Y(i), i === 2 ? hair : (i === 3 ? (up ? hair : skin) : skin));
      for (let i = 5; i <= 9; i++) for (let dx = -2; dx <= 2; dx++) set(dx, Y(i), shirtAt(dx, -10 + (i - 5), true));
      for (let i = 10; i <= 11; i++) for (let dx = -2; dx <= 2; dx++) set(dx, Y(i), k.shorts);
      for (const s of [-1, 1]) { set(s, Y(12), skin); set(s * (s < 0 ? 2 : 1), Y(13), k.socks); set(s * 2, Y(14), BOOT); }
    }

    // Father Christmas: hat, pom-pom and beard
    if (look.santa && (kind === 'run' || kind === 'celebrate')) {
      const RED = '#c8102e', WH = '#ffffff';
      for (let dx = -1; dx <= 1; dx++) { set(dx, -13, WH); set(dx, -14, RED); }
      set(0, -15, RED);
      const tip = view === 'l' ? -1 : 1;
      set(tip, -16, WH);
      set(tip, -15, RED);
      if (view === 'd') { for (let dx = -1; dx <= 1; dx++) set(dx, -11, WH); set(0, -10, WH); set(-1, -12, G.shade(look.skin, -0.45)); set(1, -12, G.shade(look.skin, -0.45)); }
      else if (view === 'l' || view === 'r') { const d = view === 'r' ? 1 : -1; set(0, -11, WH); set(d, -11, WH); set(d, -10, WH); set(2 * d, -11, WH); }
    }

    // render with outline
    const [cv, cx] = G.makeCanvas(SW, SH);
    const img = cx.createImageData(SW, SH);
    const D = img.data;
    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        const i = y * SW + x;
        const col = grid[i];
        if (col) {
          const c = rgba(col);
          D[i * 4] = c[0]; D[i * 4 + 1] = c[1]; D[i * 4 + 2] = c[2]; D[i * 4 + 3] = 255;
        } else {
          const n = (x > 0 && grid[i - 1]) || (x < SW - 1 && grid[i + 1]) || (y > 0 && grid[i - SW]) || (y < SH - 1 && grid[i + SW]);
          if (n) { D[i * 4] = OUTLINE[0]; D[i * 4 + 1] = OUTLINE[1]; D[i * 4 + 2] = OUTLINE[2]; D[i * 4 + 3] = OUTLINE[3]; }
        }
      }
    }
    cx.putImageData(img, 0, 0);
    return cv;
  }

  G.sprites = {
    AX, AY,
    lookKey(look) {
      const k = look.kit;
      return [k.shirt, k.shirt2, k.pattern, k.shorts, k.socks, look.skin, look.hair, look.keeper ? 1 : 0, look.santa ? 'S' : ''].join(',');
    },
    get(look, kind, view, frame) {
      if (!look._key) look._key = this.lookKey(look);
      const key = look._key + '|' + kind + view + frame;
      let c = cache.get(key);
      if (!c) { c = build(look, kind, view, frame); cache.set(key, c); }
      return c;
    },
    viewFor(dir) {
      const cx = Math.cos(dir), cy = Math.sin(dir);
      if (Math.abs(cx) >= 0.55) return cx > 0 ? 'r' : 'l';
      return cy > 0 ? 'd' : 'u';
    },
    /** a small shirt icon for menus (w x h px) */
    shirtIcon(kit, scale = 1) {
      const key = 'icon|' + [kit.shirt, kit.shirt2, kit.pattern, kit.shorts, scale].join(',');
      let c = cache.get(key);
      if (c) return c;
      const [cv, x] = G.makeCanvas(9 * scale, 9 * scale);
      const px = (dx, dy, col) => { x.fillStyle = col; x.fillRect(dx * scale, dy * scale, scale, scale); };
      const rows = ['.##...##.', '#########', '#########', '.#######.', '.#######.', '.#######.', '.#######.', '..#####..', '..##.##..'];
      for (let r = 0; r < 9; r++) {
        for (let col = 0; col < 9; col++) {
          if (rows[r][col] !== '#') continue;
          let c2 = kit.shirt;
          const inner = col - 4;
          if (r >= 7) c2 = kit.shorts;
          else if (kit.pattern === 'stripes' && (col % 2 === 1)) c2 = kit.shirt2;
          else if (kit.pattern === 'hoops' && r % 2 === 0) c2 = kit.shirt2;
          else if (kit.pattern === 'sleeves' && (col <= 1 || col >= 7)) c2 = kit.shirt2;
          else if (kit.pattern === 'halves' && inner < 0) c2 = kit.shirt2;
          else if (kit.pattern === 'trim' && r === 1 && col >= 3 && col <= 5) c2 = kit.shirt2;
          px(col, r, c2);
        }
      }
      cache.set(key, cv);
      return cv;
    },
  };
})();
