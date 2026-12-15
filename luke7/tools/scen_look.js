'use strict';
// One picture of every field at the start of a battle: node luke7/tools/cdp.js luke7/tools/scen_look.js <outdir> 1280 690 2 1
module.exports = async (page, base) => {
  await page.goto(base + 'luke7/?fresh=1', 2000);
  for (const th of ['festning', 'munkholmen', 'graakallen', 'bakklandet', 'torvet']) {
    await page.eval(`G.setScene('play', { cfg: { theme: '${th}', seed: 31, firstTeam: 0, teams: [{ faction: 'nisse', color: 0, ctrl: 'human' }, { faction: 'troll', color: 1, ctrl: 'cpu', level: 1 }, { faction: 'snomann', color: 2, ctrl: 'cpu', level: 1 }, { faction: 'pepper', color: 3, ctrl: 'cpu', level: 1 }] }, mode: 'free' }); 1`);
    await page.sleep(2200);
    await page.shot('look_' + th);
  }
};
