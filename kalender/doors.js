/* Lukene i adventskalenderen — én linje per luke, i nummerrekkefølge.
 *
 *   n         lukenummer (1–24)
 *   status    'open'   = luka kan åpnes (første gang svinger døra opp, deretter lenker den rett til spillet)
 *             'closed' = «Kommer snart»: viser bare nummeret, kan ikke trykkes på
 *   href      mappa til spillet, relativt til roten (f.eks. 'fotball/')
 *   title     spillets navn
 *   subtitle  én linje om spillet
 *   color     dørens farge (hex)
 *   thumb     lite bilde (ca. 560×420, webp/png) i kalender/img/
 *   en        engelsk tekst: { subtitle } (tittelen er spillets navn og står på begge språk)
 *
 * Åpne en ny luke: fyll inn href, title, subtitle og thumb og sett status: 'open'
 * (bump så ?v= i index.html og CACHE i sw.js). Lukkede luker skal bare ha n, color og status —
 * alt i denne fila er offentlig, så ingen hint før luka åpnes.
 */
window.KALENDER_DOORS = [
  {
    n: 1,
    status: 'open',
    href: 'fotball/',
    title: "BOXING DAY '91",
    subtitle: 'Snøfotball i Amiga-stil fra 1991',
    en: { subtitle: 'Snow football, Amiga style, 1991' },
    color: '#b3262f',
    thumb: 'kalender/img/luke1.webp',
  },
  {
    n: 2,
    status: 'open',
    href: 'nordlys/',
    title: 'NORDLYS',
    subtitle: 'Julepinball under nordlyset',
    en: { subtitle: 'Christmas pinball under the northern lights' },
    color: '#2456b0',
    thumb: 'kalender/img/luke2.webp',
  },
  {
    n: 3,
    status: 'open',
    href: 'luke3/',
    title: 'KJELKENATT',
    subtitle: 'Kjelketur fra Gråkallen ned til byen',
    en: { subtitle: 'Sledging from Gråkallen down to town' },
    color: '#1f6e4b',
    thumb: 'kalender/img/luke3.webp',
  },
  {
    n: 4,
    status: 'open',
    href: 'luke4/',
    title: 'HEIMOVER',
    subtitle: 'Julaftenskjøring fra Oslo til Trondheim',
    en: { subtitle: 'Christmas Eve drive from Oslo to Trondheim' },
    color: '#7a2a1c',
    thumb: 'kalender/img/luke4.webp',
  },
  {
    n: 5,
    status: 'open',
    href: 'luke5/',
    title: 'FROSTLEKENE',
    subtitle: 'Skihopp, skiskyting og curling',
    en: { subtitle: 'Ski jumping, biathlon and curling' },
    color: '#a8761a',
    thumb: 'kalender/img/luke5.webp',
  },
  {
    n: 6,
    status: 'open',
    href: 'luke6/',
    title: 'NATTFRAKT',
    subtitle: 'Rakettsleden over Trondheim',
    en: { subtitle: 'The rocket sleigh over Trondheim' },
    color: '#23407e',
    thumb: 'kalender/img/luke6.webp',
  },
];
