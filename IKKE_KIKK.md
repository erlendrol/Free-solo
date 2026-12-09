# 🎄 IKKE KIKK — Claudes plan- og arbeidsfil

> Erlend: Hvis du vil bli overrasket, lukk denne fila nå. 🙂

## Hva

**BOXING DAY '91** — et snødekt Amiga-fotballspill (à la Sensible Soccer / Kick Off) satt til
2. juledag 1991 i engelsk toppdivisjon. Laget som en førjulsgave til Erlend: kobler hans
Amiga-/retro-sans, engelsk fotballhistorie (søsterprosjekt til FOOTMASTER 91) og jul.

## Hvorfor dette passer
- FOOTMASTER 91 er en manager i 1991 — dette er selve kampen, på snø.
- Amiga-estetikk: cracktro med copper bars, sinusscroller og chiptune (Jingle Bells, PD).
- Personlige påskeegg: reklameskilt (FOOTMASTER 91, MØRKETID IMPERIAL STOUT, JULELANDSBY,
  KAPITALKOMPASSET, PROJECT COLDITZ), hilsener i scrolleren, ROLSETH på laget.
- Nettbrett/mobil først (Erlends ønske), PC som bonus. JUNIOR-nivå så små hender kan spille.

## Rammer
- Vanilla HTML/CSS/JS, ingen build, ingen avhengigheter. Klassiske scripts (funker også fra file://).
- Hosting: Netlify (publish = rot, ingen build command). PWA (manifest + service worker) for
  fullskjerm/offline på nettbrett.
- Lav intern oppløsning (~216 px høy, heltallsskalert) for ekte pikselgrafikk.
- Frist: lille julaften (23.12.2026).
- Commit-meldinger holdes kryptiske til avsløring (repoet er offentlig).

## Arkitektur
- `js/core.js` — namespace `G`, utils, skjerm/skalering, scene-manager, fast 60 Hz løkke
- `js/input.js` — tastatur, touch (flytende stikke + PASS/SHOOT), gamepad, menynavigasjon
- `js/font.js` — 5x7 pikselfont med cache
- `js/audio.js` — WebAudio chip-synth, sekvenser, lydeffekter, publikum
- `js/music.js` — sangdata (Jingle Bells, vers + refreng)
- `js/data.js` — lag 1991/92 First Division, drakter, navn
- `js/sprites.js` — prosedyrisk genererte spillerspriter (med cache + omriss)
- `js/match.js` — kampmotor: fysikk, AI, regler, dødballer, replay
- `js/matchview.js` — tegning av bane, snø, HUD, radar, touchkontroller
- `js/scenes.js` — boot, cracktro, meny, lagvalg, før kamp, resultat
- `js/main.js` — oppstart

## Kontroller
- Touch: venstre halvdel = flytende stikke. Høyre: PASS (A) og SHOOT (B).
  - Med ball: A = pasning, B hold/slipp = skudd/langball (kraft). Aftertouch (skru) med stikka.
  - Uten ball: A = bytt spiller, B = takling (gli).
- Tastatur: piler + X (A) / C (B). 2P: WASD+F/G og piler + . / -
- Gamepad: standard (A=pass, B/X=skudd).

## Status / logg
- 2026-12-09: Økt 1 — alt grunnleggende på plass og spillbart:
  - Boot («INSERT DISK» + decrunch), cracktro (logo-wobble, copper bars, sinusscroller, Jingle Bells chiptune),
    meny, options (lengde/nivå/vær/replays/lyd/musikk/fullskjerm), how-to, lagvalg (22 lag), før-kamp, resultat.
  - Kampmotor: 11v11 4-4-2, ballfysikk m/ snøfriksjon, aftertouch, volley, headere, takling (stående + gli),
    frispark/straffe/gult kort (flavour), innkast/corner/utspark, keeper (dykk, redning, retur, tilbakepasning-plukk),
    pause/halvtid/fulltid, replay med slow-mo, statistikk.
  - Visuelt: snølag som slites ned der spillerne løper og fylles opp igjen av snøfall, blå linjer, mål med nett,
    publikum som hopper ved scoring, reklameskilt med påskeegg, radar, touch-kontroller.
  - Balansering med headless-verktøy i `tools/` (se under). Fikset bug der baller like innenfor mållinja ble utspark.
  - Nivåer etter bot-test (enkel bot rett på mål, 5 kamper à 5 min):
    JUNIOR 65-0, EASY 14-5, NORMAL 3-16, HARD 3-47 (ekte menneske er bedre enn boten).

- 2026-12-09 (kveld, økt 2): Erlend spurte «er du ferdig allerede?» — nei, fortsatte:
  - **BOXING DAY CUP** (`js/cup.js`): 8 lag, kvartfinale → semifinale → finale, været forverres per runde
    (lett snø → tung snø → snøstorm), øvrige kamper simuleres på rating, lagres i localStorage, brakett-skjerm,
    pokal-skjerm med konfetti og fanfare, «cups won»-teller.
  - **Straffekonk** i kampmotoren (cup-kamper som ender uavgjort): 5 hver + sudden death, menneske skyter
    (sikt opp/ned) og velger keeperstup med stikka, HUD med prikker. ~77 % scoringsprosent (realistisk).
  - `G.AI_BASE`: egen AI-profil for demo-kamper og for menneskelagets datastyrte lagkamerater (bedre hjelp).
  - Bot-test nå: JUNIOR 67-1, EASY 11-3, NORMAL 12-9, HARD 0-51.

- 2026-12-09 (sen kveld, økt 3, «fortsett»):
  - Multi-touch verifisert via CDP på Pixel 7-profil (stikke + knapp samtidig).
  - Ytelse: ~3 ms per frame med 6x CPU-struping → 60 fps med god margin.
  - **Skumring og flomlys**: kampen starter 15:00 og det mørkner gjennom kampen; flomlysene slås på
    (med flimmer) i 2. omgang, fire svake skygger per spiller, lysmaster med glød på endetribunene.
  - **Linjene snør gradvis igjen** (raskere i tung snø/storm); banemannskapet koster dem i pausen.
  - Ballen lager spor i snøen når den ruller. Blitzer fra publikum ved mål.
  - **Ny melodi**: «We Wish You a Merry Christmas» (trad.) i 3/4-takt, brukes i cupen og på pokal-skjermen.
    Sekvenseren støtter nå `barSteps`. Offline-rendret: topp ~0.56, RMS ~-19 til -22 dBFS (ingen klipping).
  - Meny viser rekord (W/D/L) og antall cuper vunnet.

- 2026-12-09 (natt, økt 4, «kjør på»):
  - **Dommer** som følger spillet diagonalt, viser tegn ved frispark/mål — og i desember er han
    **julenissen** (rød drakt, lue med dusk, hvitt skjegg). Med i replay.
  - Cornerflagg som vaier, to snømenn på endetribunene med skjerf i lagfargene.
  - Målinfo under «GOAL!» (nummer, navn, minutt / OWN GOAL).
  - **Førstegangsveiledning** (første 3 kamper): touch-etiketter ved stikke/knapper/pause, tastaturpanel på PC.
    Tilfeldige tips på før-kamp-skjermen.
  - Reklameskiltene stopper ballen. Død ball i 2P → datastyrt lagkamerat henter den etter 2,5 s.
  - Stresstester: `tools/monkey.js` (tilfeldig input i alle moduser, invarianter) og `tools/uimonkey.py`
    (900 tilfeldige trykk/taster gjennom hele UI-et) → ingen feil.

- 2026-12-09 (natt, økt 5, «fortsett» — pusser i blinde, Erlend vil ikke se det før jul):
  - Snøsprut-partikler ved spark, glidetaklinger, sprett og mål (med skygge så de synes på snø); nettet buler.
  - Pikselert juletre med blinkende lys og pakker på hovedmenyen (2x skalert). Versjonsnr. flyttet opp til høyre.
  - Større standard touch-knapper (17/20 px) og nytt valg **TOUCH BUTTONS: NORMAL/LARGE**; stikka skalerer med.
  - **Man of the match** på resultatskjermen (mål, redninger, taklinger, skudd).
  - Full regresjon grønn: monkey, bot, straffer, cupflyt, UI-monkey, multitouch.

## Verktøy (headless, node)
- `node tools/sim.js . [antall] [halvtid-sek] [vær]` — CPU mot CPU, statistikk
- `node tools/bot.js .` — enkel bot-spiller mot hvert nivå
- `node tools/shoottest.js . [avstand] [frames-ladet] [nivå]` — skuddtreff-test
- `node tools/pens.js . [antall]` — straffekonk-test
- `node tools/monkey.js . [kamper] [halvtid-sek]` — tilfeldig-input stresstest
- `python3 tools/uimonkey.py` / `tools/guide.py` — nettleser-tester (krever `python3 -m http.server 8091`)

## Spørsmål stilt / svar
- Plattform: nettbrett/mobil først, PC nice to have. Frist: innen lille julaften.
- Hosting: valgt Netlify.
- Enhet: **Android** (svar 9.12). Lagt til: wake lock under kamp, vibrasjon (av/på i options),
  tilbakeknapp = pause/tilbake i spillet (avslutter kun fra tittelskjermen), fullskjerm + landskapslås.
- Mulig bonus senere: TWA/APK via GitHub Actions (som Julelandsby) hvis Play-butikk blir aktuelt.

## Ideer videre
- Attract mode (CPU vs CPU på tittel)
- Gule kort, skader, kommentatortekst
- Spillerredigering (navn), favorittlag
