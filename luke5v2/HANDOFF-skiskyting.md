# SKISKYTING — handoff (FROSTLEKENE 2, branch `luke5-skiskyting`)

The second deep event of the FROSTLEKENE 2 rebuild: a 10 km sprint under floodlights plus range practice.
Built in parallel with SKIHOPP (`luke5`) and CURLING (`luke5-curling`), so it lives in **new files only**.
Fuller notes (Norwegian) are in `IKKE_KIKK.md`, section "Luke 5 v2 — SKISKYTING".

## Status
**Works end to end** (tested in Chrome/SwiftShader at 1280×690, 1280×800, 800×1180, 412×780):
- Menu → sprint: start countdown → 3 laps through a floodlit forest → prone and standing range (first person through
  the rear sight) → 150 m penalty loops → splits → finish (slow motion) → results board → records. Range practice.
- 29 fictional rivals raced in the same simulation (on course, on the mats beside you, heard on the range).
- TV director (chase, side, front, heli, corner cams, range zoom into the sight, loop cam, finish cam), slow-motion
  replay of the decisive shot, stage analysis, big screen with live standings, audio (skis, poles, breathing,
  heartbeat, rifle + forest echo, steel clank 0.3 s later, crowd, cowbells).
- Pause (button, Esc/P, Android back), auto-pause on hide, keyboard and gamepad.
- Levels LETT/MIDDELS/VANSKELIG, aids on/off, camera TV/chase, control scheme STAV/SKYV, records in storage.

**Half-done / rough:** athletes and the elk are boxy low-poly; rivals passing each other only slide sideways;
not tried on a real Tab S6/Firefox; audio never listened to (only error-free); no tour integration yet (entry point
exists); no "nisse"/other extra secrets.

## Run it
- `python3 -m http.server 8112` in the repo root → `http://localhost:8112/luke5v2/skiskyting-dev.html`
  (`?mode=sprint|range|menu`, `?level=lett|middels|vanskelig`, `?seed=N`, `?q=high|medium|low`, `?fresh=1`, `?fps=1`).
  The dev page loads the engine scripts exactly as `luke5v2/index.html` lists them (fetches it), then the BI files,
  then `main.js`, and starts the scene `skiskyting` — so it stays in step with the engine after merges.
