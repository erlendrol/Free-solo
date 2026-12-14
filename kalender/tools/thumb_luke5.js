// FROSTLEKENE's calendar picture: the view scene's aurora camera with a jumper in V style close in front of it,
// and the name in the style of the Norwegian picture (kalender/tools/cdp_shot.js runs it after the page has loaded)
(() => {
  const s = G.scene;
  s.render3d = function () {
    const H = this.hill, V = this.V, cam = G.CAMS.aurora(H, V), e = cam.eye, a = cam.at;
    let d = [a[0] - e[0], a[1] - e[1], a[2] - e[2]]; const L = Math.hypot(...d); d = d.map((q) => q / L);
    const p = [e[0] + d[0] * 5 - 0.8, e[1] + d[1] * 5 - 1.5, e[2] + d[2] * 5];
    const J = this.jumper; J.solve(G.JPOSES.fly); J.place(p, -8); J.worldJoints(); J.build(J.W);
    G.R.frame(cam, { jumper: J, jumperPos: [p[0], p[1] + 0.8, p[2]] });
  };
  const txt = KAL.t('FROSTLEKENE', 'FROST GAMES'), sub = KAL.t('SKIHOPP · SKISKYTING · CURLING', 'SKI JUMPING · BIATHLON · CURLING');
  s.render = function (ctx) {
    const W = G.W, H = G.H, FAM = "system-ui, Roboto, 'Segoe UI', Arial, sans-serif";
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    let fs = H * 0.148; const set = () => { ctx.font = `900 ${fs}px ${FAM}`; ctx.letterSpacing = fs * 0.09 + 'px'; };
    set(); const w = ctx.measureText(txt).width; if (w > W * 0.8) { fs *= W * 0.8 / w; set(); }
    ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(110,200,255,0.95)'; ctx.shadowBlur = fs * 0.3; ctx.fillText(txt, W / 2, H * 0.167);
    ctx.shadowBlur = fs * 0.1; ctx.fillText(txt, W / 2, H * 0.167);
    const f2 = H * 0.036; ctx.font = `800 ${f2}px ${FAM}`; ctx.letterSpacing = f2 * 0.16 + 'px';
    ctx.fillStyle = '#bfe4ff'; ctx.shadowBlur = f2 * 0.4; ctx.shadowColor = 'rgba(0,10,30,0.9)'; ctx.fillText(sub, W / 2, H * 0.233);
    ctx.restore();
  };
  return G.sceneName;
})()
