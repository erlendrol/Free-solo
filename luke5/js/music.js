'use strict';
/* Music data (all original). The theme of the games in D major: a proud brass tune over warm strings, bass,
   glockenspiel and timpani. Arrangements: title (full), menu bed (calm), the podium anthem (slow and grand),
   and short jingles (fanfare before an event, medal sting, false start). No music during the events
   themselves — the crowd and the sounds of the sport carry those. */
(function () {
  const G = window.G;
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midiOf(n) {
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
    if (!m) throw new Error('bad note ' + n);
    return 12 * (parseInt(m[3], 10) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const nameOf = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
  const CH = {
    D: [38, [0, 4, 7]], Bm: [35, [0, 3, 7]], G: [43, [0, 4, 7]], A: [33, [0, 4, 7]], A7: [33, [0, 4, 7, 10]], 'F#m': [42, [0, 3, 7]],
    Em: [40, [0, 3, 7]], Gmaj7: [43, [0, 4, 7, 11]], Dsus: [38, [0, 5, 7]], E7: [40, [0, 4, 7, 10]],
  };

  function compile(def) {
    const bs = def.barSteps || 16;
    const length = def.bars * bs;
    const events = Array.from({ length }, () => []);
    for (const ch of def.channels) {
      if (ch.drums != null) {
        for (let i = 0; i < length && i < ch.drums.length; i++) { const s = ch.drums[i]; if (s !== '.') events[i].push({ ch, drum: s }); }
        continue;
      }
      let pos = 0;
      for (const tok of ch.seq.trim().split(/\s+/)) {
        const [n, ds] = tok.split(':');
        const d = parseInt(ds || '1', 10);
        if (n !== 'r' && pos < length) {
          for (const nn of n.split('+')) events[pos].push({ ch, f: freq(midiOf(nn) + (ch.transpose || 0)), d: Math.max(1, d - (ch.gap || 0)) });
        }
        pos += d;
      }
    }
    return { events, length, stepDur: 60 / def.bpm / 4, name: def.name, once: !!def.once };
  }
  function split(chords, bs) {
    const out = [];
    for (const c of chords) { const parts = c.split(' '); for (const p of parts) out.push([p, bs / parts.length]); }
    return out;
  }
  function bassLine(chords, bs, style) {
    const toks = [];
    for (const [c, len] of split(chords, bs)) {
      const r = CH[c][0], root = nameOf(r), fifth = nameOf(r + 7), oct = nameOf(r + 12);
      if (style === 'walk' && len >= 16) toks.push(root + ':6', fifth + ':2', oct + ':4', fifth + ':4');
      else if (style === 'pulse') { for (let i = 0; i < len; i += 4) toks.push((i % 8 ? fifth : root) + ':4'); }
      else toks.push(root + ':' + (len - 2), fifth + ':2');
    }
    return toks.join(' ');
  }
  function padLine(chords, bs, oct) {
    return split(chords, bs).map(([c, len]) => { const [r, iv] = CH[c]; return iv.slice(0, 3).map((i) => nameOf(r + oct + i)).join('+') + ':' + len; }).join(' ');
  }
  function arpLine(chords, bs, oct, rate, pattern) {
    const toks = [];
    pattern = pattern || [0, 1, 2, 3, 2, 1];
    for (const [c, len] of split(chords, bs)) {
      const [r, iv] = CH[c];
      const notes = [r + oct + iv[0], r + oct + iv[1], r + oct + iv[2], r + oct + 12 + iv[0]];
      for (let s = 0, k = 0; s < len; s += rate, k++) toks.push(nameOf(notes[pattern[k % pattern.length]]) + ':' + rate);
    }
    return toks.join(' ');
  }
  const rep = (s, n) => Array(n).fill(s).join('');

  // ---------------- the theme ----------------
  const chA = ['D', 'D', 'G', 'A', 'D', 'Bm', 'G A', 'D'];
  const melA = [
    'A4:6 D5:2 F#5:4 E5:4', 'D5:6 E5:2 F#5:4 A5:4', 'B5:6 A5:2 G5:4 F#5:4', 'E5:12 r:4',
    'A4:6 D5:2 F#5:4 E5:4', 'D5:6 E5:2 F#5:4 B5:4', 'A5:6 G5:2 F#5:4 E5:4', 'D5:12 r:4',
  ];
  const chB = ['Bm', 'G', 'A', 'D', 'G', 'D', 'Em A7', 'D'];
  const melB = [
    'F#5:4 G5:4 A5:8', 'G5:4 F#5:4 E5:8', 'E5:4 F#5:4 G5:6 F#5:2', 'F#5:12 r:4',
    'B5:6 A5:2 G5:4 B5:4', 'A5:6 G5:2 F#5:4 D5:4', 'E5:4 F#5:4 G5:4 C#5:4', 'D5:12 r:4',
  ];
  const chords = chA.concat(chB);
  const mel = melA.concat(melB).join(' ');
  // a counter-line for the horns: long chord tones
  const horns = chords.map((c) => { const parts = c.split(' '); return parts.map((p) => { const [r, iv] = CH[p]; return nameOf(r + 24 + iv[1]) + ':' + 16 / parts.length; }).join(' '); }).join(' ');
  const timp = (bars) => { let s = ''; for (let b = 0; b < bars; b++) s += b % 8 === 7 ? 't.......r.......' : b % 2 ? '........t.......' : 't...............'; return s; };

  const STR = { wave: 'sawtooth', lp: 1500, attack: 0.3, sustain: 0.85, decay: 0.8, release: 0.45 };
  const BRASS = { wave: 'brass', lp: 2600, attack: 0.045, sustain: 0.75, decay: 0.35, release: 0.18, vib: true };
  const titleDef = {
    name: 'title', bpm: 86, bars: 16,
    channels: [
      Object.assign({ layer: 0, vol: 0.03, seq: padLine(chords, 16, 24), pan: -0.3 }, STR),
      Object.assign({ layer: 0, vol: 0.026, seq: padLine(chords, 16, 36), pan: 0.3, detune: 7 }, STR),
      { layer: 0, wave: 'triangle', vol: 0.2, attack: 0.02, sustain: 0.75, decay: 0.4, release: 0.15, seq: bassLine(chords, 16, 'walk') },
      Object.assign({ layer: 0, vol: 0.1, echo: true, seq: mel }, BRASS),
      Object.assign({ layer: 0, vol: 0.035, seq: horns, pan: 0.4 }, BRASS, { lp: 1500, vib: false }),
      { layer: 0, wave: 'sine', vol: 0.03, attack: 0.002, sustain: 0.05, decay: 0.15, release: 0.4, echo: true, transpose: 24, seq: arpLine(chords, 16, 36, 4, [0, 1, 2, 3]), pan: 0.5 },
      { layer: 0, vol: 0.8, drums: timp(16) },
      { layer: 0, vol: 0.5, drums: rep('g...............', 16) },
    ],
  };
  const menuDef = {
    name: 'menu', bpm: 76, bars: 8,
    channels: [
      Object.assign({ layer: 0, vol: 0.03, seq: padLine(chA, 16, 24) }, STR, { lp: 1100 }),
      { layer: 0, wave: 'triangle', vol: 0.15, attack: 0.03, sustain: 0.8, decay: 0.5, release: 0.3, seq: bassLine(chA, 16, 'long') },
      { layer: 0, wave: 'triangle', vol: 0.07, attack: 0.02, sustain: 0.55, decay: 0.35, release: 0.2, echo: true, vib: true, seq: melA.join(' ') },
      { layer: 0, wave: 'sine', vol: 0.028, attack: 0.002, sustain: 0.05, decay: 0.2, release: 0.5, echo: true, seq: arpLine(chA, 16, 48, 2, [0, 1, 2, 3, 2, 1, 2, 3]), pan: -0.4 },
    ],
  };
  const anthemDef = {
    name: 'anthem', bpm: 70, bars: 16,
    channels: [
      Object.assign({ layer: 0, vol: 0.034, seq: padLine(chords, 16, 24), pan: -0.35 }, STR),
      Object.assign({ layer: 0, vol: 0.03, seq: padLine(chords, 16, 36), pan: 0.35, detune: 8 }, STR),
      { layer: 0, wave: 'triangle', vol: 0.22, attack: 0.03, sustain: 0.8, decay: 0.5, release: 0.25, seq: bassLine(chords, 16, 'long') },
      Object.assign({ layer: 0, vol: 0.12, echo: true, seq: mel }, BRASS),
      Object.assign({ layer: 0, vol: 0.05, transpose: -12, seq: mel, pan: -0.3 }, BRASS, { lp: 1400 }),
      Object.assign({ layer: 0, vol: 0.04, seq: horns, pan: 0.4 }, BRASS, { lp: 1600, vib: false }),
      { layer: 0, vol: 1, drums: timp(16) },
      { layer: 0, vol: 0.7, drums: rep('g.......g.......', 16) },
    ],
  };
  const jingle = (name, bpm, bars, lead, low, drums) => compile({
    name, bpm, bars, once: true,
    channels: [
      Object.assign({ layer: 0, vol: 0.12, echo: true, seq: lead }, BRASS),
      Object.assign({ layer: 0, vol: 0.05, seq: low }, BRASS, { lp: 1400, vib: false }),
      { layer: 0, vol: 0.9, drums: drums || '' },
    ],
  });

  G.music = {
    compile,
    title: compile(titleDef),
    menu: compile(menuDef),
    anthem: compile(anthemDef),
    fanfare: jingle('fanfare', 112, 3, 'D5:2 D5:2 D5:2 A5:10 F#5:2 G5:2 A5:2 D6:10 r:16', 'D4+A4:16 D4+F#4+A4:16 r:16', 't.......t...t...t...............t...............'),
    medal: jingle('medal', 120, 2, 'A5:2 B5:2 C#6:2 D6:10 r:16', 'D4+F#4:8 A3+E4:8 D4+F#4+A4:16', 't...........t...r...............'),
    sad: jingle('sad', 90, 2, 'A4:4 G4:4 F#4:4 E4:4 D4:12 r:4', 'D3+A3:16 A2+E3:8 D3+A3:8', ''),
  };
})();
