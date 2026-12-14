# Browser tests for the advent calendar (Playwright + Chrome). Starts its own HTTPS server on PORT (default 8102,
# must be free) because the pages only register service workers on https:.
#   python3 kalender/tools/test_kalender.py [ui|nav|sw|all] [outdir]
# ui:  5 screen sizes: doors render, closed door is not clickable and shows no hints, opening animation + remembered
#      state, layout fits, no console errors, in-memory fallback without localStorage. Screenshots to outdir.
# nav: calendar -> fotball -> CALENDAR (menu) and Android back (title screens -> calendar), calendar -> nordlys.
# sw:  root SW only handles the calendar's own files; fotball/ registers its own SW (scope /fotball/); offline;
#      upgrade path from the old root football SW (git ref OLD_REF, default 0b4976d) to the calendar.
import asyncio, re, os, socket, subprocess, sys, tempfile, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PORT = int(os.environ.get('PORT', '8102'))
ORIGIN = f'https://localhost:{PORT}'
OLD_REF = os.environ.get('OLD_REF', '0b4976d')
WHAT = sys.argv[1] if len(sys.argv) > 1 else 'all'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/kalender-test'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = []
CAL_CACHE = re.search(r"const CACHE = '([^']+)'", open(os.path.join(ROOT, 'sw.js')).read()).group(1)
DOOR_STATUS = re.findall(r"status: '(open|closed)'", open(os.path.join(ROOT, 'kalender', 'doors.js')).read().split('window.KALENDER_DOORS', 1)[1])


def check(ok, msg):
    print(('  ok   ' if ok else '  FAIL ') + msg)
    if not ok:
        fails.append(msg)


# ---------- https server ----------
TLS = os.path.join(tempfile.gettempdir(), 'kalender-test-tls')
server = None


def ensure_cert():
    os.makedirs(TLS, exist_ok=True)
    if not os.path.exists(os.path.join(TLS, 'cert.pem')):
        subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', os.path.join(TLS, 'key.pem'),
                        '-out', os.path.join(TLS, 'cert.pem'), '-days', '30', '-subj', '/CN=localhost',
                        '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], check=True, capture_output=True)


def start_server(d):
    global server
    stop_server()
    server = subprocess.Popen([sys.executable, os.path.join(HERE, 'serve_https.py'), d, str(PORT), os.path.join(TLS, 'cert.pem'), os.path.join(TLS, 'key.pem')])
    for _ in range(50):
        try:
            socket.create_connection(('127.0.0.1', PORT), 0.2).close()
            return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError('server did not start')


def stop_server():
    global server
    if server:
        server.terminate(); server.wait(); server = None
        time.sleep(0.2)


def watch(page):
    errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    return errs


# Norwegian browser, and a name already given (the calendar asks for name and language at first start,
# kalender/lang.js); ?fresh=1 forgets them again, so the first-start dialog is answered with who() there
SEED = "try { if (!localStorage.getItem('kalender_name')) { localStorage.setItem('kalender_name', '\"Test\"'); localStorage.setItem('kalender_lang', '\"no\"'); } } catch (e) {}"


async def new_ctx(b, w=1280, h=800, dpr=1, touch=True, **kw):
    kw.setdefault('locale', 'nb-NO')
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch and dpr > 1.5, ignore_https_errors=True, **kw)
    await ctx.add_init_script(SEED)
    return ctx


async def who(page, touch=True):
    """Answer the first-start dialog (name + language) if it is open; True if it was."""
    if not await page.evaluate("document.body.classList.contains('who-open')"):
        return False
    await page.fill('#who-name', 'Test')
    await press(page, '#who-go', touch)
    await page.wait_for_timeout(400)
    return True


async def press(page, sel, touch):
    if touch:
        await page.tap(sel)
    else:
        await page.click(sel)


