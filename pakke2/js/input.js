'use strict';
/* Input: multitouch pointers, keyboard, gamepad and shake, dispatched straight to the current scene. */
(function () {
  const G = window.G;

  const KEYS = {
    left: ['KeyZ', 'ShiftLeft', 'ArrowLeft', 'KeyA', 'ControlLeft'],
    right: ['KeyM', 'Slash', 'ShiftRight', 'ArrowRight', 'KeyL', 'ControlRight'],
    plunger: ['Space', 'Enter', 'ArrowDown', 'NumpadEnter'],
    nudge: ['KeyX', 'ArrowUp', 'KeyN'],
    pause: ['KeyP', 'Escape'],
  };
  const keyIs = (code, what) => KEYS[what].indexOf(code) >= 0;

  const I = (G.input = {
    pointers: new Map(),
    touchSeen: false,
    lastDevice: 'keyboard',
    onGesture: null,
    keyIs,
    gpPrev: [],
    shakeCool: 0,

    toGame(e) {
      const r = G.canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * G.W, y: ((e.clientY - r.top) / r.height) * G.H };
    },

    init() {
      const cv = G.canvas;
      try { if (window.matchMedia('(pointer: coarse)').matches) { I.touchSeen = true; I.lastDevice = 'touch'; } } catch (e) { /* ignore */ }
      const gesture = () => { if (I.onGesture) I.onGesture(); };
      window.addEventListener('keydown', (e) => {
        if (/^Arrow|Space|Tab/.test(e.code)) e.preventDefault();
        I.lastDevice = 'keyboard';
        gesture();
        if (e.repeat) return;
        if (G.scene && G.scene.onKey) G.scene.onKey(e.code, true, e);
      });
      window.addEventListener('keyup', (e) => { if (G.scene && G.scene.onKey) G.scene.onKey(e.code, false, e); });
      window.addEventListener('blur', () => I.releaseAll());
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
      document.addEventListener('gesturestart', (e) => e.preventDefault());

      cv.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        const p = I.toGame(e);
        if (e.pointerType !== 'mouse') { I.touchSeen = true; I.lastDevice = 'touch'; } else I.lastDevice = 'mouse';
        const ptr = { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y, cy0: e.clientY, t0: performance.now(), role: null, swiped: false, type: e.pointerType };
        I.pointers.set(e.pointerId, ptr);
        gesture();
        if (G.scene && G.scene.onPointerDown) G.scene.onPointerDown(ptr);
      }, { passive: false });
      cv.addEventListener('pointermove', (e) => {
        const ptr = I.pointers.get(e.pointerId);
        if (!ptr) return;
        const p = I.toGame(e);
        ptr.x = p.x; ptr.y = p.y;
        // quick upward swipe = nudge
        if (!ptr.swiped && performance.now() - ptr.t0 < 260 && ptr.cy0 - e.clientY > Math.max(36, window.innerHeight * 0.06)) {
          ptr.swiped = true;
          if (G.scene && G.scene.onSwipe) G.scene.onSwipe(ptr, (ptr.x - ptr.x0) / Math.max(1, ptr.y0 - ptr.y));
        }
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

      // shake to nudge (Android Chrome delivers devicemotion without a permission prompt)
      window.addEventListener('devicemotion', (e) => {
        if (!G.settings.shake || I.shakeCool > 0) return;
        const a = e.acceleration;
        if (!a || a.x == null) return;
        const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
        if (m > 15) {
          I.shakeCool = 0.5;
          if (G.scene && G.scene.onShake) G.scene.onShake(G.clamp((a.x || 0) / 20, -1, 1));
        }
      });
    },

    releaseAll() {
      for (const ptr of [...I.pointers.values()]) {
        I.pointers.delete(ptr.id);
        if (G.scene && G.scene.onPointerUp) G.scene.onPointerUp(ptr, true);
      }
      if (G.scene && G.scene.onReleaseAll) G.scene.onReleaseAll();
    },

    poll(dt) {
      if (I.shakeCool > 0) I.shakeCool -= dt;
      // gamepads: edge-detect buttons and forward as pseudo key codes
      let pads = [];
      try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
      for (let gi = 0; gi < (pads ? pads.length : 0); gi++) {
        const gp = pads[gi];
        if (!gp) continue;
        const prev = I.gpPrev[gi] || [];
        const now = gp.buttons.map((b) => !!(b && (b.pressed || b.value > 0.5)));
        const ax = gp.axes[1] || 0;
        now[100] = ax < -0.6; now[101] = ax > 0.6;
        const map = { 4: 'GpLeft', 6: 'GpLeft', 5: 'GpRight', 7: 'GpRight', 0: 'GpA', 1: 'GpNudge', 3: 'GpNudge', 9: 'GpPause', 8: 'GpBack', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight', 100: 'ArrowUp', 101: 'ArrowDown' };
        for (const k in map) {
          const i = +k;
          if (!!now[i] !== !!prev[i]) {
            I.lastDevice = 'gamepad';
            if (I.onGesture && now[i]) I.onGesture();
            if (G.scene && G.scene.onKey) G.scene.onKey(map[k], !!now[i]);
          }
        }
        I.gpPrev[gi] = now;
      }
    },
  });
  KEYS.left.push('GpLeft'); KEYS.right.push('GpRight'); KEYS.plunger.push('GpA'); KEYS.nudge.push('GpNudge'); KEYS.pause.push('GpPause');
  G.KEYS = KEYS;
})();
