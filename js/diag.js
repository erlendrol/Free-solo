'use strict';
/* Tester tools: copyable report, toast, fresh start */
(function () {
  const G = window.G;
  const D = (G.diag = { errors: [] });
  const pad2 = (n) => String(n).padStart(2, '0');
  const clock = (t) => { const d = new Date(t); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; };
  const yn = (b) => (b ? 'yes' : 'no');

  // ---------- errors ----------
  function noteError(msg) {
    msg = String(msg).replace(/\s+/g, ' ').slice(0, 160);
    D.errors.push({ t: Date.now(), msg });
    if (D.errors.length > 6) D.errors.shift();
    G.log('ERROR ' + msg);
  }
  window.addEventListener('error', (e) => {
    const where = e.filename ? ` @${String(e.filename).split('/').pop()}:${e.lineno}` : '';
    noteError((e.message || (e.error && e.error.message) || 'error') + where);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    noteError('promise: ' + (r && r.message ? r.message : String(r)));
  });

  // ---------- version / service worker ----------
  G.log(`v${G.VERSION} start`);
  try {
    if ('serviceWorker' in navigator) {
      G.log('sw ' + (navigator.serviceWorker.controller ? 'controls page' : 'not controlling'));
      navigator.serviceWorker.addEventListener('controllerchange', () => G.log('sw controller changed'));
    }
    if (window.caches && caches.keys) caches.keys().then((k) => { D.caches = k.join(','); G.log('caches ' + (D.caches || 'none')); }).catch(() => {});
  } catch (e) { /* ignore */ }

  // ---------- report ----------
  function fps() {
    const h = G.fpsHist;
    if (!h.length) return 'n/a';
    const avg = h.reduce((a, b) => a + b, 0) / h.length;
    return `avg ${avg.toFixed(1)} min ${Math.min(...h).toFixed(1)} (${h.length}s)`;
  }
  function storeSummary() {
    const st = G.store, out = [];
    for (const k of st.keys()) {
      const v = st.get(k, null);
      if (k === 'settings') continue;
      if (k === 'record' && v) out.push(`record W${v.w} D${v.d} L${v.l}`);
      else if (k === 'cup') out.push('cup ' + (v ? `${v.status} r${v.round + 1} ${v.my}` : 'none'));
      else if (k === 'eggs' && v) out.push('eggs ' + (Object.keys(v).filter((x) => v[x]).join('+') || 'off'));
      else out.push(`${k} ${typeof v === 'object' ? JSON.stringify(v).slice(0, 30) : v}`);
    }
    return out.join(', ') || 'empty';
  }
  function settingsLine() {
    const s = G.settings;
    const dif = G.DIFFICULTY[s.difficulty] ? G.DIFFICULTY[s.difficulty].name : s.difficulty;
    const a2 = (s.assist2 || []).map((a) => (a ? 'on' : 'off')).join('/');
    return `len ${Math.round((s.halfLen * 2) / 60)}min, ${dif}, ${s.weather}, replays ${s.replays ? 'on' : 'off'}, sfx ${s.sfx ? 'on' : 'off'}, music ${s.music ? 'on' : 'off'}, ` +
      `vib ${s.vibrate ? 'on' : 'off'}, buttons ${s.touchSize}, assist1P ${s.assist ? 'on' : 'off'}, assist2P ${a2}`;
  }
  function matchLine() {
    const sc = G.scenes.match;
    if (G.sceneName !== 'match' || !sc || !sc.M) return null;
    const M = sc.M, p = sc.p || {};
    const [a, b] = M.teams;
    const mode = p.demo ? 'demo' : p.twoPlayer ? (p.touch2p ? '2P-touch' : '2P-keys') : p.cup ? '1P-cup' : '1P';
    const pens = M.pens && M.pens();
    return `${a.def.id} ${a.score}-${b.score} ${b.def.id}${pens ? ` (pens ${pens[0]}-${pens[1]})` : ''}, ${M.minute()}' half ${M.half}, state ${M.state}` +
      `${sc.paused ? ' PAUSED' : ''}, ${mode}, assist ${M.teams.map((t) => (t.assist ? 1 : 0)).join('/')}, ${M.diff.name}, ${M.weather.name}`;
  }
  D.report = function () {
    const n = navigator, W = window;
    let pads = [];
    try { pads = n.getGamepads ? Array.from(n.getGamepads()).filter(Boolean).map((g) => g.id.slice(0, 24)) : []; } catch (e) { pads = []; }
    const head = [
      `BOXING DAY '91 REPORT v${G.VERSION}`,
      `time ${new Date().toString().slice(0, 33)}`,
      `ua ${n.userAgent.slice(0, 150)}`,
      `screen ${screen.width}x${screen.height} inner ${W.innerWidth}x${W.innerHeight} dpr ${+(W.devicePixelRatio || 1).toFixed(2)} game ${G.W}x${G.H} x${G.scale}` +
        ` safe ${G.safe.t}/${G.safe.r}/${G.safe.b}/${G.safe.l}`,
      `standalone ${yn(G.isStandalone && G.isStandalone())} installed-flag ${yn(G.store.get('installed', false))} fullscreen ${yn(G.isFullscreen())}` +
        ` sw ${yn('serviceWorker' in n && n.serviceWorker.controller)} caches ${D.caches || '?'}`,
      `input touch ${yn(G.input.touchSeen)} points ${n.maxTouchPoints || 0} last ${G.input.lastDevice} pads ${pads.length}${pads.length ? ' ' + pads.join('|') : ''}`,
      `scene ${G.sceneName}`,
      `settings ${settingsLine()}`,
      `store ${storeSummary()}`,
    ];
    const ml = matchLine();
    if (ml) head.push('match ' + ml);
    head.push('fps ' + fps());
    const errs = D.errors.slice(-4).map((e) => `  ${clock(e.t)} ${e.msg}`);
    head.push(`errors ${D.errors.length}${errs.length ? '\n' + errs.join('\n') : ''}`);
    let text = head.join('\n') + '\nlog';
    const lines = [];
    for (let i = G.logLines.length - 1; i >= 0; i--) {
      const l = G.logLines[i];
      const s = `  ${clock(l.t)} ${l.scene.slice(0, 8).padEnd(8)} ${l.msg}`;
      if (text.length + lines.reduce((a, x) => a + x.length + 1, 0) + s.length + 1 > 2450) break;
      lines.unshift(s);
    }
    return text + '\n' + lines.join('\n');
  };

  // ---------- toast ----------
  let toast = null;
  G.toast = function (text, secs = 2.6) { toast = { text, until: performance.now() / 1000 + secs }; };
  G.overlay = function (c) {
    if (!toast) return;
    const now = performance.now() / 1000;
    if (now > toast.until) { toast = null; return; }
    const w = G.font.width(toast.text) + 16, x = Math.round(G.W / 2 - w / 2), y = Math.round(G.H * 0.4);
    c.globalAlpha = Math.min(1, (toast.until - now) * 3);
    c.fillStyle = 'rgba(0,0,0,0.85)'; c.fillRect(x, y, w, 15);
    c.fillStyle = '#ffd23a'; c.fillRect(x, y, w, 1); c.fillRect(x, y + 14, w, 1);
    G.font.draw(c, toast.text, G.W / 2, y + 4, '#ffffff', { align: 'center' });
    c.globalAlpha = 1;
  };

  // ---------- copy (clipboard, then execCommand, then on-screen text) ----------
  function execCopy(text) {
    let ok = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, text.length);
      ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { ok = false; }
    return !!ok;
  }
  D.copy = function () {
    const text = D.report();
    D.last = text;
    const done = (how) => { G.log('report copied (' + how + ')'); G.toast('REPORT COPIED - PASTE IT TO CLAUDE'); G.audio.select(); };
    const fallback = () => { if (execCopy(text)) done('exec'); else D.show(text); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) navigator.clipboard.writeText(text).then(() => done('clipboard'), fallback);
      else fallback();
    } catch (e) { fallback(); }
  };
  /** the report as selectable text on top of the game, so it is never lost */
  D.show = function (text) {
    G.log('report shown on screen');
    D.hide();
    const box = document.createElement('div');
    box.id = 'bd91-report';
    box.style.cssText = 'position:fixed;inset:0;z-index:20;background:rgba(4,8,30,0.96);display:flex;flex-direction:column;padding:10px;box-sizing:border-box;gap:8px;font:13px monospace;color:#fff;';
    const head = document.createElement('div');
    head.textContent = 'COPY FAILED - SELECT THE TEXT BELOW (OR SHARE IT) AND PASTE IT TO CLAUDE';
    head.style.cssText = 'color:#ffd23a;';
    const ta = document.createElement('textarea');
    ta.value = text; ta.readOnly = true;
    ta.style.cssText = 'flex:1;width:100%;background:#0a1030;color:#e8ecff;border:1px solid #8aa0e0;font:12px monospace;user-select:text;-webkit-user-select:text;touch-action:auto;';
    ta.addEventListener('focus', () => ta.select());
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;';
    const btn = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'font:bold 15px monospace;padding:10px 18px;background:#2a6ad8;color:#fff;border:0;';
      b.addEventListener('click', fn);
      row.appendChild(b);
      return b;
    };
    btn('COPY', () => {
      ta.focus(); ta.select();
      const ok = (navigator.clipboard && navigator.clipboard.writeText) ? navigator.clipboard.writeText(text).then(() => true, () => execCopy(text)) : Promise.resolve(execCopy(text));
      ok.then((y) => { if (y) { D.hide(); G.toast('REPORT COPIED - PASTE IT TO CLAUDE'); } });
    });
    if (navigator.share) btn('SHARE', () => { navigator.share({ title: "BOXING DAY '91 report", text }).catch(() => {}); });
    btn('CLOSE', () => D.hide());
    box.append(head, ta, row);
    document.body.appendChild(box);
  };
  D.hide = function () { const b = document.getElementById('bd91-report'); if (b) b.remove(); };

  // ---------- fresh start: the device behaves like the very first launch ----------
  G.startFresh = function () {
    G.store.clear();
    for (const k of Object.keys(G.settings)) delete G.settings[k];
    Object.assign(G.settings, G.defaultSettings());
    if (G.eggs) { G.eggs.on.big = false; G.eggs.on.ding = false; G.eggs.santa = null; G.eggs.ban = null; }
    G.input.touchSeen = false; G.input.lastDevice = 'keyboard';
    if (G.scenes.menu) G.scenes.menu.sel = 0;
    D.hide();
    G.audio.stopSong();
    G.log('fresh start');
    G.setScene('boot');
  };
})();
