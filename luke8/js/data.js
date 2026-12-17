'use strict';
/* DATA — the defenders, the creatures of the night and the difficulty levels. Pure data, also used in node.
   Units: tiles (the map is 24 x 15 tiles), seconds, hit points. `range` is how far a defender reaches, `light` how
   far its own light shines: a defender only sees creatures that stand in some light (its own, a lantern's, a window's,
   the hero's lantern, a firework's flash, the moon or the dawn). Damage kinds: snow, steel, fire, sound, boom, sun. */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const G = (root.G = root.G || {});
  const say = (no, en) => (root.KAL && root.KAL.en ? en : no);

  // ---------- defenders: three levels each (level 3 has its own name) ----------
  // cost: what this level costs (level 1 = building it). air: can hit flying creatures. kind: damage kind.
  G.TOWERS = {
    lantern: {
      key: '1', col: '#ffd27a', air: false,
      name: () => say('LYKT', 'LANTERN'),
      info: () => say('Lyser opp rundt seg, så nissene ser hva som kommer. Gjør ingen skade selv.', 'Lights up the ground around it so the nisses can see what is coming. Does no harm itself.'),
      lv: [
        { cost: 25, light: 2.6 },
        { cost: 25, light: 3.3 },
        { cost: 60, light: 3.9, sun: 7, nosnuff: true, title: () => say('SOLLYKT', 'SUN LANTERN'), more: () => say('Brenner troll og drauger i lyset, og kan ikke blåses ut.', 'Burns trolls and draugs in its light, and cannot be blown out.') },
      ],
    },
    snow: {
      key: '2', col: '#cfe8ff', air: true, kind: 'snow',
      name: () => say('SNØBALLNISSE', 'SNOWBALL NISSE'),
      info: () => say('Kaster snøballer raskt, også på det som flyr. Trolla bryr seg lite om snø.', 'Throws snowballs fast, also at things that fly. Trolls hardly mind snow.'),
      lv: [
        { cost: 50, range: 2.8, light: 1.5, rate: 1.4, dmg: 11 },
        { cost: 55, range: 3.0, light: 1.6, rate: 1.6, dmg: 15 },
        { cost: 110, range: 3.3, light: 1.7, rate: 1.9, dmg: 24, twin: true, title: () => say('TVILLINGNISSER', 'TWIN NISSES'), more: () => say('To nisser kaster på to ulike mål.', 'Two nisses throw at two different targets.') },
      ],
    },
    pot: {
      key: '3', col: '#f3e3b0', air: false, kind: 'none',
      name: () => say('GRØTGRYTE', 'PORRIDGE POT'),
      info: () => say('Ingen vette går forbi varm grøt: alle i nærheten stopper for å spise og går saktere.', 'No creature can walk past warm porridge: everything nearby stops to eat and slows down.'),
      lv: [
        { cost: 60, range: 1.7, light: 1.2, slow: 0.4 },
        { cost: 50, range: 2.0, light: 1.3, slow: 0.55 },
        { cost: 100, range: 2.3, light: 1.4, slow: 0.65, almond: 0.5, title: () => say('MANDELGRØT', 'ALMOND PORRIDGE'), more: () => say('Vetter som tas mens de spiser gir halvparten mer grøt.', 'Creatures caught while eating give half as much porridge again.') },
      ],
    },
    smithy: {
      key: '4', col: '#ff9a52', air: false, kind: 'steel',
      name: () => say('HESTESKOSMIE', 'HORSESHOE SMITHY'),
      info: () => say('Kaster tunge hestesko av stål. Stål er det trolla frykter mest.', 'Throws heavy steel horseshoes. Steel is what trolls fear the most.'),
      lv: [
        { cost: 100, range: 2.4, light: 1.7, rate: 0.62, dmg: 55 },
        { cost: 85, range: 2.6, light: 1.8, rate: 0.66, dmg: 90 },
        { cost: 170, range: 2.8, light: 2.0, rate: 0.7, dmg: 150, bounce: 0.5, title: () => say('JERNSMIA', 'IRON FORGE'), more: () => say('Hesteskoen spretter videre til et mål til.', 'The horseshoe bounces on to one more target.') },
      ],
    },
    bell: {
      key: '5', col: '#ffe9a8', air: false, kind: 'sound',
      name: () => say('KLOKKETÅRN', 'BELL TOWER'),
      info: () => say('Kimer med jevne mellomrom: alt rundt blir stående lamslått en stund. Trolla tåler kirkeklokker aller dårligst.', 'Rings now and then: everything around stands stunned for a while. Trolls can stand church bells least of all.'),
      lv: [
        { cost: 120, range: 2.0, light: 1.0, every: 4.0, stun: 1.0, dmg: 14 },
        { cost: 100, range: 2.2, light: 1.1, every: 3.3, stun: 1.3, dmg: 24 },
        { cost: 190, range: 2.6, light: 1.3, every: 3.0, stun: 1.5, dmg: 36, push: 0.7, title: () => say('DOMKLOKKA', 'CATHEDRAL BELL'), more: () => say('Klangen skyver vettene et stykke tilbake.', 'The peal pushes the creatures some way back.') },
      ],
    },
    fire: {
      key: '6', col: '#ff7a3a', air: false, kind: 'fire',
      name: () => say('BÅLPANNE', 'FIRE BASKET'),
      info: () => say('Brenner alt som kommer nær, og lyser opp et stort stykke.', 'Burns everything that comes close, and lights up a large area.'),
      lv: [
        { cost: 80, range: 1.6, light: 2.9, dps: 16 },
        { cost: 70, range: 1.7, light: 3.3, dps: 26 },
        { cost: 140, range: 1.9, light: 3.8, dps: 38, burn: 2, title: () => say('JONSOKBÅL', 'MIDSUMMER FIRE'), more: () => say('Gnistene brenner videre en stund etter at vetten har gått forbi.', 'The sparks keep burning for a while after the creature has passed.') },
      ],
    },
    rocket: {
      key: '7', col: '#ff6ad5', air: true, kind: 'boom', airFirst: true,
      name: () => say('RAKETTRAMPE', 'ROCKET RAMP'),
      info: () => say('Langt nyttårsskyts som smeller i et område og lyser opp der det smeller. Tar helst det som flyr.', 'Long-range New Year rockets that burst over an area and light it up. Prefers things that fly.'),
      lv: [
        { cost: 110, range: 4.2, light: 1.1, rate: 0.5, dmg: 40, splash: 0.9 },
        { cost: 90, range: 4.5, light: 1.2, rate: 0.55, dmg: 64, splash: 1.05 },
        { cost: 180, range: 4.8, light: 1.3, rate: 0.6, dmg: 72, splash: 1.15, volley: 3, title: () => say('NYTTÅRSAFTEN', "NEW YEAR'S EVE"), more: () => say('Tre raketter i hver salve.', 'Three rockets in every volley.') },
      ],
    },
  };
  G.TOWER_ORDER = ['lantern', 'snow', 'pot', 'smithy', 'bell', 'fire', 'rocket'];
  // the night a defender is first offered (the long night and playing together offer all of them)
  G.UNLOCK = { snow: 1, pot: 1, lantern: 2, smithy: 3, bell: 3, fire: 4, rocket: 5 };
  G.towersFor = (n) => G.TOWER_ORDER.filter((t) => G.UNLOCK[t] <= n);
  G.SELL = 0.7;   // share of what a defender cost that comes back when it is taken down during the night

  // ---------- creatures of the night ----------
  // hp at night 1 on NORMAL; speed tiles/s; steal = cookies taken at the storehouse; gold = porridge when caught.
  // res: damage multipliers by kind. dark: what it does in the dark. Size in tiles (drawing and the hero's reach).
  G.FOES = {
    tusse: { hp: 34, speed: 1.0, steal: 1, gold: 4, size: 0.34, name: () => say('TUSSE', 'TUSSE'), info: () => say('Små og mange. Kommer i flokk.', 'Small and many. They come in crowds.') },
    bukk: { hp: 46, speed: 1.75, steal: 1, gold: 6, size: 0.4, noslow: true, name: () => say('JULEBUKK', 'YULE GOAT'), info: () => say('Rask, og hopper over grøten uten å stoppe.', 'Fast, and leaps over the porridge without stopping.') },
    troll: { hp: 230, speed: 0.55, steal: 3, gold: 15, size: 0.62, res: { snow: 0.35, steel: 2, sun: 2.5 }, regen: 4, shy: 0.3, stun: 1.5, stone: true, name: () => say('TROLL', 'TROLL'), info: () => say('Tung og seig. Gror igjen i mørket, går tregt i lyset, tåler lite stål og kirkeklokker.', 'Heavy and tough. Heals in the dark, walks slowly in the light, and cannot stand steel or church bells.') },
    hulder: { hp: 95, speed: 0.9, steal: 2, gold: 10, size: 0.44, hidden: true, snuff: { every: 5, reach: 1.6, time: 6 }, name: () => say('HULDER', 'HULDER'), info: () => say('Usynlig i mørket, og blåser ut lyktene hun går forbi.', 'Invisible in the dark, and blows out the lanterns she walks past.') },
    nokk: { hp: 62, speed: 1.05, steal: 2, gold: 11, size: 0.42, water: true, noslow: true, res: { fire: 0.5 }, name: () => say('NØKK', 'NIX'), info: () => say('Svømmer opp elva under isen. Grøt og ild biter dårlig på den.', 'Swims up the river under the ice. Porridge and fire do little to it.') },
    draug: { hp: 170, speed: 0.68, steal: 3, gold: 16, size: 0.52, res: { fire: 0.5, sun: 2 }, chill: { reach: 1.3, k: 0.6 }, name: () => say('DRAUG', 'DRAUG'), info: () => say('Kommer opp fra fjorden. Den våte kulda rundt den får nissene til å kaste saktere.', 'Rises from the fjord. The wet cold around it makes the nisses throw slower.') },
    rider: { hp: 54, speed: 1.4, steal: 2, gold: 8, size: 0.48, fly: true, glow: true, name: () => say('OSKOREI', 'WILD RIDER'), info: () => say('Rir gjennom lufta rett mot stabburet. Bare snøballer og raketter når opp.', 'Rides through the air straight for the storehouse. Only snowballs and rockets reach that high.') },
    // bosses
    giant: { hp: 1800, speed: 0.4, steal: 10, gold: 150, size: 1.05, boss: true, res: { snow: 0.5, steel: 2, sun: 2 }, regen: 6, shy: 0.25, stun: 0.6, heads: 3, stone: true, name: () => say('TREHODET TROLL', 'THREE-HEADED TROLL'), info: () => say('Når et hode faller, blir det sintere og går fortere.', 'When a head falls, it gets angrier and walks faster.') },
    lussi: { hp: 3000, speed: 0.55, steal: 10, gold: 400, size: 1.0, boss: true, fly: true, glow: true, summon: { every: 7, kind: 'rider', n: 2 }, stun: 0.5, name: () => say('LUSSI', 'LUSSI'), info: () => say('Rir foran oskoreia på den mørkeste natta, og kaller på nye ryttere.', 'Leads the wild ride on the darkest night, and calls up new riders.') },
  };

  // ---------- the nisse (one per player) ----------
  G.HERO = { hp: 220, regen: 8, speed: 1.7, range: 1.7, rate: 1.5, dmg: 15, light: 2.3, respawn: 12, xp: [0, 60, 160, 320, 560], lvHp: 40, lvDmg: 5, reach: 0.55 };
  // the two powers every player has: the bell over the whole map, and a sunbeam on one spot
  G.POWERS = {
    bell: { cd: 50, stun: 2.0, name: () => say('KIMING', 'PEAL') },
    sun: { cd: 70, radius: 1.8, dmg: 130, light: 6, name: () => say('MORGENGRY', 'DAYBREAK') },
  };

  // ---------- difficulty ----------
  G.LEVELS = [
    { id: 'easy', name: () => say('LETT', 'EASY'), hp: 0.72, cookies: 30, gold: 1.25 },
    { id: 'normal', name: () => say('NORMAL', 'NORMAL'), hp: 1, cookies: 20, gold: 1 },
    { id: 'hard', name: () => say('VANSKELIG', 'HARD'), hp: 1.32, cookies: 12, gold: 0.9 },
  ];
})();
