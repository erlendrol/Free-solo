'use strict';
/* DATA — the four sides, the team colours and the things you can throw. Pure data; runs in node. */
(function () {
  const G = (typeof window !== 'undefined' ? window : globalThis).G;
  const say = G.say;
  // seat colours (the scarf, the name tag, the bars): the same four as in the other doors
  G.COLORS = [
    { id: 'red', no: 'RØD', en: 'RED', c: '#e8483c', d: '#8c1f18', l: '#ffb0a4' },
    { id: 'blue', no: 'BLÅ', en: 'BLUE', c: '#3d86f0', d: '#183f86', l: '#a9cbff' },
    { id: 'green', no: 'GRØNN', en: 'GREEN', c: '#3cc05e', d: '#16632c', l: '#a6efb8' },
    { id: 'gold', no: 'GULL', en: 'GOLD', c: '#f4b81c', d: '#8a5e06', l: '#ffe39a' },
  ];
  G.colorName = (i) => say(G.COLORS[i].no, G.COLORS[i].en);
  // the sides. voice: pitch of their little shouts; names: who is on the team
  G.FACTIONS = {
    nisse: { no: 'NISSENE', en: 'THE ELVES', one: ['NISSE', 'ELF'], voice: 1.0, from: ['fra Bakklandet', 'from Bakklandet'],
      names: ['TUFTE', 'FJØSKAR', 'SKJEGGEN', 'TOMTE', 'LILLEFOT', 'GRAUTEN', 'PUSLE', 'HASSE'] },
    troll: { no: 'TROLLA', en: 'THE TROLLS', one: ['TROLL', 'TROLL'], voice: 0.58, from: ['fra Gråkallen', 'from Gråkallen'],
      names: ['KNURR', 'TUSSE', 'BRUMLE', 'RAGG', 'DUNDER', 'HUMLE', 'SKRAMLE', 'RUNK'] },
    snomann: { no: 'SNØMENNENE', en: 'THE SNOWMEN', one: ['SNØMANN', 'SNOWMAN'], voice: 0.8, from: ['fra Munkholmen', 'from Munkholmen'],
      names: ['FNUGG', 'KULA', 'PUDDER', 'SKAVL', 'RIM', 'SLAPS', 'KLAKK', 'ISKALD'] },
    pepper: { no: 'PEPPERKAKENE', en: 'THE GINGERBREADS', one: ['PEPPERKAKE', 'GINGERBREAD'], voice: 1.38, from: ['fra bakeriet', 'from the bakery'],
      names: ['KANEL', 'INGEFÆR', 'NELLIK', 'SIRUP', 'GLASUR', 'MANDEL', 'MUSKAT', 'ANIS'] },
    // the practice targets on the training ground
    dummy: { no: 'BLINKENE', en: 'THE TARGETS', one: ['BLINK', 'TARGET'], voice: 0.9, from: ['', ''], names: ['BLINK'] },
  };
  G.FACTION_IDS = ['nisse', 'troll', 'snomann', 'pepper'];
  G.factionName = (f) => say(G.FACTIONS[f].no, G.FACTIONS[f].en);

  // physics constants (world units = terrain cells, seconds)
  G.GRAV = 400;
  G.DT = 1 / 120;
  G.CHW = 6;     // half width of a character
  G.CHH = 26;    // height of a character
  G.WALK = 44;   // walking speed

  // the arsenal. speed = launch speed at full power; wind = how much the wind takes it; boom = crater radius,
  // damage at the centre, knockback speed. ammo -1 = endless (the defaults of a free battle)
  G.WEAPONS = [
    { id: 'snowball', no: 'SNØBALL', en: 'SNOWBALL', ammo: -1, speed: 600, wind: 1, r: 3,
      boom: { r: 17, dmg: 32, kb: 250 },
      tip: ['Alltid med. Vinden tar den.', 'Always there. The wind takes it.'] },
    { id: 'iceball', no: 'ISKULE', en: 'ICEBALL', ammo: 3, speed: 640, wind: 0.35, r: 3, drill: 30,
      boom: { r: 13, dmg: 44, kb: 220 },
      tip: ['Tung, bryr seg lite om vinden, borer seg gjennom snø.', 'Heavy, ignores most wind, drills through snow.'] },
    { id: 'cone', no: 'KONGLE', en: 'PINE CONE', ammo: 3, speed: 520, wind: 0.8, r: 4, bounce: 0.48, fuse: 3,
      boom: { r: 24, dmg: 42, kb: 320 },
      tip: ['Spretter rundt og smeller etter tre sekunder.', 'Bounces around and goes off after three seconds.'] },
    { id: 'rocket', no: 'RAKETT', en: 'ROCKET', ammo: 2, speed: 300, wind: 0.5, r: 3, thrust: 1050, burn: 1.05,
      boom: { r: 30, dmg: 50, kb: 360 },
      tip: ['Fyrverkeri! Flyr rett fram og smeller hardt.', 'Fireworks! Flies straight and hits hard.'] },
    { id: 'bauble', no: 'JULEKULE', en: 'BAUBLE', ammo: 1, speed: 560, wind: 1, r: 4, cluster: 6,
      boom: { r: 11, dmg: 14, kb: 160 }, shard: { r: 13, dmg: 18, kb: 170 },
      tip: ['Knuses og sprer glasskår rundt seg.', 'Shatters and scatters glass all around.'] },
    { id: 'avalanche', no: 'LAVINE', en: 'AVALANCHE', ammo: 1, speed: 480, wind: 0.4, r: 6, roll: true,
      boom: { r: 10, dmg: 14, kb: 160 },
      tip: ['Ruller nedover, vokser, og begraver alt i snø.', 'Rolls downhill, grows, and buries everything in snow.'] },
    { id: 'wall', no: 'SNØVEGG', en: 'SNOW WALL', ammo: 2, speed: 520, wind: 0.7, r: 4, build: true,
      tip: ['Bygger en vegg der den lander. Ly!', 'Builds a wall where it lands. Cover!'] },
    { id: 'gold', no: 'GULLBALL', en: 'GOLDEN BALL', ammo: 0, speed: 620, wind: 0.6, r: 4, secret: true,
      boom: { r: 36, dmg: 60, kb: 390 },
      tip: ['Hemmelig. Skinner som julestjerna.', 'Secret. Shines like the Christmas star.'] },
  ];
  G.WP = {};
  G.WEAPONS.forEach((w, i) => { w.i = i; G.WP[w.id] = w; });
  G.weaponName = (id) => say(G.WP[id].no, G.WP[id].en);
  // shards of a bauble are their own little projectile
  G.SHARD = { id: 'shard', speed: 0, wind: 0.6, r: 2, boom: G.WP.bauble.shard };
})();
