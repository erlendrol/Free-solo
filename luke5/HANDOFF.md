# FROSTLEKENE 2: samlet overlevering til Claude Code

> **14.12: FROSTLEKENE 2 er ferdig og ligger på `main` i `luke5/`** (den gamle 2D-utgaven er fjernet). Der dette
> dokumentet sier `luke5v2/`, gjelder nå `luke5/`. Lagringsprefikset er fortsatt `l5v2_`, cachen `luke5-vN`.

Les dette først, så `../CLAUDE.md`, `../IKKE_KIKK.md` (seksjonen «Luke 5 v2») og `DESIGN.md`.
Deretter leser du overleveringen for hver øvelse:

- `HANDOFF-skihopp.md` på grenen `luke5`
- `HANDOFF-skiskyting.md` på grenen `luke5-skiskyting`
- `HANDOFF-curling.md` på grenen `luke5-curling`

## Hvorfor dette finnes

Luke 5 i adventskalenderen het FROSTLEKENE og hadde fire 2D-øvelser, hver med én timing- eller rytmemekanikk.
Erlend syntes konseptet var morsomt, men at spillingen var «typ 1984-nivå» og ikke spesielt moro. Han ber om
**wow** på fire måter:

- **Visuelt:** 3D, lys, kamera og effekter som får deg til å stoppe opp.
- **Spillfølelse:** fysikk og respons som kjennes fantastisk i fingeren.
- **Dybde:** noe du blir bedre i over tid, med mestring og rekorder.
- **Overraskelse:** øyeblikk og hemmeligheter.

Han vil heller at en luke tar et par dager enn at den blir halvgod. For skihoppet vil han ha følelsen fra
**Deluxe Ski Jump 2** og en **fet skiflygingsbakke**.

Han spiller på et **Samsung Galaxy Tab S6 i Firefox for Android**. Synlig flate er omtrent 1280×690 CSS-px liggende.

- Han liker enkel, fysisk berøringsstyring: flipperhalvdeler, én finger, holde og slippe.
- Han misliker virtuelle stikker.
- Han har gode hodetelefoner, så lyd betyr noe.

## Tilstand nå (13.12)

| Gren | Hva | Status |
|---|---|---|
| `luke5` | Motor (egen WebGL 1), design og **SKIHOPP**-flaggskipet i `luke5v2/` | Spillbart. 3 bakker inkl. FLYVEBAKKEN HS240, DSJ-lik balansestyring (standard), telemark eller to bein, sidekamera, kontest mot 10 rivaler, replay, overraskelser. Tester: `jump_test.js` 76/76, `browser_test.py` 72/72. |
| `luke5-skiskyting` | **SKISKYTING** i nye filer (`js/biathlon_*.js`, `skiskyting-dev.html`) | Spillbart: sprint 3 runder, liggende og stående i førsteperson, strafferunder, 29 rivaler, TV-regi. Ingen endringer i motorfilene. To tester var ikke kjørt på nytt etter siste endring (se overleveringen). |
| `luke5-curling` | **CURLING** i nye filer (`js/curling*.js`) | Se `HANDOFF-curling.md`. Den lister også eventuelle endringer i motorfilene. |
| `main` | Det som er live: kalenderen og luke 1–6, med FROSTLEKENE 2 i `luke5/` | Flettet inn 14.12 sammen med luke 6. |
| `luke5-samlet` | De tre grenene over flettet sammen, med **felles tittelskjerm** | Lokal gren (ikke pushet). `luke5v2/index.html` laster alle tre øvelsene; tittelen velger øvelse, hver øvelse har sin egen meny og TILBAKE hit. Se «samlet» nederst i `../IKKE_KIKK.md`. Økt 22: tilløpet rettet på alle tre bakker, og alle utøvere bygd om med det felles figursettet `js/figure.js` (`G.Fig`). Ytelsestest for ekte enhet: `luke5v2/?scene=bench` (`js/bench.js`); server med logg til fil: `tools/lan_server.py`. Hoppet tegnes mellom simuleringsstegene (jevn bevegelse), og berøringsskjermer går uten kantutjevning. Forts. 3: menyene finpusset (resultatkort, tavler, sluttresultat, curling-oppsett på telefon), `?v=7`. |

Ingenting av dette er prøvd på en ekte Tab S6 eller lyttet til. Alle ytelsestall kommer fra SwiftShader på 2 kjerner.

## Arbeidsregler

- **Netlify-kvote (nullstilles 19.12):** push aldri til `main` underveis. Hver push til en arbeidsgren skal ha
  `[skip netlify]` i **første linje** på **siste** commit i pushen. Ferdig produkt går til `main` i **én** push, og
  den siste commiten der skal *ikke* ha taggen.
