'use strict';
/* Boot */
(function () {
  const G = window.G;
  G.initScreen();
  G.input.init();
  G.input.onGesture = () => G.audio.unlock();
  G.setScene('boot');
  G.start();

  // test hook: ?scene=menu etc. (handy for development)
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('fresh') && G.startFresh) {
      G.startFresh();
      q.delete('fresh');
      const qs = q.toString();
      history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    }
    if (q.get('scene')) G.setScene(q.get('scene'));
  } catch (e) { /* ignore */ }

  // Android back button: step back inside the game instead of leaving it (except from the title screens)
  try {
    history.pushState({ bd91: 1 }, '');
    window.addEventListener('popstate', () => {
      if (G.sceneName === 'boot' || G.sceneName === 'intro') { history.back(); return; }
      history.pushState({ bd91: 1 }, '');
      G.input.injectBack();
    });
  } catch (e) { /* ignore */ }

  // Android/Chrome: offer "install on home screen" from the menu
  G.installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); G.installPrompt = e; });
  window.addEventListener('appinstalled', () => { G.installPrompt = null; G.store.set('installed', true); });
  G.isStandalone = () => {
    try { return window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; }
  };
  G.promptInstall = function () {
    const p = G.installPrompt;
    if (!p) return;
    G.installPrompt = null;
    try {
      p.prompt();
      if (p.userChoice) p.userChoice.then((r) => { if (r && r.outcome === 'accepted') G.store.set('installed', true); }).catch(() => {});
    } catch (e) { /* ignore */ }
  };

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
