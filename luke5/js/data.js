'use strict';
/* Data: the four seats (colours), CPU rivals (fictional athletes from Norwegian towns), the events and the
   difficulty levels. Pure data, also loaded by the node tools. */
(function () {
  const G = (window.G = window.G || {});

  // seat i: colour of the sweater/suit, a light tint for text, a dark tint for shading
  G.SEATS = [
    { name: 'RØD', col: '#d22a3a', light: '#ff7a7a', dark: '#6e0f1c', knit: '#f4efe6' },
    { name: 'BLÅ', col: '#2464d0', light: '#86b6ff', dark: '#0e2a66', knit: '#f4efe6' },
    { name: 'GRØNN', col: '#23905a', light: '#82e2a6', dark: '#0b4228', knit: '#f4efe6' },
    { name: 'GULL', col: '#e3a417', light: '#ffd877', dark: '#6e4a06', knit: '#3a2a18' },
  ];

  // CPU rivals: first name + home town, a pennant in two colours and a small personal skill offset
  G.RIVALS = [
    { name: 'SIGRUN', town: 'RØROS', flag: ['#b8202e', '#f2f2f2'], skill: 0.02 },
    { name: 'KNUT', town: 'VOSS', flag: ['#1f3f9a', '#f2d24a'], skill: 0.0 },
    { name: 'ASLAK', town: 'ALTA', flag: ['#0f6a52', '#f2f2f2'], skill: -0.02 },
    { name: 'HILDE', town: 'GJØVIK', flag: ['#f2f2f2', '#2a5ab8'], skill: 0.01 },
    { name: 'TROND', town: 'BODØ', flag: ['#f2d24a', '#1a1a1a'], skill: -0.01 },
    { name: 'MARIT', town: 'TYNSET', flag: ['#6a1f8a', '#f2f2f2'], skill: 0.03 },
    { name: 'EIVIND', town: 'GEILO', flag: ['#d84a1a', '#f2f2f2'], skill: 0.0 },
    { name: 'RAGNHILD', town: 'MOLDE', flag: ['#1a6ab8', '#d8283a'], skill: 0.01 },
    { name: 'PER OLAV', town: 'OPPDAL', flag: ['#2a8a3a', '#f2d24a'], skill: -0.015 },
    { name: 'TONE', town: 'NARVIK', flag: ['#1a1a2a', '#f2f2f2'], skill: 0.015 },
  ];

  G.EVENTS = [
    { id: 'hopp', name: 'SKIHOPP', sub: 'Storbakken · K 110', unit: 'p', high: true, icon: 'jump' },
    { id: 'skoyter', name: 'SKØYTER 500 M', sub: 'Stadion · to og to', unit: 's', high: false, icon: 'skate' },
    { id: 'skiskyting', name: 'SKISKYTING', sub: 'Sprint · 5 skudd', unit: 's', high: false, icon: 'rifle' },
    { id: 'slalam', name: 'SLALÅM', sub: 'Lysløypa · 24 porter', unit: 's', high: false, icon: 'gate' },
  ];
  G.eventById = (id) => G.EVENTS.find((e) => e.id === id);
  G.LEVELS = ['LETT', 'MIDDELS', 'VANSKELIG'];

  // a time in seconds as Norwegian sports text: 38,42 or 1.04,30
  G.fmtTime = function (s, dec) {
    if (s == null || !isFinite(s)) return '–';
    dec = dec == null ? 2 : dec;
    const f = Math.pow(10, dec);
    let v = Math.round(s * f) / f;
    const m = Math.floor(v / 60);
    v -= m * 60;
    let txt = v.toFixed(dec).replace('.', ',');
    if (m > 0) { if (v < 10) txt = '0' + txt; txt = m + '.' + txt; }
    return txt;
  };
  G.fmtNum = (v, dec) => (v == null || !isFinite(v) ? '–' : v.toFixed(dec == null ? 1 : dec).replace('.', ','));
})();
