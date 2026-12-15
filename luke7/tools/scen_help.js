'use strict';
// Every page of the help: node luke7/tools/cdp.js luke7/tools/scen_help.js <outdir> 844 390 1 1
module.exports = async (page, base) => {
  await page.goto(base + 'luke7/?fresh=1&scene=help', 2200);
  await page.eval("G.setScene('help', {}); 1");
  await page.sleep(400);
  for (let i = 0; i < 4; i++) {
    console.log('page', await page.eval('G.scene.page + "/" + G.scene.nRules'));
    await page.shot('help_' + i);
    await page.eval('G.scene.buttons[1].action(); 1');
    await page.sleep(300);
  }
};
