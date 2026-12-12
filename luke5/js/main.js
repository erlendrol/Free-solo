'use strict';
/* Boot: settings, records, screen, input, art, scenes; Android back button; install prompt; service worker. */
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
  try {
    const f = new URLSearchParams(location.search).get('fps');
    if (f != null) { G.settings.fps = f !== '0'; G.saveSettings(); }
  } catch (e) { /* ignore */ }

  G.records = new G.Records(G.store);
  G.totals = new G.Totals(G.store);
  G.savedChamp = function () { return G.Champ.load(G.store.get('champ', null)); };
  G.saveChamp = function (c) { if (c && !c.over) G.store.set('champ', c.toJSON()); else G.store.del('champ'); };
  G.resetAll = function () {
    G.store.clear();
    G.settings = G.defaultSettings();
    G.records = new G.Records(G.store);
    G.totals = new G.Totals(G.store);
    G.audio.applyVolumes();
    G.log('reset');
  };
  G.toCalendar = function () { G.log('to calendar'); location.href = '../'; };

  G.initScreen();
  G.input.init();
  G.input.onGesture = () => G.audio.unlock();
  G.art.build(true);
  G.onResize = () => { G.art.build(); if (G.scene && G.scene.onResize) G.scene.onResize(); };
  window.addEventListener('error', (e) => G.log('error ' + (e.message || e)));
  window.addEventListener('unhandledrejection', (e) => G.log('rejection ' + (e.reason && e.reason.message || e.reason)));

  let start = 'title';
  let params = {};
  try {
    const q = new URLSearchParams(location.search), s = q.get('scene');
    if (s && G.scenes[s]) { start = s; q.forEach((v, k) => { params[k] = v; }); }
  } catch (e) { /* ignore */ }
  G.setScene(start, params);
  G.start();

  // Android back: one step back inside the game; from the title it goes to the calendar
  try {
    history.pushState({ l5: 1 }, '');
    window.addEventListener('popstate', () => {
      if (G.sceneName === 'title') { G.toCalendar(); return; }
      history.pushState({ l5: 1 }, '');
      if (G.scene && G.scene.onBack) G.scene.onBack();
    });
  } catch (e) { /* ignore */ }

  // Chrome offers an install prompt; Firefox does not (its menu has "Install"), so the button simply stays hidden there
  G.installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); G.installPrompt = e; if (G.sceneName === 'title' && G.scene.layout) G.scene.layout(); });
  window.addEventListener('appinstalled', () => { G.installPrompt = null; });
  G.isStandalone = () => {
    try { return window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; }
  };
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
