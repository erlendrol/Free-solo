# FROSTLEKENE 2 — design (phase 1)

> The first FROSTLEKENE was judged "fun concept, but roughly 1984-level gameplay": four events, each a single timing
> or rhythm mechanic in 2D. This rebuild goes for **fewer, deeper events**, real-time 3D, and the four kinds of wow
> asked for: *visual* (light, camera, effects), *game feel* (physics you feel in your finger), *depth* (mastery,
> records), *surprise* (moments and secrets).

## Vision

A Norwegian winter night under the aurora, a floodlit arena, a home crowd with cowbells, and a TV broadcast you play.
Three events, each built on a real simulation with a high skill ceiling and a one-finger, touch-native control:

| Event | Core | Why it is deep |
|---|---|---|
| **SKIHOPP** (flagship: normal hill HS 106, large hill HS 140, **ski-flying hill HS 240**) | inrun, take-off timing, flight posture in moving air, telemark | take-off timing, transition speed, an *attack-float-land* flight technique that the physics rewards, wind and gate decisions, landing far beyond HS |
| **SKISKYTING** (phase 2) | skiing pace (effort vs. heart rate) + a tense first-person range | pacing is a resource decision; shooting is breath, sway and nerve; penalty loops make every miss a story |
| **CURLING** (phase 2) | 3D stone physics (curl, sweeping) for 1-4 players on one tablet | aim + weight + curl, sweeping as a live decision, tactics (guards, takeouts), a perfect hot-seat game for the family sofa |

Why these three instead of the old four: they're the three that can each hold *hours* of mastery with a single finger,
and they are very different in rhythm (explosive / endurance+nerve / tactical). Speed skating and slalom were the weakest
as one-button games and would need a virtual stick or two-finger rhythm to go deeper; they are dropped (500 m could
return as a 2-player duel mini-event).

## SKIHOPP

### Core mechanic and controls — GLIDE (chosen)
One finger, four beats, one continuous story:

1. **Touch and hold** — leave the gate (only on the green light; you pick the moment within the 10 s window, so you
   can wait for a head-wind gust on the anemometers) and stay in the tuck.
2. **Lift at the edge** — the take-off. Timing *is* the pop (best ~25 ms before the edge).
3. **Touch again and hold** — you fly. The V opens faster the sooner you are back on the glass. **Sliding the finger
   up leans you forward** (lower attack angle, less drag, closer to the dive); **down sits you back** into the air
   (more lift, more drag). The slide is relative to where the finger landed, ±64 px (scaled) for the full range.
4. **Lift** — the landing: telemark if you lift ~0.3-0.6 s before the snow.

Keyboard: Space/Enter = finger, ↑/↓ (W/S) = lean. Gamepad: A = finger, left stick = lean.

**Prototyped alternative — PULSE** (the classic: hold = lean forward, release = the air pushes you back, a press in
the last 0.6 s = telemark). Both schemes map onto the same simulation (`js/controls.js`); the bots drive them with the
same human models (reaction delay, perception noise, timing error). Results (`tools/jump_test.js`, 100 jumps per
level): on the large hill GLIDE gives novice/good/expert 112 / 129 / 141.5 m, PULSE 111.5 / 120 / 128.5 m; on the
flying hill GLIDE 171.5 / 223.5 / 248.5 m, PULSE 167 / 196 / 216 m. GLIDE needs **2 touches per jump**, PULSE 13-26
taps. PULSE is an integrating control under a reaction delay: humans must tap, overshoot into the dive and can't hold
the low early attack angle the physics rewards. **GLIDE wins**: higher ceiling, wider skill spread, calmer hands, and
it feels like flying (the finger traces the flight: push up after take-off, ease down as you float, lift to land).
It is not a virtual stick: there is no knob, no direction, only one axis relative to where you touched, and a still
finger is a good, safe flight. PULSE stays in the settings as an option.