# ---------- UI ----------
VIEWPORTS = [
    ('tablet-landscape', 1280, 800, 1.5, True),
    ('tablet-portrait', 800, 1280, 1.5, True),
    ('phone-landscape', 915, 412, 2.625, True),
    ('phone-portrait', 412, 915, 2.625, True),
    ('desktop', 1440, 900, 1, False),
]


async def ui(b):
    os.makedirs(OUT, exist_ok=True)
    for name, w, h, dpr, touch in VIEWPORTS:
        print(f'[ui] {name} {w}x{h}')
        ctx = await new_ctx(b, w, h, dpr, touch)
        page = await ctx.new_page()
        errs = watch(page)
        await page.goto(ORIGIN + '/?fresh=1')
        await page.wait_for_timeout(900)
        check(await page.evaluate('location.search') == '', f'{name}: ?fresh=1 is removed from the URL')
        check(await who(page, touch) and await page.evaluate("[KAL.name, localStorage.getItem('kalender_name'), document.body.classList.contains('who-open')]") == ['Test', '"Test"', False],
              f'{name}: first start asks for the name, and remembers it')
        check('Test' in await page.evaluate("document.querySelector('#gift').textContent"), f'{name}: the gift line names the player')
        info = await page.evaluate("""(() => {
            const doors = [...document.querySelectorAll('.door')];
            const r = (e) => e.getBoundingClientRect();
            return {
              n: doors.length, cfg: KALENDER_DOORS.length,
              cls: doors.map(d => d.className),
              tags: doors.map(d => d.tagName),
              fit: doors.every(d => r(d).left >= 0 && r(d).right <= innerWidth + 0.5 && r(d).top >= 0 && r(d).bottom <= innerHeight + 0.5),
              hscroll: document.scrollingElement.scrollWidth > innerWidth,
              w: Math.round(r(doors[0]).width),
              want: KALENDER_DOORS.map(d => d.status === 'open' ? 'door is-ready' : 'door is-locked'),
              closed: (() => { const d = doors.find(x => x.classList.contains('is-locked')); return d && { n: d.dataset.n, text: [...d.querySelectorAll('.num, .soon')].map(e => e.textContent.trim()).join(' '), all: d.textContent.replace(/\\s+/g, ''), href: d.getAttribute('href'), aria: d.getAttribute('aria-label'), imgs: d.querySelectorAll('img').length }; })(),
            };
        })()""")
        check(info['n'] == info['cfg'] >= 3, f"{name}: {info['n']} doors rendered from the config ({info['cfg']})")
        check(info['cls'] == info['want'], f"{name}: door states follow the config {info['cls']}")
        check(info['fit'] and not info['hscroll'], f"{name}: all doors fit on screen (door width {info['w']} px), no sideways scrolling")
        c = info['closed']
        await page.screenshot(path=f'{OUT}/{name}-closed.png')
        url0 = page.url
        if c:
            cn = c['n']
            check(c['text'] == f'{cn} Kommer snart' and c['all'] == f'{cn}Kommersnart' and c['href'] is None and c['imgs'] == 0 and info['tags'][int(cn) - 1] == 'DIV',
                  f"{name}: closed door shows only number + 'Kommer snart', no link/image ({c})")
            # the closed door can't be opened
            await press(page, f'.door[data-n="{cn}"]', touch)
            await page.wait_for_timeout(500)
            check(page.url == url0 and await page.evaluate(f"document.querySelector('.door[data-n=\"{cn}\"]').classList.contains('wiggle')"),
                  f'{name}: tapping the closed door only wiggles it')
        # open door 1: animation, then remembered
        await press(page, '.door[data-n="1"]', touch)
        await page.wait_for_timeout(120)
        st = await page.evaluate("document.querySelector('.door[data-n=\"1\"]').className")
        check('is-opening' in st and page.url == url0, f'{name}: first tap on door 1 plays the opening animation ({st})')
        await page.wait_for_timeout(1700)
        st = await page.evaluate("[document.querySelector('.door[data-n=\"1\"]').className, localStorage.getItem('kalender_opened')]")
        check(st == ['door is-open', '[1]'], f'{name}: door 1 open and remembered {st}')
        await press(page, '.door[data-n="2"]', touch)
        await page.wait_for_timeout(1900)
        n_open = await page.evaluate("KALENDER_DOORS.filter(d => d.status === 'open').length")
        for k in range(3, n_open + 1):
            await press(page, f'.door[data-n="{k}"]', touch)
            await page.wait_for_timeout(1900)
        fitx = await page.evaluate("""[...document.querySelectorAll('.door.is-open')].map(d => {
            const t = d.querySelector('.gtitle'), p = d.querySelector('.play').getBoundingClientRect(), i = d.querySelector('.inside').getBoundingClientRect();
            return t.scrollWidth <= t.clientWidth + 1 && p.bottom <= i.bottom + 0.5 && p.top > d.querySelector('.thumb').getBoundingClientRect().bottom;
        })""")
        check(fitx == [True] * n_open, f'{name}: opened cards fit (title not cut, button inside) {fitx}')
        await page.screenshot(path=f'{OUT}/{name}-open.png')
        # frame timing over ~2 s
        ft = await page.evaluate("""new Promise(res => { const ts = []; let n = 0; const f = (t) => { ts.push(t); if (++n < 120) requestAnimationFrame(f); else { const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b); res([d[d.length >> 1], d[Math.floor(d.length * 0.95)]].map(v => +v.toFixed(1))); } }; requestAnimationFrame(f); })""")
        print(f'       frame interval p50/p95 ms: {ft}')
        await page.reload()
        await page.wait_for_timeout(700)
        st = await page.evaluate("[...document.querySelectorAll('.door')].map(d => d.className)")
        check(st == ['door is-open' if x == 'open' else 'door is-locked' for x in DOOR_STATUS], f'{name}: after reload the opened doors stay open without animation {st}')
        check(not errs, f'{name}: no console errors {errs[:3]}')
        await ctx.close()
    # no localStorage at all -> in-memory fallback
    print('[ui] without localStorage')
    ctx = await new_ctx(b, 800, 1280, 1.5, True)
    await ctx.add_init_script("Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });")
    page = await ctx.new_page()
    errs = watch(page)
    await page.goto(ORIGIN + '/?fresh=1')
    await page.wait_for_timeout(700)
    await who(page)
    await page.tap('.door[data-n="2"]')
    await page.wait_for_timeout(1800)
    st = await page.evaluate("[...document.querySelectorAll('.door')].map(d => d.className)")
    check(st == ['door is-open' if i == 1 else ('door is-ready' if x == 'open' else 'door is-locked') for i, x in enumerate(DOOR_STATUS)] and not errs, f'no localStorage: opening works from memory {st} {errs[:2]}')
    # sound toggle (off by default) does not throw
    await page.tap('#sound')
    await page.wait_for_timeout(200)
    check(await page.evaluate("document.querySelector('#sound').getAttribute('aria-pressed')") == 'true' and not errs, 'sound toggles on (default off)')
    await ctx.close()