- Into the game: add to `index.html` before `main.js`: `biathlon_course.js, biathlon_sim.js, biathlon_shaders.js,
  biathlon_venue.js, biathlon_skier.js, biathlon_render.js, biathlon_audio.js, biathlon_hud.js, biathlon.js`
  (also needs `fx.js` and `audio.js`, which the current `index.html` already lists). Then call
  `G.events.skiskyting.enter({ mode: 'sprint'|'range'|'menu', level, seed, onDone(result) })` or `G.setScene('skiskyting', {...})`.
  (Done on the branch `luke5-samlet`: the title opens it with `{ mode: 'menu', onExit }`. `onExit(result)` is where the
  event's own menu goes back to — TILBAKE, Escape, the back key; with `onDone` the results leave instead.)
  Result: `G.events.skiskyting.lastResult` = { rank, of, time, misses:[p,s], hits, shootPct, rangeT, level, seed, newBest }.
- Tools (`luke5v2/tools/`, port env `BI_PORT`, default 8112):
  - `node biathlon_test.js [n=80]` — 50 checks: course/time scaling, body, sway vs pulse, shooting gradient,
    rivals, bot races on both schemes, no-input finishes, scheme comparison. (With small n, e.g. 40, the
    good-vs-expert margin can fail by noise; use the default 80.)
  - `python3 biathlon_browser.py [ff tab tabp php]` — Playwright + CDP touch, 4 screens (~31 checks each).
  - `python3 biathlon_capture.py [outdir] [WxH@dpr …] [--only a,b]` — deterministic frames + contact sheets
    (start, climb, fans, descent, arrive, prone, replay, loop, elk, standing, finish, results, practice, menu).
  - `python3 biathlon_perf.py [WxH@dpr] [--q high,medium,low] [--n 12]` — frame cost, draws, tris.

## Files (all new)
`js/biathlon_course.js` (course geometry, scales, legs, splits — pure) · `js/biathlon_sim.js` (body, controls, range,
bots, rivals, race — pure, node) · `js/biathlon_shaders.js` (own copies of the engine shaders + trail snow, dynamic,
shadow, sight) · `js/biathlon_venue.js` (terrain, trail, stadium, range, stands, lights, forest, sky) ·
`js/biathlon_skier.js` (one dynamic CPU-lit buffer: athletes, flaps, flags, elk) · `js/biathlon_render.js` ·
`js/biathlon_audio.js` · `js/biathlon_hud.js` (TV graphics) · `js/biathlon.js` (the event: flow, input, director,
range sequence, replay, surprises, records; `window.BI` exposed for the tools) · `skiskyting-dev.html` · the 4 tools.

## Engine-file changes
**None.** No file outside the list above was modified (only `IKKE_KIKK.md` got a new section at the end).
Dependencies on the engine: `G.gl3d` (program/mesh/updateMesh/draw/texture/updateTexture/blend/depth/begin/stats),
`G.LAYOUT` (world/snow/fx/crowd/pts), `G.MeshBuilder`, `G.m4`/`G.v3`, `G.TEX.noise/crowd/CROWD_COLS/ROWS`, `G.FX`,
`G.audio` (ctx, ok, noise, sfxBus, crowdBus, verb, unlock), `G.ui` (text/button/measure/fitSize/font/inRect/dim),
`G.input`, core (`G.q`, `G.u`, `G.safe`, `G.W/H`, `G.rs`, `G.store`, `G.damp`, `G.RNG`, `G.vibrate`, `G.wakeLock`,
`G.maybeFullscreen`, `G.stepFrames`, `G.grab`), `G.toCalendar` (main.js). Verified working against `origin/luke5`
86898b2 in a scratch worktree (no errors, same frames).

## Controls
- Skiing (STAV, default): **hold = race pace** (92 % of critical power) · **tap in rhythm = attack** (145 %; each tap
  is a pole plant, timed against the stride — the ring next to the pulse fills; perfect = a little extra, too early =
  stumble) · **lift = glide**, tuck on descents (recover). SKYV (option): hold and slide up/down = effort 42–142 %.
- Range: **touch & hold = hold your breath** · **drag = aim** (relative, 0.55 gain) · **lift = fire** (finger speed at
  the lift jerks the shot) · **quick swipe down or a second finger = lower the rifle, breathe** (no shot).
- Keyboard: Space/Enter = finger, arrows/WASD aim, Esc/P pause, C camera. Gamepad: A = finger, left stick aims.

## Models (brief; `biathlon_sim.js`)
- **Time scaling**: geometry in "game metres"; each leg has D = real m per game m (lap 6.85, stadium 2.4–3,
  loop 2.97). The skier moves at real speed on screen; the race clock and physiology run in real time (clock ×D while
  skiing, 1:1 on the mat). A sprint ≈ 25 min on the clock, **4.8–5.7 min of play** (×5.1). Heights drawn 1.5× steeper.
- **Pacing**: P = effort × CP (350 W); speed from force balance (propulsion P·eff/v, eff → 0 at 13.5 m/s; gravity;
  μ 0.027; air 0.50/0.44/0.25 m²; corners braked above 5.2 m/s²). Reserve W′ 21 kJ drains above CP, refills below
  (τ 70 s at rest … ~340 s at CP); empty = "STIV" (max 86 %). Pulse follows effort + empty reserve (up τ 18 s, down
  32 s; on the mat → 92/102 bpm, τ 30 s). Attack on a 10 % climb +46 % speed, on the flat +18 %.
- **Sway** (mm at 50 m): breathing (frozen while holding) + heartbeat kicks + slow body sway and fast tremor (OU)
  + recoil, all growing with pulse and empty reserve; held breath lasts 4–6.5 s then shaking grows and you must
  breathe. Free sway prone 27/37/44 mm at 110/150/185 bpm, standing 58/83/98. Hit zones 45 mm prone, 115 mm standing.
- **Wind**: mean (per stage, seeded) + gusts (OU, τ 4 s), 8.5 mm drift per m/s; shown on flags, streamers, the HUD,
  and (aid) as a dot in the sight.
- **Bots** (tests + rivals): delay, perception noise, corrections with efference copy, tolerance, quiet window
  between beats, wind reading, release jerk. Prone at 150 bpm: random 23 %, novice 50 %, good 87 %, expert 94 %.

## Rivals
`BI.RIVALS` (29 fictional names, 15 nations): CP factor, reserve, prone/standing skill, mat tempo, pacing style, form
of the day; seeded start groups; whole race pre-simulated with the same body + bot shooter; lanes assigned by
arrival. MIDDELS: winner 24:42–25:38, spread 3:24–5:40, ~94 % prone / 85–89 % standing, mat ~20/17 s.

## The surprises (keep vague in public docs)
- **#1 — an elk** in the floodlight at the forest edge on the flat top after the long climb, on lap 2 or 3 (always in
  the first race, then 60 %): special TV shot, a grunt, a lower third, it walks off into the forest.
  Code: `BI.course.elk` (`biathlon_course.js`), clearing in `buildForest` (`biathlon_venue.js`), `elkUpdate` +
  camera `'elk'` (`biathlon.js`), `BI.drawElk` (`biathlon_skier.js`).