### Physics (`js/jump.js`, 120 Hz fixed step, seeded, runs in node)
- **Hills** (`js/hill.js`): inrun from FIS-like parameters (straight γ 34-38°, circular transition r1, table α 10.5-11.5°).
  The landing profile is *designed under a reference flight* as real profiles are: a simulated perfect jump at the
  reference gate, with a clearance curve (table height → 3.6-5 m → 0 at the design point) that also keeps a weak
  take-off (50 % pop) safely above the knoll; then smoothed, and continued analytically to HS, the r2 transition, the
  flat outrun and a counter-slope. Result: h/n 0.55-0.61, slope at K ~34-35°, flight heights 4-7 m.
- **Inrun**: gravity, ice-track friction incl. the extra normal force in the transition, aero drag by posture (tuck
  0.20 m², standing 0.43 m²), part of the wind. Gates 0.7-0.9 m apart; speeds 84 / 93 / 101 km/h at the reference gates.
- **Take-off**: quality q from the release timing (quadratic, forgiving early (on the table), harsher late (no table)),
  pop = 2.9 m/s · q perpendicular to the table; the forward rotation into the V also comes from the pop (a weak take-off
  means a slow transition); a mistimed pop leaves you wobbling.
- **Flight**: point mass + pitch. Lift and drag areas from wind-tunnel-like tables of the attack angle (max L/D ~1.65
  near 25°), scaled by the transition (V opening), landing preparation and a weak ground effect. **Wind follows the
  terrain partly**: a head wind blows up the slope (it lifts), a tail wind down it; turbulence and vertical gusts;
  gust *kicks* on the pitch. Pitch: the jumper's muscles drive the attack angle towards the commanded one with limited
  authority; the air adds a moment: below ~21° the ski tips are pushed down (divergent: **the dive**), above ~48° the
  air sits you back. Cold air is denser (temperature changes ρ).
- **What the optimiser found** (`tools`, attack angle at 5 knots over x/K): the best flight is *attack early (~20°,
  right at the edge of the dive), then float (rising to ~38°), then settle for the landing*. It beats the best constant
  angle by +6 m on the large hill and **+40 m on the flying hill**. That is the skill ceiling: experts fly the schedule
  and handle gusts at the dive's edge; novices hold the finger still (35°) and are safe but short.
- **Landing**: normal speed into the slope + preparation level/time → telemark / two-footed / hand touch / fall; past
  HS the slope flattens, so the same flight lands harder: far beyond HS is a gamble.
- **Judges and points**: five style marks (best and worst dropped) from flight steadiness (late into the V, flutter,
  sitting, restlessness, ugly take-off) and the landing; FIS-like points with gate and wind compensation (factors
  calibrated with the bots so compensation is roughly fair).
- **Sensitivities** (large hill, scripted): ±25 ms ≈ 0 m, ±50 ms ≈ 4-8 m, ±100 ms ≈ 19-25 m; re-touch 0.15/0.4/0.8 s =
  131/122/115 m; 1 m/s head wind ≈ +5 m (flying +8 m); one gate ≈ 3.3 m (flying 5.7 m).

### Why it feels great
- the long hold in the inrun with the wind rising, the **release** at the edge (a short slow-motion beat on a perfect
  pop), the **re-touch** that snaps the V open, the finger *flying* the jumper, the lift that sets the telemark;
- feedback everywhere: the body angle is visible from the wire-cam, the wind sings differently in the sweet spot, the
  skis flutter near the dive, the TV analysis after each jump (take-off ms, time into the V, flight line vs. the
  record holder's, landing prep);
- camera: behind-and-above in the inrun (the edge rushing at you), side camera at the table, a TV wire-cam beside the
  flight (left to right, the landing area and the green line to beat ahead), a stadium camera for the outrun, and an
  automatic multi-angle replay (table slow-mo, behind the flight, the landing from the knoll) — skippable;
- crashes are a rag doll (skis release and tumble, snow sprays at every knock), spectacular but quick: the jumper
  gets up and waves, the replay shows it, one tap moves on.

### Visual wow (`js/venue.js`, `js/shaders.js`, `js/render.js`)
Procedural everything: the hill from its profile, the inrun bridge on pillars and steel trusses up to a concrete
start tower with a lit glass start house and a red aircraft light, the take-off table with a lit edge, the judges'
tower, the coaches' stand, floodlight masts (their light *baked per vertex*; volumetric beams and glows are additive
meshes), snow falling through the beams, the outrun stadium with stands, ~4-5 000 animated fans (GPU-animated
billboards; they jump when the crowd goes wild), LED boards (nods to the other doors), flags, distance boards, spruce
branches lining the landing area, a forest of ~5 000 spruces, faceted moonlit ridges, the town's lights in the valley,
stars, a moon, and **aurora curtains** animated in the shader. The hill snow has its own shader: grooming lanes,
glitter that changes as the camera moves, the red K-line and blue HS-line, 5/10 m ticks, the gold hill-record line,
the green TV line to beat, and the jumper's **soft shadows** from the two strongest floodlights (a 256² light-space mask).

