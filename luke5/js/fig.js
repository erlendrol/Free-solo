'use strict';
/* Athletes: a small articulated figure (metres, facing right, y down) painted into cached pictures per pose.
   Side view (jumper, skater, biathlete) and back view (slalom). Colours come from the seat. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  const shade = (c, f) => G.shade(c, f);
  const D = { torso: 0.52, uarm: 0.29, farm: 0.27, thigh: 0.44, shin: 0.45, head: 0.105 };

  // forward kinematics: P = pose; returns joints in metres relative to the hip
  function joints(P) {
    const t = P.torso || 0;
    const S = [Math.sin(t) * D.torso, -Math.cos(t) * D.torso];
    const hd = t + (P.head || 0);
    const C = [S[0] + Math.sin(hd) * 0.17 + Math.cos(hd) * 0.02, S[1] - Math.cos(hd) * 0.17];
    const leg = (th, kn, an) => {
      const K = [Math.sin(th) * D.thigh, Math.cos(th) * D.thigh];
      const s = th - kn;
      const A = [K[0] + Math.sin(s) * D.shin, K[1] + Math.cos(s) * D.shin];
      const fa = an == null ? 0 : an;
      const T = [A[0] + Math.cos(fa) * 0.2, A[1] + Math.sin(fa) * 0.2];
      const Hh = [A[0] - Math.cos(fa) * 0.06, A[1] - Math.sin(fa) * 0.06];
      return { K, A, T, H: Hh, fa };
    };
    const arm = (ua, el) => {
      const E = [S[0] + Math.sin(ua) * D.uarm, S[1] + Math.cos(ua) * D.uarm];
      const W = [E[0] + Math.sin(ua + el) * D.farm, E[1] + Math.cos(ua + el) * D.farm];
      return { E, W };
    };
    return { S, C, L: leg(P.lt, P.lk, P.la), R: leg(P.rt, P.rk, P.ra), AL: arm(P.lu, P.le), AR: arm(P.ru, P.re) };
  }
  G.figJoints = joints;
  // the lowest point of the feet below the hip (metres), plus the blade/ski thickness
  G.figFootY = (P, extra) => { const J = joints(P); return Math.max(J.L.A[1], J.R.A[1]) + (extra == null ? 0.07 : extra); };

  function seg(x, a, b, w, col) {
    x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round';
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
  }
  function seg2(x, a, b, c, w, col) {
    x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(c[0], c[1]); x.stroke();
  }

  // gear: 'jump' (long skis, helmet), 'skate' (blades, hood), 'xc' (short skis, poles, rifle, hat)
  function paintSide(x, P, look) {
    const J = joints(P);
    const col = look.col, dk = look.dark, lt = look.light;
    const far = shade(col, -0.35), near = col;
    const gear = look.gear;
    // skis first (behind everything)
    if (gear === 'jump' || gear === 'xc') {
      const L = gear === 'jump' ? 2.45 : 1.85;
      const skis = [[J.L, P.lsa == null ? J.L.fa : P.lsa, far], [J.R, P.rsa == null ? J.R.fa : P.rsa, near]];
      for (const [leg, ang, c] of skis) {
        const back = gear === 'jump' ? 0.75 : 0.85;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const bx = leg.A[0] + 0.03 * ca, by = leg.A[1] + 0.03 * sa + 0.045;
        const p0 = [bx - ca * back, by - sa * back], p1 = [bx + ca * (L - back), by + sa * (L - back)];
        x.strokeStyle = gear === 'jump' ? (c === near ? '#20242e' : '#151820') : (c === near ? '#d8d0c0' : '#a8a090');
        x.lineWidth = 0.05; x.lineCap = 'round';
        x.beginPath(); x.moveTo(p0[0], p0[1]); x.lineTo(p1[0], p1[1]);
        // the tip curls up
        x.quadraticCurveTo(p1[0] + ca * 0.12, p1[1] + sa * 0.12, p1[0] + ca * 0.16 + sa * 0.07, p1[1] + sa * 0.16 - ca * 0.07);
        x.stroke();
        if (gear === 'jump') { x.strokeStyle = c === near ? lt : shade(lt, -0.3); x.lineWidth = 0.012; x.beginPath(); x.moveTo(p0[0] + ca * 0.3, p0[1] + sa * 0.3 - 0.018); x.lineTo(p1[0] - ca * 0.2, p1[1] - sa * 0.2 - 0.018); x.stroke(); }
      }
    }
    // poles behind (xc)
    if (gear === 'xc' && P.poles !== false) {
      for (const [arm, c] of [[J.AL, '#2a2a30'], [J.AR, '#3a3a44']]) {
        const pa = arm.pa != null ? arm.pa : (P.pole || 0.5);
        const W = arm.W, end = [W[0] - Math.sin(pa) * 1.35, W[1] + Math.cos(pa) * 1.35];
        seg(x, [W[0] + Math.sin(pa) * 0.1, W[1] - Math.cos(pa) * 0.1], end, 0.022, c);
      }
    }
    // far arm and leg
    seg2(x, J.S, J.AL.E, J.AL.W, 0.085, far);
    seg2(x, [0, 0], J.L.K, J.L.A, 0.13, far);
    boot(x, J.L, gear, true);
    // torso
    x.strokeStyle = col; x.lineWidth = 0.2; x.lineCap = 'round';
    x.beginPath(); x.moveTo(0, -0.02); x.lineTo(J.S[0] * 0.92, J.S[1] * 0.92); x.stroke();
    // a stripe and the bib
    const tx = J.S[0], ty = J.S[1];
    x.strokeStyle = lt; x.lineWidth = 0.04;
    x.beginPath(); x.moveTo(tx * 0.15 - 0.04 * Math.cos(P.torso || 0), ty * 0.15); x.lineTo(tx * 0.8 - 0.06 * Math.cos(P.torso || 0), ty * 0.8); x.stroke();
    if (look.bib) {
      x.save(); x.translate(tx * 0.5, ty * 0.5); x.rotate(P.torso || 0);
      x.fillStyle = '#f4f4f0'; x.fillRect(-0.03, -0.12, 0.13, 0.2);
      x.fillStyle = '#1a1a2a'; x.font = '900 0.11px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(look.bib), 0.035, -0.015);
      x.restore();
    }
    if (gear === 'xc' && look.rifle !== false) {
      x.save(); x.translate(tx * 0.55, ty * 0.55); x.rotate((P.torso || 0) - 0.5);
      x.fillStyle = '#3a2a20'; x.fillRect(-0.32, -0.16, 0.62, 0.05); x.fillStyle = '#18181c'; x.fillRect(-0.32, -0.15, 0.25, 0.03);
      x.restore();
    }
    // head with hat/helmet
    const C = J.C;
    x.fillStyle = look.skin || '#f0c8a8';
    x.beginPath(); x.arc(C[0], C[1], D.head, 0, TAU); x.fill();
    if (gear === 'jump') {
      x.fillStyle = look.helmet || lt;
      x.beginPath(); x.arc(C[0], C[1] - 0.01, D.head * 1.12, Math.PI * 0.85, Math.PI * 2.15); x.fill();
      x.fillStyle = '#20283a'; x.fillRect(C[0] + 0.02, C[1] - 0.03, 0.1, 0.045);
      x.fillStyle = 'rgba(160,220,255,0.7)'; x.fillRect(C[0] + 0.05, C[1] - 0.025, 0.06, 0.02);
    } else if (gear === 'skate') {
      x.fillStyle = col;
      x.beginPath(); x.arc(C[0] - 0.005, C[1] - 0.005, D.head * 1.06, Math.PI * 0.7, Math.PI * 2.1); x.fill();
      x.fillStyle = 'rgba(30,30,40,0.85)'; x.fillRect(C[0] + 0.03, C[1] - 0.03, 0.085, 0.03);
    } else {
      // knitted hat with a pompom and a headband stripe
      x.fillStyle = look.hat || col;
      x.beginPath(); x.arc(C[0], C[1] - 0.02, D.head * 1.04, Math.PI * 0.9, Math.PI * 2.1); x.fill();
      x.fillStyle = '#f2efe6'; x.fillRect(C[0] - 0.11, C[1] - 0.04, 0.22, 0.025);
      x.beginPath(); x.arc(C[0] - 0.03, C[1] - 0.14, 0.04, 0, TAU); x.fill();
    }
    // near leg and arm
    seg2(x, [0, 0], J.R.K, J.R.A, 0.14, near);
    // knee highlight
    x.fillStyle = shade(col, 0.2); x.beginPath(); x.arc(J.R.K[0], J.R.K[1], 0.04, 0, TAU); x.fill();
    boot(x, J.R, gear, false);
    seg2(x, J.S, J.AR.E, J.AR.W, 0.09, shade(col, 0.08));
    x.fillStyle = look.glove || dk;
    x.beginPath(); x.arc(J.AR.W[0], J.AR.W[1], 0.05, 0, TAU); x.fill();
    x.beginPath(); x.arc(J.AL.W[0], J.AL.W[1], 0.045, 0, TAU); x.fillStyle = shade(look.glove || dk, -0.3); x.fill();
  }
  function boot(x, leg, gear, far) {
    const A = leg.A, fa = leg.fa, ca = Math.cos(fa), sa = Math.sin(fa);
    x.fillStyle = far ? '#14141a' : '#24242c';
    x.save(); x.translate(A[0], A[1]); x.rotate(fa);
    x.fillRect(-0.07, -0.06, 0.27, 0.1);
    if (gear === 'skate') {
      x.fillStyle = far ? '#8a92a0' : '#d8e0ec';
      x.fillRect(-0.16, 0.05, 0.5, 0.022);
      x.fillStyle = far ? '#40444e' : '#5a606c'; x.fillRect(-0.04, 0.035, 0.02, 0.02); x.fillRect(0.14, 0.035, 0.02, 0.02);
    }
    x.restore();
    void ca; void sa;
  }

  // back view (slalom): lean -1..1 (to the right +), tuck 0..1, plow, pole phase
  function paintBack(x, P, look) {
    const col = look.col, lt = look.light, dk = look.dark;
    const lean = P.lean || 0, tuck = P.tuck || 0, plow = !!P.plow;
    x.save();
    x.rotate(lean * 0.55);
    const hipY = -0.78 + tuck * 0.3, hipX = -lean * 0.12;
    const kneeDx = lean * 0.16;
    const stance = plow ? 0.32 : 0.17;
    // skis seen from behind: two narrow quads going up the screen (away from us)
    for (const s of [-1, 1]) {
      const fx = s * stance;
      const tipX = plow ? fx * 0.25 : fx + lean * 0.05;
      x.fillStyle = '#1c1c24';
      x.beginPath(); x.moveTo(fx - 0.045, 0.03); x.lineTo(fx + 0.045, 0.03); x.lineTo(tipX + 0.025, -0.42); x.lineTo(tipX - 0.025, -0.42); x.closePath(); x.fill();
      x.fillStyle = look.ski || '#d22a3a';
      x.fillRect(fx - 0.045, -0.01, 0.09, 0.04);
    }
    // legs (boots, shins, thighs)
    for (const s of [-1, 1]) {
      const fx = s * stance;
      const knee = [fx * 0.8 + kneeDx, -0.36 + tuck * 0.06];
      const hip = [hipX + s * 0.1, hipY];
      x.strokeStyle = shade(col, s > 0 ? -0.1 : -0.25); x.lineWidth = 0.13; x.lineCap = 'round';
      x.beginPath(); x.moveTo(hip[0], hip[1]); x.lineTo(knee[0], knee[1]); x.lineTo(fx, -0.08); x.stroke();
      x.fillStyle = '#20222c'; x.fillRect(fx - 0.07, -0.16, 0.14, 0.17);
      x.fillStyle = lt; x.fillRect(fx - 0.07, -0.12, 0.14, 0.025);
    }
    // torso (back), leaning forward when tucked
    const shY = hipY - 0.5 + tuck * 0.26, shX = hipX - lean * 0.05;
    x.fillStyle = col;
    x.beginPath(); x.moveTo(hipX - 0.15, hipY + 0.04); x.lineTo(hipX + 0.15, hipY + 0.04); x.lineTo(shX + 0.2, shY + 0.06); x.quadraticCurveTo(shX, shY - 0.05, shX - 0.2, shY + 0.06); x.closePath(); x.fill();
    x.fillStyle = shade(col, -0.25); x.fillRect(hipX - 0.15, hipY - 0.02, 0.3, 0.06);
    x.fillStyle = lt; x.fillRect(shX - 0.2, shY + 0.1, 0.4, 0.04);
    if (look.bib) {
      x.fillStyle = '#f4f4f0'; x.fillRect(shX - 0.1, shY + 0.15, 0.2, 0.16);
      x.fillStyle = '#1a1a2a'; x.font = '900 0.12px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(look.bib), shX, shY + 0.235);
    }
    // arms and poles
    const ph = P.pole || 0;
    for (const s of [-1, 1]) {
      const sh = [shX + s * 0.19, shY + 0.08];
      const hand = [shX + s * (0.3 + tuck * -0.12), shY + 0.38 - tuck * 0.05 + (s > 0 ? ph : -ph) * 0.05];
      x.strokeStyle = shade(col, -0.1); x.lineWidth = 0.09; x.lineCap = 'round';
      x.beginPath(); x.moveTo(sh[0], sh[1]); x.lineTo(hand[0], hand[1]); x.stroke();
      x.fillStyle = dk; x.beginPath(); x.arc(hand[0], hand[1], 0.045, 0, TAU); x.fill();
      x.strokeStyle = '#3a3a44'; x.lineWidth = 0.02;
      const pend = tuck > 0.5 ? [hand[0] + s * 0.22, hand[1] + 0.3] : [hand[0] + s * 0.12, hand[1] + 0.62];
      x.beginPath(); x.moveTo(hand[0], hand[1]); x.lineTo(pend[0], pend[1]); x.stroke();
    }
    // helmet from behind
    const hy = shY - 0.13 + tuck * 0.06;
    x.fillStyle = look.helmet || lt;
    x.beginPath(); x.arc(shX, hy, 0.13, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(shX - 0.04, hy - 0.05, 0.05, 0, TAU); x.fill();
    x.fillStyle = '#1a1a24'; x.fillRect(shX - 0.13, hy + 0.01, 0.26, 0.04);
    x.restore();
  }

  // cached sprite of a pose. box: metres around the hip/feet covered by the picture.
  const cache = new Map();
  const BOX = { side: { l: 1.6, r: 2.6, t: 1.35, b: 1.05 }, back: { l: 1.0, r: 1.0, t: 1.5, b: 0.25 } };
  G.fig = {
    side(P, look, ppm) { return pic('s', P, look, ppm, BOX.side, paintSide); },
    back(P, look, ppm) { return pic('b', P, look, ppm, BOX.back, paintBack); },
    // draw a cached figure with its anchor (hip for side, feet for back) at x, y; optional rotation
    draw(ctx, e, x, y, rot) {
      const k = G.rs, w = e.c.width / k, h = e.c.height / k;
      if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(e.c, -e.ax, -e.ay, w, h); ctx.restore(); }
      else ctx.drawImage(e.c, x - e.ax, y - e.ay, w, h);
    },
    paintSide, paintBack, joints,
    clear() { cache.clear(); },
  };
  function q(v, s) { return v == null ? 'n' : Math.round(v / s); }
  function pic(kind, P, look, ppm, B, paint) {
    const k = G.rs, ppmQ = Math.max(4, Math.round(G.pq(ppm)));
    const key = [kind, look.key, ppmQ, k, q(P.torso, 0.03), q(P.head, 0.05), q(P.lt, 0.03), q(P.lk, 0.03), q(P.la, 0.05), q(P.rt, 0.03), q(P.rk, 0.03), q(P.ra, 0.05),
      q(P.lu, 0.04), q(P.le, 0.05), q(P.ru, 0.04), q(P.re, 0.05), q(P.lsa, 0.03), q(P.rsa, 0.03), q(P.pole, 0.05), q(P.lean, 0.04), q(P.tuck, 0.1), P.plow ? 1 : 0, P.poles === false ? 0 : 1].join('|');
    let e = cache.get(key);
    if (e) { cache.delete(key); cache.set(key, e); e.ax = B.l * ppm; e.ay = B.t * ppm; e.w = (B.l + B.r) * ppm; e.h = (B.t + B.b) * ppm; return e; }
    const c = document.createElement('canvas');
    c.width = Math.ceil((B.l + B.r) * ppmQ * k); c.height = Math.ceil((B.t + B.b) * ppmQ * k);
    const x = c.getContext('2d');
    x.setTransform(ppmQ * k, 0, 0, ppmQ * k, B.l * ppmQ * k, B.t * ppmQ * k);
    paint(x, P, look);
    e = { c, ax: B.l * ppmQ * (ppm / ppmQ), ay: B.t * ppmQ * (ppm / ppmQ), s: ppm / ppmQ };
    // drawn size follows the requested ppm (tiny rescale if ppm was rounded)
    e.ax = B.l * ppm; e.ay = B.t * ppm;
    const w = (B.l + B.r) * ppm, h = (B.t + B.b) * ppm;
    e.w = w; e.h = h;
    cache.set(key, e);
    if (cache.size > 220) cache.delete(cache.keys().next().value);
    return e;
  }
  // draw using the entry's own size (handles the rounding of ppm)
  G.fig.draw = function (ctx, e, x, y, rot) {
    if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(e.c, -e.ax, -e.ay, e.w, e.h); ctx.restore(); }
    else ctx.drawImage(e.c, x - e.ax, y - e.ay, e.w, e.h);
  };
  G.lookOf = function (seat, gear, bib) {
    const S = G.SEATS[seat];
    return { key: seat + gear + (bib || ''), col: S.col, dark: S.dark, light: S.light, gear, bib, helmet: S.light, hat: S.col, skin: ['#f0c8a8', '#e8b898', '#f4d4b8', '#e0b090'][seat], ski: S.col };
  };

  // ---------- poses ----------
  const lerp = G.lerp;
  G.poses = {
    // skating stride cycle, ph 0..1 (two pushes per cycle); lean (curve) tilts the whole figure
    skate(ph, glide) {
      const a = ph * TAU;
      const push = Math.sin(a);           // + = right leg pushing back
      const pl = Math.max(0, -push), pr = Math.max(0, push);
      const P = { torso: 1.3, head: -1.05 };
      // support leg: thigh forward, deep knee; pushing leg: straight out behind
      P.lt = lerp(0.95, -0.35, pl); P.lk = lerp(1.1, 0.12, pl); P.la = lerp(0.0, 0.35, pl);
      P.rt = lerp(0.95, -0.35, pr); P.rk = lerp(1.1, 0.12, pr); P.ra = lerp(0.0, 0.35, pr);
      if (glide) { P.lu = -1.25; P.le = -0.5; P.ru = -1.2; P.re = -0.55; }
      else { P.lu = -0.2 + push * 1.25; P.le = -0.25; P.ru = -0.2 - push * 1.25; P.re = -0.25; }
      return P;
    },
    skateReady(t) { return { torso: 1.05, head: -0.8, lt: 0.6, lk: 1.4, la: 0, rt: -0.2, rk: 0.9, ra: 0.2, lu: 0.6, le: -0.4, ru: -0.4, re: -0.5 + (t || 0) }; },
    // ski jumping
    inrun() { return { torso: 1.38, head: -1.15, lt: 1.2, lk: 2.35, la: 0.0, rt: 1.25, rk: 2.4, ra: 0.0, lu: -1.3, le: 0.1, ru: -1.25, re: 0.15, lsa: 0, rsa: 0 }; },
    takeoff(f) { const P = G.poses.inrun(); P.torso = lerp(1.35, 1.0, f); P.lt = lerp(1.25, 0.2, f); P.lk = lerp(2.4, 0.2, f); P.rt = lerp(1.3, 0.25, f); P.rk = lerp(2.45, 0.25, f); return P; },
    // flight: a = body angle 0..1.08 (0.66 = best). Body nearly parallel to the skis when leaning well.
    flight(a, open) {
      const lean = lerp(0.6, 1.62, G.clamp(a, 0, 1.1) / 1.1);
      const o = open == null ? 1 : open;
      return { torso: lean, head: -0.45 - lean * 0.3, lt: -lean * 0.9, lk: 0.1, la: -0.42 * o, rt: -lean * 0.88, rk: 0.12, ra: -0.36 * o,
        lu: -lean - 0.12 + (1 - o) * 0.6, le: 0.05, ru: -lean - 0.06 + (1 - o) * 0.6, re: 0.05, lsa: -0.42 * o, rsa: -0.34 * o };
    },
    telemark(f) { return { torso: lerp(0.9, 0.25, f), head: -0.35, lt: 0.55, lk: 1.0, la: 0.0, rt: -0.35, rk: 1.25, ra: 0.0, lu: 1.2, le: -0.2, ru: 1.4, re: -0.2, lsa: 0, rsa: 0 }; },
    twofoot(f) { return { torso: lerp(0.9, 0.4, f), head: -0.4, lt: 0.35, lk: 0.9, la: 0, rt: 0.4, rk: 0.95, ra: 0, lu: 0.9, le: -0.2, ru: 1.0, re: -0.3, lsa: 0, rsa: 0 }; },
    fallen(f) { return { torso: lerp(1.2, 1.8, f), head: -0.3, lt: 1.4, lk: 0.3, la: 0.4, rt: 1.1, rk: 0.8, ra: 0.6, lu: -2.0, le: 0.5, ru: 0.8, re: -0.4, lsa: 0.8, rsa: -0.4 }; },
    // biathlon skate skiing
    xc(ph, tuck) {
      if (tuck) return { torso: 1.2, head: -1.0, lt: 1.0, lk: 1.9, la: 0.1, rt: 1.05, rk: 1.95, ra: 0.1, lu: 0.6, le: -1.4, ru: 0.65, re: -1.5, pole: 1.35, lsa: 0.1, rsa: 0.1 };
      const a = ph * TAU, push = Math.sin(a);
      const P = { torso: 0.75 + Math.abs(Math.cos(a)) * 0.15, head: -0.55, lk: 0.7, rk: 0.7 };
      P.lt = 0.3 - Math.max(0, -push) * 0.65 + Math.max(0, push) * 0.1; P.lk = 0.7 - Math.max(0, -push) * 0.4;
      P.rt = 0.3 - Math.max(0, push) * 0.65 + Math.max(0, -push) * 0.1; P.rk = 0.7 - Math.max(0, push) * 0.4;
      P.la = 0.05; P.ra = 0.05;
      const sw = Math.cos(a * 2);
      P.lu = 0.5 + sw * 0.8; P.le = -0.5 - sw * 0.2; P.ru = 0.5 + sw * 0.8; P.re = -0.45 - sw * 0.2;
      P.pole = 0.35 - sw * 0.25;
      P.lsa = 0.0; P.rsa = 0.0;
      return P;
    },
  };
})();
