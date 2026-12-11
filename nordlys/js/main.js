'use strict';
/* Boot: screen, input, art, scenes; Android back button; install prompt; service worker. */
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

  G.initScreen();
  G.input.init();
  G.input.onGesture = () => G.audio.unlock();
  G.render.init();
  G.onResize = () => { if (G.scene && G.scene.onResize) G.scene.onResize(); };
  window.addEventListener('pagehide', () => { if (G.scene && G.scene.save) G.scene.save(); });
  window.addEventListener('error', (e) => G.log('error ' + (e.message || e)));
  window.addEventListener('unhandledrejection', (e) => G.log('rejection ' + (e.reason && e.reason.message || e.reason)));

  let start = 'title';
  try { const s = new URLSearchParams(location.search).get('scene'); if (s && G.scenes[s]) start = s; } catch (e) { /* ignore */ }
  G.setScene(start);
  G.start();

  // Android back button: step back inside the game instead of leaving it (except from the title)
  try {
    history.pushState({ pb92: 1 }, '');
    window.addEventListener('popstate', () => {
      // back from the title goes to the advent calendar instead of leaving
      if (G.sceneName === 'title') { G.log('back -> calendar'); G.leaving = true; location.replace('../'); return; }
      history.pushState({ pb92: 1 }, '');
      if (G.scene && G.scene.onBack) G.scene.onBack();
    });
  } catch (e) { /* ignore */ }

  // Chrome on Android: offer "install" from the title menu
  G.installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); G.installPrompt = e; if (G.scene && G.scene.layout && G.sceneName === 'title') G.scene.layout(); });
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
