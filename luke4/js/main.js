'use strict';
/* Boot: settings/progress, screen, WebGL + art, input, audio, scenes; Android back; install prompt; SW. */
(function () {
  const G = window.G;
  const Q = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new Map(); } })();
  try {
    if (Q.get('fresh')) {
      G.store.clear();
      G.settings = G.defaultSettings();
      Q.delete('fresh');
      const qs = Q.toString();
      history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    }
  } catch (e) { /* ignore */ }
  try { const f = Q.get('fps'); if (f != null) { G.settings.fps = f !== '0'; G.saveSettings(); } } catch (e) { /* ignore */ }

  if (G.Progress) G.progress = new G.Progress(G.store);
  G.toCalendar = function () {
    G.log('to calendar');
    try { if (G.scene && G.scene.saveRun) G.scene.saveRun(); } catch (e) { /* ignore */ }
    location.href = '../';
  };
  G.resetAll = function () {
    G.store.clear();
    G.settings = G.defaultSettings();
    if (G.Progress) G.progress = new G.Progress(G.store);
    if (G.audio && G.audio.applyVolumes) G.audio.applyVolumes();
    G.log('reset');
  };

  G.initScreen();
  if (!G.render.init()) {
    const el = document.getElementById('nogl');
    if (KAL.en) el.innerHTML = 'This game needs WebGL, which this browser did not give us.<br><br><a href="../">Back to the calendar</a>';
    el.style.display = 'block';
    return;
  }
  G.input.init();
  G.input.onGesture = () => { if (G.audio && G.audio.unlock) G.audio.unlock(); };
  G.onResize = () => { if (G.scene && G.scene.onResize) G.scene.onResize(); };
  window.addEventListener('pagehide', () => { if (G.scene && G.scene.saveRun) G.scene.saveRun(); });
  window.addEventListener('error', (e) => G.log('error ' + (e.message || e)));
  window.addEventListener('unhandledrejection', (e) => G.log('rejection ' + (e.reason && e.reason.message || e.reason)));

  let start = 'title';
  try { const s = Q.get('scene'); if (s && G.scenes[s]) start = s; } catch (e) { /* ignore */ }
  const params = {};
  try { for (const [k, v] of Q.entries()) params[k] = v; } catch (e) { /* ignore */ }
  G.setScene(start, params);
  G.start();

  // Android back: step back inside the game; from the title it goes to the calendar
  try {
    history.pushState({ l4: 1 }, '');
    window.addEventListener('popstate', () => {
      if (G.sceneName === 'title') { G.toCalendar(); return; }
      history.pushState({ l4: 1 }, '');
      if (G.scene && G.scene.onBack) G.scene.onBack();
    });
  } catch (e) { /* ignore */ }

  G.installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); G.installPrompt = e; if (G.sceneName === 'title' && G.scene.layout) G.scene.layout(); });
  window.addEventListener('appinstalled', () => { G.installPrompt = null; });
  // (beforeinstallprompt is Chrome-only: elsewhere there is simply no INSTALLER button)
  G.promptInstall = function () {
    const p = G.installPrompt;
    if (!p) return;
    G.installPrompt = null;
    try { p.prompt(); } catch (e) { /* ignore */ }
    if (G.sceneName === 'title' && G.scene.layout) G.scene.layout();
  };
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}));
  }
})();
