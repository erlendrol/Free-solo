'use strict';
/* Input: keyboard, touch (floating stick + buttons), gamepads, menu navigation */
(function () {
  const G = window.G;

  const keys = Object.create(null);
  const keyPressed = new Set(); // codes pressed since last poll
  const pointers = new Map(); // pointerId -> ptr
  const rolePressed = new Set(); // touch roles pressed since last poll
  let pendingTaps = [];
  let prevGamepad = [];

  const KEYSETS = {
    arrows: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], a: ['KeyX', 'Space'], b: ['KeyC'] },
    wasd: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], a: ['KeyF'], b: ['KeyG'] },
    arrows2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], a: ['Period', 'KeyK'], b: ['Slash', 'KeyL', 'Minus'] },
  };

  function newPad() {
    return { x: 0, y: 0, a: false, b: false, aP: false, bP: false, aR: false, bR: false, prevA: false, prevB: false, start: false };
  }

  const I = (G.input = {
    pads: [newPad(), newPad()],
    twoPlayer: false,
    taps: [],
    touchSeen: false,
    lastDevice: 'keyboard',
    touchLayout: null, // fn(x,y) -> 'stick' | 'A' | 'B' (pad 0), 'stick1' | 'A1' | 'B1' (pad 1) | null
    stick: null, // {bx,by,x,y} for drawing
    sticks: [null, null],
    STICK_R: 22,
    STICK_RS: null,
    menu: { up: false, down: false, left: false, right: false, ok: false, back: false, pause: false },
    anyPressed: false,
    onGesture: null,
  });

  function toGame(e) {
    const r = G.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * G.W,
      y: ((e.clientY - r.top) / r.height) * G.H,
    };
  }

  function gesture() {
    if (I.onGesture) I.onGesture();
  }

  I.init = function () {
    window.addEventListener('keydown', (e) => {
      if (!keys[e.code]) keyPressed.add(e.code);
      keys[e.code] = true;
      I.lastDevice = 'keyboard';
      if (/^Arrow|Space/.test(e.code)) e.preventDefault();
      gesture();
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('blur', () => {
      for (const k in keys) keys[k] = false;
      pointers.clear();
    });

    const cv = G.canvas;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const p = toGame(e);
      const isTouch = e.pointerType !== 'mouse';
      if (isTouch) { I.touchSeen = true; I.lastDevice = 'touch'; }
      let role = null;
      if (I.touchLayout && isTouch) role = I.touchLayout(p.x, p.y);
      if (role && role[0] === 's') {
        for (const q of pointers.values()) if (q.role === role) role = null;
      }
      const pi = rolePad(role);
      const R = (I.STICK_RS && I.STICK_RS[pi]) || I.STICK_R;
      const ptr = { id: e.pointerId, x: p.x, y: p.y, bx: p.x, by: p.y, role, touch: isTouch, R };
      pointers.set(e.pointerId, ptr);
      if (role && role[0] !== 's') rolePressed.add(role);
      if (!role) pendingTaps.push({ x: p.x, y: p.y, touch: isTouch });
      gesture();
    }, { passive: false });
    cv.addEventListener('pointermove', (e) => {
      const ptr = pointers.get(e.pointerId);
      if (!ptr) return;
      const p = toGame(e);
      ptr.x = p.x; ptr.y = p.y;
      if (ptr.role && ptr.role[0] === 's') {
        const dx = ptr.x - ptr.bx, dy = ptr.y - ptr.by;
        const d = Math.hypot(dx, dy), R = ptr.R;
        if (d > R) { ptr.bx = ptr.x - (dx / d) * R; ptr.by = ptr.y - (dy / d) * R; }
      }
    });
    const up = (e) => { pointers.delete(e.pointerId); };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('lostpointercapture', up);
  };

  function rolePad(role) { return role && role[role.length - 1] === '1' ? 1 : 0; }

  function anyKey(list) {
    for (const k of list) if (keys[k] || keyPressed.has(k)) return true;
    return false;
  }
  function anyPressed(list) {
    for (const k of list) if (keyPressed.has(k)) return true;
    return false;
  }

  function readKeyset(pad, set) {
    let x = 0, y = 0;
    if (anyKey(set.left)) x -= 1;
    if (anyKey(set.right)) x += 1;
    if (anyKey(set.up)) y -= 1;
    if (anyKey(set.down)) y += 1;
    if (x || y) {
      const d = Math.hypot(x, y);
      pad.x += x / d; pad.y += y / d;
    }
    if (anyKey(set.a)) pad.a = true;
    if (anyKey(set.b)) pad.b = true;
    if (anyPressed(set.a)) pad.aP = true;
    if (anyPressed(set.b)) pad.bP = true;
  }

  function readGamepad(pad, gp, gi) {
    if (!gp) return;
    const prev = prevGamepad[gi] || {};
    let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
    const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    if (btn(14)) x = -1;
    if (btn(15)) x = 1;
    if (btn(12)) y = -1;
    if (btn(13)) y = 1;
    const d = Math.hypot(x, y);
    if (d > 0.25) {
      const m = Math.min(1, d);
      pad.x += (x / d) * m; pad.y += (y / d) * m;
      I.lastDevice = 'gamepad';
    }
    const a = btn(0), b = btn(2) || btn(1);
    if (a) pad.a = true;
    if (b) pad.b = true;
    if (a && !prev.a) { pad.aP = true; I.lastDevice = 'gamepad'; }
    if (b && !prev.b) { pad.bP = true; I.lastDevice = 'gamepad'; }
    if (btn(9) && !prev.start) pad.start = true;
    prevGamepad[gi] = { a, b, start: btn(9), x, y, up: y < -0.6, down: y > 0.6, left: x < -0.6, right: x > 0.6, back: btn(1) };
  }

  I.poll = function () {
    // reset pads
    for (const pad of I.pads) {
      pad.prevA = pad.a; pad.prevB = pad.b;
      pad.x = 0; pad.y = 0; pad.a = false; pad.b = false; pad.aP = false; pad.bP = false; pad.start = false;
    }
    const p0 = I.pads[0], p1 = I.pads[1];
    // menu edges from keyboard
    const m = I.menu;
    m.up = anyPressed(['ArrowUp', 'KeyW']);
    m.down = anyPressed(['ArrowDown', 'KeyS']);
    m.left = anyPressed(['ArrowLeft', 'KeyA']);
    m.right = anyPressed(['ArrowRight', 'KeyD']);
    m.ok = anyPressed(['Enter', 'Space', 'KeyX', 'KeyF', 'NumpadEnter']);
    m.back = anyPressed(['Escape', 'Backspace']);
    m.pause = anyPressed(['Escape', 'KeyP']);

    // gamepads (snapshot prev for menu edges)
    const prevSnap = prevGamepad.slice();
    let gps = [];
    try { gps = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : []; } catch (e) { gps = []; }

    if (I.twoPlayer) {
      readKeyset(p0, KEYSETS.wasd);
      readKeyset(p1, KEYSETS.arrows2);
      if (gps[0]) readGamepad(p0, gps[0], 0);
      if (gps[1]) readGamepad(p1, gps[1], 1);
    } else {
      readKeyset(p0, KEYSETS.arrows);
      readKeyset(p0, KEYSETS.wasd);
      gps.forEach((gp, i) => readGamepad(p0, gp, i));
    }

    // gamepad menu edges
    gps.forEach((gp, i) => {
      const now = prevGamepad[i] || {}, was = prevSnap[i] || {};
      if (now.up && !was.up) m.up = true;
      if (now.down && !was.down) m.down = true;
      if (now.left && !was.left) m.left = true;
      if (now.right && !was.right) m.right = true;
      if (now.a && !was.a) m.ok = true;
      if (now.back && !was.back) m.back = true;
      if (now.start && !was.start) { m.pause = true; m.ok = true; }
    });

    // touch
    I.sticks[0] = I.sticks[1] = null;
    for (const ptr of pointers.values()) {
      if (!ptr.role) continue;
      const pad = I.pads[rolePad(ptr.role)], k = ptr.role[0];
      if (k === 's') {
        let dx = (ptr.x - ptr.bx) / ptr.R, dy = (ptr.y - ptr.by) / ptr.R;
        const d = Math.hypot(dx, dy);
        if (d > 0.2) {
          const mm = Math.min(1, (d - 0.2) / 0.6);
          pad.x += (dx / d) * mm; pad.y += (dy / d) * mm;
        }
        I.sticks[rolePad(ptr.role)] = { bx: ptr.bx, by: ptr.by, x: ptr.x, y: ptr.y, R: ptr.R };
      } else if (k === 'A') pad.a = true;
      else if (k === 'B') pad.b = true;
    }
    I.stick = I.sticks[0];
    for (const r of rolePressed) {
      const pad = I.pads[rolePad(r)];
      if (r[0] === 'A') { pad.aP = true; pad.a = true; } else if (r[0] === 'B') { pad.bP = true; pad.b = true; }
    }
    rolePressed.clear();

    for (const pad of I.pads) {
      const d = Math.hypot(pad.x, pad.y);
      if (d > 1) { pad.x /= d; pad.y /= d; }
      if (pad.a && !pad.prevA) pad.aP = true;
      if (pad.b && !pad.prevB) pad.bP = true;
      pad.aR = !pad.a && pad.prevA;
      pad.bR = !pad.b && pad.prevB;
    }

    I.taps = pendingTaps;
    pendingTaps = [];
    I.anyPressed = keyPressed.size > 0 || I.taps.length > 0 || m.ok;
    keyPressed.clear();
  };

  I.held = (code) => !!keys[code];
  I.injectBack = () => keyPressed.add('Escape');
  I.hasTouchRole = (role) => { for (const p of pointers.values()) if (p.role === role) return true; return false; };
})();
