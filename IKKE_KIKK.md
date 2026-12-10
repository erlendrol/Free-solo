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

## Verktøy (headless, node)
- `node tools/sim.js . [antall] [halvtid-sek] [vær]` — CPU mot CPU, statistikk
- `node tools/bot.js .` — enkel bot-spiller mot hvert nivå
- `node tools/shoottest.js . [avstand] [frames-ladet] [nivå]` — skuddtreff-test
- `node tools/pens.js . [antall]` — straffekonk-test
- `node tools/monkey.js . [kamper] [halvtid-sek]` — tilfeldig-input stresstest
- `node tools/assist.js . [kamper] [halvtid-sek] [scenario]` — ASSIST-balanse (passiv/trykker/wobbly/bot, 1P og 2P)
- `node tools/qa/t_2p.js` — seter, pad→lag, straffekonk-keeper, assisterte handlinger
- `python3 tools/uimonkey.py` / `tools/guide.py` / `tools/touch2p.py` / `tools/testtools.py` — nettleser-tester (krever `python3 -m http.server 8091`)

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

# 🎁 Pakke 2 — NORDLYS (julepinball, branch `verksted`)

> Bakgrunn: Erlend likte håndverket i BOXING DAY '91, men å styre fotballspillere med virtuell stikke på
> nettbrett var håpløst. Pakke 2 må være touch-native, umiddelbart spillbar og ikke ligne noe han har laget.

## Hva
**NORDLYS** — et Amiga-1992-aktig flipperspill (i ånden til datidens flipperspill på Amiga, men alt er originalt:
bord, grafikk, navn og regler) med ett julebord satt til en norsk by i mørketida: nordlys over himmelen, snø,
hoppbakke, bryggerekke, pipe/hytte, slede. Pinball er perfekt for touch: venstre halvdel = venstre flipper,
høyre halvdel = høyre flipper.

## Rammer
- Ligger i `nordlys/` (het `pakke2/` fram til økt 11; selvstendig: egen `index.html`, css, js, manifest, `sw.js` med scope `./`, ikoner).
- Utvikles **kun på branch `verksted`** (Netlify deployer bare `main`, så ingenting vises før avsløring).
- Vanilla HTML/CSS/JS, klassiske script-tags, ingen build. Lagring med prefiks `pb92_` (+ minne-fallback).
- Kjør lokalt: `python3 -m http.server 8092` i repo-roten → `http://localhost:8092/nordlys/`.

## Arkitektur (`nordlys/js/`)
- `core.js` — namespace `G`, utils, store, innstillinger, skjermlayout (stående/liggende), scener, løkke.
- `font.js` — 5x7-font (fra pakke 1) + ny 3x5-minifont.
- `pix.js` — liten programvare-rasterizer for skarp pikselkunst (polygoner, kapsler, Bayer-dithering, omriss).
- `table.js` — borddata: vegger (polylinjer), stolper, bumpere, slynger, droppmål, stand-ups, rollovers,
  enveisporter, triggere, spinner, kickback, saucer, flippere, plunger, rampe (skihopp: tilløp → svev → wire).
- `physics.js` — fast 480 Hz-steg + adaptive mikrosteg (≤ 1,5 px per mikrosteg), kapsel/sirkel-kollisjon,
  Coulomb-friksjon, flippere som roterende avsmalnende kapsler med kontaktpunkthastighet, akselererende
  slag (~0,06 s), grep under slaget, aktive bumpere/slynger, anti-tunnel-sjekk, sensorer, rampe som skinne.
- `rules.js` — regler/poeng (headless), ball save, tilt, bonus × multiplikator, multiball, stuck-ball-redning, `Bot`.
- `art.js` — prosedyrisk malt spillebrett (himmel, fjell, hoppbakke, Nidaros-silhuett, bryggerekke, juletre,
  hytte med pipe, MØRKETID-plakat, liten fotballspiller), lampeinnsatser (av/på), sprites (kule, flippere, bumpere, gaver).
- `render.js` — kamera som følger kula (holder flipperne i bildet når kula er nede), dynamiske elementer,
  rampelag over kula, nordlysanimasjon (styrke = fremdrift), sledeanimasjon, blink, snøfall, bakglass-maleri.
- `dmd.js` / `shows.js` — 96x24 ravfarget punktmatrise, tekst i tre størrelser, animasjoner (skihopper, slede,
  gave ned pipa, multiball-nordlys, jackpot, bonus-telling) og attract-tekster + highscore-liste.
- `audio.js` / `music.js` — chip-synth med 6 stereo-panorerte SFX-busser (lyd panoreres etter x på bordet),
  ekko, sekvenser. Musikk: originalt tittelspor «Mørketid» (a-moll), «Deck the Halls» (trad.) i spill,
  «Good King Wenceslas» (trad.) i multiball, korte jingler (ball, drain, jackpot, ekstra ball, game over, highscore).
- `input.js` — multitouch-pekere, tastatur, gamepad, sveip opp = nudge, risting (devicemotion) = nudge.
- `scenes.js` — tittel/attract (demo-bot spiller bak menyen), spill (+pause), initialer, highscore,
  innstillinger, how to play, credits. `main.js` — oppstart, Android-tilbakeknapp, installering, SW.

