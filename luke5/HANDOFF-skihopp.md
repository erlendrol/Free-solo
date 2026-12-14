# FROSTLEKENE 2 – SKIHOPP: handoff (end of phase 1)

Branch `luke5`, folder `luke5v2/` (self-contained; the old `luke5/` is untouched and still live on main).
Design and rationale: `DESIGN.md`. Work log: `../IKKE_KIKK.md`, section «Luke 5 v2».

## Status

**Done and working**
- Real-time 3D ski jumping on our own WebGL 1 engine. There are three hills:
  - NORMALBAKKEN K95/HS106
  - STORBAKKEN K125/HS140
  - **FLYVEBAKKEN K200/HS240** (the default hill)
- A night arena: inrun bridge and tower, floodlights with beams, snow, crowd, stadium, forest, mountains, town, aurora.
- Modes:
  - TRENING: gate −/+, your best jump as a ghost, top-5 records.
  - KONKURRANSE: two rounds against 10 rivals, jury gate, green line to beat, the leader's ghost in round 2, final
    standings. The contest is saved after every jump, and the ski-jump menu offers FORTSETT.
  - demo: a bot jumps; used by the tools.
- Physics with real depth (`jump.js`). Three control schemes: **BALANSE** (default, the DSJ2-like one), GLI and PULS.
- Landing choice: telemark or two-footed.
- Judges and FIS-like points with gate and wind compensation, and a post-jump analysis line.
- Rag-doll falls.
- Automatic replay from three angles; tap to skip.
- TV graphics, synthesized audio, PWA (manifest, service worker, icons).
- Settings: control scheme, balance difficulty, sensitivity, flight camera, assists, replays, graphics, sound,
  haptics, fullscreen. The FPS meter is turned on with `?fps=1` or five taps on the version number.

**DSJ2 request (Erlend): status**
- DONE – DSJ-like balancing flight (BALANSE). The finger *rotates* the body, and the body drifts away from its
  balance point on its own. FØLSOMHET low/mid/high = 0.12/0.2/0.3 °/px. BALANSE ROLIG/NORMAL/VILL = drift
  0.42/0.6/0.9 per s. Bot comparison is in `DESIGN.md`: same ceiling as GLI, widest skill spread, novices can fall.
- DONE – telemark vs two-footed. Lift = telemark (risky on hard landings past HS). Lift + quick tap, a second finger
  or X/Shift/gamepad B = the safe two-footed landing.
- DONE – classic side-view flight camera. KAMERA I LUFTA: AUTO (side view on the flying hill), TV (wire-cam) or SIDE.
  The +z side of each hill is kept clear (gentle slope, no trees, no fans) so the camera can fly there.
- MOSTLY – the "fet" flying hill. Done: HS 240, 67 m start house, flights 7–8.5 s at 4–7 m height, readouts (height,
  speed, time, distance under you), a record LED board, painted 150/250 m lines with boards, aurora, fireworks on a
  hill record, wind that thins to a whistle high up. *Not done:* 8–10 s flights (the request) and the bigger secret
  hill.
- PLANNED only – hot-seat cup for 1–4 players (`DESIGN.md` → Progression).

**Half-done / stubs**
- The `music` setting exists but there is no music yet (fanfares only).
- The player is always «DU» in the NOR suit; there is no name or suit choice.
- No tour, no cup, no other events.
- `G.timeScale` is a debug knob used only by `browser_test.py`.

## How to run
- From the repo root: `python3 -m http.server 8110`, then open `http://localhost:8110/luke5v2/`.
- URL parameters:

| Parameter | Effect |
|---|---|
| `?fresh=1` | Wipe saved data |
| `?fps=1` | FPS meter |
| `?q=high\|medium\|low` | Graphics step |
| `?scene=title\|hopp\|jump\|settings\|help\|view` | Start scene (`title` = the three events, `hopp` = the ski-jump menu) |
| `mode=practice\|contest\|demo` | Jump-scene mode |
| `hill=normal\|stor\|fly` | Hill |
| `skill=novice\|good\|expert\|random` | Demo bot level |
| `scheme=balance\|glide\|pulse` | Control scheme |
| `seed=N` | Seed |
| `cam=tv\|side` | Flight camera |
| `greenAt=0.4` | When the start light turns green |
| `replay=1` | Force the replay |
| `capture=1` | Manual stepping: `G.stepFrames(n, dt, render)` and `G.grab()` |
| `scene=view&cam=side\|wide\|inrun\|outrun\|top\|knoll\|aurora&pose=fly` | Preset views |

- Tools in `luke5v2/tools/` (port from `L5_PORT`, default 8110):

| Tool | What it does |
|---|---|
| `node jump_test.js [n=150]` | Physics suite: 76 checks, ALL OK at n=80 |
| `python3 capture.py [out] [scenarios] [views] [fps]` | Deterministic frame sequences, a contact sheet per phase, `log.json` per jump. Scenarios: good, mediocre, crash, fly, glide. Resumable: finished pairs are kept, `L5_REDO=1` redoes them. |
| `python3 perf.py [gpu\|cpu] [WxH@dpr] [qualities]` | Frame times, draws, triangles |
| `python3 browser_test.py [ff tab php pc]` | Real touch/mouse through menus and a hand-played jump (72 checks, ALL OK) |
| `python3 icons.py` | Paints the PWA icons |