# ---------- navigation ----------
async def to_menu(page):
    await page.keyboard.press('Enter')  # INSERT DISK -> decrunch -> intro
    await page.wait_for_function("G.sceneName === 'intro'", timeout=5000)
    await page.wait_for_timeout(200)
    await page.keyboard.press('Enter')
    await page.wait_for_function("G.sceneName === 'menu'", timeout=5000)


async def nav(b):
    print('[nav] calendar <-> games')
    ctx = await new_ctx(b, 1280, 800, 1.5, True)
    page = await ctx.new_page()
    errs = watch(page)
    await page.goto(ORIGIN + '/?fresh=1')
    await page.wait_for_timeout(700)
    await who(page)
    await page.tap('.door[data-n="1"]')
    await page.wait_for_timeout(1700)
    await page.tap('.door[data-n="1"]')
    await page.wait_for_url('**/fotball/', timeout=5000)
    await page.wait_for_function("window.G && G.sceneName === 'boot'", timeout=5000)
    check(True, 'calendar -> door 1 -> /fotball/ boots')
    # Android back on INSERT DISK -> back to the calendar entry
    await page.go_back()
    await page.wait_for_url(ORIGIN + '/', timeout=5000)
    await page.wait_for_selector('.door.is-open', timeout=5000)
    check(True, 'back button on the football boot screen returns to the calendar')
    # into the menu; back from the menu stays in the game, back from the intro leaves
    await page.tap('.door[data-n="1"]')
    await page.wait_for_url('**/fotball/', timeout=5000)
    await page.wait_for_function("window.G && G.sceneName === 'boot'", timeout=5000)
    await to_menu(page)
    labels = await page.evaluate("G.scene.items().map(i => i.label)")
    check('CALENDAR' in labels, f'football menu has CALENDAR {labels}')
    await page.go_back()
    await page.wait_for_timeout(500)
    check(await page.evaluate("G.sceneName") == 'intro' and page.url.endswith('/fotball/'), 'back from the football menu goes to its title screen (stays in the game)')
    await page.go_back()
    await page.wait_for_url(ORIGIN + '/', timeout=5000)
    await page.wait_for_selector('.door', timeout=5000)
    check(True, 'back from the football title screen returns to the calendar')
    # CALENDAR menu item
    await page.tap('.door[data-n="1"]')
    await page.wait_for_url('**/fotball/', timeout=5000)
    await page.wait_for_function("window.G && G.sceneName === 'boot'", timeout=5000)
    await to_menu(page)
    idx = labels.index('CALENDAR')
    for _ in range(idx):
        await page.keyboard.press('ArrowDown'); await page.wait_for_timeout(60)
    await page.keyboard.press('Enter')
    await page.wait_for_url(ORIGIN + '/', timeout=5000)
    await page.wait_for_selector('.door.is-open', timeout=5000)
    check(True, 'CALENDAR in the football menu goes to the calendar')
    # football opened directly (installed app / bookmark): back still lands on the calendar
    p2 = await ctx.new_page()
    e2 = watch(p2)
    await p2.goto(ORIGIN + '/fotball/')
    await p2.wait_for_function("window.G && G.sceneName === 'boot'", timeout=5000)
    await p2.go_back()
    await p2.wait_for_url(ORIGIN + '/', timeout=5000)
    await p2.wait_for_selector('.door', timeout=5000)
    check(not e2, f'football opened directly: back goes to the calendar {e2[:2]}')
    await p2.close()
    # calendar -> NORDLYS
    await page.tap('.door[data-n="2"]')
    await page.wait_for_timeout(1700)
    await page.tap('.door[data-n="2"]')
    await page.wait_for_url('**/nordlys/', timeout=5000)
    await page.wait_for_function("window.G && G.sceneName", timeout=5000)
    await page.wait_for_timeout(800)
    sc = await page.evaluate('G.sceneName')
    check(sc in ('title', 'boot', 'menu'), f'calendar -> door 2 -> NORDLYS loads (scene {sc})')
    check(not errs, f'navigation: no console errors {errs[:3]}')
    await ctx.close()