## Kontroller
- **Touch:** venstre halvdel = venstre flipper, høyre halvdel = høyre flipper (multitouch, begge samtidig).
  Kula i utskytningsrenna: hold hvor som helst = trekk stempelet (kraftmåler), slipp = skyt.
  Rask sveip oppover = nudge. Risting av nettbrettet = nudge (kan slås av). Pauseknapp oppe til høyre.
- **Tastatur:** Z / venstre Shift / ←  og  M / høyre Shift / →  = flippere; Space/Enter/↓ = stempel;
  X/↑ = nudge; P/Esc = pause.
- **Gamepad:** LB/LT og RB/RT = flippere, A = stempel, B/Y = nudge, Start = pause.
- Android tilbakeknapp = pause/tilbake (avslutter kun fra tittel). Vibrasjon på flipper (innstilling).

## Bordet og reglene
- Topp-baner **J-U-L** (flipperne flytter lysene, «lane change») → fullført = bonus-multiplikator +1 (maks 6X).
  Skill shot: blinkende bane ved utskyting (75 000).
- **Skihopp-rampa** (venstre, «HS140»): tilløp opp, svev over byen, lander på en wire som gir kula til høyre inlane.
  Hopplengde i meter på DMD-en og «HILL RECORD».
- **Gaver** (3 droppmål) → «SHOOT THE CHIMNEY» → saucer i hyttepipa leverer gaven (vinduer i bryggerekka lyser opp).
  3 gaver tenner EXTRA BALL på slede-orbiten.
- **Slede-orbit** (venstre bane med spinner, enveisport på toppen) → SLEIGH RIDE + slede over himmelen.
- **L-Y-S** stand-ups midt på, **K**-mål til venstre tenner kickback i venstre outlane igjen.
- Hver hopp/orbit/gave/fullført sett tenner en bokstav i **N-O-R-D-L-Y-S** på juletreet (nordlyset på himmelen
  blir sterkere). Alle 7 → skyt pipa → **NORDLYS MULTIBALL** (3 kuler, ball save), skihoppet gir **JACKPOT**
  (250k, +100k hver gang), pipa/orbit tenner den igjen.
- Ball save ved ny ball (NORMAL 10 s, EASY 25 s), kickback, tilt (NORMAL), bonus-telling, 3 kuler, highscore-tabell
  (5 plasser, 3 bokstaver, `pb92_scores`).
- **EASY:** lang ball save, ingen tilt, raskere jackpot-retenning. NORMAL har 15 s ball save på første kule.
- **Neste mål vises alltid:** DMD-ens nederste linje veksler mellom status og et mål («SHOOT THE SKI JUMP»,
  «HIT THE LAST PRESENT», «SHOOT THE CHIMNEY!» ...), og pil-innsatsen for det nyttige skuddet blinker raskt.
- **Plukk opp og spill:** trykk hvor som helst på tittelen = spill. Spillet lagres fortløpende (poeng, kule,
  bonus/multiplikator, lamper, fremdrift; `pb92_save`) og auto-pauses ved app-bytte; neste oppstart tilbyr
  **CONTINUE** (kula legges tilbake i utskytningsrenna). Game over → rett til PLAY AGAIN (initialer bare ved topp-5),
  trykk under GAME OVER hopper fram. MUSIC ON/OFF ligger i pausemenyen.
- **Førstegangshjelp uten tekstvegger:** stiplet midtlinje + «TAP < LEFT FLIPPER / RIGHT FLIPPER >» til hver flipper
  er brukt 3 ganger, pulserende ring + «HOLD, THEN RELEASE / KEEP HOLDING / RELEASE!» ved stempelet de 3 første
  utskytingene, og noen få DMD-tips én gang hver (gaver, bokstaver, for svakt hopp, fange kula).

## Påskeegg / nikk (diskré)
- MØRKETID IMPERIAL STOUT-plakat (11 %, JUL) på murveggen.
- Tømmerhytte med pipe og krans (Julelandsby-nikk) — pipa er saucer-hullet.
- Liten fotballspiller i rød drakt med et snømål (BOXING DAY '91-nikk).
- Hoppbakken heter HS140 (Granåsen), hoppbakke og Nidarosdomen-silhuett i fjellet, bryggerekke à la Bakklandet.
- Standard-highscore har ERL på 5. plass.

## Verktøy (`nordlys/tools/`)
- `node nordlys/tools/phystest.js [antall]` — tilfeldige kuler (posisjon/fart/flipper-mønstre), skudd i maks fart
  mot alle vegger/stolper/flippere, uavhengige invarianter (ute av bordet, inne i blokker, kryssing av vegger,
  NaN), stuck-redning (hylle + dyp kopp), skuddkart fra vugge.
- `node nordlys/tools/soak.js [spill] [ferdighet]` — bot spiller hele spill: kulelevetid, rampe/saucer/orbit/multiball per spill.
- `node nordlys/tools/shots.js`, `tools/trace.js` + `tools/plot.py` — skuddkart og banetegning til PNG (debug).
- `python3 nordlys/tools/browser_test.py [mappe]` — Playwright: 1280×800 (PC + touch), 800×1280, 915×412,
  412×915: én-trykks start, stempel hold/slipp, begge flippere samtidig (CDP multitouch), sveip-nudge,
  pause/tilbakeknapp, multiball, full flyt drain → bonus → game over → initialer → highscore, menyer, konsollfeil,
  frametid. `tools/shot.py` = enkelt skjermbilde.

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