- Current captures (final code) are in `/home/claude/l5v2_capture/`: `good` and `mediocre` at 1280×690 and 412×780,
  as `sheet_<scenario>_<view>_<phase>.jpg`. Crash, fly and glide still need a run:
  `python3 luke5v2/tools/capture.py /home/claude/l5v2_capture crash,fly,glide`
  (about 2.5–4 min per scenario and view).

## Code map (`js/`)
| Area | Files |
|---|---|
| Physics (pure, runs in node) | `hill.js`, `jump.js`, `controls.js`, `bots.js`, `tour.js` |
| Engine | `gl3d.js`, `mesh.js`, `shaders.js`, `tex.js`, `render.js` |
| World | `venue.js`, `jumper.js` |
| Direction | `camera.js`, `fx.js`, `audio.js`, `hud.js` |
| Game | `game.js` (jump scene), `scenes.js` (title = the three events, hopp = the ski-jump menu, settings, help, final, view) |
| Shell | `core.js`, `input.js`, `ui.js`, `main.js` |

## Physics in brief
- **Inrun:** gravity, ice-track friction (incl. the transition's g-load), aero drag by posture, part of the wind.
- **Take-off:** quality q comes from release timing (best ≈ 25 ms before the edge, quadratic falloff).
  Pop = 2.9 m/s · q, perpendicular to the table. A weak pop also slows the rotation into the V.
- **Flight:** point mass plus pitch.
  - Lift and drag areas come from attack-angle tables (max L/D ≈ 1.65), scaled by the V transition, landing
    preparation and a weak ground effect.
  - The wind partly follows the terrain (a head wind lifts), with turbulence and gust kicks on the pitch.
  - Muscles drive the attack angle towards the command with limited authority; the air pushes the tips down below
    ~21° (the dive) and sits you back above ~48°.
  - In BALANSE the command itself is the body attitude: rotated by the finger, and drifting away from a balance point
    that follows `G.PLAN_EXPERT`.
  - The optimum flight is "attack early, float late".
- **Hills:** the landing profile is designed under a simulated reference flight (`G.designHills()` runs at load).
  If you change aero constants, the hills reshape themselves; then re-run `jump_test.js`.
- **Landing:** normal speed, preparation level and time, and the chosen landing decide the outcome: telemark,
  two-footed, hand touch or fall.

## Surprises (kept vague in the public repo)
- hemmelighet #1: a moment tied to an extraordinary jump. `game.js` `checkStorm()` and `landed()`; render uniforms
  `G.R.storm` and `aurI`; `fx.js` rockets; the record board via `G.R.recordBoard()`.
- hemmelighet #2: the crowd reacts to something rare. `game.js` `landed()` (`wave`, `flashRate`); crowd shader
  `u_wave`.
- hemmelighet #3–#5: planned only (`DESIGN.md`).

## Known bugs / risks
1. **Never run on a real Tab S6 / Firefox.** Timings are from SwiftShader only (HIGH 300–520 ms, LOW 58–130 ms per
   frame on 2 CPU cores, comparable to HEIMOVER in the same rig). MSAA is chosen at context creation (off on LOW);
   changing it needs a reload.
2. BALANSE with a still finger always ends in a fall (by design, as in DSJ). First-time players may crash a lot
   before they get it. Assists and hints exist, but there is no real tutorial.
3. After long flying-hill jumps the outrun camera shows a lot of empty snow before the jumper arrives. The crash
   camera now follows the rag doll, but this hasn't been re-checked in captures.
4. Additive beams and haze are the costliest pass in wide views and make some shots milky. LOW draws fewer beams;
   tune on the device.
5. The jumper is still low-poly (no hands or bindings); glow billboards can be clipped by geometry near the lamps.
6. Audio is synthesized but has never been listened to, and there is no offline level test yet.
7. Each hill's venue is rebuilt on hill change (~150–250 ms here, likely more on the tablet). Only one venue is kept
   on the GPU.
8. The service-worker cache prefix is `luke5v2-`. When v2 replaces `luke5/`, rename it to `luke5-` and bump.

## TODO (prioritised)
1. Play it on the Tab S6 in Firefox with `?fps=1`. Tune the quality steps (DPR caps, MSAA, beams) and, by feel, the
   BALANSE drift/sensitivity defaults and the take-off window.
2. Run the remaining captures (crash, fly, glide) and fix what the sheets show: outrun framing after long jumps, haze
   level, the jumper close up.
3. Onboarding for BALANSE: a first-jump coach (start on ROLIG, a visible drift cue, "small nudges" hint), maybe a
   practice-in-air mode.
4. Flying hill: reach the requested 8–10 s flights (longer and steeper profile or higher inrun, retune `target`/`cm` in
   `hill.js`, then re-run `jump_test.js`); hemmelighet #5 (bigger hill).
5. Hot-seat cup for 1–4 players (names, suit colours, "pass the tablet" card), then FROST-TOUREN with rival form;
   lowering the gate as a choice.
6. Audio pass (listen, levels, title/podium music).
7. Phase 2 events: skiskyting, then curling.
8. Replace `luke5/` with `luke5v2/` (cache prefix, `?v=`, door subtitle/thumbnail in `kalender/doors.js`, README),
   then merge to main.
