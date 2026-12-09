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

## Verktøy (headless, node)
- `node tools/sim.js . [antall] [halvtid-sek] [vær]` — CPU mot CPU, statistikk
- `node tools/bot.js .` — enkel bot-spiller mot hvert nivå
- `node tools/shoottest.js . [avstand] [frames-ladet] [nivå]` — skuddtreff-test

## Spørsmål stilt / svar
- Plattform: nettbrett/mobil først, PC nice to have. Frist: innen lille julaften.
- Hosting: valgt Netlify.
- Enhet: **Android** (svar 9.12). Lagt til: wake lock under kamp, vibrasjon (av/på i options),
  tilbakeknapp = pause/tilbake i spillet (avslutter kun fra tittelskjermen), fullskjerm + landskapslås.
- Mulig bonus senere: TWA/APK via GitHub Actions (som Julelandsby) hvis Play-butikk blir aktuelt.

## Ideer videre
- BOXING DAY CUP (8 lag, utslag, snøen tetner per runde, straffekonk ved uavgjort)
- Attract mode (CPU vs CPU på tittel)
- Gule kort, skader, kommentatortekst
- Spillerredigering (navn), favorittlag
