'use strict';
/* Boot: settings, screen, input, audio, scenes; ?fresh=1 forgets everything, ?fps=1 shows the meter, ?q=low|medium|high
   sets the quality, ?scene=… starts elsewhere, ?capture=1 lets the tools step frames by hand; Android back. */
(function () {
  const G = window.G;
  const Q = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new Map(); } })();
  try {
    if (Q.get('fresh')) {
      G.store.clear(); G.settings = G.defaultSettings(); Q.delete('fresh');
      const qs = Q.toString(); history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    }
  } catch (e) { /* ignore */ }
  try { const f = Q.get('fps'); if (f != null) { G.settings.fps = f !== '0'; G.saveSettings(); } } catch (e) { /* ignore */ }
  try { const q = Q.get('q'); if (q) { G.settings.quality = q; } } catch (e) { /* ignore */ }
  try { if (Q.get('all')) G.store.set('unlockAll', Q.get('all') !== '0'); } catch (e) { /* ignore */ }
  G.toCalendar = function () { G.log('to calendar'); location.href = '../'; };
  G.statLine = function () { const sim = G.scene && G.scene.sim; return sim ? 'parts ' + G.fx.parts.length + '  foes ' + sim.s.foes.length + '  towers ' + sim.s.towers.length + '  zoom ' + (G.scene.world ? G.scene.world.zoom.toFixed(2) : '') : ''; };
  G.initScreen();
  G.input.init();
  G.input.onGesture = () => { if (G.audio && G.audio.unlock) G.audio.unlock(); };
  G.onResize = () => { if (G.scene && G.scene.onResize) G.scene.onResize(); };
  window.addEventListener('error', (e) => G.log('error ' + (e.message || e)));
  window.addEventListener('unhandledrejection', (e) => G.log('rejection ' + (e.reason && e.reason.message || e.reason)));
  let start = 'title';
  try { const s = Q.get('scene'); if (s && G.scenes[s]) start = s; } catch (e) { /* ignore */ }
  const params = {};
  try { for (const [k, v] of Q.entries()) params[k] = v; } catch (e) { /* ignore */ }
  if (Q.get('capture')) G.capture = { manual: true };
  G.setScene(start, params);
  G.start();
  try {
    history.pushState({ l8: 1 }, '');
    window.addEventListener('popstate', () => {
      if (G.sceneName === 'title') { G.toCalendar(); return; }
      history.pushState({ l8: 1 }, '');
      if (G.scene && G.scene.onBack) G.scene.onBack();
    });
  } catch (e) { /* ignore */ }
  if ('serviceWorker' in navigator && location.protocol === 'https:') window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}));
})();
