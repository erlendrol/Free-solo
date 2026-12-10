'use strict';
/* Teams (First Division 1991/92), kits, names, adverts */
(function () {
  const G = window.G;

  // pattern: plain | stripes | hoops | sleeves | halves | trim
  const K = (shirt, shirt2, pattern, shorts, socks) => ({ shirt, shirt2: shirt2 || shirt, pattern: pattern || 'plain', shorts, socks });

  G.TEAMS = [
    { id: 'ARS', name: 'ARSENAL', kit: K('#d4202a', '#ffffff', 'sleeves', '#ffffff', '#d4202a'), rating: 5 },
    { id: 'AVL', name: 'ASTON VILLA', kit: K('#7a1638', '#9ccbee', 'sleeves', '#ffffff', '#9ccbee'), rating: 4 },
    { id: 'CHE', name: 'CHELSEA', kit: K('#1f4fb3', null, 'plain', '#1f4fb3', '#ffffff'), rating: 3 },
    { id: 'COV', name: 'COVENTRY CITY', kit: K('#6cb9e8', '#ffffff', 'trim', '#6cb9e8', '#6cb9e8'), rating: 3 },
    { id: 'CRY', name: 'CRYSTAL PALACE', kit: K('#d4202a', '#1f3fa0', 'stripes', '#d4202a', '#d4202a'), rating: 3 },
    { id: 'EVE', name: 'EVERTON', kit: K('#1f3fa0', null, 'plain', '#ffffff', '#1f3fa0'), rating: 3 },
    { id: 'LEE', name: 'LEEDS UNITED', kit: K('#f4f4f4', '#f4d21b', 'trim', '#f4f4f4', '#f4f4f4'), rating: 5 },
    { id: 'LIV', name: 'LIVERPOOL', kit: K('#c8102e', null, 'plain', '#c8102e', '#c8102e'), rating: 4 },
    { id: 'LUT', name: 'LUTON TOWN', kit: K('#f4f4f4', '#f07d1a', 'trim', '#14275e', '#f4f4f4'), rating: 2 },
    { id: 'MCI', name: 'MAN CITY', kit: K('#7cc0ea', null, 'plain', '#ffffff', '#7cc0ea'), rating: 4 },
    { id: 'MUN', name: 'MAN UNITED', kit: K('#d7191c', null, 'plain', '#ffffff', '#151515'), rating: 5 },
    { id: 'NOR', name: 'NORWICH CITY', kit: K('#f6d51e', '#1c7a32', 'trim', '#1c7a32', '#f6d51e'), rating: 3 },
    { id: 'NFO', name: 'NOTTM FOREST', kit: K('#d0102c', null, 'plain', '#ffffff', '#d0102c'), rating: 4 },
    { id: 'NCO', name: 'NOTTS COUNTY', kit: K('#151515', '#ffffff', 'stripes', '#151515', '#151515'), rating: 2 },
    { id: 'OLD', name: 'OLDHAM', kit: K('#1f4fb3', '#ffffff', 'trim', '#1f4fb3', '#1f4fb3'), rating: 3 },
    { id: 'QPR', name: 'Q.P.R.', kit: K('#1f4fb3', '#ffffff', 'hoops', '#ffffff', '#ffffff'), rating: 3 },
    { id: 'SHU', name: 'SHEFF UNITED', kit: K('#e0101e', '#ffffff', 'stripes', '#151515', '#151515'), rating: 3 },
    { id: 'SHW', name: 'SHEFF WEDNESDAY', kit: K('#1f4fb3', '#ffffff', 'stripes', '#151515', '#1f4fb3'), rating: 4 },
    { id: 'SOU', name: 'SOUTHAMPTON', kit: K('#e0101e', '#ffffff', 'stripes', '#151515', '#ffffff'), rating: 3 },
    { id: 'TOT', name: 'TOTTENHAM', kit: K('#f4f4f4', null, 'plain', '#14275e', '#f4f4f4'), rating: 4 },
    { id: 'WHU', name: 'WEST HAM', kit: K('#7a1638', '#9ccbee', 'sleeves', '#ffffff', '#ffffff'), rating: 3 },
    { id: 'WIM', name: 'WIMBLEDON', kit: K('#1a3d9a', '#f6d51e', 'trim', '#1a3d9a', '#1a3d9a'), rating: 3 },
  ];

  G.AWAY_KITS = [
    K('#f6d51e', '#1f3fa0', 'trim', '#1f3fa0', '#f6d51e'),
    K('#f4f4f4', '#151515', 'trim', '#151515', '#f4f4f4'),
    K('#151515', '#f6d51e', 'trim', '#151515', '#151515'),
    K('#1c7a32', '#ffffff', 'trim', '#ffffff', '#1c7a32'),
    K('#e0101e', '#151515', 'trim', '#151515', '#e0101e'),
    K('#14275e', '#ffffff', 'trim', '#14275e', '#14275e'),
    K('#f07d1a', '#151515', 'trim', '#151515', '#f07d1a'),
  ];

  G.KEEPER_KITS = [
    K('#2c9a46', '#151515', 'trim', '#151515', '#2c9a46'),
    K('#8a8a92', '#151515', 'trim', '#151515', '#8a8a92'),
    K('#e6c51a', '#151515', 'trim', '#151515', '#e6c51a'),
    K('#6a2c8e', '#151515', 'trim', '#151515', '#6a2c8e'),
  ];

  /** pick kits so the two teams (and keepers) are distinguishable, also against snow */
  G.chooseKits = function (home, away) {
    const hk = home.kit;
    let ak = away.kit;
    const clash = (a, b) => G.colorDist(a.shirt, b.shirt) < 140 || (G.colorDist(a.shirt, b.shirt) < 200 && G.colorDist(a.shorts, b.shorts) < 120);
    if (clash(hk, ak)) {
      let best = null, bestD = -1;
      for (const k of G.AWAY_KITS) {
        // contrast with the home side, and with the snow
        const d = Math.min(G.colorDist(k.shirt, hk.shirt), G.colorDist(k.shirt, hk.shorts) + 60, G.colorDist(k.shirt, '#eef2f8') + 70);
        if (d > bestD) { bestD = d; best = k; }
      }
      ak = best;
    }
    const gk = (avoid) => {
      let best = null, bestD = -1;
      for (const k of G.KEEPER_KITS) {
        const d = Math.min(...avoid.map((a) => G.colorDist(k.shirt, a)));
        if (d > bestD) { bestD = d; best = k; }
      }
      return best;
    };
    const hgk = gk([hk.shirt, ak.shirt]);
    const agk = gk([hk.shirt, ak.shirt, hgk.shirt]);
    return { home: hk, away: ak, homeGK: hgk, awayGK: agk };
  };

  const SURNAMES = (
    'SMITH JONES TAYLOR BROWN WILSON JOHNSON DAVIES ROBINSON WRIGHT THOMPSON EVANS WALKER WHITE ROBERTS ' +
    'GREEN HALL WOOD JACKSON CLARKE HUGHES EDWARDS HARRIS LEWIS TURNER HILL MOORE COOPER WARD MORRIS KING ' +
    'WATSON BAKER HARRISON MORGAN YOUNG ALLEN MITCHELL JAMES ANDERSON PHILLIPS BELL PARKER BENNETT GRIFFITHS ' +
    'PRICE KELLY COLLINS MARSHALL SIMPSON ELLIS STEVENS FOSTER MURPHY REID GRAHAM DIXON WEBB BURNS SHAW ' +
    'HOLMES ROGERS PEARSON MASON FLETCHER HUNT PALMER MILLS BUTLER LLOYD KNIGHT DUNCAN CAMPBELL STEWART ' +
    'MURRAY OWEN BARKER HOLLAND CROSS DAWSON FENTON GIBBS HAWKINS LAMBERT NORRIS OSBORNE PIKE QUINN ' +
    'RANDALL SUTTON TOWNSEND VINCENT WALSH ATKINS BRIGGS CHAPMAN DOYLE FARRELL GOODWIN HAYES IRWIN'
  ).split(' ');

  /** deterministic squad names per team; the human team's no. 9 is a familiar name */
  G.squadNames = function (team, human) {
    const r = G.seeded(G.hash(team.id + '91'));
    const used = new Set();
    const names = [];
    for (let i = 0; i < 11; i++) {
      let n;
      do { n = SURNAMES[Math.floor(r() * SURNAMES.length)]; } while (used.has(n));
      used.add(n);
      names.push(n);
    }
    if (human) names[9] = 'ROLSETH';
    return names;
  };

  // pitch-side adverts (a few in-jokes)
  G.ADVERTS = [
    { text: 'FOOTMASTER 91', bg: '#14275e', fg: '#f6d51e' },
    { text: 'MØRKETID STOUT', bg: '#151515', fg: '#d9a441' },
    { text: 'JULELANDSBY', bg: '#b3141f', fg: '#ffffff' },
    { text: 'KAPITALKOMPASSET', bg: '#f4f4f4', fg: '#1c5a32' },
    { text: 'PROJECT COLDITZ', bg: '#3b3b44', fg: '#e0e0e0' },
    { text: 'BOXING DAY 91', bg: '#1c7a32', fg: '#ffffff' },
    { text: 'TRONDHEIM', bg: '#1f4fb3', fg: '#ffffff' },
    { text: 'GOD JUL', bg: '#d4202a', fg: '#f6d51e' },
    { text: 'AMIGA 500', bg: '#e8e2d0', fg: '#d4202a' },
    { text: 'VEDOVN', bg: '#5a3218', fg: '#f6c26b' },
  ];

  G.WEATHER = {
    frost: { name: 'FROST', fall: 0, cover: 0.4, refill: 0, drag: 1.0, wind: 0 },
    light: { name: 'LIGHT SNOW', fall: 70, cover: 0.74, refill: 6, drag: 1.06, wind: 5 },
    heavy: { name: 'HEAVY SNOW', fall: 170, cover: 0.97, refill: 22, drag: 1.14, wind: 10 },
    blizzard: { name: 'BLIZZARD', fall: 420, cover: 1, refill: 55, drag: 1.24, wind: 48 },
  };
  G.WEATHER_ORDER = ['frost', 'light', 'heavy', 'blizzard'];

  // AI used for CPU-v-CPU matches and for the human side's computer-controlled team-mates
  G.AI_BASE = { name: 'BASE', speed: 0.95, think: 0.22, tackle: 0.85, shoot: 0.9, keeper: 0.9, slide: 0.6, dribble: 0.9, shotRate: 1.1 };

  G.DIFFICULTY = [
    { name: 'JUNIOR', speed: 0.7, think: 0.55, tackle: 0.25, shoot: 0.45, keeper: 0.5, slide: 0.0, dribble: 0.72, shotRate: 0.45 },
    { name: 'EASY', speed: 0.8, think: 0.42, tackle: 0.4, shoot: 0.65, keeper: 0.68, slide: 0.15, dribble: 0.8, shotRate: 0.6 },
    { name: 'NORMAL', speed: 0.86, think: 0.32, tackle: 0.55, shoot: 0.78, keeper: 0.82, slide: 0.4, dribble: 0.84, shotRate: 0.75 },
    { name: 'HARD', speed: 0.95, think: 0.2, tackle: 0.85, shoot: 0.92, keeper: 0.94, slide: 0.8, dribble: 0.9, shotRate: 0.95 },
  ];
})();
