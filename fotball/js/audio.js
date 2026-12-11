'use strict';
/* Audio: WebAudio chip synth, sequencer, sound effects and crowd ambience */
(function () {
  const G = window.G;

  const A = (G.audio = {
    ctx: null,
    currentSong: null,
    seq: null,
    songNodes: [],
    crowd: null,

    unlock() {
      if (!this.ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          this._setup();
        } catch (e) { this.ctx = null; return; }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      if (this.pendingSong && G.settings.music) {
        const s = this.pendingSong;
        this.pendingSong = null;
        this.playSong(s);
      }
    },

    _setup() {
      const c = this.ctx;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
      comp.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
      this.sfxBus = c.createGain(); this.sfxBus.gain.value = G.settings.sfx ? 1 : 0; this.sfxBus.connect(this.master);
      this.musicBus = c.createGain(); this.musicBus.gain.value = 0.75; this.musicBus.connect(this.master);

      const len = c.sampleRate * 2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      this.waves = {};
      for (const [name, duty] of [['p12', 0.125], ['p25', 0.25], ['p50', 0.5]]) {
        const N = 40;
        const real = new Float32Array(N), imag = new Float32Array(N);
        for (let n = 1; n < N; n++) real[n] = (2 * Math.sin(n * Math.PI * duty)) / (n * Math.PI);
        this.waves[name] = c.createPeriodicWave(real, imag);
      }

      // echo for lead voices (the classic tracker "echo channel" feel)
      this.echo = c.createDelay(1);
      this.echo.delayTime.value = 0.3;
      const fb = c.createGain(); fb.gain.value = 0.32;
      const eo = c.createGain(); eo.gain.value = 0.45;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
      this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(eo); eo.connect(this.musicBus);

      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => {});
        else this.ctx.resume().catch(() => {});
      });
    },

    ok() { return !!(this.ctx && this.ctx.state === 'running'); },

    setSfx(on) {
      G.settings.sfx = on; G.saveSettings();
      if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
    },
    setMusic(on) {
      G.settings.music = on; G.saveSettings();
      if (!on) { const s = this.currentSong; this.stopSong(); this.currentSong = s; }
      else if (this.currentSong) this.playSong(this.currentSong);
    },

    // ---------- helpers ----------
    _noise(t, dur, filterType, freq, q, vol, dest, attack = 0.002) {
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.playbackRate.value = 1;
      const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(dest || this.sfxBus);
      src.start(t, Math.random() * 1.5);
      src.stop(t + dur + 0.05);
      return { src, f, g };
    },
    _tone(t, type, f0, f1, dur, vol, dest) {
      const c = this.ctx;
      const o = c.createOscillator();
      if (this.waves[type]) o.setPeriodicWave(this.waves[type]); else o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
      return o;
    },

    // ---------- sfx ----------
    kick(power = 0.5) {
      if (!this.ok()) return;
      const t = this.ctx.currentTime, v = 0.25 + power * 0.45;
      this._tone(t, 'sine', 170, 50, 0.11, v * 0.9);
      this._noise(t, 0.05, 'bandpass', 1500 + power * 1500, 0.9, v * 0.5);
    },
    bounce(speed) {
      if (!this.ok() || speed < 30) return;
      const t = this.ctx.currentTime;
      this._tone(t, 'sine', 110, 60, 0.07, Math.min(0.35, speed / 600));
    },
    whistle(kind = 'short') {
      if (!this.ok()) return;
      const c = this.ctx, t0 = c.currentTime;
      const blasts = kind === 'end' ? [[0, 0.3], [0.42, 0.3], [0.84, 0.95]]
        : kind === 'long' ? [[0, 0.85]]
        : kind === 'double' ? [[0, 0.16], [0.24, 0.45]]
        : [[0, 0.24]];
      for (const [off, dur] of blasts) {
        const t = t0 + off;
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 2850;
        const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 34;
        const lg = c.createGain(); lg.gain.value = 140;
        lfo.connect(lg); lg.connect(o.frequency);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.015);
        g.gain.setValueAtTime(0.11, t + dur - 0.03);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.sfxBus);
        o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
        const n = this._noise(t, dur, 'bandpass', 2850, 6, 0.06);
        n.g.gain.cancelScheduledValues(t);
        n.g.gain.setValueAtTime(0.06, t);
        n.g.gain.linearRampToValueAtTime(0.0001, t + dur);
      }
    },
    post() {
      if (!this.ok()) return;
      const t = this.ctx.currentTime;
      this._tone(t, 'triangle', 1180, 1150, 0.45, 0.22);
      this._tone(t, 'triangle', 1770, 1700, 0.3, 0.1);
      this._tone(t, 'sine', 140, 70, 0.08, 0.3);
    },
    net() {
      if (!this.ok()) return;
      this._noise(this.ctx.currentTime, 0.35, 'lowpass', 1400, 0.5, 0.25, null, 0.03);
    },
    blip() {
      if (!this.ok()) return;
      this._tone(this.ctx.currentTime, 'p25', 880, 880, 0.05, 0.07);
    },
    select() {
      if (!this.ok()) return;
      const t = this.ctx.currentTime;
      this._tone(t, 'p25', 660, 660, 0.06, 0.08);
      this._tone(t + 0.06, 'p25', 990, 990, 0.1, 0.08);
    },
    back() {
      if (!this.ok()) return;
      const t = this.ctx.currentTime;
      this._tone(t, 'p25', 660, 660, 0.06, 0.07);
      this._tone(t + 0.06, 'p25', 440, 440, 0.1, 0.07);
    },
    tackle() {
      if (!this.ok()) return;
      this._noise(this.ctx.currentTime, 0.18, 'lowpass', 900, 0.7, 0.3, null, 0.01);
    },
    yay() {
      if (!this.ok()) return;
      const t = this.ctx.currentTime + 0.2;
      const notes = [523, 659, 784, 1047, 784, 1047, 1319];
      notes.forEach((f, i) => this._tone(t + i * 0.075, 'p25', f, f, i === notes.length - 1 ? 0.45 : 0.1, 0.075));
      for (let i = 0; i < 5; i++) this._tone(t + 0.1 + i * 0.11, 'triangle', 2093 + i * 260, 2093 + i * 260, 0.14, 0.03);
    },

    // ---------- crowd ----------
    crowdStart() {
      if (!this.ctx || this.crowd) return;
      const c = this.ctx, t = c.currentTime;
      const mk = (freq, q) => {
        const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        src.connect(bp); bp.connect(g); g.connect(this.sfxBus);
        src.start(t, Math.random());
        return { src, bp, g };
      };
      const base = mk(650, 0.5);
      const roar = mk(1300, 1.1);
      const ooh = mk(520, 4);
      const lfo = c.createOscillator(); lfo.frequency.value = 0.23;
      const lg = c.createGain(); lg.gain.value = 0.025;
      lfo.connect(lg); lg.connect(base.g.gain); lfo.start(t);
      base.g.gain.setTargetAtTime(0.09, t, 1.0);
      this.crowd = { base, roar, ooh, lfo };
    },
    crowdLevel(x) {
      if (!this.crowd) return;
      const t = this.ctx.currentTime;
      this.crowd.base.g.gain.setTargetAtTime(0.07 + x * 0.18, t, 0.4);
    },
    cheer(amount = 1) {
      if (!this.crowd) return;
      const t = this.ctx.currentTime, g = this.crowd.roar.g.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0.45 * amount, t, 0.06);
      g.setTargetAtTime(0.0001, t + 1.6 + amount, 0.9);
    },
    ooh() {
      if (!this.crowd) return;
      const t = this.ctx.currentTime, o = this.crowd.ooh;
      o.g.gain.cancelScheduledValues(t);
      o.bp.frequency.cancelScheduledValues(t);
      o.bp.frequency.setValueAtTime(760, t);
      o.bp.frequency.exponentialRampToValueAtTime(380, t + 1.1);
      o.g.gain.setTargetAtTime(0.55, t, 0.05);
      o.g.gain.setTargetAtTime(0.0001, t + 0.6, 0.35);
    },
    crowdStop() {
      if (!this.crowd) return;
      const t = this.ctx.currentTime, cr = this.crowd;
      for (const k of ['base', 'roar', 'ooh']) {
        cr[k].g.gain.cancelScheduledValues(t);
        cr[k].g.gain.setTargetAtTime(0, t, 0.2);
        cr[k].src.stop(t + 1.2);
      }
      cr.lfo.stop(t + 1.2);
      this.crowd = null;
    },

    // ---------- music ----------
    playSong(song) {
      if (this.fadeTimer) { clearTimeout(this.fadeTimer); this.fadeTimer = null; }
      this.currentSong = song;
      if (!G.settings.music) return;
      if (!this.ctx) { this.pendingSong = song; return; }
      this.stopSong(true);
      const st = { song, step: 0, next: this.ctx.currentTime + 0.12 };
      this.seq = st;
      this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicBus.gain.setValueAtTime(0.75, this.ctx.currentTime);
      this.seqTimer = setInterval(() => this._schedule(), 25);
      this._schedule();
    },
    /** make sure this song is playing (restarts it if it is fading out or stopped) */
    ensureSong(song) {
      if (this.currentSong !== song || !this.seq || this.fadeTimer) this.playSong(song);
    },
    stopSong(keepCurrent) {
      if (this.seqTimer) clearInterval(this.seqTimer);
      this.seqTimer = null;
      this.seq = null;
      if (!keepCurrent) this.currentSong = null;
      if (this.ctx) {
        const t = this.ctx.currentTime;
        for (const n of this.songNodes) { try { n.stop(t + 0.02); } catch (e) { /* ignore */ } }
      }
      this.songNodes = [];
    },
    fadeOutSong(sec = 1) {
      if (!this.ctx || !this.seq) { this.currentSong = null; return; }
      const t = this.ctx.currentTime;
      const fading = this.seq;
      this.musicBus.gain.setTargetAtTime(0, t, sec / 3);
      if (this.fadeTimer) clearTimeout(this.fadeTimer);
      this.fadeTimer = setTimeout(() => {
        this.fadeTimer = null;
        if (this.seq === fading) this.stopSong(); // something else may have started meanwhile
        if (this.ctx) this.musicBus.gain.setValueAtTime(0.75, this.ctx.currentTime);
      }, sec * 1000);
    },
    _schedule() {
      const st = this.seq;
      if (!st || !this.ctx) return;
      const c = this.ctx;
      if (c.state !== 'running') { st.next = c.currentTime + 0.1; return; }
      if (st.next < c.currentTime - 0.2) st.next = c.currentTime + 0.05;
      while (st.next < c.currentTime + 0.15) {
        const evs = st.song.events[st.step];
        for (const ev of evs) {
          if (ev.drum) this._drum(ev.drum, st.next, ev.ch.vol);
          else this._note(ev.ch, ev.f, ev.d * st.song.stepDur, st.next);
        }
        st.next += st.song.stepDur;
        st.step = (st.step + 1) % st.song.length;
        if (st.step === 0 && st.song.once) {
          clearInterval(this.seqTimer);
          this.seqTimer = null; this.seq = null; this.currentSong = null;
          return;
        }
      }
      if (this.songNodes.length > 200) this.songNodes = this.songNodes.slice(-120);
    },
    _note(ch, f, dur, t) {
      const c = this.ctx;
      const o = c.createOscillator();
      if (this.waves[ch.wave]) o.setPeriodicWave(this.waves[ch.wave]); else o.type = ch.wave;
      o.frequency.setValueAtTime(f, t);
      if (ch.vib && dur > 0.25) {
        const l = c.createOscillator(); l.frequency.value = 5.5;
        const lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + dur);
        l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
      }
      const g = c.createGain();
      const v = ch.vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.004);
      g.gain.setTargetAtTime(v * (ch.sustain == null ? 0.6 : ch.sustain), t + 0.01, ch.decay || 0.12);
      g.gain.setTargetAtTime(0.0001, t + Math.max(0.02, dur - 0.02), 0.012);
      o.connect(g); g.connect(this.musicBus);
      if (ch.echo) g.connect(this.echo);
      o.start(t); o.stop(t + dur + 0.08);
      this.songNodes.push(o);
    },
    _drum(sym, t, vol = 1) {
      const dest = this.musicBus;
      if (sym === 'k') {
        this._tone(t, 'sine', 150, 42, 0.16, 0.55 * vol, dest);
        this._noise(t, 0.02, 'lowpass', 3000, 0.5, 0.15 * vol, dest);
      } else if (sym === 's') {
        this._noise(t, 0.14, 'bandpass', 1900, 0.7, 0.32 * vol, dest);
        this._tone(t, 'triangle', 200, 140, 0.07, 0.18 * vol, dest);
      } else if (sym === 'h') {
        this._noise(t, 0.035, 'highpass', 7500, 0.7, 0.12 * vol, dest);
      } else if (sym === 'o') {
        this._noise(t, 0.2, 'highpass', 7000, 0.7, 0.1 * vol, dest);
      }
    },
  });
})();
