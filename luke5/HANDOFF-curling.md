# CURLING (FROSTLEKENE 2) — handoff

Branch `luke5-curling` (from `luke5` 9ab6275). Built in new files only; **no engine file was changed**.
Outdoor sheet on a frozen lake at night (aurora, torches, snowball lanterns, string lights, a red clubhouse, spectators in
blankets), 1–4 players on one tablet + CPU skips at three levels.

## Status

**Done and working (seen in captures / covered by node tests)**
- Physics + rules (`js/curling_sim.js`), deterministic 240 Hz, runs in node. Hog/back/side lines, free guard zone
  (restore + remove shooter), scoring, hammer, blank ends, extra end on a tie, save/load of a `Match` object.
- CPU (`js/curling_ai.js`): ice reading, path tables, candidate shots, two-ply search, win-probability valuation,
  live sweeping decisions, three levels.
- 3D scene (`js/curling_venue.js`, `curling_render.js`, `curling_people.js`, `curling_tex.js`): ice shader (painted house
  and lines under dark ice, pebble glints from the 8 nearest lights, sky/aurora reflection), mirrored reflections of the
  near world, stones, people, flames and aurora on the ice; 16 instanced granite stones with team handles; soft
  stone shadows; posed curlers (hack, slide, sweep with the brush following the strokes, skip holding the broom as
  the target, watch, cheer); live scoreboard texture on the clubhouse. 19–21 draw calls, ~100k triangles at HIGH.
- Event flow (`js/curling.js`, `curling_hud.js`): setup menu (players 1–4 with team toggle, CPU level, 4/6/8 ends,
  8/6/4 stones, assist FULL/HALV/AV, sweeping SELV/AUTO), intro (hammer, tonight's ice), hot-seat card, aiming,
  delivery, run with sweeping, slow-motion on big hits, settle with the count and a shot rating, automatic replay of
  great shots (skippable), end summary, results with shot % per player and records, pause menu.
- Audio (`js/curling_audio.js`): granite rumble (2 voices), brush strokes driven by the real rubbing, clacks with a lake
  echo, snowbank thuds, formant-synth skip calls (HARD / WHOA / JA), crowd, torch crackle, jingles, distant ice booms.
  **Never listened to** — only checked that it runs.

**Half-done / not verified**
- The surprise (below) is implemented but has never been seen on screen (no scenario forces it yet).
- Portrait layouts (800×1180, 412×780) are coded (`fitFov`, centred setup) but not screenshot-checked.
- Hot-seat pass card and pause/back: code paths exist but not run in a browser. Intro, CPU shot names, end summary,
  extra end and the result screen were seen in the overview capture (landscape). A human throw with real CDP touch
  (pull, release, rub) was run in Playwright, but there is no automated browser test suite yet.
- No perf measurement yet (no `curling_perf.py`). Not tried on a real Tab S6 / Firefox.
- Not wired into `index.html`, the shared menus or the tour.

## How to run

- `python3 -m http.server 8111` in the repo root → `http://localhost:8111/luke5v2/curling-dev.html`
  (dev launcher: loads the engine + curling files, starts the scene `curling`).
  - `?demo=1` CPU vs CPU (`&seed=5&stones=4&level=vanskelig`), `?scen=draw|takeout|sweep` scripted scenes,
    `?fps=1`, `?q=high|medium|low`, `?fresh=1`, `?capture=1` (manual stepping for the tools).
- API for the tour/menus: `G.setScene('curling', { seats: [{ name, team: 0|1, human }], ends, stones, level:
  'lett'|'middels'|'vanskelig', assist: 'full'|'half'|'off', sweep: 'selv'|'auto', seed, onDone(result), onExit(result) })`
  or `{ setup: true }` / `{}` for the setup menu. Object: `G.events.curling` (= `G.scenes.curling`).
  `result = { winner, score, endPts, seats: [{ name, team, human, shots, pct }], level, ends, stones, buttons }`.
  Storage (via `G.store`, prefix `l5v2_`): `curl_setup`, `curl_records`.
- To integrate into `index.html`: add after the engine scripts (and make sure `camera.js`, `fx.js`, `audio.js` are
  loaded — curling needs `G.Spring`, `G.FX`, `G.audio`): `curling_sim, curling_ai, curling_tex, curling_venue,
  curling_render, curling_people, curling_audio, curling, curling_hud` (this order).
- Tests: `node luke5v2/tools/curling_test.js [games] [phys,rules,ai,ctrl,match]` → ALL OK (69 checks without `match`;
  `match` adds CPU-vs-CPU series, ~10–16 s per game).
- Captures: `python3 luke5v2/tools/curling_capture.py [outdir] [draw,takeout,sweep,overview] [tab,phone]` →
  frames + `sheet_<scene>_<view>.jpg` (steps on a tiny canvas until a mark's condition holds, renders that frame at full
  resolution). Env `CURL_PORT` (8111), `CURL_Q`.

## Controls (and why)

- **SIKTE (aim)**: touch anywhere, pull back like a slingshot. The pull's **length is where the stone stops** (linear in
  distance, ~19 px per metre on a tablet; past the back line it becomes hit weight up to a peel); sideways moves the
  skip's broom the other way (the line). The position 60 ms before lift-off is used (no lift-off jitter). Released
  short = cancel. **Turn**: the stone button bottom-left (or T/Q/E): INN ↻ curls right / UT ↺ curls left.
  Weight meter with zones on the right; with assist FULL the predicted path, stop ring and uncertainty ellipse are on
  the ice; HALV shows the path only to the far hog line; AV only the skip's broom. FULL works the path out on the real
  ice of the night (patches, fall, turn bias; not the small per-throw noise, whose spread `C.THROW_SIG` is the ellipse),
  so it is where the stone goes; HALV uses the skip's reading of the ice (`Reader`), AV the announced ice. While pulling
  there is only the slingshot band at the finger, no straight screen line of its own (that one pointed elsewhere
  than the stone ran).
