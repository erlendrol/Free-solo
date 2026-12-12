'use strict';
/* Audio: the engine (AudioWorklet synth, with an oscillator fallback), tyres on snow, wind, the snow bank,
   rails, crashes, the tunnel's echo, chimes and beeps, and the car radio (a sequencer playing three original
   tunes through a car-speaker EQ, ducking under the engine). Everything can also be rendered offline (tests). */
(function () {
  const G = window.G;
  // engine voices per model: resonances [Hz, Q, gain], pulse decay (s), bank balance, intake, pops
  G.ENGINES = {
    flat6: { res: [[92, 1.6, 1.25], [310, 3.0, 0.8], [690, 3.5, 0.32], [1180, 3.2, 0.42], [2700, 2.6, 0.12]], decay: 0.0021, bank: 0.78, cylVar: [1, 0.97, 1.03, 0.99, 1.02, 0.98], jitter: 0.012,
      noise: 0.12, dry: 0.12, intake: 0.01, intakeLo: 0.05, mech: 0.006, pops: 0.7, drive: 1.7, width: 14, gain: 0.95, bright: 1.0 },
    i6: { res: [[108, 1.5, 1.0], [390, 3.0, 0.7], [880, 3.2, 0.42], [1560, 3.6, 0.55], [3300, 2.8, 0.2]], decay: 0.0016, bank: 0.96, cylVar: [1, 1.01, 0.99, 1, 1.01, 0.99], jitter: 0.006,
      noise: 0.1, dry: 0.12, intake: 0.02, intakeLo: 0.09, mech: 0.007, pops: 0.85, drive: 1.8, width: 10, gain: 0.9, bright: 1.15 },
    i6b: { res: [[100, 1.5, 1.05], [360, 3.0, 0.65], [820, 3.0, 0.36], [1420, 3.2, 0.4], [2900, 2.6, 0.12]], decay: 0.0018, bank: 0.95, cylVar: [1, 1.01, 0.99, 1, 1.01, 0.99], jitter: 0.007,
      noise: 0.09, dry: 0.1, intake: 0.014, intakeLo: 0.08, mech: 0.005, pops: 0.35, drive: 1.55, width: 12, gain: 0.88, bright: 0.9 },
    ev: { ev: true, gain: 0.7 },
  };

  const A = (G.audio = {
    ctx: null, ready: false, engine: null, station: 0, seq: null, songNodes: [],
    SFX: 0.8, MUSIC: 0.72,

    unlock() {
      if (!this.ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC({ latencyHint: 'interactive' });
          this.build(this.ctx, false);
        } catch (e) { this.ctx = null; G.log('audio ' + e.message); return; }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },

    // the graph (also used for offline renders)
    build(c, offline) {
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.22;
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      comp.connect(lim); lim.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0.85; this.master.connect(comp);
      this.carBus = c.createGain(); this.carBus.connect(this.master);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      // the radio: car speakers (a little low cut, a soft top) and a ducker
      this.musicBus = c.createGain();
      this.duck = c.createGain();
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 55; hp.Q.value = 0.7;
      const top = c.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 11000;
      const mid = c.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 2400; mid.gain.value = 1.5; mid.Q.value = 0.9;
      this.musicBus.connect(this.duck); this.duck.connect(hp); hp.connect(mid); mid.connect(top); top.connect(this.master);
      this.musicIn = c.createGain(); this.musicIn.connect(this.musicBus);
      // echo for the tunes
      this.echo = c.createDelay(1); this.echo.delayTime.value = 0.36;
      const fb = c.createGain(); fb.gain.value = 0.3;
      const elp = c.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 2600;
      const eo = c.createGain(); eo.gain.value = 0.32;
      this.echo.connect(elp); elp.connect(fb); fb.connect(this.echo); elp.connect(eo); eo.connect(this.musicIn);
      // tunnel: a generated room (noise tail), the engine and tyres send into it
      const len = Math.floor(c.sampleRate * 1.8), ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let r = 0.5; for (let i = 0; i < len; i++) { r = (r * 9301 + 49297) % 233280 / 233280; const t = i / len; d[i] = (r * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 600 ? i / 600 : 1); } }
      this.verb = c.createConvolver(); this.verb.buffer = ir;
      this.verbSend = c.createGain(); this.verbSend.gain.value = 0;
      this.verbSend.connect(this.verb); this.verb.connect(this.carBus);
      // noise
      const nlen = c.sampleRate * 2, nb = c.createBuffer(1, nlen, c.sampleRate), nd = nb.getChannelData(0);
      let seed = 7;
      for (let i = 0; i < nlen; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; nd[i] = seed / 0x3fffffff - 1; }
      this.noiseBuf = nb;
      const loop = (type, f, q, dest) => {
        const src = c.createBufferSource(); src.buffer = nb; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        src.connect(fl); fl.connect(g); g.connect(dest);
        src.start();
        return { src, f: fl, g };
      };
      this.tyre = loop('bandpass', 900, 0.8, this.carBus);
      this.tyre2 = loop('lowpass', 260, 0.9, this.carBus);
      this.wind = loop('bandpass', 500, 0.5, this.carBus);
      this.slide = loop('bandpass', 1800, 2.2, this.carBus);
      this.bank = loop('lowpass', 420, 1.0, this.carBus);
      this.whoosh = loop('bandpass', 700, 1.2, this.carBus);
      this.tyre.g.connect(this.verbSend); this.tyre2.g.connect(this.verbSend);
      this.c = c; this.offline = offline;
      this.engineReady = false;
      this.applyVolumes();
      if (!offline) {
        document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); });
      }
      return this.loadWorklet(c);
    },
    loadWorklet(c) {
      if (c.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        return c.audioWorklet.addModule('js/engine-worklet.js?v=3').then(() => { this.worklet = true; this.engineReady = true; if (this.wantCar) this.setCar(this.wantCar); }).catch((e) => { G.log('worklet ' + (e && e.message)); this.worklet = false; this.engineReady = true; if (this.wantCar) this.setCar(this.wantCar); });
      }
      this.worklet = false; this.engineReady = true;
      return Promise.resolve();
    },
    applyVolumes() {
      if (!this.c) return;
      const t = this.c.currentTime, s = G.settings;
      this.carBus.gain.setTargetAtTime((s.sfx / 10) * this.SFX, t, 0.05);
      this.sfxBus.gain.setTargetAtTime((s.sfx / 10) * this.SFX, t, 0.05);
      this.musicBus.gain.setTargetAtTime((s.music / 10) * this.MUSIC, t, 0.05);
    },
    ok() { return !!(this.c && (this.offline || this.c.state === 'running')); },

    // ---------------- the engine ----------------
    setCar(spec) {
      this.wantCar = spec;
      if (!this.c || !this.engineReady) return;
      if (this.engine && this.engineId === spec.id) return;
      this.stopEngine();
      const cfg = G.ENGINES[spec.eng];
      this.engineId = spec.id; this.engineCfg = cfg;
      const c = this.c;
      const out = c.createGain(); out.gain.value = 0;
      out.connect(this.carBus); out.connect(this.verbSend);
      if (this.worklet) {
        const n = new AudioWorkletNode(c, 'engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { cfg } });
        n.connect(out);
        this.engine = { node: n, out, rpm: n.parameters.get('rpm'), load: n.parameters.get('load'), gain: n.parameters.get('gain') };
      } else {
        // fallback: two saws a firing-order apart through a moving low-pass
        const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = 'sawtooth'; o2.type = cfg.ev ? 'sine' : 'square';
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
        const g2 = c.createGain(); g2.gain.value = 0.4;
        o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(out);
        o1.start(); o2.start();
        this.engine = { o1, o2, lp, out, fallback: true };
      }
      this.engine.out.gain.setTargetAtTime(cfg.gain || 0.8, c.currentTime, 0.2);
    },
    stopEngine() {
      if (!this.engine) return;
      const e = this.engine, t = this.c.currentTime;
      e.out.gain.setTargetAtTime(0, t, 0.05);
      setTimeout(() => { try { if (e.node) e.node.disconnect(); if (e.o1) { e.o1.stop(); e.o2.stop(); } e.out.disconnect(); } catch (er) { /* ignore */ } }, 400);
      this.engine = null; this.engineId = null;
    },
    // called every frame while driving (or revving in the garage)
    drive(st) {
      if (!this.c || !this.engine) return;
      const t = this.c.currentTime, e = this.engine, cfg = this.engineCfg;
      const rpm = st.rpm, load = st.load;
      if (e.fallback) {
        const ff = cfg.ev ? rpm / 60 * 2.4 + 18 : rpm / 20;
        e.o1.frequency.setTargetAtTime(ff, t, 0.02); e.o2.frequency.setTargetAtTime(ff * (cfg.ev ? 3 : 0.5), t, 0.02);
        e.lp.frequency.setTargetAtTime(300 + rpm * 0.25 + Math.max(0, load) * 1500, t, 0.03);
      } else {
        e.rpm.setTargetAtTime(rpm, t, 0.012);
        e.load.setTargetAtTime(load, t, 0.02);
        e.gain.setTargetAtTime(0.55 + 0.25 * Math.max(0, load) + Math.min(0.2, rpm / 40000), t, 0.04);
      }
      const v = st.v || 0, kmh = v * 3.6;
      // tyres: packed snow crunches, wet asphalt hisses
      const snow = st.surf === 2, wet = st.surf === 0;
      this.tyre.f.frequency.setTargetAtTime(snow ? 700 + kmh * 3 : wet ? 1600 + kmh * 6 : 1100 + kmh * 4, t, 0.1);
      this.tyre.g.gain.setTargetAtTime(Math.min(0.2, kmh / 1200) * (wet ? 1.2 : 0.9), t, 0.08);
      this.tyre2.g.gain.setTargetAtTime(Math.min(0.22, kmh / 1100), t, 0.1);
      this.wind.f.frequency.setTargetAtTime(380 + kmh * 2.2, t, 0.2);
      this.wind.g.gain.setTargetAtTime(Math.min(0.14, Math.pow(kmh / 300, 2) * 0.14), t, 0.15);
      this.slide.f.frequency.setTargetAtTime(snow ? 1300 : 2200, t, 0.1);
      this.slide.g.gain.setTargetAtTime(Math.min(0.12, (st.slide || 0) * 0.12 + (st.spin || 0) * 0.09) * Math.min(1, kmh / 60), t, 0.05);
      this.bank.g.gain.setTargetAtTime(st.offroad ? Math.min(0.45, 0.12 + kmh / 500) : 0, t, 0.05);
      this.whoosh.g.gain.setTargetAtTime(st.slip ? 0.08 : 0, t, 0.25);
      this.verbSend.gain.setTargetAtTime(st.tunnel ? 0.38 : 0, t, 0.25);
      // the radio steps back when the engine is working hard, and a lot during a crash
      const duck = 1 - Math.min(0.25, Math.max(0, load) * Math.min(1, rpm / 7000) * 0.25) - (st.spin ? 0.25 : 0);
      this.duck.gain.setTargetAtTime(duck, t, 0.3);
    },
    quietCar() {
      if (!this.c) return;
      const t = this.c.currentTime;
      for (const l of [this.tyre, this.tyre2, this.wind, this.slide, this.bank, this.whoosh]) l.g.gain.setTargetAtTime(0, t, 0.08);
      this.verbSend.gain.setTargetAtTime(0, t, 0.2);
      if (this.engine && !this.engine.fallback) { this.engine.load.setTargetAtTime(0, t, 0.05); this.engine.rpm.setTargetAtTime(this.wantCar && this.wantCar.idle || 0, t, 0.2); }
    },

    // ---------------- effects ----------------
    _noise(t, dur, type, f, q, vol, dest, attack) {
      const c = this.c, s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (attack || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl); fl.connect(g); g.connect(dest || this.sfxBus);
      s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
      return { s, fl, g };
    },
    _tone(t, type, f0, f1, dur, vol, dest, attack) {
      const c = this.c, o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (attack || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
      return o;
    },
    _bell(t, f, dur, vol, dest) {
      this._tone(t, 'sine', f, f, dur, vol, dest);
      this._tone(t, 'sine', f * 2.76, f * 2.76, dur * 0.4, vol * 0.3, dest);
      this._tone(t, 'sine', f * 5.4, f * 5.4, dur * 0.18, vol * 0.12, dest);
    },
    sfx(name, v) {
      if (!this.ok()) return;
      const t = this.c.currentTime;
      switch (name) {
        case 'crash':
          this._tone(t, 'sine', 120, 38, 0.45, 0.7);
          this._noise(t, 0.5, 'lowpass', 1800, 0.7, 0.6);
          this._noise(t + 0.01, 0.35, 'bandpass', 3200, 1.5, 0.25);
          for (let k = 0; k < 6; k++) this._tone(t + 0.04 + k * 0.03, 'triangle', 2400 + Math.random() * 2400, 1800, 0.12, 0.03);
          break;
        case 'bump': this._tone(t, 'sine', 90, 50, 0.18, 0.45); this._noise(t, 0.15, 'lowpass', 900, 0.8, 0.3); break;
        case 'rail': this._noise(t, 0.35, 'bandpass', 2600, 6, 0.22); this._tone(t, 'triangle', 1500, 1200, 0.25, 0.05); this._noise(t, 0.12, 'lowpass', 700, 0.8, 0.25); break;
        case 'bank': this._noise(t, 0.3, 'lowpass', 500, 1, 0.45); this._tone(t, 'sine', 70, 40, 0.2, 0.35); break;
        case 'pole': this._tone(t, 'triangle', 900, 500, 0.08, 0.06); this._noise(t, 0.08, 'bandpass', 2000, 2, 0.1); break;
        case 'beep': this._tone(t, 'square', 880, 880, 0.12, 0.05); break;
        case 'beepHi': this._tone(t, 'square', 1760, 1760, 0.5, 0.06); break;
        case 'warn': this._tone(t, 'square', 1320, 1320, 0.09, 0.05); this._tone(t + 0.12, 'square', 1320, 1320, 0.09, 0.04); break;
        case 'deny': this._tone(t, 'square', 220, 200, 0.12, 0.05); break;
        case 'checkpoint':
          [784, 988, 1175, 1568, 1976].forEach((f, i) => this._bell(t + i * 0.07, f, 0.9, 0.07));
          for (let i = 0; i < 14; i++) this._noise(t + 0.1 + i * 0.05, 0.07, 'bandpass', 5200 + Math.random() * 1500, 5, 0.05);
          break;
        case 'place': this._bell(t, 1318, 0.9, 0.035); this._bell(t + 0.11, 1760, 1.0, 0.03); break;
        case 'fork': this._bell(t, 988, 0.6, 0.05); this._bell(t + 0.1, 1318, 0.8, 0.05); break;
        case 'record': [523, 659, 784, 1046, 1318].forEach((f, i) => this._bell(t + i * 0.12, f, 1.2, 0.06)); break;
        case 'home':
          [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) => this._bell(t + i * 0.13, f, 1.4, 0.06));
          for (let i = 0; i < 30; i++) this._noise(t + i * 0.06, 0.07, 'bandpass', 5000 + Math.random() * 1800, 5, 0.05);
          break;
        case 'timeup': [440, 392, 349, 294].forEach((f, i) => this._tone(t + i * 0.22, 'triangle', f, f * 0.99, 0.35, 0.08)); break;
        case 'static': { const n = this._noise(t, 0.38, 'bandpass', 2400, 0.4, 0.13, this.master); n.fl.frequency.exponentialRampToValueAtTime(900, t + 0.35); this._tone(t + 0.02, 'sine', 3400, 2200, 0.3, 0.02, this.master); break; }
        case 'select': this._tone(t, 'sine', 880, 880, 0.08, 0.07); this._tone(t + 0.05, 'sine', 1320, 1320, 0.12, 0.06); break;
        case 'back': this._tone(t, 'sine', 880, 880, 0.08, 0.06); this._tone(t + 0.05, 'sine', 660, 660, 0.12, 0.05); break;
        case 'blip': this._tone(t, 'sine', 1046, 1046, 0.06, 0.05); break;
        case 'shift': this._noise(t, 0.05, 'bandpass', 900, 2, 0.05); break;
        default: break;
      }
    },

    // ---------------- the radio ----------------
    setStation(i, noStatic) {
      this.station = i;
      if (!this.c) return;
      const st = G.STATIONS[i];
      if (!noStatic) this.sfx('static');
      this.stopSong();
      if (st && st.id !== 'off') this.playSong(G.music.byStation[st.id], noStatic ? 0 : 0.35);
    },
    stopSong() {
      if (this.seqTimer) clearInterval(this.seqTimer);
      this.seqTimer = null; this.seq = null;
      if (this.c) { const t = this.c.currentTime; for (const n of this.songNodes) { try { n.stop(t + 0.03); } catch (e) { /* ignore */ } } }
      this.songNodes = [];
    },
    playSong(song, delay) {
      if (!song || !this.c) return;
      this.stopSong();
      const st = { song, step: 0, next: this.c.currentTime + 0.06 + (delay || 0) };
      this.seq = st;
      if (!this.offline) { this.seqTimer = setInterval(() => this.schedule(0.2), 30); this.schedule(0.2); }
    },
    schedule(ahead) {
      const st = this.seq, c = this.c;
      if (!st) return;
      if (!this.offline && c.state !== 'running') { st.next = c.currentTime + 0.1; return; }
      if (st.next < c.currentTime - 0.25) st.next = c.currentTime + 0.05;
      while (st.next < c.currentTime + ahead) {
        const evs = st.song.events[st.step];
        for (const ev of evs) {
          if (ev.drum) this.drum(ev.drum, st.next, ev.ch.vol);
          else this.note(ev.ch, ev.f, ev.d * st.song.stepDur, st.next);
        }
        st.next += st.song.stepDur;
        st.step = (st.step + 1) % st.song.length;
      }
      if (this.songNodes.length > 400) this.songNodes = this.songNodes.slice(-200);
    },
    note(ch, f, dur, t) {
      const c = this.c;
      const g = c.createGain(), v = ch.vol, at = ch.attack || 0.006, rel = ch.release || 0.06;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + at);
      g.gain.setTargetAtTime(v * (ch.sustain == null ? 0.6 : ch.sustain), t + at, ch.decay || 0.15);
      g.gain.setTargetAtTime(0.0001, t + Math.max(at + 0.02, dur - 0.01), rel);
      let dest = g;
      if (ch.cut) {
        const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = ch.res || 1;
        fl.frequency.setValueAtTime(ch.cut * (ch.env ? 2.2 : 1), t); if (ch.env) fl.frequency.setTargetAtTime(ch.cut, t + 0.01, ch.env);
        fl.connect(g); dest = fl;
      }
      const voices = ch.unison || 1;
      for (let k = 0; k < voices; k++) {
        const o = c.createOscillator();
        o.type = ch.wave;
        o.frequency.setValueAtTime(f * (ch.oct || 1), t);
        o.detune.setValueAtTime((ch.detune || 0) * (voices > 1 ? (k / (voices - 1)) * 2 - 1 : 0), t);
        if (ch.vib && dur > 0.25) { const l = c.createOscillator(); l.frequency.value = 5.2; const lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.008, t + dur); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
        const vg = c.createGain(); vg.gain.value = 1 / voices;
        o.connect(vg); vg.connect(dest);
        o.start(t); o.stop(t + dur + rel * 6 + 0.05);
        this.songNodes.push(o);
      }
      if (ch.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = ch.pan; g.connect(p); p.connect(this.musicIn); } else g.connect(this.musicIn);
      if (ch.echo) g.connect(this.echo);
    },
    drum(sym, t, vol) {
      const d = this.musicIn;
      vol = vol == null ? 1 : vol;
      if (sym === 'k') { this._tone(t, 'sine', 140, 42, 0.22, 0.75 * vol, d); this._noise(t, 0.02, 'lowpass', 1800, 0.7, 0.1 * vol, d); }
      else if (sym === 's') { this._noise(t, 0.18, 'bandpass', 1900, 0.7, 0.3 * vol, d, 0.002); this._tone(t, 'triangle', 220, 160, 0.08, 0.15 * vol, d); }
      else if (sym === 'S') { this._noise(t, 0.45, 'bandpass', 1500, 0.5, 0.32 * vol, d, 0.002); this._noise(t, 0.7, 'highpass', 3000, 0.5, 0.1 * vol, this.echo, 0.002); }
      else if (sym === 'c') { this._noise(t, 0.12, 'bandpass', 1300, 1.2, 0.3 * vol, d, 0.004); this._noise(t + 0.012, 0.12, 'bandpass', 1300, 1.2, 0.22 * vol, d, 0.004); }
      else if (sym === 'h') this._noise(t, 0.045, 'highpass', 8000, 0.7, 0.07 * vol, d);
      else if (sym === 'o') this._noise(t, 0.22, 'highpass', 7000, 0.7, 0.06 * vol, d);
      else if (sym === 'b') { for (let k = 0; k < 3; k++) this._noise(t + k * 0.018, 0.06, 'bandpass', 5600 + k * 400, 6, 0.06 * vol, d); }
      else if (sym === 't') this._tone(t, 'sine', 200, 110, 0.25, 0.4 * vol, d);
      else if (sym === 'r') this._noise(t, 0.6, 'highpass', 5000, 0.5, 0.05 * vol, d, 0.01);
    },

    // ---------------- offline render (tests): engine sweep + music ----------------
    renderOffline(opts) {
      const sr = 44100, secs = opts.secs || 8;
      const oc = new OfflineAudioContext(2, sr * secs, sr);
      const keep = { c: this.c, engine: this.engine, engineId: this.engineId, master: this.master, carBus: this.carBus, sfxBus: this.sfxBus, musicBus: this.musicBus, musicIn: this.musicIn, echo: this.echo, duck: this.duck, verbSend: this.verbSend, noiseBuf: this.noiseBuf, offline: this.offline, seq: this.seq, songNodes: this.songNodes, worklet: this.worklet, engineReady: this.engineReady, tyre: this.tyre, tyre2: this.tyre2, wind: this.wind, slide: this.slide, bank: this.bank, whoosh: this.whoosh, wantCar: this.wantCar };
      this.engine = null; this.engineId = null; this.songNodes = []; this.seq = null;
      return this.build(oc, true).then(() => {
        if (opts.car && opts.fixed) {
          this.setCar(G.carById(opts.car));
          const e = this.engine;
          if (e && !e.fallback) { e.rpm.setValueAtTime(opts.fixed.rpm, 0); e.load.setValueAtTime(opts.fixed.load, 0); e.gain.setValueAtTime(0.7, 0); }
          this.engine.out.gain.setValueAtTime(0.8, 0);
        } else if (opts.car) {
          this.setCar(G.carById(opts.car));
          // a scripted drive: idle, full-throttle pulls through the gears, lift-off pops, downshifts with blips
          const S = G.carById(opts.car), steps = Math.floor(secs * 60);
          const d = new G.Drive({ legs: ['dovre'], mode: 'free', car: opts.car, traffic: false, state: 'run', seed: 3, single: true });
          d.track.curve.fill(0); d.track.y.fill(0);
          for (let k = 0; k < steps; k++) {
            const tt = k / 60;
            d.input.brake = tt > secs * 0.72 && tt < secs * 0.9 ? 1 : 0;
            if (tt < 0.8) { d.p.v = 0; }
            d.step(1 / 60);
            const st = { rpm: tt < 0.8 ? S.idle || 0 : d.p.rpm, load: tt < 0.8 ? 0 : d.p.load, v: d.p.v, surf: 2 };
            const t = tt;
            if (this.engine && !this.engine.fallback) { this.engine.rpm.setValueAtTime(st.rpm, t); this.engine.load.setValueAtTime(st.load, t); this.engine.gain.setValueAtTime(0.55 + 0.25 * Math.max(0, st.load), t); }
            this.tyre.g.gain.setValueAtTime(Math.min(0.2, st.v * 3.6 / 1200), t); this.wind.g.gain.setValueAtTime(Math.min(0.14, Math.pow(st.v * 3.6 / 300, 2) * 0.14), t);
          }
        }
        if (opts.station) {
          const song = G.music.byStation[opts.station];
          this.seq = { song, step: 0, next: 0.05 };
          this.schedule(secs);
        }
        return oc.startRendering();
      }).then((buf) => {
        const usedWorklet = !!(this.engine ? !this.engine.fallback : this.worklet);
        Object.assign(this, keep);
        this.lastRender = buf;
        const a = buf.getChannelData(0), b = buf.getChannelData(1);
        let peak = 0, sum = 0, n = 0, over = 0;
        for (let i = sr; i < a.length; i++) { const x = Math.max(Math.abs(a[i]), Math.abs(b[i])); peak = Math.max(peak, x); sum += a[i] * a[i] + b[i] * b[i]; n += 2; if (x >= 0.999) over++; }
        const rms = Math.sqrt(sum / n);
        return { peak, rmsDb: 20 * Math.log10(rms + 1e-9), clipped: over, worklet: usedWorklet };
      });
    },
  });
})();
