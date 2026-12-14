'use strict';
/* Game data: the cars, the road from Oslo to Trondheim (legs, biomes, places) and the radio. Pure data, also
   loaded by the node tools. All names, cars and tunes are invented for this game. */
(function () {
  const G = (window.G = window.G || {});
  // language from the calendar (js/lang.js); Norwegian if it is missing
  const KAL = window.KAL || { en: false, t: (no) => no };

  // ---------------- cars ----------------
  // torque: [rpm, Nm] points; gears: ratios; final: final drive; r: wheel radius (m); cda: drag area (m^2);
  // tract: share of the weight on the driven wheels (traction); grip: lateral grip factor on snow;
  // slide: how much the tail steps out when the tyres give up (visual + scrub); eng: sound model.
  G.CARS = [
    {
      id: 'jerv', name: 'JERV', kind: KAL.t('MIDTMOTOR · FLAT-SEKSER', 'MID-ENGINE · FLAT SIX'), eng: 'flat6',
      blurb: KAL.t('Lav, bred og nervøs. Seks sylindre rett bak ryggen din.', 'Low, wide and nervous. Six cylinders right behind your back.'),
      hp: 295, kg: 1340, idle: 850, redline: 7200, limiter: 7350, drive: 'RWD',
      torque: [[800, 210], [2000, 280], [3500, 320], [4400, 340], [6000, 340], [6800, 315], [7400, 280]],
      gears: [3.82, 2.20, 1.52, 1.22, 1.02, 0.84], final: 3.44, r: 0.32, cda: 0.62, tract: 0.6,
      grip: 1.0, slide: 0.55, steer: 1.08, brake: 1.05,
      colors: [['VAKTRØD', '#b8141b'], ['ARKTISK SØLV', '#aab2bc'], ['BASALT', '#202328'], ['FJORDBLÅ', '#1c4c8c'], ['SPEEDGUL', '#e0b21a']],
    },
    {
      id: 'falk', name: 'FALK', kind: KAL.t('LANGT PANSER · REKKESEKSER', 'LONG BONNET · STRAIGHT SIX'), eng: 'i6',
      blurb: KAL.t('Dobbel boble på taket, 8000 omdreininger og en hale som vil leke.', 'A double-bubble roof, 8000 rpm and a tail that wants to play.'),
      hp: 343, kg: 1420, idle: 900, redline: 7900, limiter: 8050, drive: 'RWD',
      torque: [[800, 220], [2000, 290], [3500, 335], [4900, 365], [6500, 350], [7500, 325], [8100, 290]],
      gears: [4.23, 2.53, 1.67, 1.23, 1.00, 0.83], final: 3.62, r: 0.32, cda: 0.66, tract: 0.52,
      grip: 0.93, slide: 0.95, steer: 1.04, brake: 1.0,
      colors: [['INTERLAGO', '#1a3a86'], ['SVART SAFIR', '#15171c'], ['SØLVGRÅ', '#9da5ae'], ['IMOLARØD', '#a8121e'], ['FJELLGRØNN', '#1d4a39']],
    },
    {
      id: 'orn', name: 'ØRN', kind: KAL.t('FIRESETER · REKKESEKSER', 'FOUR-SEATER · STRAIGHT SIX'), eng: 'i6b',
      blurb: KAL.t('Fire seter, bagasjerom og samme hylende rekkesekser. Rolig til den ikke er det.', 'Four seats, a boot and the same howling straight six. Calm until it isn\'t.'),
      hp: 343, kg: 1570, idle: 880, redline: 7900, limiter: 8000, drive: 'RWD',
      torque: [[800, 225], [2000, 295], [3500, 340], [4900, 365], [6500, 350], [7500, 322], [8000, 295]],
      gears: [4.23, 2.53, 1.67, 1.23, 1.00, 0.83], final: 3.62, r: 0.33, cda: 0.7, tract: 0.53,
      grip: 0.98, slide: 0.6, steer: 0.98, brake: 0.98,
      colors: [['TITANSØLV', '#8f98a2'], ['LAGUNEBLÅ', '#2466a2'], ['KARBONSVART', '#17191d'], ['IMOLARØD', '#a8121e'], ['ALPINHVIT', '#dfe2e6']],
    },
    {
      id: 'stille', name: 'STILLE', kind: KAL.t('ELEKTRISK GT · FIRHJULSTREKK', 'ELECTRIC GT · ALL-WHEEL DRIVE'), eng: 'ev',
      blurb: KAL.t('To motorer, null tomgang. Momentet er der før du har tenkt tanken.', 'Two motors, zero idle. The torque arrives before the thought does.'),
      hp: 600, kg: 2250, idle: 0, redline: 16000, limiter: 16000, drive: 'AWD', ev: true,
      // electric: constant torque up to base speed, then constant power; one gear; capped at vmax
      evTorque: 850, evPowerKW: 440, vmax: 250 / 3.6,
      torque: [[0, 850], [16000, 850]],
      gears: [9.0], final: 1, r: 0.35, cda: 0.62, tract: 1.0,
      grip: 1.08, slide: 0.3, steer: 0.95, brake: 1.1,
      colors: [['PERLEHVIT', '#e4e7ec'], ['NATTSVART', '#121418'], ['POLARBLÅ', '#3d78b8'], ['KOBBER', '#9a5a36'], ['GRAFITT', '#4a5058']],
    },
  ];
  G.carById = (id) => G.CARS.find((c) => c.id === id) || G.CARS[0];
  // the name of a paint (one entry of a car's colors, ['VAKTRØD', '#b8141b']) in the player's language
  const PAINT_EN = {
    'VAKTRØD': 'GUARD RED', 'ARKTISK SØLV': 'ARCTIC SILVER', 'BASALT': 'BASALT', 'FJORDBLÅ': 'FJORD BLUE', 'SPEEDGUL': 'SPEED YELLOW',
    'INTERLAGO': 'INTERLAGO', 'SVART SAFIR': 'SAPPHIRE BLACK', 'SØLVGRÅ': 'SILVER GREY', 'IMOLARØD': 'IMOLA RED', 'FJELLGRØNN': 'MOUNTAIN GREEN',
    'TITANSØLV': 'TITANIUM SILVER', 'LAGUNEBLÅ': 'LAGOON BLUE', 'KARBONSVART': 'CARBON BLACK', 'ALPINHVIT': 'ALPINE WHITE',
    'PERLEHVIT': 'PEARL WHITE', 'NATTSVART': 'NIGHT BLACK', 'POLARBLÅ': 'POLAR BLUE', 'KOBBER': 'COPPER', 'GRAFITT': 'GRAPHITE',
  };
  G.colorName = (c) => (KAL.en && PAINT_EN[c[0]]) || c[0];

  // ---------------- biomes ----------------
  // Road look and scenery for a stretch of road. lanes: lanes in our direction (+ an opposite lane when
  // 'oncoming'); surf: 'wet' (salted asphalt) | 'snow' (packed snow with ruts) | 'slush'; mark: 'motorway' |
  // 'country' | 'street'; gl/gr: ground left/right ('snow', 'field', 'ice', 'city', 'river'); lamps: spacing (m)
  // or 0; curve: max curvature (1/m); hill: max grade; trees: tree density 0..1; extra: scenery weights.
  G.BIOMES = {
    city: { lanes: 3, divided: true, surf: 'wet', mark: 'motorway', gl: 'city', gr: 'city', lamps: 40, lampCol: 'sodium',
      curve: 1 / 900, hill: 0.03, trees: 0.15, rails: true,
      extra: { block: 0.5, office: 0.25, lampPost: 0, sign: 0.04, billboard: 0.03, fence: 0 } },
    motorway: { lanes: 3, divided: true, surf: 'wet', mark: 'motorway', gl: 'snow', gr: 'snow', lamps: 0,
      curve: 1 / 1100, hill: 0.035, trees: 0.75, rails: true,
      extra: { farm: 0.04, sign: 0.03, billboard: 0.015, viltgjerde: 0.6 } },
    airport: { lanes: 3, divided: true, surf: 'wet', mark: 'motorway', gl: 'snow', gr: 'field', lamps: 52, lampCol: 'led',
      curve: 1 / 1600, hill: 0.015, trees: 0.25, rails: true,
      extra: { runwayLights: 0.5, hangar: 0.08, sign: 0.04 } },
    fork: { lanes: 4, divided: true, surf: 'wet', mark: 'motorway', gl: 'snow', gr: 'snow', lamps: 44, lampCol: 'led',
      curve: 0, hill: 0, trees: 0.6, rails: true, extra: {} },
    lakeL: { lanes: 2, divided: true, surf: 'slush', mark: 'motorway', gl: 'ice', gr: 'snow', lamps: 0,
      curve: 1 / 800, hill: 0.03, trees: 0.45, rails: true, treesL: 0.05,
      extra: { farm: 0.07, birch: 0.3, sign: 0.03, billboard: 0.012 } },
    lakeR: { lanes: 2, divided: true, surf: 'slush', mark: 'motorway', gl: 'snow', gr: 'ice', lamps: 0,
      curve: 1 / 800, hill: 0.03, trees: 0.45, rails: true, treesR: 0.05,
      extra: { farm: 0.07, birch: 0.3, sign: 0.03 } },
    bridge: { lanes: 2, divided: true, surf: 'slush', mark: 'motorway', gl: 'ice', gr: 'ice', lamps: 36, lampCol: 'led',
      curve: 1 / 2500, hill: 0.02, trees: 0, bridge: true, extra: {} },
    town: { lanes: 1, oncoming: true, surf: 'slush', mark: 'country', gl: 'field', gr: 'field', lamps: 36, lampCol: 'sodium',
      curve: 1 / 500, hill: 0.03, trees: 0.25, extra: { house: 0.35, shop: 0.12, sign: 0.04, billboard: 0.02, fence: 0.2 } },
    valley: { lanes: 1, oncoming: true, surf: 'snow', mark: 'country', gl: 'field', gr: 'river', lamps: 0,
      curve: 1 / 420, hill: 0.045, trees: 0.45, extra: { farm: 0.12, laave: 0.1, birch: 0.35, fence: 0.25, sign: 0.025, elg: 0.01 } },
    farmland: { lanes: 1, oncoming: true, surf: 'snow', mark: 'country', gl: 'field', gr: 'field', lamps: 0,
      curve: 1 / 520, hill: 0.04, trees: 0.25, extra: { farm: 0.14, laave: 0.12, birch: 0.3, fence: 0.35, sign: 0.025, billboard: 0.01 } },
    forest: { lanes: 1, oncoming: true, surf: 'snow', mark: 'country', gl: 'snow', gr: 'snow', lamps: 0,
      curve: 1 / 500, hill: 0.05, trees: 1.0, extra: { cabin: 0.03, timber: 0.03, elg: 0.015, sign: 0.02 } },
    river: { lanes: 1, oncoming: true, surf: 'snow', mark: 'country', gl: 'snow', gr: 'river', lamps: 0,
      curve: 1 / 450, hill: 0.03, trees: 0.6, treesR: 0.08, extra: { cabin: 0.04, birch: 0.3, elg: 0.012, sign: 0.02 } },
    plateau: { lanes: 1, oncoming: true, surf: 'snow', mark: 'country', gl: 'snow', gr: 'snow', lamps: 0, wind: true,
      curve: 1 / 520, hill: 0.04, trees: 0.03, extra: { brush: 0.6, cairn: 0.03, sign: 0.015, rock: 0.15 } },
    descent: { lanes: 1, oncoming: true, surf: 'snow', mark: 'country', gl: 'snow', gr: 'river', lamps: 0,
      curve: 1 / 300, hill: 0.065, trees: 0.7, extra: { cliff: 0.25, birch: 0.25, sign: 0.02 } },
    suburb: { lanes: 2, divided: true, surf: 'wet', mark: 'motorway', gl: 'city', gr: 'city', lamps: 40, lampCol: 'led',
      curve: 1 / 800, hill: 0.03, trees: 0.35, rails: true, extra: { house: 0.3, block: 0.2, sign: 0.04, billboard: 0.03 } },
    street: { lanes: 1, oncoming: true, surf: 'snow', mark: 'street', gl: 'city', gr: 'city', lamps: 28, lampCol: 'warm',
      curve: 1 / 300, hill: 0.02, trees: 0.2, street: true, extra: { rekkehus: 1 } },
  };

  // ---------------- legs ----------------
  // len: metres of game road; km: real distance (the dashboard counts it down); time: seconds on the clock
  // when the leg starts (calibrated with the bots, see tools/sim_test.js); sky: look; seq: [from 0..1, biome];
  // places: names on signs and banners; feats: tunnels, bridges and landmarks.
  G.LEGS = {
    oslo: {
      name: 'OSLO – KOLOMOEN', from: 'OSLO', to: 'KOLOMOEN', road: 'E6', km: 112, temp: -4, len: 4800, time: 95,
      sky: 'city', snow: 0.35, wind: 0.1, traffic: 1.0,
      seq: [[0, 'city'], [0.2, 'motorway'], [0.36, 'airport'], [0.47, 'motorway'], [0.62, 'farmland2'], [0.72, 'motorway'], [0.86, 'fork']],
      places: [[0, 'OSLO'], [0.1, 'FURUSET'], [0.36, 'GARDERMOEN'], [0.52, 'EIDSVOLL'], [0.66, 'MINNESUND'], [0.9, 'KOLOMOEN']],
      feats: [
        { at: 0.035, t: 'tunnel', len: 420 }, { at: 0.13, t: 'tunnel', len: 260 },
        { at: 0.004, t: 'mark', id: 'skyline', side: -1, off: 290 }, { at: 0.06, t: 'mark', id: 'skyline2', side: 1, off: 320 },
        { at: 0.38, t: 'mark', id: 'tower', side: 1, off: 220 }, { at: 0.4, t: 'mark', id: 'terminal', side: 1, off: 300 },
        { at: 0.665, t: 'bridge', len: 360 },
      ],
    },
    mjosa: {
      name: 'MJØSA', from: 'KOLOMOEN', to: 'LILLEHAMMER', road: 'E6', km: 72, temp: -9, len: 4600, time: 95,
      sky: 'moon', snow: 0.15, wind: 0.15, traffic: 0.75,
      seq: [[0, 'lakeL'], [0.2, 'town2'], [0.3, 'lakeL'], [0.55, 'bridge'], [0.63, 'lakeR'], [0.88, 'town2']],
      places: [[0, 'STANGE'], [0.18, 'HAMAR'], [0.38, 'BRUMUNDDAL'], [0.5, 'MOELV'], [0.55, 'MJØSBRUA'], [0.66, 'BIRI'], [0.86, 'LILLEHAMMER']],
      feats: [
        { at: 0.22, t: 'mark', id: 'vikingskip', side: -1, off: 150 }, { at: 0.555, t: 'bridge', len: 520 },
        { at: 0.9, t: 'mark', id: 'skijump', side: 1, off: 330 },
      ],
    },
    gudbrandsdal: {
      name: 'GUDBRANDSDALEN', from: 'LILLEHAMMER', to: 'DOMBÅS', road: 'E6', km: 145, temp: -14, len: 5000, time: 96,
      sky: 'snowy', snow: 0.6, wind: 0.2, traffic: 0.7,
      seq: [[0, 'valley'], [0.25, 'town'], [0.31, 'valley'], [0.55, 'forest'], [0.68, 'town'], [0.73, 'valley'], [0.92, 'town']],
      places: [[0, 'FÅBERG'], [0.24, 'RINGEBU'], [0.38, 'KVITFJELL'], [0.52, 'KVAM'], [0.67, 'OTTA'], [0.8, 'DOVRE'], [0.91, 'DOMBÅS']],
      feats: [
        { at: 0.27, t: 'mark', id: 'stavkirke', side: -1, off: 70 }, { at: 0.6, t: 'tunnel', len: 300 },
        { at: 0.39, t: 'mark', id: 'slalom', side: -1, off: 420 },
      ],
    },
    dovre: {
      name: 'DOVREFJELL', from: 'DOMBÅS', to: 'ULSBERG', road: 'E6', km: 105, temp: -19, len: 5200, time: 92,
      sky: 'aurora', snow: 0.3, wind: 0.85, traffic: 0.55, plough: true,
      seq: [[0, 'forest'], [0.1, 'plateau'], [0.52, 'descent'], [0.76, 'farmland'], [0.84, 'town'], [0.9, 'farmland']],
      places: [[0, 'DOMBÅS'], [0.14, 'HJERKINN'], [0.32, 'SNØHETTA'], [0.48, 'KONGSVOLL'], [0.55, 'DRIVDALEN'], [0.8, 'OPPDAL'], [0.95, 'ULSBERG']],
      feats: [
        { at: 0.2, t: 'mark', id: 'moskus', side: 1, off: 75 }, { at: 0.36, t: 'mark', id: 'moskus', side: -1, off: 110 },
        { at: 0.43, t: 'mark', id: 'moskus', side: 1, off: 60 }, { at: 0.5, t: 'mark', id: 'kongsvoll', side: 1, off: 45 },
        { at: 0.82, t: 'mark', id: 'slalom', side: 1, off: 380 },
      ],
    },
    glomma: {
      name: 'GLOMDALEN', from: 'KOLOMOEN', to: 'KOPPANG', road: 'RV3', km: 125, temp: -16, len: 4700, time: 81,
      sky: 'snowy', snow: 0.75, wind: 0.15, traffic: 0.6,
      seq: [[0, 'farmland'], [0.12, 'town'], [0.2, 'bridge'], [0.25, 'river'], [0.45, 'forest'], [0.7, 'river'], [0.9, 'town']],
      places: [[0, 'LØTEN'], [0.12, 'ELVERUM'], [0.2, 'GLOMMA'], [0.42, 'RENA'], [0.66, 'STAI'], [0.88, 'KOPPANG']],
      feats: [{ at: 0.205, t: 'bridge', len: 220 }, { at: 0.5, t: 'mark', id: 'timberstack', side: 1, off: 20 }],
    },
    osterdal: {
      name: 'ØSTERDALEN', from: 'KOPPANG', to: 'TYNSET', road: 'RV3', km: 100, temp: -31, len: 4800, time: 81,
      sky: 'clear', snow: 0.05, wind: 0.05, traffic: 0.5, frost: true,
      seq: [[0, 'river'], [0.22, 'forest'], [0.4, 'town'], [0.46, 'river'], [0.7, 'farmland'], [0.88, 'town']],
      places: [[0, 'KOPPANG'], [0.2, 'ATNA'], [0.4, 'ALVDAL'], [0.6, 'TRONFJELL'], [0.86, 'TYNSET']],
      feats: [{ at: 0.3, t: 'mark', id: 'rondane', side: -1, off: 600 }],
    },
    kvikne: {
      name: 'KVIKNE', from: 'TYNSET', to: 'ULSBERG', road: 'RV3', km: 80, temp: -24, len: 4900, time: 83,
      sky: 'aurora', snow: 0.35, wind: 0.5, traffic: 0.45, plough: true,
      seq: [[0, 'farmland'], [0.15, 'forest'], [0.35, 'plateau'], [0.6, 'town'], [0.65, 'forest'], [0.82, 'descent']],
      places: [[0, 'TYNSET'], [0.3, 'KVIKNESKOGEN'], [0.6, 'KVIKNE'], [0.8, 'SOKNEDAL'], [0.95, 'ULSBERG']],
      feats: [{ at: 0.62, t: 'mark', id: 'kviknekirke', side: -1, off: 60 }, { at: 0.4, t: 'mark', id: 'moskus', side: 1, off: 140 }],
    },
    trondheim: {
      name: 'TRONDHEIM', from: 'ULSBERG', to: 'TRONDHEIM', road: 'E6', km: 100, temp: -6, len: 5200, time: 96,
      sky: 'cityT', snow: 0.45, wind: 0.15, traffic: 0.85, finish: true,
      seq: [[0, 'farmland'], [0.18, 'town'], [0.24, 'river'], [0.42, 'motorway2'], [0.62, 'suburb'], [0.84, 'cityT'], [0.94, 'street']],
      places: [[0, 'BERKÅK'], [0.22, 'STØREN'], [0.45, 'MELHUS'], [0.62, 'HEIMDAL'], [0.8, 'TRONDHEIM'], [0.94, 'VINTERVEGEN']],
      feats: [
        { at: 0.5, t: 'tunnel', len: 340 }, { at: 0.8, t: 'mark', id: 'tyholt', side: 1, off: 520 },
        { at: 0.82, t: 'mark', id: 'nidaros', side: -1, off: 190 }, { at: 0.7, t: 'tunnel', len: 220 },
      ],
    },
  };
  // a few biome variants by name
  G.BIOMES.farmland2 = Object.assign({}, G.BIOMES.farmland, { lanes: 3, divided: true, oncoming: false, surf: 'wet', mark: 'motorway', rails: true, curve: 1 / 1000 });
  G.BIOMES.town2 = Object.assign({}, G.BIOMES.town, { lanes: 2, divided: true, oncoming: false, mark: 'motorway', rails: true, curve: 1 / 700 });
  G.BIOMES.motorway2 = Object.assign({}, G.BIOMES.motorway, { lanes: 2 });
  G.BIOMES.cityT = Object.assign({}, G.BIOMES.city, { lanes: 2, lampCol: 'warm', extra: { block: 0.45, house: 0.2, sign: 0.04, billboard: 0.03 } });

  G.ROUTES = [
    { id: 'e6', name: 'E6 · GUDBRANDSDALEN', short: 'E6', legs: ['oslo', 'mjosa', 'gudbrandsdal', 'dovre', 'trondheim'],
      via: 'HAMAR · LILLEHAMMER · DOVREFJELL' },
    { id: 'rv3', name: 'RV3 · ØSTERDALEN', short: 'RV3', legs: ['oslo', 'glomma', 'osterdal', 'kvikne', 'trondheim'],
      via: 'ELVERUM · TYNSET · KVIKNE' },
  ];
  G.LEG_ORDER = ['oslo', 'mjosa', 'gudbrandsdal', 'dovre', 'glomma', 'osterdal', 'kvikne', 'trondheim'];
  // the evening clock: the trip starts at 17:05 on Christmas Eve; the clock reaches midnight exactly when the
  // last second of all the time you could have had runs out, so getting home = getting home before midnight
  G.CLOCK_START = 17 * 60 + 5;

  // ---------------- radio ----------------
  G.STATIONS = [
    { id: 'fjell', name: 'FJELL FM', freq: '89,7', song: 'FJELLOVERGANG', mood: KAL.t('Kjøremusikk med sol i sinnet', 'Driving music with sunshine in mind') },
    { id: 'stjerne', name: 'STJERNE 104', freq: '104,2', song: 'SNØ PÅ PANSERET', mood: KAL.t('Koselig julemiks', 'A cosy Christmas mix') },
    { id: 'morketid', name: 'MØRKETID', freq: '98,4', song: 'NATTMIL', mood: KAL.t('Synth for lange netter', 'Synth for long nights') },
    { id: 'off', name: KAL.t('RADIO AV', 'RADIO OFF'), freq: '—', song: KAL.t('BARE MOTOR', 'ENGINE ONLY'), mood: KAL.t('For deg som vil høre seks sylindre', 'Just you and six cylinders') },
  ];
})();
