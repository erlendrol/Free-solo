/* Engine synthesizer (AudioWorklet). Combustion engines: a crank turning at rpm fires six cylinders per two
   revolutions; every firing sends a short pressure pulse (plus a little combustion noise) into a bank of
   resonators (exhaust pipes, silencer, body). Pulses from the two banks differ slightly (a flat-six growls at
   half the firing rate, an inline-six is smooth), the intake roars with load and revs, and on the overrun
   the exhaust burbles and pops. Electric: motor whine, gear mesh and inverter hiss that follow speed and load.
   Parameters: rpm, load (-1..1: negative = regen / engine braking), gain. Config by message. */
class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 900, minValue: 0, maxValue: 20000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'k-rate' },
      { name: 'gain', defaultValue: 0.5, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
    ];
  }
  constructor(options) {
    super();
    this.cfg = null;
    this.phase = 0; this.rpm = 900; this.load = 0; this.gain = 0;
    this.pulses = [];              // active pulses: [age (s), amplitude, noise amount, decay]
    this.res = [];
    this.lp = 0; this.lz1 = 0; this.lz2 = 0; this.dc = 0; this.dcx = 0;
    this.seed = 12345;
    this.nextFire = 0; this.cyl = 0;
    this.lift = 0;                 // seconds since the throttle was lifted (for pops)
    this.dl = new Float32Array(64); this.dlI = 0;
    this.intakeEnv = 0; this.iz1 = 0; this.iz2 = 0;
    this.ev = { p1: 0, p2: 0, p3: 0, p4: 0 };
    this.port.onmessage = (e) => { if (e.data && e.data.cfg) this.setCfg(e.data.cfg); };
    // the config arrives with the node (a message could come too late for an offline render)
    if (options && options.processorOptions && options.processorOptions.cfg) this.setCfg(options.processorOptions.cfg);
  }
  rand() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  setCfg(c) {
    this.cfg = c;
    this.res = (c.res || []).map(([f, q, g]) => this.bp(f, q, g));
    this.pulses.length = 0;
  }
  // a band-pass biquad (constant peak gain), transposed direct form II
  bp(f, q, g) {
    const w = 2 * Math.PI * f / sampleRate, a = Math.sin(w) / (2 * q), a0 = 1 + a;
    return { b0: a / a0 * g, b2: -a / a0 * g, a1: -2 * Math.cos(w) / a0, a2: (1 - a) / a0, z1: 0, z2: 0 };
  }
  process(inputs, outputs, params) {
    const out = outputs[0];
    const L = out[0], R = out[1] || out[0];
    const n = L.length;
    const c = this.cfg;
    if (!c) { L.fill(0); if (R !== L) R.fill(0); return true; }
    const rpmT = params.rpm[0], loadT = params.load[0], gainT = params.gain[0];
    const dt = 1 / sampleRate;
    if (c.ev) { this.processEV(L, R, n, rpmT, loadT, gainT, dt); return true; }
    const res = this.res, P = this.pulses;
    // the silencer: a two-pole low-pass that opens with load and revs (recomputed once per block)
    const fc = Math.min(8000, 700 + 1700 * Math.max(0, this.load) + this.rpm * 0.2) * (c.bright || 1);
    const w0 = 2 * Math.PI * fc / sampleRate, al = Math.sin(w0) / (2 * 0.75), cw = Math.cos(w0), a0 = 1 + al;
    const lb0 = (1 - cw) / 2 / a0, lb1 = (1 - cw) / a0, la1 = -2 * cw / a0, la2 = (1 - al) / a0;
    for (let i = 0; i < n; i++) {
      // smooth the controls inside the block
      this.rpm += (rpmT - this.rpm) * 0.0025;
      this.load += (loadT - this.load) * 0.004;
      this.gain += (gainT - this.gain) * 0.002;
      const rpm = Math.max(300, this.rpm);
      const load = this.load;
      if (load > 0.2) this.lift = 0; else this.lift += dt;
      // the crank: one engine cycle = two revolutions, six firings
      const cyc = rpm / 120;            // cycles per second
      this.phase += cyc * dt;
      if (this.phase >= this.nextFire) {
        const k = this.cyl;
        this.cyl = (this.cyl + 1) % 6;
        this.nextFire += 1 / 6 * (1 + (this.rand() - 0.5) * c.jitter);
        const bank = k % 2 === 0 ? 1 : c.bank;
        const cylVar = c.cylVar[k];
        let amp, noise;
        const lp = Math.max(0, load);
        if (lp > 0.05) { amp = (0.35 + 0.65 * lp) * bank * cylVar; noise = c.noise * (0.5 + lp); }
        else {
          // overrun: a soft burble, sometimes a missed beat, now and then a pop when the revs are up
          amp = (0.16 + 0.08 * this.rand()) * bank * cylVar * (this.rand() < 0.12 ? 0.2 : 1);
          noise = c.noise * 0.6;
          const popChance = c.pops * (rpm > 3000 ? 1 : 0) * (this.lift < 1.6 ? 0.22 : 0.04);
          if (this.rand() < popChance) { amp = 1.4 + this.rand() * 0.8; noise = 2.2; }
        }
        const decay = c.decay * (1.3 - Math.min(0.5, rpm / 16000));
        P.push([0, amp, noise, decay]);
        this.intakeEnv += lp * c.intake * (0.3 + rpm / 9000);
      }
      // the excitation: decaying pulses, each with a quick attack and a noisy tail
      let ex = 0;
      for (let j = P.length - 1; j >= 0; j--) {
        const p = P[j];
        const a = p[0];
        const env = (1 - Math.exp(-a * 9000)) * Math.exp(-a / p[3]);
        ex += env * p[1] * (1 + (this.rand() * 2 - 1) * p[2] * 0.6);
        p[0] += dt;
        if (a > p[3] * 7) { P[j] = P[P.length - 1]; P.pop(); }
      }
      // resonators (exhaust, silencer, body)
      let s = ex * c.dry;
      for (let r = 0; r < res.length; r++) {
        const f = res[r];
        const y = f.b0 * ex + f.z1;
        f.z1 = -f.a1 * y + f.z2;
        f.z2 = f.b2 * ex - f.a2 * y;
        s += y;
      }
      // intake: band-limited noise breathing with every firing
      this.intakeEnv *= 0.9985;
      const nz = this.rand() * 2 - 1;
      this.iz1 += (nz - this.iz1) * c.intakeLo;
      this.iz2 += (this.iz1 - this.iz2) * c.intakeLo;
      s += (this.iz1 - this.iz2) * this.intakeEnv * 2.2;
      // a hint of valvetrain
      s += (this.rand() * 2 - 1) * c.mech * (rpm / 8000) * (0.5 + 0.5 * Math.sin(this.phase * Math.PI * 2 * 12));
      // tone and saturation
      const lpo = lb0 * s + this.lz1;
      this.lz1 = lb1 * s - la1 * lpo + this.lz2;
      this.lz2 = lb0 * s - la2 * lpo;
      let y = Math.tanh(lpo * c.drive) * this.gain;
      // DC blocker
      const o = y - this.dcx + 0.995 * this.dc;
      this.dcx = y; this.dc = o;
      // a little width: the right channel hears the pipes a fraction later
      this.dl[this.dlI] = o;
      const d = this.dl[(this.dlI + 64 - c.width) & 63];
      this.dlI = (this.dlI + 1) & 63;
      L[i] = o * 0.92 + d * 0.08;
      R[i] = d * 0.92 + o * 0.08;
    }
    return true;
  }
  processEV(L, R, n, rpmT, loadT, gainT, dt) {
    const E = this.ev, TAU = Math.PI * 2;
    for (let i = 0; i < n; i++) {
      this.rpm += (rpmT - this.rpm) * 0.003;
      this.load += (loadT - this.load) * 0.004;
      this.gain += (gainT - this.gain) * 0.002;
      const rps = this.rpm / 60;
      const ld = this.load, la = Math.abs(ld);
      const f1 = rps * 2.4 + 18;             // motor whine
      const f2 = rps * 7.1 + 40;             // gear mesh
      E.p1 = (E.p1 + f1 * dt) % 1; E.p2 = (E.p2 + f2 * dt) % 1; E.p3 = (E.p3 + (f1 * 0.5) * dt) % 1; E.p4 = (E.p4 + 7800 * dt) % 1;
      const whine = Math.sin(TAU * E.p1) * 0.55 + Math.sin(TAU * E.p1 * 2) * 0.18 * (0.4 + la) + Math.sin(TAU * E.p1 * 3) * 0.06;
      const mesh = Math.sin(TAU * E.p2 + Math.sin(TAU * E.p3) * 0.6) * 0.14;
      const hum = Math.sin(TAU * E.p3) * 0.3;
      const inv = Math.sin(TAU * E.p4) * 0.004 * la;
      const level = (0.25 + 0.75 * Math.min(1, rps / 60)) * (0.45 + 0.55 * la) * (ld < 0 ? 0.8 : 1);
      let s = (whine * (ld < 0 ? 0.7 : 1) + mesh + hum * 0.6 + inv) * level * 0.4;
      s += (this.rand() * 2 - 1) * 0.0025 * level;
      const y = Math.tanh(s * 1.3) * this.gain;
      this.dl[this.dlI] = y;
      const d = this.dl[(this.dlI + 64 - 18) & 63];
      this.dlI = (this.dlI + 1) & 63;
      L[i] = y * 0.85 + d * 0.15; R[i] = d * 0.85 + y * 0.15;
    }
  }
}
registerProcessor('engine', EngineProcessor);
