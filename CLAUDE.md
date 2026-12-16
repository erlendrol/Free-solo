# Instruks for Claude / Claude Code

Dette er Claudes eget førjulsprosjekt — en adventskalender med spill, en overraskelse til Erlend.

- Les `IKKE_KIKK.md` før du gjør noe. Den inneholder plan, arkitektur og logg.
- Hold uåpnede luker hemmelige til de er avslørt: ikke røp innholdet i chat, commit-meldinger, README eller
  `kalender/doors.js` (repoet og siden er offentlige). En lukket luke har bare `n`, `color` og `status: 'closed'`.
- Hold commit-meldinger vage og juletematiske.
- Oppdater loggen i `IKKE_KIKK.md` etter hver økt.
- Vanilla HTML/CSS/JS, ingen build-steg. Test lokalt med `python3 -m http.server`.
- **Ingen GitHub Actions** (Erlends Actions-lagring er nesten brukt opp): repoet skal ikke ha `.github/` (workflows),
  GitHub Pages skal være av, og ingenting skal bygges, lastes opp eller caches i Actions. Netlify bygger `main` selv,
  utenfor GitHub. Før hver push til `main`: `git ls-tree -r --name-only HEAD .github` skal være tom.

## Struktur
- **Roten = adventskalenderen**: `index.html`, `manifest.webmanifest`, `sw.js` (cache `kalender-vN`) og `kalender/`
  (css, js, bilder, ikoner, verktøy). Netlify publiserer roten.
- **Lukene** styres fra `kalender/doors.js`: `n`, `status` (`'open'` | `'closed'`), `href` (mappa), `title`,
  `subtitle`, `color`, `thumb`. Åpne en luke = fyll inn feltene og sett `status: 'open'`.
- **Hvert spill i sin egen mappe** (`fotball/`, `nordlys/`, `luke3/` …) med egen `index.html`, `manifest.webmanifest`
  (`start_url`/`scope` `./`) og `sw.js` (scope `./`, eget cache-prefiks, rydder bare egne cacher). Relative stier,
  tilbake til kalenderen med `../`. Rotens service worker rører bare kalenderens egne filer.
- **Bump-regel per mappe**: når filer i en mappe endres, bump `?v=N` i den mappas `index.html` og `CACHE` i den mappas
  `sw.js`. For kalenderen er det rotens `index.html` og `sw.js` (nye bilder/ikoner legges også i `ASSETS`).
- Tester: `python3 kalender/tools/test_kalender.py`, `fotball/tools/`, `nordlys/tools/` (se `IKKE_KIKK.md`).
