'use strict';
/* Adventskalenderen: lukene fra kalender/doors.js, åpne-animasjon som huskes, nedtelling, lyd (av som standard),
 * navn og språk (spørres ved første oppstart, lagres for kalenderen og alle lukene via kalender/lang.js). */
(function () {
  const $ = (s) => document.querySelector(s);
  const DOORS = (window.KALENDER_DOORS || []).slice().sort((a, b) => a.n - b.n);
  const KAL = window.KAL || { lang: 'no', en: false, name: '', chosen: true, t: (no) => no, set() {}, load() {} };

  // ---------- text in both languages ----------
  const TXT = {
    no: {
      sub: 'en liten adventskalender', doors: 'Luker', soon: 'Kommer snart', tap: 'Trykk for å åpne', play: 'Spill',
      net: 'På nett', netLong: 'Kan spilles sammen på nett, hver på sin enhet',
      door: (n) => `Luke ${n}`, doorSoon: (n) => `Luke ${n}: kommer snart`, doorTap: (n) => `Luke ${n}: trykk for å åpne`,
      days: (d) => `<b>${d}</b> dager til julaften`, tomorrow: 'I morgen er det <b>julaften</b>!',
      today: '<b>God jul!</b> Det er julaften i dag', newYear: '<b>Godt nytt år!</b>', xmas: '<b>God jul!</b>', month: 'Desember',
      gift: (n) => (n ? `En gave fra Claude til ${n} · jula 2026` : 'En gave fra Claude · jula 2026'),
      install: 'Legg til på startskjermen', soundOn: 'Lyd på', soundOff: 'Lyd av', sound: 'Lyd', who: 'Navn og språk',
      whoTitle: 'Hvem er kalenderen til?', whoName: 'Navnet ditt', whoGo: 'Åpne kalenderen', whoSave: 'Lagre',
      title: 'Free Solo – en liten adventskalender',
    },
    en: {
      sub: 'a little advent calendar', doors: 'Doors', soon: 'Coming soon', tap: 'Tap to open', play: 'Play',
      net: 'Online', netLong: 'Can be played together online, each on their own device',
      door: (n) => `Door ${n}`, doorSoon: (n) => `Door ${n}: coming soon`, doorTap: (n) => `Door ${n}: tap to open`,
      days: (d) => `<b>${d}</b> days until Christmas Eve`, tomorrow: 'Tomorrow is <b>Christmas Eve</b>!',
      today: '<b>Merry Christmas!</b> It is Christmas Eve', newYear: '<b>Happy New Year!</b>', xmas: '<b>Merry Christmas!</b>', month: 'December',
      gift: (n) => (n ? `A gift from Claude to ${n} · Christmas 2026` : 'A gift from Claude · Christmas 2026'),
      install: 'Add to home screen', soundOn: 'Sound on', soundOff: 'Sound off', sound: 'Sound', who: 'Name and language',
      whoTitle: 'Who is this calendar for?', whoName: 'Your name', whoGo: 'Open the calendar', whoSave: 'Save',
      title: 'Free Solo – a little advent calendar',
    },
  };
  const tx = (k, ...a) => { const v = (TXT[KAL.lang] || TXT.no)[k]; return typeof v === 'function' ? v(...a) : v; };
  const sub = (d) => (KAL.en && d.en && d.en.subtitle) || d.subtitle || '';
  const ttl = (d) => (KAL.en && d.en && d.en.title) || d.title || '';
  const pic = (d) => (KAL.en && d.en && d.en.thumb) || d.thumb || '';

  // ---------- storage (localStorage with an in-memory fallback) ----------
  const mem = {};
  const store = {
    get(k, d) {
      try { const v = localStorage.getItem('kalender_' + k); if (v != null) return JSON.parse(v); } catch (e) { /* ignore */ }
      return k in mem ? mem[k] : d;
    },
    set(k, v) {
      mem[k] = v;
      try { localStorage.setItem('kalender_' + k, JSON.stringify(v)); } catch (e) { /* ignore */ }
    },
    clear() {
      for (const k in mem) delete mem[k];
      try { Object.keys(localStorage).filter((k) => k.indexOf('kalender_') === 0).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
    },
  };
  // ?fresh=1: forget which doors have been opened (for testing / showing someone)
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('fresh')) {
      store.clear(); q.delete('fresh');
      KAL.chosen = false; KAL.load(KAL.lang);
      const qs = q.toString();
      history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    }
  } catch (e) { /* ignore */ }
  const opened = new Set((store.get('opened', []) || []).filter((n) => typeof n === 'number'));

  // ---------- sound (WebAudio, off by default) ----------
  const Snd = {
    on: store.get('sound', false) === true,
    ctx: null,
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    bell(freq, when, dur, vol) {
      const c = this.ctx, t = c.currentTime + when;
      for (const [m, v] of [[1, 1], [2.76, 0.35], [5.4, 0.14], [0.5, 0.18]]) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = freq * m;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * v, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (m > 2 ? 0.45 : 1));
        o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
      }
    },
    noise(when, dur, vol, f0, f1, q) {
      const c = this.ctx, t = c.currentTime + when;
      const len = Math.ceil(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const s = c.createBufferSource(); s.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1.2;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
    },
    open() {
      if (!this.on || !this.ensure()) return;
      // a little creak, a whoosh and a run of bells (E major pentatonic)
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(140, t + 0.18); o.frequency.linearRampToValueAtTime(110, t + 0.32);
      f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.4);
      this.noise(0.12, 0.7, 0.12, 500, 2400, 0.8);
      [659.3, 830.6, 987.8, 1318.5, 1661.2].forEach((fq, i) => this.bell(fq, 0.38 + i * 0.085, 1.6, 0.07));
    },
    ting() {
      if (!this.on || !this.ensure()) return;
      const notes = [1318.5, 1480, 1661.2, 1975.5, 2217.5];
      this.bell(notes[(Math.random() * notes.length) | 0], 0, 0.9, 0.035);
    },
    locked() {
      if (!this.on || !this.ensure()) return;
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.2);
      this.noise(0.02, 0.25, 0.05, 4000, 7000, 2);
    },
    go() {
      if (!this.on || !this.ensure()) return;
      this.bell(987.8, 0, 0.8, 0.05); this.bell(1318.5, 0.07, 0.9, 0.05);
    },
  };

  // ---------- doors ----------
  const grid = $('#doors');
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const icon = (id, cls) => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const safeColor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#7a2030');

  function leaf(d, locked) {
    const L = el('div', 'leaf');
    const front = el('div', 'front');
    front.innerHTML =
      '<span class="panel"></span>' +
      '<svg class="rose" aria-hidden="true"><use href="#i-selbu"/></svg>' +
      `<span class="num">${d.n}</span>` +
      (locked
        ? `<span class="frost">${icon('i-flake')}</span><span class="soon">${icon('i-lock')}<span>${esc(tx('soon'))}</span></span>`
        : `<span class="hint">${esc(tx('tap'))}</span><span class="seam"></span>`) +
      '<span class="knob"></span>';
    if (locked) {
      // a few frost crystals at random-looking but stable spots
      const fr = front.querySelector('.frost');
      fr.innerHTML = '';
      for (const [x, y, s] of [[8, 9, 16], [80, 14, 10], [14, 82, 11], [84, 78, 15], [70, 4, 7]]) {
        fr.insertAdjacentHTML('beforeend', `<svg class="ic" aria-hidden="true" style="left:${x}%;top:${y}%;width:${s}cqw;height:${s}cqw"><use href="#i-flake"/></svg>`);
      }
    }
    L.appendChild(front);
    L.appendChild(el('div', 'back'));
    return L;
  }

  function inside(d) {
    const box = el('div', 'inside');
    box.innerHTML =
      `<div class="thumb">${pic(d) ? `<img src="${esc(pic(d))}" alt="" decoding="async" draggable="false">` : ''}<span class="badge">${d.n}</span>` +
      `${d.net ? `<span class="net" aria-hidden="true" title="${esc(tx('netLong'))}">${icon('i-net')}${esc(tx('net'))}</span>` : ''}</div>` +
      `<div class="info"><h2 class="gtitle${ttl(d).length > 11 ? ' long' : ''}">${esc(ttl(d))}</h2><p class="gsub">${esc(sub(d))}</p></div>` +
      `<span class="play">${icon('i-play')}${esc(tx('play'))}</span>`;
    return box;
  }

  function label(d) {
    if (d.status !== 'open') return tx('doorSoon', d.n);
    return opened.has(d.n) ? `${tx('door', d.n)}: ${ttl(d)}. ${sub(d)}${d.net ? '. ' + tx('netLong') : ''}`.trim() : tx('doorTap', d.n);
  }

  function build() {
    grid.textContent = '';
    for (const d of DOORS) {
      const open = d.status === 'open' && d.href;
      let node;
      if (open) {
        node = el('a', 'door ' + (opened.has(d.n) ? 'is-open' : 'is-ready'));
        node.href = d.href;
        node.appendChild(el('div', 'frame'));
        node.appendChild(inside(d));
        node.appendChild(leaf(d, false));
        node.addEventListener('click', (e) => onDoor(e, node, d));
      } else {
        node = el('div', 'door is-locked');
        node.setAttribute('aria-disabled', 'true');
        node.setAttribute('role', 'img');
        node.appendChild(el('div', 'frame'));
        node.appendChild(leaf(d, true));
        node.addEventListener('click', () => onLocked(node));
      }
      node.dataset.n = d.n;
      node.style.setProperty('--c', safeColor(d.color));
      node.setAttribute('aria-label', label(d));
      node.appendChild(el('span', 'snowcap v' + (d.n % 3)));
      grid.appendChild(node);
    }
  }

  function rectOf(node) { return node.getBoundingClientRect(); }

  function onDoor(e, node, d) {
    if (node.classList.contains('is-opening')) { e.preventDefault(); return; }
    if (!opened.has(d.n)) {
      e.preventDefault();
      openDoor(node, d);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return; // new tab etc.
    e.preventDefault();
    Snd.go();
    node.classList.add('leaving');
    const r = rectOf(node);
    if (window.Scene) Scene.sparkle(r.left + r.width / 2, r.top + r.height * 0.88);
    setTimeout(() => { location.href = node.href; }, 230);
  }

  function openDoor(node, d) {
    node.classList.add('is-opening');
    Snd.open();
    const r = rectOf(node);
    if (window.Scene) {
      Scene.puff(r.left + r.width / 2, r.top + 2, r.width * 0.9);
      setTimeout(() => Scene.burst(r.left + r.width / 2, r.top + r.height * 0.45, r.width, r.height), 420);
    }
    opened.add(d.n);
    store.set('opened', [...opened].sort((a, b) => a - b));
    const done = () => {
      if (!node.classList.contains('is-opening')) return;
      node.classList.remove('is-opening', 'is-ready');
      node.classList.add('is-open');
      node.setAttribute('aria-label', label(d));
    };
    const lf = node.querySelector('.leaf');
    lf.addEventListener('animationend', (ev) => { if (ev.target === lf) done(); }, { once: true });
    setTimeout(done, 1700); // in case animationend never arrives
  }

  function onLocked(node) {
    node.classList.remove('wiggle');
    void node.offsetWidth;
    node.classList.add('wiggle');
    Snd.locked();
    const r = rectOf(node);
    if (window.Scene) Scene.frost(r.left + r.width / 2, r.top + r.height / 2, r.width * 0.8, r.height * 0.8);
  }

  // ---------- layout: the biggest doors that fit the screen ----------
  function layout() {
    const n = grid.children.length;
    if (!n) return;
    const cs = getComputedStyle(grid);
    const gap = parseFloat(cs.columnGap) || 18;
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const Wa = grid.clientWidth;
    const page = $('.page');
    const ps = getComputedStyle(page);
    const used = $('.head').offsetHeight + $('.foot').offsetHeight + parseFloat(ps.paddingTop) + parseFloat(ps.paddingBottom) + padY + 10;
    const Ha = Math.max(160, window.innerHeight - used);
    const maxW = Math.min(290, Math.max(200, window.innerWidth * 0.3)), minW = 128;
    let best = 0;
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c);
      const w = Math.min((Wa - (c - 1) * gap) / c, ((Ha - (r - 1) * gap) / r) * 0.75, maxW);
      if (w > best + 0.5) best = w;
    }
    if (best < minW) {
      const c = Math.max(1, Math.floor((Wa + gap) / (minW + gap)));
      best = Math.min(maxW, (Wa - (c - 1) * gap) / c);
    }
    grid.style.setProperty('--dw', Math.floor(best) + 'px');
    for (const d of grid.children) d.style.setProperty('--dw', Math.floor(best) + 'px');
  }

  // ---------- countdown to Christmas Eve ----------
  function countdown() {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth(), day = now.getDate();
    const today = Date.UTC(y, m, day);
    let html;
    const d = Math.round((Date.UTC(y, 11, 24) - today) / 864e5);
    if (d > 1) html = tx('days', d);
    else if (d === 1) html = tx('tomorrow');
    else if (d === 0) html = tx('today');
    else if (day === 31) html = tx('newYear');
    else html = tx('xmas');
    $('#count-text').innerHTML = html;
    // next update just after midnight
    const next = new Date(y, m, day + 1, 0, 0, 5) - now;
    clearTimeout(countdown.timer);
    countdown.timer = setTimeout(countdown, Math.min(Math.max(next, 60e3), 864e5));
  }

  // ---------- sound toggle ----------
  const sbtn = $('#sound');
  function paintSound() {
    sbtn.setAttribute('aria-pressed', Snd.on ? 'true' : 'false');
    sbtn.setAttribute('aria-label', tx(Snd.on ? 'soundOn' : 'soundOff'));
    sbtn.title = tx('sound');
    sbtn.innerHTML = icon(Snd.on ? 'i-sound-on' : 'i-sound-off');
  }
  sbtn.addEventListener('click', () => {
    Snd.on = !Snd.on;
    store.set('sound', Snd.on);
    paintSound();
    if (Snd.on) Snd.ting();
  });
  if (window.Scene) Scene.onSkyTap = () => Snd.ting();

  // ---------- install on home screen (Chrome/Android) ----------
  let installEvt = null;
  const ibtn = $('#install');
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; ibtn.hidden = false; layout(); });
  window.addEventListener('appinstalled', () => { installEvt = null; ibtn.hidden = true; });
  ibtn.addEventListener('click', () => {
    if (!installEvt) return;
    const p = installEvt; installEvt = null; ibtn.hidden = true;
    try { p.prompt(); } catch (e) { /* ignore */ }
  });

  // coming back with the back button (bfcache): undo the leaving state
  window.addEventListener('pageshow', () => { for (const d of grid.querySelectorAll('.leaving')) d.classList.remove('leaving'); });

  // ---------- name and language (asked the first time, the person button changes them) ----------
  function paintText() {
    document.documentElement.lang = KAL.en ? 'en' : 'nb';
    document.title = tx('title');
    $('.t-sub').textContent = tx('sub');
    grid.setAttribute('aria-label', tx('doors'));
    $('#gift').textContent = tx('gift', KAL.name);
    ibtn.textContent = tx('install');
    wbtn.setAttribute('aria-label', tx('who')); wbtn.title = tx('who');
  }
  const who = $('#who'), wform = $('#who-form'), wname = $('#who-name'), wgo = $('#who-go'), wbtn = $('#who-btn');
  let wlang = KAL.lang, firstTime = false, lastFocus = null;
  function paintWho() {
    const t = TXT[wlang];
    $('#who-title').textContent = t.whoTitle;
    $('#who-name-lbl').textContent = t.whoName;
    wname.placeholder = t.whoName;
    wgo.textContent = firstTime ? t.whoGo : t.whoSave;
    for (const b of wform.querySelectorAll('[data-lang]')) b.setAttribute('aria-checked', b.dataset.lang === wlang ? 'true' : 'false');
    wgo.disabled = !KAL.clean(wname.value);
  }
  function openWho(first) {
    firstTime = !!first;
    wlang = KAL.lang;
    wname.value = KAL.name || '';
    paintWho();
    lastFocus = document.activeElement;
    who.hidden = false;
    document.body.classList.add('who-open');
    // the keyboard pops up by itself only where there is a real one
    if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) setTimeout(() => wname.focus(), 60);
  }
  function closeWho() {
    who.hidden = true;
    document.body.classList.remove('who-open');
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* ignore */ }
  }
  wform.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]');
    if (!b) return;
    wlang = b.dataset.lang;
    paintWho();
    Snd.ting();
  });
  wname.addEventListener('input', paintWho);
  wform.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = KAL.clean(wname.value);
    if (!name) { wname.focus(); return; }
    wname.blur();
    KAL.set(wlang, name);
    paintText(); build(); layout(); paintSound(); countdown();
    closeWho();
    Snd.go();
  });
  who.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !firstTime) { e.preventDefault(); closeWho(); }
    if (e.key === 'Tab') {
      // keep the focus inside the card
      const f = [...wform.querySelectorAll('input, button:not([disabled])')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  who.addEventListener('click', (e) => { if (e.target === who && !firstTime) closeWho(); });
  wbtn.addEventListener('click', () => openWho(false));

  paintText();
  build();
  paintSound();
  countdown();
  layout();
  if (!KAL.chosen || !KAL.name) openWho(true);
  let lt = 0;
  window.addEventListener('resize', () => { cancelAnimationFrame(lt); lt = requestAnimationFrame(layout); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout).catch(() => {});

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  window.Kalender = { layout, opened, store, openWho };
})();