- **SVEIP**: rub the screen while the stone runs; rub speed = intensity; two sweepers who tire (~9 s above 60 %);
  stroke reversals drive the brush sound and animation. Skip calls HARD!/WHOA! (assist on). AUTO sweeping obeys the
  skip. Keys: arrows/WASD aim, Space/Enter throw, Space held = sweep, F/» = fast forward, Esc/P = pause.
- Why: motor-noise model in `curling_test.js ctrl` (finger σ 4 px, release jitter, true ice with patches):
  SIKTE 85 % of draws in the 4-foot (median miss 0.33 m), angle-slingshot 13 % (2.29 m), flick 10 % (5.09 m);
  take-outs 100 / 100 / 94 %. Turn by release flick: 0.3 % accidental flips per throw and it disturbs the aim, so a
  turn button won.

## Physics in brief (`js/curling_sim.js`)

Friction a = c/√v along the path (calibrated: draw to the button hog-to-hog 14.1 s, hog-to-tee 24.1 s); curl
a_lat = λ·a_long·v^-0.8 (capped) towards the rotation, ×tanh(ω/0.05): 1.1 m on a draw, 12 cm on a 3 m/s take-out,
36 % of the curl before the far hog line (the stone "falls" late). Rotation ω ∝ v^0.6 (~2.8 turns on a draw).
Sweeping: friction −8.5 %, curl −50 % while swept → +2.6 m swept all the way, +0.6 m from the far hog line, +0.3 m
over the last 3 m. Ice per match: speed 22.5–26 s, curl 0.8–1.5 m, one turn curling more, a slight fall, a smooth map of
patches, small per-throw noise. Collisions: discs, e = 0.86, stone-stone friction 0.2 (spin transfer), exact time of
impact inside the step, up to 4 passes for chains. All checked in `curling_test.js` (momentum, energy, angles, chains,
no NaN/overlap in 400 chaos shots, determinism).

## CPU tactics status (`js/curling_ai.js`)

