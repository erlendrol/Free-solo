'use strict';
/* Music data. Melodies are traditional / public domain (Jingle Bells, 1857). */
(function () {
  const G = window.G;
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function midiOf(n) {
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
    if (!m) throw new Error('bad note ' + n);
    return 12 * (parseInt(m[3], 10) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // chord: bass root (midi) + intervals
  const CHORDS = {
    C: [36, [0, 4, 7]], F: [41, [0, 4, 7]], G: [43, [0, 4, 7]], G7: [43, [0, 4, 7, 10]],
    D7: [38, [0, 4, 7, 10]], Am: [45, [0, 3, 7]], Dm: [38, [0, 3, 7]], E7: [40, [0, 4, 7, 10]],
    A7: [45, [0, 4, 7, 10]], Em: [40, [0, 3, 7]], D: [38, [0, 4, 7]], B7: [47, [0, 4, 7, 10]],
  };

  /**
   * def: { bpm, bars, channels: [ {name, wave, vol, ..., seq:'E5:4 r:2 ...'} | {drums:'k...s...'} ] }
   */
  function compile(def) {
    const length = def.bars * (def.barSteps || 16);
    const events = Array.from({ length }, () => []);
    for (const ch of def.channels) {
      if (ch.drums) {
        for (let i = 0; i < length && i < ch.drums.length; i++) {
          const s = ch.drums[i];
          if (s !== '.') events[i].push({ ch, drum: s });
        }
        continue;
      }
      let pos = 0;
      for (const tok of ch.seq.trim().split(/\s+/)) {
        const [n, ds] = tok.split(':');
        const d = parseInt(ds || '1', 10);
        if (n !== 'r' && pos < length) events[pos].push({ ch, f: freq(midiOf(n) + (ch.transpose || 0)), d: Math.max(1, d - (ch.gap || 0)) });
        pos += d;
      }
    }
    return { events, length, stepDur: 60 / def.bpm / 4, name: def.name, once: !!def.once };
  }

  function midiName(m) {
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    return names[m % 12] + (Math.floor(m / 12) - 1);
  }

  function bassFor(chords, style) {
    const out = [];
    for (const c of chords) {
      const [r, iv] = CHORDS[c];
      const root = midiName(r), fifth = midiName(r + 7), oct = midiName(r + 12);
      if (style === 'walk') out.push(`${root}:3 r:1 ${fifth}:3 r:1 ${root}:3 r:1 ${fifth}:2 ${oct}:2`);
      else out.push(`${root}:3 r:1 ${fifth}:3 r:1 ${root}:3 r:1 ${fifth}:3 r:1`);
      void iv;
    }
    return out.join(' ');
  }

  function arpFor(chords, octaveShift = 24) {
    const out = [];
    for (const c of chords) {
      const [r, iv] = CHORDS[c];
      const tones = iv.length === 3 ? [0, 1, 2, 3] : [0, 1, 2, 3];
      const notes = tones.map((i) => (i < iv.length ? r + octaveShift + iv[i] : r + octaveShift + 12));
      for (let s = 0; s < 16; s++) out.push(midiName(notes[s % 4]) + ':1');
    }
    return out.join(' ');
  }

  // ---------------- Jingle Bells (verse + chorus) ----------------
  const verse = [
    'G4:4 E5:4 D5:4 C5:4', 'G4:12 G4:2 G4:2', 'G4:4 E5:4 D5:4 C5:4', 'A4:16',
    'A4:4 F5:4 E5:4 D5:4', 'B4:16', 'G5:4 G5:4 F5:4 D5:4', 'E5:16',
    'G4:4 E5:4 D5:4 C5:4', 'G4:16', 'G4:4 E5:4 D5:4 C5:4', 'A4:12 A4:4',
    'A4:4 F5:4 E5:4 D5:4', 'G5:4 G5:4 G5:4 G5:4', 'A5:4 G5:4 F5:4 D5:4', 'C5:8 r:4 G4:4',
  ];
  const verseCh = ['C', 'C', 'C', 'F', 'F', 'G', 'G7', 'C', 'C', 'C', 'C', 'F', 'F', 'G', 'G7', 'C'];
  const chorusA = ['E5:4 E5:4 E5:8', 'E5:4 E5:4 E5:8', 'E5:4 G5:4 C5:6 D5:2', 'E5:16'];
  const chorus = [
    ...chorusA,
    'F5:4 F5:4 F5:6 F5:2', 'F5:4 E5:4 E5:4 E5:2 E5:2', 'E5:4 D5:4 D5:4 E5:4', 'D5:8 G5:8',
    ...chorusA,
    'F5:4 F5:4 F5:6 F5:2', 'F5:4 E5:4 E5:4 E5:2 E5:2', 'G5:4 G5:4 F5:4 D5:4', 'C5:12 r:4',
  ];
  const chorusCh = ['C', 'C', 'C', 'C', 'F', 'C', 'D7', 'G', 'C', 'C', 'C', 'C', 'F', 'C', 'G7', 'C'];

  const allCh = [...verseCh, ...chorusCh];
  const drumsVerse = 'k.......s.......k.....k.s.......';
  const rep = (s, n) => Array(n).fill(s).join('');
  const drums = rep(drumsVerse, 7) + 'k.......s.......k...s...s.s.ssss' +
    rep('k.......s.....k.k.k.....s.......', 7) + 'k...s...s.s.s.s.kk..s...k.......';
  const hats = rep('..h...h...h...h.', 16) + rep('h.h.h.h.h.h.h.ho', 15) + 'h.h.h.h.o.......';

  const jingleDef = {
    name: 'jingle',
    bpm: 150,
    bars: 32,
    channels: [
      { name: 'lead', wave: 'p25', vol: 0.12, sustain: 0.55, decay: 0.15, echo: true, vib: true, gap: 0, seq: [...verse, ...chorus].join(' ') },
      { name: 'bass', wave: 'triangle', vol: 0.32, sustain: 0.8, decay: 0.2, seq: bassFor(allCh, 'walk') },
      { name: 'arp', wave: 'p12', vol: 0.035, sustain: 0.4, decay: 0.05, seq: arpFor(verseCh, 24).replace(/:1/g, ':1') + ' ' + arpFor(chorusCh, 24) },
      { name: 'drums', vol: 0.8, drums },
      { name: 'hats', vol: 0.8, drums: hats },
    ],
  };

  // ---------------- short jingles ----------------
  const fanfareDef = {
    name: 'fanfare', bpm: 160, bars: 2, once: true,
    channels: [
      { name: 'lead', wave: 'p25', vol: 0.12, sustain: 0.7, decay: 0.2, echo: true, seq: 'C5:2 E5:2 G5:2 C6:6 G5:2 C6:8 r:10' },
      { name: 'bass', wave: 'triangle', vol: 0.3, sustain: 0.8, seq: 'C3:4 G3:4 C3:4 G2:4 C3:8 r:8' },
      { name: 'drums', vol: 0.8, drums: 'k...s...k.k.s.s.k...............' },
    ],
  };

  // ---------------- We Wish You a Merry Christmas (traditional), waltz time ----------------
  const wishBars = [
    'G4:4 G4:2 A4:2 G4:2 F#4:2', 'E4:4 E4:4 E4:4', 'A4:4 A4:2 B4:2 A4:2 G4:2', 'F#4:4 D4:4 D4:4',
    'B4:4 B4:2 C5:2 B4:2 A4:2', 'G4:4 E4:4 D4:2 D4:2', 'E4:4 A4:4 F#4:4', 'G4:8 D4:4',
  ];
  const wishCh = ['G', 'C', 'A7', 'D', 'B7', 'Em', 'D7', 'G'];
  const name = (m) => midiName(m);
  const waltzBass = (chs) => chs.map((c) => `${name(CHORDS[c][0])}:4 r:8`).join(' ');
  const waltzPah = (chs, idx) => chs.map((c) => {
    const [r, iv] = CHORDS[c];
    const n = name(r + 12 + iv[Math.min(idx, iv.length - 1)]);
    return `r:4 ${n}:3 r:1 ${n}:3 r:1`;
  }).join(' ');
  const wishAll = [...wishCh, ...wishCh];
  const wishDef = {
    name: 'wish', bpm: 132, bars: 16, barSteps: 12,
    channels: [
      { name: 'lead', wave: 'p25', vol: 0.11, sustain: 0.6, decay: 0.15, echo: true, vib: true, transpose: 12, seq: [...wishBars, ...wishBars].join(' ') },
      { name: 'bass', wave: 'triangle', vol: 0.34, sustain: 0.8, decay: 0.2, seq: waltzBass(wishAll) },
      { name: 'pah1', wave: 'p50', vol: 0.035, sustain: 0.4, decay: 0.06, seq: waltzPah(wishAll, 1) },
      { name: 'pah2', wave: 'p50', vol: 0.03, sustain: 0.4, decay: 0.06, seq: waltzPah(wishAll, 2) },
      { name: 'drums', vol: 0.7, drums: 'k...h...h...'.repeat(8) + 'k...s...s...'.repeat(7) + 'k...s.s.ssss' },
    ],
  };

  G.music = {
    compile,
    jingle: compile(jingleDef),
    fanfare: compile(fanfareDef),
    wish: compile(wishDef),
  };
})();
