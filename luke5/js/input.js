'use strict';
/* Input: pointers (any number of fingers, each remembers where it went down), keys and gamepads. Pointer and
   key events are forwarded to the scene; the event scenes read held fingers per zone. */
(function () {
  const G = window.G;

  const I = (G.input = {
    pointers: new Map(),
    keys: new Set(),
    touchSeen: false,
    lastDevice: 'keyboard',
    onGesture: null,
    gpPrev: [],

    toGame(e) {
      const r = G.canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * G.W, y: ((e.clientY - r.top) / Math.max(1, r.height)) * G.H };
    },
    // number of fingers currently down whose zone tag is z
    held(z) { let n = 0; for (const p of I.pointers.values()) if (p.zone === z) n++; return n; },
    keyHeld(codes) { for (const c of codes) if (I.keys.has(c)) return true; return false; },

    init() {
      const cv = G.canvas;
      try { if (window.matchMedia('(pointer: coarse)').matches) { I.touchSeen = true; I.lastDevice = 'touch'; } } catch (e) { /* ignore */ }
      const gesture = () => { if (I.onGesture) I.onGesture(); };
      window.addEventListener('keydown', (e) => {
        if (/^Arrow|Space|Tab/.test(e.code)) e.preventDefault();
        I.lastDevice = 'keyboard';
        gesture();
        if (e.repeat) return;
        I.keys.add(e.code);
        if (G.scene && G.scene.onKey) G.scene.onKey(e.code, true, e);
      });
      window.addEventListener('keyup', (e) => { I.keys.delete(e.code); if (G.scene && G.scene.onKey) G.scene.onKey(e.code, false, e); });
      window.addEventListener('blur', () => I.releaseAll());
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
      document.addEventListener('gesturestart', (e) => e.preventDefault());

      cv.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        const p = I.toGame(e);
        if (e.pointerType !== 'mouse') { I.touchSeen = true; I.lastDevice = 'touch'; } else I.lastDevice = 'mouse';
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const ptr = { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y, t0: performance.now(), type: e.pointerType, zone: null };
        I.pointers.set(e.pointerId, ptr);
        gesture();
        if (G.scene && G.scene.onPointerDown) G.scene.onPointerDown(ptr);
      }, { passive: false });
      cv.addEventListener('pointermove', (e) => {
        const ptr = I.pointers.get(e.pointerId);
        if (!ptr) return;
        const p = I.toGame(e);
        ptr.x = p.x; ptr.y = p.y;
        if (G.scene && G.scene.onPointerMove) G.scene.onPointerMove(ptr);
      });
      const up = (e) => {
        const ptr = I.pointers.get(e.pointerId);
        if (!ptr) return;
        I.pointers.delete(e.pointerId);
        if (G.scene && G.scene.onPointerUp) G.scene.onPointerUp(ptr, e.type === 'pointercancel');
      };
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
      cv.addEventListener('lostpointercapture', up);
      cv.addEventListener('wheel', (e) => { if (G.scene && G.scene.onWheel) { e.preventDefault(); G.scene.onWheel(e.deltaY); } }, { passive: false });
    },

    releaseAll() {
      for (const ptr of [...I.pointers.values()]) {
        I.pointers.delete(ptr.id);
        if (G.scene && G.scene.onPointerUp) G.scene.onPointerUp(ptr, true);
      }
      for (const k of [...I.keys]) { I.keys.delete(k); if (G.scene && G.scene.onKey) G.scene.onKey(k, false); }
    },

    poll() {
      let pads = [];
      try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
      for (let gi = 0; gi < (pads ? pads.length : 0); gi++) {
        const gp = pads[gi];
        if (!gp) continue;
        const prev = I.gpPrev[gi] || [];
        const now = gp.buttons.map((b) => !!(b && (b.pressed || b.value > 0.5)));
        // A = action, B = back, LB/RB = left/right foot, d-pad = arrows, Start = pause
        const map = { 0: 'GpA', 1: 'Escape', 4: 'GpL', 5: 'GpR', 6: 'GpL', 7: 'GpR', 9: 'KeyP', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
        for (const k in map) {
          const i = +k;
          if (!!now[i] !== !!prev[i]) {
            I.lastDevice = 'gamepad';
            const code = map[k] + (gi > 0 && /^Gp/.test(map[k]) ? gi : '');
            if (now[i]) I.keys.add(code); else I.keys.delete(code);
            if (I.onGesture && now[i]) I.onGesture();
            if (G.scene && G.scene.onKey) G.scene.onKey(code, !!now[i], { pad: gi });
          }
        }
        I.gpPrev[gi] = now;
      }
    },
  });
})();
