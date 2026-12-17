'use strict';
// Every screen once, for a given size: node luke7/tools/cdp.js luke7/tools/scen_layout.js <outdir> <w> <h> <dpr> <touch>
module.exports = async (page, base) => {
  await page.goto(base + 'luke7/?fresh=1', 3500);
  await page.shot('a_title');
  await page.eval("G.setScene('setup', {}); 1"); await page.sleep(500);
  await page.shot('b_setup');
  await page.eval("G.setScene('camp', {}); 1"); await page.sleep(300);
  await page.shot('c_camp');
  await page.eval(`G.setScene('play', { cfg: { theme: 'bakklandet', seed: 77, firstTeam: 0, teams: [{ faction: 'nisse', color: 0, ctrl: 'human' }, { faction: 'pepper', color: 1, ctrl: 'cpu', level: 1 }, { faction: 'snomann', color: 2, ctrl: 'cpu', level: 0 }] }, mode: 'free' }); 1`);
  await page.sleep(2600);
  await page.shot('d_play');
  await page.eval("G.scene.picker = true; 1"); await page.sleep(300);
  await page.shot('e_picker');
  await page.eval("G.scene.picker = false; G.scene.pause(); 1"); await page.sleep(300);
  await page.shot('f_pause');
  await page.eval("G.scene.resume(); G.scene.surrender(); 1");
  await page.sleep(6500);
  await page.shot('g_result');
  await page.eval("G.setScene('help', {}); 1"); await page.sleep(300);
  await page.shot('h_help');
  await page.eval("G.setScene('settings', {}); 1"); await page.sleep(300);
  await page.shot('i_settings');
};
