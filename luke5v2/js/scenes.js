'use strict';
/* SCENES (bootstrap version): a 'view' scene for the tools: the venue from preset cameras with a posed jumper. */
(function () {
  const G = window.G;
  G.venues = {};
  G.getVenue = function (id) {
    const key = id + ':' + G.q().id;
    if (G.venues[key]) return G.venues[key];
    const Q = G.q();
    const V = new G.Venue(G.HILLS[id], { trees: Q.trees, crowd: Q.crowd, terrain: 1, beams: 1, snow: 1 }).build().upload();
    G.log(`venue ${id} built in ${V.buildTime} ms: ` + JSON.stringify(V.counts));
    G.venues[key] = V;
    return V;
  };
  const CAMS = {
    inrun: (H, V) => { const P = H.inrun(32), B = H.inrun(39); return { eye: [B.x, B.y + 3.4, 0.6], at: [P.x + 60, P.y - 42, 0], fov: 64 }; },
    table: (H) => ({ eye: [6, 1.5, 14], at: [-2, 0.5, 0], fov: 45 }),
    side: (H) => { const x = H.kX * 0.45; return { eye: [x - 6, H.groundY(x) + 9, 22], at: [x + 4, H.groundY(x) + 4, 0], fov: 55 }; },
    wide: (H) => ({ eye: [H.kX + 120, H.groundY(H.kX) + 40, 160], at: [H.kX * 0.4, H.groundY(H.kX * 0.4) + 10, 0], fov: 55 }),
    outrun: (H) => ({ eye: [H.outEndX - 10, H.outY + 5, 8], at: [H.kX * 0.7, H.groundY(H.kX * 0.7) + 5, 0], fov: 58 }),
    top: (H, V) => ({ eye: [V.top.x - 14, V.top.y + 16, 12], at: [H.kX, H.groundY(H.kX), 0], fov: 60 }),
    knoll: (H) => ({ eye: [H.kX + 18, H.groundY(H.kX + 18) + 1.6, 18], at: [H.kX * 0.6, H.groundY(H.kX * 0.6) + 6, 0], fov: 50 }),
    aurora: (H) => ({ eye: [H.kX * 0.5, H.groundY(H.kX * 0.5) + 10, 30], at: [H.kX * 0.6 + 200, 400, -900], fov: 65 }),
  };
  G.CAMS = CAMS;
  G.scenes.view = {
    enter(p) {
      this.hill = G.HILLS[p.hill || 'stor'];
      this.V = G.getVenue(this.hill.id);
      G.R.setVenue(this.V);
      this.cam = p.cam || 'side';
      this.jumper = new G.Jumper();
      this.pose = p.pose || 'fly';
      this.t = +(p.t || 0);
    },
    update(dt) { this.t += dt; G.R.t = this.t; },
    render3d() {
      const H = this.hill, V = this.V;
      const cam = (CAMS[this.cam] || CAMS.side)(H, V);
      let x = H.kX * 0.45, y = H.groundY(x) + 3.5, th = -8;
      if (this.cam === 'table' || this.pose === 'extend') { x = 1.2; y = 0.6; th = -8; }
      if (this.cam === 'inrun') { const P = H.inrun(32); x = P.x; y = P.y; th = -P.a * 180 / Math.PI; }
      const J = this.jumper;
      J.solve(G.JPOSES[this.pose] || G.JPOSES.fly);
      J.place([x, y, 0], th);
      J.worldJoints(); J.build(J.W);
      G.R.frame(cam, { jumper: J, jumperPos: [x, y + 0.8, 0] });
    },
    render(ctx) {},
  };
})();
