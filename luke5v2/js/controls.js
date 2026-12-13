'use strict';
/* CONTROLS — maps one finger (or the mouse, a key, a gamepad button) to the jump's intents. Pure logic, so the bots
   and the node tests drive exactly the same path as a player. Two schemes were prototyped (see DESIGN.md):

   GLIDE ('glide', default) — four beats with one finger:
     touch & hold        leave the gate (when green) and tuck in the inrun
     lift at the edge    take-off (the timing is the pop)
     touch again & hold  fly: the V opens, and sliding the finger UP leans you forward (lower attack angle),
                         DOWN sits you back into the air (relative to where the finger landed)
     lift                landing: telemark (lift ~0.3-0.6 s before the snow)

   BALANCE ('balance') — the Deluxe-Ski-Jump feeling: same four beats, but in the air the finger ROTATES the body
     (moving it up a little leans you forward by sens degrees per pixel, down sits you back); the body keeps drifting
     away from its balance point on its own, so you nudge, wait, watch, nudge again. Overdo it and you flip.

   PULSE ('pulse') — the classic: hold = lean forward, release = the air pushes you back; a press in the last
     ~0.6 s before the snow = telemark. (Kept as an option; the tests compare the schemes.)

   Landing: lifting the finger = telemark; lifting and tapping again within 0.3 s (or a second finger, or the
   two-footed key) = a safe two-footed landing.

   y is in CSS pixels (down = +). R is how far the finger must slide for full lean (scaled by the screen). */
(function () {
  const G = (window.G = window.G || {});

  class Controls {
    constructor(jump, scheme, o) {
      o = o || {};
      this.J = jump;
      this.scheme = scheme || 'glide';
      this.R = o.range || 64;          // px of slide for full lean
      this.sens = o.sens || 0.2;       // balance scheme: degrees of body rotation per px of finger movement
      this.dead = o.dead || 4;
      this.down = false; this.y = 0; this.refY = 0;
      this.keyLean = 0;                // from arrow keys / stick (-1..1), wins over the finger when non-zero
      this.pressN = 0; this.moves = 0; this.hint = '';
      this.flightPress = false;        // the current press started in the air (glide: lifting it = landing)
    }
    press(y) {
      const J = this.J;
      if (this.down) return;
      this.down = true; this.y = this.refY = y || 0; this.pressN++;
      this.flightPress = false;
      switch (J.phase) {
        case 'gate':
          if (J.isGreen()) J.go(); else this.hint = 'red';
          break;
        case 'inrun': J.tuck(true); break;
        case 'air':
          if (this.scheme === 'pulse') {
            if (J.landT != null) J.land('two');
            else if (J.airT > 0.6 && J.timeToTouch() < 0.6) J.land('tele');
            else J.push(true);
          } else if (J.landT == null) {
            J.engage(true); J.lean(this.keyLean); this.flightPress = true;
          } else J.land('two');      // lift + quick tap = two-footed
          break;
        default: break;
      }
    }
    move(y) {
      if (!this.down) return;
      const dy = y - this.y;
      this.y = y; this.moves++;
      if (this.scheme === 'balance') { if (this.J.phase === 'air') this.J.nudge(dy * this.sens); return; }
      this.applyLean();
    }
    // a second finger (or the two-footed key) during the flight: a safe two-footed landing
    second() { const J = this.J; if (J.phase === 'air' && J.engaged) J.land('two'); }
    applyLean() {
      const J = this.J;
      if (this.scheme !== 'glide' || J.phase !== 'air' || !J.engaged || J.landT != null) return;
      if (this.keyLean) { J.lean(this.keyLean); return; }
      let d = this.refY - this.y;
      d = Math.abs(d) < this.dead ? 0 : d - Math.sign(d) * this.dead;
      J.lean(G.clamp(d / this.R, -1, 1));
    }
    release() {
      const J = this.J;
      if (!this.down) return;
      this.down = false;
      switch (J.phase) {
        case 'gate': break;
        case 'inrun': J.jump(); break;   // the sim decides: far from the edge = just standing up
        case 'air':
          // just past the edge a release is still a (late) take-off
          if (J.jumpT == null && J.edgeT != null && J.t - J.edgeT <= G.JP.LATE_WIN) { J.jump(); if (this.scheme === 'glide') J.engage(false); break; }
          if (this.scheme === 'pulse') J.push(false);
          else if (this.flightPress || J.engaged) J.land('tele');
          break;
        default: break;
      }
    }
    // keyboard / gamepad lean (-1..1); 0 = use the finger
    setKeyLean(v) { this.keyLean = G.clamp(v || 0, -1, 1); if (this.down && this.scheme !== 'balance') this.applyLean(); }
    // per sim step: in the glide scheme a finger held through the edge engages the flight straight away
    tick() {
      const J = this.J;
      if (this.scheme !== 'pulse' && this.down && J.phase === 'air' && !J.engaged && J.landT == null && J.airT > G.JP.LATE_WIN) { J.engage(true); this.flightPress = true; this.refY = this.y; }
      if (this.scheme === 'balance' && this.down && J.phase === 'air' && J.engaged && J.landT == null && !this.flightPress && J.airT > G.JP.LATE_WIN) this.flightPress = true;
      if (this.scheme === 'balance' && J.phase === 'air' && this.keyLean) J.nudge(-this.keyLean * 40 * G.Jump.STEP);
      if (this.scheme === 'glide' && this.down) this.applyLean();
    }
  }
  G.Controls = Controls;
})();