Works. `Reader` learns the ice (speed + curl per turn) from clean throws. `Paths` = solo trajectory tables; aiming is
a rotation of a table path, so draws/guards/freezes/hits-at-offset are solved directly; evaluation jumps the stone along
its path and simulates only near other stones. Candidates: draws over the house, centre/corner guards, come-arounds,
freezes, take-outs, hit-and-rolls, peels, taps/raises, doubles, throw-away (hammer, last stones). Shortlist (best of each
type) → execution-noise samples → second ply (opponent's best replies) → value = win probability from a small DP over
score / ends left / hammer. Levels differ in repertoire, samples, temperature, execution noise, reading rate, sweeping.
Node results: vanskelig beats middels 83 %, middels beats lett 100 %; ~0.2–0.4 s per hard decision in node
(browser time-sliced at 7 ms per frame; tablet time unmeasured).

## The surprise

hemmelighet: a rare, perfect moment by the house (see `sing()` in `js/curling.js`, triggered in `settled()`;
the effect also lives in `u_wave` in the ice shader in `curling_render.js` and `sing()` in `curling_audio.js`).
Fireworks over the clubhouse for a 4+ end and at the end of a match (`fireworks()`).

## Engine files changed

**None.** Runtime additions only: `G.LAYOUT.cstone` (added in `curling_render.js`), `G.events.curling`,
`G.scenes.curling`, and new namespaces `G.CURL, G.CR, G.CSHADERS, G.CTEX, G.CENV, G.CCOL, G.CurlVenue, G.CurlPeople,
G.CURL_POSES, G.CURL_TEAMLOOK, G.curlAudio`.
Curling **depends on these engine internals** (renaming them breaks it): `G.R.P.{sky, stars, aurora, world, crowd, tex,
jumper, part}` and their uniform names, `G.R.noise`, `G.R.parts / partBuf / writeParts`, `G.gl3d` API,
`G.MeshBuilder`, `G.LAYOUT.{world, fx, crowd, pts}`, `G.Spring`, `G.FX`, `G.audio.{ctx, ok, panner, noise, verb, sfxBus,
crowdBus, crowdL/R, cheerL/R, clap, sfx}`, `G.ui`, `G.Menu`, `G.store`, `G.q()/QSTEPS`, `G.stepFrames/G.grab`.

## Known bugs / risks

- Performance on Tab S6/Firefox unknown. Ice and glow shaders are per-pixel over much of the screen; the mirror pass
  adds 4–5 draws; the lake mesh is 55k triangles (mostly forest) — easy to cut. While aiming, `predict()` runs a full
  sim every 70 ms (3–8 ms on desktop) — may need throttling on the tablet. CPU thinking may take several seconds there.
- The venue is built once with the starting quality's tree/crowd density (not rebuilt when AUTO steps down).
- No in-progress match persistence (`Match.save/load` exist and are tested, but the event doesn't use them).
- Human hit ratings use the assist's predicted first contact; with assist AV it is computed silently anyway.
- Minor: `onPointerDown` has a no-op `G.maybeFullscreen && … && 0` line; in `candidates()` the come-around x offset
  is multiplied by 0 (behind the guard, by intent, but tidy it).
- The figures are blocky; the delivery slide pose looks stiff.

## TODO (prioritised)

1. Wire into the tour (`onDone` result). (Done on the branch `luke5-samlet`: `index.html` loads the event and the
   title opens the setup menu with `{ onExit }`; the setup's back button, Escape and the back key return there. After a
   match MENY goes to the setup menu; with `onDone` + `onExit` (a tour) it leaves with the result.)
2. Perf: `curling_perf.py` (SwiftShader 1280×690@2 per quality step + JS-only mode), then real Tab S6/Firefox with
   `?fps=1`; cut forest triangles, throttle `predict()`, measure CPU think time; quality steps for reflections/glints.
3. Browser test suite at 1280×690, 1280×800, 800×1180, 412×780: touch throw + sweep rub, 2–4 player hot-seat, a full
   short match (`ends:1, stones:2` via `G.setScene`), pause/back, buttons on screen, no console errors.
4. Check portrait layouts and the end summary / result / pause screens visually; fix overlaps.
5. A capture scene that forces the surprise, then judge and polish it; listen to the audio on headphones and tune
   levels (rumble, brushes, calls).
6. Save/resume an in-progress match (`FORTSETT`), records screen.
7. Visual polish: livelier ice (subtle white haze/scratches), nicer curler poses, the moose idea (a rare visitor on the
   lake), snowbank detail.
