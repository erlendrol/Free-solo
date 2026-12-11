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

  // Back to the advent calendar (the site root, one folder up). From the back button we return to the calendar's
  // own history entry when we came from it, otherwise we replace this page so back never bounces into the game again.
  G.toCalendar = function (viaBack) {
    const home = new URL('../', location.href);
    try {
      const r = document.referrer ? new URL(document.referrer) : null;
      if (viaBack && r && r.origin === location.origin && (r.pathname === home.pathname || r.pathname === home.pathname + 'index.html')) {
        // still here after a moment (e.g. opened in a new tab)? then go there directly
        const t = setTimeout(() => location.replace(home.href), 500);
        window.addEventListener('pagehide', () => clearTimeout(t), { once: true });
        history.back();
        return;
      }
    } catch (e) { /* ignore */ }
    if (viaBack) location.replace(home.href); else location.href = home.href;
  };

  // Android back button: step back inside the game instead of leaving it; from the title screens it goes to the calendar
  try {
    history.pushState({ bd91: 1 }, '');
    window.addEventListener('popstate', () => {
      if (G.sceneName === 'boot' || G.sceneName === 'intro') { G.toCalendar(true); return; }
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