- **#2 — the aurora storm**: shoot standing clean (5/5) and the northern lights flare over the stadium for the last
  lap and the finish (extra storm curtains, brighter sky, crowd roar, big screen "5/5").
  Code: `raceEvent` case `'stageDone'` sets `stormT`; `BI.R.storm` + `V.meshes.storm` in `biathlon_render.js`.

## Known bugs / risks
- Not run on a real Tab S6 / Firefox for Android. SwiftShader cost is close to the ski-jump view (HIGH 730–850 ms,
  LOW 158–180 ms vs jump 400–806 / 90–137 ms on the same machine) — relative only; AUTO quality should cope.
- Audio not listened to; levels unbalanced risk (only error-free).
- Low-poly box figures; rivals don't draft/overtake properly (sideways offset only); occasional camera clipping into
  trees on unusual corner positions is reduced but not proven gone.
- The player's range has no idle auto-fire: a player who never shoots stays on the mat (pause → menu works).
- `skiskyting-dev.html` fetches `index.html` (needs http(s), not file://).
- Tests with n < 80 can trip the good-vs-expert shooting margin by noise.
- `IKKE_KIKK.md` section appended at the end of the file — expect a trivial merge conflict with other branches.

## TODO (prioritised)
1. Try on the Tab S6 in Firefox (`?fps=1`): frame rate, touch feel of STAV rhythm and the sight gain (0.55), the
   swipe-down threshold; tune quality steps if needed.
2. Integrate into the tour/menus (`G.events.skiskyting.enter`, results into the tour standings) and add the BI scripts
   to `index.html` + service worker cache list.
3. Listen to the audio on headphones and balance (breathing, heartbeat, rifle echo, crowd); possibly an
   offline level test like `luke5/tools/audio_test.py`.
4. Better athlete figures (rounder limbs, suit details, smoother skating cycle) and the elk; real overtaking on the
   trail (lanes, drafting).
5. Playtest-tune difficulty: sway amplitudes vs. a human, wind strength per level, rival strength so a good player
   wins on MIDDELS sometimes; first-race hints.
6. More depth for the tour: pursuit/mass start formats using the same engine (the race model already supports
   per-athlete start times), personal ghost/best splits on the profile strip.
7. Optional extra secrets (e.g. something on the penalty loop for a very bad stage), records/achievement screen.
