'use strict';
// The game on several devices in one page (tools/net_test.html, through the real brokers):
//   NETQ='n=2&cpu=1' node luke7/tools/cdp.js luke7/tools/scen_net.js <outdir> 1500 1000 1 1
// NETQ is the test page's query (n, cpu, leave, lag, jitter, loss, drop, black, battles). Prints the page's log.
module.exports = async (page, base) => {
  const q = process.env.NETQ || '';
  await page.goto(base + 'luke7/tools/net_test.html' + (q ? '?' + q : ''), 1500);
  let seen = 0, res = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 1500000) {
    await page.sleep(3000);
    const lines = JSON.parse(await page.eval("JSON.stringify(document.getElementById('out').textContent.split('\\n'))"));
    for (; seen < lines.length; seen++) console.log(lines[seen]);
    res = await page.eval('window.result ? JSON.stringify(window.result.ok) : null');
    if (res != null) break;
    if (Date.now() - t0 > 60000 && (Date.now() - t0) % 60000 < 3100) await page.shot('net_' + Math.round((Date.now() - t0) / 1000));
  }
  await page.shot('net_end');
  console.log(res === 'true' ? 'NET TEST OK' : 'NET TEST FAILED (' + res + ')');
};
