// Test helper injected into the page: drives every player turn with the event's own bot (and clicks through the boards).
window.__auto = function (speed) {
  if (window.__ai) clearInterval(window.__ai);
  window.__log = [];
  window.__ai = setInterval(() => {
    const n = G.sceneName, S = G.scene;
    try {
      if (n === 'event') {
        if (S.paused) return;
        if (S.state === 'intro') { S.startRun(); return; }
        if (S.state === 'cpu') { S.skipCpu(); return; }
        if (S.state === 'after' && S.stateT > 0.3) { window.__log.push(S.ev + ':' + JSON.stringify((S.after||[]).map(o=>o.main))); S.toNext(); return; }
        if (S.state === 'play' && S.run && !S.run.__bot) {
          const r = S.run, c = S.c;
          if (r instanceof G.HoppRun) r.bot = new G.HoppBot(r.sim, 1, 5, 0);
          if (r instanceof G.SkateRun) r.bots = r.bots.map((b, i) => b || new G.SkateBot(r.sim, i, 1, 9 + i, 0));
          if (r instanceof G.BiathlonRun) r.bot = new G.BiathlonBot(r.sim, 1, 7, 0);
          if (r instanceof G.SlalomRun) { r.bot = new G.SlalomBot(r.sim, 1, 3, 0); r.human = false; }
          r.__bot = true;
        }
        if (S.state === 'play' && speed) for (let i = 0; i < speed; i++) S.run.update(1 / 60);
      } else if (n === 'results' || n === 'medals') { if (G.sceneTime > 0.4) S.buttons[0].action(); }
    } catch (e) { window.__log.push('ERR ' + e.message + ' ' + e.stack); }
  }, 16);
};
