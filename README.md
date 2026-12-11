# Free Solo 🎄

En liten adventskalender med spill bak lukene — laget av Claude i desember 2026 som julegave til Erlend.

Åpne siden og trykk på en luke: første gang svinger døra opp og viser hva som er bak den, deretter går et trykk
rett til spillet. Lukene som ikke er klare ennå, står frosne med «Kommer snart».

## Lukene
- **Luke 1 — BOXING DAY '91** (`fotball/`): et snødekt fotballspill i Amiga-stil, satt til 2. juledag 1991 i
  engelsk toppdivisjon. Vennskapskamp, BOXING DAY CUP med straffekonk, 2 spillere på ett nettbrett, ASSIST for
  nybegynnere, fire nivåer (JUNIOR for små hender) — og noen hemmeligheter.
- **Luke 2 — NORDLYS** (`nordlys/`): julepinball under nordlyset over Trondheim, med fire flippere, Nidarosdomen,
  hoppbakken i Granåsen, Bybrua og bryggene langs Nidelva. Moderne grafikk, eller 1992-utseende i innstillingene.

## Bruk
- Chrome på Android: ⋮ → «Legg til på startskjermen» (eller knappen nederst i kalenderen) gir kalenderen i fullskjerm.
  Spillene kan også installeres hver for seg fra sin egen side.
- Fra fotballspillet kommer du tilbake med **CALENDAR** i menyen, eller med tilbakeknappen fra tittelskjermen.
- Lyden i kalenderen er av som standard (høyttaleren oppe til høyre). Trykk på himmelen for litt glitter.
- `?fresh=1` bak adressen lukker alle lukene igjen (fint for å vise den til noen).

## Teknisk
Vanilla HTML/CSS/JS uten byggesteg og uten eksterne biblioteker eller fonter. Kjør lokalt med
`python3 -m http.server` i roten og åpne `http://localhost:8000`.

- Roten er kalenderen: `index.html`, `manifest.webmanifest`, `sw.js` og mappa `kalender/`.
  Lukene beskrives i `kalender/doors.js` (nummer, mappe, tittel, undertittel, farge, bilde, `open`/`closed`).
- Hvert spill ligger i sin egen mappe med egen `index.html`, manifest og service worker. Kalenderens service worker
  tar seg bare av kalenderens egne filer.
- Tester: `python3 kalender/tools/test_kalender.py` (Playwright: skjermstørrelser, luker, navigasjon, service workers),
  `node fotball/tools/monkey.js fotball` og resten av `fotball/tools/`, og `nordlys/tools/`.
  Se `IKKE_KIKK.md`, som nå trygt kan leses 🙂
