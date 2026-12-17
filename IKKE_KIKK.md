# 🎄 IKKE KIKK — Claudes plan- og arbeidsfil

> Erlend: Hvis du vil bli overrasket, lukk denne fila nå. 🙂

> **Fra økt 13 er siden en adventskalender** i roten: luke 1 = BOXING DAY '91 (`fotball/`), luke 2 = NORDLYS
> (`nordlys/`), luke 3 = KJELKENATT (`luke3/`), luke 4 = HEIMOVER (`luke4/`), luke 5 = FROSTLEKENE (`luke5/`; en ny versjon
> i 3D bygges i `luke5v2/` på branch `luke5`, se «Luke 5 v2»), flere luker kommer. Se «🗓️ Kalenderen» lenger ned. Fotballdelen rett under beskriver spillet i
> `fotball/` — stier som `js/…` og `tools/…` der er relative til `fotball/`.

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
- Ingen GitHub Actions og ingen GitHub Pages i dette repoet (fra 16.12: Erlends Actions-lagring er nesten brukt opp;
  se «Push, Netlify og GitHub» under Kalenderen).
- Lav intern oppløsning (~216 px høy, heltallsskalert) for ekte pikselgrafikk (fotballspillet; NORDLYS har fra økt 12
  også moderne grafikk i full oppløsning).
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
- **2 PLAYERS på én skjerm** (touch, valgt automatisk når menyen ble trykket på og < 2 gamepads): venstre spiller styrer
  laget som forsvarer venstre mål (flytende stikke i venstre ~30 %, PASS/SHOOT nederst rett til venstre for midten),
  høyre speilvendt. Knapper/stikke i draktfarge med P1-gul/P2-cyan ring. Kontrollene følger laget ved sidebytte
  («CHANGE ENDS - SWAP SEATS!»), er låst under straffekonk (keeper drar stikka opp/ned). Tastatur/pad-2P som før.
- **ASSIST** (per spiller): bryter under laget på før-kamp-skjermen (2P husker per spiller i `settings.assist2`,
  1P i `settings.assist`, også i OPTIONS som «ASSIST (1P)»). Uten stikke: løper mot ballen / fører ballen mot mål;
  knapp med ball = skudd (< 170 px, ok vinkel) ellers pasning framover; uten ball = bytt spiller, aldri takling.
  Store knapper, svakere motstander-keeper/taklinger, egne parametre mot CPU og mot menneske (`G.ASSIST`).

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

- 2026-12-09 (natt, økt 6, «fortsett, deleger kvalitetssjekk og påskeegg»):
  - **Uavhengig QA-agent** (lesetilgang) fant bl.a.: keeper sjanseløs mot skudd fra vinkel/dødlinja,
    straffe-hintene ga dårligere resultat enn å gjøre ingenting (aftertouch + sikte + tvunget snu),
    avspark/innkast/corner sendte ballen til motstanderen, volley-tipset ga glidetakling, musikk forsvant
    ved rask exit, cup uten localStorage, baller gjennom stolpene i høy fart, m.m. **Alt rettet:**
    - Keeper reagerer på predikert krysning (M.pred), dekker første stolpe på spiss vinkel, større stuperekkevidde,
      ny redningsformel. Straffer: ingen reaksjonsstup — gjetningen avgjør (hintet stemmer nå).
    - Aftertouch teller bare stikke-*endring* etter sparket; ingen aftertouch på straffe; skudd regnes fra ballen.
    - Dødballer med nøytral stikke går til tryggeste medspiller; corner = innlegg (PASS til mann i boksen,
      SHOOT = langt innlegg mot bakre stolpe). Volley prioriteres over takling.
    - Sveipet stolpekollisjon (sirkel/segment). Musikk: `ensureSong` + trygg fade-timer.
    - Store fallback i minnet, auto-pause ved app-bytte, større trykkflater i menyer (to kolonner i options),
      lesbar ballholder-navn, hint/guide flyttet så de ikke overlapper, bekreft «QUIT», 2P-resultater,
      maskable ikon, SW med 3 s nettverkstimeout, scroller-hilsener tidligere (vises før demo, idle 75 s).
    - QA-scenariotestene ligger nå i `tools/qa/` (`node tools/qa/t_angle.js` osv.).
  - **Påskeegg-agent** (egen worktree, branch `eggs`, merget): se seksjonen «Påskeegg».
  - ~~Kjent/akseptert: med *passiv* menneskespiller vinner CPU ofte første touch etter avspark/innkast.~~ Rettet i økt 7.

- 2026-12-10 (morgen, økt 7, «kjør finpuss»):
  - Ring under valgt spiller (gul/cyan), skjermristing ved stolpe/tverrligger/mål.
  - «INSTALL ON HOME SCREEN» i menyen når Chrome tilbyr det (beforeinstallprompt), skjult når appen kjører installert.
  - 2P-straffer: hint til den andre spilleren om å velge keeperstup.
  - **CREDITS**-skjerm (rulletekst med copper bars). Menyen bytter til to kolonner på veldig lave skjermer,
    logoen krymper under 200 px høyde.
  - Utkast til avsløring (README, Netlify, hilsen) nederst i denne fila.
  - **Førstegangstest-agent** (spilte som ny spiller, mobil + nettbrett). Funn og rettelser:
    - Nettbrett: skala begrenses så langsiden alltid viser ≥420 px (1280×800 → 427×267 @6x, ikke 320×200).
    - Kamera leder litt foran ballholderen i angrepsretningen.
    - Innkast/dype frisparker: to nærmeste medspillere kommer korte (`supportSpot`), motstandere holder 24 px.
      Nøytral stikke på innkast → 200/200 til eget lag (før ~1/3).
    - Mennesket tar avspark de første kampene (`humanKicksOff` når `guideSeen<3`); guiden står til man faktisk
      har spilt/skutt/taklet. Nøytral stikke sparker aldri bakover (avspark + hold SHOOT ga selvmål-retning).
    - Straffekonk: menneskets keeper markert og kan ikke byttes bort.
    - Tydeligere markører (omrisset ring + pil), knappetekst PASS/SHOOT bare med egen ball, hint per dødballtype.
    - Ekte «på mål»-tall (teller kun skudd som går i mål/reddes), redninger telles bare på skudd (MOTM ble
      blåst opp av fangede innlegg), 35 % av parader går til corner, mer spredning på langskudd.
    - Cup: «QUIT CUP» krever bekreftelse, høyere knapper, forklaring på ( ) = straffer.
      Resultat: målscorere i to kolonner (+N MORE), REMATCH-knapp. Draktvalg unngår hvitt mot snø.
  - Regresjon: monkey 12 kamper OK, straffer ~74 %, t_angle OK, cupflyt/UI-monkey/multitouch/egg-test uten feil.

- 2026-12-10 (økt 8): **2 spillere på ett nettbrett + ASSIST** (se Kontroller).
  - Input: to flytende stikker og knapper per pad (roller `stick`/`A`/`B` og `stick1`/`A1`/`B1`), opptil 4 fingre.
  - Kampvisning: to sidelayouter i draktfarger, ballholdernavn ved radaren, hint og førstegangsguide per side,
    konfetti/fyrverkeri + kort jingle når et assistert lag scorer.
  - Rettet gammel bug: SWAP ble av og til opphevet i samme frame (nyvalgt spiller fikk samme knappetrykk).
  - Balanse (8 kamper à 5 min, `tools/assist.js`): passiv assist mot JUNIOR 18-2, «trykker av og til» 44-2,
    ustø stikke («wobbly») 16-13 (uten assist 0-78 / 0-72 / 0-37). 2P enkel bot mot assistert: passiv 22-3,
    trykker 22-4 og 6-11 med sidene byttet (boten kan vinne, men må jobbe). Bot mot ustø-stikke-assist er fortsatt
    ensidig (56-0) — stikka overstyrer autopiloten.
  - Tester: monkey (nye moduser 2P-touch+assist med straffer, 1P-assist), `tools/qa/t_2p.js`, `tools/touch2p.py`
    (1280×800 + 915×412, CDP-multitouch med 4 fingre, full flyt, straffekonk på touch, ASSIST via options).
    Regresjon grønn (monkey, straffer ~74 %, t_angle, kick_first, cupflyt, UI-monkey, multitouch, egg-test).

- 2026-12-10 (økt 9): **testerverktøy** til Erlends første møte med spillet.
  - OPTIONS har nederst **START AS NEW PLAYER** (to trykk innen 3 s: «SURE? TAP AGAIN») og `?fresh=1` i URL-en
    (uten bekreftelse, flagget fjernes med `history.replaceState`): tømmer hele `G.store` (også minne-fallbacken),
    innstillinger til standard, påskeegg av, og starter på «INSERT DISK» som en førstegangsoppstart.
  - **COPY REPORT** i pausemenyen og OPTIONS (`js/diag.js`): kompakt engelsk rapport (~1,3 KB) med versjon, enhet,
    skjerm/DPR/intern oppløsning, input, innstillinger, lagret tilstand, kampstatus, FPS (snitt/min siste 10 s),
    feil og de siste logglinjene (ringbuffer på 60: scener, avspark, mål, dødballer, omganger, straffer, pause,
    auto-pause, skjermendringer, synlighet, SW/cache, `onerror`/`unhandledrejection`). Kopieres med Clipboard API →
    `execCommand('copy')` → ellers vises teksten i en markerbar boks med COPY/SHARE/CLOSE. Toast:
    «REPORT COPIED - PASTE IT TO CLAUDE».
  - ASSIST: stikke-input mot ballen i forsvar bøyes mot ballen (innenfor ~57°, < 140 px), ellers følges stikka
    nøyaktig. Ustø stikke mot JUNIOR 18-7 (før 16-13), sluppet inn mot boten 31 (før 51-56); øvrige tall uendret.
    Lengre taklingsrekkevidde ble testet, men ga ingen klar gevinst og er ikke med.
  - Testguide skrevet (se «Avsløring»). Nye tester: `tools/testtools.py`, magnet-sjekk i `tools/qa/t_2p.js`.

## Verktøy (headless, node) — kjøres fra repo-roten (fra økt 13 ligger spillet i `fotball/`)
- `node fotball/tools/sim.js fotball [antall] [halvtid-sek] [vær]` — CPU mot CPU, statistikk
- `node fotball/tools/bot.js fotball` — enkel bot-spiller mot hvert nivå
- `node fotball/tools/shoottest.js fotball [avstand] [frames-ladet] [nivå]` — skuddtreff-test
- `node fotball/tools/pens.js fotball [antall]` — straffekonk-test
- `node fotball/tools/monkey.js fotball [kamper] [halvtid-sek]` — tilfeldig-input stresstest
- `node fotball/tools/assist.js fotball [kamper] [halvtid-sek] [scenario]` — ASSIST-balanse (passiv/trykker/wobbly/bot, 1P og 2P)
- `node fotball/tools/qa/t_2p.js` (og de andre `t_*.js`) — seter, pad→lag, straffekonk-keeper, assisterte handlinger
- `python3 fotball/tools/uimonkey.py` / `guide.py` / `touch2p.py` / `testtools.py` — nettleser-tester (krever
  `python3 -m http.server 8091` i roten, eller annen port med `PORT=nnnn`; de åpner `/fotball/index.html`)
- Spillmappa er standard når mappe-argumentet utelates (`node fotball/tools/monkey.js` holder).

## Spørsmål stilt / svar
- Plattform: nettbrett/mobil først, PC nice to have. Frist: innen lille julaften.
- Hosting: valgt Netlify.
- Enhet: **Android** (svar 9.12). Lagt til: wake lock under kamp, vibrasjon (av/på i options),
  tilbakeknapp = pause/tilbake i spillet (avslutter kun fra tittelskjermen), fullskjerm + landskapslås.
- ~~Mulig bonus senere: TWA/APK via GitHub Actions (som Julelandsby) hvis Play-butikk blir aktuelt.~~ Ikke aktuelt
  i dette repoet: ingen GitHub Actions (16.12, Actions-lagringen er nesten brukt opp). Må en APK bygges, så lokalt.

## Ideer videre
- Attract mode (CPU vs CPU på tittel)
- Gule kort, skader, kommentatortekst
- Spillerredigering (navn), favorittlag

## Påskeegg
Alt ligger i `js/eggs.js` (lastes ikke av node-verktøyene). Alle egg har en touch-vei; mus og tastatur fungerer også.

1. **Logo-ord (juksekoder): BIG og DING**
   - Touch: på hovedmenyen, trykk bokstavene i logoen «BOXING DAY» i rekkefølge: **B-I-G** eller **D-I-N-G**
     (maks 3 s mellom trykkene). Bokstavene hopper og piper når de trykkes, som et lite hint.
   - Tastatur: skriv `BIG` eller `DING` på hovedmenyen.
   - Effekt: Amiga-aktig «CHEAT ON!»-boks med regnbuekanter, arpeggio og vibrasjon.
     **BIG HEADS** = alle spillere får dobbelt så store hoder (ikke julenissen/dommeren).
     **DING BALL** = ballen blir en gyllen bjelle som svinger når den ruller, og sier «ding» ved hvert spark/sprett.
   - Av igjen: samme ord en gang til, eller trykk på den gule teksten («BIG HEADS + DING BALL») øverst til venstre
     i menyen, som slår av alt. Lagres i localStorage (`bd91_eggs`).
2. **Guru Meditation**
   - Touch/mus: trykk **5 ganger på versjonsnummeret** (V0.6.0) øverst til høyre innen 2,5 s. Tastatur: `GURU`.
   - Effekt: musikken stopper, kort vibrasjon, svart skjerm med blinkende rød ramme:
     «SOFTWARE FAILURE. TAP TO CONTINUE.» / «GURU MEDITATION #00000026.00001991» (26.12.1991; på PC står det
     «PRESS LEFT MOUSE BUTTON»), pluss en tilfeldig «CAUSE:» (julepudding i chip-RAM, snø i DF0:, vedovnen spiste
     disk 2 ...). Trykk/tast → decrunch-striper → tilbake til menyen med «ONLY JOKING!».
3. **Nissen bak treet** (for de aller yngste spillerne)
   - Touch/mus: trykk på **juletreet** nede til høyre i menyen. Tastatur: `HOHO`.
   - Effekt: julenissen titter fram bak treet, vinker og sier «HO HO HO!» / «GOD JUL!» i en snakkeboble, snø drysser
     av greinene, syntetisk «ho ho ho» + bjelleklang. Hvert 4. trykk: «PSST! HOLD THE TREE...» (hint til nr. 4).
     Trykk på treet velger ikke lenger et menyvalg ved et uhell (menyradene er fullbredde).
4. **Hytta i Julelandsby**
   - Touch/mus: **hold fingeren på treet** i ca. 1,4 s (nissen sier «COME IN FROM THE COLD...» underveis).
     Tastatur: `VEDOVN`.
   - Effekt: ny scene `cabin`: tømmerhytte med snø på taket, julelys under takskjegget, krans på døra, varmt vindu
     med vedovn og lite juletre, røyk fra pipa, nordlys, måne, furutrær, skiltet «JULELANDSBY», rolig snøfall og
     en norsk scrolltekst til Erlend. Musikk: «Stille natt» (Gruber 1818, PD) som spilleboks.
     Trykk på hytta (eller Enter/Space) = legg i ovnen (gnister, knitring, sterkere glød). Trykk på himmelen =
     stjerneskudd. BACK-knapp, tilbakeknapp eller Esc → menyen.
5. **ROLSETHs hat-trick**
   - Når ROLSETH (nr. 9 på menneskelaget/P1) scorer sitt 3. mål i en kamp: stor «HAT-TRICK!», fanfare, vibrasjon,
     og han får **nisselue og skjegg** resten av kampen (også i replay). Etter avsparket: «ROLSETH EARNS HIS NISSELUE!».
     Gjelder vennskapskamp, cup og 2P, ikke demo.

Hint: ca. 30 % av før-kamp-skjermene viser et kryptisk tips om eggene i stedet for et vanlig tips.

Filer: `js/eggs.js` (ny: logikk, scenene `guru` og `cabin`, wrappers rundt `S.menu`, `S.prematch.enter`,
`S.match.update`, `G.sprites.get`, `G.audio.kick/bounce`). Små kommenterte hooks: `js/scenes.js` (`drawLogo` lagrer
`G.logoBox` og lar bokstaver hoppe; menyen lagrer `treeBox`), `js/matchview.js` (én linje i `drawBall`).
`index.html` (script-tag etter cup.js) og `sw.js` (ASSETS). Versjon/CACHE er ikke bumpet.
Begrensning: tre-eggene krever at treet vises (spillbredde ≥ 300 px); på smale 4:3-skjermer fungerer bare tastaturord.

## Avsløring (utkast — brukes når gaven pakkes opp)

### README.md (erstatter teaseren)
```markdown
# BOXING DAY '91 🎄⚽

Et snødekt fotballspill i Amiga-stil, satt til 2. juledag 1991 i engelsk toppdivisjon.
Laget av Claude i desember 2026 som julegave til Erlend.

## Spill
- Åpne siden i Chrome på Android → meny → «Legg til på startskjermen» (eller «INSTALL ON HOME SCREEN» i menyen).
  Da starter den i fullskjerm og liggende modus.
- Fungerer også på PC: piler/WASD + X (pasning) og C (skudd). Gamepad støttes.

## Innhold
- Vennskapskamp, BOXING DAY CUP (8 lag, snøen tetner per runde, straffekonk), 2 spillere på tastatur, demo.
- 22 lag fra First Division 1991/92, fire vær, fire nivåer (JUNIOR er for små hender).
- Snø som slites ned, flomlys i 2. omgang, replays, dommer i passende antrekk i desember.
- Noen hemmeligheter. Lykke til.

## Teknisk
Vanilla HTML/CSS/JS uten byggesteg. Kjør lokalt med `python3 -m http.server` og åpne `http://localhost:8000`.
Headless-tester i `tools/` (se `IKKE_KIKK.md`, som nå trygt kan leses 🙂).
```

### Netlify
1. Netlify → Add new project → Import from Git → `erlendrol/Free-solo`.
2. Build command: tom. Publish directory: tom/rot (`netlify.toml` setter `publish = "."`).
3. Deploy. Ingen byggekvote brukes utover selve publiseringen.

### Hilsen ved avsløring (forslag)
«God jul, Erlend! Gaven heter BOXING DAY '91 — et snødekt fotballspill fra 1991 som aldri kom ut … før nå.
Lenken ligger i repoet. Ta den på Android-nettbrettet, velg JUNIOR om du vil starte forsiktig,
og hold øye med dommeren. Det skal visstnok også ligge noen hemmeligheter rundt omkring.»

### Testguide (følger gaven)

**BOXING DAY '91 — slik tester du den**

*Installer.* Åpne lenken i Chrome på Android-nettbrettet. Velg ⋮ → «Legg til på startskjermen» / «Installer app»
(eller **INSTALL ON HOME SCREEN** i spillets meny når den dukker opp). Start den fra ikonet: da går den i fullskjerm,
liggende. Lyd på — musikken er halve opplevelsen.

*La førstegangsflyten skje av seg selv.* «INSERT DISK» → trykk → cracktro med scroller (les den!) → meny.
De tre første kampene viser en liten guide og lar deg ta avspark. Ikke hopp over noe første gang.

*Foreslått rekkefølge*
1. **FRIENDLY MATCH** alene på EASY (standard) eller JUNIOR. Dra på venstre side for å løpe, PASS/SHOOT til høyre.
   Hold SHOOT for kraft, og styr etter sparket for skru.
2. **HOW TO PLAY** — alt på én side, også tastatur og tips.
3. **BOXING DAY CUP** — 8 lag, snøen tetner for hver runde, straffekonk ved uavgjort.
4. **2 PLAYERS** på ett nettbrett sammen med noen: venstre spiller styrer laget som forsvarer venstre mål, knapper og
   stikke i lagets draktfarge. Bytt plass i pausen («CHANGE ENDS - SWAP SEATS!»). Er den ene nybegynner: slå på
   **ASSIST** under laget på før-kamp-skjermen — da løper spilleren selv, og ett trykk sender pasning eller skudd.
5. **OPTIONS** — kamplengde, nivå, vær, store knapper (TOUCH BUTTONS: LARGE), ASSIST for enspiller, vibrasjon.

*Hemmeligheter.* Det er gjemt flere. Ingen fasit her — bare: logoen er ikke bare pynt, menyen har mer enn
menypunkter, tallene øverst i hjørnet liker ikke å bli plaget, og en kjent nr. 9 har en ambisjon. Tipsene på
før-kamp-skjermen er ikke alltid så uskyldige som de ser ut.

*Gi den videre / start på nytt.* OPTIONS → nederste punkt **START AS NEW PLAYER**, trykk to ganger innen 3 sekunder.
Alt nullstilles (rekord, cup, innstillinger, guide, hemmeligheter) og spillet starter som første gang.
Alternativt: legg til `?fresh=1` bak adressen i nettleseren (det forsvinner av seg selv etterpå).

*Gi tilbakemelding.* Trykk **II** (pause) oppe til høyre i en kamp, eller gå til OPTIONS, og velg **COPY REPORT**.
Lim inn teksten til Claude sammen med noen ord om hva som skjedde. Klarer ikke telefonen å kopiere, vises teksten i
en boks du kan markere eller dele. Mest nyttig: hva som var uklart de første minuttene, om nivåene føles riktige,
om knapper/stikke sitter godt for tomlene, feil med «hva gjorde jeg rett før», hakking, ting som overlapper på
skjermen (skjermbilde!), og hvordan 2P og ASSIST føltes.

*Kjente begrensninger*
- Laget for Android-nettbrett/-mobil i Chrome; iPhone/iPad er ikke testet. PC funker med tastatur/gamepad.
- 2P på én skjerm er best på nettbrett; på mobil blir det trangt.
- ASSIST hjelper mest når stikka slippes; den som drar stikka hele tiden, får mindre hjelp — den erfarne bør
  kanskje holde litt igjen.
- Lyd starter først etter første trykk (nettleserregel). Alt lagres lokalt i nettleseren; sletting av nettstedsdata
  nullstiller spillet.
- Noen hemmeligheter krever at menyen har plass til juletreet (bred nok skjerm).

---

# 🗓️ Kalenderen (roten, fra økt 13)

> Erlend ba om: «Make the Free-solo start page a landing page where you choose doors/games (luker). The football game
> and the pinball are already made and open.» Luke 3 lages i det skjulte (branch `luke3`, mappe `luke3/`) og står
> lukket med «Kommer snart» uten hint om innholdet.

## Hva
**Free Solo — en liten adventskalender**: en nattlig Trondheim-scene (samme formspråk som NORDLYS' moderne grafikk) med
levende nordlys, stjerner og måne, Tyholt-tårnet med blinkende rødt lys, Nidarosdomen i flomlys med glødende rosevindu,
Bakklandet-bryggene på stolper langs Nidelva med speilbilder og lysstriper i elva, snøbanke med gatelykt og grantrær, og
snøfall man kan børste i (trykk/dra på himmelen = glitter). Lukene er malte dører med selburose, lusekofte-bord, gullnummer,
messingknott og snø på karmen. Norsk tekst, «N dager til julaften», lyd av som standard (bjeller/knirk via WebAudio).

## Filer
- `index.html` — skall, SVG-ikoner (selburose, lås, snøkrystall, stjerne, play, lyd). `?v=N` på kalenderens filer.
- `kalender/doors.js` — **lukene** (`window.KALENDER_DOORS`): `n`, `status` `'open'|'closed'`, `href`, `title`,
  `subtitle`, `color`, `thumb`. Lukkede luker har bare `n`, `color`, `status`.
- `kalender/scene.js` — bakgrunnen i fire lerreter + gnistlag: `#sky` (statisk: gradient, stjerner, måne), `#aurora`
  (200×100 px, tegnes hver 2. frame med 1 px «strålestriper» og strekkes av CSS = mykt), `#town` (statisk: åser, Tyholt,
  domkirka, brygger med seedet tilfeldighet, elv med uskarpt speilbilde, snøbanke), `#snow` (snø i dybdelag, blinkende
  stjerner, Tyholt-lyset), `#fx` (over lukene: gnister, snøpuff, frost). Statiske lag tegnes bare ved ny størrelse
  (små høydeendringer fra adresselinja ignoreres). Respekterer `prefers-reduced-motion`. API: `Scene.burst/puff/frost/sparkle`.
- `kalender/kalender.js` — bygger lukene, åpning (første trykk = animasjon + huskes i `localStorage` `kalender_opened`,
  minne-fallback), neste trykk = lenke (kort «zoom» før navigering), lukket luke = vrikk + frost, aldri lenke.
  Layout: regner ut største dørbredde som får plass (antall kolonner × rader mot ledig høyde, maks 290 px, min 128 px,
  deretter rulling) — skalerer til 24 luker. Nedtelling, lydknapp (`kalender_sound`), «Legg til på startskjermen»
  (beforeinstallprompt), `?fresh=1` = lukk alle lukene igjen.
- `kalender/kalender.css` — dører med 3D-sving (`rotateY` rundt hengselen, for- og bakside), lysglimt, varmt rom bak døra,
  container-query-enheter (`cqw`) så alt skalerer med døra; kompakt hode i lave liggende vinduer.
- `kalender/img/luke1.webp`, `luke2.webp` — 560×420 bilder laget fra ekte skjermbilder (`kalender/tools/shots_games.py`;
  fotball = menyhimmelen med logoen over et flomlyst stadion fra en demokamp, nordlys = toppen av bordet).
- `kalender/icons/` — PWA-ikoner (dør på gløtt med selburose, snø og nordlys), tegnet av `kalender/tools/make_icons.py`.
- `manifest.webmanifest` — «Free Solo – adventskalender» / «Kalender», `start_url`/`scope` `./`, fullskjerm, `id`
  `./index.html` (= den gamle fotball-appens identitet, så en installert gammel app oppdateres til kalenderen).

## Navn og språk (fra økt 25)
Erlend ba om at hele kalenderen går fra «en gave fra Claude til Erlend» til «til <spiller>», med navn og språk valgt
ved første oppstart, og engelsk tekst overalt.
- **`kalender/lang.js`** — `window.KAL`, lik fil i kalenderen og i hver luke (`<luke>/js/lang.js`, lastes før alt
  annet; i luke 3, 4 og 6 også i `tools/load.js` for node, der den er norsk). Leser `localStorage` `kalender_lang`
  (`"no"`/`"en"`) og `kalender_name` (≤ 16 tegn, renset for kontrolltegn og `<>`). Uten valgt språk gjettes det fra
  nettleseren (nb/nn/no → norsk, ellers engelsk); `?lang=no|en` overstyrer (for testing). API: `KAL.lang`, `KAL.en`,
  `KAL.t(no, en)`, `KAL.name`, `KAL.NAME` (store bokstaver), `KAL.who/WHO(no, en)` (navnet eller reserveordet),
  `KAL.set(lang, name)`, `KAL.clean(s)`. Språket gjelder for hele sidelastingen.
- **Kalenderen:** dialogen `#who` (selburose, «Hvem er kalenderen til?», «Navnet ditt», Norsk/English-valg som
  forhåndsviser språket med en gang, «Åpne kalenderen» / «Open the calendar» først aktiv når det står et navn; senere
  «Lagre») vises ved første oppstart (eller når navn mangler)
  og kan ikke lukkes før den er fylt ut; senere åpnes den med person-knappen øverst til venstre (da lukker Escape og
  klikk utenfor). All kalendertekst ligger i `TXT.no`/`TXT.en` i `kalender.js`; lukenes undertitler har
  `en: { subtitle }` i `doors.js`. Bunnteksten (fra 15.12, Erlends ordspill): «Fra Santa Claude til <navn> · jula
  2026» / «From Santa Claude to <name> · Christmas 2026» (før: «En gave fra Claude til …»). `?fresh=1` nullstiller også navn og språk. `manifest.webmanifest` er fortsatt norsk (statisk).
- **Lukene** (hjelpeagenter per luke, med samme brief; jeg gikk over diff og stikkprøver):
  - Luke 1 (fotball): spillet var nesten bare engelsk fra før; scrollere, julehilsener og hyttescrolleren oversatt.
    «A CHRISTMAS PRESENT FOR <NAVN>» i scrolleren og rulleteksten (reserve YOU), hyttehilsenen får navnet hvis det
    finnes. `G.font.fold()` gjør navnet tegnbart i pikselfonten (ÆØÅ beholdes, Ä/Ö → Æ/Ø, aksenter strippes, resten
    droppes, ≤ 16). ROLSETH (nr. 9) og reklameskiltene er beholdt som figurer i spillet.
  - Luke 2 (nordlys): rulleteksten bruker navnet (reserve YOU), GOD JUL → MERRY CHRISTMAS på prikkskjermen og i
    rulleteksten, femteplassen i standard-rekordlista er de tre første bokstavene i navnet (reserve REN). Malte
    bannere (GOD JUL på bakglasset, MØRKETID, stedsnavn) er beholdt. Egen `G.font.fold()`.
  - Luke 6 (nattfrakt): alt oversatt (brett TEST FLIGHT … MIDNIGHT, baner TOWN LOOP/THE QUAY/THE SPIRE, DUEL, AIR
    RACE, RED/BLUE/GREEN/PURPLE, CPU EASY/MEDIUM/FAST, tider og plasser etter språket); stedsnavn og skilt beholdt
    (logoen er engelsk fra økt 26, se under).
  - Luke 3 (kjelkenatt): NISSERENNET → ELF RACE, KJELKETUR → SLED RIDE, PÅ NETT → ONLINE, kjelkene WHEEL SLED /
    WOOD SLED / TOBOGGAN / BUM BOARD, farger, CPU EASY/MEDIUM/HARD, sprett-ordene (SHOVE!, BOING!, BONK!, PASSED!),
    gradene BARN ELF … SANTA CLAUS, utstyret. `race.js` og `progress.js` kjører også i node uten KAL og bruker en
    vaktet `say(no, en)` (norsk som reserve); felles løpsord i `G.raceWords`. Stedsnavn (også i gradene, f.eks.
    GRÅKALLEN ELF), MÅL-skiltet på portalen og PULK er beholdt. Luka nevner aldri spilleren, så ingen navn. Mye av
    turtekstene var engelske fra før; norsk modus beholder den blandingen nøyaktig. Overskriften i løpsoppsettet er
    sentrert mellom TILBAKE og PÅ NETT i stående; tikker, mistet-vert-linjer, mesterlinja, slagordet og undertittelen
    krymper bare når de ellers ville gått over kanten. `browser_test.py` kjører med nb-NO (sjekker norske knapper).
  - Luke 4 (heimover): DRIVE HOME FOR CHRISTMAS, FREE DRIVE, ONLINE, HOW TO DRIVE; garasjen (PICK A CAR, REV IT UP,
    POWER/WEIGHT/TOP SPEED/SNOW GRIP, biltyper og omtaler), radioen (TUNE IN, RADIO OFF/ENGINE ONLY), HUD (TIME, LEG
    TIME, XMAS EVE, GO!), bannerne (CRASH!, OUCH!, SLIPSTREAM, CHECKPOINT, PICK A ROAD, HOME!, FINISH!) og
    resultatkortene. `G.colorName(c)` i `data.js` gir lakknavnet på språket (VAKTRØD → GUARD RED …; brukes av garasjen
    og lobbyen). Steds-/etappe-/rutenavn, bilnavn, radiokanaler, sanger og skilt er beholdt. Luka nevner ikke
    spilleren (navnet brukes bare i PÅ NETT-lobbyen). Radioskjermens RADIO AV-linje tilpasses nå teksten som faktisk
    tegnes (gikk over knappen i liggende, også på norsk). Fargeknappen i lobbyen tegner navnet selv, ved siden av
    prikken (TITANIUM SILVER havnet under den).
  - Nettleser-testene som sjekker norsk tekst (`luke3/4/browser_test.py`, `nordlys/tools/browser_test.py`,
    `fotball/tools/testtools.py`, `kalender/tools/test_kalender.py`) kjører med `locale='nb-NO'` (Playwright er
    engelsk som standard, og KAL gjetter språket fra nettleseren). Kalendertesten legger inn et navn før hver side og
    svarer på dialogen etter `?fresh=1` (`who()`), og sjekker at første oppstart spør og at bunnteksten får navnet.
    Ikke kjørt (Playwright finnes ikke på denne PC-en).
  - Luke 5 (frostlekene): SKI JUMPING / BIATHLON / CURLING, NORMAL / LARGE / FLYING HILL, PRACTICE, COMPETITION,
    SHOOTING RANGE, styringene BALANCE / GLIDE / PULSE, ekte curling-ord (DRAW, GUARD, TAKE-OUT, FREEZE, HAMMER,
    BLANK END), PRONE / STANDING / PENALTY LOOP, DU → YOU. Desimaltegn (`G.DEC`) og ordenstall (`G.ord`: 3rd / 3.) i
    `core.js`. Alt i selve verden er norsk (skilt, bannere, BAKKEREKORD-tavla, curling-tavla RØD/GUL, storskjermen i
    skiskytingen, også FROSTLEKENE der), og FROSTHEIM, stedsnavn og rivalnavn. Spilleren er DU/YOU, ingen navn. Nettleser-
    testene åpner `&lang=no`. Hjelpeskjermen: bunnlinja brytes over flere linjer på smale skjermer (gikk utenfor i
    390×844, også på norsk), og takt-forklaringene får en tredje linje når det er høyde (takt 3 ble kuttet i stående).
- **Spillnavnene på engelsk (økt 26)** — Erlend ville ha navnene oversatt så de blir forståelige: NORDLYS → NORTHERN
  LIGHTS, KJELKENATT → SLED NIGHT, HEIMOVER → HOMEWARD, FROSTLEKENE → FROST GAMES, NATTFRAKT → NIGHT FREIGHT (BOXING
  DAY '91 var engelsk fra før). I kalenderen `en.title` i `doors.js` (helper `ttl(d)`, titler over 11 tegn får klassen
  `long` med litt mindre skrift). I spillene en `LOGO`-konstant øverst i `luke3–6/js/ui.js` (`UI.LOGO`, og
  `document.title`) som logoen, rulleteksten og HUD-ene bruker; `logoRatio()` måler den, og tittelskjermene i luke 3 og
  4 har fått et breddetak på logoen (engelsk er lengre). Nordlys: `NAME` i `scenes.js`, pikselogoen skrus ned et
  hakk om gangen til den passer (bakglass-panelet og tittelen). Beholdt på norsk: alt som er en del av verden
  (pinballmaskinens skilt og bokstavlys N-O-R-D-L-Y-S, prikkskjermen, storskjermen i skiskytingen, skilt i luke 3/4/6).
- **Nettmerket (økt 26)** — `net: true` på lukene som kan spilles på nett, hver på sin enhet (3 NISSERENNET, 4
  PÅ NETT, 6 KAPPFLYGING, 7 SNØBALLKRIGEN; DUELL er på samme enhet). Kalenderen tegner en liten pille «PÅ NETT» / «ONLINE» med ikonet `i-net` (tre buer,
  i rotens `index.html`) nede til høyre på lukebildet; den lange forklaringen er `title` og står i lenkas aria-label.
  Minst 9 px skrift (lukene er små på en mobil på tvers).
- **Engelske lukebilder (økt 26)** — der det norske bildet har navnet på seg (luke 4, 5, 6) finnes `luke<N>-en.webp`
  (`en.thumb` i `doors.js`, helper `pic(d)`, i `ASSETS` i rot-`sw.js`). Laget fra ekte frames med
  `node kalender/tools/cdp_shot.js <url> <ut.webp> [js|@fil.js] [ventetid] [b] [h]`: hodeløs Edge over
  DevTools-protokollen (Node 22+, ingen Playwright/PIL), 800×600 CSS-px med skala 2, nettleseren skalerer ned og
  koder 560×420 webp selv. Oppskriftene står øverst i skriptet; `thumb_luke5.js` (aurora-kameraet i view-scenen med
  en V-stil-hopper rett foran og navnet i samme stil som det norske bildet, følger `?lang=`) og `thumb_luke6.js`
  (tittelskjermen uten knapper og tekstlinjer). Luke 1–3 har ikke navnet i bildet og bruker samme bilde på begge språk.

## Åpne en luke
I `kalender/doors.js`, f.eks. luke 3:
`{ n: 3, status: 'open', href: 'luke3/', title: '…', subtitle: '…', color: '#1f6e4b', thumb: 'kalender/img/luke3.webp' }`,
legg bildet i `kalender/img/` og i `ASSETS` i `sw.js`, bump `?v=` i `index.html` og `CACHE` i `sw.js`.
Engelsk: `en: { title, subtitle }` (+ `thumb` hvis bildet har navnet på seg), og `net: true` hvis luka kan spilles på
nett. Spillets eget navn på engelsk settes i lukas `js/ui.js` (`LOGO`).

## Service workers
- `/sw.js` (cache `kalender-vN`) har samme URL som den gamle fotball-SW-en i roten og erstatter den
  (skipWaiting + clients.claim). `activate` sletter bare gamle `kalender-` og de gamle `bd91-`-cachene.
- `fetch` svarer **bare** på kalenderens egne filer (rotsida, `manifest.webmanifest`, alt under `kalender/`) og gjør
  `return` for alt annet — spillmappene (`fotball/`, `nordlys/`, `luke*/`) har egne SW-er med scope `./` og egne cacher
  (`fotball-`, `nordlys-`). Nettverk først, cache etter 3 s eller offline.
- Fotball: `fotball/sw.js` med cache `fotball-v1` (rydder bare `fotball-`), manifest `start_url`/`scope` `./`.

## Push, Netlify og GitHub (fra 16.12)
- Netlify bygger og publiserer `main` på egen hånd (koblet til repoet, `netlify.toml`, ingen build command). Det skjer
  utenfor GitHub og bruker ikke GitHub Actions.
- **Ingen GitHub Actions**: Erlend så 16.12 at Actions-lagringen på kontoen var 90 % brukt (0,45 av 0,5 GB), og vil
  at push til `main` aldri skal bruke den. Sjekket samme dag via GitHubs offentlige API: Free-solo har 0 workflows,
  0 kjøringer, 0 artefakter, 0 cacher og GitHub Pages av. Lagringen brukes altså et annet sted på kontoen. Derfor:
  - ingen `.github/` (workflows, Dependabot e.l.) i noen branch, ingen GitHub Pages, ingen APK-bygg i Actions;
  - før hver push til `main`: `git ls-tree -r --name-only HEAD .github` skal være tom.
- Netlify-kvoten (nullstilles 19.12): arbeidsgrener pushes med `[skip netlify]` i første linje på siste commit;
  `main` får ferdige ting i én push der siste commit er uten `[skip netlify]`.

## Fotball i `fotball/` (økt 13)
- Flyttet med `git mv` (index, css, js, icons, manifest, sw, tools). `?v=15`, versjon 0.11.3. localStorage-nøklene
  (`bd91_*`) er uendret — samme opphav, så lagret fremgang følger med.
- Menyen har **CALENDAR** (→ `../`). Tilbakeknappen fra INSERT DISK / tittelskjermen går til kalenderen: kom man fra
  kalenderen, `history.back()` (med reserve etter 0,5 s), ellers `location.replace('../')` så tilbake ikke spretter
  inn i spillet igjen. Inne i spillet virker tilbakeknappen som før.
- Verktøyene: mappe-argumentet er `fotball` (eller utelates), nettleser-testene åpner `/fotball/index.html` og tar `PORT`.

## Tester
`python3 kalender/tools/test_kalender.py [ui|nav|sw|all] [utmappe]` — starter egen HTTPS-server på `PORT` (8102) med
selvsignert sertifikat (sidene registrerer bare SW på https):
- **ui** (1280×800, 800×1280, 915×412, 412×915 touch + 1440×900 mus): 3 luker fra config, lukket luke viser bare
  «3 Kommer snart» (ingen lenke/bilde), trykk på lukket luke = bare vrikk, første trykk = animasjon (ingen navigering),
  husket etter reload, alt får plass uten sidelengs rulling, kortene har plass til tittel/knapp, ingen konsollfeil,
  uten localStorage (minne), lydknapp.
- **nav**: kalender → luke 1 → fotball; tilbake fra INSERT DISK → kalender; meny → tilbake = tittelskjerm → tilbake =
  kalender; CALENDAR i menyen; fotball åpnet direkte → tilbake = kalender; kalender → luke 2 → NORDLYS.
- **sw**: rot-SW scope `/`, cachen har bare kalenderfiler, ingen av spillenes forespørsler besvares av rot-SW-en (sjekket
  med `response.from_service_worker` når spillenes egne SW-er er blokkert), kalenderen virker offline, fotballen gjør det
  ikke via rot-SW-en; `/fotball/` får egen SW med scope `/fotball/` og virker offline; **oppgradering**: gammel `main`
  (fotball i roten, `bd91-v14`) installeres først, så «deployes» kalenderen på samme opphav → kalenderen vises, ny SW
  tar over og sletter `bd91-`, fotballen kjører fra `/fotball/` med egen SW.

## Logg
- 2026-12-11 (økt 13, kalender): Kalenderen bygget på branch `kalender` (parallelt med NORDLYS-arbeid i `nordlys/` og
  luke 3 i `luke3/`, som ikke er rørt herfra).
  - Fotballen flyttet til `fotball/` (se over), CALENDAR i menyen, tilbakeknapp til kalenderen, egen SW-cache.
  - Kalender, bakgrunnsscene, dører med åpne-animasjon, bilder fra ekte skjermbilder, ikoner, manifest og rot-SW.
  - Tester: `test_kalender.py` ui/nav/sw alle grønne (5 skjermstørrelser, ingen konsollfeil). JS-kostnad for
    animasjonen ~1–2 ms per frame (headless rastrerer på CPU, så frametider der er pessimistiske).
    Fotball fra ny plass: `monkey.js fotball 6 40` ingen problemer, alle `qa/t_*.js` kjører, `testtools.py` ALL OK
    (en utdatert versjonssjekk i testen gjort versjonsuavhengig).
  - Kjent/videre: ytelse på ekte nettbrett ikke målt; NORDLYS' egen tilbakelenke til kalenderen lages i `nordlys/` av
    NORDLYS-økta; når luke 3 åpnes: config + bilde + `ASSETS` + bump.
- 2026-12-12 (økt 17, luke 4 åpnes): `luke4` flettet inn i `main`; luke 4 satt til `open` i `kalender/doors.js`
  («HEIMOVER» – «Julaftenskjøring fra Oslo til Trondheim», bilde `kalender/img/luke4.webp` laget av `luke4/tools/thumb.py`
  fra en ekte frame på Dovrefjell under nordlyset). Rot-SW `kalender-v4` (+ bildet i `ASSETS`), `?v=4`.
  `test_kalender.py` åpner nå alle åpne luker (ikke bare 1–3) før omlastingssjekken: 75/75 grønt.
- 2026-12-12 (økt 18, luke 5 klargjort på branch `luke5`, ikke i `main`): luke 5 satt til `open` i `kalender/doors.js`
  («FROSTLEKENE» – «Skihopp, skøyter, skiskyting og slalåm», farge `#a8761a`, bilde `kalender/img/luke5.webp` laget av
  `luke5/tools/thumb.py` fra en ekte frame: hopperen i V-stil under nordlyset med logoen). Rot-SW `kalender-v5`
  (+ bildet i `ASSETS`), `?v=5`. `test_kalender.py all`: 75/75 grønt (5 luker). Flettes inn i `main` av Erlend.
- 2026-12-14 (økt 23, FROSTLEKENE 2 og luke 6 til `main`): den gamle `luke5/` fjernet og `luke5v2/` flyttet dit
  (`/luke5/` og installerte apper virker videre). Undertittel «Skihopp, skiskyting og curling», nytt bilde
  `kalender/img/luke5.webp` fra en ekte frame (hopperen i V-stil i flyvebakken under nordlyset), rot-SW `kalender-v7`,
  `?v=7`. Se også luke 5 v2-loggen nederst.
- 2026-12-13 (økt 23, luke 6 klargjort på branch `luke6`, bygd oppå `luke5-samlet`, ikke i `main`): luke 6 satt til
  `open` i `kalender/doors.js` («NATTFRAKT» – «Rakettsleden over Trondheim», farge `#23407e`, bilde
  `kalender/img/luke6.webp` laget fra en ekte frame: sleden med en pakke i tauet over Møllenberg, logoen øverst).
  Rot-SW `kalender-v6` (+ bildet i `ASSETS`), `?v=6`. `test_kalender.py` ikke kjørt (Playwright finnes ikke på
  denne PC-en); kalenderen sjekket for hånd i nettleseren: luke 6 vises, svinger opp og lenker til `luke6/`.
- 2026-12-14 (økt 25, branch `flerspill`, navn og språk): Erlend: «endre hele spillet fra en gave av Claude til Erlend
  til En gave av Claude til <spiller> … og lager engelsk tekst og mulighet for å velge språk sammen med navn ved første
  oppstart». `kalender/lang.js` (KAL), dialogen `#who` med person-knapp, all kalendertekst i `TXT.no/en`, engelske
  undertitler i `doors.js`, se «Navn og språk» over. `?v=8`, rot-SW `kalender-v8` (`lang.js` i `ASSETS`). Lukene fikk
  hver sin kopi av `lang.js` og engelsk tekst (hjelpeagenter for luke 1, 2, 3, 5, 6 og Heimovers menyer). Sjekket i
  nettleseren: dialogen ved `?fresh=1`, forhåndsvisning av språket, engelsk etter lagring («A gift from Claude to
  Testnavn · Christmas 2026», «10 days until Christmas Eve», «TAP TO OPEN»), kompakt i 844×390 (kortet 58–333 px, ingen
  sidelengs rulling), 390×844 og 1280×800. `test_kalender.py` ikke kjørt (Playwright finnes ikke på denne PC-en).
- 2026-12-14 (økt 26, branch `flerspill`): Erlend testet nettspillet («Funket veldig bra»), men falt ut da telefonen
  byttet fra wifi til 5G. Svar: ikke fordi serveren var lokal (signaleringen går via offentlige MQTT-meglere); bytte av
  nett gir ny IP-adresse, og WebRTC-forbindelsen har ingen ICE-restart eller automatisk gjeninnkobling ennå — det samme
  skjer fra Netlify. Ønsket så: «Oversett også alle spill navnene, slik at de er mer forståelige, og merk de lukene som
  har nettspill i seg» → engelske spillnavn i kalenderen og spillene, nettmerket og engelske lukebilder, se «Navn og
  språk» over. `?v=9`, rot-SW `kalender-v9` (tre nye bilder i `ASSETS`); nordlys `?v=8`/`nordlys-v8`, luke3
  `?v=9`/`luke3-v9`, luke4 `?v=5`/`luke4-v5`, luke5 `?v=10`/`luke5-v6`, luke6 `?v=5`/`luke6-v5`. Sjekket i nettleseren:
  kalenderen på begge språk i 390×844, 844×390 og 1280×800 (alle titler får plass, merket på 3/4/6, riktige bilder),
  tittelskjermene i alle seks lukene på engelsk i begge retninger og på norsk (uendret), HUD/menyer i luke 5. Node-
  testene kjørt på nytt, alle grønne: nordlys rulestest; luke3 progress/physics/terrain/race_test (600 renn per nivå);
  luke4 track_test/sim_test; luke5 curling_test 24 (69), jump_test 80 (76), biathlon_test 80; luke6 sim_test/kapp_test.
- 2026-12-14 (økt 26 forts., branch `flerspill`): Erlend spurte hva en gjeninnkobling innebærer og sa ja til å bygge
  den i luke 3, 4 og 6 før alt går samlet til main. **Gjeninnkobling** i `net.js` (lik i luke 3, 4 og 6) og i
  NISSERENNET, HEIMOVER og KAPPFLYGING, se avsnittene under hver luke. Testsidene fikk `&drop=guest|host[&black=ms]`.
  luke3 `?v=10`/`luke3-v10`, luke4 `?v=6`/`luke4-v6`, luke6 `?v=6`/`luke6-v6`. Resultater i lukenes logger.
- 2026-12-15 (økt 26, til `main`): Erlend: «Commit til main så får vi se». Hele `flerspill` (økt 24–26: flerspill på
  nett i luke 3, 4 og 6, engelske navn, nettmerket, gjeninnkobling) spolt fram på `main` i én push; siste commit uten
  `[skip netlify]`. Wifi → 5G på ekte telefon er ikke prøvd ennå; uten TURN-relé kan noen mobilnett stoppe den
  direkte forbindelsen.
- 2026-12-15 (økt 27, branch `flerspill`): Erlend tester `main` på telefonen. Bunnteksten etter hans ordspill: «Fra
  Santa Claude til <navn> · jula 2026» / «From Santa Claude to <name> · Christmas 2026» (`gift` i `kalender.js`, den
  faste teksten i `index.html`). `?v=10`, rot-SW `kalender-v10`. Sett i nettleser: riktig tekst på begge språk, én
  linje i 375 px bredde. Luke 3 fikk bukkesprang og fargede frakker (se lukas logg). Lokalt på `flerspill`, ikke pushet.
- 2026-12-15 (økt 27 forts.): nye lukebilder for luke 5 (`luke5.webp`, `luke5-en.webp`: skiene i en åpen V, se luke 5).
  `?v=11`, rot-SW `kalender-v11`. Runde 2: lukebildene igjen (lengre ski, bredere V), `?v=12`, `kalender-v12`.
- 2026-12-15 (økt 27, push): Erlend: «Bare push til main, tester derfra». Fem runder spolt fram på `main` i én push
  (luke 3: bukkesprang og frakker; luke 4: strikk og CPU-er som kjører forbi; luke 5: skiene i en åpen V, lengre ski
  med bredere V, siktelinja i curling; kalenderen: «Fra Santa Claude til <navn>» og nye luke 5-bilder); siste commit
  uten `[skip netlify]`. Før push: `node --check` på alle endrede skript, alle `ASSETS` i de fire berørte `sw.js`
  finnes på disk, node-suitene for luke 3, 4 og 5 kjørt. Ikke prøvd på ekte enheter før push (Erlend tester fra `main`).
- 2026-12-15 (økt 28, branch `flerspill`): Erlend: lukene er «kjempegøy», tre ting i NISSERENNET skal justeres mens
  luke 7 lages. Luke 3: bukkesprang som virker, små humper bremser ikke, lengre løype med bratte partier og
  hoppbakken GRANÅSEN i starten (se lukas logg). Luke 7 lages i en egen økt i arbeidstreet `Free-solo-luke7` (branch
  `luke7`, fra `flerspill`); innholdet holdes hemmelig til den er spilt.
- 2026-12-16 (økt 28, branch `luke7`): **luke 7 åpnet**: SNØBALLKRIGEN – «Snøballkrig over Trondheim» (en: SNOWBALL WAR –
  «A snowball war over Trondheim»), farge `#1f7480`, bilder `kalender/img/luke7.webp` og `luke7-en.webp` (logoen er
  spillets navn, så det engelske har sitt eget) laget fra en ekte frame med `luke7/tools/scen_thumb.js`: logoen over
  Bakklandet, fire lag og en snøball i lufta. Ingen `net`. `?v=13`, rot-SW `kalender-v13` (+ begge bildene i `ASSETS`).
  Sett i hodeløs Edge (egen port, `luke7/tools/scen_cal.js`): luka vises, åpnes, bildet lastes (560×420), SPILL går til
  `luke7/`, KALENDER tilbake; engelsk navn og bilde med `?lang=en`. Ingen konsollfeil. `test_kalender.py` ikke kjørt
  (trenger Playwright, som ikke er installert her).
- 2026-12-16 (økt 29, branch `luke7`): luke 7 kan spilles på nett: `net: true` (PÅ NETT-pillen), `?v=14`, rot-SW
  `kalender-v14`.
- 2026-12-16 (økt 29, forts., branch `luke7`): Erlend: «Avvent litt foreløpig» (ingen push ennå). Han så at
  GitHub Actions-lagringen er 90 % brukt og vil at push til `main` ikke skal bruke den. Sjekket: Free-solo bruker ikke
  Actions (se «Push, Netlify og GitHub»). Regelen står nå i `CLAUDE.md`, under Rammer og i den nye seksjonen.
- 2026-12-17 (økt 30, push): Erlend: «Ja» etter at testkopien gikk på hjemmeserveren (LAN, port 8000, arbeidstreet
  `Free-solo-test`). NISSERENNET-rundene (`flerspill`, økt 28) og luke 7 med nettspill (`luke7`, økt 28–29) slått
  sammen i én merge og pushet til `main` i én push (spolt fram); siste commit uten `[skip netlify]`. Før push: ingen
  `.github`, `node --check` på alle endrede skript, alle `ASSETS` i rot-, luke3- og luke7-`sw.js` finnes på disk.
  Ikke prøvd på ekte enheter av Claude.
- 2026-12-17 (økt 31, branch `luke8`): Erlend: «Herlig, nok en gøy luke. Start 8 og vær ambisiøs!» **Luke 8 åpnet**:
  TROLLVAKTA – «Vokt julekakene til sola står opp» (en: TROLL WATCH – «Guard the Christmas cookies until sunrise»),
  `net: true`, farge `#4b3a8e`, bilder `kalender/img/luke8.webp` og `luke8-en.webp` (logoen er spillets navn) laget fra
  en ekte frame med `luke8/tools/scen_thumb.js`: et troll i lyset på vei mot stabburet på FESTNINGEN, logoen flyttet
  litt inn så luketallet ikke dekker den. `?v=15`, rot-SW `kalender-v15` (+ begge bildene i `ASSETS`). Sett i hodeløs
  Edge (`luke8/tools/scen_cal.js`, egen port): luka vises, åpnes, bildet lastes (560×420), SPILL går til `luke8/`,
  KALENDER tilbake; engelsk navn, bilde og PÅ NETT-tekst med `?lang=en`. Ingen konsollfeil.

---

# 🎁 Pakke 2 — NORDLYS (julepinball, branch `verksted`)

> Bakgrunn: Erlend likte håndverket i BOXING DAY '91, men å styre fotballspillere med virtuell stikke på
> nettbrett var håpløst. Pakke 2 må være touch-native, umiddelbart spillbar og ikke ligne noe han har laget.

## Hva
**NORDLYS** — et Amiga-1992-aktig flipperspill (i ånden til datidens flipperspill på Amiga, men alt er originalt:
bord, grafikk, navn og regler) med ett julebord satt til en norsk by i mørketida: nordlys over himmelen, snø,
hoppbakke, bryggerekke, pipe/hytte, slede. Pinball er perfekt for touch: venstre halvdel = venstre flipper,
høyre halvdel = høyre flipper. Fra økt 12: høyere bord med øvre flippere og moderne grafikk i full oppløsning
(GRAPHICS: MODERN), med det gamle 1992-utseendet som valg (GRAPHICS: 1992).

## Rammer
- Ligger i `nordlys/` (het `pakke2/` fram til økt 11; selvstendig: egen `index.html`, css, js, manifest, `sw.js` med scope `./`, ikoner).
- Utvikles **kun på branch `verksted`** (Netlify deployer bare `main`, så ingenting vises før avsløring).
- Vanilla HTML/CSS/JS, klassiske script-tags, ingen build. Lagring med prefiks `pb92_` (+ minne-fallback).
- Kjør lokalt: `python3 -m http.server 8092` i repo-roten → `http://localhost:8092/nordlys/`
  (testverktøyene leser `NORDLYS_PORT`, standard 8092).
- Fra økt 13: tittelmenyen har **CALENDAR** (→ `../`, adventskalenderen i roten), og Android-tilbake på tittelskjermen
  går dit i stedet for å forlate siden (`location.replace('../')`).

## Arkitektur (`nordlys/js/`)
- `core.js` — namespace `G`, utils, store, innstillinger (`graphics: 'modern'|'1992'`), skjermlayout, scener, løkke.
  UI tegnes i «virtuelle piksler» (`G.W`×`G.H`, heltallsskala som før). **MODERN:** lerretet har `G.k` lerretspiksler
  per virtuell piksel (= enhetsoppløsning, maks ~4,7 Mpx), bordet tegnes glatt med `G.zoom` virtuelle px per bordenhet
  (stående: hele bredden; liggende: ~470 enheter høyde, aldri kule < ~10 css-px). **1992:** én lerretspiksel per
  virtuell piksel, CSS-skalert med `image-rendering: pixelated`, bordet i zoom 1. **Adaptiv kvalitet:** `G.watchPerf`
  måler ekte frame-intervaller i spillet; snitt > 20,5 ms i to vinduer à 120 frames → `G.quality++` (lavere `G.k`).
- `font.js` — 5x7- og 3x5-pikselfont (glyf-cache).
- `pix.js` — liten rasterizer (brukes nå bare av DMD-en i 1992-modus og fonten).
- `table.js` — borddata 256×880 (se «Bordet»). Vegger, stolper, bumpere, slynger, droppmål, stand-ups, rollovers,
  enveisporter, triggere (inkl. `boost`), spinnere (`spinners`), kickback, pipe (saucer/VUK), lås, 4 flippere (`group` 0/1,
  egne `rest`/`up`/`e`), plunger, snøball (captive), sledeleke, ramper: hopp (`ramp`), bro (`bridge`), VUK (`vuk`),
  **trikk** (`tram`: tilløp, løp, helix, kobling inn på hoppbakkens wire), **reinsdyrsleden** (`sleigh`: hjem, stasjon,
  leveringsrute, returrute). `proj` = dybdeprojeksjon (høyde z tegnes `z·0,5` høyere og litt større, skyggen faller
  ned til høyre), `rz` = høydeprofil langs hver skinne (felles for fysikk og grafikk).
- `physics.js` — **tidsskala `PHYS.timeScale` = 0,9** (fra økt 13: hele bordet går 10 % saktere; `Game.stepPhysics` mater
  `dt·0,9` inn i verdenen, så kule, flippere, kickere, ramper og leker beholder geometri og tuning, mens spilltimere —
  ball save, modustid, DMD, kombo — går i sanntid). Fast 480 Hz-steg + adaptive mikrosteg, kapsel/sirkel-kollisjon, Coulomb-friksjon, flippere med
  kontaktpunkthastighet (per flipper: vinkler og gummidemping `e`; øvre flippere `e` 0,1 så kula ruller på dem),
  aktive bumpere/slynger, anti-tunnel, sensorer, **generiske skinner** (hopp: tilløp → svev → wire; bro: tilløp → løp,
  kan rulle tilbake; VUK: konstant fart), **lås** (fanger, `keepLock` = virtuell lås, `ejectLock`), **broens avleder**
  (`divert` → rett inn i katedralen), **snøball** (kule på skinne, impuls med effektiv masse langs aksen),
  **sledeleke** (kinematisk kapsel som glir fram og tilbake, kollisjon med flatehastighet), **reinsdyrboost** i sløyfa,
  **trikk** (`stepTram`: tilløp med retardasjon/rull tilbake, løp mot `vRun`, `tramTop` på stasjonen, `helix` per runde,
  over på hoppbakkens wire), **reinsdyrsleden** (`sl`: home → toStation → ready → carry → back, `boardSleigh`,
  `dropFromSleigh` ned i pipa), `b.lvl` = hvilket lag over bordet kula tegnes i (1 wire/bro, 2 trikk, 3 svev/slede).
- `rules.js` — regler (headless): moduser, lås-multiball, NORDLYS-finale, kombo, skill shots, ekstrakule, ball save,
  tilt, bonus, stuck-redning, R-E-N/trikk/slede/levering, lagring v3 (`SAVE_V`), `Bot` (styrer begge flippergrupper).
- `art.js` — **prosedyrisk vektormaling** i bordenheter med Canvas 2D, bygget for gjeldende skala (bygges på nytt ved
  endring): `Layer` = hele spillebrettet i horisontale striper (≤ 1024 px høye, trygt under GPU-teksturgrenser) med
  himmel, fjell, Granåsen, Tyholt-tårnet, katedralen, Nidelva med bryggerekke, hoppbakken med tilløp, klokkestativ,
  hytta med pipe, juletre, MØRKETID-plakat, fotballspiller, slynger (gjennomskinnelig plast), kromskinner, gummistolper,
  innsatser (av) og myke skygger. «Over kula»-sprites i to høyder: `over` (bro, wireformer, forkle) og `over2`
  (trikkeviadukten med svillene, sidebjelker, søyler ned til brettet, kontaktledningsmaster, portal «GRÅKALLBANEN»,
  stasjon og helixen rundt Tyholt-tårnet, tegnet nedenfra og opp så øvre ring går over nedre). Alle ramper tegnes nå
  løftet etter høydeprofilen med skygge som faller etter høyden. Sprites for alt som beveger seg eller lyser (kule med
  refleks + kontaktskygge, flippere, bumpere, gaver, klokker, R-E-N-mål, sledeleke, reinsdyrspann i to løpebilder med
  Rudolf, nisse og slede-front, flasher-kupler, glød-sprites).
  Etiketter med systemfont (Roboto Condensed på Android), eller pikselfont i 1992-modus.
- `render.js` — dybde i lag: kuler på brettet → `over` → kuler på lag 1 → `over2` → kuler på trikken → reinsdyrsleden
  (skygge langt nede, glitterspor, kula i sleden, Rudolfs nese) → kuler i svev. Kamera (zoom, følger laveste kule, holder hele «byen» med de øvre flipperne i bildet når kula er der,
  flipperne nede ellers), tegning av scenen, lamper (+ additiv glød), flashere som lyser opp brettet, partikler
  (gnister, konfetti, fyrverkeri, snøsprut), nordlys (rendres i et lite lerret per frame og strekkes over himmelen),
  snøfall, bakglass-maleri. **1992:** scenen tegnes i ett-til-ett-oppløsning i et lite lerret, reduseres til en fast
  palett med ordnet (Bayer) dithering via 15-bits oppslagstabell, og blittes skarpt.
- `dmd.js` / `shows.js` — 96x24 punktmatrise: i MODERN runde, glødende prikker i enhetsoppløsning (bare prikker som
  endres rastreres, med billig bloom), i 1992 som før. Nye show: bro, lås, modusstart/-fremdrift/-fullført, finale,
  aurora-jackpot, super-jackpot.
- `audio.js` / `music.js` — som før + nye effekter (klokke, boost, bro, VUK, lås, snøball, slede, kombo, modusstart).
- `input.js` — uendret. `scenes.js` — menyer (moderne knapper i MODERN), HUD (bokstaver/moduser/lås i sidepanelet,
  modus-nedtelling), innstillinger med **GRAPHICS: MODERN / 1992**, ny HOW TO PLAY. `main.js` — oppstart.

## Kontroller
- **Touch:** venstre halvdel = venstre flippere, høyre halvdel = høyre flippere (multitouch). **De øvre flipperne
  følger flipperen nede på samme side** (samme knapp/tast/pad). Kula i utskytningsrenna: hold hvor som helst = trekk
  stempelet (kraftmåler), slipp = skyt. Rask sveip oppover = nudge. Risting = nudge (kan slås av). Pause oppe til høyre.
- **Tastatur:** Z / venstre Shift / ← og M / høyre Shift / → = flippere; Space/Enter/↓ = stempel; X/↑ = nudge; P/Esc = pause.
- **Gamepad:** LB/LT og RB/RT = flippere, A = stempel, B/Y = nudge, Start = pause.

## Bordet og reglene (fra økt 12)
Bordet er 256×880 (før 640). Den gamle nedre delen er flyttet 240 ned uendret (så flipperskuddene beholdt tuningen),
og et nytt **øvre spillefelt — byen** er satt inn mellom himmelen og hovedskuddene:
- **Øverst (himmel):** J-U-L-baner (bonus-X, lane change, skill shot) og tre bumpere. Nordlys, måne, Granåsen og Tyholt.
- **Byen (y 172–412):** øvre venstre flipper med egen bane (fra toppen, fra broen og fra en full utskyting), øvre høyre
  flipper med egen bane (fra sløyfa, fra pipas VUK og fra en myk utskyting), **Nidarosdomen** med låsehullet innerst i
  vestportalen (øvre høyre flippers skudd), **snøballen** (captive ball; øvre venstre flippers skudd), **sleden** (en leke
  som glir fram og tilbake under bumperne), Nidelva med bryggerekka.
- **Hovedskudd:** **sledesløyfa** (venstre orbit med spinner og reinsdyrboost, går rundt toppen og ned til øvre høyre
  flipper), **hoppbakken** HS140 (tilløp → svev over byen → wire ned til høyre innlane, hopplengde i meter),
  **klokkene** (3 stand-ups, tenner låsen), **Bybrua** med Lykkens portal (plastrampe over byen til øvre venstre
  flipper; avleder inn i katedralen når låsen er tent), **pipa** (VUK opp til øvre høyre flipper), **gavene** (3 droppmål).
- **Moduser** (4, tidsbegrenset): 3 gaver tenner en modus → skyt pipa. GAVEJAKT/PRESENT HUNT (finn den blinkende),
  SLEDETUR/SLEIGH RIDE (sløyfe, ramper og sleden, kjede innen 5 s gir mer), GRANÅSEN (hopp), PIPEJAKT/CHIMNEY RUSH
  (pipa og katedralen). NORMAL 3–4 skudd på 40–45 s, EASY 2–3 på 60 s. Mislykket modus kan tas igjen senere.
- **MIDNIGHT MULTIBALL:** 3 klokker (eller 3 snøballer) tenner låsen → lås 2 kuler (bro eller katedral) → 3 kuler.
  Jackpot på hoppbakken og broen (500k, +100k), begge tatt → SUPER JACKPOT i katedralen.
- **N-O-R-D-L-Y-S** på treet: hver fullførte modus (EASY: spilt) og hver multiball-bragd første gang (start, jackpot,
  super) tenner neste bokstav. Alle 7 → **NORDLYS-finalen** i pipa: 4 kuler, lang ball save, alle 6 hovedskudd er
  AURORA JACKPOT (1M, +250k), alle 6 = SUPER AURORA (10M) og ny runde; etterpå starter syklusen på nytt.
- **Kombo:** hovedskudd innen 4,5 s etter hverandre. **Skill shots:** blinkende J-U-L-bane (75k) eller **super skill**:
  myk utskyting til øvre høyre flipper og rett i katedralen innen 6 s (250k). **Ekstrakule:** 3 leverte gaver eller
  5 snøballer tenner den i sløyfa. Kickback, tilt, ball save og «neste mål» på DMD-en som før.
- **Lagring v2** (`pb92_save` med `v: 2`): gamle lagringer (v1) ignoreres (START GAME), ødelagte felter klemmes til
  gyldige verdier. En pågående modus/multiball lagres ikke; tent modus, låste kuler, bokstaver og moduser huskes.

### Nytt i økt 13 — ting som går over bordet
- **GRÅKALLBANEN** (trikken): ny hovedskudd i midtfila mellom hoppbakken og klokkene (x 80–102, spinner + portal).
  Kula klatrer på en viadukt med skinner, sviller og kontaktledningsmaster **over byen og over Bybrua** (X-kryss),
  til stasjonen ved **Tyholt-tårnet**, spiraler ned en **helix** rundt tårnet og fortsetter på hoppbakkens wire ned til
  høyre innlane. Mest venstre flippers skudd (vugge 36 ms). Svakt skudd ruller tilbake.
- **Holdeplasser**: hver tur = neste stopp (ST.OLAV → MUNKVOLL → LIAN, innsatser i fila); LIAN = «END OF THE LINE»
  (+100k) og **tenner sleden**. Tre trikketurer i modus TRAM RUN.
- **R-E-N** (reinsdyr): tre stand-ups på et rødt reinsdyrfjøs på høyre side av byen — øvre venstre flippers lange skudd
  (vugge 108 ms / levende 36 ms). R-E-N tenner også **sleden**.
- **Reinsdyrsleden**: står parkert foran den store månen; når den er tent flyr den til trikkestasjonen og venter. Neste
  trikketur stiger på: sleden (Rudolf foran, nissen bak, kula i sleden) letter, svinger foran månen, flyr over himmelen,
  katedralen og byen og slipper kula **ned i pipa** = **SANTA'S DELIVERY** (150k + 50k per levering), første levering
  per runde tenner en NORDLYS-bokstav, og presangen tenner neste modus så pipa starter den med en gang. Tom slede flyr
  hjem til månen. Opptatt pipe → kula slippes på hyttetaket.
- **Femte modus TRAM RUN** (3 trikketurer, EASY 2). Trikken er med i SLEIGH RIDE og PRESENT HUNT (også R-E-N).
- **Midnight multiball**: tre jackpoter (hopp, bro, **trikk**); to av dem tenner super jackpot i katedralen, super tenner alle tre igjen.
- **NORDLYS-finalen**: sju aurora-skudd (ett per bokstav) — trikken er det sjuende.
- Kombo-vindu 5 s (før 4,5) siden bordet går 10 % saktere. Neste-mål på DMD-en: «SLEIGH WAITS: RIDE THE TRAM»,
  «R-E-N: N MORE REINDEER», «TRAM TO LIAN LIGHTS SLEIGH» m.fl.; piler blinker (oransje trikk, rød R-E-N).
- **Lagring v3** (`v: 3`): fem moduser, R-E-N, holdeplass, slede, leveringer. Lagringer fra v0.4 (v2) og eldre forkastes
  (tittelen viser START GAME).
- Månen er større, Tyholt-tårnet står nå inne i helixen.

## Påskeegg / nikk (diskré)
- MØRKETID IMPERIAL STOUT-plakat (11 %, JUL) på murveggen, med et glass.
- Tømmerhytta med pipe, krans og skiltet JULELANDSBY (Julelandsby-nikk) — pipa er VUK-hullet.
- Liten fotballspiller i rød drakt med et snømål (BOXING DAY '91-nikk).
- Trondheim: Granåsen (HS140), Nidarosdomen (låsen), Gamle Bybro med Lykkens portal, Bakklandet-bryggene langs Nidelva,
  Tyholt-tårnet på åsen, Gråkallbanen med holdeplassene St. Olav, Munkvoll og Lian.
- Standard-highscore har ERL på 5. plass.

## Verktøy (`nordlys/tools/`)
- `node nordlys/tools/phystest.js [antall]` — tilfeldige kuler (alle 4 flippere i tilfeldige mønstre, lås/pipe tømmes),
  maks-fart-skudd mot alle vegger/stolper/flippere/snøball/slede/lås, invarianter (ute av bordet, inne i blokker,
  kryssing av vegger, inne i snøballen/sleden, forbi snøballen i kanalen, NaN), stuck-redning, skuddkart.
- `node nordlys/tools/soak.js [spill] [ferdighet] [normal|easy]` — bot spiller hele spill: kulelevetid, alle skudd,
  moduser, multiball, bokstaver per spill.
- `node nordlys/tools/windows.js [L,R,UL,UR]` — skuddvinduer i **ekte** ms (bordtid / 0,9) for alle fire flippere.
- `node nordlys/tools/rulestest.js` — tvinger alle regelveier (moduser → bokstaver, klokker → lås → multiball →
  jackpot → super → finale, kombo, skill shots, ekstrakule, EASY, lagring v2, gammel v1-lagring, ødelagt lagring).
- `python3 nordlys/tools/browser_test.py [mappe] [oppsett,...]` — Playwright (fra økt 13 også: bordklokke 0,9, R-E-N →
  slede venter → trikketur → levering i pipa → modus, v2-lagring forkastes, CALENDAR og tilbake på tittel → `../`): 1280×800 (PC + touch DPR 2), 800×1280, 915×412,
  412×915: start, stempel, alle fire flippere (CDP-multitouch, slipp én finger → begge på den siden faller), sveip,
  pause/tilbake, innstillinger med GRAPHICS-bryter (lerretsstørrelse sjekkes), reload → CONTINUE, gammel lagring
  ignoreres, tvungen modus / lås-multiball / finale, full flyt til initialer → PLAY AGAIN, konsollfeil, frametid.
- `python3 nordlys/tools/perf.py [struping] [modern|1992] [adaptiv 0/1]` — frametid med CPU-struping via CDP
  (`NORDLYS_PATH` velger side, f.eks. en gammel kopi for sammenligning).
- `tools/shots.js`, `tools/trace.js` + `tools/plot.py` (flere spor i samme bilde) — skuddkart og baner til PNG.

## Logg
- 2026-12-10 (økt 10): **Pakke 2 påbegynt og spillbar** på branch `verksted` (`pakke2/`).
  - Hele kjeden på plass: fysikk, regler, pikselkunst, DMD, lyd/musikk, touch/tastatur/gamepad, menyer,
    highscore med initialer, PWA-skall (manifest, SW med scope `./`, ikoner), versjon 0.2.0 / `pb92-v2`.
  - Fysikk-tuning med verktøy: flipperslag akselererer (~0,06 s, maks 34 rad/s), grep (friksjon 0,5) bare mens
    flipperen slår gir spredning fra egen side (~-25°) til kryss (~+45°) avhengig av timing; levende fangst
    37/40 i vugge, post pass mulig (kort tapp ~0,2 s etter slipp). Topp med flatt tak så utskutt kule faller
    i J/U/L etter styrke (skill shot), utvidet rampemunning med trakt, større saucer-fangst.
  - Fjernet tre steder der kula ble liggende (flatt rampetak, port/vegg-hjørne, stolpe på hyttetaket) og en
    V-felle mellom trakt og orbitstolpe — funnet med bot + stuck-logger.
  - Tester: `phystest.js 3000` → 3000 tilfeldige kuler (228 sim-min), 0 rømninger, 0 brudd på invarianter,
    1358 skudd i 1750 px/s → 0 tunnelering, stuck-redning 20/20 (dytt) + 10/10 (flytt). Soak 30 spill (bot):
    snitt kulelevetid 76 s, 6,7 hopp, 3,1 saucer, 1,0 orbit, 0,57 multiball og 1,3 jackpot per spill,
    0 stuck. EASY: 104 s, 0,9 multiball. Nettleser (5 oppsett): alle sjekker grønne, ingen konsollfeil,
    ~1,1–1,4 ms per frame (p95 ≤ 2,6 ms). Lyd rendret offline: musikk topp ~0,3, SFX panorert etter x.
  - Kjent/videre: skuddvinduer for rampe/saucer/orbit er smale (~8–13 ms fra vugge) — vurder større mål eller
    roligere rulling på flipperen etter Erlends første spilling; flere moduser (slede-jakt, gavekappløp),
    flere animasjoner (røyk fra piper), egen høyre orbit/øvre flipper, bedre «under rampa»-visning.

- 2026-12-10 (økt 11): **Klar for første prøvespilling** — «noe som lett kan plukkes opp».
  - Mappa heter nå `nordlys/` (git mv); versjon 0.3.0, `?v=3`, SW-cache `nordlys-v3` (rydder gamle `pb92-`/`nordlys-`).
  - Skuddvinduer (ny `tools/windows.js`, timing i 2,5 ms-steg, fra vugge / levende fra inlane):
    rampe 78 ms (R) / 38 ms (L) fra vugge, 20 ms levende; orbit 30 ms (R, både vugge og levende); saucer 23 ms (L) /
    20 ms (R) fra vugge; gaver 98 ms (L) / 30 ms (R). Før: rampe 13, orbit 8–13, saucer 5–8, gaver 33.
    Svake skudd (< 500 px/s) fra vugge 39 % → 3 %.
  - Hvordan: minimumsfart 800 px/s når kula forlater en slående flipper (retning beholdes, ingen «dribbler» ved
    pivoten), litt gummidemping på en hvilende flipper (kula ruller roligere → bredere timing), tyngde 620 → 540,
    hoppbakken er nå massiv fra orbitveggen til rampa (ingen kule kan gjemme seg under tilløpet — erstatter silhuett),
    rampemunning med lomme, bredere orbit-løp (x 8–34) som krediteres når kula passerer enveisporten,
    K-målet flyttet til bakkesida, saucer-fangst 13,5 px med en liten leppe, gavene flyttet 15 px ned.
  - Lydmiks: musikk standard 5/10, musikkbuss ×0,6, effekter ×4,4 → musikk topp ~0,14 (RMS ~-30 dBFS) under
    flipper/bumper ~0,18; bjeller/hi-hat flyttet ned i frekvens og dempet (HF-andel bjeller 33 % → 27 %).
    Lydprøver i innstillinger virker også når de åpnes fra pausen.
  - Tester: phystest 3000 kuler (231 sim-min) 0 rømninger/brudd, 1273 maks-fart-skudd 0 tunnelering, stuck-redning OK;
    soak 30 spill NORMAL: 69 s kulelevetid, 6,8 hopp, 6,9 orbit, 3,6 pipe, 0,8 multiball per spill, 0 stuck;
    EASY 20 spill tilsvarende. Nettleser (5 oppsett): trykk-hvor-som-helst-start, stempel, multitouch, sveip,
    pause + MUSIC-bryter + innstillinger fra pause, **reload → CONTINUE** med samme poeng/kule, multiball,
    full flyt til initialer → PLAY AGAIN, lav score hopper over initialer, lagring slettes ved game over.
    Ingen konsollfeil, ~1,1–1,4 ms per frame.
  - Merget til `main` (fotballspillet i roten er uendret); spillet ligger på `<netlify>/nordlys/`.

- 2026-12-11 (økt 12): **Større bord, øvre flippere og moderne grafikk** — Erlend spilte første versjon og likte den
  («flashbacks to Pinball Dreams») og ønsket «more modern graphics and resolution, … more elements and flippers further up».
  - **Bordet** 256×880 (1,375× høyere): nytt øvre spillefelt «byen» med **øvre venstre og øvre høyre flipper** (følger
    flipperen nede på samme side), Nidarosdomen med **lås**, **snøballen** (captive ball), **sleden** (bevegelig leke),
    **Bybrua** (andre rampe, med avleder inn i katedralen), **sledesløyfa** rundt toppen (spinner + reinsdyrboost) og
    **pipa** som VUK opp til øvre høyre flipper. Full utskyting faller nå ned i øvre venstre bane (før: ingenting),
    myk utskyting gir øvre høyre flipper (super skill shot).
  - **Regler**: 4 moduser (gaver → pipa), MIDNIGHT MULTIBALL (klokker → 2 låser) med jackpot + super jackpot,
    N-O-R-D-L-Y-S = moduser + multiball-bragder → **NORDLYS-finalen**, kombo, to skill shots, ekstrakule via gaver
    eller snøball, alltid synlig neste mål. Lagring v2; gammel lagring ignoreres.
  - **Grafikk**: alt males prosedyrisk i vektor ved enhetsoppløsning (striper ≤ 1024 px, pikselnøyaktige blit-er),
    myke skygger, kromskinner, gjennomskinnelig plast, glødende innsatser, flashere som lyser opp brettet, glanset kule
    med kontaktskygge og bevegelsesspor, nordlys som bølger, gnister/konfetti/fyrverkeri, rund glødende DMD.
    **GRAPHICS: 1992** (innstillinger) tegner samme scene i 1:1 og reduserer til fast palett med Bayer-dithering.
    Kamera: stående viser hele bredden (nettbrett ~360 enheter høyde, mobil ~510), liggende ~470 (mobil ~355);
    hele byen med de øvre flipperne holdes i bildet når kula er der oppe.
  - **Skuddvinduer** (ms, vugge / levende): HOPP 78 (R) 38 (L) / 20 (R); BRO 98 (R) 58 (L) / 10 (L); SLØYFE 38 (R) / 50 (R);
    PIPE 23 (L) 20 (R) / 20 (L); LÅS fra øvre høyre 45 / 53; SNØBALL fra øvre venstre 15 / 33; sleden 253 / 28.
    Sløyfa ga 5 ms før reinsdyrboosten (lengre bane), øvre flippere fikk lav gummirestitusjon (0,1) så kula ruller på
    dem i stedet for å sprette av (levende LÅS 3 → 53 ms).
  - **Tester**: phystest 3000 kuler (244 sim-min) 0 rømninger/brudd, 1570 maks-fart-skudd 0 tunnelering, stuck-redning OK;
    soak 30 spill NORMAL: 79 s kulelevetid, 0 rømninger, 0 stuck-flytt, 0 anti-tunnel, 0 NaN, 0,5 multiball og ~1 jackpot
    per spill; EASY 20 spill: 103 s, 1,1 multiball. `rulestest.js`: alle regelveier grønne. Nettleser (5 oppsett):
    alt grønt (4 flippere multitouch, GRAPHICS-bryter, reload → CONTINUE, gammel lagring, tvungen modus/multiball/finale,
    full flyt), ingen konsollfeil. Frametid (headless Chrome rastrer lerretet på CPU, så intervallene er pessimistiske):
    JS ~0,5–1 ms per frame uten struping, p50 1–1,8 ms / p95 ~13 ms med 4× CPU-struping; 1992-modus 60 fps også med 4×
    struping (6–9 ms JS inkl. palettreduksjon). Adaptiv kvalitet senker oppløsningen etter ~4 s med trege frames.
  - Versjon 0.4.0, `?v=4`, SW-cache `nordlys-v4`.
  - Kjent/videre: magnet er ikke laget (sleden er leken); boten sikter ikke, så modusfullføring i soak er lav (0,2/spill) —
    se om modusmålene føles riktige når Erlend spiller; snøball fra vugge (øvre venstre) bare 15 ms; ytelse på ekte
    nettbrett er ikke målt (bare headless); bakglasset i liggende modus kunne fått mer animasjon.

- 2026-12-11 (økt 13): **Ting som går over bordet, og 10 % saktere kule** — Erlend spilte v0.4 («this was fun!») og ba om
  «even more elements and things that go over the table, and slow the ball down by 10%».
  - **Saktere**: `PHYS.timeScale = 0,9` — hele bordet (kule, flippere, slynger, bumpere, ramper, leker, sleden) går i
    90 % tempo, så alle skudd har samme geometri og tuning; spilltimere går i sanntid. Skuddvinduene ble ~11 % større
    (ekte ms): HOPP R 78→86, L 38→42, levende 20→22; BRO R 98→108, L 58→64, levende 10→11; SLØYFE 38→42 / 50→56;
    PIPE 23→25 (L), 20→22 (R) / 20→22; LÅS (øvre høyre) 45→50 / 53→58; SNØBALL (øvre venstre) 15→17 / 33→36.
  - **Nytt** (se «Nytt i økt 13» over): GRÅKALLBANEN (trikkeviadukt over byen og over Bybrua, helix rundt Tyholt-tårnet,
    inn på hoppbakkens wire), holdeplasser ST.OLAV/MUNKVOLL/LIAN, R-E-N-mål på et reinsdyrfjøs (øvre venstre flipper),
    reinsdyrsleden som venter på stasjonen og flyr kula over byen ned i pipa (SANTA'S DELIVERY), femte modus TRAM RUN,
    trikkejackpot, sju aurora-skudd, spinner i trikkefila, kombo-vindu 5 s. Bordet er ikke gjort høyere.
  - **Dybde**: alle ramper tegnes nå løftet etter høydeprofilen (`TABLE.proj`, `TABLE.rz`), skygger faller etter høyden,
    og over-bordet-ting tegnes i lag (wire/bro → trikk → slede → svev), så kuler på brettet går under viadukten og
    skyggen av en kule på trikken faller på broa under.
  - **Skuddvinduer, nye skudd**: TRAM fra venstre vugge 36 ms (levende 11 ms); fra høyre bare 8 / 6 ms (høyre flipper
    sveiper fort over fila — trikken er venstre flippers skudd, slik hoppbakken er høyres). R-E-N fra øvre venstre
    vugge 108 ms / levende 36 ms. Fila ble 3 enheter bredere ved å korte inn klokkeblokka (klokkene 100/86 → 97/81 ms).
  - **Tester**: phystest 3000 kuler (263 sim-min) 0 rømninger/brudd, 1731 maks-fart-skudd 0 tunnelering, stuck-redning OK;
    soak 40 spill NORMAL: 85,7 s kulelevetid, 0 rømninger/stuck-flytt/NaN/anti-tunnel, per spill 3,5 trikketurer,
    0,65 leveringer, 0,42 multiball, 1,1 jackpot; EASY 20 spill: 122 s, 1,35 multiball, 1,25 leveringer, 0,15 finaler.
    `rulestest.js` 68 sjekker grønne (fem moduser, tre jackpoter, sju aurora-skudd, R-E-N/LIAN → slede → levering
    gjennom fysikken, lagring v3, v2 og v1 forkastes). Nettleser (5 oppsett): alt grønt, ingen konsollfeil.
  - **Ytelse-funn**: med viadukten la Chrome inn en synkron canvas-flush midt i hver frame (én tegning per frame tok
    45–63 ms med 4× struping) — budsjettet for bildebytes per frame ble sprengt av 1024 px høye bakgrunnsstriper.
    Stripene er nå 512 px: frame-JS med 4× struping p50 1,5–4,8 ms, p95 19–25 ms (v0.4 i samme miljø: p95 15–37 ms);
    frame-intervallene er uendret mot v0.4 (headless rastrer på CPU). Ekte nettbrett er fortsatt ikke målt.
  - Versjon 0.5.0, `?v=5`, SW-cache `nordlys-v5`. Verktøy: `NORDLYS_PORT`/`NORDLYS_PATH`, `browser_test.py` kan velge
    oppsett, `windows.js` viser ekte ms.
  - Kjent/videre: magnet og vari-target er ikke laget; trikken er vanskelig fra høyre flipper; sledeturen tar ~2,5 s der
    kula er ute av spill (bevisst show); kalenderens bilde for luke 2 viser fortsatt v0.4-bordet.

---

# 🎁 Luke 3 — KJELKENATT (kjelkespill, branch `luke3`)

> Bakgrunn: Erlend ga opp fotballspillet etter 30 s (virtuell stikke på nettbrett), men elsket flipperen («flashbacks to
> Pinball Dreams»), ba om moderne grafikk i full oppløsning og ting som «lett kan plukkes opp». Luke 3 er derfor et
> spill med **én knapp**, laget for nettbrett/mobil (stående og liggende) med PC som bonus.

## Hva
**KJELKENATT** — et originalt énknappsspill i ånden til Alto's Adventure (alt eget: navn, grafikk, musikk, regler).
Nissen raser på kjelke fra Skistua/Gråkallen gjennom Bymarka mot Trondheim på julaftensnatta: rullende bakker,
hopp, kløfter, stup, hustak, frosne vann, gjerder og lyslenker å grinde på, snøhauger å sprette på, steiner og
tømmerstokker å hoppe over, gaver å samle og levere ned pipene, og av og til et snøskred bakfra.

## Rammer
- Ligger i `luke3/` (selvstendig: egen `index.html`, css, js, `manifest.webmanifest` med `scope`/`start_url` `./`,
  `sw.js` med scope `./` og cache-prefiks `luke3-`, ikoner). Ingenting importeres fra andre mapper.
- Vanilla HTML/CSS/JS, klassiske script-tags, ingen build. Lagring med prefiks `l3_` (+ minne-fallback).
- Kjør lokalt: `python3 -m http.server 8103` i repo-roten → `http://localhost:8103/luke3/`.
- Ingen bilder/samples/webfonter: alt males med Canvas 2D og spilles med WebAudio. Systemfont (Roboto på Android).
- KALENDER-knappen og Android-tilbake fra tittelskjermen går til `../`.

## Kontroller
- **Touch/mus:** trykk = hopp (fra bakken, og ~0,12 s etter at kjelken har forlatt en kant). Hold i lufta = baklengs
  salto (rotasjonen starter etter ~0,09 s, så korte trykk spinner aldri). Slipp = stopp rotasjonen. Land omtrent
  flatt: < 14° PERFECT (fartsøkning), < 34° bra, < 60° WOBBLY (mister fart), ellers velt. Når du ikke holder, retter
  nissen seg forsiktig inn mot bakken under (inntil ~86° unna, 3,2 rad/s).
- **Tastatur:** Space / ↑ / W / Enter. P/Esc = pause. **Gamepad:** A (+ Start = pause).
- Pauseknapp oppe til høyre, auto-pause når appen skjules, Android-tilbake = pause/fortsett i spillet.
- Etter velt: resultatskjerm, ett trykk hvor som helst = ny tur. Avbrutt tur lagres hvert 2. s → tittelskjermen
  viser **TAP TO CONTINUE** (+ NEW RUN), og turen fortsetter på et trygt sted med «TAP TO CONTINUE».

## Grafikk og FPS-måler (fra økt 14)
- **SETTINGS → GRAPHICS: AUTO / HIGH / MEDIUM / LOW** (trykk for å bla, lagres i `l3_settings.quality`). Trinnene
  (`G.QSTEPS` i `core.js`): HIGH = maks DPR 2 / 3,4 Mpx / bakgrunnsfliser i full oppløsning; MEDIUM = DPR 1,5 /
  2,4 Mpx / fliser ×0,8; LOW = DPR 1,2 / 1,5 Mpx / fliser ×0,65, færre snøfnugg/partikler, nordlys 15 Hz, ingen
  vignett; LOWEST (bare AUTO) = DPR 1 / 1 Mpx / ×0,55. Tab S6 (1280×800 CSS, DPR 2): HIGH 2332×1458, MEDIUM 1920×1200.
- **AUTO** starter på HIGH med mus og på MEDIUM med touch (nettbrett/mobil). Ser på ekte rAF-intervaller det siste
  sekundet, sjekker to ganger i sekundet: snitt > 18 ms med ≥ 8 % rammer > 25 ms (eller snitt > 24 ms) → ett trinn
  ned med én gang. Enkeltstående hakk teller ikke (én ramme > 150 ms ignoreres), 1,5 s karantene etter hvert bytte og
  0,8 s etter sceneskifte. Opp igjen først etter 30 s med jevne rammer, aldri over starttrinnet, og et trinn som
  sviktet innen 12 s etter et forsøk prøves ikke igjen i økten (ingen pendling). Innstillinger viser «AUTO (MEDIUM)».
- **FPS-måler:** `?fps=1` (huskes; `?fps=0` slår av) eller trykk **fem ganger på versjonsnummeret** nede til høyre i
  SETTINGS («FPS METER ON/OFF»). Viser nede til venstre: fps, p95 frametid, JS-tid per ramme, trinn (+ «auto»),
  lerretsstørrelse, oppløsning (×rs) og flisoppløsning, og siste AUTO-bytte («down LOW at 12.3 s, avg …»). Nevnt i
  rulleteksten under GRAPHICS.

## NISSERENNET 1–4 (fra økt 15)
> Erlends idé: et gammelt nettleserspill han husket (fire dyr sklir nedover, én tast hver, ingen kan gi gass, lederen
> bremses så de bak tar igjen, poeng for porter og mål). Laget som en egen modus i KJELKENATT med fire nisser og
> kjelker i ulike størrelser — eget navn, egen grafikk, egne regler/tekster.
- **Fra økt 24 er NISSERENNET hovedattraksjonen:** tittelen har fire CPU-nisser som kjører renn i bakgrunnen, en stor
  rød **NISSERENNET**-knapp midt på, og under den **PÅ NETT** og **KJELKETUR** (eller FORTSETT TUREN / NY TUR når en tur
  er lagret). Alle kjelkene hopper **50 % høyere** (`SPENST` = √1,5 på hoppfarten i `G.SLEDS`; tallene i tabellen under
  er fra før det).
- **Tittel → NISSERENNET** → oppsett → **KJØR!**. Oppsettet huskes
  (`l3_race`: hvem som er spiller/CPU, kjelker, modus, CPU-nivå); banen roterer mellom GRÅKALLEN, BYMARKA, BYÅSEN og
  BAKKLANDET (`l3_raceTrack`).
- **Oppsett:** fire kort, ett per skjermhjørne (liggende: kort i hjørnene og kontroller i midten; stående 2×2 +
  knapper nederst). Hver nisse har lue, skjerf og (fra økt 27) **frakk** i plassens farge (`coat` i `G.SEATS`,
  `COATS` i `render.js`; frakken var rød på alle, så de var vanskelige å skille). RØD (nede til venstre, tast A),
  BLÅ (nede til høyre, ↑), GRØNN (oppe til venstre, Space), GULL
  (oppe til høyre, Enter). Trykk PLAYER/CPU for å bytte, ‹ › eller trykk på nissen for å bytte kjelke. To søyler
  **BLOKK / HOPP** viser byttehandelen. **ENKELT RENN / MESTERSKAP · 4 RENN**, **CPU: LETT / MIDDELS / VANSKELIG**.
- **Kjelkene** (`G.SLEDS` i `race.js`, fra økt 16 mye tydeligere forskjeller; BLOKK = masse × lengde, HOPP = hopphøyde,
  begge regnet ut av tallene; nissen tegnes også i ulik størrelse; luftmotstanden er bare finjustert for balanse):

  | Kjelke | Masse | Lengde (blokk) | Høyde | Hoppfart (topp) | Bilde / nisse | BLOKK | HOPP |
  |---|---|---|---|---|---|---|---|
  | RATTKJELKE (størst) | 2,3 | 2,5 m | 1,6 m | 5,0 m/s (0,8 m) | ×1,7 / ×1,15 | 1,0 | 0,32 |
  | TREKJELKE | 1,45 | 1,75 m | 1,28 m | 6,6 (1,4 m) | ×1,15 / ×1 | 0,44 | 0,56 |
  | AKEBRETT | 0,95 | 1,35 m | 1,05 m | 7,6 (1,8 m) | ×0,95 / ×0,92 | 0,22 | 0,75 |
  | RUMPEBRETT (minst) | 0,55 | 0,72 m | 0,82 m | 8,8 (2,4 m) | ×0,6 / ×0,82 | 0,07 | 1,0 |
  Luftmotstand 0,97 / 0,98 / 1,0 / 1,02 (balanse).
- **Renn** (fra økt 16): 1400 m (fra økt 28, var 1100) felles løype **uten hindringer** (ingen isblokker, steiner,
  snøhauger, gjerder eller gaver): starten er **hoppbakken GRANÅSEN** (se under), så bølger, små hopp, stup, hustak,
  **bratte partier** (fra økt 28, `steep`: 40–45° i 20–30 m, minst ett per ~400 m, 2–5 per renn) og **motbakker**
  (minst én per ~250 m, ~6 per renn: tilløp, søkk, 5–10 m opp med 0,34–0,46 helning, en brattere leppe øverst og et
  bratt landingsheng bak toppen). ~77 s. Rennsnøen har egen friksjon (`MU` 0,045, fra økt 28; KJELKETUR har 0,035). Ingen kan gi gass:
  farten kommer fra bakken. **Innhentingsregel** (`CU`): lederen bremses 0,4 m/s² (+0,06 per meter foran nr. 2, maks
  12 m), de bak får 3,0 m/s² × (0,2 + avstand/12 m, maks 1); **i en motbakke** brøyter lederen (×4,5) og de bak kjører
  i sporet (×2,2), så de som kommer bakfra har mer fart inn i og opp bakken. **Ingen stopper eller ruller bakover:**
  i motbakken sparker en treg nisse seg opp i gangfart (2,6 m/s, armene ut, pumpende bevegelse, snøspruter), på flatt
  dytter den fra under 7,5 m/s. En rask nisse letter fra toppen og kan fly over en leder som kryper over kanten.
- **Hopp** (trykk; ingen salto): fra bakken rett ut fra underlaget (verken tap eller gevinst langs bakken); i en motbakke
  rett opp, og landingen holdes til det man ville hatt til fots (hopping gjør aldri en bakke billigere); like etter en
  kant/topp (0,12 s) et **sprang**: 3,5 m/s fram + 45 % av hoppet opp. Et trykk inntil 0,2 s før en kant venter på kanten.
  Lander en kjelke dypt inni en annen (skrått ned, eller bakken i en motbakke steg under den), spretter den av på toppen
  i stedet for å dytte køen gjennom hverandre; til slutt stilles de i kø forfra hvis noe fortsatt overlapper.
  Hvert hopp koster 0,3 m/s. **Landing** (fra økt 28): utenom fronten av en motbakke beholdes farten — fallet (minus
  hoppets eget) legges til farten langs bakken (|v| bevares), så de små humpene verken bremser eller gir fart (før: bare
  60 % av fallet, og bare i nedoverbakke; i rennfart letter kjelkene fra hver kul, ~360 ganger per renn, og mistet
  2–20 m/s i landinger). I fronten av en motbakke som før (der hjelper ikke et hopp). Innhentingens motbakke-ganger
  (×4,5 / ×2,2) gjelder bare i ekte motbakker (`T.climbAt`), ikke på hoppkanter. **Én fil:**
  man kan ikke kjøre gjennom en kjelke foran — man dunker borti og mister fart; tyngst dytter lettest; høyder måles fra
  bakken under hver kjelke. **Truffet bakfra** (fra økt 25, `BUMP`): den foran får hele støtet som fart, og ved et ekte
  treff (samme som `bump`-hendelsen: lukkefart > 0,6 m/s, høyst hvert 0,35 s per par) et dytt på inntil 1,5 m/s på
  toppen (fullt ved 3 m/s lukkefart, ganger 2·m_bak/(m_bak+m_foran) innenfor 0,4–1,2) — «DYTT!» og snøsprut bak den.
  **Lander man oppå en annen** (fra økt 25, `STOMP`; sentrene sammenlignes): på **fremre halvdel** et lite kick fram
  (minst 2,2 m/s raskere enn den under, den under bremses 8 %), «SPRETT!»; på **bakre halvdel** bremset til 1 m/s
  under den andre, som får 1 m/s dytt, «DUNK!». Spretten er et lavt hopp (3,2 m/s) ut fra bakken, ikke rett opp (før:
  4,5–7 m/s rett opp, og i nedoverbakke rakk den under å kjøre fra, så man ble «kastet bakover»). Glir man langs samme
  kjelke, gir nye treff innen 0,4 s ikke nytt kick/dytt. Kollisjonsboksene stemmer med tegningene (lengde ±0,1 m,
  toppen 0,85 av høyden ≈ hode/skuldre). Flyr man over noen, står det «FORBI!».
  **Bukkesprang** (fra økt 27, `VAULT`): Erlend spurte om de to største kjelkene kan hoppe over hverandre på flat
  mark. Det kunne de ikke: RATTKJELKEns hopp når 1,17 m, toppen av en annen RATTKJELKE er 1,36 m, og lange kjelker må
  flytte seg 4–5 m forbi den andre mens de er over den (målt, 0,5–4 m/s raskere og 0–4 m bak: 0 av 85 forsøk der en
  RATTKJELKE er med, 4 av 85 TREKJELKE over TREKJELKE). Nå: et hopp fra bakken med noen rett foran (halen deres høyst 0,45 + 1,1 × HOPP m fra
  nesa vår — RATTKJELKE 0,8 m, RUMPEBRETT 1,55 m —, den foran ikke på vei fra oss med mer enn 0,3 m/s, ingen av dem i
  en motbakke) tar sats på ryggen dens: høyt nok til å gå 0,3 m over toppen dens (de små hopper høyere uansett), og
  nok fart framover til å lande 0,5 m foran nesa (i nedoverbakke regnet med at den under får fart av bakken mens
  hopperen svever). Farten i buen er lånt: ved landing har hopperen det den hadde (minus hoppets 0,3 m/s), men minst
  0,6 m/s mer enn den under, som trykkes ned (−0,6 m/s, dukker). De to dunker ikke borti hverandre mens hopperen er i
  lufta. «BUKK!» / «LEAPFROG!» over hopperen (ingen «FORBI!» oppå), snøsprut fra den under. CPU-nissene trykker når
  avstanden vil være inne i vinduet (reaksjonstid og støy etter nivå). Hendelse `vault`; `vO`/`vS` på rytteren ligger
  sist i øyeblikksbildet (en eldre kopi overser dem).
  **Fra økt 28** (Erlend: «nesten umulig å hoppe over en foran … er man på 2. og har litt bedre fart enn 1., så kommer
  man forbi om man hopper over, med mindre 1. blokkerer»): vinduet var for trangt — den som tok igjen, dunket borti
  først (DYTT skjøv den foran unna), og et vanlig hopp landet på ryggen (DUNK). Nå: halen deres høyst
  1,5 + 2,4 × HOPP + 0,35 × lukkefart m fra nesa (RATTKJELKE ~2,3 m, RUMPEBRETT ~3,9 m, mer med fart), den foran ikke
  på vei fra oss med mer enn 0,6 m/s, høyst 0,4 m over bakken, ingen av dem i fronten av en motbakke. Farten framover
  regnes på **den faktiske bakken** foran (`vaultVx`: buen og den andre simuleres fram til nedslaget, minste fart som
  lander 0,5 m foran nesa; før antok den at helningen fortsatte, og der bakken rundet av kom hopperen ned på ryggen).
  **BLOKK**: den som blir hoppet over kan hoppe innen 0,35 s (`VAULT.block`) og stoppe bukkespranget: hopperen
  bremses til 0,3 m/s under den andre og havner bak, «BLOKK!» / «BLOCKED!» over den som blokkerte (hendelse `block`,
  tellere `blocked`/`blocks`). CPU-ene blokkerer med 12 / 25 / 40 % sjanse (LETT/MIDDELS/VANSKELIG), og må rekke det
  med reaksjonstiden. Målt (fra CPU-renn, et trykk tett bak noen på åpen mark): 24 % kom forbi før, 59 % nå; 0–2 m bak
  og raskere: 85–96 % (før 31–78 %).
- **Hoppbakken GRANÅSEN** (fra økt 28, `HILL` i `race.js`, tegnet i `render.js`): Erlend: «lag starten om til en
  hoppbakke (granåsen)». Nissene står i kø på startbenken (0,16) under en lysende **GRANÅSEN**-portal, kjører ned et
  unnarenn (0,62 i 55 m) på et stålstillas (opptil 10 m over den naturlige lia, 0,42), runder ut på hoppkanten (0,19)
  og flyr ut over et 2,4 m trinn til kulen og et langt landingsheng (0,74, ~90 m langs bakken). **Hopplengden** måles som
  i hopp: langs bakken fra kanten (hendelse `hill`, `hillD`), pop-up «52 m» (fra K-punktet «54 m!» med stjerner), og
  står på resultatlista («HOPP 52 m»). Rides kanten bare: ~30–32 m; trykk på kanten: ~50–51 m (alle kjelker). CPU-ene
  trykker der nesten alltid. Avstandstavler 20–80 m, rød **K 50**, lysmaster med lyskjegler, dommertårn, grantrær i lia,
  sidevegg med lamper langs unnarennet. Bare bilder i hurtiglager og firkanter per bilde.
- **Poeng:** 4 julestjerneporter (1 poeng til den første gjennom), mål 3 poeng til vinneren; rennet avsluttes 6 s etter
  første i mål. Pop-ups over nissen, nyhetslinje («PORT 2 · GULL»), poeng i hjørnene, stjernene på framdriftslinja får
  eierens farge. Mesterskap: 4 renn, poeng summeres (Σ), lederen starter bakerst i neste renn, pall med fyrverkeri.
  Ett trykk: neste renn / pallen / nytt renn (omkamp) / nytt mesterskap.
- **Kamera:** følger flokken og zoomer ut innenfor grenser (≥ ~15 px per meter, ≤ ~26), 7 m foran lederen og 1,6 m
  bak den siste. **Bakkanten (fra økt 24):** ingen flyttes lenger. Den som faller ut av bildet bak, kjører videre
  utenfor og får et ekstra dytt i innhentingen (`OFF`: 3 m/s² + 0,25 per meter bak kanten, maks 8, ×1,6 i motbakker)
  til den er inne i bildet igjen; en markør i nissens farge ved kanten peker på den og viser hvor langt bak den er
  (lyser mens dyttet virker). Bare 140 m bak kanten (aldri sett i testene) flyttes noen fram, som siste sikring.
- **NISSERENNET PÅ NETT** (fra økt 24, `js/net.js` + `js/racenet.js`): hver sin enhet på samme nett, opptil fire.
  Én trykker PÅ NETT → LAG ROM og får en firesifret kode; de andre trykker BLI MED og taster koden. Verten velger
  modus/nivå/bane og trykker KJØR!; hver gjest har én nisse (sin farge, velger kjelke med ‹ ›), ledige plasser og en
  gjest som faller ut blir CPU hos verten. Verten kjører det ekte rennet; hvert trykk sendes straks til alle, og 20
  ganger i sekundet et øyeblikksbilde. Gjesten kjører sin egen kopi fra samme seed, tar over øyeblikksbildet når det
  kommer og kjører det fram til vertens «nå» (med egne trykk verten ikke hadde fått ennå), og glir bort til den nye
  plassen. Poeng og resultat kommer bare fra verten. Under pause går rennet videre (ingen kan stoppe det for de
  andre). Etter rennet velger verten neste/omkamp; gjesten kan bare forlate.
  - **`net.js`** (lik i luke 3, 4 og 6): håndtrykket (hvem er der, hvordan nå hverandre) går gjennom to offentlige
    MQTT-meldingssentraler samtidig (emqx og hivemq, den som svarer først), kryptert med romkoden; etterpå går all
    spilltrafikk direkte mellom enhetene over WebRTC-datakanaler (STUN fra Google), så på hjemmenettet holder den seg
    der. Verten er navet. Egen klokke (`room.now()` = vertens tid), ping, «bye» når noen lukker. Versjonssjekk: ulik
    utgave → «Last siden på nytt på begge». Rommet låses under et renn.
  - **Gjeninnkobling** (fra økt 26, `net.js` + spillenes nettdel; Erlend falt ut da mobilen gikk fra wifi til 5G: ny
    IP-adresse = WebRTC-forbindelsen dør). En forbindelse som tier i `QUIET` 5 s regnes som borte, men plassen holdes i
    `GRACE` 25 s: verten legger gjesten i `room.gone` og kaller `onAway(id)`, gjesten setter `room.away` og kaller
    `onAway()`, og begge sparker meldingssentralene (`kick()`, maks hvert 3. s; også på `online` og
    `navigator.connection` `change`). Gjesten sier `hello` igjen med `k` = antall forbindelser den har hatt; verten tar
    imot en kjent gjest selv i et låst eller fullt rom, og en `hello` med høyere `k` enn den åpne forbindelsen betyr at
    den gamle er død (gjesten merket det først). Ny forbindelse → `onBack` på begge sider (gjesten: `room.links` > 1).
    Etter `GRACE` → `onLeave(id, 'lost')` / `onLost('lost')` som før. `close()` sender `_bye` på hver forbindelse og
    i tillegg via sentralene («leave» fra gjesten, «closed» fra verten til alle), og lukker forbindelsene og sentralene
    400 ms senere så hilsenen rekker ut (en forbindelse som bare lukkes, ser ut som tapt nett og ventes på; med
    forsinkelse i testen gikk `_bye` tapt og gjestene ventet 25 s). En ny forbindelse som ikke har hørt noe på den
    uordnede kanalen etter `DEAF` 2,5 s (pingene går der), bygges om (`room.deaf` teller). `room.isAway(id)`,
    `room.awayLeft()` (sekunder igjen).
    Spill uten `onAway` virker som før (brudd = ute). Hver enhet kjører videre alene i mellomtiden, og når den er
    tilbake, sender verten det den gikk glipp av: startmeldingen først (er gjesten i samme løp, kjører den videre; et
    nytt løp har startet → den hopper inn i det), så resultater, hvem som er ute/borte, og «over» hvis løpet er slutt.
    I lobbyen sendes den tilbake til lobbyen. Begrensning: uten TURN-relé kan 5G med delt adresse fortsatt stenge.
    - **Nisserennet:** verten setter en CPU-nisse (`RaceBot`) på plassen så lenge gjesten er borte («MISTET NETTET · CPU
      KJØRER SÅ LENGE», hjørnet viser BORTE · CPU), og tar den bort når den er tilbake («ER TILBAKE»). Gjesten kjører
      sin egen kopi videre (rød linje «Mistet nettet – kobler til igjen … N s»); ved retur glemmes trykkene verten
      aldri fikk (`resync`: `pn` = vertens `pc`, tom `pend`), og første øyeblikksbilde setter alt på plass. Et renn som
      starter mens noen er borte, får CPU på plassen fra start. Lobbyen: BORTE … på plassen, gjesten ser nedtellingen.
  - **Over internett** (vurdert i økt 25): virker allerede når WebRTC kommer gjennom rutere med bare STUN (de fleste
    hjemmenett); på mobilnett med delt adresse (CGNAT/symmetrisk NAT) trengs en TURN-relé, som ikke finnes ennå. Netlify
    kan ikke være relé selv, men en Netlify Function kan dele ut kortlivede TURN-nøkler fra en TURN-tjeneste (krever
    konto; hemmeligheten i en Netlify-miljøvariabel, aldri i repoet). Med 60–100 ms per strekning og 3 % tap (testen
    under) blir resultatet likt overalt, men en gjests hopp når verten 1 strekning sent, så rettelsene vokser (p99
    ~0,45 m mot 0,06 m på wifi, ~40 over 0,5 m per renn). Lobbyene (luke 3, 4 og 6) anbefaler samme wifi, og sier at det
    går over internett når alle har egen IP-adresse; «fikk ikke kontakt» ber dem prøve samme wifi. Erlend tester først
    (tips: last siden på wifi, slå av wifi på mobilen = mobilnett, spillet trenger ingen filer etter lasting).
- **Kontroller:** touch = fire skjermkvadranter (fargede hjørneknapper med nissens farge og kjelke; CPU-hjørner er
  mindre og dempet), fire samtidige fingre virker hver for seg. Tastatur A / ↑ / Space / Enter (W også når bare én
  spiller). Gamepad: A på pad nr. *i* = spiller nr. *i*. Med bare én menneskelig spiller hopper et trykk hvor som helst.
  P/Esc/Android-tilbake = pause (FORTSETT / START PÅ NYTT / musikk / MENY).
- **CPU-nisser** (`RaceBot`, fra økt 16): ser toppen av hver motbakke komme, regner ut når kjelken er der (bakke,
  friksjon, luft og innhentingsregelen) og trykker litt før (bufferen tar resten), med tidsfeil og «lar være» per nivå
  (LETT sd 0,09 s / 45 %, MIDDELS 0,055 / 20 %, VANSKELIG 0,03 / 6 %). Sprang tas når noen er inntil 9 m foran (for å
  fly over dem) eller alltid med de store kjelkene (sprangets løft < 3,2 m/s, mest skyv fram); aldri inn i ryggen på
  noen den ikke kommer over (unntak: mye raskere over en topp). Hopper over en nisse foran (ikke i motbakker og ikke i
  gangfart) med vilje 0,6 / 0,8 / 0,95. Sprang ved alle kanter, og ved hver topp uansett, ble prøvd: i en flokk kostet
  de mer enn de ga (en CPU tapte da mot nisser som aldri trykket).
- **Dybdeskarphet** (fra økt 16, bare i rennet, `R.setDof`): himmel/stjerner, måne, nordlys (svakere), panoramaet og
  de to åslagene er myke, litt blekere og disigere; løypa, trærne langs den og nissene er skarpe. Uskarpheten lages når
  hurtigbildene bygges (canvas-filter `blur()` + `saturate` + dis med `source-atop`, uten filter i eldre Safari: bare
  lavere oppløsning), aldri per ramme: åsflisene males i 42 % / 50 % oppløsning med bredere marger (ingen sømmer),
  panoramaet gjøres om i én bred omgang i halv oppløsning. Fargen under flisene hentes fra flisa selv.
- **Tegning:** samme ytelsesregler som turen (hurtigbilder, ingen streker/stier per ramme). Rytterne gjenbruker
  rytterdel-cachen, porter/mål/hjørneknapper/merker er hurtigbilder, nissene i menyene/pallen males én gang per
  størrelse. **Avrundede rektangler og paneler** (`UI.fillRR`, `UI.panel`) tegnes fra små maler i ni biter på hele
  piksler: én fylt avrundet sti i race-HUD-en kostet ~9 skjermer på GPU-veien (hele rammen gikk over til
  multisampling), og ett bilde per panel ville vært opptil 10 MB per ramme (pallen 36 MB → 26 MB).

## Innhold
- **Triks:** salto (250 p), dobbel (750), trippel (1500) …, grind på gjerder/lyslenker/møneflater (20 p/m), sprett
  (50), levering (400, 600 midt i en salto), steinhopp (30), lang svevetid. Kombo = triks uten å kjøre vanlig på bakken
  i > 1,15 s; poeng × kombo. Skjerfet blir lengre med komboen.
- **Gaver og piper:** samle gaver (telleren i HUD), sveve/kjøre over en pipe med gave i sekken = levert (gyllen glød,
  gnister, bjeller). Uten gave: «NO PRESENTS».
- **Snøskred** (første etter 1500–2200 m, så hver 1700–2700 m): tar igjen raskt, holder så tempo med en rytter som
  flyter; den som blir sittende på minimumsfart blir tatt. Pil «« 12 m» og lyd når det er nær; kameraet gir plass.
- **Soner** (navnebanner): GRÅKALLEN (0–500 m) → BYMARKA → THEISENDAMMEN (frosne vann) → BYÅSEN (hus) → BAKKLANDET
  (fargerike trehus, lange møner), deretter runde to fra Bymarka med høyere vanskegrad. Natta lysner sakte mot
  morgengry etter ~4,5 km.
- **Oppdrag:** tre om gangen per nivå (15 håndlagde nivåer, deretter genererte). Fullføres underveis (toast) eller
  over flere turer («in total»). Alle tre → **NEW RANK** (FJØSNISSE → LÅVENISSE → … → JULENISSE ★n) og en ny ting
  i **garderoben**: kjelker (KJELKE, RATTKJELKE, AKEBRETT, PULK, GULLSLEDE), luer (NISSELUE, MARIUSLUE,
  REINSDYRGEVIR, STJERNELUE, KRONE), skjerf (RØDT, SVART-HVITT, NORDLYS, GULL) og spor (GNISTER, NORDLYS, STJERNER,
  REGNBUE). Kosmetisk, samme fysikk.
- **Rekorder:** beste distanse/poeng, topp 5, totaler; gult «BEST»-flagg i løypa der rekorden står.
- **Førstegangshint:** TAP TO JUMP (prikk som trykkes) → HOLD TO BACKFLIP (ring som fylles) når et hopp gir nok
  svevetid → «NICE! LAND FLAT FOR SPEED», og «ride over a chimney» etter første gave. Slås av etter første salto.
  Egen animert HOW TO RIDE (tre små demoer + tre tips, nesten ingen tekst).

## Arkitektur (`luke3/js/`)
- `core.js` — `G`, utils, lagring (`l3_` + minne), innstillinger, skjerm i CSS-piksler med `G.rs` lerretspiksler per
  CSS-piksel, kvalitetstrinn `G.QSTEPS` + `G.applyQuality` + AUTO (`G.watchPerf`, se «Grafikk og FPS-måler»),
  `G.stats` til FPS-måleren, `G.baseT`, scener, løkke, wake lock, vibrasjon.
- `terrain.js` — **løypegeneratoren** (ren logikk). Seedet PRNG, kubiske Hermite-biter i meter (y nedover). Bare tre
  slags brudd: konvekse knekker (kanter, møner), stup nedover og kløfter — aldri en vegg mot rytteren. Seksjoner:
  `start`, `roll`, `kicker`, `gap`, `cliff`, `house` (tak = bakke: snøfonn opp på taket, møne, takfall, veggstup;
  lange hus med flatt møne å grinde på), `lake` (is, nesten friksjonsfritt), `fence` (gjerde fra bakkenivå eller
  lyslenke 2,5 m oppe), `pile`, `rocks`. Introsekvens de første ~400 m. Vekter per sone, vanskegrad 0→1 over
  250–5750 m. **Rettferdighet:** kløftbredden beregnes så en kjelke på minimumsfart uten å hoppe alltid klarer den
  (luftmotstand + margin); `clearAfter` simulerer den lengste mulige flyturen (maksfart + hopp) fra hver kant, møne,
  skinneende og snøhaug, og ingen stein/kløft legges der man kan lande; steiner står enten ≥ 30 m fra hverandre eller
  i klynge. Stjernebuer følger ballistiske baner fra kantene.
- `world.js` — **rytteren** (ren logikk), fast 240 Hz-steg: bakke (gravitasjon langs tangenten, snø/is/møne-friksjon,
  kvadratisk luftmotstand, min 8,5 m/s, myk tak 26 m/s, boost til 30), avgang på konvekse kurver når v²κ > g·cosθ,
  luft (spinn, hjelperetting), landing (vinkel → kvalitet/velt, fart = projeksjon på bakken, boost for perfekt og
  salto), skinner (fanges ovenfra, gjerder kan kjøres rett opp på), snøhauger (sprett, tilgivende), steiner (boks),
  kløftkant (rett under kanten klatrer man opp), piper, plukk, snøskred, kombo, statistikk, hendelser, snapshot/
  `restoreAt` (fortsett) og `Bot` (passiv / triks / klønete / nybegynner / ape).
- `progress.js` — oppdrag, nivåer, rangnavn, kosmetikk, totaler, topp 5, robust lasting.
- `race.js` (fra økt 15) — NISSERENNET, ren logikk (kjører i node): `G.SLEDS`, `G.SEATS`, `G.RACE_TRACKS`,
  CPU-nivåer, `buildRaceCourse(seed, x0, lengde)` (egen seksjonsmiks på `Terrain`, endelig løype), `Race` (240 Hz:
  rytter-steg, is, bakkant, kollisjoner i fila i inntil 5 pass, porter, mål; hendelser `jump/land/bump/stomp/bounce/
  vault/block/hill/crash/recover/respawn/gate/finish/over`), `RaceBot`. Hoppbakken (`HILL`, `T.hill` med `dist`/`xAt`)
  bygges først i løypa; `render.js` tegner den (`drawHillBack`/`drawHillFront`, `hillNat` = lia under stillaset).
- `art.js` — prosedyrisk maling til sprites i enhetsoppløsning: glød, stjerne, gaver (5), grantrær (belyste for løypa,
  tonede silhuetter for lagene), steiner, tømmerstokk, hytter, trikken, månen, stjernehimmel, **panorama** (fjell over
  fjorden med «trekantbølge»-tinder, byen på neset med lys, Nidarosdomen flombelyst med kobberspir, tårnet med rødt lys,
  Munkholmen) og ett hurtiglagret bilde per hus (planker/laft, varme vinduer med adventsstjerne eller lysestake, dør
  med krans, snø på taket som *er* bakken, istapper, julelys, pipe).
- `render.js` — kamera (følger rytteren, zoomer ut med fart og stor høyde så bakken holdes i bildet, gir plass til
  snøskredet), himmel + stjerner i ett hurtigbilde, live nordlys (160×56 ImageData, også speilet i isen), tre
  parallakselag (panorama, skogsåser med hytter og Gråkallbanen som passerer med bjelle, nærmere åser med lykter i
  byen), grantrær langs løypa, kløfter, snøen (gradient, drivbånd, kantlys, glitter), stupflater, is, kjelkespor, hus,
  gjerder/lyslenker, objekter, partikler (snøsprut, gnister, røyk fra pipene, konfetti, spor), rytteren (kjelke etter
  valg, nisse med skjegg, lue som slenger, **skjerf som verlet-kjede**), snøskred, snøfall i dybde, vignett.
  **Fra økt 14 er en ramme nesten bare teksturerte firkanter og rektangler** (ingen store stier, tykke streker,
  shadowBlur eller filter per ramme — det er det mobil-GPU-er (Ganesh: tessellering/MSAA) sliter med):
  - himmelen tegnes bare ned til det panoramaet/åsene dekker (hurtigbildet er 0,7 H høyt); nordlyset regnes 30 Hz
    (15 på LOW) med drift som sub-teksel-forskyvning; panoramaet ligger i 512 px-biter;
  - de to åslagene males i **fliser** (256 lerretspiksler brede, `tileStore/paintTile/drawTiles`) med åser, kam, trær,
    hytter, lykter, trikkeledning og tåke; tegnes på hele piksler (1:1 på HIGH), én flis males på forhånd til høyre,
    gamle gjenbrukes; alt under flisene er én ensfarget rektangel. Trikken tegnes per ramme;
  - **snøen**: overflaten slås sammen til nesten rette biter (≤ 0,3 px avvik), hver bit er en skjæret firkant:
    grunnfarge = samme skjermforankrede gradient som før (uttrykt i bitens skjærte koordinater, så stup og husvegger
    får ingen søm), drivbånd/skyggebånd som tynne gjennomskinnelige firkanter per bit, kantlys oppå. Kløftdyp, is og
    kjelkespor er også skjærte firkanter (`band`, `seg`);
  - hurtigbilder i meter (`meterSprite`, tegnes skalert med kameraet): stupflater, kløftvegger, snøhauger (flagget
    vaier per ramme), og **rytteren** som tre deler — kjelke, kropp (bøy kvantisert i 1/12) og lue (tuppvinkel i
    0,025 rad) — med LRU-cache (40 av hver). Skjerfet er firkanter + prikker. `drawSled/drawNisse` er fortsatt vektor
    for menyene;
  - partikler i to pass (vanlig, så additivt), konfetti/strek som firkanter; lysende/varme ting er sprite-glød;
  - Chrome tømmer et lerrets opptak midt i rammen når én ramme refererer > 32 MB bilder (målt her: 32 MB OK, 36 MB →
    synkron rastrering i JS). HIGH på 1280×800@2 bruker ~24 MB, derfor vignett i ¼ oppløsning, panorama i biter og
    lav himmelbit. `phases.py` viser MB per ramme.
- `audio.js` / `music.js` — WebAudio-synth: egen sang «Kjelkenatt» (D-dur, 92 bpm, to deler) i fire lag som tones inn
  med fart/kombo (pad + bass → melodi → bjeller, motstemme, takt → slædebjeller), egen rolig tittelversjon, korte
  jingler. Kontinuerlig snøsus (fart), vind i lufta, skinneskrap, skredbuldring; effekter panorert etter skjermposisjon.
  Kompressor + limiter.
- `input.js` (én knapp + menyer), `ui.js` (tekst, glasspaneler, knapper med ikoner, logo; fra økt 14 hurtiglagres
  logoen, knappekroppene og ikonene, og gløden lages ved å tegne smått og skalere opp i stedet for shadowBlur;
  FPS-måleren `G.overlay`), `game.js` (turen: HUD,
  popup-ord, toasts, hint, pause, fortsett, resultat, nivå opp), `scenes.js` (tittel med en bot som kjører i bakgrunnen,
  oppdrag, garderobe, rekorder, innstillinger, how-to, rulletekst), `main.js` (oppstart, `?fresh=1`, tilbakeknapp,
  installering, SW).
- `racescenes.js` (fra økt 15) — scenene `raceSetup` og `race` (nedtelling, HUD, pause, resultat, sammenlagt, pall
  med fyrverkeri) og `G.raceView` (flokk-kamera, porter, rytterne via `render.js` sine hurtigbilder). `render.js` fikk
  `stepParts/stepSnow`, `scarfStep/drawScarfChain` per rytter, `opts.drawRiders`, nye lue-/skjerffarger og
  RUMPEBRETT; `art.js` en isblokk (ubrukt fra økt 16); `input.js` sender gamepad-nummer; `ui.js` `fillRR` og panel i
  ni biter. Fra økt 16: `render.js` `rsc` (nissen i egen størrelse), `setDof` + `softDraw/moonDof/farDof` og myke
  åsfliser (se «Dybdeskarphet»).

## Verktøy (`luke3/tools/`)
- `node luke3/tools/terrain_test.js [seeds] [meter]` — generator-invarianter: ingen NaN, helninger −0,62…1,12,
  sammenheng, bare konvekse knekker, alle kløfter klares fra minimumsfart til boostfart med/uten hopp, ingen stein i en
  landingssone (6 farter × hopp/ikke fra hver avgang innen 160 m), steinavstander, pipevindu, determinisme.
- `node luke3/tools/physics_test.js [turer] [sekunder]` — landingsterskler, salto-telling, hopp/hold/slipp, kløfter på
  minimumsfart, stein, gjerde, snøhaug, pipe, snøskred, fortsett; deretter botene på mange seeds.
- `node luke3/tools/progress_test.js` — oppdrag/nivåer/opplåsing/totaler/topp 5/ødelagt lagring.
- `python3 luke3/tools/browser_test.py [mappe] [visninger]` — Playwright, 5 oppsett (PC 1280×800 mus/tastatur,
  nettbrett liggende/stående, mobil liggende/stående med CDP-touch): trykk-start, hopp/hold/slipp, Space, pause/
  musikk/fortsett, Android-tilbake, auto-pause, reload → CONTINUE → TAP, oppdrag-toast, velt → resultat → ett trykk,
  nivå opp → TRY IT ON → garderobe (låst/ulåst), alle menyer, lagring, KALENDER og tilbake fra tittel → `../`,
  konsollfeil, frametid; fra økt 15 også NISSERENNET (oppsett, fire samtidige fingre, fire taster, pause, mesterskap
  til pallen, omkamp, oppsett husket).
- `python3 luke3/tools/perf.py [struping] [adaptiv 1|0|cpu] [visninger]` — frametid med CPU-struping via CDP
  (rAF-intervaller måles utenfor spillet, likt for alle versjoner). Miljø: `L3_Q=auto|high|medium|low`,
  `L3_ROOT=/sti` (en annen kopi, for før/etter), `L3_GPU=1` (SwiftShader med akselerert lerret = GPU-kodeveien).
- `node luke3/tools/race_test.js [renn per nivå=600] [nivåer=0,1,2]` (fra økt 15, ny i økt 16) — NISSERENNET:
  løypesjekker (200 seeds: ingen hindringer, deterministisk, ingen kløfter, minst 3 motbakker med topp per renn),
  enhetssjekker (tung dytter lett, liten spretter av stor, RUMPEBRETT over RATTKJELKE uten dunk, bukkesprang med alle
  16 kjelkepar fra hele vinduet på flat mark og i nedoverbakke lander foran uten fartsgevinst, de to store over
  hverandre, en tregere bak får ikke bukkesprang, blokk innen 0,35 s stopper det og senere ikke, små humper beholder
  farten (landinger utenom motbakker: tap < 0,5 m/s, gevinst < 0,3), hoppbakken (rides / trykk på kanten, alt på
  landingshenget, trykk > 8 m lenger, CPU-ene trykker), bratte partier i hvert renn, størrelsesrekkefølge,
  innhenting sterkere i motbakke, en treg nisse sparker seg opp en motbakke uten å stoppe, hopping opp er ikke raskere,
  renn uten input fullføres), deretter mange CPU-renn per nivå: ingen NaN, alle i mål, aldri to kjelker i hverandre,
  ingen kjører gjennom en annen på bakken, ingen stopper/ruller bakover, 60–90 s, flokken samlet, lederen passeres i
  lufta ved en topp i 4–30 % av motbakkene (6 % før økt 28), de bak har mer fart inn i bakken, hver kjelke vinner 17–33 %; skriver også
  lederbytter i motbakker og hvor ofte noen kryper.
- `luke3/tools/race_net_test.html` (fra økt 24, åpnes i nettleser fra lokal server; `?n=1..3` gjester, `?leave`;
  som over internett: `?lag=60&jitter=40&loss=0.03`, fra økt 25: hver melding venter lag + 0..jitter ms per strekning) —
  vert og gjester i hver sin ramme lager/blir med i rom via meglerne, velger kjelke, kjører et helt renn med CPU-lik
  spilling på alle menneskeplasser, sammenligner kopiene (rettelse ved øyeblikksbilde, samme resultat), omkamp, en
  gjest som går midt i, verten som stenger. `window.result = { ok, lines }`. `net_test.html`: bare rom/klokke/meldinger.
- `python3 luke3/tools/phases.py [cpu|gpu] [kvalitet] [WxH@dpr …]` — kostnad per tegnefase (tvinger lerretet ferdig
  etter hver fase), kall per fase, MB bilder per ramme; `gpu` = SwiftShader/Ganesh, sammenlign mot «1 screen».
  `L3_SCENE=race` = fire CPU-nisser i NISSERENNET.
- `python3 luke3/tools/looks.py [mappe] [high,medium,low] [WxH@dpr] [steder …]` — frosne, like bilder av hver
  løypedetalj per kvalitetstrinn (seedet Math.random), også mot en gammel kopi med `L3_ROOT`.
- `python3 luke3/tools/shots.py`, `features.py` (hver løypedetalj), `thumb.py` (lukebilde), `icons.py` (ikoner malt
  med spillets egen tegnekode).
- Alle nettleserverktøy leser porten fra `L3_PORT` (standard 8103).

## Logg
- 2026-12-11 (økt 13, luke 3): **KJELKENATT bygget fra bunnen**, versjon 1.0.0, `?v=1`, SW-cache `luke3-v1`.
  - Alt over er på plass: generator, fysikk, triks/kombo, gaver → piper, snøskred, soner, oppdrag/nivåer/garderobe,
    rekorder, hint, how-to, pause/fortsett, PWA, ikoner, lukebilde `luke3/icons/thumb-640x400.png`.
  - **terrain_test** 2000 seeds × 6000 m (50 s): 18 050 kløfter (bredde p50 4,8 m, maks 6,2 m), 180 500 testflyturer
    lander alle forbi kløfta (minste margin 2,2 m); stup p50 7,0 m, maks 9,1 m; helninger −0,55…0,95; 26 754 steiner
    aldri i en landingssone; 69 831 hus, pipevindu truffet 279 324/279 324; deterministisk. ALL OK.
  - **physics_test** (60 turer × 240 s per bot): alle enhetssjekker grønne, 221/221 kløfter klart på minimumsfart uten
    input. Passiv bot (hopper bare steiner) 3 829 m i snitt, 16 m/s, 22 leveranser; triksbot 57 salto per tur, 111 000
    poeng, kombo ×10; begge 58/60 i live etter 4 min (2 tatt av snøskredet), aldri velt på selve løypa. «Nybegynner»
    (tilfeldige trykk, 20 % lange hold) velter etter ~90 m i snitt — tutorialen lærer «hold = salto, slipp før
    landing»; «ape» 31 m.
  - **progress_test** ALL OK. **browser_test** 151/151 sjekker i 5 oppsett, ingen konsollfeil.
  - **Ytelse:** JS-logikk < 1 % av tida (CDP-profil: 97 % er rastrering — headless Chrome her rastrerer lerretet på
    CPU, så intervallene i full oppløsning sier lite). Uten struping p50 1,4–1,6 ms per frame (full oppløsning).
    `perf.py 4 cpu` (4× CPU-struping, lerretet krympet så CPU-rastreringen faller bort = det en CPU betaler når GPU-en
    rastrerer): JS + tegnekommandoer p50 1,4–3,7 ms, p95 7–10 ms, frame-intervall p50 16,7 ms (60 fps) i alle fire
    oppsett. Med full oppløsning og 4× struping tar den adaptive kvaliteten et trinn ned på mobil. Mindre overdraw:
    himmel+stjerner i ett bilde, tåke foldet inn i åsene, vignett bare på full kvalitet. Ekte nettbrett er ikke målt.
  - **Lyd** (offline-rendret): musikk topp 0,28–0,45, RMS −22,5…−21 dBFS; med effekter oppå topp ≤ 0,89 (limiter).
  - Kjent/videre: ikke testet på ekte Android/iPad; snøskredet er snilt mot en rytter som flyter (2/60 bot-turer);
    nybegynnere som holder for lenge velter (Alto-aktig) — vurder mer hjelp om Erlend synes det er for strengt;
    morgengry kommer først etter ~4,5 km; flere lydnyanser (trikk, kirkeklokker i byen) og flere husfasonger kunne
    vært artig.
- 2026-12-11 (økt 13, luka åpnes): `luke3` flettet inn i `main`; luke 3 satt til `open` i `kalender/doors.js`
  («KJELKENATT» – «Kjelketur fra Gråkallen ned til byen», bilde `kalender/img/luke3.webp` laget fra
  `luke3/icons/thumb-640x400.png`). Bildet for luke 2 byttet til NORDLYS 0.5 (trikkespiral + reinsdyrslede).
  Rot-SW `kalender-v2`, `?v=2`. `kalender/tools/test_kalender.py` leser nå lukestatus og cache-navn fra filene
  (ingen hardkodet «luke 3 lukket»): 75/75 grønt. Røyktest av `/luke3/` fra main uten konsollfeil.
  README nevner fortsatt ikke luke 3 — oppdateres når Erlend har åpnet den.
- 2026-12-11 (økt 14, luke 3 ytelse): Erlend: «Fantastic fun! … it lagged a bit on the Tab S6.» Versjon 1.1.0,
  `?v=2`, SW-cache `luke3-v2`.
  - **Måling først** (`phases.py`, ny): i headless rastrerer Chrome lerretet på CPU, så GPU-kodeveien ble målt med
    SwiftShader + akselerert lerret (Skia Ganesh som på nettbrettet). Spor viste `PathStencilCoverOp`,
    `StrokeTessellateOp` og `PathInnerTriangulateOp` hver ramme (store konkave fyll og tykke streker → tessellering /
    MSAA). Kostnad per ramme på 1280×800@2 (enhet «scr» = én gjennomskinnelig fullskjermsfylling): **snøen 13,9 scr**
    (fyll + 8 tykke streker med runde ledd), **åslagene 13,1** (åsstier, kamstreker, tåkegradienter, ~65 trær),
    himmel/nordlys 4,7, HUD 1,9 (rund knapp med klipp, streket ikon), rytteren 1,0 (34 små stier), kjelkesporet 0,9
    (én lang strek!), vignett ~1; hele rammen ≈ 41 scr. shadowBlur ble brukt på logoen (hver ramme på tittelen) og på
    røde knapper.
  - **Gjort** (se «Grafikk og FPS-måler» og `render.js` under Arkitektur): fliser for åslagene, snøen som skjærte
    firkanter med samme skjermforankrede gradient, hurtigbilder for stup/kløfter/snøhauger/rytterdeler, firkanter i
    stedet for streker (spor, gjerder, lyslenker, skjerf, partikler, BEST-flagg), himmel/nordlys bare der de synes,
    nordlys 30/15 Hz, hurtiglagret logo/knapper/ikoner uten shadowBlur, kvalitetstrinn + AUTO + FPS-måler.
    `alpha: false` beholdt; `desynchronized` er **ikke** slått på (front-buffer/riving på Android kan ikke prøves her).
  - **Etter** (samme tur, seed 2024): SwiftShader/GPU 1280×800@2 hel ramme 737 ms → **265 ms på HIGH** (15 scr:
    himmel 4,0, snø 2,7, åser 2,4, vignett 2,2, HUD 1,0, rytter 0,1, spor 0) → **184 ms på MEDIUM**; 412×915@2,6
    381 → 147 (HIGH) → 96 ms (MEDIUM). `perf.py` med `L3_GPU=1` (ende-til-ende rAF-intervall, p50): nettbrett
    600 → 233 (HIGH) → 150 ms (MEDIUM), mobil 283 → 100 → 67 ms. CPU-rastrering (`phases.py cpu`, HIGH): 62,7 →
    56,5 ms per ramme (snø 4,9 → 7,9, åser 14,1 → 11,7, himmel 25,3 → 18,7), MEDIUM 35,9 ms. `perf.py 4` (4× struping,
    CPU-rastrering, p50 intervall): nettbrett 300 → 250 (HIGH) → 167 ms (MEDIUM), mobil 133 → 100 → 67 ms;
    `perf.py 4 cpu` (bare JS + tegnekall) p50/p95 nettbrett 1,4/9,2 → 1,3/7,3 ms, mobil 1,7/9,7 → 1,4/9,2 ms.
    AUTO under struping her (headless klarer ingen trinn): MEDIUM → LOW ~1 s etter karantenen, → LOWEST 2,5 s senere.
  - Fant underveis: Chrome tvinger synkron rastrering når en ramme refererer > 32 MB bilder (første versjon av
    flisene ga 34 MB på HIGH → 290 ms «JS» i `fillText`); nå ~24 MB.
  - **Utseende:** `looks.py` (ny) før/etter på alle løypedetaljer + 412×915 og 800×1280: HIGH er likt dagens (kliffer
    og husvegger uten søm, logo/knapper med samme glød); MEDIUM litt mykere fliser, LOW mykere og uten vignett.
  - **Tester:** terrain_test ALL OK, physics_test ALL OK (bots som før), progress_test ALL OK, browser_test 151/151
    i 5 oppsett uten konsollfeil. Verktøyene tar `L3_PORT`.
  - Ikke målt på ekte Tab S6. Be Erlend om `?fps=1` (eller fem trykk på versjonsnummeret) og tallene fra måleren på
    HIGH og AUTO. Kan ytterligere spares: himmel+nordlys i ett 30 Hz-bilde, HUD-tekst i hurtigbilde.
- 2026-12-11 (økt 15, nisserennet): **NISSERENNET 1–4** (se egen seksjon). Versjon 1.2.0, `?v=3`, SW-cache `luke3-v3`.
  - Nye filer `js/race.js`, `js/racescenes.js`, `tools/race_test.js`; endret `render.js`, `art.js`, `ui.js`,
    `input.js`, `scenes.js`, `game.js` (oppdragsrader), `phases.py` (`L3_SCENE=race`), `browser_test.py`.
  - **Balanse** (`race_test.js 600`, 4 CPU-nisser med likt nivå, rotert startrekkefølge; vinn % RATTKJELKE / TREKJELKE
    / AKEBRETT / RUMPEBRETT): LETT 29,7 / 27,3 / 20,7 / 22,3, MIDDELS 30,3 / 23,8 / 23,3 / 22,5, VANSKELIG 26,7 /
    26,0 / 24,7 / 22,7 (±1,9 pp statistisk usikkerhet). Første utkast ga 40/35/15/10 — de store vant på luftmotstand;
    nå lik luftmotstand, tyngre RATTKJELKE (1,55) og lettere RUMPEBRETT (0,76), og CPU-ene på LETT/MIDDELS hopper
    oftere over nisser foran.
  - **Renn:** varighet p10/p50/p90 63,7 / 68,0 / 73,6 s; avstand første–sist p50 13,3 m, p95 25,1 m, maks 32,1 m;
    alle 4 porter tas; 15–22 hopp, 2–6 dunk, 2–4 «oppå» og 0,3–1,0 velt per nisse og renn; bakkant-innsetting
    0,08–0,25 per renn. 0 NaN, 0 uferdige, 0 kjelker i hverandre, 0 gjennomkjøringer på ~9,9 mill. sjekkede steg per
    nivå (21 overlapp i første versjon: bakkant-flytting etter kollisjonene og kjedede luftkontakter → bakkant først,
    inntil 5 kollisjonspass).
  - **Ytelse** (`phases.py`, 1280×800@2, HIGH, hel ramme uten fase-målepunkter): GPU-veien (SwiftShader) tur 212 ms,
    renn først **384 ms** — én avrundet, fylt bakgrunn bak framdriftslinja kostet ~170 ms (hele rammen
    multisamplet). Etter maler i ni biter: renn **249 ms** (fire nisser + porter + HUD ≈ 2 skjermer mer enn turen).
    Pallen med panelet som ett bilde 327 ms / 36 MB (over 32 MB-grensen) → i ni biter 292 ms / 26 MB; oppsett
    302 ms / 30,5 MB → 279 ms / 28,6 MB. CPU-rastrering: renn 51,6 ms, tur
    54,2 ms. Samme fiks gjelder paneler/piller i resten av spillet (toasts, oppdragsrader, garderobe, tittel).
  - **Tester:** race_test ALL OK, terrain_test / physics_test / progress_test ALL OK, browser_test 235 sjekker i 5
    oppsett uten konsollfeil (fire fingre → én hopp per hjørne, ett hjørne → bare sitt sete, A/↑/Space/Enter, pause,
    Android-tilbake, mesterskap 4 renn → pall → nytt mesterskap, enkeltrenn → omkamp, én spiller: trykk hvor som
    helst, oppsett husket), kalender-test grønn. Skjermbilder sett på 1280×800 og 412×915 (oppsett, nedtelling,
    port i rennet, resultat, sammenlagt, pall).
  - Kjent/videre: på mobil stående er nissene små (flokken må få plass i bredden); ikke prøvd med ekte fire fingre på
    Tab S6 eller ekte gamepads. Mulig: flere baner/soner, «tre i mål»-feiring, egen musikk for rennet.
- 2026-12-11 (økt 16, nisserennet 2): Erlend: «very fun!» + ønsker: bort med hindringene, mye større forskjell på
  kjelkene, uskarp bakgrunn, motbakker der lederen kryper og en rask nisse bakfra kan fly over toppen. Versjon 1.3.0,
  `?v=4`, SW-cache `luke3-v4`. Bare rennet er endret; turen er som før.
  - **Hindringer bort:** ingen isblokker/steiner/snøhauger/gjerder/gaver i rennet (og ingen velt). Nytt i løypa:
    motbakker (~6 per renn, 5–10 m, brattere leppe øverst, bratt landing bak), lengde 1100 m. Se «NISSERENNET».
  - **Kjelkene** mye mer ulike (tabellen over): RATTKJELKE 2,5 m / masse 2,3 / hopp 0,8 m høyt, RUMPEBRETT 0,72 m /
    0,55 / 2,4 m; nissen tegnes også ×1,15…×0,82. BLOKK/HOPP regnes ut av tallene.
  - **Fart/motbakke:** gulv 2,6 m/s i motbakker (nissen sparker seg opp), dytt på flatt under 7,5 m/s, innhenting ×4,5 /
    ×2,2 i motbakker, hopp vinkelrett på bakken (opp i motbakker, landingen holdt til fotfart), sprang etter en kant,
    0,2 s inntrykksbuffer før kanter, 0,3 m/s per hopp. Høyder i kollisjoner måles fra bakken under hver kjelke.
  - **Underveis lært** (med kladdeskript utenfor repoet): den første modellen lot en nisse som *aldri
    trykket* vinne 45–57 % mot CPU-ene — sprang ved hver kant kostet i en flokk (lang svevetid uten akselerasjon langs
    bakken, inn i ryggen på andre, og innhentingsregelen straffer den som kommer foran), hopp i motbakker landet i køen,
    og den som ble dyttet bakfra fikk gratis fart. Rettet med: sprang med fast skyv fram og lavere løft, halv dytt til
    den foran, CPU-sprang bare når de lønner seg, ingen CPU-hopp i motbakker. Til slutt (300 renn hver): CPU (MIDDELS)
    mot tre som aldri trykker vinner 27 % (snittplass 2,48); en som aldri trykker mot tre CPU-er 22 %; en som
    hamrer (trykk hvert 0,25 s) 30 % — knappen gir litt, men er ingen fartsknapp.
  - **race_test** (600 CPU-renn per nivå, ~10,2 mill. sjekkede steg per nivå) ALL OK: 0 NaN, 0 uferdige, 0 overlapp,
    0 gjennomkjøringer, 0 stopp/bakover. Lengde p50 70,2 / 70,5 / 70,8 s (p10–p90 66,6–75,5); avstand første–sist
    p50 15,1 m, p95 29,4 m; ~6,2 motbakker per renn; lederbytte i motbakken 24,4 / 20,6 / 21,4 %; **lederen passert i
    lufta ved toppen 12,7 / 11,9 / 12,1 %**; noen kryper i 24–26 %; fart ved foten leder 22,6, de andre 23,0–23,3 m/s.
    Vinn % RATT / TRE / AKE / RUMPE: LETT 18,8 / 25,0 / 27,7 / 28,5, MIDDELS 22,2 / 22,0 / 26,0 / 29,8, VANSKELIG
    22,3 / 22,3 / 26,5 / 28,8. Bakkant (32 m) 1,0–1,5 ganger per nisse og renn (mer enn før: krypingen sprer flokken).
    En treg nisse sparker seg opp en 9,9 m bakke på 11,0 s; med hopping 12,6 s.
  - **Dybdeskarphet:** se egen punkt. Bilder per ramme i rennet 24 → 13 MB (nettbrett), 6 MB (mobil). GPU-veien
    (SwiftShader, HIGH, hel ramme): nettbrett renn 222 ms (før: 249), tur 204 ms; mobil 412×915 renn 100 ms, tur 96 ms.
    En myk flis koster ~1–1,3 ms å male (som før, og dekker dobbel bredde); panorama + måne 17 ms én gang ved start.
  - **Tester:** race_test ALL OK, terrain/physics/progress ALL OK, kalender grønn, browser_test 235 sjekker i 5
    oppsett uten konsollfeil. Bilder sett på: oppsett (1280×800, 412×915), topp med krypende nisse og en som flyr over,
    pakken i luft over toppen, mobil liggende/stående.
  - Videre: på mobil stående er nissene små og bakkanten nær (flere «snøsky»-innsettinger); sprang lønner seg bare
    litt (bevisst: knappen skal ikke være en fartsknapp); kunne lagt inn en egen lyd for sparkingen.
- 2026-12-14 (økt 24, branch `flerspill`): Erlend har spilt alle lukene (unntatt 1) og ønsket: NISSERENNET mer
  fremtredende (hovedattraksjonen), 50 % mer spenst, ingen teleportering bak skjermen (heller ekstra dytt mens man er
  utenfor), og flerspiller på hver sin enhet på lokalt nett. Versjon 1.4.0, `?v=5`, SW-cache `luke3-v5`.
  - Alt fire på plass (se NISSERENNET over). «Spenst» tolket som hopphøyde (+50 %); ett tall (`SPENST`) å skru på.
  - **race_test** (600 renn per nivå) ALL OK, med nye sjekker: ingen flyttes inn i bildet (0), en nisse bak skjermen
    er tilbake raskt (p90 3,4 s, lengst 9,7 s), hver kjelke vinner 17–33 % (MIDDELS 24,3 / 20,0 / 27,7 / 28,0), renn
    p50 71,4 s, flokken p50 15,9 m. terrain/physics/progress ALL OK.
  - **race_net_test** (vert + gjester i rammer i samme nettleser) ALL OK: rom og kode via meglerne, kjelkevalg,
    samme løype, nedtelling i takt, samme resultat hos alle, omkamp, gjest som går (CPU tar over), verten stenger.
  - Ikke prøvd på ekte separate enheter ennå (bare rammer på samme PC). Håndtrykket trenger internett (meglerne);
    spilltrafikken går direkte på hjemmenettet. Playwright-testene (`browser_test.py`) ikke kjørt (ikke installert).
- 2026-12-14 (økt 25, branch `flerspill`): Erlend spurte om flerspill over internett. `?v=6`, SW-cache `luke3-v6`:
  lobbyteksten anbefaler fortsatt samme wifi, men sier at det går over internett når alle har egen IP-adresse;
  «fikk ikke kontakt» → «Prøv på samme wifi»; feilmeldingen fra forrige rom står ikke lenger oppå overskriften på
  lave skjermer. `race_net_test` fikk `?lag/jitter/loss`. Med 60–100 ms per strekning og 3 % tap: ALL OK (samme resultat,
  omkamp, verten stenger), rettelser ved øyeblikksbilde snitt 0,045 m, p99 0,45–0,48 m, maks ~2 m (se «Over internett»).
- 2026-12-14 (økt 25, forts.): Erlend: å bli truffet bakfra må gi mer fart; han landet på fronten av en motstander og
  ble kastet bakover. `?v=7`, SW-cache `luke3-v7`.
  - Kollisjonsboksene stemte med tegningene; feilen var spretten: 4,5–7 m/s rett opp i ~1,2 s, og i nedoverbakke kjørte
    den under fra imens (landing på fremre halvdel endte 1–4 m bak). Nå `STOMP` (fremre halvdel = kick fram, bakre =
    brems, lavt hopp langs bakken, samme kjelke igjen innen 0,4 s gir ikke nytt kick) og `BUMP` (den foran får hele
    støtet + inntil 1,5 m/s dytt, «DYTT!»). Se NISSERENNET. Nye enhetstester i `race_test.js`: truffet bakfra (8 → 12,2
    m/s), landing fremre/bakre halvdel i nedoverbakke (18 + 16 landinger, alle på riktig side når de er nede igjen).
  - `race_test.js 600` (LETT / MIDDELS / VANSKELIG, før → etter): rennet 70,6 → 63,3 / 71,4 → 63,2 / 71,9 → 63,5 s
    (færre stopp), noen sparker i gangfart i en bakke 26,8 → 5,0 / 29,8 → 3,5 / 31,4 → 3,8 %, lederskifte i bakkene
    29 → 19 / 27,5 → 18 / 27 → 17 % (de høye sprettene over lederen er borte; dyttet bakfra alene gir +2,6 poeng, målt
    med det skrudd av), alle kjelker vinner 20–32 % (VANSKELIG: AKEBRETT 32 %, før 23 % — innenfor 17–33, følg med).
    `race_net_test` med 60 + 0–40 ms og 3 % tap: ALT OK, rettelser snitt 0,053 m, p99 0,45–0,47 m.
- 2026-12-14 (økt 26 forts., branch `flerspill`): **Gjeninnkobling i NISSERENNET PÅ NETT** (se avsnittet; `net.js`
  felles med luke 4 og 6). `racenet.js`: `peerAway/peerBack`, `hostAway/hostBack`, `a` per plass i lobbyen, `startMsg`
  sendes igjen, `start` for samme renn ignoreres, lobbyen sender en som kommer tilbake fra et renn til lobbyen.
  `racescenes.js`: `onNetAway` (CPU-nisse på plassen, `away[]`, tikker), `onNetBack` (start, `cpu`, `over`/`res`/
  `podium` etter tilstand), `onNetHostBack` → `resync` i `loadSnap`, `drawAway`, BORTE · CPU i hjørnet, `res` som
  kommer igjen viser ikke resultatet på nytt. `race_net_test.html` fikk `&drop=guest|host[&black=ms]` (fremdriften
  i mørket sammenlignes med de andres, for tre kopier i én side går saktere enn sanntid; målingene hopper over bruddet).
  `?n=2&drop=guest`: ALT OK (merket etter 5,0 s, CPU på plassen, tilbake 2,4 s etter, kopiene like 0,00 m, hoppene telles
  igjen, rettelser p99 0,07 m). `?n=2&drop=host`: ALT OK (tilbake 2,4 s etter, 0,00 m, p99 0,08 m). NB: en test i en
  bakgrunnsfane i nettleserpanelet går i sakte film og feiler (bare kjør den i fanen som vises).
  - Sett i nettleser under bruddet: det røde feltet (`G.safe.t + 132u`) dekket gjestens egen kjelke og kantpila i et
    lite vindu → flyttet opp rett under pauseknappen (`96u`); tikkeren flytter seg ned under feltet så lenge det vises.
  - Etter siste `net.js` (DEAF, hilsen via sentralene): `drop=guest` ALT OK (tilbake 3,7 s etter, 0,00 m, hoppene
    når fram igjen), `drop=host` ALT OK. `race_test.js 600` ALL OK (vinn 20–32 % på alle nivåer; med bare 60 renn per
    nivå kan VANSKELIG havne utenfor 17–33 % av tilfeldighet — kjør med 600).
- 2026-12-15 (økt 27, branch `flerspill`): Erlend: «får de to største kjelkene i nisserennet til å hoppe over hverandre
  på flat mark? … tydeligere fargeforskjeller». Svar: nei (se «Bukkesprang» under Hopp) → **bukkesprang** (`VAULT`,
  `vaultOf`, hendelse `vault`, «BUKK!»), CPU-ene bruker det; **frakk i plassens farge** (`COATS`, `coat` i `G.SEATS`,
  `bodyPart` har frakken i nøkkelen, kroppsbuffer 120). `?v=11`, SW-cache `luke3-v11`. `race_test.js` fikk
  bukkesprang-sjekker (1152 av 1152 forsøk lander foran, ingen fartsgevinst; RATTKJELKE over RATTKJELKE 0,36 m foran)
  og teller bukkesprang; vault-par er unntatt «to kjelker i hverandre». `race_test.js 600` ALL OK: vinn 21,0–30,5 %
  (LETT), 23,2–27,0 % (MIDDELS), 23,3–26,5 % (VANSKELIG); 0,7–1,7 bukkesprang per kjelke per renn (flest for de små).
  Med 120 renn bommet LETT én gang (AKEBRETT 35 %): tilfeldighet, 600 er innenfor. progress/physics/terrain ALL OK
  (KJELKETUR har fortsatt rød frakk). `race_net_test.html?drop=guest&lag=60&jitter=40&loss=0.03`: ALT OK (tilbake 2,4 s
  etter, 0,00 m, p99 0,45 m med tap og forsinkelse). Sett i nettleser (skjermbilde i hodeløs Edge): fire tydelig
  forskjellige frakker i rennet og på oppsettet, et bukkesprang (GULL TREKJELKE over BLÅ TREKJELKE) med «BUKK!».
- 2026-12-15 (økt 28, branch `flerspill`): Erlend: «Nisserennet digger jeg, men … 1. nesten umulig å hoppe over en
  foran … gliden på snøen er litt for god … 2. snøen bremser for hardt over de små kulene … 3. gjør bakken litt lengre
  og med noen brattere partier og lag starten om til en hoppbakke (granåsen)». Versjon 1.5.0, `?v=12`, SW-cache
  `luke3-v12`, nettrommet heter nå `luke3-renn-2` (en eldre kopi møter aldri en ny i et rom).
  - Målt først (verktøy i scratch: `bump_probe`, `race_trace`, `vault_probe`, `lag_probe`): i rennfart letter kjelkene
    fra hver kul (~360 ganger per renn) og mistet 2–20 m/s i landinger i nedoverbakke; innhentingens ×4,5 for lederen
    slo inn på alle oppoverkanter (hoppkanter, i lufta) — derav bremsingen. Bukkespranget: et trykk tett bak noen kom
    forbi i 24 % av tilfellene (vinduet 0,8–1,55 m var for trangt; den som tok igjen dunket borti først, så landet et
    vanlig hopp på ryggen).
  - 1: vinduet større og fartsavhengig, farten regnet på den faktiske bakken (`vaultVx`), BLOKK (`block`, CPU 12/25/40 %),
    rennsnø `MU` 0,045. Nå 59 % forbi, 85–96 % fra 0–2 m bak når man er raskere. 2: landinger beholder farten (utenom
    motbakkefronter), innhentingens motbakke-ganger bare i ekte motbakker (`T.climbAt`). Tap i landinger per km
    510 → 2 J/kg, største tap per landing utenom motbakker 20 → 0,3 m/s. 3: 1400 m, `steep` (minst ett per 400 m,
    2–5 per renn), hoppbakken GRANÅSEN (se avsnittet), hopplengden i pop-up og på resultatlista.
  - `race_test.js` fikk: bratte partier og hoppbakken i hver løype, ny vindusformel, tregere bak får ikke bukkesprang,
    blokk innen 0,35 s / ikke senere, små humper (2794 landinger: tap ≤ 0,36 m/s, gevinst ≤ 0,06), hoppbakken (rides
    30–32 m, trykk på kanten 50–51 m for alle fire kjelker, CPU-ene trykker), «lederen passeres i lufta» fra 4 % (6,1 %
    på LETT). `race_test.js 600`: LETT vinn 23,0–26,3 %, MIDDELS 22,5–28,8 %, VANSKELIG 23,0–28,5 % — ALL OK; renn
    ~76 s; 3,2–5,3 bukkesprang per kjelke per renn. terrain/physics/progress ALL OK.
  - `race_net_test.html`: ALT OK; med `?n=2&lag=60&jitter=40&loss=0.03` ble rettelsene p99 0,51–0,63 m (før 0,45–0,47):
    et bukkesprang eller en blokk som når gjesten 60–100 ms sent, gir et glid på opptil ~2 m ved neste snapshot, og
    bukkesprang er nå ~3 ganger så vanlige (målt i node med 80 ms: 175 av 258 rettelser over 0,5 m kom etter et
    bukkesprang). Grensen med forsinkelse er 0,75 m (uten forsinkelse fortsatt 0,5; der er p99 0,07 m). Samme resultat
    hos alle.
  - Sett i hodeløs Edge (1280×800 og 800×1280): stillaset og portalen ved start, unnarennet, hoppkanten, svevet over
    tavlene med K 50, dommertårnet og lysmastene, «43 m» / «54 m!», bratte partier, resultatlista med HOPP. Portalen er
    flyttet så skiltet ikke dekker banenavnet under nedtellingen; et starthus på toppen ble fjernet (kameraet viser
    aldri toppen). Ikke prøvd på ekte enheter.

---

# 🎁 Luke 4 — HEIMOVER (nattkjøring hjem til jul, branch `luke4`)

> Bakgrunn: Erlend ønsket seg noe «outside the box: what might someone my age, background and interests be — and
> have been — interested in?». Han vokste opp med Amiga og 80/90-tallsarkader, spiller på PC, har gode åpne
> hodetelefoner, kjører elbil og leter etter en brukt sportsbil (manuell, 250+ hk, coupé; midtmotor flat-sekser fra
> slutten av 2000-tallet eller rekkesekser-coupé fra M-avdelingen på midten av 2000-tallet). Lærdom fra lukene før:
> virtuell stikke på nettbrett er håpløst, flipperhalvdeler og én-knapps-kjelke fungerte. Luke 4 er derfor en
> arkade-racer i ånden til sittende 80-tallsarkader (sjekkpunkt med ekstra tid, veivalg, bilradio), styrt med to
> skjermhalvdeler, og med fire fiktive biler som lyder som det de er inspirert av.

## Hva
**HEIMOVER** — en original pseudo-3D-arkaderacer: julaften, kveld, du kjører fra Oslo hjem til Trondheim før
midnatt. Fem etapper per tur, to ruter (veivalg ved Kolomoen): **E6** langs Mjøsa, opp Gudbrandsdalen og over
Dovrefjell, eller **Rv3** gjennom Glomdalen, Østerdalen og over Kvikne. Begge møtes i Ulsberg; siste etappe går via
Berkåk og Støren inn i Trondheim forbi Nidarosdomen og ender i en snødekt rekkehusgate med varme vinduer, pipe-røyk,
krans på døra og stjerne i vinduet. Alt er originalt: navn, biler (ingen merker/logoer), grafikk, musikk.

## Rammer
- Ligger i `luke4/` (selvstendig: `index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest` med `scope`/`start_url`
  `./`, `sw.js` med scope `./` og cache-prefiks `luke4-` som bare rydder egne cacher). Ingenting importeres utenfra.
- Vanilla HTML/CSS/JS, klassiske script-tags, ingen build. **Verden i WebGL 1** (ett lerret, nesten alt i ett
  batch-kall), grensesnitt/HUD på et 2D-lerret over. Uten WebGL vises en melding med lenke til kalenderen.
- Lagring med prefiks `l4_` (+ minne-fallback): `settings`, `progress`, `run` (lagret tur for FORTSETT).
- Kjør lokalt: `python3 -m http.server 8107` i repo-roten → `http://localhost:8107/luke4/`. `?fresh=1` nullstiller,
  `?fps=1` FPS-måler (eller fem trykk på versjonsnummeret i INNSTILLINGER).
- Norsk tekst i menyene. KALENDER-knappen og Android-tilbake fra tittelskjermen går til `../`.

## Kontroller
- **Touch:** hold venstre halvdel = styr til venstre, høyre halvdel = høyre, **begge = brems** (som flipperne i
  NORDLYS). Gassen er automatisk. Styringen glattes (en holdt finger ramper inn på ~0,15 s), så av/på-touch gir mykt
  ratt. Pauseknapp oppe til høyre, radioen nede til høyre (trykk = neste kanal med radiostøy imellom).
- **Manuell girkasse** (GIRKASSE i innstillingene eller GIR-knappen i garasjen): små skiftehendler **−/+** i de øvre
  hjørnene på touch, Q/E (Z/X, Ctrl/Shift) på tastatur, LB/RB på spillkontroll. Turtallssperre (drivstoffkutt),
  nedgiring som ville overturtet nektes med pip, automatisk mellomgass på nedgiring (med flammer fra eksosen).
- **Vipping** (STYRING: VIPP BRETTET): helningen styrer (kalibreres ved start), et trykk hvor som helst bremser.
- **Tastatur:** piler/WASD styrer, mellomrom/↓/S bremser, R/Tab radio, P/Esc pause. **Spillkontroll:** venstre
  stikke (analog), LT/B brems, LB/RB gir, Y radio, Start pause.
- Android-tilbake = pause/fortsett i kjøringen, tilbake i menyene, kalender fra tittel. Pause når appen skjules.
  Turen lagres hvert 2. sekund → tittelen viser **FORTSETT TUREN** etter omlasting.

## Ruta og etappene (`js/data.js` `G.LEGS`)
Hver etappe er 4,6–5,2 km spillvei (1150–1300 segmenter à 4 m) med ekte stedsnavn på skilt og bannere, og
dashbordet teller ned ekte kilometer til Trondheim. Tidene er kalibrert med botene (se Verktøy).

| Etappe | Fra → til | Tid | Utseende og nikk |
|---|---|---|---|
| OSLO – KOLOMOEN | Oslo → Kolomoen (E6, 112 km) | 95 s | byen med tårn og opplyste vinduer, to tunneler, natriumlys, våt asfalt med lysrefleksjoner, Gardermoen (tårn, terminal, rullebanelys), Minnesund bru, fire reklametavler, veivalg med skiltportaler og krasjpute |
| MJØSA | Kolomoen → Lillehammer | 95 s | frossen Mjøsa til venstre, så til høyre etter Mjøsbrua (lys på brua), måne, Vikingskipet ved Hamar, hoppbakkene ved Lillehammer |
| GUDBRANDSDALEN | Lillehammer → Dombås | 96 s | dalgårder (røde låver, hvite hus), bratte fjellsider, snøvær, Ringebu stavkirke i flomlys, opplyste nedfarter ved Kvitfjell, en tunnel |
| DOVREFJELL | Dombås → Ulsberg | 92 s | snaufjell under nordlys, snøfokk, tette brøytestikker, moskus i det fjerne, brøytebil med oransje blinklys, Kongsvoll, Drivdalen ned, Oppdal |
| GLOMDALEN | Kolomoen → Koppang (Rv3) | 81 s | Elverum og bru over Glomma, skog, tømmerbiler og tømmerstabler, elgfareskilt, tett snøvær |
| ØSTERDALEN | Koppang → Tynset | 81 s | klar kuldenatt (−31 °C), mye stjerner og måne, frossen elv, Rondane-aktige topper, svakt nordlys |
| KVIKNE | Tynset → Ulsberg | 83 s | høyfjellsskog og myr, nordlys, brøytebil, Kvikne kirke, moskus |
| TRONDHEIM | Ulsberg → Trondheim | 96 s | Berkåk, Støren, motorvei med to tunneler, byen med Tyholttårnet (rødt lys) og Nidarosdomen (rosevindu), rekkehusgata VINTERVEGEN; mål = HJEMME-portalen |

- Klokka (julaften) starter 17:05 og når midnatt akkurat når all mulig tid på turen er brukt — å komme hjem er altså
  det samme som å komme hjem før midnatt. Botene kommer fram 22:40 i snitt (senest 23:01).
- Tiden går ut → «KLOKKA BLE MIDNATT» → **FORTSETT ETAPPEN** (start på etappen med etappens tid; telles som
  fortsettelse) eller MENY.
- **FRI KJØRING:** hver etappe som er nådd på en tur (Oslo alltid), egen etappetid og rekord, ingen nedtelling.
  Banen får neste etappe hengt på så det er vei bak målportalen.

## Bilene (`G.CARS`)
| Bil | Arketype | Effekt / vekt | Driv | Toppfart | 0–100 / 0–200 (på snø) | Lyd |
|---|---|---|---|---|---|---|
| JERV | midtmotor flat-sekser, coupé | 295 hk / 1340 kg | bak (60 %) | 290 | 5,4 / 12,0 s | bokser-knurr: banker i ulik takt gir halv-ordens-komponent |
| FALK | langt panser, rekkesekser, dobbel boble | 343 hk / 1420 kg | bak | 296 | 6,2 / 13,4 s | glatt og rå rekkesekser til 8000, lysest, mest knatter |
| ØRN | fireseter-coupé, rekkesekser | 343 hk / 1570 kg | bak | 286 | 6,1 / 13,5 s | samme motor, mørkere og roligere |
| STILLE | stor elektrisk GT | 600 hk / 2250 kg | fire | 250 (sperret) | 3,0 / 7,0 s | motorhyl, tannhjulssang, svak vekselretter, regen |
Hver bil har fem farger (lagres per bil). Tallene i garasjen (EFFEKT, VEKT, TOPPFART, GREP I SNØ) regnes fra modellen.

## Kjøring (`js/sim.js`, ren logikk, kjører i node)
- Fast steg ≤ 1/120 s. Motor: dreiemomentkurve, seks gir + utveksling, hjulradius, clutchslur fra start (~3600 o/min),
  trekkraftgrense på snø per drivhjul (firehjulstrekk vinner starter), luftmotstand, rulle, bakker. Arkadefaktorer
  `K_ENG` 1,8 / `DRAG_K` 1,7 / `MU_LONG` 1,05 så tallene over blir arkade-raske men troverdige.
- Automat: opp ved rødt felt, ned ved lavt turtall (tidligere ved bremsing, med mellomgass). Skiftetid 0,13–0,17 s
  med momentkutt. Turtall alltid mellom tomgang og sperre (testet).
- Sving: styringen bestemmer ønsket sidefart; svingen drar bilen utover (78 % av ekte sentripetal + en linje som
  driver utover over 0,42 s), så man må styre inn i svingene. Over dekkgrensen sklir bilen og mister fart («scrub») —
  derfor er automatisk gass rettferdig. FALK sklir mest, STILLE minst.
- Brøytekant: utenfor veien bremser snøen kraftig (ned mot ~85 km/t) og lener bilen tilbake mot veien; ytterst en
  vegg. Rekkverk på motorvei/bru/tunnel med skrapelyd. Glatt asfalt/slaps/pakket snø gir ulikt grep.
- Trafikk: personbiler, stasjonsvogn, SUV, varebil, trailer, tømmerbil, buss og brøytebil i vår retning, møtende
  biler på tofeltsveier. Alle holder til høyre så det er plass til å smette forbi på midtlinja. Ingen «sperrer»:
  biler side om side over tid får ulik fart. Påkjørsel bakfra med fart = spinn (1,15 s, fart halveres), sniking =
  sideveis dytt, dult bakfra = bilen legger seg bak. Slipstrøm 2–30 m bak store kjøretøy (−45 % luftmotstand).
- Veivalg: veien blir fire felt før Kolomoen; ved splitten bestemmer hvilken side du er på ruta (E6/Rv3), den andre
  grenen tegnes som «spøkelsesvei» som svinger bort, krasjpute i midten. Banen bak splitten byttes mens du velger.
- `G.Bot` (tester og tittelskjerm): «good» velger posisjonen med mest fri vei (felt eller midtlinja), mater
  svingdraget forover, bremser for for krappe svinger og når den er sperret inne; «lazy» ser trafikk sent, tenker
  hvert 0,3 s, styrer slurvete og bremser aldri. Begge styrer digitalt som en finger (venstre/høyre/ingenting).

## Lyd (`js/audio.js`, `js/engine-worklet.js`, `js/music.js`)
- **Motor = AudioWorklet-synth** (fallback: to sagtenner gjennom lavpass). Veivakselen går med turtallet; seks
  tenninger per syklus sender korte trykkpulser (med litt forbrenningsstøy) inn i en resonatorbank (eksosrør,
  lyddemper, karosseri) og en lavpass som åpner seg med last og turtall. Bank-ubalanse 0,78 for flat-sekseren gir
  bokser-knurret (halv-ordens-komponent 0,41 av tenningsfrekvensen ved 3000 o/min mot 0,03–0,06 for rekkeseksene),
  innsug som brøler med last, ventiltog, på motorbrems knatter og smell (mest FALK/JERV). Konfig sendes som
  `processorOptions` (en melding kunne komme for sent i en offline-rendring). Elbil: motorhyl (2,4× omdr.), tannhjul
  (7,1×) med sidebånd, lav brumming, svak vekselretter, ulik tone ved regen.
- Målt (offline FFT): tyngdepunkt i spekteret 330–410 Hz på tomgang, 0,9–1,2 kHz ved 3000 o/min full last,
  1,3–2,1 kHz ved 6500 (FALK lysest, ØRN mørkest).
- Dekk (knas på snø, sus på våt asfalt), vind, skrens, brøytekant, slipstrøm-sus, tunnel-ekko (generert romklang som
  motoren og dekkene sendes inn i), krasj, rekkverk, sjekkpunkt-bjeller, nedtellingspip, varselpip de siste 10 s.
- **Radio:** FJELL FM 89,7 «FJELLOVERGANG» (solfylt kjøremusikk, D-dur 128 bpm), STJERNE 104 «SNØ PÅ PANSERET»
  (koselig julesving, G-dur 104 bpm med bjeller), MØRKETID 98,4 «NATTMIL» (synthwave, a-moll 100 bpm), og RADIO AV
  («bare motor»). Bilhøyttaler-EQ, radioen dukker inntil −25 % når motoren jobber og mer i et krasj.
- Kompressor + limiter. Offline-målt: motor −19…−23 dBFS RMS, radio −23…−26, sammen ~−18,5, topp ≤ 0,6, 0 klipp.

## Grafikk (`js/gl.js`, `js/render.js`, `js/art*.js`)
- **Pseudo-3D som på 80-tallet, tegnet med moderne midler:** 4 m-segmenter, kurver akkumulert, bakker projisert,
  tegnet fra langt til nært i ett WebGL-batch (premultiplisert alfa: farge med alfa 0 = additivt lys i samme kall),
  så bakketopper skjuler det bak. Teksturkoordinater med q = 1/dybde gir perspektivriktige veistriper.
- **Lys per piksel** på vei, snø, brøytekanter, rekkverk og tunnelvegger: billysene (kjegle som følger veien litt
  foran bilen + skrensvinkel), lyktestolper og tunnellys som periodiske lyspunkter (to soner som uniform, ingen lys-
  lister), refleksjoner av lyktene i våt asfalt, glitrende snøkrystaller i lyskjeglen, myk tonekurve, tåke. Sprites
  får lys fra samme modell beregnet i JS per sprite; vinduer, lykter, baklys og nordlys er selvlysende.
- Ett atlas 4096×2048 med mipmaps, malt én gang ved oppstart (~200 ms her): veistriper per underlag og feltantall,
  brøytekant, maling, rekkverk, viltgjerde, tunnelvegg/-tak, trær (gran ×3, bjørk), busker, steiner, varder,
  bergvegg, moskus, brøytestikker og kantstolper (med reflekser som lyser opp i billysene), lyktestolper, skilt
  (elgfare, fart, tunnel, blanke skilt + E6/3-skjold + piler), glyf-font for stedsnavn og avstandsskilt, fire
  reklametavler (MØRKETID IMPERIAL STOUT, BOXING DAY '91, NORDLYS, KJELKENATT), hus/låver/hytter/butikk/blokker/
  kontor/hangar/rekkehus/«hjem» (vinduer som egne glødekvadrater), landemerker, trafikk i tre lag (karosseri som
  farges, detaljer, lys).
- **Spillerens bil** males større i egen tekstur (4096×1024): fem giringsposer bakfra + lyslag; bremselys, tredje
  bremselys, eksosflammer, kondens i kulda, refleks i våt vei.
- Per etappe males himmel (1024×512, stjerner, måne, Melkeveien, skyer, bylys) og to fjellag (2048×512, sømløse,
  verdistøy for fjell, skogkant, lys i grendene); neste etappes lag males en bit per bilde før sjekkpunktet og tones
  inn over 2,2 s. Nordlyset er et 192×48-bilde regnet ~20 ganger i sekundet og strukket.
- Snøfall i kamerarommet som striper som suser forbi i lyskjeglen, lyskjegler i snøværet, snøfokk lavt over veien,
  snøsprut i brøytekanten, røyk fra pipene, snøsky bak brøytebilen.
- **Kvalitetstrinn og AUTO som i KJELKENATT** (`G.QSTEPS`): HIGH DPR 2 / 3,4 Mpx / 250 segmenter, MEDIUM 1,5 / 2,4 /
  215, LOW 1,2 / 1,5 / 185 (færre fnugg/partikler, nordlys sjeldnere, ingen vignett), LOWEST 1 / 1 / 160. AUTO
  starter på MEDIUM med touch. FPS-måleren viser fps, p95, JS-tid, trinn, lerret, veilengde og antall firkanter.

## PÅ NETT (fra økt 25, `js/net.js` + `js/racenet.js`)
- Kappkjøring på én etappe, hver på sin enhet, opptil fire (samme oppsett som NISSERENNET PÅ NETT og KAPPFLYGING).
  Tittel → PÅ NETT → LAG ROM gir en firesifret kode; de andre trykker BLI MED og taster den. Hver tar med seg
  **navnet fra kalenderen**, bilen og fargen fra garasjen (kan byttes i lobbyen med BIL/FARGE-knappene; garasjevalget
  følger med). Verten velger etappe (alle åtte, ikke låst), TRAFIKK PÅ/AV, CPU ROLIG/RASK og om hver ledig plass er
  CPU eller AV, og trykker KJØR!. CPU-sjåførene heter NISSEN/REVEN/ELGEN (SANTA/THE FOX/THE MOOSE på engelsk) og
  kjører `G.Bot` «lazy» (ROLIG) eller «good» (RASK) hos verten. En gjest som faller ut blir CPU i lobbyen.
- **Hver enhet kjører sin egen `G.Drive`** (fri kjøring, mål ved første sjekkpunkt) med samme seed og etappe, men sin
  egen trafikk rundt seg; styringen kjennes som alene. Nedtellingen følger vertens klokke (`room.now()`), alle starter
  i samme bildeutsnitt. Startoppstillingen trekkes hvert løp (2×2: to side om side, andre rad 10 m bak; på tofeltsvei
  står den venstre på midtlinja, klar av møtende trailere).
- 20 ganger i sekundet sender hver bil `[z, x, v, yaw, flagg (brems/spinn/i mål), side i veivalget, T]` til verten,
  som sender alles til alle (sine egne CPU-biler med). **De andre tegnes «nå»**: siste melding ført fram med farten
  og glidd inn (5/s langs veien, 10/s sideveis), ikke bak i tid som i KAPPFLYGING — i et billøp betyr 140 ms bak
  5–6 m feil plass. `render.js` tegner dem som halvstore malinger av bilen deres i riktig farge (`A.paintCar(id,
  farge, 0,5)`, én tekstur per bil+farge, `G.render.setOthers`), sortert inn i trafikken per segment, med lys,
  bremselys og navnelapp i spillerens farge (gull/blå/grønn/rosa). I veivalget ved Kolomoen kjører hver sin gren;
  en bil på den andre grenen tegnes på den grenen.
- **Dytting, ikke krasj** (`G.Drive.stepOthers`, `d.others`): hver enhet flytter bare sin egen bil. Inn i noens
  hekk = legg deg bak i deres fart −1 m/s; truffet bakfra = deres fart +0,8; sideveis = sprett ut og −1,5 % fart.
  Biler som er i mål eller på den andre grenen dyttes ikke, og en bil i mål forsvinner 2,5 s etter streken.
  Fra økt 26: en bil vi ikke har hørt fra på `STALE` 1 s er ikke fast (den står der den sist ble sett og ville holdt
  igjen den som kommer bak), og to biler mer enn `DEEP` 2,2 m inni hverandre skilles etter plassnummer (`d.seat`, den
  laveste er foran; bare farten justeres, ingen flytting). Før kunne begge se den andre en halvmeter foran seg, legge
  seg bak og bremse ned til den, om og om igjen til stopp — og videre bakover (simulert: −7 km på 8 s).
- **Strikk** (fra økt 27, `CU`/`G.DRIVE_CU` og `catchup()` i `sim.js`): bilene er ulike (uten trafikk og med like
  sjåfører er JERV raskest på en etappe og STILLE, sperret på 250, tregest — ca. 4 s og opptil ~300 m mellom beste og
  dårligste bil per etappe; med trafikk vinner STILLE på akselerasjonen). Hver enhet regner strikken for sin egen bil
  (og verten for CPU-ene) fra der den tror de andre er (de som er i mål eller ikke er hørt fra på 1 s teller ikke):
  bak lederen mindre luftmotstand (opptil −35 %) og et ekstra skyv på gassen (opptil 2 m/s², ikke forbi en sperre),
  fullt 150 m bak; lederen litt mer motstand (+6 %) og −0,2 m/s², fullt 100 m foran nestemann. STILLEs sperre flyttes
  opp med 1/√(motstandsfaktoren), opptil 310 km/t. Toppfart alene / langt bak / langt foran: JERV 289/307/277, FALK
  295/323/282, ØRN 285/331/272, STILLE 250/310/243 km/t (bensinbilene stopper på turtallssperren). Kjører man alene,
  er alt som før. Målt med fire like sjåfører («good»-boten, 48 løp på alle åtte etapper): først til sist over streken
  p50 fra 10,2 til 4,8 s med trafikk og fra 5,0 til 1,5 s uten; et spinn koster ~360 m uten strikk (tas aldri igjen
  mot en like rask bil) og ~180 m med, tilbake innen 30 m etter ~27 s. Vinnerandel per bil med trafikk 19–29 % (før
  9–53 %), uten trafikk vinner STILLE fortsatt sjelden (ligger p50 1,3 s bak).
- **CPU-ene kjører forbi spillere** (fra økt 27): `G.Bot` regner de andre bilene i løpet (som kjører, på samme gren)
  som trafikk når den velger felt og bremser. Før la de seg i hekken på den foran og ble der.
- Plasslista øverst til venstre (navn, ▲/▼ meter til deg, eller tiden i mål), «KLAR …» før 3-2-1, «I MÅL!» med
  plass, «Løpet stenges om N s» (45 s etter den første), resultatkort (plass, navn, bil, tid, + etter vinneren,
  «IKKE I MÅL (n m)»). Verten: STENG / NY ETAPPE / OMKAMP; gjesten: FORLAT. Pauseknappen åpner en meny der løpet
  går videre (unntatt når verten kjører alene mot CPU: da er det pause). Rekorder lagres ikke fra nettløp.
- **Gjeninnkobling** (fra økt 26; felles del i `net.js`, se KJELKENATT → NISSERENNET PÅ NETT): mister en gjest nettet,
  tegnes ikke bilen dens lenger og ingen dyttes av den, de andre får «X mistet nettet …» og plasslista viser BORTE …;
  gjesten kjører videre alene med rød linje «Mistet nettet – kobler til igjen …» / «Kjør videre! N s» (uten kontakt
  vises de andre der de sist var, og dytter ikke). Mister verten nettet, kjører alle videre hver for seg. Ved retur
  glemmer verten bilens siste posisjon (neste melding setter den riktig) og sender start, resultater, `gone`/`away`
  stille og `over` hvis løpet er slutt; gjesten sender `fin` på nytt om den kom i mål mens den var borte. `start` som
  kommer igjen i samme løp (samme seed og `at`) ignoreres.
- All tekst på norsk og engelsk (`KAL.t`).

## Arkitektur (`luke4/js/`)
- `core.js` — `G`, utils, lagring, innstillinger, skjerm (WebGL- og 2D-lerret), kvalitet/AUTO, scener, løkke.
- `data.js` — biler, biomer (veitype, underlag, felt, lykter, kurver, bakker, trær og ting), etapper, ruter, radio.
- `track.js` — veibyggeren (seedet, deterministisk): biomer per segment, tunneler/bruer, kurver i myke seksjoner med
  grenser, bakker (kontrollpunkter + flating ved tunneler/bruer/veivalg/mål), bredder, lyktesoner, ting langs veien,
  stedsskilt, landemerker, veivalget, målportalen, rekkehusgata. `G.Track` setter etapper sammen.
- `sim.js` — `G.Drive` (bil, gir, grep, kanter, trafikk, kollisjoner, slipstrøm, veivalg, klokke, sjekkpunkter,
  lagring/gjenoppretting) og `G.Bot`. `progress.js` — opplåsing, rekorder, totaler, lagret tur.
- `gl.js` — WebGL-batcher og shaderen. `render.js` — kamera, projeksjon, vei, kanter, rekkverk, tunneler med
  munning (fjellside i fliser med snø og granskog på toppen), sprites, skilt med glyftekst, portaler, trafikk, bilen,
  partikler, snøfall. `art.js`/`artcar.js`/`artsky.js` — all maling.
- `audio.js`, `engine-worklet.js`, `music.js` — lyd. `input.js` — pekere, taster, spillkontroll, vipping.
- `ui.js` (fra KJELKENATT: tekst, paneler i ni biter, knapper, ikoner, ny krom-logo, FPS-måler), `hud.js` (dashbord),
  `drive.js` (kjørescenen), `scenes.js` (tittel med bot-kjøring bak, garasje, radio, fri kjøring, rekorder,
  innstillinger, slik kjører du, `view` for verktøyene), `main.js`.
- `net.js` (lik fil i luke 3, 4 og 6) og `racenet.js` — PÅ NETT: økta (`G.RaceSession`), lobbyen (`netLobby`) og
  løpet (`netDrive`, låner styring/radio/bannere fra `drive`). `lang.js` — navn og språk fra kalenderen.

## Verktøy (`luke4/tools/`)
- `http://localhost:8000/luke4/tools/race_net_test.html?n=1..3[&leg=mjosa][&leave][&lag=60&jitter=40&loss=0.03]
  [&lang=en][&traffic=0]` — PÅ NETT ende til ende i én side: vert og gjester i hver sin ramme, navn (også
  «Åsmund-Ødegård» og «Ola <b>»), bilbytte i lobbyen, etappe, startoppstilling uten overlapp, start i takt, «good»-
  boten kjører alle (gjennom scenens styring), hvor nær de tegnede bilene er sannheten, likt resultat overalt, gjest
  som går, omkamp, verten stenger. `window.result = { ok, lines }`. Fra økt 26 `&drop=guest|host[&black=9000]`: den
  enheten mister nettet midt i løpet (datakanalene sender/tar imot ingenting, sentralene stenges og kan ikke åpnes),
  så sjekkes at de andre merker det og venter, at den kjører videre alene, at den kobler seg til igjen med samme plass,
  og at de andre ser bilen der den er; målingene av de andre hopper over bruddet og 3 s etter (samme `drop`/`black` i
  luke 3 `race_net_test.html` og luke 6 `kapp_net_test.html`).
- `node luke4/tools/track_test.js` — alle etapper og begge ruter: ingen NaN, krumning innenfor biomets grense,
  stigning ≤ 8,5 %, bredder, lyktesoner, kjente sprites, deterministisk, skjøter, sjekkpunkter, veivalg, hjem.
- `node luke4/tools/sim_test.js [seeds=6]` — akselerasjon/toppfart/turtall/gir per bil, bremselengde, brøytekant,
  svingdrag og styring, for fort i krapp sving = skrens, påkjørsel = spinn, slipstrøm, strikken i nettløp (toppfart
  alene/bak/foran per bil, ingen virkning alene eller fra en bil i mål, et spinn tas igjen innen 35 s og aldri uten),
  CPU-en kjører forbi en annen spillers bil uten dult, manuell boks (sperre, opp,
  nektet ned), veivalg begge veier, snapshot; så «good»-boten hele turen med alle biler på begge ruter (marginer per
  etappe) og «lazy»-boten på etappe 1.
- `python3 luke4/tools/browser_test.py [mappe] [visninger]` — Playwright med WebGL (SwiftShader), ti oppsett
  (PC 1280×800 mus/tastatur, nettbrett liggende/stående, mobil liggende/stående med CDP-touch, og fra økt 18 fem
  Firefox-lignende høyder: 1280×690, 1280×640, 800×1180, 412×780, 915×360); knapper skal ligge på skjermen og ikke
  overlappe, resultatkortet mellom toppen og knappene; se loggen.
- `[L4_VIEWS=915x300,...] python3 luke4/tools/results_shots.py [mappe]` — resultatkortene (hjemme med 5 og 2
  etapper, tiden ute, fri kjøring) i ni størrelser: kortet over knappene, minste skrift ≥ 9 px, kontaktark per variant.
- `python3 luke4/tools/audio_test.py` — offline-rendring (ekte worklet + sequencer): nivåer og klipping.
- `python3 luke4/tools/perf.py [struping] [fixed|auto|cpu] [visninger]` — frametid med CPU-struping (`L4_Q`, `L4_LEG`).
- `python3 luke4/tools/shots.py` (kontaktark av alle etappene), `thumb.py` (lukebildet), `icons.py` (ikonene malt
  med spillets egen bil). Port fra `L4_PORT` (standard 8107).

## Logg
- 2026-12-12 (økt 17, luke 4): **HEIMOVER bygget fra bunnen** på branch `luke4` (fra main 32c959c), versjon 1.0.0,
  `?v=2`, SW-cache `luke4-v2`. Alt over er på plass: veibyggeren med åtte etapper og to ruter, kjørefysikk med automat
  og manuell boks, trafikk, slipstrøm, veivalg, nedtelling med sjekkpunkter og julaftensklokke, rekkehusgata hjemme,
  fri kjøring, rekorder, innstillinger, slik kjører du, PWA, ikoner, lukebilde `kalender/img/luke4.webp`.
  - **track_test** ALL OK: 8 etapper (4,6–5,2 km, minste radius 260–976 m, stigning ≤ 5,1 %), begge ruter (E6 25,2 km
    vei / 534 ekte km / 474 s på klokka, Rv3 24,8 km / 517 km / 436 s), etappe 1 lik på begge ruter.
  - **sim_test 6** ALL OK. 0–100 / 0–200 på snø: JERV 5,4 / 12,0 s, FALK 6,2 / 13,4, ØRN 6,1 / 13,5, STILLE 3,0 / 7,0;
    toppfart 290 / 296 / 286 / 250 km/t. Bremsing 200–0 120–230 m, brøytekanten tar 250 km/t ned under 120 på 4 s,
    svingdrag/styring, skrens og fartstap i for krapp sving, spinn ved påkjørsel, slipstrøm, manuell boks, veivalg,
    snapshot. «Good»-boten (alle fire biler × begge ruter × 6 seeds = 48 turer) kommer alltid hjem, p50 22:40, senest
    23:01; etappetider p50/p90 mot grensen: Oslo 73/83 av 95 s, Mjøsa 69/81 av 95, Gudbrandsdalen 79/84 av 96, Dovre
    76/80 av 92, Glomdalen 69/71 av 81, Østerdalen 68/71 av 81, Kvikne 71/73 av 83, Trondheim 79/85 av 96 (minste
    margin noensinne 5,5 %). Turtid p50 per bil 360–372 s (jevne). «Lazy»-boten fullfører etappe 1 24/24 (p50 74,5 s,
    ~21 s til gode). Første kalibrering ga for tette roadblocks og en bot som bremset for mye: trafikken holder nå til
    høyre på tofeltsveier (forbikjøring på midtlinja), biler side om side får ulik fart.
  - **browser_test** 254/254 sjekker i 5 oppsett, ingen konsollfeil (tittel → garasje → radio → nedtelling, hold
    venstre/høyre/begge, tastatur, mus, radiobytte, pause/Android-tilbake/skjult app, manuelle hendler og Q/E, nektet
    nedgiring, etappe i mål i fri kjøring, fortsett etter omlasting, veivalg til høyre = Rv3, tiden ute → fortsett
    etappen, hjemme → resultat og lagret tur slettet, menyer, innstillinger lagres, vipping av som standard,
    KALENDER/Android-tilbake → `../`).
  - **audio_test** ALL OK (ekte worklet offline): motor −19,2…−22,8 dBFS RMS, radio −23,0…−25,8, motor + radio
    −18,4…−18,6, topp ≤ 0,61, 0 klipp. Første versjon var for susete (spekteret med tyngdepunkt 4–5 kHz): to-polet
    lyddemper som åpner med last, mindre støy → 0,3–0,4 kHz på tomgang, 0,9–1,2 kHz ved 3000 o/min, 1,3–2,1 kHz ved
    6500. Funnet underveis: konfig som melding kom for sent i offline-rendring (stille) → `processorOptions`.
  - **Ytelse** (`perf.py`): JS + WebGL-kommandoer (lerret krympet, `cpu`) p50 0,8–1,0 ms per frame, p95 1,2–2,0 ms;
    med 4× CPU-struping p50 3–6 ms, p95 6–13 ms, frameintervall p50 16,7 ms i alle fire oppsett. ~2900 firkanter i
    3–7 tegnekall per frame. Full oppløsning på SwiftShader/llvmpipe (piksler på CPU, bare til sammenligning):
    nettbrett 1280×800@2 HIGH 267 ms (300 før bakken ble klippet ved brøytekantene), MEDIUM 183 ms, LOW 100 ms;
    mobil 412×915@2,6 HIGH ~100, MEDIUM 67, LOW 33 ms (KJELKENATT samme vei: 233 / 150 ms). AUTO starter på MEDIUM med
    touch. Ikke målt på ekte Tab S6 — be Erlend om `?fps=1`.
  - Skjermbilder sett på (`shots.py`-kontaktark av alle etappene, garasje/radio/pause/resultat i alle oppsett);
    rettet underveis: landemerker som var bredere enn avstanden til veien (Vikingskipet over veien), fjellsider med
    hard kant (myke kanter), tunnelmunning som ble lyst opp av tunnellysene (tunnellys lekker ikke ut), sky som
    gjentok månen, ØRN-maling som krasjet (delte baklys), veivalgbannere oppå hverandre, overlappende knapper i
    stående garasje, for små tekster i «slik kjører du» (bryting).
  - Kjent/videre: ekte Tab S6 og ekte spillkontroll/vipping er ikke prøvd; motorlyden er laget for hodetelefoner men
    bare analysert (spekter/nivå), ikke lyttet på; bilene er malt i 2D med fem poser (ingen full rotasjon i spinn —
    spinn vises som sleng); vinduer på bygninger er glødekvadrater; FRI KJØRING henger neste etappe på for veien bak
    målet. Mulig videre: flere landemerker (Holmenkollen nær), toget på Dovrebanen, kolonnekjøring bak brøytebilen,
    egne bilfarger i garasjen for trafikken, ghost-bil av rekordtur.
- 2026-12-12 (økt 18, luke 4 retting): Erlend kjørte hele turen hjem på første forsøk («føltes veldig som
  Lotus-spillene»). **Feil:** på Tab S6 i Firefox (synlig flate ~1280×690, verktøylinja tar høyde) lå etapperadene på
  «HJEMME TIL JUL!» oppå hverandre. **Årsak:** radhøyden ble regnet ut fra plassen som var igjen under en fast
  panelhøyde (`(ph - brukt - 70u) / (etapper + 1)`), og med lav skjerm ble den nesten null; skriften krympet ikke.
  **Retting** (versjon 1.0.1, `?v=3`, SW-cache `luke4-v3`):
  - Resultatkortet er nå en liste linjer som måles først (`resultItems`/`measureResults`/`layoutResults` i
    `drive.js`) og legges mellom toppen og knappene; alt skaleres sammen (k), kortet sentreres i ledig plass, og med
    mange etapper og lite høyde (eller småskrift under 9,5 px) går etappetidene i to kolonner. Knappene er lavere på
    lave skjermer. Gjelder hjemme, tiden ute og fri kjøring.
  - Samme mønster rettet andre steder: pausemenyen sentreres i høyden og PAUSE havner under tida øverst; rekorder
    regner radhøyde og skrift fra plassen; garasjekortet skaleres som helhet (og GIR-knappen flyttes) i lave/smale
    oppsett; innstillingene regner knapphøyde fra plassen ned til hjelpelinja; knapper med ikon tilpasser ikon og tekst
    sammen (HØR MOTOREN stakk ut i 412 px bredde).
  - **Firefox for Android-gjennomgang:** `roundRect` og `letterSpacing` hadde allerede reserve/vakt, ingen
    OffscreenCanvas/createImageBitmap/filter/`actualBoundingBox`, ingen WebGL-utvidelser, wake lock/vibrering/
    fullskjerm med vakt, `deviceorientation` uten tillatelse på Android, `beforeinstallprompt` finnes ikke i Firefox
    (da vises bare ingen INSTALLER-knapp). Lagt til: lyd låses opp også på `pointerup`/`touchend` (berøring på
    `pointerdown` teller ikke som brukerhandling i Firefox/spec), størrelsen tar `visualViewport` når den er mindre
    enn `innerHeight` (+ lytter på den), fullskjerm når man starter/fortsetter en kjøring på berøringsskjerm i
    nettleserfane (ny innstilling FULLSKJERM, standard PÅ, gjør ingenting i installert app), teksturer større enn
    `MAX_TEXTURE_SIZE` skaleres ned før opplasting. Ingen Firefox i sandkassa — testet i Chrome med Firefox-høyder.
  - **Tester:** track_test ALL OK, sim_test 6 ALL OK (samme tall som økt 17), audio_test ALL OK, browser_test
    569/569 sjekker i 10 oppsett uten konsollfeil, results_shots ALL OK i 9 størrelser + ekstreme (915×300,
    640×320, 1280×520, 360×560: to kolonner der det trengs). Skjermbilder sett på (resultatkort 2/5 etapper og
    tiden ute i alle størrelser, menyer, pause, garasje i Firefox-høyder).
- 2026-12-14 (økt 25, branch `flerspill`): Erlend: «legge til rette for samme flerspiller i heimover» → **PÅ NETT**
  (se eget avsnitt over): `net.js` kopiert inn (lik fil i luke 3, 4 og 6, kommentaren nevner nå alle tre),
  `racenet.js` (økt, lobby, løp), `G.Drive.stepOthers` (dytting mellom spillere), `render.js` tegner de andre som
  halvstore malinger av bilen deres (`A.paintCar(id, farge, k)` maler nå i skala k; `setOthers`, `ghostCar`, en bil
  nærmere kameraet enn vår tegnes etter vår), PÅ NETT-knapp på tittelskjermen, `net`-ikon, veivalgsbanneret i fri
  kjøring følger grenen man tok (viste alltid E6 før). `?v=4`, SW-cache `luke4-v4` (`net.js`, `racenet.js` og
  `lang.js` i `ASSETS`). Botenes etappetider målt for CPU-nivåene: «lazy» 68–100 s, «good» 71–89 s per etappe.
  - **Tester:** track_test ALL OK, sim_test ALL OK (tallene som før). `race_net_test.html?n=2` (Mjøsa, trafikk):
    ALT OK unntatt én for streng grense i testen selv (rettet) — 51 369 målinger av de tegnede bilene mot sannheten:
    langs veien snitt 0,10 m, p90 0,16 m, p99 0,57 m (maks 12,5 m i et krasj-øyeblikk), sideveis p90 0,22 m; likt
    resultat hos alle (CPU-en RASK vant på 79,02 foran verten-boten 79,17). `?n=3&leave&lag=60&jitter=40&loss=0.03&
    leg=oslo` (veivalget med): **ALT OK** — gjest som går, omkamp, vert som stenger; p90 0,92 m, p99 2,6 m langs veien
    med 60–100 ms per strekning. Sett på i 844×390 og 390×844, norsk og engelsk: lobby, KLAR/3-2-1 (KLAR flyttet ned og
    etappebanneret borte før 3-2-1, de kolliderte i liggende), løpet med navnelapper og plassliste, pause (alene mot
    CPU), resultatkort. Varselet nederst om bilen bak ble fjernet (overlappet fartsmåleren på smale skjermer, og
    plasslista viser det samme).
- 2026-12-14 (økt 26 forts., branch `flerspill`): **Gjeninnkobling i PÅ NETT** (se avsnittet; `net.js` felles med luke
  3 og 6). `racenet.js`: `peerAway/peerBack`, `hostAway/hostBack`, `a` per plass i lobbylista, `start` for samme løp
  ignoreres, lobbyen sender en som kommer tilbake til lobbyen, `netDrive` med `away` per plass, `overList`, meldingen
  `away`, `onNetAway/onNetBack/onNetHostBack`, `drawAway`, BORTE … i plasslista og lobbyen. `race_net_test.html` fikk
  `&drop=guest|host[&black=ms]` (over `GRACE`: sjekker at plassen gis opp og gjesten får beskjed). Første kjøringer
  viste av og til at bilen til den som kom tilbake sto fast i 5 s hos de andre etter gjeninnkoblingen (rettet seg når
  forbindelsen tidde ut og ble bygd på nytt); tiltak: begge sider glemmer de gamle posisjonene ved retur, og `net.js`
  bygger om en ny forbindelse som ikke har hørt noe på den uordnede kanalen etter `DEAF` 2,5 s (`room.deaf` teller;
  testen melder det). Etter tiltakene: `?n=2&drop=guest` ALT OK (×3), `?n=2&drop=host&leg=oslo` ALT OK (×3, p99
  0,22 m utenom bruddet), `?n=2&drop=guest&black=40000` ALT OK (plassen «ute», gjesten «lost»). To kjøringer der to
  biler aldri kom i mål avslørte to feller i dyttingen (se «Dytting, ikke krasj»): en frossen bil (bruddet før det er
  merket, 5 s) holdt igjen den bak, og to biler inni hverandre (den som kom tilbake, var usynlig for de andre i
  bruddet) bremset hverandre ned til stopp. Rettet med `STALE` og `DEEP`; sim_test ALL OK.
  Gjesten glemmer de andres posisjoner både når verten er tilbake (`onNetHostBack`) og når `away … on:0` kommer for
  en av dem; uten posisjon er bilen ikke fast før neste melding (`STALE`). En kjøring med forsinkelse viste også at `_bye` kunne gå tapt når verten stengte, så
  gjestene ventet ut 25 s → hilsenen går nå også via sentralene, og forbindelsene lukkes 400 ms etter (se `net.js`).
  Til slutt, med alt inne: `?n=2&drop=guest&lag=60&jitter=40&loss=0.03` ALT OK (×2, p90 0,50 m), `?n=2&drop=host`
  ALT OK (p99 0,49 m), `?n=3&leave&lag=60&jitter=40&loss=0.03` ALT OK. Det røde feltet sett i nettleser: under
  plasslista, over bilen.
- 2026-12-15 (økt 27, branch `flerspill`): Erlend: «Hvordan fungerer nettspill mht toppfart på heimover? Noen biler har
  klart høyere toppfart, foreslår et rubber-band der også.» Svar: ingenting jevnet ut før; hver enhet kjører sin egen
  bil med bilens egne tall. Nå **strikk** og **CPU-er som kjører forbi** (se PÅ NETT). `?v=7`, SW-cache `luke4-v7`.
  Prøvde først bare lavere luftmotstand bak (for svakt: hjelper bare i høy fart, og feltet sprer seg mest av spinn i
  trafikken) og så et sterkere skyv (STILLE kom i 346 km/t fordi skyvet virket forbi sperren → skyvet stopper ved
  sperre). Målt med `hrace.js`/`hcrash.js` (fire boter med hver sin `G.Drive` og de andres sanne posisjoner) for
  flere styrker; valgt den der et spinn tas igjen på ~27 s uten at lederen bremses mer enn ~4 %.
  - **Tester:** sim_test ALL OK (soloboten akkurat som før: hjemme p50 22:40, senest 23:01, minste margin 5,5 %; nye
    sjekker for strikken og forbikjøring), track_test ALL OK. `race_net_test.html?n=3&lag=60&jitter=40&loss=0.03&
    leg=mjosa` ALT OK (fire boter gjennom scenens styring, først til sist 3,7 s, likt resultat hos alle, p90 0,86 m),
    `?n=2&drop=guest&leg=oslo` ALT OK (tilbake 2,4 s etter, p99 0,28 m). Ikke kjørt på ekte enheter.

---

# 🎁 Luke 5 — FROSTLEKENE (vinterstevne for 1–4, branch `luke5`)

> Bakgrunn: Erlend vokste opp med 80/90-tallets «vinterleker»-samlinger på hjemmedatamaskinene, og vintersporten på
> hjemmebane i 1994 står sterkt i minnet. Han har likt flipperhalvdeler, én-knapps-kjelke, fire-spiller-rennet på ett nettbrett og
> Lotus-følelsen i HEIMOVER, men ikke virtuell stikke. Luke 5 er derfor et originalt vinterstevne med fire øvelser som
> hver styres med trykk/hold på skjermhalvdeler, varm tidlig-90-talls stemning (trehus, flagg, fakler, publikum i
> lusekofter og kubjeller, nordlys) og et mesterskap med medaljetabell og pall. Ingen offisielle navn, ringer, maskoter,
> ekte utøvere eller steder fra noe ekte mesterskap: stedet heter FROSTHEIM, rivalene er oppdiktede navn fra norske byer.

## Hva
**FROSTLEKENE** — fire øvelser (SKIHOPP, SKØYTER 500 M, SKISKYTING, SLALÅM), 1–4 spillere på ett nettbrett:
- **Mesterskap** (alle fire, medaljestilling etter hver øvelse, premieutdeling med flagg som heises, fyrverkeri og
  hymne) eller **Enkeltøvelse**. Fire seter i lagets farger (RØD, BLÅ, GRØNN, GULL); hvert sete er SPILLER eller CPU.
  CPU-rivalene (`G.RIVALS`: SIGRUN · RØROS, KNUT · VOSS, ASLAK · ALTA … med vimpel og en liten egen ferdighet) trekkes
  per mesterskap. CPU-NIVÅ LETT / MIDDELS / VANSKELIG.
- **Hot-seat**: spillerne tar tur per øvelse («RØD – DIN TUR!»). **Samtidig** der det går: skøyteløpet kjøres to og
  to, og to spillere i samme heat har hver sin skjermhalvdel.
- Hver tur starter med et **introkort** med en levende demo av øvelsen bak (spilt av roboten) og en **hånd** som viser
  nøyaktig når den trykker/holder/slipper (+ tre stikkord), deretter START. Ingen tekstvegger.
- Resultattavle per øvelse (medaljer, poeng/tider, kolonner per øvelse), **rekorder** (topp 5 per øvelse, bare spillere,
  «NY REKORD!»), totaler (mesterskap, seire, medaljer), **FORTSETT** etter omlasting (lagret etter hver tur).

## Rammer
- Ligger i `luke5/` (selvstendig: `index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest` med `scope`/`start_url`
  `./`, `sw.js` med scope `./` og cache-prefiks `luke5-` som bare rydder egne cacher). Ingenting importeres utenfra.
- Vanilla HTML/CSS/JS, klassiske script-tags, Canvas 2D i enhetsoppløsning (samme regler som KJELKENATT), WebAudio.
- Lagring med prefiks `l5_` (+ minne-fallback): `settings`, `setup`, `champ` (mesterskap i gang), `records`, `totals`.
- Kjør lokalt: `python3 -m http.server 8108` i repo-roten → `http://localhost:8108/luke5/`. `?fresh=1` nullstiller,
  `?fps=1` FPS-måler (eller fem trykk på versjonsnummeret i INNSTILLINGER), `?scene=view&ev=hopp&t=3` (verktøy).
- **Firefox for Android**: ingen Chrome-only-API-er uten reserve (installer-knappen vises bare når `beforeinstallprompt`
  finnes, wake lock/vibrasjon i try/catch, `roundRect`/`letterSpacing` sjekkes), `visualViewport`-resize fanger
  verktøylinja, alle oppsett testet på 1280×690.
- KALENDER-knappen og Android-tilbake fra tittelskjermen går til `../`.

## Kontroller (felles: trykk/hold på skjermhalvdeler; tastatur og spillkontroll også)
- **SKIHOPP** (én knapp, hele skjermen; Space/↑/Enter): **trykk på kanten** (sats: 0,5 s-vindu før til 0,15 s etter
  kanten, perfekt innen ±0,035 s), **hold = len deg fram / slipp = lufta skyver deg opp** (kroppsvinkelen må holdes i det
  grønne feltet på måleren mens vindkast dytter), **trykk rett før landing = telemark** (0,07–0,55 s før nedslag).
  Trykk tidlig i tilløpet hopper for tidlig (ikke gratis å hamre).
- **SKØYTER 500 M**: én spiller = venstre/høyre halvdel er venstre/høyre fot; to spillere = hver sin halvdel (venstre
  og høyre kvart). Tastatur: A/D (Z/X) og ←/→ (J/L), LB/RB. **V–H–V–H i takt** (ringen på neste fot lukker seg når
  det er tid; for raskt = skli, samme fot = ingenting), **hold gjennom svingen** (trykk når svingen kommer), **slipp ut av
  svingen** (sprettert-fart). Start: PÅ PLASS – KLAR – skudd; trykk etter KLAR = tjuvstart (to ganger, så ventes skuddet).
- **SKISKYTING**: V–H i takt som på skøyter, **hold = hukestilling** i nedoverbakkene; på standplass **trykk og hold =
  hold pusten** (siktet roer seg, men ikke for alltid), **slipp = skudd**. Puls stiger med innsats (mest i motbakker),
  synker når du glir/huker — rolig inn på standplass gir roligere sikte.
- **SLALÅM**: **hold venstre / høyre halvdel = carve**, **begge = plog (brems)**, **ingenting = hukende fart**
  (beholder linja). ←/→, ↓/Space = plog.
- Pause (knapp oppe til høyre, P/Esc, Android-tilbake), auto-pause når appen skjules, wake lock under en tur.

## Øvelsene (ren logikk i `js/sim_*.js`, kjører i node; robotene bruker samme knapper som spillerne)
- **SKIHOPP** (`sim_hopp.js`, 120 Hz): Storbakken K 110 / HS 125 (profil i 0,5 m-steg: tilløp 35° → 11° hoppkant,
  kul 14→36°, overgang, flat sletteside). Tilløpsfart ~87 km/t. Fly: løft/drag etter kroppsvinkel (best 0,66 ± 0,17),
  vind (OU-støy + kast som vises som vindlyd/strek), «landingsforberedelse» de siste 0,6 s (holdet lener ikke lenger).
  Fall: dykk (vinkel > 0,93), for hard landing (normalfart > 9,2 m/s, 10,5 med telemark), langt forbi HS uten telemark.
  Lengde i halve meter, **5 dommere** (beste og dårligste strykes), poeng 60 + (lengde − K)·1,8 + stil. To omganger;
  andre omgang i omvendt rekkefølge, grønn **lederlinje** i bakken = lengden som trengs for å ta ledelsen.
- **SKØYTER** (`sim_skoyter.js`): 100 m start, indre sving 80 m, bakrett med baneskifte, ytre sving, 130 m oppløp.
  Rytme T(v) = 0,24 + 0,012·v s; skyv = 2,5·q²·(1 − v/19,5); sein = mildt (min q 0,5), for tidlig over 6 m/s = skli.
  Sving: lene-kvalitet etter timing, kryssteg går av seg selv, ingen lening = vid sving (+1,25 m/s² brems).
  Ingen soft-lock: står en skøyteløper uten et godt skyv i 2,5 s, tar en langsom autostake over (til spilleren treffer
  igjen) — gjelder også hamring og én fot.
- **SKISKYTING** (`sim_skiskyting.js`): 200 m ut (motbakke 16 %, utfor, kneik), skytebane, 200 m inn; 40 m
  strafferunde per bom. Siktet = Lissajous-svai × puls × pust, hjerteslag-rykk; holdt pust demper til ¼ på ~0,35 s, rister
  etter 3 s. Treff = innenfor skivas radius. Skudd går av seg selv etter 6 s (ingen soft-lock). Spøkelse = lederens tur.
- **SLALÅM** (`sim_slalam.js`): 24 porter (bredde 5 m, 15–21 m mellom), seedet løype, brattest i midten, nett ved
  ±15,5 m. Carve med radius ~7,5 m, hukende drag lavest, plog bremser (minst 4 m/s). Bommet port = +3 s.

## Grafikk (`js/art.js`, `fig.js`, `views.js`, `ev_*.js`)
- Alt males prosedyrisk til hurtigbilder: himmel (halv oppløsning), levende nordlys (180×56 ImageData, 30/15 Hz),
  fasetterte måneskinnsfjell, ås, by med trehus/kirke/lykter, skog med hytter (lag i 320 px-biter, myke lag i 0,6–0,8
  oppløsning), publikum i strikkeluer og lusekofter (to bilder: rolig/jubel), fakler (seks flammebilder), flagg (åtte
  bølgebilder), reklametavler (nikk til de andre lukene), granbar, lysmaster.
- **Utøverne** (`fig.js`): leddfigur i metre (side- og bakfra) i setets farger med startnummer; poser for skøyter
  (skyvsyklus, gli), hopp (tilløp, sats, V-stil etter kroppsvinkel, telemark, to bein, fall), langrenn (skøyting, huk,
  stående) og slalåm (lening, huk, plog). Hver pose males én gang per (kvantisert) pose og skala (LRU 220).
- **SKIHOPP**: sidebilde med bakkens overflate vippet mot kamera (avstandslinjer, rød K-linje, grønn lederlinje,
  granbar), tilløp på trebukker med lamper, starttårn, dommertårn, lysmaster, fakler, publikum og tavler i sletta,
  gran i forgrunnen, fartsstreker. Kamera zoomer ut med høyden. Kroppsvinkelmåler + hint (HOLD/SLIPP/TELEMARK).
- **SKØYTER**: «TV-kamera på skinne» langs den rullet-ut banen: tribune (repeterende biter), lysmaster, is med
  lysrefleks og speilbilde, vant med reklame (SVING-tavler og gule klosser i svingene), bakgrunnen svinger rundt i
  svingene, ovalkart, fotputer med rytmering per spiller.
- **SKISKYTING**: sideløype med bølgende terreng, publikum med flagg/fakler på bakkene, stadion med tribune og
  skytebane, spøkelse; standplass i førsteperson gjennom kikkertsiktet (maske = ett hurtigbilde + fire rektangler,
  skivene vippes hvite ved treff, snøpuff ved bom).
- **SLALÅM**: perspektiv bakfra (planet med striper à 3,5 m for fartsfølelse, nett, gran, lamper med lyskjegler,
  porter med paneler, målportal med fakler og publikum), dalen med byen bak leppen, kameraet ruller litt med svingene.
- **Kvalitet/AUTO og FPS-måler som i KJELKENATT** (`G.QSTEPS` HIGH/MEDIUM/LOW/LOWEST). Paneler i ni biter, ingen
  shadowBlur/filter per ramme, bare små konvekse firkanter per ramme. Bilder per ramme (HIGH, 1280×800@2): hopp 18 MB,
  skøyter 13, skiskyting 15, slalåm 9, tittel 21–27 MB (< 32 MB-grensen).

## Lyd (`js/audio.js`, `js/music.js`)
- Egen melodi «Frostlekene» (D-dur, messing over strykere, bass, klokkespill, pauker): tittel (86 bpm), rolig meny,
  langsom hymne på pallen, fanfare før hver øvelse, medaljestikk. Ingen musikk under øvelsene — publikum og lydene bærer.
- Publikum: to brummende bånd (venstre/høyre) som puster, jubelsvell, applaus (korn), **kubjeller**; reagerer på
  lengder/tider/fullt hus. Vind i lufta + plystring etter kroppsvinkel, is-sus, snø-sus, skøyteskrap per fot panorert,
  stavtak, startskudd og rifle med romklang, metallklikk ved treff, hjerteslag etter puls, portstang, nett.
- Kompressor + limiter. Offline-målt (`audio_test.py`): tittel RMS −22,9 dBFS (topp 0,43), hymne −21,8, skihopp
  −23,9, skøyter 2P −23,1, standplass −22,4, verste fall (musikk + alt samtidig) topp 0,90, 0 klippede samples.

## Arkitektur (`luke5/js/`)
`core.js` (G, lagring, skjerm/kvalitet/AUTO, scener, løkke), `data.js` (seter, rivaler, øvelser, tidsformat),
`sim_hopp.js`, `sim_skoyter.js`, `sim_skiskyting.js`, `sim_slalam.js` (logikk + roboter), `champ.js` (mesterskap,
startlister, heat, omganger, rangering med delte plasser, medaljetabell, rekorder, totaler, lagring), `audio.js`,
`music.js`, `input.js` (pekere med sone, taster, spillkontroll), `ui.js` (fra KJELKENATT: tekst, ni-bit-paneler,
knapper, ikoner, ny logo, FPS-måler), `art.js`, `fig.js`, `views.js` (partikler, snøfall, backdrop, demohånd),
`ev_hopp.js`, `ev_skoyter.js`, `ev_skiskyting.js`, `ev_slalam.js` (visning + input per øvelse), `events.js` (hvem som
står for tur, demo/runde-oppsett, registrering av resultater), `scenes.js` (tittel, oppsett, øvelsesflyt, resultater,
medaljer, pall, rekorder, innstillinger, `view` for verktøy), `main.js`.

## Verktøy (`luke5/tools/`, port fra `L5_PORT`, standard 8108)
- `node luke5/tools/sim_test.js [n=200]` — alle fire øvelser: bakkeprofil, satsvindu (kant > tidlig/sen > ingen),
  kroppsvinkel, telemark/to bein/fall, dommere/poeng, hamring i tilløpet; skøyter: perfekt rytme, hamring, én fot,
  ingen input, tjuvstart, lening; skiskyting: svai/puls/pust, treffprosent ved god/rask/høy puls, ingen input, spøkelse;
  slalåm: 300 løyper, ingen input, hold én side, plog; roboter per nivå (ingen NaN/DNF, rimelige spenn, nivåene ordnet).
- `node luke5/tools/champ_test.js` — konkurrenter, delte plasser/medaljer, startlister, heat, omgang 2 i omvendt
  rekkefølge, lagre/laste (ødelagt lagring avvises), rekorder/totaler, 18 hele CPU-mesterskap.
- `python3 luke5/tools/browser_test.py [utmappe] [tab ff tabp phl php pc]` — Playwright i seks oppsett (se loggen).
- `python3 luke5/tools/perf.py [struping] [1|0|cpu] [tab ff phone]` (env `L5_Q`, `L5_EV`, `L5_GPU=1`), frametid +
  bilder per ramme; `framecost.py [gpu|cpu] [high,medium,low] [WxH@dpr]` (lerretet tvinges ferdig per ramme);
  `audio_test.py`; `thumb.py` (lukebildet), `icons.py` (ikonene malt med spillets egen kode); `autoplay.js` (testhjelper).

## Logg
- 2026-12-12 (økt 18, luke 5): **FROSTLEKENE bygget fra bunnen** på branch `luke5` (fra main 248fe29), versjon 1.0.0,
  `?v=3`, SW-cache `luke5-v3`. Alt over er på plass.
  - **sim_test 200** ALL OK. Hopp (robot, 200 hopp per nivå): LETT p50 92,5 m (fall 5,5 %), MIDDELS 99,5 m (1,5 %),
    VANSKELIG 108,5 m (0 %); perfekt kontroll + sats ≈ 130 m, ingen input 62,5 m. Skøyter: perfekt rytme 35,3 s,
    VANSKELIG 35,7 / MIDDELS 37,2 / LETT 39,8 s, hamring 43,5 s, ingen input 97,7 s (autostake), uten lening i svingene
    +5,5 s. Skiskyting: VANSKELIG 60,6 s (0,00 bom), MIDDELS 61,7 s (0,26), LETT 67,7 s (0,82); hold-og-slipp på 100 bpm
    100 % treff, raske trykk 12 %; ingen input fullfører (155 s). Slalåm: VANSKELIG 40,7 / MIDDELS 41,8 / LETT 46,0 s,
    bommede porter 0,24 / 0,30 / 1,18; ingen input = rett ned 90 s inkl. straff.
  - **champ_test** ALL OK (inkl. 18 CPU-mesterskap: 3,03 medaljer per øvelse — delte plasser gir ekstra).
  - **browser_test** 215/215 sjekker, ingen konsollfeil, i seks oppsett (1280×800, 1280×690 Firefox-aktig, 800×1180, 915×412,
    412×780 med CDP-touch, 1440×900 mus/tastatur): knapper innenfor skjermen og uten overlapp i alle menyer, kort
    av/på, SPOL CPU-hopp, sats på kanten/hold/slipp/telemark med ekte trykk, pause/Android-tilbake/skjult app, FORTSETT
    etter omlasting, skøyter med to spillere samtidig (to fingre / to tastsett, fire fingre = to per halvdel), slalåm
    venstre/begge/ingen, skiskyting skyv + fem skudd med hold-slipp, hele mesterskap med 1 og 4 spillere til pallen,
    rekorder lagret, KALENDER → `../`, ingen konsollfeil.
  - **Ytelse**: `perf.py 4 cpu` (4× CPU-struping, bare JS + tegnekall): p50 1,1–4,1 ms, p95 6–12 ms per ramme,
    intervall p50 16,7 ms på nettbrett og mobil i alle øvelser. `framecost.py gpu` (SwiftShader/Ganesh, lerret tvunget
    ferdig) 1280×800@2: HIGH 32–40 ms, MEDIUM 21–29 ms, LOW 14–18 ms; samme metode på KJELKENATT-turen gir 48 / 31 ms
    (dvs. luke 5 er ~25 % billigere enn luke 3). Mobil 412×915@2,6 MEDIUM 8–11 ms. CPU-rastrering (Firefox kan
    rastrere lerretet på CPU): nettbrett MEDIUM 19–26 ms, LOW 14–16 ms → AUTO går ned et trinn ved behov.
    Funnet underveis: hurtigbilder nøklet på kameraets zoom ble malt på nytt hver ramme (nå kvantisert i 1/6 oktav),
    trær i full skala ga 26 MB bilder per ramme i skiskytingen (nå 15 MB).
  - Skjermbilder sett på i alle oppsett (tittel, oppsett, introkort med demohånd for hver øvelse, hopp i lufta,
    skøyter 2P, standplass, slalåm, pause, resultatkort, resultater, medaljer, pall, rekorder, innstillinger); rettet
    underveis: for flate fjell (nå fasetterte), hopper for liten i lufta (kamera og 1,3× figur), tom bakkant i
    bakgrunnen, overskrifter som gikk utenfor på mobil, medaljetabell/pall på smal skjerm, fotputer med feil bokstav,
    tjuvstart-/hamre-soft-locks, et hopp som kunne utløses perfekt fra toppen av tilløpet (v = 0).
  - Etter gjennomsyn: tilbakemeldingstekstene i skøyteløpet med to spillere stablet seg oppå hverandre midt i
    publikum (to «PERFEKT», navn og fart over hverandre). Nå har hver spiller sitt eget felt i sin halvdel mellom egne
    fotputer (på smal mobil stablet over putene): nyeste ord nederst, forrige over (mindre, dempet), eldre forsvinner
    straks — faste plasser, aldri oppå hverandre; navn + fart under. Over skøyteløperne bare en liten navnelapp (skyves
    fra hverandre om de ville dekke hverandre). CPU-løperens mellomtid/sluttid over sin lapp. Ovalkartet viser begge
    løperne i sine farger (forskjøvet etter bane). I hopp, skiskyting og slalåm erstatter et nytt ord det gamle på samme
    plass (det gamle glir opp og tones ut på 0,18 s). Spillerlappen ved start flyttet til øverst til venstre (kolliderte
    med KLAR-banneret). Kortere vindu (1280×690): litt mer is over putene. sim/champ ALL OK, browser_test ff/php/phl/tab
    grønt (se rapport), nye bilder sett på (2P og 1P skøyter, skiskyting, slalåm på 1280×690, 412×780, 915×412).
  - Kjent/videre: ikke prøvd på ekte Tab S6/Firefox (be om `?fps=1`); curling ble ikke laget (tiden gikk til fire
    gjennomarbeidede øvelser); skøyteløpets svinger er stilisert (rullet-ut bane + ovalkart) og ikke ekte 3D; CPU-hopp
    vises (kan spoles), CPU-resultatene i de andre øvelsene beregnes direkte og vises som tavle + spøkelse; utøverne er
    stiliserte leddfigurer; lyd analysert offline (nivå/klipp), ikke lyttet på.
- 2026-12-12 (økt 18, samlet deploy): `luke4` (retting av resultatskjermen + Firefox-tilpasninger) og `luke5`
  (FROSTLEKENE, luke 5 åpnet i kalenderen) slått sammen til `main` og pushet i **én** push for å spare Netlify-bygg
  (kvoten nullstilles 19.12). Arbeidsgrener pushes med `[skip netlify]` i første linje på siste commit.

---

# 🎁 Luke 5 v2 — FROSTLEKENE 2 (skihopp i 3D, branch `luke5`, mappe `luke5v2/`)

> Bakgrunn: Erlend om den første FROSTLEKENE: «Fun concept, but that was roughly 1984-level gameplay and not particularly
> fun.» Han ønsket WOW (visuelt, spillfølelse, dybde, overraskelser) og at vi bruker et par dager per luke. Senere:
> «Gjerne få en fet skiflygingsbakke — elsket Deluxe Ski Jump 2, det er den følelsen jeg vil ha.» Derfor: færre,
> dypere øvelser i ekte 3D (eget WebGL-oppsett), med skihopp som flaggskip. Fase 1 = skihopp; skiskyting og curling
> (og cupen for flere spillere) er fase 2. Den gamle `luke5/` ligger live til v2 er ferdig og erstatter den.
> Design: `luke5v2/DESIGN.md`.

## Hva (fase 1)
**FROSTLEKENE 2: SKIHOPP** — tre bakker i FROSTHEIM: NORMALBAKKEN K 95/HS 106, STORBAKKEN K 125/HS 140 og
**FLYVEBAKKEN K 200/HS 240** (standard). Vinternatt med nordlys, flomlys, publikum i stadion, TV-grafikk.
- **TRENING** (port −/+, din beste som spøkelse, rekorder) og **KONKURRANSE** (to omganger mot ti oppdiktede rivaler
  med personlighet og form, juryport, grønn linje = lengden som trengs for å lede, lederens hopp som spøkelse i andre
  omgang, sluttresultat). Konkurransen lagres etter hvert hopp (FORTSETT KONKURRANSEN på tittelen).
- Etter hvert hopp: avstand, fem dommere (beste og dårligste strøket), port-/vindkompensasjon, poeng, analyse
  (sats i ms, tid inn i V, «svev» i % mot rekordholderens linje, når landingen ble forberedt), automatisk reprise
  fra tre vinkler (kan hoppes over), knapper HOPP IGJEN / REPRISE / MENY.
- Overraskelser: hemmelighet #1 og #2 er med i fase 1 (beskrevet for Erlend i rapporten, ikke her).

## Rammer
- Selvstendig mappe: `index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest` (`./`), `sw.js` (cache-prefiks
  `luke5v2-`, rydder bare egne). Når v2 erstatter `luke5/`: flytt innholdet, sett prefiks `luke5-` og bump.
- Vanilla JS, klassiske script-tags, ingen build. **Verden i WebGL 1** (egen motor), grensesnitt/TV-grafikk på et
  2D-lerret over. Lagring med prefiks `l5v2_` (+ minne-fallback): `settings`, `records`, `ghosts`, `hillrec`, `contest`,
  `totals`.
- Kjør lokalt: `python3 -m http.server 8110` i repo-roten → `http://localhost:8110/luke5v2/`. `?fresh=1` nullstiller,
  `?fps=1` FPS-måler (eller fem trykk på versjonsnummeret i INNSTILLINGER), `?q=high|medium|low`.
- KALENDER og Android-tilbake fra tittelen → `../`. Pause når appen skjules, Android-tilbake = pause.

## Kontroller (én finger, fire takter)
1. **Trykk og hold** på grønt lys = ut fra porten, sitt i hukken (du velger når i vinduet på 10 s – vent på motvind).
2. **Slipp ved kanten** = satsen (best ~25 ms før kanten; kvaliteten faller kvadratisk, mildere tidlig enn seint).
3. **Trykk igjen og hold** = du flyr (jo raskere, jo raskere åpnes V-en). **BALANSE** (standard, DSJ-følelsen): fingeren
   *roterer* kroppen (litt opp = len fram, litt ned = sitt i lufta; FØLSOMHET lav/middels/høy = 0,12/0,2/0,3 ° per px),
   og kroppen glir av seg selv bort fra balansepunktet (BALANSE rolig/normal/vill = 0,42/0,6/0,9 per s) – flytt litt,
   vent, se, rett opp; for mye = dykk eller baklengs. **GLI** (lett): fingerens avstand fra der den landet *bestemmer*
   holdningen. **PULS** (klassisk, den gamle): hold = len fram, trykk rett før snøen = telemark.
4. **Slipp = telemark** (stilpoeng, men risikabelt på hard landing langt forbi HS); **slipp + raskt trykk** (eller to
   fingre) = **trygg landing på to bein**.
- Tastatur: mellomrom = finger, ↑/↓ = len/roter, X/Shift = to bein, P/Esc = pause. Spillkontroll: A, venstre stikke, B.
- HJELPELINJER (standard på): ring som lukker seg mot satsøyeblikket, en vinkelmåler ved hopperen med rekordholderens
  linje, «SLIPP = TELEMARK»-hint. KAMERA I LUFTA: AUTO (side på flyvebakken, TV ellers) / TV / SIDE.

## Fysikk (`js/hill.js`, `js/jump.js`, ren logikk, 120 Hz, seedet, kjører i node)
- Tilløp fra FIS-lignende parametere (rett del 34–38°, sirkulær overgang, hoppkant 10,5–11,5°), friksjon i isspor,
  luftmotstand etter stilling. Referansefart 84 / 93 / 101 km/t.
- **Unnarennet er designet under en referansebane** (som ekte bakker): perfekt hopp i fri luft, klaring som stiger fra
  kanthøyden til 3,6–5 m og faller til 0 ved designpunktet, og som også holder et svakt sats (50 %) trygt over kulen;
  glattet, så analytisk videre til HS, overgang, flat sletteside og motbakke. h/n 0,55–0,61, helning ved K 34–35°.
- Sats: kvalitet q → skyv 2,9 m/s · q vinkelrett på hoppkanten, og rotasjonen inn i V-en kommer også fra skyvet.
- Svev: punktmasse + pitch. Løft/drag-areal etter angrepsvinkel (maks L/D ~1,65 ved ~25°), skalert med V-overgang,
  landingsforberedelse og svak bakkeeffekt. Vinden følger terrenget delvis (motvind løfter), turbulens, vertikale
  kast som sparker pitch. Musklene styrer angrepsvinkelen mot ønsket med begrenset kraft; lufta dytter tuppene ned under
  ~21° (dykk) og setter deg bakover over ~48°. Kald luft er tettere.
- Optimum funnet med optimerer: **angrep tidlig (~20°), sveve senere (opp mot ~38°), så lande** – slår beste faste
  vinkel med +6 m i storbakken og +40 m i flyvebakken. Rekordholderens linje (`G.PLAN_EXPERT`) er den.
- Landing: normalfart inn i bakken + forberedelse og valg (telemark / to bein) → telemark / to bein / hånd / fall.
- Dommere og poeng som i FIS (fem karakterer, port- og vindkompensasjon kalibrert med robotene).

## Grafikk (`js/gl3d.js`, `mesh.js`, `shaders.js`, `tex.js`, `venue.js`, `jumper.js`, `render.js`)
- Egen WebGL 1-motor: programmer med automatiske uniformer, statiske mesher delt i biter under 65 000 hjørner (16-bits
  indekser overalt), dynamisk hopper-mesh, lerret-teksturer, ett 256²-mål (skyggemaske), tellere for tegnekall/trekanter.
- **Flomlyset er bakt inn i hvert hjørne** (34–36 spotlys); måne, himmel og tåke (med varm glød over arenaen) i
  hjørneskyggeren. Bare bakkesnøen gjør mye per piksel: preparerte felt, glitter som endrer seg med kameraet, rød K-,
  blå HS-, gull rekordlinje, grønn TV-linje å slå, 150/250-linjer i flyvebakken, hopperens myke skygger fra de to
  sterkeste lyskasterne.
- Arenaen bygges fra profilen: tilløpsbro på søyler og stålfagverk opp til et betongtårn med opplyst glass-starthus og
  rødt flylys, porter, hoppkant med lysende kant, dommertårn, trenerstand, lysmaster med lysende lamper og volumetriske
  lyskjegler, snø som faller gjennom kjeglene, stadion med tribuner, 4–5 000 animerte tilskuere (de hopper når publikum
  koker), LED-tavler (nikk til de andre lukene), flagg, avstandstavler, granbar, rekordtavle, ~5 000 graner,
  fasetterte måneskinnsfjell, byens lys i dalen, stjerner, måne og nordlys animert i skyggeren.
- Hopperen: leddet modell (avrundede segmenter, hjelm med visir, startnummer, V-ski), stillinger fra simuleringen,
  **ragdoll** ved fall (skiene løsner og tumler, snøsprut ved hvert slag), reiser seg og vinker.
  - **Skiene som dagens hoppere har dem** (fra økt 27): 2,72 m (143 % av figurens ~1,90 m; reglene tillater 145 %),
    bindingen så langt bak som reglene tillater (tupp til støveltå 57 % av skia; tåa sitter 0,22 m foran
    bindingspunktet): 1,77 m foran bindingen, 0,95 m bak (før 2,5 m, 1,43 / 1,07).
  - **V-en i svevet** (fra økt 27): hver ski vris om bindingen, så baktuppen ligger `skiGap − sin(vee) × 0,95 m` fra
    midten. Opprinnelig (`vee` 17°, `skiGap` 0,10) krysset baktuppene 33 cm bak støvlene (Erlend: «I svevet krysser
    hopperen skiene»). Første retting (`vee` 12°, `skiGap` 0,31) ga en smal V med 17 cm mellom baktuppene; Erlend ville
    ha den bredere med mer luft bak, «likt dagens hoppere». Nå `vee` 15,5° (V på 31°, dagens hoppere flyr ~30–40°),
    `skiGap` 0,385: støvlene ~77 cm fra hverandre, beina ~15° ut fra hofta i rett linje til støvelen (kneet ligger på
    linja hofte–støvel også sett forfra), baktuppene ~26 cm fra hverandre midt til midt (~15 cm luft mellom kantene),
    tuppene ~1,7 m.
- Kvalitet AUTO/HIGH/MEDIUM/LOW (+LOWEST i AUTO): DPR-tak 1,6/1,3/1,0/0,8, MSAA av på LOW, færre kjegler/snø/skygger
  nedover. ~16–17 tegnekall, 155–186k trekanter.

## Lyd (`js/audio.js`)
Vind som stiger med farten (og tynnes ut høyt over snøen der luftas «sang» tar over), en resonant plystring som er ren
i sweet spot og ru utenfor, skiklapring i sporet, skiflagring nær dykket, publikum i stereo (sus, jubel som sveller når
du kommer, applaus, kubjeller, horn), sats-, lande- og fallsmell, stønn/gisp, fanfarer etter resultat, fyrverkeri,
generert romklang. Kompressor + begrenser.

## Arkitektur (`luke5v2/js/`)
`core.js` (G, lagring, skjerm/kvalitet/AUTO, løkke, fangstmodus `G.stepFrames`/`G.grab`), `m4.js`, `hill.js`,
`jump.js`, `controls.js` (BALANSE/GLI/PULS + landingsvalg), `bots.js` (menneskemodell), `tour.js` (rivaler,
konkurranse, juryport, rekorder, spøkelse), `gl3d.js`, `mesh.js`, `shaders.js`, `tex.js`, `venue.js`, `jumper.js`,
`render.js`, `camera.js` (TV-regi + reprise), `fx.js` (partikler, fyrverkeri, blitser), `audio.js`, `input.js`, `ui.js`,
`hud.js` (TV-grafikk), `game.js` (hoppscenen), `scenes.js` (tittel, innstillinger, slik hopper du, sluttresultat,
`view`), `main.js`.

## Verktøy (`luke5v2/tools/`, port fra `L5_PORT`, standard 8110)
- `node luke5v2/tools/jump_test.js [n]` — bakker (profil, glatthet, h/n, K/HS), farter per port, determinisme og
  bildefrekvens, ingen NaN, sats/V/vinkel/vind/landing-følsomhet, dykk-risiko, ferdighetsgradient per bakke, de tre
  kontrollene mot hverandre, landingsvalget forbi HS, kalibrering av kompensasjon.
- `python3 luke5v2/tools/capture.py [ut] [scenarier] [visninger] [fps]` — spiller skriptede hopp deterministisk
  (godt, middels, fall, flyvebakke med rekord, GLI med wire-cam) i 1280×690 og 412×780, lagrer bilder, kontaktark per
  fase (tilløp, sats, svev, landing, reprise) og en logg per hopp.
- `python3 luke5v2/tools/perf.py [gpu|cpu] [visning] [kvaliteter]`, `browser_test.py [ff tab php pc]` (ekte
  berøring/mus gjennom menyer og et håndspilt hopp), `icons.py`.

## Logg
- 2026-12-12/13 (økt 19, frostlekene 2 fase 1): **FROSTLEKENE 2 – skihopp i 3D** bygget fra bunnen i `luke5v2/` på
  branch `luke5` (fra main 5c6df50), versjon 2.0.0-alfa, `?v=1`, SW-cache `luke5v2-v1`. Den gamle `luke5/` er urørt og
  live. Design: `luke5v2/DESIGN.md`. Økta ble avbrutt én gang av en omstart (alt pushet var trygt; WIP pushes nå etter
  hvert steg).
  - **Fysikk først** (node): bakker fra FIS-lignende parametere, unnarennet designet under en referansebane (klaring som
    også holder et svakt sats over kulen, glattet). Underveis rettet: vinden måtte følge terrenget for at motvind skulle
    hjelpe; for sterk bakkeeffekt trakk alle hopp inn i samme glidebane (satsen betydde ingenting) → svak bakkeeffekt +
    rotasjonen inn i V-en kommer fra satsen; vindkast som var «spart opp» i tilløpet smalt av i første svevesteg;
    roboten som aldri hoppet (slipp som falt mellom to steg); en liten pukkel i starten av unnarennet.
  - **Kontroll prototypet og målt med menneskemodeller** (reaksjonstid, støy, diskrete korreksjoner, «efference copy»):
    GLI, PULS og – etter Erlends DSJ2-ønske – **BALANSE** (fingeren roterer kroppen, kroppen glir av seg selv). BALANSE
    er standard: samme tak som GLI, klart størst spenn (flyvebakken: nybegynner 131,5 → ekspert 247,5 m mot GLI 175 →
    249,5), nybegynnere kan falle (19–28 %), gode nesten aldri. PULS er dårligst (13–27 trykk per hopp, lavere tak).
    Landingsvalg: slipp = telemark (gamble forbi HS: 53 % hånd/fall), slipp + trykk / to fingre = to bein (5 %).
  - **jump_test.js 80** ALL OK (76 sjekker): profiler (h/n 0,55–0,61, K 34–35°), farter 84/93/101 km/t, determinisme
    og bildefrekvens, 0 NaN i 300 hopp, sats ±25 ms ≈ 0 m / ±100 ms ≈ 16–25 m, V-overgang, vinkel, vind, landing, dykk
    24/40 i full lening + sterke kast, gradient (GLI) storbakke 24,5/114/130,5/142,5 m, flyvebakke 30/176/226,5/249 m
    (tilfeldig/nybegynner/god/ekspert), kompensasjonen kalibrert (port 4,5/6,0/6,9 p, motvind 7,0/9,0/9,6 p per m/s).
  - **browser_test** ALL OK i ff (1280×690), php (412×780 berøring) og pc (1440×900 mus): 72 sjekker – tittel, trening,
    håndspilt hopp (hold, slipp ved kanten, trykk igjen og balanser, slipp), reprise hoppes over, resultat, Android-
    tilbake = pause, innstillinger (kontrollvalg), konkurranse med rivaler og linje å slå, ingen konsollfeil.
  - **Ytelse** (`perf.py`, robothopp i flyvebakken): 16–17 tegnekall, 155–186k trekanter. JS + WebGL-kommandoer
    p50 0,6–0,8 ms / p95 2–3 ms per ramme. SwiftShader full oppløsning (CPU, 2 kjerner): HIGH 2048×1104 + MSAA
    300–520 ms, MEDIUM 200–340, LOW 1280×690 58–130 ms (HEIMOVER samme rigg 267/183/100). Ikke målt på ekte Tab S6.
  - **capture.py**: fem scenarier × 1280×690 og 412×780, kontaktark per fase + logg (se rapport). Funnet og rettet via
    bildene: speilvendte skilt fra baksiden, armene pekte fram i svevet, glitter som store firkanter nær kamera,
    sidekameraet inni dalsiden (TV-siden er nå åpen), krasjkameraet mistet ragdollen, fyrverkeri bak kameraene,
    nordlysstormen ble hvit, for streng telemark-tid.
  - Kjent/videre (fase 2): skiskyting og curling; FROST-TOUREN og hot-seat-cup for 1–4; hemmelighet #3–#5; spillerens
    navn/drakt; port-senking som valg; egen musikk; mer detaljert hopper (hender, bindinger) og flere TV-vinkler; måle
    på ekte Tab S6/Firefox (`?fps=1`); `luke5v2/` erstatter `luke5/` når alt er ferdig.

---

# 🎁 Luke 5 v2 — SKISKYTING (FROSTLEKENE 2, branch `luke5-skiskyting`, mappe `luke5v2/`)

> Den andre dype øvelsen i ombyggingen (se `luke5v2/DESIGN.md`). Bygget parallelt med SKIHOPP (`luke5`) og CURLING
> (`luke5-curling`), derfor **bare nye filer**: ingen motorfiler er endret. Bruker motoren (`gl3d`, `m4`, `mesh`,
> `tex.noise/crowd`, `fx`, `audio`-konteksten, `ui`, `input`, `core`) men har egne shadere, egen venue og egen renderer.

## Hva
- **SPRINT 10 KM** under lyskasterne: 30 løpere (29 fiktive rivaler fra 15 nasjoner + DU), intervallstart hvert 30. s,
  3 runder à 3,0 km gjennom en snøtung granskog med lysløype, **liggende** etter runde 1 og **stående** etter runde 2
  på en 30-felts skytebane, **150 m strafferunde** per bom, mellomtider, målgang, resultattavle (plass, tid, bom,
  «løpstid»). Nivå LETT / MIDDELS / VANSKELIG. **SKYTEBANE (TRENING)**: serier liggende/stående med rolig eller høy puls.
- **Tidsskalering**: løypa er tegnet i «spillmeter»; hver etappe har D = ekte meter per spillmeter (runden 6,85,
  stadion 2,4–3, strafferunden 2,97). Løperen beveger seg i ekte fart på skjermen, mens klokka og fysiologien går i
  ekte tid (klokka tikker D ganger fortere i løypa, 1:1 på standplass). Et renn tar ~25 min på klokka og **4,8–5,7 min
  å spille** (×5,1). Høyder tegnes 1,5× brattere enn fysikkens stigning.
- Inngang for touren: `G.events.skiskyting.enter({ mode: 'menu'|'sprint'|'range', level, seed, onDone(result) })`
  (også scenen `skiskyting`); resultatet i `G.events.skiskyting.lastResult` (plass, tid, bom, treff-%, nivå, ny PB).
  Dev: `luke5v2/skiskyting-dev.html` (laster motoren slik `index.html` lister den, så BI-filene, så `main.js`;
  `?mode=sprint|range`, `?level=`, `?seed=`, `?q=`). For å ta den inn i spillet: legg BI-skriptene inn før `main.js`.
- Lagring (prefiks `l5v2_`): `bi_set` (nivå, styring, hjelpelinjer, kamera), `bi_rec` (renn, beste tid/plass per
  nivå, treff liggende/stående, feilfrie serier, …).

## Kontroller (én finger, ingen stikke)
- **STAV** (valgt): **HOLD = fart** (92 % av kritisk effekt, bærekraftig) · **TRYKK I TAKT = angrep** (145 %, tærer på
  OVERSKUDD; hvert trykk er et stavtak, og timingen mot skiens rytme — ringen ved pulsen fylles — avgjør hvor mye som
  blir fart: perfekt = litt ekstra, for tidlig = snubling) · **SLIPP = gli**, hukk i utforkjøringene (henter seg inn).
  Perfekte stavtak gir et lite vibrasjonsdunk og et sprøtt stavlyd.
- **SKYV** (prototype, valgbar): hold og dra opp/ned = innsats 42–142 %. Robot-sammenligning (samme skytter, bare
  løpstid): STAV novise/god/ekspert 26:43 / 24:36 / 23:37, SKYV 26:02 / 23:58 / 23:38 — STAV gir bredere spenn og et
  ekte tak over «god» (+60 s mot 20 s): timing kommer i tillegg til disponering. STAV vant.
- **Standplass**: **TRYKK OG HOLD = hold pusten** (pustesvaiet fryser, men pulsslagene og skjelvingen er der; etter
  4–6,5 s vokser skjelvingen og du må puste), **DRA = sikt** (relativt, 0,55× — finjustering), **SLIPP = skudd**
  (fingerens fart i slippet rykker skuddet), **sveip ned** eller **en finger til = senk geværet og pust** (ingen skudd).
- Tastatur: Space/Enter = finger (piltaster/WASD sikter), Esc/P pause, C bytter kamera. Spillkontroll: A = finger,
  venstre stikke sikter. Pause-knapp, Android-tilbake, auto-pause når appen skjules.

## Modellene (`js/biathlon_sim.js`, ren logikk, kjører i node)
- **Kropp**: effekt = innsats × CP (350 W); fart fra kraftbalansen (fremdrift P·eff/v der eff → 0 mot 13,5 m/s,
  tyngde, snøfriksjon 0,027, luft 0,50/0,44/0,25 m² oppreist/gli/hukk), sving bremser over 5,2 m/s². **OVERSKUDD**
  (W′ 21 kJ): tømmes over CP, fylles under (τ 70 s i hvile, ~340 s ved CP); tom = «STIV» (maks 86 %). **Puls** følger
  innsats og tom reserve (opp τ 18 s, ned 32 s); på matta synker den mot ~92/102 (τ 30 s). Angrep i 10 % motbakke
  +46 % fart, på flata bare +18 %: motbakkene er der krefter lønner seg.
- **Sikte** (mm på skiva, 50 m): pust (fryses når pusten holdes) + pulsslag + kroppssvai (to OU-prosesser) + rekyl;
  alt vokser med pulsen (fri svai liggende 27/37/44 mm ved 110/150/185 bpm, stående 58/83/98). Vind = middel + kast
  (OU, τ 4 s), 8,5 mm avdrift per m/s. Treff: liggende 45 mm, stående 115 mm (den svarte skiva).
- **Robotskyttere** (også rivalene): forsinkelse, persepsjonsstøy, korreksjon med eget fingerminne, toleranse,
  vente på stille vindu mellom pulsslag, vindlesing, slipp-rykk. Liggende ved 150 bpm: tilfeldig 23 %, novise 50 %,
  god 87 %, ekspert 94 %; stående 36 / 64 / 80 / 90 %. En god skytter mister 10–14 poeng fra 120 til 178 bpm.
- **Rivaler** (`BI.RIVALS`, fiktive navn): CP-faktor, reserve, skyteferdighet liggende/stående, matta-tempo,
  disponering (jevn / hard start / sterk avslutning), dagsform; startrekkefølge trukket i grupper. Hele rennet
  simuleres på forhånd med samme kropp + robotskytter (tidslinje hvert 0,5 s, skudd, skivefelt). MIDDELS: vinner
  24:42–25:38, spredning 3:24–5:40, 94–95 % liggende, 85–89 % stående, matta ~20/17 s. Nivåer: 3.-plass LETT 27:03,
  MIDDELS 25:51, VANSKELIG 25:18.

## Bilde og lyd (`biathlon_venue.js`, `biathlon_shaders.js`, `biathlon_render.js`, `biathlon_skier.js`, `biathlon_audio.js`)
- Prosedyrisk: terreng med løypa skåret inn, preparert løype med kanter (skøytespor, klassisk spor, kordfløyel,
  glitter i shaderen), stadion med 30 matter, skiver (hvite plater, fem svarte skiver, hvite klaffer ved treff),
  lysrigg over skivene, vollen bak, tribune med ~1 600 tilskuere, storskjerm (egen tekstur: mellomtider/resultater),
  målportal, starthytte, strafferunde med telleboks, gjerder og bannere (nikk til de andre lukene), lysmaster langs
  løypa (lyset bakt inn per hjørne: lyskjegler og mørke partier), publikumsgrupper med fakler og kubjeller, km-skilt,
  ~2 000 snøtunge graner, fjell, stjerner, nordlys, snøfall lyst opp i kjeglene.
- Dynamisk i ÉN buffer med CPU-lys per flate: utøverne (skøyting V2 med dobbeltstavtak på hvert tak, V1 i
  motbakkene, hukk, gli, liggende/stående med geværet, jubel/utslitt), klaffene, vindflaggene og -vimplene som
  følger standplassvinden, og en hemmelighet. Myke skygger fra nærmeste lyskaster (multiplisert).
- **TV-regi**: bak, side, forfra i motbakkene, helikopter i utforkjøringene, faste kameraer i svingene, rampe inn på
  standplass, **sakte zoom fra TV-bildet inn i diopteret** (tunnel, front-ring, vignett), strafferundekamera,
  lavt målkamera med sakte film, nærbilde. **Reprise** av det avgjørende skuddet (første bom, ellers siste) i halv fart
  gjennom siktet, med treffpunkt, puls, holdetid og vind; deretter skiveanalysen (fem treffpunkter + tider).
- Grafikk: TV-plater (navy/is/gull), puls med EKG, OVERSKUDD, innsats (GLI/FART/ANGREP/HUKK) og rytmering, profil
  av runden med rivalene rundt deg, mellomtider med plass og tid bak, navnelapper, vind, fem skiver, pustebue,
  vindmerke i siktet (hjelpelinje, kan slås av), førstegangs-hint.
- Lyd (hodetelefoner): glid, skyv per ski (panorert), stavtak, pust som følger innsatsen (utpust på stavtaket ved
  angrep; på matta i takt med pustesvaiet), hjerteslag på standplass, geværsmell med ekko fra skogen, sluttstykke,
  klaffeklang 0,3 s etter skuddet (kula ut + lyden tilbake), dunk i vollen ved bom, naboenes skudd panorert, publikum
  (murring, jubel, sukk, kubjeller, horn), startpip.

## Ytelse
- 15–18 tegnekall, 87k (LOW) – 114k (HIGH) trekanter, 4–6k punkter, ~3,5–6,5k dynamiske hjørner per ramme.
- SwiftShader 1280×690@2 (bare relativt): HIGH 730–850 ms, MEDIUM 410–460, LOW 158–180 ms, siktet 80–290 ms;
  samme maskin, samme metode: skihopp-visningen 400–806 / 90–137 ms. JS 1,4–8 ms per ramme. Ikke prøvd på Tab S6.

## Verktøy (`luke5v2/tools/`, port fra `BI_PORT`, standard 8112)
- `node luke5v2/tools/biathlon_test.js [n]` — løype og skalering, kropp (ingen NaN, farter, puls, reserve), svai mot
  puls, skyteferdighet (4 nivåer × 3 pulser × 2 stillinger), rivalene (tider, spredning, skyting, matta, skivefelt,
  determinisme, nivåer), hele renn med roboter på begge styringer, ingen input fullfører, styringssammenligningen.
- `python3 luke5v2/tools/biathlon_browser.py [ff tab tabp php]` — Playwright med CDP-touch i fire størrelser:
  menyoppsett, hold/slipp/takt på ski, holde pusten/sikte/skyte, sveip ned og to fingre, pause/tilbake/Esc, helt
  renn til resultater, trening, KALENDER, ingen konsollfeil.
- `python3 luke5v2/tools/biathlon_capture.py [ut] [WxH@dpr …] [--only …]` — deterministiske bildeserier og
  kontaktark (start, motbakke, fans, utfor, standplass inn, liggende med treff og tvunget bom, reprise, strafferunde,
  hemmelighet, stående, mål, resultater, trening, meny).
- `python3 luke5v2/tools/biathlon_perf.py [WxH@dpr] [--q …]` — frametid (GPU tvunget ferdig), tegnekall, trekanter.

## Hemmeligheter (vagt)
- hemmelighet #1 — et besøk i skogen en av kveldene (sikkert første gang).
- hemmelighet #2 — himmelen svarer når siktet er helt rolig der det er vanskeligst.

## Logg
- 2026-12-13 (luke5v2, SKISKYTING): bygget fra bunnen på `luke5-skiskyting` (fra `luke5` 9ab6275) — alt over.
  Ingen motorfiler endret; virker også mot nyeste `luke5` (prøvd i egen arbeidsmappe). Kjent/videre: utøverne er
  kantete lavpoly-figurer; ikke prøvd på ekte Tab S6/Firefox; lyden er ikke lyttet på (bare feilfri); rivaler som
  passerer hverandre glir bare sidelengs; touren/menyene må kalle inngangen.

---

# 🎁 Luke 5 v2 — CURLING (FROSTLEKENE 2, branch `luke5-curling`, mappe `luke5v2/`)

> Den tredje øvelsen i ombyggingen. Status, kjøring, avhengigheter og TODO står i `luke5v2/HANDOFF-curling.md`.

## Logg
- 2026-12-13 (luke 5 v2, curling, branch `luke5-curling`): CURLING for FROSTLEKENE 2 bygget i egne filer
  (`luke5v2/js/curling_*.js`, `curling-dev.html`, `tools/curling_test.js`, `tools/curling_capture.py`), ingen
  motorfiler endret. Fysikk, regler, CPU (tre nivåer), 3D-bane på islagt vann, kontroller, sveiping, lyd, hot-seat,
  reprise og en hemmelighet. `curling_test.js` ALL OK (69). Arbeidet flyttes til Erlends egen PC: status, kjøring,
  avhengigheter og TODO står i `luke5v2/HANDOFF-curling.md`.
- 2026-12-15 (økt 27, branch `flerspill`, mappe `luke5/`): Erlend: «synes det er litt vanskelig å vite hvordan jeg
  sender steinen, vil gjerne at linjen som tegnes når man drar opp stemmer bedre overens med linja den går i».
  - Årsak 1 (den store): mens man drar tegnet HUD-en en stiplet strek rett ut fra fingeren, motsatt av draget. Den
    hadde ingenting med banen å gjøre: rett ned pekte den rett opp midt på banen mens steinen startet ut mot kosten og
    skrudde inn; 90 px til siden ga ~20° på skjermen mens kosten flyttet seg 0,6 m (~1°). Fjernet
    (`curling_hud.js`). Igjen mens man drar: sprettertstrikken ved fingeren, banen på isen og skipens kost (▼).
  - Årsak 2: banen ble regnet på skipens *lesing* av isen (`Reader`: annonsert fart og skru, lært av rene kast), uten
    flekkene, fallet og skjevheten mellom inn og ut. Målt i node over 300 iser: på første kast stoppet en
    plassering i snitt 0,33 m fra linjas stopp (p90 0,66), 8 cm til siden; etter noen kast 0,15 m. Med FULL hjelp
    regnes banen nå på kveldens ekte is (`aimIce()`; også vekt-skalaen, skipens kost på plasseringslinja og
    HARD/WHOA-ropene bruker den), så bare kast-til-kast-variasjonen gjenstår: median 0,12 m (p90 0,29), 3,5 cm til
    siden. Ellipsen rundt stoppet er nå den variasjonen (`C.THROW_SIG` = 0,18 / 0,05 m i `curling_sim.js`). HALV
    bruker fortsatt skipens lesing (isen må fortsatt leses der), AV den annonserte isen. CPU-ene er urørt.
  - `?v=13`, cache `luke5-v9`. `curling_test.js` (phys, rules, ai, ctrl) ALL OK (71): ny sjekk av at stoppene sprer
    seg som `C.THROW_SIG` rundt linjas stopp og at linja bommer mindre enn skipens første lesing (0,12 mot 0,36 m).
    I hodeløs Edge med syntetisk finger (pointer-hendelser): bilder mens man drar rett ned og til siden, før og etter;
    tre kast sluppet med fingeren stoppet 6, 10 og 17 cm fra linjas stopp. I appens nettleser: ett kast med hver av
    FULL/HALV/AV til ro, ingen JS-feil. Ikke prøvd på brettet.

---

# 🎁 Luke 5 v2 — samlet (branch `luke5-samlet`, mappe `luke5v2/`)

> De tre øvelsene i FROSTLEKENE 2 på én gren, bak én felles tittelskjerm: `title` velger øvelse, hver øvelse har
> sin egen meny og TILBAKE hit. (`?scene=hopp|skiskyting|curling` og dev-sidene virker som før.)

## Logg
- 2026-12-13 (økt 20, sammenslåing, lokalt på Erlends PC — ikke pushet): `luke5` (9de8c74), `luke5-skiskyting`
  (3c2d6a0) og `luke5-curling` (fa0f11e) flettet til den nye grenen `luke5-samlet` (fra `luke5`). De tre
  opprinnelige grenene er urørt.
  - Eneste konflikt var denne fila (begge sider beholdt; curling-loggen fikk sin egen overskrift over). Ingen kodefil
    avviker fra kildegrenen sin.
  - `luke5v2/index.html` laster nå også de 9 curling- og 9 skiskyting-skriptene (etter `scenes.js`, før `main.js`),
    `?v=2`; `sw.js` har dem i `ASSETS`, cache `luke5v2-v2`. Dev-sidene er uendret (skiskyting-dev leser `index.html`,
    curling-dev har fortsatt sin egen, eldre skriptliste uten `tour.js`/`hud.js`/`game.js`).
  - Tester på samlet kode: `jump_test.js 80` ALL OK (76), `biathlon_test.js 80` ALL OK (50), `curling_test.js`
    ALL OK (69 uten `match`; CPU-seriene: vanskelig–middels 22/24, middels–lett 24/24). I nettleser (Chromium i appen, 1024×768, LOW, `?capture=1` + `G.stepFrames`) fra **samme**
    `index.html`: tittel, et helt robothopp i flyvebakken til resultat, en hel sprint med `BI.dev.auto` til resultattavla
    og en CPU-mot-CPU-kamp i curling inn i andre omgang — ingen JS- eller WebGL-feil (bare nettleserens
    «vibrate blokkert uten trykk»-melding). `G.scenes` = jump, title, settings, help, final, view, curling, skiskyting.
  - Ikke gjort: Playwright-suitene (`browser_test.py`, `biathlon_browser.py`) er ikke kjørt (Playwright er ikke
    installert her); inngangene er ikke koblet til menyene; fortsatt ikke prøvd på Tab S6/Firefox eller lyttet på.
  - Fra Erlend: kalenderen får **ikke** 24 luker — antallet er ikke bestemt ennå.
- 2026-12-13 (økt 21, felles tittelskjerm, lokalt på Erlends PC — ikke pushet): Erlend vil ha det ferdig bygd,
  kvalitetssikret og finpusset før han prøver, uten spørsmål om det opplagte neste steget.
  - `scenes.js`: ny `title` = logoen og tre øvelseskort (SKIHOPP, SKISKYTING, CURLING: ikon, farge og én linje som
    viser det du har gjort der, ellers hva øvelsen er) pluss INNSTILLINGER og KALENDER. Den gamle tittelen heter nå
    `hopp` (skihoppets meny, siste knapp TILBAKE). De to deler kranklokke, så kameraet ikke hopper mellom dem.
    Skiskyting og curling åpnes via to bilder med øvelsens navn (arenaene bygges synkront) og får `onExit` hit.
  - Tilbake går ett nivå opp overalt (TILBAKE, Escape, GpB, Android-tilbake): øvelsens meny → tittel → kalender.
    `settings` husker hvor den ble åpnet fra, og viser fra tittelen bare det felles (grafikk, lyd, vibrasjon,
    fullskjerm). `help`/`final` går til `hopp`, nå også med Escape. Curling: tilbake-tasten på resultatskjermen går
    til oppsettet (før: en pausemeny), `afterMatch()`. `biathlon.js`: `onExit` (bare øvelsens egen meny går ut der).
  - Lyd: `G.audio.quiet()` demper skihoppets løkker når en annen øvelse tar over, og `G.curlAudio.silence()` kalles
    i curlingens `exit()` (vinden og faklene ble før hengende igjen etter at scenen var forlatt).
  - `ui.js`: ikonene `jump`, `target`, `stone`; `UI.logoRatio()` — logoen måles og holdes innenfor plassen den har
    (den ble kuttet i venstre kant på 1920×1080).
  - Bump: `index.html` `?v=3`, `sw.js` `luke5v2-v3`. `tools/browser_test.py` følger den nye veien (tittel → SKIHOPP).
  - Tester: `jump_test.js 80` ALL OK (76), `biathlon_test.js 80` ALL OK (50), `curling_test.js` ALL OK (69, uten
    `match`). I nettleser (Chromium i appen, `?capture=1`, ekte pointer- og tastaturhendelser fra en midlertidig
    testsele): alle veier inn og ut med trykk, taster og tilbake-tast; et helt renn (`BI.dev.auto`) og to hele
    curlingkamper kastet med sprettert-drag, startet fra tittelen, og videre til MENY og tilbake; oppsett uten
    overlapp på 640×360, 915×412, 1280×690, 1920×1080, 412×780 og 800×1180. Bildesammenligning (byte-like bilder):
    hoppbakken er lik før og etter besøk i skiskyting og curling, og de to er like enten de åpnes direkte eller
    etter de andre. Lydnivåene lest av gain-nodene. Ekte bildeløkke med ekte klikk og `history.back()`
    (øvelsens meny → tittel → kalender). Ingen JS- eller WebGL-feil.
  - Ikke gjort: fortsatt ikke prøvd på Tab S6/Firefox og ikke lyttet på; Playwright-suitene er ikke kjørt (Playwright
    er ikke installert her); sesong, tour og felles rekordside gjenstår (punkt 8 i `luke5v2/HANDOFF.md`).
- 2026-12-13 (økt 22, tilløp og figurer, lokalt på Erlends PC — ikke pushet): Erlend har spilt over hjemmenettet
  («beste luken til nå»). To ting fra ham: snø dekket nedre del av tilløpet i flyvebakken, og figurene må bli
  atskillig bedre.
  - Tilløpet (`venue.js`): lia under tilløpet lå høyere enn sporet på nedre del — på alle tre bakker (normal 8–66 m
    fra toppen, stor 10–68 m, fly 14–70 m), ikke bare flyvebakken. Bakken under tilløpet er nå
    min(naturlig li, sporet − 0,7 m) (`Venue.CUT`, `deckY()`, `hillside()`).
  - Ny `js/figure.js` (`G.Fig`): ett felles byggesett for alle utøvere. En kroppsdel er en rekke tverrsnitt med hud
    over (glatte normaler): runde, avsmalnende lemmer med avrundede ledd, en overkropp med hofter, midje og skuldre,
    et hode med kjeve, nese, øyne, lue eller hjelm; harde ting (ski, børse, kost) har rektangulært snitt og flate
    sider. Fargefelt males per flate (`paint(i, j, a, cap)`), startnummer er syvsegmentsifre. Alt skrives som
    firkanter i motorens `world`-oppsett til en «sink» (`G.Fig.Sink` med eget nett, eller skiskytingens `DynBuf`
    med lys regnet per punkt).
  - De tre figurtypene er bygd om med settet (leddene/posene er de samme som før, så fysikk og styring er urørt):
    hopperen (`jumper.js`: dress med sidefelt og striper, startnummer, hjelm med briller, støvler, bindinger, ski
    med farget overside), skiskytterne (`biathlon_skier.js`: drakt i nasjonsfarger, startvest med nummer foran og
    bak, børse med reimer på ryggen, lue, briller, staver med håndtak og trinse; stående skyting er nå sidelengs
    med støttearm, og stavene ligger ved matta mens det skytes) og curlingspillerne (`curling_people.js`: jakke med
    skuldre, stolpe og mansjetter i lagets andre farge, bukse, sko, hansker, strikkelue med dusk, kost).
  - Detaljnivå: `G.Fig.lod` 2/1/0 og nytt felt `fig` i `QSTEPS` (HIGH 2, MEDIUM 2, LOW 1, LOWEST 0). Skiskyting:
    du tegnes alltid fullt; de andre deler et punktbudsjett, nærmest først (`FIG_COST`, `FIG_MAX`, `FIG_MS` i
    `biathlon.js`), som følger hvor fort enheten faktisk bygger figurene (målt over mange bilder, fordi klokka er
    grov i noen nettlesere). Curling: en spiller som står stille i en fast positur kopieres fra forrige bilde.
  - Målt på PC-en (Chromium i appen), per figur: hopper 6 380 punkter / 0,22 ms (før 0,18 ms); skiskytter fullt
    6 544 / 0,34 ms, mellom 3 080 / 0,15 ms, enkel 800 / 0,05 ms (før 696 / 0,05 ms); curlingspiller 5 400 /
    0,19 ms (før 0,10 ms, men bare 22 % av figurene bygges på nytt i en kamp). Skiskyting er altså den eneste
    øvelsen som er blitt dyrere; budsjettet holder den verste rammen nær det gamle nivået.
  - Bump: `index.html` `?v=4` (laster `js/figure.js` etter `mesh.js`), `sw.js` `luke5v2-v4`; `curling-dev.html`
    laster også `figure.js`.
  - Tester: `jump_test.js 80` ALL OK (76), `biathlon_test.js 80` ALL OK (50), `curling_test.js` ALL OK (69, uten
    `match`). I nettleser (Chromium i appen, 1280×690, `?capture=1`): robothopp i flyvebakken til resultat og
    tilløpskameraene i alle tre bakker (hele sporet synlig), framprovosert fall i storbakken (filledokka og
    reisingen), en sprint med `BI.dev.auto` gjennom liggende og stående skyting, en hel CPU-mot-CPU-kamp i curling,
    figurene side om side på alle tre detaljnivåer, budsjettet prøvd med påtvunget treg enhet, og tittel →
    skiskyting → skytebane med ekte bildeløkke og klikk. Ingen JS- eller WebGL-feil.
  - Ikke gjort: ikke prøvd på Tab S6/Firefox (der er figurbyggingen bare anslått: 3–4 ganger tregere enn PC-en) og ikke lyttet på;
    Playwright-suitene er ikke kjørt (ikke installert her); sesong, tour og felles rekordside gjenstår.
- 2026-12-13 (økt 22, forts.: «det lagget noe i skihoppingen på brettet», lokalt — ikke pushet): gjelder trolig
  versjonen han spilte før de nye figurene. Lest og målt på PC-en uten å finne en synder som kan kuttes blindt:
  spill-logikk + tegnekommandoer tar 0,4 ms per bilde (median, p95 0,6 ms; verste enkeltbilder 5–9 ms ved første
  bilde og resultatkortet), under 1 MB søppel per sekund, ingen ventende WebGL-kall per bilde, ingen dyre
  2D-operasjoner i HUD-en. Det som gjenstår (grafikkbrikken, kantutjevningen, 2D-laget i Firefox, enkeltrykk) kan
  bare måles på brettet.
  - Ny `js/bench.js`: **ytelsestest for ekte enhet**, `luke5v2/?scene=bench` (går av seg selv, ca. ett minutt).
    Robothopp i flyvebakken. (1) Hva et bilde koster med grafikkbrikken medregnet: tegn, så `readPixels` av én
    piksel (venter på brikken, så tallet er sant selv om skjermen er låst til 60 Hz), tre øyeblikk (tilløp, svev,
    landing) på MEDIUM, LOW og HIGH. (2) Hva hver del koster (`G.R.skip`: himmel, nordlys, fjell, verden, snø,
    publikum, lyskjegler, glød, snøfall; skygger) og samme bilde med færre piksler. (3) Ekte bildetakt gjennom et
    helt hopp, med og uten at 2D-laget tegnes, og en liste over enkeltrykk over 30 ms. (4) Siden lastes på nytt
    med kantutjevning snudd (`?aa=0|1`, ny i `main.js`) og måler grunnbildet igjen. Resultatet vises som tekst og
    sendes linje for linje til serveren siden kom fra (`bench-report?i=..&t=..`: filserveren svarer 404 og skriver
    linja i loggen sin — det er alt som trengs). `&fast=1` driver testen med tidsur der ingen bilder vises (skjult
    fane). Ingenting lagres.
  - `core.js`: `G.no2d` (2D-laget røres ikke) og `G.onFrame(ms)` — begge bare for testen.
  - Bump: `index.html` `?v=5` (laster `js/bench.js` før `main.js`), `sw.js` `luke5v2-v5`.
  - Tester: de tre node-suitene ALL OK (76 / 50 / 69). I nettleser: et vanlig robothopp til reprise med v5 uten
    feil; ytelsestesten kjørt to ganger til FERDIG med `&fast=1`, og linjene lest i serverloggen.
  - Venter på: at Erlend kjører testen på Tab S6. Først da velges tiltak (oppløsning, kantutjevning, tegnerekkefølge
    for himmelen, 2D-laget eller førstegangsrykk).
- 2026-12-13 (økt 22, forts. 2: laggen i skihoppet — målt på brettet og rettet, lokalt, ikke pushet):
  - **Første ekte tall fra Tab S6** (Firefox 162, Android 12, Adreno; testen sto i stående format, 800×1144, dpr 2).
    Et bilde tegnet og ventet på (`readPixels`): MEDIUM 1040×1487 med kantutjevning 22,8 / 25,0 / 28,2 ms (tilløp /
    svev / landing), LOW 800×1144 16,5 / 19,0 / 20,8, HIGH 1280×1830 28,5 / 34,3 / 35,9. **Uten kantutjevning**,
    MEDIUM: 11,2 / 16,2 / 13,8 — kantutjevningen alene koster altså rundt 11 ms. Samme bilde med færre piksler
    (med kantutjevning): 1,0 MP 14–18 ms, 0,66 MP og 0,3 MP ca. 12 ms (gulv). Bildetakten sett fra
    `requestAnimationFrame` var likevel helt jevn (16,6 ms, ett rykk på 33 ms i et helt hopp): tidsstemplene der
    følger skjermen, så de avslører ikke om grafikkbrikken henger etter. 2D-laget: 1,0 ms js. Delkostnadene i
    første versjon av testen var ubrukelige (brikken skifter klokkefart underveis; summen ble 60 ms av 23).
  - **Hovedfunnet, uavhengig av enhet:** hoppet simuleres i faste steg på 1/120 s og ble tegnet rett fra siste
    steg. Målt i et robothopp i flyvebakken: 80 av 932 bilder hadde over 20 % feil bevegelse (verst 100 %: bildet
    sto stille). Mest i sakte film etter en god sats (0,3× fart gir 0,6 steg per bilde, altså stillstand i fire av
    ti bilder), og ellers et halvt steg for lite hvert tredje sekund på en skjerm som ikke går på nøyaktig 60,0 Hz
    (brettet: ca. 60,2). Rettet i `game.js`: `prevF`/`prevS` tas før hvert steg, og `render3d` tegner øyeblikket
    klokka har nådd mellom de to siste stegene (`liveFrame`, `mixFrame` — samme blanding som reprisen bruker —
    og `viewOf`, et lett utsyn over hoppet som kameraet får, med blandet `t`, `x`, `y`, `s`). Skyggehopperens tid
    følger med. Etter: 0 bilder over 20 % (verst 12 %, ekte akselerasjon) på 59,9 / 60,0 / 60,2 / 120 Hz og i
    sakte film. Fysikk, resultater og reprise er urørt (stegene er de samme).
  - **Kantutjevning av på berøringsskjermer** (`main.js`): velges ved oppstart og kan ikke byttes senere. Nå: HIGH,
    eller MEDIUM på enheter uten berøring. Brett og telefon (starter på MEDIUM) går uten, med mindre HIGH velges
    for hånd. Kantene blir noe mer taggete der.
  - **Ytelsestesten, versjon 2** (`js/bench.js`, `luke5v2/?scene=bench`): starter med ett trykk (åpner fullskjerm
    og lyd som i spillet), måler «sync» (ett bilde ventet på) og «burst» (ti bilder på rad, én venting) i tre
    øyeblikk og på seks pikselbudsjett, delkostnader med grunnbilde og variant annenhver gang, et helt hopp i
    vanlig fart på enhetens startkvalitet, og seks sekunder på HIGH med en venting hvert 30. bilde (viser om
    nettleseren skjuler overbelastning for AUTO-kvaliteten). Andre sidelasting: kortversjon med kantutjevning
    snudd. Siste linje er `SLUTT`.
  - Nytt verktøy `luke5v2/tools/lan_server.py`: filserver for hjemmenettet som også skriver testens linjer (og
    sider andre enheter åpner) til en tekstfil. Den forrige serveren ble stoppet av appen mens Erlend prøvde.
  - Bump: `index.html` `?v=6`, `sw.js` `luke5v2-v6`.
  - Tester: node-suitene ALL OK (76 / 50 / 69), `node --check`, `git diff --check`. I nettleser: tilløp, sats i
    sakte film, svev, landing og reprise sett etter endringen, uten feil; testen kjørt til `SLUTT` på PC-en, og
    starten med trykk prøvd med etterlignet berøringsskjerm (MEDIUM uten kantutjevning der).
  - Ikke gjort: curling har samme mønster (steg på 1/240 s, fire per bilde) — mye mindre synlig, ikke rettet.
    Filledokka ved fall blandes ikke. Om AUTO-kvaliteten er blind i Firefox, og om brettet tåler flere piksler
    uten kantutjevning, avgjøres når versjon 2 av testen er kjørt på brettet.
- 2026-12-13 (økt 22, forts. 3: finpuss av menyene før push, lokalt, ikke pushet):
  - Erlend på brettet etter forrige runde: «Det lagger ikke, og er blitt veldig bra.» Han sendte et skjermbilde av
    resultatkortet i trening (1280×800): teksten lå under og utenfor de skrå kantene.
  - **Årsaken:** `G.hud.plate` lot skråkanten og fargestripa vokse med høyden (28 % og 12 %). Greit på en linje,
    men på det 196 u høye kortet ble kanten 55 u og stripa 23 u, mens teksten sto 22 u inn. Nå stopper begge ved
    en banners størrelse (`skew(h)`: høyst 17 u, stripa høyst 7,5 u), og kort og tavle har faste marger innenfor.
  - **Resultatskjermen i hopp** (`game.js` `resultsLayout`, `hud.js` `card`/`board`/`distance`): lengdeplata står
    over kortet (glir dit fra der den sto etter landingen), kortet har landingen i overskriften (TELEMARK / TO BEIN
    / HÅNDNEDSETTING / FALL — sto før skjult bak kortet), analyselinja tilpasses bredden, og i konkurranse står
    tavla ved siden av kortet i samme høyde. Før ble tavla kuttet av høyre kant på brettet. På en lav skjerm
    (telefon på siden) er det ikke plass til plata: den toner ut, og kortet viser lengden selv.
  - **Gammel feil funnet underveis:** `this.standings` ble aldri nullstilt, så et treningshopp etter en konkurranse
    viste konkurransens tavle. Nullstilles nå i `newJump`.
  - **Ved porten i konkurranse:** tavla henger under vinden (smalere, 300 u), og hintet i midten flytter seg til
    venstre for den (eller under, på smal skjerm) via `avoid` i `hud.start`. Før lå de oppå hverandre. I stående
    format henger vinden under tittelen i stedet for oppå den (`hud.wind` returnerer hvor den slutter).
  - **Sluttresultatet** (`scenes.js` `final`): plasseringen øverst, lista under med så mange rader som får plass
    over knappene (3–11). Før lå de nederste radene bak knappene.
  - **Knapper i samme rad** (`ui.js`): `b.mates` gir felles tekststørrelse (den minste noen av dem trenger).
    Brukt på INNSTILLINGER/KALENDER (58/42), HJELP/INNSTILLINGER i hoppmenyen (37/63 — «SLIK HOPPER DU» heter nå
    «HJELP» på knappen), de tre knappene under resultatkortet (uten ikoner når de er smale) og de to under
    sluttresultatet (38/62).
  - **Innstillinger:** to kolonner når lista er lang og skjermen bred (hoppmenyens ti valg): knappene er
    fingerhøye også på telefon. **Pause i hopp** har fått overskriften PAUSE, som de to andre øvelsene.
  - **Curling:** oppsettet får plass på en telefon på siden (START lå delvis utenfor skjermen; mindre overskrift og
    lavere rader der), linja om hvem sin stein det er står på en egen liten plate, og resultatpanelet er så høyt
    som innholdet og tettere (0,86). **Skiskyting:** andre linje under navneskiltet står på en egen stripe.
  - Bump: `index.html` `?v=7`, `sw.js` `luke5v2-v7`.
  - Sett i nettleser etter endringen, på 1280×800, 800×360 og 390×760: tittel, hoppmeny, innstillinger (begge),
    porten i trening og konkurranse, pause, resultat i trening og konkurranse, fall, sluttresultat, curling oppsett
    / sikting / pause / resultat, skiskyting meny / start / pause / resultat. Ingen feil i konsollen. Node-suitene
    ALL OK (76 / 50 / 69), `node --check`, `git diff --check`.
  - Ikke gjort: hopperen står fortsatt bak kortet på resultatskjermen (kameraet er urørt). Lyd ikke prøvd.
    Playwright-suitene er ikke kjørt (ikke installert her); `browser_test.py` trykker på «INNSTILLINGER», som
    fortsatt finnes.
- 2026-12-14 (økt 23, ferdigstilling): mappa er nå `luke5/` (gamle 2D-FROSTLEKENE slettet med `git rm -r luke5`,
  så `git mv luke5v2 luke5`). Cache `luke5-v4` (rydder `luke5-`), `?v=8`, `G.VERSION` 2.0.0, manifestet beskriver
  alle tre øvelsene. Stiene i `tools/` peker på `luke5/`. Lagring beholder `l5v2_` (ingen kollisjon med gamle
  `l5_`-rekorder). Node-suitene: hopp 76/76, skiskyting 50/50, curling alle deler
  grønne med 2 partier (52 + 21; full kjøring med 24 partier tar over en halvtime på denne PC-en og ble avbrutt). Røyktest i nettleser:
  kalenderen og alle seks lukene uten konsollfeil, alle tre øvelsene åpner fra tittelen. Alle `ASSETS` i alle
  `sw.js` finnes på disk. Flettet til `main` sammen med luke 6.
- 2026-12-15 (økt 27, branch `flerspill`): Erlend: «I svevet krysser hopperen skiene. Endre sånn at det er en
  mellomting mellom V og W-stil. Dvs litt avstand mellom baktuppen av skiene» (med et eksempelbilde). Rettet i
  `fly`-stillingen i `jumper.js` (se «V-en i svevet» under Grafikk). `?v=11`, cache `luke5-v7`. `jump_test.js` fikk en
  sjekk med selve hoppermodellen (`m4.js`, `figure.js`, `jumper.js` lastes i node): 840 stillinger gjennom hele svevet
  (sats, V-en som åpner seg, lening fram og bak, landingsforberedelse) — baktuppene minst 17 cm fra hverandre, i fullt
  sveve en åpen V. ALL OK (78). Sett på i hodeløs Edge: ovenfra, bakfra, nedenfra og fra siden (`view`-scenen med egne
  kameraer), og et demohopp med spillets eget kamera etter 0,6 og 2,5 s i lufta. Lukebildene (`luke5.webp`,
  `luke5-en.webp`) laget på nytt med `cdp_shot.js` + `thumb_luke5.js` (det norske er nå samme bilde som det engelske
  med norsk tekst; det gamle var fra `thumb.py`).
  - Samme økt, runde 2: Erlend: «Gjør skiene litt lengre, likt dagens skihopperes, og gjør V'en litt bredere, mer
    avstand mellom baktuppen, også likt dagens hoppere». Skiene 2,5 → 2,72 m med bindingen der reglene setter den, V-en
    24° → 31°, baktuppene 17 → 26 cm (se «Skiene som dagens hoppere har dem» og «V-en i svevet» under Grafikk).
    `?v=12`, cache `luke5-v8`. `jump_test.js` sjekker nå også skilengda mot kroppshøyden (≤ 145 %), bindingen (≤ 57 %)
    og V-vinkelen (28–40°); baktuppene minst 17 cm fra hverandre gjennom alle 840 stillingene, 25 cm i fullt sveve.
    ALL OK (81). Sett på i hodeløs Edge: ovenfra, bakfra, nedenfra, fra siden, telemark, startbenken (tuppene går under
    bommen foran, som før), tilløpet, satsen og et demohopp med spillets kamera. Fall i node: 12 fall (fly/telemark/
    forberedelse, tre steder i bakken) — skiene holder lengda, løsner og blir liggende. (Landingskameraet i demoen så rart
    ut i hodeløs Edge, men like rart med de gamle skiene: ikke en følge av endringen, ikke undersøkt videre.)
    Lukebildene laget på nytt.
  - Samme økt, runde 3: siktelinja i curling (se curling-loggen, «Luke 5 v2 — CURLING»). `?v=13`, `luke5-v9`.

---

# 🎁 Luke 6 — NATTFRAKT (rakettslede over Trondheim, branch `luke6`, mappe `luke6/`)

> Julaften i Trondheim: nissen flyr en slede med to små rakettmotorer og leverer pakker, juletre, stjerne og
> grøtgryte i et tau under sleden — ned i piper med farget bånd, i felt og på toppen av treet på torget.
> Sjanger: «to-motors lander» (egen bane, egne regler, egen grafikk og lyd; ingen kopi av noe bestemt spill).

## Hva
- 10 baner: PRØVETUREN, FØRSTE PAKKE (Møllenberg), BRYGGENE (Bakklandet, elva og Gamle bybro), JULETREET og
  STJERNA (Torvet), DOMEN (Nidarosdomen), KAIA (Solsiden), TÅRNET (Tyholt, vind), FJELLET (Gråkallen, snøstorm),
  MIDNATT (hele byen, fyrverkeri og «GOD JUL!» til slutt). Neste bane låses opp når forrige er levert.
- Medaljer etter par-tid (gull/sølv/bronse), rekord per bane, spøkelset av beste runde (0,1 s-punkter i
  localStorage), én gjemt gullstjerne per bane. **Hemmelighet:** alle ti stjernene gir et valg i innstillingene.
- Krasj eller tom tank → tilbake til siste plattform / nærmeste påfylling (+5 s). Last som knuses eller havner i
  elva kommer tilbake der den lå.
- **Tittel (fra økt 24):** SPILL (stor), DUELL | KAPPFLYGING, så HVORDAN / INNSTILLINGER / KALENDER.

## DUELL (fra økt 24, `js/duel.js`, 2–4 spillere etter tur på samme enhet)
- Oppsett: antall spillere ‹ › 2–4 og bane ‹ › (alle ti, også de som ikke er låst opp ennå; huskes i `l6_duel`). Hver spiller har sin farge
  (RØD, BLÅ, GRØNN, LILLA — sleden males i den, `G.PLAYERS`, `SK.mesh.bodyCol`).
- Før hver tur: «SPILLER n» i stor farget skrift, tida å slå og lista så langt, KLAR!. Under turen: «SPILLER n / Å slå
  x,xx» under klokka, og **lederens runde som spøkelse i lederens farge** (`u_ghostCol`). Pausemenyen: FORTSETT / GI OPP
  BANEN (ikke i mål) / AVSLUTT DUELLEN. Etter turen: tid med hundredeler, plass, «Slo SPILLER n med x,xx s», NESTE.
- Resultater per bane: plass, tid og poeng (n − plass; likt delt plass; ikke i mål = 0), SAMMENLAGT med totalpoeng.
  NESTE BANE / SAMME BANE / VELG BANE / AVSLUTT. Rekkefølgen roterer per runde. Duellturer teller ikke på rekorder.

## KAPPFLYGING (fra økt 24, `js/kapp.js` + `js/kappnet.js` + `js/net.js`, 1–4 på hver sin enhet)
- Inspirert av sjangeren «portløp med skyvekraft» (egne baner og regler): fly mellom flaggportene i riktig rekkefølge,
  opp mot himmelen og ned mellom husene. Uten last, uten tank; krasj = 1,6 s, så står sleden stille i lufta ved
  siste port til piloten gir gass (klokka går hele tida). Raskeste tid vinner; løpet slutter når alle er i mål eller 45 s etter den første.
- Baner (`K.COURSES`, bygd på brettene i race-modus: `levels.build(id, {race:true})` uten last/soner/stjerner):
  **BYRUNDEN** (Møllenberg, 13 porter), **KAIA** (Solsiden, 9), **SPIRET** (Nidarosdomen, 9). Pil med avstand til neste.
- **Flaggportene** (fra økt 25; før det ringer): to rød-hvite stenger med en åpning på 9 m (`K.HW` = 4,5 m hver vei,
  kortere der en vegg er nærmere) og et flagg med portnummeret (5×3-piksler) på hver stang; målporten har rutete flagg.
  Port i baneformat `[x, y, akse?, hw?]`: akse `'v'` = loddrett åpning (fly sidelengs gjennom), `'h'` = vannrett (stup
  eller klatre gjennom); uten akse velges den etter retningen fra porten før til porten etter (`K.shape`). En stang som
  når en vegg innen 8 m (14 m nedover) festes i den, ellers står den fritt 2,6 m med en lykt på enden. Gjennom = sledens
  sentrum krysser linja mellom stangtuppene (`K.crosses`), begge veier. Utseende etter tilstand (`SK.gates`, bufret per
  bane): neste = gull med lysende flagg og en lysrekke over åpningen (rødlig ved mål), senere = bleke, tatt = svakt grønne.
  Stupporter: BYRUNDEN 4 og 7, KAIA 8, SPIRET 3 (mellom domtårnene) og 6.
- Rom som i NISSERENNET: LAG ROM → kode, BLI MED → tast kode. Verten styrer plassene (RØD er verten; de tre andre
  CPU / AV, eller en gjest), bane og CPU-nivå (ROLIG / MIDDELS / RASK). FLY! → felles nedtelling på vertens klokke.
  Alene i rommet = løp mot CPU-piloter (uten nett).
- Hver enhet flyr sin egen slede lokalt (ingen forsinkelse på egen styring); 20 ganger i sekundet sender hver sin
  posisjon til verten, som sender alle til alle. De andre tegnes minst 140 ms bak i tid, mellom to meldinger (glatt),
  med opptil 0,25 s fremskriving om en melding uteblir. Kommer meldingene senere (over internett), tegnes de lenger bak:
  hvor sent meldingene kommer følges (raskt opp, sakte ned), og forsinkelsen settes til det + 70 ms (maks 450 ms). CPU-pilotene flyr hos verten. Mål og plasseringer avgjøres av
  verten (`fin` → `res`, `over`). Sledene kolliderer ikke med hverandre.
- HUD: bane og «PORT n / N», klokke, plasseringsliste, navnelapper over de andre, kantpiler når de er utenfor bildet.
  Pause: løpet går videre (unntatt alene mot CPU). Verten: AVBRYT LØPET FOR ALLE / STENG ROMMET; gjesten: FORLAT.
  Resultat: verten STENG / NY BANE / OMKAMP; gjesten venter på verten.
- **Gjeninnkobling** (fra økt 26; felles del i `net.js`, se KJELKENATT → NISSERENNET PÅ NETT): mister en gjest nettet,
  skjules sleden dens hos de andre («X mistet nettet …», BORTE i plasslista, ingen navnelapp/kantpil) og meldingskøen
  dens tømmes; den flyr videre alene med rød linje «Mistet nettet – kobler til igjen …» / «Fly videre! N s» (uten
  kontakt skjules de andre gjestene; CPU-pilotene hos verten også, de flyr der). Ved retur glemmer verten siste
  posisjon og køen, sender start, resultater (med krasj), `gone`/`away` stille og `over` hvis løpet er slutt;
  gjesten sender `fin` på nytt om den kom i mål mens den var borte. `start` igjen for samme løp (samme `at` og bane)
  ignoreres. Lobbyen: BORTE … på plassen og nedtellingslinje hos gjesten. Plasslista måler navnene, så kolonnen til
  høyre (tid, BORTE, port) aldri renner inn i et langt navn; meldingene tegnes under lista, og det røde feltet ligger
  nederst på skjermen (over resultatlinjene når noen er i mål), så verken sleden eller lista dekkes.
- **CPU-piloten** (`K.GateBot`): planlegger en fartsvektor mot neste port (rett linje når den er fri, ellers langs et
  avstandsfelt rundt hindringene, `K.nav`), med fart den rekker å bremse fra og sving mot porten etter; sikter på punktet
  i åpningen (godt inn fra tuppene) med kortest vei videre, og holder farten nede nok til å rekke inn i åpningen sidelengs; egen
  fartsregulator over motorene; rygger ut etter støt; står den fast i 12 s, settes den tilbake. Nivå `K.SKILL`.

## Kontroller
- Berøring: venstre halvdel = venstre motor, høyre halvdel = høyre motor (finger kan gli over midten).
  Én motor vipper sleden og skyver den mot motsatt side; begge løfter. «Speilvendt» bytter sidene.
- Tastatur: ←/A, →/D, ↑/W/mellomrom = begge, Esc/P pause, R ny start. Spillkontroll: LB/RB eller LT/RT, A = begge.
- Styrehjelp (gyro) STERK / VANLIG / SVAK / AV. Lærehint på de to første banene (forsvinner etter 10 s hver).

## Fysikk (`js/sim.js`, ren logikk, 240 Hz, kjører i node)
- Stivt legeme med to meier, to motorer, tau med fjær (last som pendel), vind (basis + kast, sterkere med høyden),
  skade, drivstoff (`burn` 0,5), påfylling på grønne plattformer. Landing = begge meier rolig på plattform i 0,45 s.
- `Bot` (robotpiloten) flyr alle baner: brukes i testen og som bakgrunn i menyene.
- Banene bygges i `js/levels.js` (hus, blokker, brygger, plattformer, bakke, vann, landemerker, piper med sone).

## Grafikk (`js/world.js`, `sled.js`, `render.js`, `shaders.js`, `fx.js`)
- WebGL1, alt modellert i kode: hus med gavl mot kameraet, snø på tak, istapper, lysslynger, adventsstjerner,
  lysestaker i vinduene, lykter, grantrær, domen, Tyholttårnet, Gamle bybro, kaier, skip, kran. Lys bakt inn per
  hjørne + 6 bevegelige lys (flammene, lykta, blink). Materialer i shaderen: snøglitter, panel, tegl, puss,
  takfals, stein, glass.
- Dybdedis måles bak spilleplanet (z < 0), så husrekkene bak glir inn i blåtonet dis mens alt du kan treffe står
  skarpt; landemerkene ligger i et eget lag med tynnere dis. Bak byen: snøslette med hundrevis av vindus- og
  gatelys helt bort til åsene (synlig når du flyr høyt).
- Kameraet har «arkitektlinse» (forskjøvet projeksjon, `proj[9]`): øyet litt over sleden så takene vises, men
  vertikale linjer står loddrett.
- Elva speiler byen (eget speilpass på HØY/MIDDELS). Nordlys, stjerner, snøfall, røyk fra piper, damp fra gryta,
  flammer, snøfokk under motorene, gnister, skygge under slede og last, kontur av sleden bak hus, fyrverkeri.

## Lyd (`js/audio.js`, alt syntetisert)
- To motorstemmer panorert venstre/høyre, vind, bjeller etter fart, knirk i tauet, kirkeklokke, én-skudd-lyder.
- Musikk i menyene: «Glade jul» (Gruber, fri) som spilledåse med strykere og bass.

## Arkitektur (`luke6/js/`)
- `core.js` (G, lagring `l6_`, kvalitetstrinn), `m4.js`, `gl3d.js`, `mesh.js`, `input.js`, `ui.js` (fra luke 5 v2),
  `sim.js`, `levels.js`, `shaders.js`, `world.js`, `sled.js`, `render.js`, `fx.js`, `audio.js`, `hud.js`,
  `game.js` (`Run` + `play`-scenen, rekorder `G.REC`, duell-turer), `scenes.js` (tittel med robotpilot, baner,
  innstillinger, hjelp), `kapp.js` (kappflyging: baner, porter, `GateRun`, `GateBot`, ren logikk), `duel.js` (duell:
  poeng og scenene), `net.js` (samme som i luke 3), `kappnet.js` (rom, lobby og løpet på nett), `main.js`.
- Dev: `?scene=play&level=<id>`, `?capture=1` (stegvis med `G.stepFrames`), `?fps=1`, `?q=high|medium|low`,
  `?all=1` (alle baner åpne), `?fresh=1`.

## Verktøy (`luke6/tools/`)
- `node luke6/tools/sim_test.js [assist] [ids...]` — fysikksjekker + robotpiloten flyr alle baner (ALL OK).
- `node luke6/tools/kapp_test.js` (fra økt 24) — portene (åpning ≥ 6 m i fri luft, ingenting mellom tuppene, i brettet,
  under tynn luft, over vannet, minst 20 m mellom; ved siden av tuppen teller ikke, begge veier gjennom teller),
  kappflygingens regler (porter i rekkefølge, mål, krasj → siste port,
  hold, framdrift), og CPU-piloten flyr hver bane på hvert nivå fra alle fire startplasser (maks 1 krasj, 2 på RASK).
- `luke6/tools/kapp_net_test.html` (fra økt 24, i nettleser fra lokal server; `?n=1..3` gjester, `?leave`,
  `?course=byrunden|kaia|spiret`; som over internett: `?lag=60&jitter=40&loss=0.03`, fra økt 25) — vert og gjester i rammer lager/blir med i rom, alle sledene flys av CPU-piloten,
  måler hvor de andre tegnes mot der de faktisk var, samme resultat overalt, omkamp, gjest som går, verten stenger.
  Fra økt 26 `&drop=guest|host[&black=9000]`: den ene mister nettet midt i løpet (forbindelsene og sentralene
  stenges), og testen sjekker at de andre merker det og venter, at den flyr videre alene (strekning mot en annen
  slede), at den kobler seg til igjen med samme plass og at de andre ser sleden der den er nå.
- `lan_server.py` (som luke 5), `core-node.js`/`load.js` (node-laster for testene).

## Logg
- 2026-12-13 (økt 23, lokalt på Erlends PC — ikke pushet): luke 6 bygget fra bunnen på branch `luke6`.
  - Robotpiloten flyr alle ti banene uten krasj med ekte tanker (`sim_test.js`: 89–608 s, roboten er treg med vilje).
  - Sett i nettleser på 1280×800, 800×360 og 390×760: tittel (robot i bakgrunnen), baner, innstillinger, hjelp,
    spill på alle baner, lærehint, gullstjerne, spøkelse, pause, resultat, siste bane med fyrverkeri. Ingen
    konsollfeil. Lyd: alle lyder og musikken kjørt uten feil (ikke lyttet på).
  - Ikoner og lukebilde laget fra ekte frames i nettleseren.
  - Ikke gjort / usikkert: ytelse på ekte nettbrett ikke målt (73k trekanter, ~33 tegnekall, 1–6 ms JS per
    frame på PC); par-tidene er satt for mennesker og ikke prøvd av et menneske ennå.
- 2026-12-14 (økt 23, til `main`): Erlend har prøvd luka. `luke6` (som også har `luke5-samlet` i seg) flettet inn i
  `main` og pushet i én push uten `[skip netlify]`, sammen med FROSTLEKENE 2 (se luke 5 v2-loggen).
  - Småretting før det: bestemt form på lastene i meldinger og oppgavetekst (`G.DEFN`), gnister rundt de gjemte
    stjernene, «GOD JUL!» og større fyrverkeri før resultatet på siste bane, `<noscript>` på norsk.
- 2026-12-14 (økt 24, branch `flerspill`): Erlend: «Digger luke 6» + ønsker: en duellmodus for 2–4 etter tur på samme
  enhet, og et portløp opp mot himmelen og ned mellom husene på hver sin enhet på lokalt nett. Versjon 1.1.0, `?v=2`,
  SW-cache `luke6-v2` (+ `kapp.js`, `duel.js`, `net.js`, `kappnet.js` i `ASSETS`).
  - **DUELL** og **KAPPFLYGING** bygget (se egne seksjoner). Fire spillerfarger på sleden, spøkelset kan farges,
    ringporter modellert i kode, HUD-en delt opp i hjelpere (`G.HUD.edge/msgs/halves/warn`) som begge modusene bruker.
  - Småretting underveis: fyrverkeriet fra siste bane kunne henge igjen til neste runde (nullstilles nå i `enter`).
  - **kapp_test** ALL OK: CPU-piloten flyr alle tre banene på alle nivåer fra alle fire startplasser uten krasj
    (BYRUNDEN ~87 / 72 / 65 s, KAIA ~79 / 68 / 65 s, SPIRET ~103 / 92 / 87 s for ROLIG / MIDDELS / RASK).
    **sim_test** ALL OK (alle ti banene, race-modus i `levels.js` rører ikke vanlige brett).
  - **kapp_net_test** ALL OK med 2 gjester (KAIA) og med 3 gjester der én går midt i (BYRUNDEN): rom på ~2,5 s,
    nedtelling i takt (0 ms forskjell), samme resultat hos alle, de andre tegnes der de faktisk var (snitt 0,02 m,
    p99 0,06 m, maks 0,15 m over ~35 000 målinger), omkamp, verten stenger → gjestene får beskjed.
  - Sett i nettleser: tittel (400×800), duell hele veien (oppsett, tur, spøkelse i lederens farge, GI OPP, resultater),
    kappflyging mot CPU i 800×400 (lobby, nedtelling, løp, resultat), vert + gjest side om side (lobby, løp, resultat,
    «VERTEN STENGTE ROMMET»). Ingen konsollfeil.
  - Ikke prøvd på ekte separate enheter ennå (bare rammer på samme PC, uten ekte wifi-forsinkelse). Håndtrykket trenger
    internett (meglerne); spilltrafikken går direkte på hjemmenettet. Lydene gjenbrukes (port = pipeklokka,
    nedtelling = blipp, mål = fanfare); ingen egne lyder for modusene. Lyd ikke lyttet på.
- 2026-12-14 (økt 25, branch `flerspill`): Erlend testet og syntes ringene var litt vriene → porter/flagg man passerer
  mellom, med god avstand og tall på flaggene (bilde av et gammelt portløp som inspirasjon). `?v=3`, SW-cache `luke6-v3`.
  - **Flaggportene** (se KAPPFLYGING): `buildRing` ut, `buildGate` + `SK.gates` inn; gjennom = krysse linja mellom
    tuppene. Nye stupporter (BYRUNDEN 4 og 7, KAIA 8, SPIRET 6), BYRUNDEN 4 flyttet til (128, 33), 7 til (215, 9).
    Ikonet i menyen er nå en port; hjelpeteksten forklarer flaggene.
  - **CPU-piloten** sikter rett gjennom et punkt i åpningen og bremser så den rekker inn sidelengs (før: bommet og
    snudde). **kapp_test** ALL OK med nye portsjekker, 0 krasj: BYRUNDEN ~81 / 67 / 62 s, KAIA ~79 / 68 / 66 s,
    SPIRET ~105 / 92 / 87 s (ROLIG / MIDDELS / RASK).
  - **Nett over internett:** de andre tegnes nå lenger bak når meldingene kommer sent (se KAPPFLYGING), og
    `kapp_net_test` fikk `?lag/jitter/loss`. ALL OK på wifi-fart; med 60–100 ms per strekning og 3 % tap (3 gjester,
    BYRUNDEN): snitt 0,04 m, p99 0,14 m, tegnet ~0,19 s (vert) / ~0,3 s (gjester) bak; med 120–200 ms og 8 % tap
    (SPIRET, gjest som går): p99 0,18 m, alt OK. Om internett generelt: se «Over internett» under NISSERENNET (luke 3).
  - Sett i nettleser: alle portene på alle tre banene på nært hold, menyikon, hjelpetekst (liggende og stående).
  - Etterpå: lobbyen og hjelpeteksten anbefaler samme wifi, men sier at det går over internett når alle har egen
    IP-adresse (fem linjer i lobbyen; feilmelding fra forrige rom står i stedet for første linje). Sett i 844×390 og
    390×800. Erlend tester over internett selv før noe mer (TURN-relé) bygges.
- 2026-12-14 (økt 26, branch `flerspill`): engelsk navn og lukebilde (se kalenderloggen). Deretter **gjeninnkobling**
  i KAPPFLYGING (se avsnittet; `net.js` felles med luke 3 og 4), `?v=6`, SW-cache `luke6-v6`.
  - `kappnet.js`: `peerAway/peerBack`, `hostAway/hostBack`, `aw` i lobby og start, `start` for samme løp ignoreres,
    `away`-meldingen, `onNetAway/onNetBack/onNetHostBack`, `overList` sendes igjen, `drawAway`, BORTE i lista og lobbyen.
  - Sett i nettleser under bruddet: «GRØNNBORTE» rant sammen, meldingen la seg over plasslista og det røde feltet over
    lista og så over sleden → målt kolonne, meldingene under lista, feltet nederst (sett igjen: dekker ingenting).
  - **kapp_net_test**: `?n=2&drop=guest` ALT OK (merket etter 5,2 s, fløy 62 m alene mot 61 m for en annen, tilbake
    2,7 s etter, avvik 1 m, p99 0,05 m), `?n=2&drop=host` ALT OK, og som før `?n=3&leave&lag=60&jitter=40&loss=0.03`
    ALT OK (p99 0,11 m) på den endelige `net.js` (hilsen også via sentralene, se NISSERENNET PÅ NETT).

# 🎁 Luke 7 — SNØBALLKRIGEN (turbasert snøballkrig over Trondheim, branch `luke7`, mappe `luke7/`)

> Fire lag (NISSENE, TROLLA, SNØMENNENE, PEPPERKAKENE) kaster etter tur på hverandre over Trondheim, i et landskap av
> snø der hvert eneste snøkorn kan graves bort, skli og rase. Sjanger: turbasert «artilleri» med ødeleggbart terreng
> (egne baner, regler, figurer, grafikk, musikk og lyd; ingen kopi av noe bestemt spill).

## Hva
- **KAMP** (2–4 lag på samme enhet, hver plass MENNESKE / CPU LETT / MIDDELS / VANSKELIG / LEDIG): slagmark
  (FESTNINGEN, MUNKHOLMEN, GRÅKALLEN, BAKKLANDET, TORVET eller TILFELDIG), NYTT KART, 1–5 per lag, krefter 50–200,
  tid per tur, snøstorm fra runde n, vind, pakker. Oppsettet huskes (`l7_setup`).
- **FELTTOG**: ØVINGSBANEN (blinker, stjerner etter antall kast) og åtte slag med økende motstand, 0–3 stjerner per
  slag (vunnet: 3 = ingen tapt, 2 = én tapt, 1 ellers), neste låses opp når forrige er vunnet. `★ n / 27` på tittelen.
- **FORTSETT**: kampen lagres ved starten av hver tur (`l7_battle`, terrenget RLE-kodet) og kan fortsettes etter at
  fanen er lukket.
- **PÅ NETT** (fra økt 29): 2–4 lag, hver spiller på sin enhet, ledige plasser kan få CPU; se egen del under.
- Kast: SNØBALL ∞, ISKULE (tung, borer), KONGLE (spretter, smeller etter 3 s), RAKETT (skyvekraft), JULEKULE (glasskår),
  LAVINE (ruller, vokser, begraver), SNØVEGG (bygger ly). Pakker i fallskjerm (+25 krefter eller noe å kaste).
- Regler: én figur per tur går, hopper (fram / høy baklengs salto) og kaster ÉN ting. Ute = tom for krefter, i
  fjorden eller utenfor kartet. Begravd = graver seg ut på sin tur (−8). Fall fra stor høyde gjør vondt. Snøstormen:
  snø over hele slagmarken hver tur, sterkere vind, og **sjøen stiger 14 celler per tur** (så ingen kampe blir evige).
- Når alle menneskelag er ute, er kampen over for spillerne («TAPT!»), selv om CPU-ene fortsatt har mer enn ett lag.

## PÅ NETT (fra økt 29, `js/net.js` + `js/netgame.js`, 2–4 på hver sin enhet)
- `net.js` er en byte-lik kopi av luke 6 sin (meldingssentraler for oppkobling, WebRTC, firesifret kode, BORTE i 25 s
  og gjeninnkobling); appnavn `luke7-krig`, `NETV` 1. Tittelen har PÅ NETT (tre knapper på rad stående).
- **Rommet** = oppsettet i nettmodus (`G.scenes.setup` med `{net:true}`): verten styrer plassene (seg selv på plass 1,
  CPU LETT/MIDDELS/VANSKELIG/LEDIG på de andre, minst to lag), slagmark, NYTT KART og alle regler; en gjest tar en
  CPU- eller ledig plass og kan bare bytte sitt eget lag (`{t:'fac'}`). Navnet fra kalenderen (`KAL.NAME`) er lagnavnet;
  har en spiller truffet månen, får laget hans gullkula. Oppsettet huskes hos verten (`l7_netsetup`).
- **Lockstep**: alle enheter bygger samme `G.Battle` fra samme oppsett. Verten kjører kampen i sann tid; alt som
  endrer kampen er en kommando (`walk`, `jump` (med retning), `throw`, `skip`, `give`, `end`, `gold`) som verten setter
  et stempel på (`b.n`, steg utført) og kjører før neste steg. Verten sender `{t:'k', n, c, h}` hver frame med noe nytt,
  ellers hvert 40. ms; gjestene spiller opp til `n`, ~12 steg (0,1 s) bak, litt raskere når de henger etter.
  Ved starten av hver tur sender verten et fingeravtrykk av kampen (`B.hash()`: tall, vind, figurer, ammo, pakker og
  hele terrenget); en gjest som ikke stemmer (eller får en kommando for sent, eller henger mer enn 20 s etter) ber om
  en kopi (`B.snap(base)`: terrenget som forskjell fra startkartet, ~6 KB) og fortsetter fra den.
- Hvor armen peker, går 15 ganger i sekundet på den raske kanalen (bare til visning: «X SIKTER…» nederst).
  CPU-lag spilles av verten. En spiller som mister nettet spilles av CPU hos verten til den er tilbake (får kampen
  som den er); en som går, blir CPU resten av kampen. Kampen slutter når alle spillernes lag er ute (som lokalt), eller
  med en gang når bare ett lag er igjen (den andre ga opp mens det ikke var dens tur).
- Pause: kampen går videre for de andre (STÅ OVER TUREN, GI OPP, AVSLUTT KAMPEN / FORLAT ROMMET). Resultat: verten NY
  KAMP / ROMMET / STENG; gjesten FORLAT ROMMET («Verten velger neste kamp …»). Felttog og FORTSETT finnes bare lokalt.

## Rammer
- Vanilla HTML/CSS/JS, klassiske scripts, ingen bygg, ingen eksterne filer. Ett 2D-lerret (oppløsning med tak fra
  kvalitetstrinnet), terrenget er et rutenett på 1440×800 celler (`Uint8Array` type + farge) som males til et eget
  lerret bare der det er endret. Fast tidssteg 1/120 s, seedet tilfeldighet: samme kamp i node og nettleser.
- Nettbrett/mobil først (stående og liggende), PC (mus/tastatur/spillkontroll) som bonus. `lang.js` lik kalenderens.

## Kontroller
- **Kast**: sett fingeren hvor som helst og dra bakover som en sprettert (død sone 16, fullt ved 150), slipp for å
  kaste; dra tilbake til start for å avbryte. Prikkene viser kastet uten vind (LANG / KORT / AV i innstillingene).
- Pilene nede til venstre går, hoppeknappen: trykk = hopp fram, hold ≥ 0,28 s = baklengs salto. Våpenknappen åpner
  «HVA VIL DU KASTE?». To fingre flytter og zoomer, øyet viser hele slagmarken.
- Tastatur: ←/→ går, ↑/↓ sikter, hold og slipp mellomrom (kraft), Enter hopp, Backspace salto, Tab/Q/E/1–8 våpen,
  X velger, O oversikt, Esc/P pause. Spillkontroll: venstre spak går, høyre sikter, RT kaster, A/B hopp, LB/RB våpen,
  Y oversikt, Start pause.

## Innhold
- Figurer malt i kode (`art.js`): nisse med lang lue, troll med nese og hale, snømann med flosshatt, pepperkakemann
  med glasur; fire lagfarger (RØD, BLÅ, GRØNN, GULL). Navn per lag (TUFTE, KNURR, KULA, MANDEL …).
- Slagmarkene (`maps.js`): Kristiansten festning, Munkholmen, Gråkallen med hytte og trær, Bakklandet med bryggene og
  Gamle bybro, Torvet med Olav-søyla og juletreet; byen, Nidarosdomen og fjellene som silhuetter bak, nordlys og måne.
- Musikk: «Snøballpolka» (F-dur 2/4, 132 bpm, A A B A, spilledåse + humpa) og lagstemmer (sagtann gjennom
  formantfiltre: «hei», «au», «hopp», «nei», «jippi» …), alt syntetisert i `audio.js`.

## Hemmeligheter (vagt)
- Hjelpeteksten hinter om noe på himmelen. Den som treffer det, får noe som skinner, i hver kamp etterpå (`l7_gold`).

## Arkitektur (`luke7/js/`)
- Ren logikk (kjører i node): `base.js` (G, RNG, matte), `terrain.js` (cellene, fallende løssnø, RLE), `maps.js`
  (kartbygger per tema, startplasser med minsteavstand), `data.js` (våpen, lag, farger), `sim.js` (`G.Battle`: turer,
  figurfysikk, prosjektiler, smell, pakker, storm, lagre/hente), `ai.js` (CPU: planlegger som generator i 6 ms-skiver,
  tre nivåer, speider), `campaign.js` (`G.CAMP`).
- Nettleser: `core.js` (lagring `l7_`, innstillinger, skjerm, kvalitet), `art.js`, `sky.js`, `fx.js`, `view.js`
  (kamera, terrenglerret, figurer, vann, navnelapper), `audio.js`, `input.js`, `ui.js`, `game.js` (`G.Match` +
  `play`-scenen: HUD, sprettert, velger, pause, resultat), `scenes.js` (tittel med CPU-kamp bak, oppsett, felttog,
  innstillinger, hjelp, nettmenyen), `main.js`. På nett: `net.js` (kopi fra luke 6), `netgame.js` (`G.KrigSession`
  = rommet, `G.Lock` = lockstep per kamp), og i `sim.js` `B.cmd`, `B.hash`, `B.snap`/`B.applySnap`.
- Dev: `?fresh=1`, `?fps=1`, `?q=high|medium|low`, `?all=1` (hele felttoget åpent), `?scene=…`, `?lang=en`.

## Verktøy (`luke7/tools/`)
- `node luke7/tools/sim_test.js [n] [nivå]` — CPU mot CPU på alle fem slagmarkene (2–4 lag), lagre/hente, ingen NaN,
  alle kamper slutter innen 120 turer. `node luke7/tools/camp_test.js [nivå]` — hele felttoget med CPU i nissenes
  plass (startplasser, slutt, stjerner). `mapshot.js` (kart som PNG via `png.js`), `load.js` (node-laster).
- `node luke7/tools/cdp.js <scenario.js> [ut] [b] [h] [dpr] [touch]` — egen HTTP-server (8117) + hodeløs Edge (9347) i
  én prosess, samler konsollfeil. Scenarier: `scen_smoke.js`, `scen_layout.js` (alle skjermer i en størrelse),
  `scen_keys.js` (tastatur og berøringsknapper), `scen_restore.js` (fortsett, øvingsbanen, alle lyder),
  `scen_moon.js`, `scen_help.js`, `scen_look.js`, `scen_contact.js` (kontaktark), `scen_icons.js` + `icons.html`
  (ikonene malt med spillets egen kode), `scen_thumb.js` (lukebildene), `scen_cal.js` (luka i kalenderen).
- `node luke7/tools/lockstep_test.js [n]` — verten spiller kamper med stemplede kommandoer (CPU-kast, tilfeldige
  gange, hopp, stå over), en gjest spiller dem i ujevne skiver og sammenligner fingeravtrykk ved hver tur; en tredje
  enhet kommer på avveie og tar en kopi midt i en tur. `tools/net_test.html` (via `NETQ='n=2&cpu=1' node
  luke7/tools/cdp.js luke7/tools/scen_net.js <ut> 1500 1000 1 0`): vert og gjester i hver sin ramme, gjennom de ekte
  meldingssentralene: rom, bli med, bytte lag, regler, hele kamper der hver enhet spiller sin side gjennom spillets egne
  kommandoer, samme kamp ved hver tur og ved slutten, NY KAMP, `leave` (gjest går), `drop=guest` (mister nettet i
  `black` ms), `lag`/`jitter`/`loss` (treg linje), ROMMET, STENG. `scen_netlook.js` — nettskjermene i én størrelse.

## Logg
- 2026-12-15–16 (økt 28, branch `luke7`): luke 7 bygget fra bunnen.
  - **sim_test** ALL OK: 10 kamper (2–4 lag, blandede nivåer) slutter etter snitt ~32 turer, ~43 % treff;
    per nivå: LETT ~38 %, MIDDELS ~50 %, VANSKELIG ~76 % treff. **camp_test** ALL OK: alle ni felttogkart bygges,
    minste avstand mellom figurer 63–198, alle slag slutter (CPU VANSKELIG i nissenes plass vant 6 av 9).
  - Rettet underveis: figurer kunne bli stående i lufta når skuldrene rørte snø i en smal grop (så turen aldri ble
    ferdig); pakker i fallskjerm holdt igjen turen; figurer startet skulder ved skulder på bratte kart (strengere
    takhøyde-sjekk ga for få plasser); kamper der CPU-ene gjemte seg kunne vare evig (sjøen stiger nå i stormen);
    «gi opp» ga ingen resultatskjerm når to CPU-lag var igjen; månen på himmelen lå ikke der den kan treffes (glir nå
    over til sin plass i verden når kameraet følger noe høyt opp); kameraet slapp raketter over 1400 høyde.
  - Sett i hodeløs Edge, 1280×800 (mus og berøring), 800×1232 stående og 844×390 liggende mobil: tittel, oppsett,
    felttog, kamp, velger, pause, gi opp → resultat, hjelp (deles på to sider på små skjermer), innstillinger;
    tastatur (gå, sikte, våpen 1–8/Tab/Q/E, velger, oversikt, hopp, salto, pause, kraft og kast), berøringsknapper
    (gå, salto, velger), FORTSETT (samme tur, krefter og vind etter omlasting), øvingsbanen til 3 stjerner, himmel-
    hemmeligheten. ~104 fps, ~1,3 ms JS per frame på PC. Ingen konsollfeil.
  - Ikke gjort / usikkert: ikke prøvd på ekte nettbrett eller telefon; spillkontroll ikke prøvd (ingen i hodeløs
    nettleser); lyd og musikk kjørt uten feil, men ikke lyttet på; felttogets vanskelighetsgrad er satt etter CPU mot
    CPU, ikke prøvd av et menneske.
- 2026-12-16 (økt 29, branch `luke7`): Erlend har spilt luka («veldig moro») og ville ha flerspiller: **PÅ NETT** lagt til
  (lockstep, se egen del). `?v=2`, `luke7-v2` (+ `net.js`, `netgame.js` i `ASSETS`).
  - **lockstep_test** ALL OK: 5 kamper, 216 turstarter sammenlignet, 5 kopier (6 KB) tatt midt i en tur og fulgt
    til slutten. **net_test** (hodeløs Edge, ekte meldingssentraler og WebRTC): 1 og 2 gjester (+ CPU), to kamper på
    rad, gjest som går midt i (CPU tar over), gjest som mister nettet i 9 s (CPU spiller, gjesten får kopi og fortsetter
    likt), treg linje (80 + 0–60 ms, 5 % tap på den raske kanalen): avvik 0, sene kommandoer 0, samme vinner og samme
    fingeravtrykk ved slutten overalt. ROMMET og STENG. Ingen konsollfeil.
  - Funnet og rettet: testens «trege linje» kunne bytte rekkefølge på to meldinger (egne tidtakere per melding) —
    nå én kø per kanal; når den ene ga opp mens det var den andres tur, ventet kampen til turen var over (nå slutt med en
    gang); nettlinja på pauseskjermen dekket undertittelen (står nå i linja under).
  - Sett i 1280×800, 800×1232 stående og 844×390 liggende: tittel med PÅ NETT, nettmenyen, tastaturet, rommet hos vert
    og gjest, egen tur, de andres tur («X SIKTER…»), nettmelding, pause, resultat hos vert og gjest.
  - Ikke prøvd: på ekte enheter over ekte internett / mobilnett; spillkontroll i rommet.

---

# 🎁 Luke 8 — TROLLVAKTA (lys mot mørke, branch `luke8`, mappe `luke8/`)

> Norske vetter vil stjele julekakene i stabburet. Forsvarerne ser bare det som står i lyset, så lykter og bål er like
> viktige som nissene som kaster. Når sola står opp, blir trolla til stein og resten flykter. Sjanger: «tårnforsvar»
> (egne kart, regler, figurer, grafikk, musikk og lyd; ingen kopi av noe bestemt spill).

## Hva
- **Åtte netter** rundt Trondheim (GÅRDEN, BAKKLANDET, FESTNINGEN, NIDELVA, MUNKHOLMEN, BYMARKA, TORVET, DOMEN), hver
  24×15 ruter med egne veier, elv/fjord, hus, skog, gatelys og landemerker, og egen månefase (fullmåne = alt synes).
  Nivå LETT / NORMAL / VANSKELIG (30 / 20 / 12 kaker, vettenes krefter og grøt). 0–3 stjerner etter kaker igjen;
  neste natt låses opp når forrige er vunnet. **LANGNATT** (natta uten ende, rekord per natt) når natta er vunnet.
- **Forsvarerne** (kostnad i grøt, tre nivåer, nivå 3 har eget navn og evne): LYKT (bare lys; SOLLYKT brenner troll
  og drauger), SNØBALLNISSE (TVILLINGNISSER), GRØTGRYTE (vettene stopper og spiser; MANDELGRØT), HESTESKOSMIE (stål;
  JERNSMIA spretter), KLOKKETÅRN (kimer og lammer; DOMKLOKKA skyver), BÅLPANNE (mye lys, brenner; JONSOKBÅL),
  RAKETTRAMPE (når de som flyr). Nye typer låses opp natt for natt med et kort. Selge: full pris før natta er i gang,
  ellers en del av det brukte. Sikte: FØRST / STERKEST / NÆRMEST.
- **Vettene**: TUSSE (flokk), JULEBUKK (rask, hopper over grøten), TROLL (gror i mørket, tregt i lyset, tåler lite stål
  og klokker, blir stein ved soloppgang), HULDER (usynlig i mørket, blåser ut lykter), NØKK (svømmer under isen),
  DRAUG (fra fjorden, kulda gjør nissene trege), OSKOREI (rir gjennom lufta), og to sjefer: TREHODET TROLL og LUSSI
  (leder oskoreia den mørkeste natta). Kort første gang en ny vette dukker opp.
- **Helten**: en nisse med lykt som går dit du trykker, slår vetter i nærheten og går opp i nivå. To krefter:
  **KIMING** (alle vetter på bakken står stille en stund) og **MORGENGRY** (en solstråle der du sikter, brenner alt
  i ringen og lyser opp). NESTE kaller neste bølge tidlig (gir grøt for tida som er igjen).
- Øverst: kaker, grøt, nattens navn og en linje fra måne til sol med bølgene og sjefene. FORTSETT: natta lagres ved
  hver bølge (`l8_night`).
- **PÅ NETT** (2–4, hver på sin enhet): samme natt sammen, hver sin nisse, egen grøt og egne forsvarere; se under.

## PÅ NETT (`js/net.js` + `js/netgame.js`)
- `net.js` er byte-lik luke 7 sin (meldingssentraler, WebRTC, firesifret kode, BORTE og gjeninnkobling); appnavn
  `luke8-vakt`, `NETV` 1. **Rommet** (`G.VaktSession`, scene `room`): verten velger natt, nivå og LANGNATT; START NATTA
  med minst to spillere. Oppsettet huskes hos verten (`l8_netsetup`).
- **Lockstep**: natta (`sim.js`) er helt deterministisk (bare + − × ÷ og kvadratrot, seedet tilfeldighet i tilstanden),
  så alle enheter regner ut den samme natta av de samme kommandoene. Verten stempler kommandoene med steg og
  spiller-nummer (`build`, `up`, `sell` (bare egne), `aim`, `go`, `bell`, `sun`, `call`) og sender `{t:'k', n, c, h,
  sp, ps}`; gjestene ligger 6×fart steg bak. Fingeravtrykk hvert 120. steg; en gjest som ikke stemmer, ber om en kopi
  (JSON av tilstanden, 3–7 KB, i biter på 30 000 tegn). Fart (1×/2×/3×) og pause styres av verten og følger med.
- En spiller som mister nettet eller går, får en hjelpenisse (`G.Bot` med `noCall`) som passer nissen og grøten hans
  hos verten til han er tilbake. Resultat: verten TIL ROMMET, alle FORLAT.

## Rammer
- Vanilla HTML/CSS/JS, klassiske scripts, ingen bygg, ingen eksterne filer. Lagring `l8_`. Fast steg 1/60 s.
- Nettbrett/mobil først: stående (kart øverst, panel, handlingsrad nederst) og liggende (helt og krefter til venstre,
  NESTE og neste bølge til høyre); smal mobil stående starter zoomet inn på stabburet. PC og spillkontroll som bonus.

## Kontroller
- Trykk en ledig rute → velg forsvarer (første trykk velger, andre bygger, eller BYGG). Trykk en forsvarer → panel
  (OPPGRADER, SIKTER, SELG med bekreftelse). Trykk helten og så et sted, eller bare et sted, så går han dit.
  To fingre zoomer og flytter, musehjul zoomer.
- Tastatur: 1–7 bygg, mellomrom/N neste, F fart, Q kiming, W morgengry, H helten, U oppgrader, S/Delete selg,
  T sikte, piltaster flytter en markør og Enter trykker, Esc/P pause. Spillkontroll: RB fart, X kiming, Y morgengry,
  LB helten.

## Innhold
- Alt malt i kode (`art.js`): forsvarere, vetter (øyne som lyser i mørket), helten, stabburet, Nidarosdomen,
  Kristiansten, Gamle bybro, Munkholmen, Olav-søyla. Mørket er et lite bilde med myke hull for hvert lys, strukket
  over kartet; det som står i mørket viser bare øynene. Daggry farger himmelen når natta er over.
- Musikk: «Nattvaktvalsen» (d-moll, 3/4, 96 bpm, felelignende melodi over bordun), luren før hver bølge, vettenes
  stemmer (tussene fniser, bukkene breker, trolla knurrer, nøkken spiller fele), alt syntetisert i `audio.js`.
- Tittelen: en hjelpenisse spiller en natt du har nådd bak logoen.

## Arkitektur (`luke8/js/`)
- Ren logikk (kjører i node): `base.js`, `data.js` (forsvarere, vetter, krefter, nivåer), `maps.js` (de åtte nettene
  og bølgene), `sim.js` (`G.Sim`: natta, `cmd`, `snap`/`load`/`hash`, hendelser i `sim.ev`), `bot.js` (`G.Bot`:
  testspiller og hjelpenisse), `campaign.js` (`G.CAMP`: stjerner, nivå, langnatt-rekorder, sett-kort).
- Nettleser: `core.js`, `art.js`, `fx.js`, `world.js` (kart, lys og mørke, figurer, kamera), `audio.js`, `input.js`,
  `ui.js`, `game.js` (`play`-scenen: oppsett, panel, kort, tips, pause, resultat), `netgame.js` (`G.VaktSession` og
  `G.Coop`), `scenes.js` (tittel, nettene, nett, rom, innstillinger, hjelp), `main.js`; `net.js`/`lang.js` kopier.
- Dev: `?fresh=1`, `?fps=1`, `?q=high|medium|low`, `?lang=en`.

## Verktøy (`luke8/tools/`)
- `node luke8/tools/sim_test.js [kart|all] [nivå] [ferdighet]` — testspilleren spiller nettene, stjerner og hva som
  slapp gjennom, determinisme, en spiller som ikke gjør noe taper. `mapdump.js`, `load.js`, `png.js`.
- `node luke8/tools/lockstep_test.js [kart] [seed]` — vert og to gjester uten nett (forsinkede meldinger), hver med
  sin testspiller: samme natt til slutt, fart og pause følger med, en ødelagt kopi blir funnet og byttet.
- `node luke8/tools/cdp.js <scenario.js> [ut] [b] [h] [dpr] [touch]` — egen HTTP-server (8118) + hodeløs Edge (9348),
  `HTTP_PORT`/`CDP_PORT` for andre porter. Scenarier: `scen_smoke.js`, `scen_layout.js` (fire skjermstørrelser),
  `scen_icons.js` + `icons.html`, `scen_thumb.js` (lukebildene), `scen_cal.js`, `scen_net.js` + `net_test.html`
  (`NETQ='n=2&nights=2&leave=1'`, `drop=1`: ekte meldingssentraler og WebRTC, rom, netter i 3×, gjest som går eller
  mister nettet, TIL ROMMET, verten stenger).

## Logg
- 2026-12-17 (økt 31, branch `luke8`): luke 8 bygget fra bunnen.
  - **sim_test** (testspilleren, ferdighet 1): NORMAL vinner alle åtte (★3 på fire, NIDELVA og DOMEN ★1); LETT med svak spiller
    (0,4) vinner alle åtte; VANSKELIG taper flere av de siste. Samme natt to ganger gir samme fingeravtrykk; en spiller
    som ikke gjør noe, taper.
  - **lockstep_test** ALL OK: tre enheter, forsinkede meldinger, 2×/3× og pause, en kopi som ble ødelagt midt i
    natta ble funnet og byttet. **net_test** (hodeløs Edge, ekte meldingssentraler): 1 og 2 gjester, to netter på rad i 3×,
    gjest som går midt i natta og gjest som mister nettet i 9 s (hjelpenissen passer, kopi når den er tilbake), avvik 0 og samme fingeravtrykk ved
    slutten, TIL ROMMET, verten stenger.
  - Rettet underveis: ikoner og kort med mye luft (ikonene tilpasses nå det synlige), hjelpetekster som krympet til
    uleselig størrelse (brytes nå over to linjer), lyd før første trykk (feil i konsollen), vibrering før første trykk,
    for små figurer, hvitt «lysdis» (varmere og svakere lys), TIL ROMMET-knappen kalte feil objekt, smal mobil stående
    viste hele kartet bitte lite (zoomer nå inn på stabburet, per retning).
  - Sett i hodeløs Edge: 1280×800, 800×1232 stående, 844×390 og 390×844 (berøring): tittel, nettene, natt med
    byggepanel, forsvarerpanel, solsikte, pause, resultat, hjelp (regler, forsvarerne, vettene), innstillinger, nett.
    ~106 fps og ~0,5 ms JS per frame på PC. Ingen konsollfeil.
  - Ikke prøvd: på ekte nettbrett eller telefon; over ekte internett / mobilnett; spillkontroll; lyd og musikk kjørt
    uten feil, men ikke lyttet på; balansen er satt etter testspilleren, ikke prøvd av et menneske.