# ---------- service workers ----------
async def sw_state(page):
    return await page.evaluate("""(async () => {
        const regs = await navigator.serviceWorker.getRegistrations();
        return { regs: regs.map(r => r.scope).sort(), caches: (await caches.keys()).sort(),
                 ctrl: navigator.serviceWorker.controller ? new URL(navigator.serviceWorker.controller.scriptURL).pathname : null };
    })()""")


async def wait_sw(page, pred, timeout=12):
    st = None
    for _ in range(int(timeout * 5)):
        st = await sw_state(page)
        if pred(st):
            return st
        await page.wait_for_timeout(200)
    return st


async def sw(b):
    print('[sw] root service worker only handles the calendar')
    ctx = await new_ctx(b)
    await ctx.route('**/fotball/sw.js', lambda r: r.abort())
    await ctx.route('**/nordlys/sw.js', lambda r: r.abort())
    page = await ctx.new_page()
    errs = watch(page)
    await page.goto(ORIGIN + '/')
    scope = await page.evaluate("navigator.serviceWorker.ready.then(r => r.scope)")
    check(scope == ORIGIN + '/', f'root SW registered with scope / ({scope})')
    await page.reload()
    st = await wait_sw(page, lambda s: s['ctrl'] == '/sw.js')
    check(st['ctrl'] == '/sw.js' and st['caches'] == [CAL_CACHE], f'root SW controls the calendar, cache {st}')
    urls = await page.evaluate("caches.open('" + CAL_CACHE + "').then(c => c.keys()).then(ks => ks.map(k => new URL(k.url).pathname))")
    check(all(u in ('/', '/index.html', '/manifest.webmanifest') or u.startswith('/kalender/') for u in urls) and '/kalender/img/luke1.webp' in urls,
          f'calendar cache holds only calendar files ({len(urls)} files)')
    seen = []
    page.on('response', lambda r: seen.append((r.url, r.from_service_worker)))
    await page.goto(ORIGIN + '/fotball/')
    await page.wait_for_function("window.G && G.sceneName === 'boot'", timeout=5000)
    ctrl = await page.evaluate("navigator.serviceWorker.controller && new URL(navigator.serviceWorker.controller.scriptURL).pathname")
    await page.goto(ORIGIN + '/nordlys/')
    await page.wait_for_function("window.G && G.sceneName", timeout=5000)
    game = [(u, f) for u, f in seen if '/fotball/' in u or '/nordlys/' in u]
    check(ctrl == '/sw.js' and game and not any(f for _, f in game),
          f'with only the root SW installed, none of {len(game)} game requests were answered by it (fotball page controller {ctrl})')
    seen.clear()
    await page.goto(ORIGIN + '/')
    own = [(u, f) for u, f in seen if u.startswith(ORIGIN + '/') and '/fotball/' not in u and '/nordlys/' not in u]
    check(own and all(f for _, f in own), f'calendar requests go through the root SW ({sum(f for _, f in own)}/{len(own)})')
    await ctx.set_offline(True)
    await page.goto(ORIGIN + '/')
    await page.wait_for_selector('.door', timeout=6000)
    check(True, 'calendar works offline from its cache')
    off_game = 'served'
    try:
        await page.goto(ORIGIN + '/fotball/', timeout=6000)
        off_game = await page.evaluate("window.G ? 'game' : 'no game'")
    except Exception as e:
        off_game = 'network error'
    check(off_game != 'game', f'root SW does not serve the football game offline ({off_game})')
    await ctx.set_offline(False)
    # expected: the game SW scripts aborted on purpose above, and the offline game page
    errs = [e for e in errs if 'ERR_INTERNET_DISCONNECTED' not in e and 'fetching the script' not in e]
    check(not errs, f'no other console errors {errs[:3]}')
    await ctx.close()

    print('[sw] fotball/ has its own service worker')
    ctx = await new_ctx(b)
    page = await ctx.new_page()
    errs = watch(page)
    await page.goto(ORIGIN + '/')
    await page.evaluate("navigator.serviceWorker.ready")
    await page.goto(ORIGIN + '/fotball/')
    await page.wait_for_function("window.G && G.sceneName === 'boot'", timeout=5000)
    st = await wait_sw(page, lambda s: ORIGIN + '/fotball/' in s['regs'] and 'fotball-v1' in s['caches'])
    check(st['regs'] == [ORIGIN + '/', ORIGIN + '/fotball/'] and 'fotball-v1' in st['caches'] and CAL_CACHE in st['caches'],
          f'/fotball/ registers its own SW with scope /fotball/ {st}')
    await page.reload()
    st = await wait_sw(page, lambda s: s['ctrl'] == '/fotball/sw.js')
    check(st['ctrl'] == '/fotball/sw.js', f"football page is controlled by /fotball/sw.js ({st['ctrl']})")
    await ctx.set_offline(True)
    await page.reload()
    await page.wait_for_function("window.G && G.sceneName === 'boot'", timeout=6000)
    check(True, 'football works offline from its own cache')
    await page.goto(ORIGIN + '/')
    await page.wait_for_selector('.door', timeout=6000)
    check(True, 'and the calendar too')
    await ctx.set_offline(False)
    check(not errs, f'no console errors {errs[:3]}')
    await ctx.close()

    print(f'[sw] upgrade from the old root football SW ({OLD_REF})')
    old = tempfile.mkdtemp(prefix='kalender-old-')
    subprocess.run(f'git -C "{ROOT}" archive {OLD_REF} | tar -x -C "{old}"', shell=True, check=True)
    start_server(old)
    ctx = await new_ctx(b)
    page = await ctx.new_page()
    errs = watch(page)
    await page.goto(ORIGIN + '/')
    await page.evaluate("navigator.serviceWorker.ready")
    await page.reload()
    st = await wait_sw(page, lambda s: s['ctrl'] == '/sw.js' and any(c.startswith('bd91-') for c in s['caches']))
    v_old = await page.evaluate("window.G && G.VERSION")
    check(st['ctrl'] == '/sw.js' and any(c.startswith('bd91-') for c in st['caches']) and v_old, f'old site: football at / with its root SW {st} v{v_old}')
    start_server(ROOT)  # "deploy" the calendar on the same origin
    await page.goto(ORIGIN + '/')
    await page.wait_for_selector('.door', timeout=6000)
    check(True, 'after the deploy / shows the calendar (old SW is network-first)')
    st = await wait_sw(page, lambda s: CAL_CACHE in s['caches'] and not any(c.startswith('bd91-') for c in s['caches']))
    check(CAL_CACHE in st['caches'] and not any(c.startswith('bd91-') for c in st['caches']) and st['regs'] == [ORIGIN + '/'],
          f'new root SW took over and removed the old bd91- caches {st}')
    await page.reload()
    await page.wait_for_selector('.door', timeout=6000)
    st = await sw_state(page)
    n = await page.evaluate("document.querySelectorAll('.door').length")
    check(n == len(DOOR_STATUS) and st['ctrl'] == '/sw.js', f'calendar after reload ({n} doors, controller {st["ctrl"]})')
    await page.goto(ORIGIN + '/fotball/')
    await page.wait_for_function("window.G && G.sceneName === 'boot'", timeout=6000)
    v = await page.evaluate('G.VERSION')
    st = await wait_sw(page, lambda s: ORIGIN + '/fotball/' in s['regs'])
    check(v != v_old and ORIGIN + '/fotball/' in st['regs'], f'football runs from /fotball/ (v{v}) with its own SW {st["regs"]}')
    await page.goto(ORIGIN + '/')
    await page.wait_for_selector('.door', timeout=6000)
    check(not errs, f'no console errors {errs[:3]}')
    await ctx.close()
    start_server(ROOT)
    subprocess.run(['rm', '-rf', old])


async def main():
    ensure_cert()
    start_server(ROOT)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--ignore-certificate-errors'])
            if WHAT in ('ui', 'all'):
                await ui(b)
            if WHAT in ('nav', 'all'):
                await nav(b)
            if WHAT in ('sw', 'all'):
                await sw(b)
            await b.close()
    finally:
        stop_server()
    print(f'\n{len(fails)} failure(s)' + (':\n  ' + '\n  '.join(fails) if fails else ' - all green'))
    sys.exit(1 if fails else 0)

asyncio.run(main())
