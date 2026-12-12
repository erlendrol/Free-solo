'use strict';
/* Input: pointers (each finger tracked; the drive scene reads which half of the screen they hold), keyboard,
   gamepads (analog stick + triggers + shoulder buttons) and device tilt. Events also go to the scene for menus. */
(function () {
  const G = window.G;
  const I = (G.input = {
    pointers: new Map(),
    keys: new Set(),
    touchSeen: false,
    lastDevice: 'keyboard',
    onGesture: null,
    gpPrev: [],
    pad: { x: 0, brake: 0, gas: 0, active: false },
    tilt: { ok: false, gamma: 0, beta: 0, zero: null, value: 0 },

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
        const ptr = { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y, t0: performance.now(), type: e.pointerType };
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
      // audio may only start from a user activation: for touch that is pointerup/touchend, not pointerdown
      window.addEventListener('touchend', gesture, { passive: true });
      const up = (e) => {
        if (e.type === 'pointerup') gesture();
        const ptr = I.pointers.get(e.pointerId);
        if (!ptr) return;
        I.pointers.delete(e.pointerId);
        if (G.scene && G.scene.onPointerUp) G.scene.onPointerUp(ptr, e.type === 'pointercancel');
      };
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
      cv.addEventListener('lostpointercapture', up);
      cv.addEventListener('wheel', (e) => { if (G.scene && G.scene.onWheel) { e.preventDefault(); G.scene.onWheel(e.deltaY); } }, { passive: false });
      window.addEventListener('deviceorientation', (e) => {
        if (e.gamma == null) return;
        I.tilt.ok = true; I.tilt.gamma = e.gamma; I.tilt.beta = e.beta || 0;
      });
    },
    // iOS asks for permission (from a tap); Android just works
    askTilt() {
      try {
        if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') DeviceOrientationEvent.requestPermission().catch(() => {});
      } catch (e) { /* ignore */ }
    },
    // steering from tilt, -1..1, relative to how the device was held when calibrated
    tiltSteer() {
      const T = I.tilt;
      if (!T.ok) return 0;
      let ang = 0;
      try { ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0; } catch (e) { ang = 0; }
      // in landscape, turning the device like a wheel changes beta; in portrait, gamma
      let raw = ang === 90 ? T.beta : ang === -90 || ang === 270 ? -T.beta : ang === 180 ? -T.gamma : T.gamma;
      if (T.zero == null) T.zero = raw;
      let v = (raw - T.zero) / 22;
      if (Math.abs(v) < 0.06) v = 0;
      T.value = G.clamp(v, -1, 1);
      return T.value;
    },
    calibrateTilt() { I.tilt.zero = null; },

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
      let ax = 0, br = 0, gas = 0, any = false;
      for (let gi = 0; gi < (pads ? pads.length : 0); gi++) {
        const gp = pads[gi];
        if (!gp) continue;
        any = true;
        const prev = I.gpPrev[gi] || [];
        const now = gp.buttons.map((b) => !!(b && (b.pressed || b.value > 0.5)));
        const map = { 0: 'GpA', 1: 'GpB', 2: 'GpX', 3: 'GpY', 4: 'GpLB', 5: 'GpRB', 8: 'GpBack', 9: 'GpStart', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
        for (const k in map) {
          const i = +k;
          if (!!now[i] !== !!prev[i]) {
            I.lastDevice = 'gamepad';
            if (I.onGesture && now[i]) I.onGesture();
            if (now[i]) I.keys.add(map[k]); else I.keys.delete(map[k]);
            if (G.scene && G.scene.onKey) G.scene.onKey(map[k], !!now[i], { pad: gi });
          }
        }
        I.gpPrev[gi] = now;
        const x = gp.axes[0] || 0;
        if (Math.abs(x) > 0.12) { ax = x; I.lastDevice = 'gamepad'; }
        const lt = gp.buttons[6] ? gp.buttons[6].value : 0, rt = gp.buttons[7] ? gp.buttons[7].value : 0;
        br = Math.max(br, lt, now[1] ? 1 : 0); gas = Math.max(gas, rt);
      }
      I.pad.active = any; I.pad.x = ax; I.pad.brake = br; I.pad.gas = gas;
    },
  });
})();
