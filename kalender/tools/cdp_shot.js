// A calendar picture (560x420 webp) from a real frame, in headless Edge or Chrome over the DevTools protocol:
// no Playwright, no image library (the browser itself scales the frame down and encodes the webp). Node 22+.
//   node kalender/tools/cdp_shot.js <url> <out.webp> [jsAfterLoad | @file.js] [waitMs=2500] [w=800] [h=600]
// The page is laid out at w x h CSS px with device scale 2. BROWSER=<path> picks another Chromium browser.
// The English pictures (with the repo served on :8000):
//   luke4: ".../luke4/index.html?scene=view&leg=dovre&at=0.3&v=160&frozen=1&car=jerv&logo=0.8&seed=4&lang=en" kalender/img/luke4-en.webp
//          "G.settings.quality='high'; G.applyQuality(true); G.watchPerf=()=>{}; 1"
//   luke5: ".../luke5/index.html?scene=view&hill=fly&cam=aurora&pose=fly&q=high&lang=en" kalender/img/luke5-en.webp @kalender/tools/thumb_luke5.js 3000
//   luke6: ".../luke6/index.html?lang=en" kalender/img/luke6-en.webp @kalender/tools/thumb_luke6.js 9000
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const [url, out, js0 = '', waitMs = '2500', W = '800', H = '600'] = process.argv.slice(2);
const js = js0.startsWith('@') ? fs.readFileSync(js0.slice(1), 'utf8') : js0;
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333;
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-shot-'));  // an empty profile of its own
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run',
    '--no-default-browser-check', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let tab;
    for (let i = 0; i < 50 && !tab; i++) {
      await sleep(200);
      try { tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json(); } catch (e) { /* not up yet */ }
    }
    if (!tab) throw new Error('edge did not start');
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const wait = new Map();
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
    const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await cmd('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 2, mobile: false });
    await cmd('Page.enable');
    await cmd('Page.navigate', { url });
    await sleep(+waitMs);
    if (js) {
      const r = await cmd('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
      console.log('eval:', JSON.stringify(r.result && (r.result.result ? r.result.result.value : r.result.exceptionDetails)));
      await sleep(1500);
    }
    const shot = await cmd('Page.captureScreenshot', { format: 'png' });
    // downscale in the browser itself (no image library here): a high-quality canvas resample, then webp
    const r = await cmd('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `new Promise((res) => {
      const im = new Image(); im.onload = () => {
        let src = im, w = im.width, h = im.height;
        while (w / 2 >= 560) { const c = document.createElement('canvas'); c.width = w / 2; c.height = h / 2; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); src = c; w = c.width; h = c.height; }
        const c = document.createElement('canvas'); c.width = 560; c.height = 420; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, 560, 420);
        res(c.toDataURL('image/webp', 0.88));
      }; im.src = 'data:image/png;base64,${shot.result.data}';
    })` });
    fs.writeFileSync(out, Buffer.from(r.result.result.value.split(',')[1], 'base64'));
    console.log('wrote', out, fs.statSync(out).size, 'bytes');
    ws.close();
  } finally {
    edge.kill();
    setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { /* still locked */ } }, 800);
  }
})().catch((e) => { console.error(e); process.exit(1); });
