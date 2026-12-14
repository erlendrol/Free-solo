'use strict';
/* Boot: settings, screen, WebGL, input, audio, scenes; Android back; SW. */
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
  G.initScreen();
  // Multisampling is chosen once, here, and cannot change later. Measured on a Tab S6 in Firefox (bench.js): it
  // alone costs about 11 ms a frame there, as much as the rest of the picture together - so touch devices go
  // without it unless HIGH is chosen by hand. (?aa=0|1 forces it off or on: the performance test compares the two.)
  let aa = G.q().id === 'HIGH' || (G.q().id === 'MEDIUM' && G.autoStart() === 0);
  try { const a = Q.get('aa'); if (a != null) aa = a !== '0'; } catch (e) { /* ignore */ }
  if (!G.gl3d.init(G.glCanvas, { antialias: aa }) || !G.R.init()) {
    const ng = document.getElementById('nogl');
    if (KAL.en) ng.innerHTML = 'This game needs WebGL, which this browser did not give us.<br><br><a href="../">Back to the calendar</a>';
    ng.style.display = 'block';
    return;
  }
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
    history.pushState({ l6: 1 }, '');
    window.addEventListener('popstate', () => {
      if (G.sceneName === 'title') { G.toCalendar(); return; }
      history.pushState({ l6: 1 }, '');
      if (G.scene && G.scene.onBack) G.scene.onBack();
    });
  } catch (e) { /* ignore */ }
  if ('serviceWorker' in navigator && location.protocol === 'https:') window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}));
})();
