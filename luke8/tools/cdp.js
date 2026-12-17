'use strict';
// The door in a real browser: headless Edge (or Chrome) over the DevTools protocol, no Playwright. Serves the repo
// itself on its own port, opens the page, runs a scenario and prints every console error. Node 22+.
//   node luke8/tools/cdp.js <scenario.js> [outdir] [w=1280] [h=800] [dpr=1] [touch=0]
// A scenario: module.exports = async (page, base) => { await page.goto(base + 'luke8/?fresh=1'); await page.shot('a'); }
// page: goto(url), eval(expr), sleep(ms), shot(name) (PNG in outdir), tap(x, y), drag([[x, y], ...], ms),
//       key(code, down?), press(code), view(w, h, dpr, touch), errors[]
// Ports: http 8118, DevTools 9348 (HTTP_PORT / CDP_PORT pick others, so two runs can go side by side; BROWSER=<path> picks another Chromium browser).
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const [scen, outdir = path.join(os.tmpdir(), 'luke8-shots'), W0 = '1280', H0 = '800', D0 = '1', T0 = '0'] = process.argv.slice(2);
const ROOT = path.resolve(__dirname, '../..');
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const HTTP = +(process.env.HTTP_PORT || 8118), CDP = +(process.env.CDP_PORT || 9348);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const KEYS = { Space: [' ', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], Tab: ['Tab', 9], Backspace: ['Backspace', 8], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40] };

fs.mkdirSync(outdir, { recursive: true });
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nope'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(HTTP, '127.0.0.1', r));
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'luke8-cdp-'));
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', `--window-size=${W0},${H0}`, 'about:blank'], { stdio: 'ignore' });
  let code = 0;
  try {
    let tab;
    for (let i = 0; i < 60 && !tab; i++) {
      await sleep(200);
      try { tab = await (await fetch(`http://127.0.0.1:${CDP}/json/new?about:blank`, { method: 'PUT' })).json(); } catch (e) { /* not up yet */ }
    }
    if (!tab) throw new Error('the browser did not start');
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const wait = new Map();
    const errors = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push('EXCEPTION ' + (d.exception && d.exception.description || d.text) + ' @' + d.url + ':' + d.lineNumber); }
      if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) errors.push(m.params.type.toUpperCase() + ' ' + m.params.args.map((a) => a.value || a.description).join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('LOG ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
    };
    const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    let touch = T0 === '1';
    const page = {
      errors,
      cmd,
      sleep,
      async view(w, h, dpr, t) {
        touch = !!t;
        await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr || 1, mobile: touch, screenOrientation: { type: w > h ? 'landscapePrimary' : 'portraitPrimary', angle: w > h ? 90 : 0 } });
        await cmd('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 0 });
      },
      async goto(url, ms) { await cmd('Page.navigate', { url }); await sleep(ms == null ? 2500 : ms); },
      async eval(expr) {
        const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.result && r.result.exceptionDetails) { const d = r.result.exceptionDetails; errors.push('EVAL ' + (d.exception && d.exception.description || d.text)); return undefined; }
        return r.result && r.result.result ? r.result.result.value : undefined;
      },
      async shot(name) {
        const s = await cmd('Page.captureScreenshot', { format: 'png' });
        const f = path.join(outdir, name + '.png');
        fs.writeFileSync(f, Buffer.from(s.result.data, 'base64'));
        console.log('shot', f);
        return f;
      },
      async tap(x, y, ms) {
        if (touch) {
          await cmd('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
          await sleep(ms || 60);
          await cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else {
          await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
          await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
          await sleep(ms || 60);
          await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
        }
        await sleep(80);
      },
      async drag(pts, ms, holdEnd) {
        const n = pts.length, dt = (ms || 400) / Math.max(1, n - 1);
        for (let i = 0; i < n; i++) {
          const [x, y] = pts[i];
          if (touch) await cmd('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y, id: 1 }] });
          else await cmd('Input.dispatchMouseEvent', { type: i ? 'mouseMoved' : 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
          await sleep(dt);
        }
        if (holdEnd) return;
        const [x, y] = pts[n - 1];
        if (touch) await cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
        await sleep(80);
      },
      async release(x, y) {
        if (touch) await cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
        await sleep(80);
      },
      async key(code, down) {
        const [key, vk] = KEYS[code] || [code.replace(/^Key|^Digit/, '').toLowerCase(), code.startsWith('Key') || code.startsWith('Digit') ? code.slice(-1).toUpperCase().charCodeAt(0) : 0];
        await cmd('Input.dispatchKeyEvent', { type: down === false ? 'keyUp' : 'rawKeyDown', code, key, windowsVirtualKeyCode: vk });
      },
      async press(code, ms) { await page.key(code, true); await sleep(ms || 60); await page.key(code, false); await sleep(60); },
    };
    await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Log.enable');
    await page.view(+W0, +H0, +D0, touch);
    const run = require(path.resolve(scen));
    await run(page, `http://127.0.0.1:${HTTP}/`);
    const log = await page.eval('window.G && G.logLines ? G.logLines.filter((l) => /error|rejection/.test(l)).join("\\n") : ""');
    if (log) errors.push('G.log:\n' + log);
    console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
    if (errors.length) code = 1;
    ws.close();
  } catch (e) { console.error(e); code = 1; } finally {
    edge.kill();
    server.close();
    setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { /* still locked */ } process.exit(code); }, 800);
  }
})();