- **Commit-meldinger:** korte, norske og juletematiske. Hver avsluttes med Claude Code sine vanlige attribusjonslinjer.
- **Offentlig repo:** ingen omtale av barn eller familie. Hemmeligheter beskrives vagt i offentlige filer.
- **Bump-regel per mappe** (se `CLAUDE.md`): `?v=N` i mappas `index.html` og `CACHE` i mappas `sw.js`. Cacheprefikset
  for luke 5 er `luke5-`.
- **Logg** hver økt i `IKKE_KIKK.md`.

## Neste steg, i rekkefølge

1. **Lokalt oppsett**
   - Kjør `python -m http.server 8000 --bind 0.0.0.0` fra repo-roten.
   - Erlend spiller på `http://<PC-IP>:8000/luke5v2/` i Firefox på nettbrettet. Service worker virker ikke over vanlig
     http på hjemmenettet, men spillet gjør det. Slik koster spilltesting ingen Netlify-bygg.
   - Installer Playwright med **Firefox og Chromium**, slik at testene også kjøres i Firefox.
   - Hvis USB-feilsøking er på: bruk Firefox sin fjernfeilsøking (about:debugging) eller adb til å måle ekte bilder per
     sekund, draw calls og minne på Tab S6.
2. **Første spilltest av skihoppet med Erlend**
   - Bruk `?fps=1` for ytelse.
   - Juster balansestyringen etter følelsen: drift, følsomhet og satsvinduet.
   - Prioriter det han sier over bot-tallene.
3. **Slå sammen øvelsene til `luke5`** — *gjort på grenen `luke5-samlet` (13.12), se tabellen over*
   - Ta inn `luke5-skiskyting` og `luke5-curling` med `git merge`. Ved konflikt i `IKKE_KIKK.md`: behold begge sider.
   - Legg skriptene inn i `luke5v2/index.html` før `main.js`, og i SW-cachen.
   - Koble inngangene (`G.events.skiskyting.enter(...)`, `G.events.curling…`) til menyene.
4. **Uavhengig kritikk per øvelse**
   - Bruk en egen subagent som ikke har sett arbeidet. Den spiller via Playwright og ser på kontaktark fra
     `tools/capture.py`, `tools/biathlon_capture.py` og curlingens capture.
   - Den dømmer mot wow-kriteriene over og Erlends smak, og gir en hard, prioritert liste.
   - Rett, og kjør kritikken én gang til.
5. **Skihopp** (detaljer i `HANDOFF-skihopp.md`):
   - Resterende opptak (crash, fly, glide).
   - Kamera i utløpet etter lange hopp.
   - Coaching første gang for BALANSE.
   - Flyvebakken: 8–10 s svev, og en større hemmelig monsterbakke.
   - Turnering der 1–4 spillere tar tur (som i DSJ).
   - FROST-TOUREN med jurygate.
6. **Skiskyting:** Tab S6-test av rytme og sikting, lydbalanse, bedre modeller av utøvere og elg, ekte forbikjøring,
   vanskelighetsgrad.
7. **Curling:** se `HANDOFF-curling.md`.
8. **Sesong og meny:** tittelskjermen for alle tre øvelsene er på plass (`scenes.js`: `title` velger øvelse, `hopp`
   er skihoppets meny; skiskyting og curling kommer tilbake hit med `onExit`). Gjenstår: sesong og tour,
   totalstilling, felles rekordside og turnering der flere tar tur.
9. **Ferdigstilling** — *gjort 14.12 (se loggen i `../IKKE_KIKK.md`)*
   - Erstatt den gamle mappa slik at adressen `/luke5/` og installerte apper fortsetter å virke:
     `git rm -r luke5 && git mv luke5v2 luke5`.
   - Behold cacheprefikset `luke5-` og bump det. Fjern dev-launchere fra SW-listen.
   - Lag nytt dørbilde (`kalender/img/luke5.webp`, 560×420) og oppdater undertittelen i `kalender/doors.js`.
   - Bump kalenderens `?v=` og `CACHE`, og legg bildet i `ASSETS`.
   - Kjør alle tester:
     - `luke5/tools/*`
     - `python3 kalender/tools/test_kalender.py all`
     - røyktest av alle luker
   - Slå sammen til `main` i én push uten `[skip netlify]`.

## Tekst Erlend limer inn i Claude Code

> Vi skal fullføre FROSTLEKENE 2 (luke 5 i adventskalenderen min). Bytt til grenen `luke5` og les
> `luke5v2/HANDOFF.md`, deretter `CLAUDE.md`, `IKKE_KIKK.md` (seksjonen «Luke 5 v2»), `luke5v2/DESIGN.md` og
> overleveringene for hver øvelse. Følg arbeidsreglene der: ingen push til `main` før alt er ferdig, og
> `[skip netlify]` i første linje på siste commit ved hver push. Start med punkt 1 og 2 i «Neste steg». Sett opp
> lokal server og Playwright med Firefox, og gi meg adressen jeg åpner på nettbrettet. Så tester vi skihoppet
> sammen før du går videre.
