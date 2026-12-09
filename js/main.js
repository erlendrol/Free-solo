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
    if (q.get('scene')) G.setScene(q.get('scene'));
  } catch (e) { /* ignore */ }

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
