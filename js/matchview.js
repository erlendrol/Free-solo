'use strict';
/* Match rendering: stadium, snow, sprites, HUD, radar, touch controls */
(function () {
  const G = window.G;
  const P = () => G.PITCH;
  const MX = 58, MT = 70, MB = 66; // world margins around the pitch
  const SM = 16; // snow margin
  const LM = 4; // lines canvas margin

  // ---------- pixel circle helpers ----------
  const discCache = new Map();
  G.pixelDisc = function (r, fill, ring) {
    const key = r + '|' + fill + '|' + ring;
    let c = discCache.get(key);
    if (c) return c;
    const [cv, x] = G.makeCanvas(r * 2 + 1, r * 2 + 1);
    for (let yy = -r; yy <= r; yy++) {
      for (let xx = -r; xx <= r; xx++) {
        const d = Math.hypot(xx, yy);
        if (d <= r + 0.3) {
          const edge = d > r - 1.2;
          const col = edge && ring ? ring : fill;
          if (!col) continue;
          x.fillStyle = col;
          x.fillRect(xx + r, yy + r, 1, 1);
        }
      }
    }
    discCache.set(key, cv);
    return cv;
  };

  function pixelCircle(c, cx, cy, r, filter) {
    let x = r, y = 0, err = 1 - r;
    const pts = [];
    while (x >= y) {
      pts.push([x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]);
      y++;
      if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
    }
    for (const [dx, dy] of pts) if (!filter || filter(dx, dy)) c.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
  }

  function valueNoise(w, h, cell, rnd) {
    const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
    const g = new Float32Array(gw * gh);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const fx = x / cell, fy = y / cell;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = sm(fx - ix), ty = sm(fy - iy);
      const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
  }

  G.createMatchView = function (M) {
    const { PW, PH, CY, GOAL_HW, GOAL_D, BAR, BOX_D, BOX_HW, SIX_D, SIX_HW, SPOT, CIRCLE } = P();
    const V = { cam: { x: G.PITCH.PW / 2, y: G.PITCH.CY }, flakes: [], last: performance.now() / 1000, crowdFrame: 0, crowdT: 0 };
    const rnd = G.seeded(G.hash(M.teams[0].def.id + M.teams[1].def.id));
    const cover = M.weather.cover;
    const snowy = cover > 0.5;

    // ---------- background (stands, boards, grass) ----------
    const BW = PW + MX * 2, BH = PH + MT + MB;
    function buildBg(bob) {
      const [cv, c] = G.makeCanvas(BW, BH);
      const r = G.seeded(77);
      const rb = G.seeded(5);
      const r2 = G.seeded(99);
      // grass
      c.fillStyle = '#2b5f26';
      c.fillRect(0, 0, BW, BH);
      for (let i = 0; i * 35 < PW + 28; i++) {
        c.fillStyle = i % 2 ? '#3a8333' : '#347a2e';
        c.fillRect(MX - 14 + i * 35, MT - 14, 35, PH + 28);
      }
      for (let i = 0; i < 6000; i++) {
        c.fillStyle = r2() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
        c.fillRect(Math.floor(r2() * BW), Math.floor(r2() * BH), 1, 1);
      }
      // snow beyond the pitch surround
      c.fillStyle = `rgba(232,236,246,${Math.min(0.95, cover * 0.95)})`;
      c.fillRect(0, MT - 30, BW, 16);
      c.fillRect(0, MT + PH + 14, BW, 16);
      c.fillRect(MX - 40, MT - 14, 26, PH + 28);
      c.fillRect(MX + PW + 14, MT - 14, 26, PH + 28);
      // stands
      const coats = ['#1b1b22', '#2a2a36', '#3a2f28', '#4b4b55', '#20304a', '#5a1c1c', '#1d3b26', '#6a6a72', '#8a1e1e'];
      const teamCols = [M.teams[0].kit.shirt, M.teams[0].kit.shirt2, M.teams[1].kit.shirt, M.teams[1].kit.shirt2];
      const skins = ['#f1c7a3', '#e3b08a', '#c98d64', '#9a6541'];
      const stand = (x0, y0, w, h) => {
        c.fillStyle = '#3a3a40';
        c.fillRect(x0, y0, w, h);
        for (let y = y0; y < y0 + h - 2; y += 5) {
          c.fillStyle = '#55555c';
          c.fillRect(x0, y + 4, w, 1);
          for (let x = x0; x < x0 + w; x += 2) {
            if (r() < 0.1) continue;
            const by = bob && rb() < 0.35 ? -1 : 0;
            const tc = teamCols[Math.floor(r() * teamCols.length)];
            c.fillStyle = r() < 0.22 ? tc : coats[Math.floor(r() * coats.length)];
            c.fillRect(x, y + 2 + by, 2, 2);
            c.fillStyle = r() < 0.15 ? '#cc2222' : skins[Math.floor(r() * skins.length)];
            c.fillRect(x, y + 1 + by, 1, 1);
          }
        }
      };
      stand(0, 0, BW, MT - 34);
      stand(0, MT + PH + 34, BW, MB - 34);
      stand(0, MT - 34, MX - 42, PH + 68);
      stand(MX + PW + 42, MT - 34, MX - 42, PH + 68);
      // snow on the stand roofs edge
      c.fillStyle = 'rgba(240,244,252,0.9)';
      c.fillRect(0, 0, BW, 2);
      // adverts
      const boards = (y, seed) => {
        let x = MX - 30;
        let k = seed;
        while (x < MX + PW + 30) {
          const ad = G.ADVERTS[k % G.ADVERTS.length];
          const w = G.font.width(ad.text) + 12;
          c.fillStyle = ad.bg;
          c.fillRect(x, y, w, 9);
          c.fillStyle = 'rgba(0,0,0,0.35)';
          c.fillRect(x, y + 8, w, 1);
          G.font.draw(c, ad.text, x + 6, y + 1, ad.fg);
          c.fillStyle = 'rgba(255,255,255,0.8)';
          c.fillRect(x, y, w, 1);
          x += w + 1;
          k++;
        }
      };
      boards(MT - 30, 0);
      boards(MT + PH + 22, 4);
      return cv;
    }
    const bgA = buildBg(false), bgB = buildBg(true);

    // ---------- snow layer ----------
    const SW = PW + SM * 2, SH = PH + SM * 2;
    const [snowCv, snowCtx] = G.makeCanvas(SW, SH);
    (function initSnow() {
      if (cover <= 0) return;
      const img = snowCtx.createImageData(SW, SH);
      const d = img.data;
      const n1 = valueNoise(SW, SH, 30, rnd), n2 = valueNoise(SW, SH, 7, rnd);
      for (let y = 0; y < SH; y++) {
        for (let x = 0; x < SW; x++) {
          const n = 0.68 * n1(x, y) + 0.32 * n2(x, y);
          let a = G.clamp((cover - n) / 0.07 + 0.5, 0, 1);
          if (cover >= 0.97) a = Math.max(a, 0.92);
          const i = (y * SW + x) * 4;
          const v = 232 + Math.floor(rnd() * 14);
          d[i] = v - 4; d[i + 1] = v; d[i + 2] = Math.min(255, v + 10);
          d[i + 3] = Math.floor(a * 255 * (0.88 + rnd() * 0.12));
        }
      }
      snowCtx.putImageData(img, 0, 0);
    })();

    function applyWear(dt) {
      const w = M.wear;
      if (w.length) {
        snowCtx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < w.length; i += 3) {
          const s = w[i + 2];
          if (s === 0) {
            snowCtx.fillStyle = 'rgba(0,0,0,0.09)';
            snowCtx.fillRect(Math.round(w[i] + SM), Math.round(w[i + 1] + SM), 1, 1);
            continue;
          }
          snowCtx.fillStyle = s > 1 ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.06)';
          snowCtx.fillRect(Math.round(w[i] + SM) - s, Math.round(w[i + 1] + SM) - 1, 1 + s * 2, s > 1 ? 3 : 2);
        }
        snowCtx.globalCompositeOperation = 'source-over';
        w.length = 0;
      }
      const ref = M.weather.refill;
      if (ref > 0) {
        V.refAcc = (V.refAcc || 0) + ref * dt * 12;
        snowCtx.fillStyle = 'rgba(240,244,252,0.28)';
        while (V.refAcc >= 1) {
          V.refAcc -= 1;
          snowCtx.fillRect(Math.floor(Math.random() * SW), Math.floor(Math.random() * SH), 1 + (Math.random() < 0.3 ? 1 : 0), 1);
        }
      }
    }

    // ---------- lines ----------
    const LW = PW + LM * 2 + 1, LH = PH + LM * 2 + 1;
    const [linesCv, lc] = G.makeCanvas(LW, LH);
    (function drawLines() {
      lc.fillStyle = snowy ? '#4f74da' : '#f2f2f2';
      const o = LM;
      const R = (x, y, w, h) => lc.fillRect(Math.round(x + o), Math.round(y + o), w, h);
      R(0, 0, PW + 1, 1); R(0, PH, PW + 1, 1); R(0, 0, 1, PH); R(PW, 0, 1, PH + 1);
      R(PW / 2, 0, 1, PH);
      const C = (cx, cy, r, f) => pixelCircle(lc, cx + o, cy + o, r, f);
      C(PW / 2, CY, CIRCLE);
      R(PW / 2 - 1, CY - 1, 3, 2);
      for (const side of [0, 1]) {
        const gx = side ? PW : 0, s = side ? -1 : 1;
        const bx = side ? PW - BOX_D : 0;
        R(bx, CY - BOX_HW, BOX_D + 1, 1); R(bx, CY + BOX_HW, BOX_D + 1, 1); R(gx + s * BOX_D, CY - BOX_HW, 1, BOX_HW * 2 + 1);
        const sx = side ? PW - SIX_D : 0;
        R(sx, CY - SIX_HW, SIX_D + 1, 1); R(sx, CY + SIX_HW, SIX_D + 1, 1); R(gx + s * SIX_D, CY - SIX_HW, 1, SIX_HW * 2 + 1);
        R(gx + s * SPOT - 1, CY - 1, 2, 2);
        C(gx + s * SPOT, CY, CIRCLE, (dx) => s * dx > BOX_D - SPOT);
      }
      C(0, 0, 7, (dx, dy) => dx >= 0 && dy >= 0);
      C(PW, 0, 7, (dx, dy) => dx <= 0 && dy >= 0);
      C(0, PH, 7, (dx, dy) => dx >= 0 && dy <= 0);
      C(PW, PH, 7, (dx, dy) => dx <= 0 && dy <= 0);
    })();

    // ---------- snowflakes ----------
    function resetFlakes() {
      const n = Math.round(M.weather.fall * (G.W * G.H) / (384 * 216));
      V.flakes = [];
      for (let i = 0; i < n; i++) {
        V.flakes.push({ x: Math.random() * G.W, y: Math.random() * G.H, z: 0.5 + Math.random() * 1.3, ph: Math.random() * 6.28 });
      }
      V.flakesFor = G.W + 'x' + G.H;
    }

    // ---------- camera ----------
    function updateCamera(dt, snap) {
      const b = M.ball;
      let tx = b.x, ty = b.y - b.z * 0.5;
      if (b.owner && M.state === 'play' && b.owner.state !== 'hold') tx += M.helpers.into(b.owner.team) * Math.min(55, G.W * 0.12);
      if (M.state === 'play') { tx += G.clamp(b.vx * 0.3, -60, 60); ty += G.clamp(b.vy * 0.25, -40, 40); }
      const k = snap ? 1 : 1 - Math.exp(-dt * 4.2);
      V.cam.x += (tx - V.cam.x) * k;
      V.cam.y += (ty - V.cam.y) * k;
      const W = G.W, H = G.H;
      const minX = -MX + W / 2, maxX = PW + MX - W / 2;
      const minY = -MT + H / 2, maxY = PH + MB - H / 2;
      V.cam.x = minX > maxX ? PW / 2 : G.clamp(V.cam.x, minX, maxX);
      V.cam.y = minY > maxY ? CY : G.clamp(V.cam.y, minY, maxY);
    }
    V.snapCamera = () => updateCamera(0, true);

    // ---------- goal drawing ----------
    function drawGoal(c, gx, ox, oy) {
      const out = gx === 0 ? -1 : 1;
      const x0 = Math.round(gx + ox), yT = Math.round(CY - GOAL_HW + oy), yB = Math.round(CY + GOAL_HW + oy);
      let bulge = 0;
      const nb = V.netBulge;
      if (nb && nb.gx === gx && nb.t < 0.7) bulge = Math.round(Math.sin((nb.t / 0.7) * Math.PI) * 3);
      const back = x0 + out * (GOAL_D + bulge);
      const top = yT - BAR;
      const left = Math.min(x0, back), wdt = Math.abs(back - x0);
      // shadow of the frame on the snow
      c.fillStyle = 'rgba(20,30,60,0.18)';
      c.fillRect(left, yT, wdt + 1, yB - yT + 2);
      // net
      c.fillStyle = 'rgba(25,35,70,0.10)';
      c.fillRect(left, top, wdt + 1, yB - top);
      c.fillStyle = 'rgba(40,50,90,0.42)';
      for (let y = top; y <= yB; y += 3) c.fillRect(left, y, wdt + 1, 1);
      for (let x = 0; x <= GOAL_D + bulge; x += 3) c.fillRect(x0 + out * x, top, 1, yB - top);
      // frame with a dark outline so it reads on snow
      const fx = Math.min(x0, x0 + out);
      c.fillStyle = '#1a1c2c';
      c.fillRect(fx - 1, top - 1, 4, yB - top + 3);
      c.fillRect(back - 1, yT - Math.round(BAR * 0.7) - 1, 3, yB - yT + Math.round(BAR * 0.7) + 2);
      c.fillRect(left, yT - 1, wdt + 1, 3);
      c.fillRect(left, yB - 1, wdt + 1, 3);
      c.fillStyle = '#ffffff';
      c.fillRect(back, yT - Math.round(BAR * 0.7), 1, yB - yT + Math.round(BAR * 0.7));
      c.fillRect(left, yT, wdt + 1, 1);
      c.fillRect(left, yB, wdt + 1, 1);
      c.fillRect(fx, top, 2, yB - top + 1);
      c.fillStyle = '#b8bccc';
      c.fillRect(fx, yT, 2, 1);
      c.fillRect(fx, yB, 2, 1);
    }

    // ---------- sprites ----------
    function playerSprite(p) {
      let kind = 'run', view, frame = 0;
      switch (p.state) {
        case 'slide': kind = 'slide'; view = Math.cos(p.slideDir == null ? p.dir : p.slideDir) > 0 ? 'l' : 'r'; break;
        case 'lie': case 'getup': kind = 'lie'; view = (p.lieH || 1) > 0 ? 'r' : 'l'; break;
        case 'dive': kind = 'dive'; view = p.diveUp ? 'u' : 'd'; break;
        case 'celebrate': kind = 'celebrate'; view = 'd'; frame = p.moving ? Math.floor(p.animT) % 4 : 0; break;
        default:
          view = G.sprites.viewFor(p.dir);
          frame = p.moving ? Math.floor(p.animT) % 4 : 0;
          if (p.kickAnim > 0) frame = 1;
      }
      return G.sprites.get(p.look, kind, view, frame);
    }

    function drawBall(c, b, ox, oy) {
      if (G.eggs && G.eggs.drawBall(c, b, ox, oy)) return; // hook: js/eggs.js may draw a jingle bell instead
      const bx = Math.round(b.x + ox), by = Math.round(b.y + oy), bz = Math.round(b.z);
      const cy = by - 1 - bz;
      if (bz > 16) {
        c.fillStyle = '#c2500c'; c.fillRect(bx - 2, cy - 1, 4, 2); c.fillRect(bx - 1, cy - 2, 2, 4);
        c.fillStyle = '#ff7a1a'; c.fillRect(bx - 1, cy - 1, 3, 3);
        c.fillStyle = '#ffd0a0'; c.fillRect(bx - 1, cy - 1, 1, 1);
      } else {
        c.fillStyle = '#b8480a'; c.fillRect(bx - 1, cy - 1, 3, 3);
        c.fillStyle = '#ff7a1a'; c.fillRect(bx - 1, cy, 3, 1); c.fillRect(bx, cy - 1, 1, 3);
        c.fillStyle = '#ffd0a0'; c.fillRect(bx, cy - 1, 1, 1);
      }
    }

    // ---------- HUD ----------
    function teamCol(t) {
      const s = t.kit.shirt;
      return G.colorDist(s, '#151515') < 60 ? '#9a9aa4' : s;
    }

    function drawScore(c) {
      const t0 = M.teams[0], t1 = M.teams[1];
      const x = G.safe.l + 3, y = G.safe.t + 3;
      const txt = `${t0.def.id} ${t0.score}-${t1.score} ${t1.def.id}`;
      const w = G.font.width(txt) + 26;
      c.fillStyle = 'rgba(0,0,0,0.6)';
      c.fillRect(x, y, w, 11);
      c.drawImage(G.sprites.shirtIcon(t0.kit), x + 2, y + 1);
      G.font.draw(c, txt, x + 13, y + 2, '#ffffff');
      c.drawImage(G.sprites.shirtIcon(t1.kit), x + w - 11, y + 1);
      // clock
      const min = M.minute();
      const inj = M.clock > M.halfLen;
      const ct = inj ? `${M.half * 45}+` : `${min}'`;
      const cw = G.font.width(ct) + 6;
      c.fillStyle = 'rgba(0,0,0,0.6)';
      c.fillRect(x, y + 12, cw, 10);
      G.font.draw(c, ct, x + 3, y + 13, inj ? '#ff8a6a' : '#ffe14a');
      return w;
    }

    function drawRadar(c) {
      const rw = Math.min(64, Math.floor(G.W * 0.18), Math.floor((G.H * 0.17 * PW) / PH)), rh = Math.round((rw * PH) / PW);
      const x = Math.round(G.W / 2 - rw / 2), y = G.safe.t + 3;
      V.hudBottom = y + rh + 1; V.hudRight = x + rw + 1;
      c.fillStyle = 'rgba(10,40,12,0.42)';
      c.fillRect(x - 1, y - 1, rw + 2, rh + 2);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(x + Math.round(rw / 2), y, 1, rh);
      const sx = rw / PW, sy = rh / PH;
      for (const t of M.teams) {
        const col = teamCol(t);
        for (const p of t.players) {
          const px = Math.round(x + p.x * sx), py = Math.round(y + p.y * sy);
          if (px < x - 1 || px > x + rw || py < y - 1 || py > y + rh) continue;
          c.fillStyle = col;
          c.fillRect(px, py, 2, 2);
          if (t.human >= 0 && t.controlled === p) {
            c.fillStyle = t.human === 0 ? '#ffe14a' : '#5ef0ff';
            c.fillRect(px - 1, py - 1, 4, 1);
          }
        }
      }
      if ((G.frame >> 3) & 1) {
        c.fillStyle = '#ffffff';
        c.fillRect(Math.round(x + M.ball.x * sx), Math.round(y + M.ball.y * sy), 1, 1);
      }
    }

    function drawPauseIcon(c) {
      const x = G.W - G.safe.r - 15, y = G.safe.t + 3;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(x, y, 12, 12);
      c.fillStyle = '#ffffff';
      c.fillRect(x + 3, y + 3, 2, 6);
      c.fillRect(x + 7, y + 3, 2, 6);
      V.pauseRect = { x: x - 8, y: 0, w: 30, h: y + 20 };
    }

    // same-screen two players: each side of the screen drives the pad of the team defending that end
    const two = (V.two = !!M.opts.touch2p && M.teams.every((t) => t.human >= 0));
    const teamAt = (seat) => M.teams.find((t) => M.seat(t) === seat) || M.teams[seat];
    const bigFor = (t) => G.settings.touchSize === 'large' || !!(t && t.assist);
    const stickR = (t) => (bigFor(t) ? 28 : 24);
    const padTeam = (i) => M.teams.find((t) => t.human === i);
    G.input.STICK_R = stickR(padTeam(0));
    G.input.STICK_RS = [stickR(padTeam(0)), stickR(padTeam(1))];

    V.buttons = function () {
      const W = G.W, H = G.H, sr = G.safe.r, sb = G.safe.b;
      const large = bigFor(padTeam(0));
      const rA = large ? 21 : 17, rB = large ? 25 : 20;
      const B = { x: W - sr - rB - 8, y: H - sb - rB - 18, r: rB };
      const A = { x: B.x - rB - rA - 8, y: H - sb - rA - 6, r: rA };
      return { A, B };
    };
    V.buttons2 = function (seat) {
      const W = G.W, H = G.H, sb = G.safe.b, t = teamAt(seat);
      const large = bigFor(t);
      const rA = large ? 21 : 17, rB = large ? 25 : 20, s = seat === 0 ? -1 : 1;
      const B = { x: Math.round(W / 2 + s * (9 + rB)), y: H - sb - rB - 14, r: rB };
      const A = { x: B.x + s * (rB + rA + 6), y: H - sb - rA - 4, r: rA };
      return { A, B, t, seat, suf: t.human === 1 ? '1' : '' };
    };
    V.stickZone = (seat) => (seat === 0 ? G.safe.l + G.W * 0.3 : G.W - G.safe.r - G.W * 0.3);

    function touchLayout2(x, y) {
      const W = G.W, H = G.H;
      const bt = V.buttons2(x < W / 2 ? 0 : 1);
      const eA = Math.hypot(x - bt.A.x, y - bt.A.y) - bt.A.r, eB = Math.hypot(x - bt.B.x, y - bt.B.y) - bt.B.r;
      if (Math.min(eA, eB) < 6) return (eA < eB ? 'A' : 'B') + bt.suf;
      if (y > G.safe.t + 26 && (bt.seat === 0 ? x < V.stickZone(0) : x > V.stickZone(1))) return 'stick' + bt.suf;
      if (y > H * 0.45 && Math.min(eA, eB) < 40) return (eA < eB ? 'A' : 'B') + bt.suf;
      return null;
    }

    V.touchLayout = function (x, y) {
      if (M.paused || M.state === 'halftime' || M.state === 'fulltime' || M.state === 'replay' || M.state === 'prepens') return null;
      const pr = V.pauseRect;
      if (pr && x >= pr.x && y <= pr.y + pr.h) return null;
      if (two) return touchLayout2(x, y);
      if (x < G.W * 0.45) return 'stick';
      const bt = V.buttons();
      const dA = Math.hypot(x - bt.A.x, y - bt.A.y), dB = Math.hypot(x - bt.B.x, y - bt.B.y);
      if (y > G.H * 0.3 || Math.min(dA, dB) < 34) return dA < dB ? 'A' : 'B';
      return null;
    };

    const MARK = ['#ffd21a', '#3ee0ff'];
    function readable(hex) {
      const [r, g, b] = G.hexToRgb(hex);
      return r * 0.3 + g * 0.59 + b * 0.11 > 150 ? '#101018' : '#ffffff';
    }
    function buttonLabels(t) {
      const p = t.controlled, R = M.restart;
      if (M.so && !(R && R.taker && R.taker.team === t)) return ['', ''];
      if (t.assist && M.assistHint) { const h = M.assistHint(t); return [h, h]; }
      const own = p && M.ball.owner === p;
      const mine = own || (M.state === 'restart' && R && R.team === t && R.taker && R.taker.role !== 'GK');
      return mine ? ['PASS', 'SHOOT'] : ['SWAP', 'SLIDE'];
    }
    function drawSide(c, seat) {
      const bt = V.buttons2(seat), t = bt.t, pad = G.input.pads[t.human];
      const st = G.input.sticks[t.human];
      const SR = stickR(t), KR = Math.round(SR * 0.38);
      const ring = MARK[t.human], base = teamCol(t), [cr, cg, cb] = G.hexToRgb(base);
      const shirt = cr * 0.3 + cg * 0.59 + cb * 0.11 > 200 ? G.shade(base, -0.24) : base;
      if (st) {
        c.globalAlpha = 0.6;
        c.drawImage(G.pixelDisc(SR, null, ring), Math.round(st.bx - SR), Math.round(st.by - SR));
        c.globalAlpha = 0.8;
        c.drawImage(G.pixelDisc(KR, shirt, '#ffffff'), Math.round(st.x - KR), Math.round(st.y - KR));
        c.globalAlpha = 1;
      } else {
        const hx = seat === 0 ? G.safe.l + SR + 20 : G.W - G.safe.r - SR - 20, hy = G.H - G.safe.b - SR - 18;
        c.globalAlpha = 0.3;
        c.drawImage(G.pixelDisc(SR, null, ring), hx - SR, hy - SR);
        c.drawImage(G.pixelDisc(KR, shirt, null), hx - KR, hy - KR);
        c.globalAlpha = 0.6;
        c.drawImage(G.sprites.shirtIcon(t.kit), hx - 5, hy - 5);
        c.globalAlpha = 1;
      }
      const labels = buttonLabels(t);
      const dim = labels[0] === '';
      const draw = (B, lab, down, fill) => {
        c.globalAlpha = dim ? 0.25 : down ? 0.85 : 0.55;
        c.drawImage(G.pixelDisc(B.r, down ? '#ffffff' : fill, ring), B.x - B.r, B.y - B.r);
        c.globalAlpha = 1;
        if (lab) G.font.draw(c, lab, B.x, B.y - 3, down ? '#000000' : readable(fill), { align: 'center' });
      };
      draw(bt.A, labels[0], pad.a, shirt);
      draw(bt.B, labels[1], pad.b, G.shade(shirt, -0.25));
    }

    function drawTouch(c) {
      if (two) { drawSide(c, 0); drawSide(c, 1); return; }
      const humanTeam = M.teams.find((t) => t.human === 0);
      if (!humanTeam) return;
      const st = G.input.stick;
      const SR = G.input.STICK_R, KR = Math.round(SR * 0.38);
      if (st) {
        c.globalAlpha = 0.55;
        c.drawImage(G.pixelDisc(SR, null, '#ffffff'), Math.round(st.bx - SR), Math.round(st.by - SR));
        c.globalAlpha = 0.75;
        c.drawImage(G.pixelDisc(KR, '#ffffff', '#c8d0ff'), Math.round(st.x - KR), Math.round(st.y - KR));
        c.globalAlpha = 1;
      } else {
        c.globalAlpha = 0.25;
        const hx = G.safe.l + SR + 20, hy = G.H - G.safe.b - SR - 18;
        c.drawImage(G.pixelDisc(SR, null, '#ffffff'), hx - SR, hy - SR);
        c.drawImage(G.pixelDisc(KR, '#ffffff', null), hx - KR, hy - KR);
        c.globalAlpha = 1;
      }
      const bt = V.buttons();
      const labels = buttonLabels(humanTeam);
      const pad = G.input.pads[0];
      const draw = (B, lab, down, col) => {
        c.globalAlpha = down ? 0.85 : 0.5;
        c.drawImage(G.pixelDisc(B.r, down ? '#ffffff' : col, '#ffffff'), B.x - B.r, B.y - B.r);
        c.globalAlpha = 1;
        G.font.draw(c, lab, B.x, B.y - 3, down ? '#000000' : '#ffffff', { align: 'center' });
      };
      draw(bt.A, labels[0], pad.a, '#2a6ad8');
      draw(bt.B, labels[1], pad.b, '#d83a2a');
    }

    function drawMessages(c) {
      const W = G.W, H = G.H;
      if (M.msg) {
        const m = M.msg;
        if (m.big) {
          const t = performance.now() / 1000;
          const cols = ['#ff4040', '#ffd23a', '#40ff70', '#40c8ff', '#ff70ff'];
          G.font.draw(c, m.text, W / 2, H * 0.3, (i) => cols[(i + Math.floor(t * 10)) % cols.length], {
            scale: 4, align: 'center', shadow: '#14143a', wave: (i) => Math.round(Math.sin(t * 8 + i * 0.8) * 3),
          });
        } else {
          const w = G.font.width(m.text) + 10;
          c.fillStyle = 'rgba(0,0,0,0.6)';
          c.fillRect(Math.round(W / 2 - w / 2), Math.round(H * 0.27) - 2, w, 11);
          G.font.draw(c, m.text, W / 2, H * 0.27, m.color, { align: 'center' });
        }
      }
      if (M.state === 'goal' && M.goals.length && M.stateT > 0.4) {
        const g = M.goals[M.goals.length - 1];
        const sc = M.scorer;
        const txt = g.own ? `OWN GOAL - ${g.name} ${g.min}'` : `${sc ? sc.num + ' ' : ''}${g.name} ${g.min}'`;
        const w = G.font.width(txt, 2) + 12;
        c.fillStyle = 'rgba(0,0,0,0.55)';
        c.fillRect(Math.round(W / 2 - w / 2), Math.round(H * 0.3 + 34), w, 18);
        G.font.draw(c, txt, W / 2, Math.round(H * 0.3 + 36), '#ffffff', { align: 'center', scale: 2, shadow: '#000' });
      }
      if (M.card) {
        const txt = 'BOOKED: ' + M.card.name;
        const w = G.font.width(txt) + 16;
        const x = Math.round(W / 2 - w / 2), y = Math.round(H * 0.36);
        c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x, y - 2, w, 12);
        c.fillStyle = '#ffd400'; c.fillRect(x + 3, y - 1, 6, 9);
        G.font.draw(c, txt, x + 12, y, '#ffffff');
      }
    }

    function drawOwnerName(c) {
      let p = M.ball.owner;
      if (!p) return;
      const txt = p.num + ' ' + p.name;
      const w = G.font.width(txt) + 18;
      let x = Math.round(G.W / 2 - w / 2), y = G.H - G.safe.b - 13;
      if (two) {
        const right = V.hudRight || G.W / 2;
        if (right + 4 + w < G.W - G.safe.r - 20) { x = Math.round(right + 4); y = G.safe.t + 3; } else y = (V.hudBottom || G.safe.t + 3) + 3;
      }
      c.fillStyle = 'rgba(0,0,20,0.72)';
      c.fillRect(x, y, w, 10);
      c.drawImage(G.sprites.shirtIcon(p.team.kit), x + 1, y);
      G.font.draw(c, txt, x + 13, y + 2, '#ffffff');
    }

    function drawShootout(c) {
      const so = M.so;
      const rows = M.teams.map((t, i) => ({ t, k: so.kicks[i] }));
      const n = Math.max(5, so.kicks[0].length, so.kicks[1].length);
      const w = 30 + n * 7, x = Math.round(G.W / 2 - w / 2), y = G.safe.t + 3;
      V.hudBottom = y + 22; V.hudRight = x + w;
      c.fillStyle = 'rgba(0,0,0,0.6)';
      c.fillRect(x, y, w, 22);
      rows.forEach((r, i) => {
        G.font.draw(c, r.t.def.id, x + 3, y + 2 + i * 10, '#ffffff');
        for (let j = 0; j < n; j++) {
          const v = r.k[j];
          c.fillStyle = v === true ? '#40e060' : v === false ? '#e04030' : 'rgba(255,255,255,0.25)';
          c.fillRect(x + 25 + j * 7, y + 3 + i * 10, 5, 5);
        }
      });
    }

    function hintBox(c, txt, x, y, col) {
      const w = G.font.width(txt) + 8;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(Math.round(x - w / 2), Math.round(y) - 2, w, 11);
      G.font.draw(c, txt, x, y, col, { align: 'center' });
    }
    /** where a team's hint goes: centred, or over that player's half of the screen */
    function hintX(t, txt) {
      if (!two) return G.W / 2;
      const w = G.font.width(txt) + 8, W = G.W;
      return M.seat(t) === 0 ? G.clamp(W * 0.25, G.safe.l + w / 2 + 2, W / 2 - w / 2 - 2) : G.clamp(W * 0.75, W / 2 + w / 2 + 2, W - G.safe.r - w / 2 - 2);
    }
    function drawRestartHint(c) {
      const R = M.restart;
      if (M.state !== 'restart' || !R || R.phase !== 'ready' || !R.taker) return;
      const t = R.team;
      if (R.type === 'penalty' && t.human < 0 && t.opp.human >= 0) {
        const txt = 'KEEPER: HOLD UP OR DOWN TO DIVE';
        hintBox(c, txt, G.W / 2, G.H * 0.56, '#5ef0ff');
        return;
      }
      if (R.type === 'penalty' && t.human >= 0 && t.opp.human >= 0) {
        const kt = two ? 'KEEPER: DRAG UP OR DOWN TO DIVE' : `P${t.opp.human + 1} KEEPER: HOLD UP OR DOWN TO DIVE`;
        hintBox(c, kt, hintX(t.opp, kt), G.H * (two ? 0.41 : 0.44), t.opp.human === 1 ? '#5ef0ff' : '#ffe14a');
      }
      if (t.human < 0 || t.controlled !== R.taker) return;
      const touch = G.input.lastDevice === 'touch';
      let txt;
      const A = touch ? 'PASS' : 'X', B = touch ? 'SHOOT' : 'C';
      const dG = Math.hypot(M.helpers.attackX(t) - R.x, G.PITCH.CY - R.y);
      if (t.assist) {
        const h = M.assistHint ? M.assistHint(t) : 'PASS';
        txt = R.type === 'kickoff' ? 'TAP TO KICK OFF' : R.type === 'corner' ? 'TAP TO CROSS' : `TAP TO ${h}`;
      } else if (R.type === 'kickoff') txt = touch ? 'PASS TO KICK OFF' : 'PASS (X) TO KICK OFF';
      else if (R.type === 'penalty') txt = 'AIM UP/DOWN - SHOOT!';
      else if (R.type === 'corner') txt = `${A}: CROSS   ${B}: FAR POST`;
      else if (R.type === 'freekick' && dG < 300) txt = `${A}: PASS   ${B}: SHOOT AT GOAL`;
      else txt = `${A}: SHORT   ${B}: LONG`;
      hintBox(c, txt, hintX(t, txt), G.H * (two ? 0.51 : 0.56), two && t.human === 1 ? '#5ef0ff' : '#ffe14a');
    }

    // ---------- snow spray particles ----------
    const parts = [];
    function spawnFx() {
      const snowAmt = Math.max(0.25, cover);
      for (const e of M.fx) {
        const n = Math.round(e.n * snowAmt);
        for (let i = 0; i < n; i++) {
          const a = (e.a == null ? Math.random() * Math.PI * 2 : e.a) + (Math.random() - 0.5) * 1.6;
          const sp = 15 + Math.random() * (e.kind === 'kick' ? 45 : 30);
          parts.push({ x: e.x, y: e.y, z: 1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7, vz: 20 + Math.random() * 40, life: 0.5 + Math.random() * 0.4 });
        }
        if (e.kind === 'net') V.netBulge = { gx: M.netGoal, t: 0 };
        if (e.kind === 'joy') startJoy();
        if (e.kind === 'shake') V.shake = Math.max(V.shake || 0, e.s);
      }
      M.fx.length = 0;
      if (parts.length > 400) parts.splice(0, parts.length - 400);
    }
    function drawParts(c, ox, oy, dt) {
      if (!parts.length) return;
      c.fillStyle = '#f8fbff';
      for (let i = parts.length - 1; i >= 0; i--) {
        const q = parts[i];
        q.life -= dt;
        q.vz -= 160 * dt; q.z += q.vz * dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.z < 0) { q.z = 0; q.vx *= 0.5; q.vy *= 0.5; q.vz = 0; }
        if (q.life <= 0) { parts.splice(i, 1); continue; }
        c.globalAlpha = Math.min(1, q.life * 2.5);
        const px = Math.round(q.x + ox), py = Math.round(q.y + oy);
        if (q.z > 1) { c.fillStyle = 'rgba(40,60,110,0.35)'; c.fillRect(px, py, 1, 1); }
        c.fillStyle = '#ffffff';
        c.fillRect(px, Math.round(py - q.z), 1, 1);
        c.fillStyle = 'rgba(120,140,190,0.5)';
        c.fillRect(px, Math.round(py - q.z) + 1, 1, 1);
      }
      c.globalAlpha = 1;
    }

    // ---------- confetti and fireworks ----------
    const joy = [];
    function startJoy() {
      const t = M.goalTeam || M.teams[0], W = G.W, H = G.H;
      const cols = [t.kit.shirt, t.kit.shirt2, '#ffd23a', '#ffffff', '#ff70ff', '#40c8ff', '#40ff70'];
      for (let i = 0; i < 110; i++) joy.push({ x: Math.random() * W, y: -Math.random() * H * 0.5, vx: G.rand(-12, 12), vy: G.rand(25, 60), c: G.pick(cols), s: Math.random() < 0.7 ? 2 : 1, life: 3.2, g: 0, delay: 0 });
      for (let k = 0; k < 3; k++) {
        const cx = W * (0.2 + 0.3 * k) + G.rand(-20, 20), cy = H * G.rand(0.16, 0.36), col = G.pick(cols.slice(2));
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2, sp = G.rand(38, 66);
          joy.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: i % 3 ? col : '#ffffff', s: 1, life: 1.1, g: 55, delay: 0.15 + k * 0.35 });
        }
      }
    }
    function drawJoy(c, dt) {
      for (let i = joy.length - 1; i >= 0; i--) {
        const q = joy[i];
        if (q.delay > 0) { q.delay -= dt; continue; }
        q.life -= dt;
        if (q.life <= 0 || q.y > G.H + 4) { joy.splice(i, 1); continue; }
        q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (!q.g) q.vx += Math.sin(q.y * 0.08 + i) * 10 * dt;
        c.globalAlpha = Math.min(1, q.life * 2);
        c.fillStyle = q.c;
        c.fillRect(Math.round(q.x), Math.round(q.y), q.s, q.s);
      }
      c.globalAlpha = 1;
    }

    // ---------- corner flags & snowmen ----------
    function drawCornerFlags(c, ox, oy, t) {
      for (const [fx, fy] of [[0, 0], [PW, 0], [0, PH], [PW, PH]]) {
        const x = Math.round(fx + ox), y = Math.round(fy + oy);
        if (x < -12 || x > G.W + 12 || y < -2 || y > G.H + 14) continue;
        c.fillStyle = '#1a1c2c'; c.fillRect(x - 1, y - 11, 3, 12);
        c.fillStyle = '#f4f4f4'; c.fillRect(x, y - 10, 1, 11);
        const wave = Math.floor(t * 5 + fx * 0.01) % 2;
        c.fillStyle = '#1a1c2c'; c.fillRect(x + 1, y - 11, 5, 5);
        c.fillStyle = '#ffd23a'; c.fillRect(x + 1, y - 10, 4 - wave, 3);
        c.fillStyle = '#d4202a'; c.fillRect(x + 1, y - 10, 2, 1); c.fillRect(x + 3 - wave, y - 9, 2, 1);
      }
    }
    const scarfOf = (k) => (G.colorDist(k.shirt, '#ffffff') > 90 ? k.shirt : G.colorDist(k.shirt2, '#ffffff') > 90 ? k.shirt2 : k.shorts !== k.shirt && G.colorDist(k.shorts, '#ffffff') > 90 ? k.shorts : '#d4202a');
    const SNOWMEN = [[-28, PH * 0.16, scarfOf(M.teams[0].kit)], [PW + 28, PH * 0.84, scarfOf(M.teams[1].kit)]];
    function drawSnowman(c, x, y, scarf) {
      x = Math.round(x); y = Math.round(y);
      if (x < -12 || x > G.W + 12 || y < -2 || y > G.H + 22) return;
      const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(x + dx, y + dy, w, h); };
      R(-5, -6, 11, 7, '#1a1c2c'); R(-4, -13, 9, 8, '#1a1c2c'); R(-3, -18, 7, 6, '#1a1c2c');
      R(-4, -5, 9, 5, '#f4f8ff'); R(-3, -6, 7, 1, '#f4f8ff');
      R(-3, -12, 7, 7, '#f4f8ff');
      R(-2, -17, 5, 5, '#f4f8ff');
      R(-1, -15, 1, 1, '#111'); R(1, -15, 1, 1, '#111'); R(0, -14, 2, 1, '#f07d1a');
      R(-3, -12, 7, 2, scarf); R(2, -10, 2, 3, scarf);
      R(0, -9, 1, 1, '#111'); R(0, -7, 1, 1, '#111');
      R(-3, -19, 7, 1, '#111'); R(-2, -22, 5, 3, '#111');
      R(-6, -11, 2, 1, '#6a4020'); R(-7, -12, 1, 1, '#6a4020'); R(5, -11, 2, 1, '#6a4020'); R(7, -12, 1, 1, '#6a4020');
      c.fillStyle = 'rgba(10,20,50,0.25)'; c.fillRect(x - 4, y, 10, 1);
    }

    // ---------- dusk, floodlights and camera flashes ----------
    const TOWERS = [[-MX + 9, 34], [PW + MX - 9, 34], [-MX + 9, PH - 4], [PW + MX - 9, PH - 4]];
    function darkRect(c, x0, y0, x1, y1) {
      x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(G.W, x1); y1 = Math.min(G.H, y1);
      if (x1 > x0 && y1 > y0) c.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    function drawLighting(c, ox, oy, now) {
      const W = G.W, H = G.H;
      const dark = M.dark ? M.dark() : 0;
      const on = M.lightsOn && M.lightsOn();
      if (on && !V.lightsAt) V.lightsAt = now;
      const flicker = on && now - V.lightsAt < 1.4;
      const lampsOn = on && (!flicker || Math.random() < 0.55);
      if (dark > 0.01) {
        if (lampsOn) {
          const px = ox - 26, py = oy - 26, pw = PW + 52, ph = PH + 52;
          c.fillStyle = `rgba(6,10,36,${Math.min(0.8, dark * 1.55)})`;
          darkRect(c, 0, 0, W, py);
          darkRect(c, 0, py + ph, W, H);
          darkRect(c, 0, py, px, py + ph);
          darkRect(c, px + pw, py, W, py + ph);
          c.fillStyle = `rgba(6,10,36,${dark * 0.28})`;
          darkRect(c, px, py, px + pw, py + ph);
        } else {
          c.fillStyle = `rgba(6,10,36,${dark})`;
          c.fillRect(0, 0, W, H);
        }
      }
      // pylons
      for (const [tx, ty] of TOWERS) {
        const x = Math.round(tx + ox), y = Math.round(ty + oy);
        if (x < -30 || x > W + 30 || y < -10 || y > H + 50) continue;
        c.fillStyle = '#22242e';
        c.fillRect(x - 1, y - 30, 2, 30);
        c.fillStyle = '#34363f';
        c.fillRect(x - 8, y - 39, 16, 9);
        for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) {
          c.fillStyle = lampsOn ? '#fffbe0' : '#6c6c76';
          c.fillRect(x - 7 + k * 4, y - 38 + r * 4, 3, 3);
        }
        if (lampsOn) {
          c.globalCompositeOperation = 'lighter';
          const g = c.createRadialGradient(x, y - 34, 2, x, y - 34, 34);
          g.addColorStop(0, 'rgba(255,245,200,0.35)');
          g.addColorStop(1, 'rgba(255,245,200,0)');
          c.fillStyle = g;
          c.fillRect(x - 34, y - 68, 68, 68);
          c.globalCompositeOperation = 'source-over';
        }
      }
      // camera flashes in the stands after a goal
      if (M.state === 'goal' && M.stateT < 3.5) {
        c.fillStyle = '#ffffff';
        for (let i = 0; i < 9; i++) {
          const top = Math.random() < 0.5;
          const wx = -MX + Math.random() * (PW + MX * 2);
          const wy = top ? -MT + Math.random() * (MT - 36) : PH + 36 + Math.random() * (MB - 36);
          const x = Math.round(wx + ox), y = Math.round(wy + oy);
          if (x >= 0 && x < W && y >= 0 && y < H) c.fillRect(x, y, Math.random() < 0.3 ? 2 : 1, 1);
        }
      }
    }

    // ---------- first-time controls guide ----------
    const gKey = two ? 'guideSeen2p' : 'guideSeen';
    V.guide = !M.demo && M.teams[0].human === 0 && G.store.get(gKey, 0) < (two ? 2 : 3);
    if (V.guide) G.store.set(gKey, G.store.get(gKey, 0) + 1);
    V.guideT = 0;
    V.guideFades = [0, 0];
    function drawGuide2(c, dt) {
      const W = G.W, H = G.H;
      const label = (txt, x, y, col, seat) => {
        const w = G.font.width(txt) + 8;
        if (seat === 0) x = G.clamp(x, G.safe.l + w / 2 + 1, W / 2 - w / 2 - 2);
        else if (seat === 1) x = G.clamp(x, W / 2 + w / 2 + 2, W - G.safe.r - w / 2 - 1);
        c.fillStyle = 'rgba(0,0,30,0.75)';
        c.fillRect(Math.round(x - w / 2), Math.round(y - 2), w, 11);
        G.font.draw(c, txt, x, y, col, { align: 'center' });
      };
      let live = false;
      for (const seat of [0, 1]) {
        const bt = V.buttons2(seat), t = bt.t, i = t.i;
        const acted = M.stats.passes[i] + M.stats.shots[i] + M.stats.tackles[i] > 0;
        if (V.guideT > 25 || (acted && V.guideT > 3)) V.guideFades[seat] = Math.min(1, V.guideFades[seat] + dt * 2);
        const a = 1 - V.guideFades[seat];
        if (a <= 0) continue;
        live = true;
        c.globalAlpha = a;
        const col = MARK[t.human], SR = stickR(t);
        const sx = seat === 0 ? G.safe.l + SR + 20 : W - G.safe.r - SR - 20, sy = H - G.safe.b - SR - 18;
        label('DRAG HERE TO RUN', sx, sy - SR - 12, col, seat);
        c.fillStyle = col;
        for (let k = 0; k < 2; k++) c.fillRect(sx - 1, sy - SR - 3 + k * 4, 2, 2);
        if (t.assist) label('TAP: PASS / SHOOT', bt.B.x, bt.B.y - bt.B.r - 13, col, seat);
        else {
          label('SHOOT / SLIDE', bt.B.x, bt.B.y - bt.B.r - 13, '#ff9a8a', seat);
          const wA = G.font.width('PASS / SWAP') + 8, lim = bt.B.x - bt.B.r - 2 - wA / 2;
          label('PASS / SWAP', seat === 0 ? Math.min(bt.A.x, lim) : Math.max(bt.A.x, bt.B.x + bt.B.r + 2 + wA / 2), bt.A.y - bt.A.r - 13, '#8fc8ff', seat);
        }
      }
      c.globalAlpha = 1 - Math.min(V.guideFades[0], V.guideFades[1]);
      label('PAUSE', W - G.safe.r - 28, G.safe.t + 18, '#ffffff');
      c.globalAlpha = 1;
      if (!live) V.guide = false;
    }
    function drawGuide(c, dt) {
      if (!V.guide) return;
      if (!M.paused) V.guideT += dt;
      if (two) { drawGuide2(c, dt); return; }
      const acted = M.stats.passes[0] + M.stats.shots[0] + M.stats.tackles[0] > 0;
      if (V.guideT > 25 || (acted && V.guideT > 3)) { V.guideFade = (V.guideFade || 0) + dt * 2; if (V.guideFade >= 1) { V.guide = false; return; } }
      const a = 1 - (V.guideFade || 0);
      const W = G.W, H = G.H;
      c.globalAlpha = a;
      const label = (txt, x, y, col = '#ffffff') => {
        const w = G.font.width(txt) + 8;
        c.fillStyle = 'rgba(0,0,30,0.75)';
        c.fillRect(Math.round(x - w / 2), Math.round(y - 2), w, 11);
        G.font.draw(c, txt, x, y, col, { align: 'center' });
      };
      if (G.input.touchSeen) {
        const bt = V.buttons();
        const sx = G.safe.l + G.input.STICK_R + 20, sy = H - G.safe.b - G.input.STICK_R - 18;
        label('DRAG HERE TO RUN', Math.max(52, sx + 10), sy - 34, '#ffd23a');
        c.fillStyle = '#ffd23a';
        for (let i = 0; i < 3; i++) c.fillRect(sx - 1, sy - 26 + i * 4, 2, 2);
        const wA = G.font.width('PASS / SWAP') + 8, wB = G.font.width('SHOOT (HOLD) / SLIDE') + 8;
        if (padTeam(0) && padTeam(0).assist) label('TAP: PASS / SHOOT', Math.min(bt.B.x, W - G.safe.r - (G.font.width('TAP: PASS / SHOOT') + 8) / 2 - 2), bt.B.y - bt.B.r - 13, '#ffd23a');
        else {
          label('PASS / SWAP', bt.A.x - bt.A.r - 6 - wA / 2, bt.A.y - 4, '#8fc8ff');
          label('SHOOT (HOLD) / SLIDE', Math.min(bt.B.x, W - G.safe.r - wB / 2 - 2), bt.B.y - bt.B.r - 13, '#ff9a8a');
        }
        label('PAUSE', W - G.safe.r - 28, G.safe.t + 18);
      } else {
        const lines = ['ARROWS / WASD: RUN', 'X: PASS  (NO BALL: SWAP)', 'C: SHOOT - HOLD FOR POWER', 'C WITHOUT BALL: SLIDE TACKLE', 'STEER AFTER THE KICK = CURL', 'P / ESC: PAUSE'];
        const w = 170, h = lines.length * 9 + 8;
        const x = Math.round(W / 2 - w / 2), y = Math.round(H - G.safe.b - h - 15);
        c.fillStyle = 'rgba(0,0,30,0.78)';
        c.fillRect(x, y, w, h);
        lines.forEach((l, i) => G.font.draw(c, l, W / 2, y + 5 + i * 9, i === 0 ? '#ffd23a' : '#ffffff', { align: 'center' }));
      }
      c.globalAlpha = 1;
    }

    // ---------- main render ----------
    V.render = function (c) {
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, now - V.last);
      V.last = now;
      if (V.netBulge) V.netBulge.t += dt;
      if (V.flakesFor !== G.W + 'x' + G.H) resetFlakes();
      applyWear(dt);
      const prevCx = V.cam.x, prevCy = V.cam.y;
      updateCamera(dt, false);
      const W = G.W, H = G.H;
      spawnFx();
      let shx = 0, shy = 0;
      if (V.shake > 0) {
        shx = Math.round((Math.random() * 2 - 1) * V.shake); shy = Math.round((Math.random() * 2 - 1) * V.shake);
        V.shake = Math.max(0, V.shake - dt * 7);
      }
      const ox = Math.round(W / 2 - V.cam.x) + shx, oy = Math.round(H / 2 - V.cam.y) + shy;

      // stands (bob when excited)
      V.crowdT -= dt;
      if (V.crowdT <= 0) {
        const hot = M.state === 'goal' || M.excite > 0.75;
        V.crowdT = hot ? 0.14 : 0.6;
        V.crowdFrame = hot ? 1 - V.crowdFrame : 0;
      }
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
      c.drawImage(V.crowdFrame ? bgB : bgA, ox - MX, oy - MT);
      c.drawImage(snowCv, ox - SM, oy - SM);
      c.globalAlpha = M.lineVis == null ? 1 : M.lineVis;
      c.drawImage(linesCv, ox - LM, oy - LM);
      c.globalAlpha = 1;

      // goals (behind players), corner flags and snowmen
      drawGoal(c, 0, ox, oy);
      drawGoal(c, PW, ox, oy);
      drawCornerFlags(c, ox, oy, now);
      for (const sm of SNOWMEN) drawSnowman(c, sm[0] + ox, sm[1] + oy, sm[2]);

      // a ring at the feet of the human-controlled player(s)
      for (const t of M.teams) {
        if (t.human < 0 || !t.controlled || M.state === 'replay' || M.demo) continue;
        const p = t.controlled;
        if (p.state === 'lie' || p.state === 'slide') continue;
        const x = Math.round(p.x + ox), y = Math.round(p.y + oy);
        const ring = (dx, dy) => {
          c.fillRect(x - 3 + dx, y - 3 + dy, 7, 1); c.fillRect(x - 3 + dx, y + 1 + dy, 7, 1);
          c.fillRect(x - 5 + dx, y - 2 + dy, 2, 1); c.fillRect(x + 4 + dx, y - 2 + dy, 2, 1);
          c.fillRect(x - 5 + dx, y + dy, 2, 1); c.fillRect(x + 4 + dx, y + dy, 2, 1);
          c.fillRect(x - 6 + dx, y - 1 + dy, 1, 1); c.fillRect(x + 6 + dx, y - 1 + dy, 1, 1);
        };
        c.fillStyle = 'rgba(20,24,50,0.75)';
        ring(0, 1); ring(0, -1); ring(1, 0); ring(-1, 0);
        c.fillStyle = t.human === 0 ? '#ffd21a' : '#3ee0ff';
        ring(0, 0);
      }

      // shadows (four faint ones under floodlights)
      const lit = M.lightsOn && M.lightsOn();
      c.fillStyle = lit ? 'rgba(10,20,50,0.14)' : 'rgba(10,20,50,0.28)';
      for (const p of M.players) {
        const x = Math.round(p.x + ox), y = Math.round(p.y + oy);
        if (x < -20 || x > W + 20 || y < -20 || y > H + 30) continue;
        if (p.state === 'lie' || p.state === 'slide' || p.state === 'getup') c.fillRect(x - 6, y - 1, 13, 2);
        else if (lit) {
          c.fillRect(x - 5, y - 2, 4, 1); c.fillRect(x + 2, y - 2, 4, 1);
          c.fillRect(x - 5, y, 4, 1); c.fillRect(x + 2, y, 4, 1);
        } else c.fillRect(x - 3 + 1, y - 1, 6, 2);
      }
      const b = M.ball;
      const bsx = Math.round(b.x + ox), bsy = Math.round(b.y + oy);
      c.fillStyle = 'rgba(10,20,50,0.35)';
      c.fillRect(bsx - 1, bsy, 3, 1);

      // the referee's shadow
      if (M.ref) { c.fillStyle = 'rgba(10,20,50,0.25)'; c.fillRect(Math.round(M.ref.x + ox) - 2, Math.round(M.ref.y + oy) - 1, 6, 2); }

      // sprites, y-sorted
      const list = M.players.slice();
      if (M.ref) list.push(M.ref);
      list.sort((a, b2) => a.y - b2.y);
      let ballDrawn = false;
      const ballY = b.y + (b.owner && b.owner.state === 'hold' ? 1 : 0);
      for (const p of list) {
        if (!ballDrawn && ballY < p.y) { drawBall(c, b, ox, oy); ballDrawn = true; }
        const x = Math.round(p.x + ox), y = Math.round(p.y + oy);
        if (x < -20 || x > W + 20 || y < -10 || y > H + 30) continue;
        c.drawImage(playerSprite(p), x - G.sprites.AX, y - G.sprites.AY);
      }
      if (!ballDrawn) drawBall(c, b, ox, oy);
      drawParts(c, ox, oy, dt);

      // markers for human-controlled players
      for (const t of M.teams) {
        if (t.human < 0 || !t.controlled || M.state === 'replay') continue;
        const p = t.controlled;
        const x = Math.round(p.x + ox), y = Math.round(p.y + oy);
        const my = y - (p.state === 'lie' || p.state === 'slide' ? 9 : 21);
        c.fillStyle = '#14182e';
        c.fillRect(x - 4, my - 1, 9, 3); c.fillRect(x - 3, my + 2, 7, 1); c.fillRect(x - 2, my + 3, 5, 1); c.fillRect(x - 1, my + 4, 3, 1);
        c.fillStyle = t.human === 0 ? '#ffd21a' : '#3ee0ff';
        c.fillRect(x - 3, my, 7, 1); c.fillRect(x - 2, my + 1, 5, 1); c.fillRect(x - 1, my + 2, 3, 1); c.fillRect(x, my + 3, 1, 1);
        if (p.charging) {
          const f = Math.min(1, p.charge / 0.55);
          c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x - 7, my - 5, 14, 4);
          c.fillStyle = f < 0.5 ? '#40e060' : f < 0.85 ? '#ffd23a' : '#ff4030';
          c.fillRect(x - 6, my - 4, Math.max(1, Math.round(12 * f)), 2);
        }
      }

      // snowfall (screen space, parallax)
      if (V.flakes.length) {
        const cdx = V.cam.x - prevCx, cdy = V.cam.y - prevCy;
        const wind = M.weather.wind * (M.windDir || 1);
        c.fillStyle = 'rgba(250,252,255,0.85)';
        for (const f of V.flakes) {
          f.y += (14 + 16 * f.z) * dt - cdy * f.z * 0.35;
          f.x += (wind * f.z * 0.6 + Math.sin(now * 1.6 + f.ph) * 5) * dt - cdx * f.z * 0.35;
          if (f.y > H) { f.y -= H + 2; f.x = Math.random() * W; }
          if (f.y < -2) f.y += H + 2;
          if (f.x > W) f.x -= W; if (f.x < 0) f.x += W;
          const s = f.z > 1.35 ? 2 : 1;
          c.fillRect(Math.round(f.x), Math.round(f.y), s, s);
        }
        if (M.weather.fall > 300) { c.fillStyle = 'rgba(225,230,240,0.13)'; c.fillRect(0, 0, W, H); }
      }

      drawLighting(c, ox, oy, now);
      if (joy.length) drawJoy(c, dt);

      // HUD
      if (M.state === 'replay') {
        c.fillStyle = 'rgba(0,0,0,0.12)';
        for (let y = 0; y < H; y += 2) c.fillRect(0, y, W, 1);
        if ((G.frame >> 4) & 1) G.font.draw(c, 'REPLAY', W - G.safe.r - 8, G.safe.t + 6, '#ff4040', { align: 'right', scale: 2, shadow: '#000' });
        G.font.draw(c, G.input.touchSeen ? 'TAP TO SKIP' : 'PRESS FIRE TO SKIP', W / 2, H - G.safe.b - 12, '#ffffff', { align: 'center', shadow: '#000' });
        return;
      }
      drawScore(c);
      if (M.so) drawShootout(c);
      else if (W >= 280) drawRadar(c);
      if (!M.demo) drawPauseIcon(c);
      drawMessages(c);
      drawOwnerName(c);
      drawRestartHint(c);
      if (G.input.touchSeen && !M.demo && M.state !== 'halftime' && M.state !== 'fulltime') drawTouch(c);
      if (M.state !== 'halftime' && M.state !== 'fulltime' && M.state !== 'prepens') drawGuide(c, dt);
    };

    V.snapCamera();
    return V;
  };
})();