### Progression (phase 2 builds this out; phase 1 has practice, a two-round contest, records and the ghost)
- **FROST-TOUREN**: a World-Cup-style winter: four venues (normal, large, a night large hill, the flying hill),
  each a two-round contest against ten rivals; tour standings, a yellow-bib leader, a final on the flying hill.
- **Rivals** with names, nations, personalities (the steady veteran, the young flyer who gambles past HS, the
  take-off specialist) and **form** that moves between events; they are the same bots with their own skill blend.
- **Conditions**: wind (mean, gusts, how it moves at the gate), temperature (denser cold air flies further), snow.
- **Jury gate**: set so the best rivals land near HS; you may *lower* your gate for compensation points — a real
  risk/reward decision on the flying hill.
- **Records and ghosts**: top 5 per hill, your best jump as a ghost flying beside you, the hill record line.
- **Assist** ("Hjelpelinjer", on by default): a take-off ring, the attack-angle needle with the record holder's
  line, a "LAND" hint; turning it off is part of mastering it.

### Surprises and moments
- hemmelighet #1 — a moment tied to an extraordinary jump (implemented in phase 1).
- hemmelighet #2 — the crowd reacts to something rare (implemented in phase 1).
- hemmelighet #3 — a nod to a winter of long ago, earned by precision (phase 2).
- hemmelighet #4 — something in the sky on a special date (phase 2).
- Plus the small things: camera flashes in the stands on a big jump, cowbells swelling as you pass, the red light on
  the tower blinking, the judges' cabin glowing.

## Technical plan
- **Custom WebGL 1 engine** (`js/gl3d.js`, ~250 lines): programs with auto uniforms, static meshes split in < 64k-vertex
  chunks (16-bit indices everywhere), a dynamic mesh for the jumper, canvas textures, one 256² render target (shadow
  mask), blend/depth state, draw/triangle statistics. Vertex layouts are compact (24-40 bytes, bytes for normals,
  colours and baked light).
- **Lighting model**: floodlight light baked into vertices at build time (34-36 spotlights, falloff + cone), moon and
  sky ambient in the vertex shader, exponential + height fog with a warm glow over the venue, tone mapping. The only
  per-pixel work is on the hill snow and in the additive passes.
- **Draw calls**: ~15-20 per frame (sky, stars, aurora, mountains, town, world ×3 chunks, snow, crowd, signs, jumper,
  beams, glows, snowfall, particles, shadow mask ×2).
- **Budget for Tab S6 (Adreno 640) in Firefox**: ≤ ~180k triangles, ≤ 20 draws, DPR cap 1.6 (HIGH, 2048×1104 in a
  1280×690 viewport), 1.3 (MEDIUM), 1.0 (LOW); MSAA from the context (cheap on a tiler); AUTO steps down on sustained
  slow frames (as in KJELKENATT/HEIMOVER); snowfall, beams and shadows scale with the step. JS per frame small (the
  jumper mesh ~500 vertices, particles ≤ 3000).
- **Assets**: none downloaded; textures painted with Canvas 2D at start (noise, crowd atlas, signs atlas), geometry
  built from the hill profile in ~150 ms.
- **Tools**: `tools/jump_test.js` (physics, gradient, schemes, calibration), `tools/capture.py` (deterministic frame
  sequences + contact sheets per phase), `tools/perf.py` (SwiftShader frame times, draws, triangles).
