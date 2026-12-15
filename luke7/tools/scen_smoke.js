'use strict';
// A first look: title, setup, a battle (a throw by hand, the CPU answers), pause, help, settings, campaign.
//   node luke7/tools/cdp.js luke7/tools/scen_smoke.js <outdir> [w] [h] [dpr] [touch]
module.exports = async (page, base) => {
  await page.goto(base + 'luke7/?fresh=1', 3500);
  await page.shot('01_title');
  await page.eval("G.setScene('setup', {}); 1");
  await page.sleep(600);
  await page.shot('02_setup');
  // a battle: human (red) against a CPU
  await page.eval("G.scenes.setup.s.seats[1].c = 'cpu1'; G.scenes.setup.s.theme = 'festning'; G.scenes.setup.s.seed = 4242; G.scenes.setup.layout(); G.scenes.setup.start(); 1");
  await page.sleep(2500);
  await page.shot('03_play_start');
  const info = await page.eval(`(() => { const m = G.scene.m, b = m.b; return { phase: b.phase, cur: b.cur && b.cur.name, team: b.team().ctrl, x: b.cur && m.view.sx(b.cur.x), y: b.cur && m.view.sy(b.cur.y), W: G.W, H: G.H }; })()`);
  console.log('info', JSON.stringify(info));
  // wait until it is a human turn
  for (let i = 0; i < 40; i++) {
    const ok = await page.eval('G.scene.m.canAct()');
    if (ok) break;
    await page.sleep(500);
  }
  await page.shot('04_myturn');
  // a slingshot drag from the middle of the screen
  const W = info.W, H = info.H;
  await page.drag([[W * 0.6, H * 0.5], [W * 0.55, H * 0.55], [W * 0.5, H * 0.6], [W * 0.45, H * 0.65]], 500, true);
  await page.sleep(200);
  await page.shot('05_aim');
  await page.release(W * 0.45, H * 0.65);
  await page.sleep(900);
  await page.shot('06_flight');
  await page.sleep(2500);
  await page.shot('07_after');
  // let the CPU play its turn
  await page.sleep(7000);
  await page.shot('08_cpu');
  await page.eval("G.scene.pause(); 1");
  await page.sleep(300);
  await page.shot('09_pause');
  await page.eval("G.scene.resume(); G.scene.picker = true; 1");
  await page.sleep(300);
  await page.shot('10_picker');
  await page.eval("G.setScene('help', {}); 1");
  await page.sleep(400);
  await page.shot('11_help');
  await page.eval("G.scene.page = 1; 1");
  await page.sleep(300);
  await page.shot('12_help2');
  await page.eval("G.setScene('settings', {}); 1");
  await page.sleep(300);
  await page.shot('13_settings');
  await page.eval("G.setScene('camp', {}); 1");
  await page.sleep(300);
  await page.shot('14_camp');
  console.log('fps', await page.eval('JSON.stringify(G.stats(120))'));
};
