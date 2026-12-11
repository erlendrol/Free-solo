'use strict';
/* Boot: settings/progress, screen, input, art, scenes; Android back button; install prompt; service worker. */
(function () {
  const G = window.G;
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('fresh')) {
      G.store.clear();
      G.settings = G.defaultSettings();
      q.delete('fresh');
      const qs = q.toString();
      history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    }
  } catch (e) { /* ignore */ }
  // ?fps=1 / ?fps=0 switches the FPS meter on or off (remembered, like the secret tap in Settings)
  try {
    const f = new URLSearchParams(location.search).get('fps');
    if (f != null) { G.settings.fps = f !== '0'; G.saveSettings(); }
  } catch (e) { /* ignore */ }

  G.progress = new G.Progress(G.store);
  G.savedRun = function () {
    const s = G.store.get('run', null);
    if (!s || s.v !== 1 || !isFinite(s.seed) || !isFinite(s.x) || s.x < 0 || s.x > 1e6) return null;
    return s;
  };
  G.resetAll = function () {
    G.store.clear();
    G.settings = G.defaultSettings();
    G.progress = new G.Progress(G.store);
    G.audio.applyVolumes();
    G.log('reset');
  };
  G.toCalendar = function () {
    G.log('to calendar');
    try { if (G.scene && G.scene.saveRun) G.scene.saveRun(); } catch (e) { /* ignore */ }
    location.href = '../';
  };

  G.initScreen();
  G.input.init();
  G.input.onGesture = () => G.audio.unlock();
  G.render.init();
  G.art.build(true);
  G.onResize = () => { G.art.build(); if (G.scene && G.scene.onResize) G.scene.onResize(); };
  window.addEventListener('pagehide', () => { if (G.scene && G.scene.saveRun) G.scene.saveRun(); });
  window.addEventListener('error', (e) => G.log('error ' + (e.message || e)));
  window.addEventListener('unhandledrejection', (e) => G.log('rejection ' + (e.reason && e.reason.message || e.reason)));

  let start = 'title';
  try { const s = new URLSearchParams(location.search).get('scene'); if (s && G.scenes[s]) start = s; } catch (e) { /* ignore */ }
  G.setScene(start);
  G.start();

  // Android back: step back inside the game; from the title it goes to the calendar
  try {
    history.pushState({ l3: 1 }, '');
    window.addEventListener('popstate', () => {
      if (G.sceneName === 'title') { G.toCalendar(); return; }
      history.pushState({ l3: 1 }, '');
      if (G.scene && G.scene.onBack) G.scene.onBack();
    });
  } catch (e) { /* ignore */ }

  // Chrome on Android: offer "install" on the title screen
  G.installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); G.installPrompt = e; if (G.sceneName === 'title') G.scene.layout(); });
  window.addEventListener('appinstalled', () => { G.installPrompt = null; });
  G.isStandalone = () => {
    try { return window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; }
  };
  G.promptInstall = function () {
    const p = G.installPrompt;
    if (!p) return;
    G.installPrompt = null;
    try { p.prompt(); } catch (e) { /* ignore */ }
    if (G.sceneName === 'title') G.scene.layout();
  };

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}));
  }
})();
