'use strict';
/* CAMPAIGN — the elves' winter campaign through Trondheim: the training ground first (knock the targets over in
   as few throws as you can), then eight battles against the trolls, the gingerbreads and the snowmen, harder and
   harder, two of them everyone against everyone. Stars: a win is one, two if you lost at most one fighter, three if
   you lost none (on the training ground: by the number of throws). The next battle opens with a win.
   The configs are plain data; finish() scores a battle. Runs in node too (tools/camp_test.js). */
(function () {
  const G = (typeof window !== 'undefined' ? window : globalThis).G;
  const say = G.say;
  const ME = { faction: 'nisse', color: 0, ctrl: 'human' };
  const cpu = (faction, color, level, extra) => Object.assign({ faction, color, ctrl: 'cpu', level }, extra || {});
  const LIST = [
    { id: 'ovelse', name: ['ØVINGSBANEN', 'THE TRAINING GROUND'], theme: 'torvet', seed: 707,
      desc: ['Velt alle blinkene. Jo færre kast, jo flere stjerner.', 'Knock over every target. The fewer throws, the more stars.'],
      teams: [Object.assign({}, ME, { per: 2 }), { faction: 'dummy', color: 3, ctrl: 'none', per: 5 }],
      opts: { turnTime: 0, crates: false, sudden: 0, wind: 0.5 }, ammo: { iceball: 2, cone: 2, rocket: 1, bauble: 1, avalanche: 1, wall: 1 }, practice: [6, 9] },
    { id: 'festning', name: ['FESTNINGEN', 'THE FORTRESS'], theme: 'festning', seed: 1101,
      desc: ['Trolla har tatt festningen. Kast dem ned fra murene!', 'The trolls have taken the fortress. Knock them off the walls!'],
      teams: [ME, cpu('troll', 1, 0)] },
    { id: 'bakklandet', name: ['BAKKLANDET', 'BAKKLANDET'], theme: 'bakklandet', seed: 1202,
      desc: ['Pepperkakene holder brua. Det blåser fra fjorden.', 'The gingerbreads hold the bridge. The wind blows in from the fjord.'],
      teams: [ME, cpu('pepper', 3, 0)], opts: { wind: 1.3 } },
    { id: 'munkholmen', name: ['MUNKHOLMEN', 'MUNKHOLMEN'], theme: 'munkholmen', seed: 1303,
      desc: ['Snømennene bor på øya. Vann på alle kanter.', 'The snowmen live on the island. Water on every side.'],
      teams: [ME, cpu('snomann', 1, 1)] },
    { id: 'torvet', name: ['TORVET', 'THE SQUARE'], theme: 'torvet', seed: 1404,
      desc: ['Trolla og pepperkakene vil ha juletreet. Alle mot alle.', 'The trolls and the gingerbreads want the Christmas tree. Everyone against everyone.'],
      teams: [ME, cpu('troll', 1, 1), cpu('pepper', 3, 0)] },
    { id: 'graakallen', name: ['GRÅKALLEN', 'GRÅKALLEN'], theme: 'graakallen', seed: 1505,
      desc: ['Fire snømenn i fjellet. Pass deg for lavinene.', 'Four snowmen up the mountain. Watch out for avalanches.'],
      teams: [ME, cpu('snomann', 1, 1, { per: 4, ammo: { avalanche: 2 } })] },
    { id: 'festning2', name: ['STORMEN PÅ FESTNINGEN', 'STORMING THE FORTRESS'], theme: 'festning', seed: 1606,
      desc: ['Pepperkakene er tilbake, og nå sikter de godt.', 'The gingerbreads are back, and now they aim well.'],
      teams: [ME, cpu('pepper', 3, 2)] },
    { id: 'munkholmen2', name: ['SLAGET OM ØYA', 'THE BATTLE OF THE ISLAND'], theme: 'munkholmen', seed: 1707,
      desc: ['Alle fire sidene på én øy. Bare én går derfra.', 'All four sides on one island. Only one leaves.'],
      teams: [ME, cpu('troll', 1, 1), cpu('snomann', 2, 1), cpu('pepper', 3, 2)] },
    { id: 'kongen', name: ['KONGEN AV GRÅKALLEN', 'KING OF THE MOUNTAIN'], theme: 'graakallen', seed: 1808,
      desc: ['Fire troll på toppen, og snøstormen kommer tidlig.', 'Four trolls on the summit, and the blizzard comes early.'],
      teams: [ME, cpu('troll', 1, 2, { per: 4 })], opts: { sudden: 5 } },
  ];

  const store = () => (G.store ? G.store : { get: (k, d) => d, set() {} });
  const CAMP = (G.CAMP = {
    list: LIST,
    progress() { const p = store().get('camp', null); return p && Array.isArray(p.stars) ? p : { stars: [] }; },
    stars(i) { return this.progress().stars[i] || 0; },
    total() { return this.progress().stars.reduce((a, b) => a + (b || 0), 0); },
    unlocked(i) { return i === 0 || this.stars(i - 1) > 0 || (store().get('unlockAll', false)); },
    cfg(i) {
      const d = LIST[i];
      const gold = store().get('gold', false);
      const teams = d.teams.map((t) => {
        const tc = Object.assign({}, t);
        if (tc.ctrl === 'human') { tc.ammo = Object.assign({}, d.ammo || {}, gold ? { gold: 1 } : {}); }
        return tc;
      });
      return Object.assign({ theme: d.theme, seed: d.seed, teams, per: 3, hp: 100, turnTime: 45, crates: true, sudden: 12, wind: 1 }, d.opts || {});
    },
    // a battle is over: how did it go? Saves the best result.
    finish(i, b) {
      const d = LIST[i], me = b.teams.find((t) => t.ctrl === 'human');
      const won = !!me && b.winner === me.i;
      let stars = 0, note = '';
      if (won) {
        if (d.practice) {
          const n = me.stats.throws;
          stars = n <= d.practice[0] ? 3 : n <= d.practice[1] ? 2 : 1;
          note = say(`${n} kast. Tre stjerner: ${d.practice[0]} eller færre.`, `${n} throws. Three stars: ${d.practice[0]} or fewer.`);
        } else {
          const lost = me.chars.filter((c) => c.dead).length;
          stars = lost === 0 ? 3 : lost <= 1 ? 2 : 1;
          note = lost === 0 ? say('Ingen av dine falt!', 'None of yours went down!') : say(`Du mistet ${lost}. Tre stjerner: ingen.`, `You lost ${lost}. Three stars: none.`);
        }
      } else note = say('Prøv igjen: alle gode ting er tre.', 'Try again: third time lucky.');
      const p = this.progress();
      const best = Math.max(p.stars[i] || 0, stars);
      p.stars[i] = best;
      store().set('camp', p);
      const next = i + 1 < LIST.length ? i + 1 : null;
      return { won, stars, best, next, note };
    },
  });
})();
