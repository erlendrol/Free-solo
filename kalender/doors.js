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
 *   en        engelsk: { title, subtitle, thumb } (title = spillets engelske navn, som spillet selv også bruker;
 *             thumb = eget bilde når det norske har navnet på seg, laget med kalender/tools/cdp_shot.js)
 *   net       true = luka har flerspill på nett (hver på sin enhet); kortet får et PÅ NETT-merke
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
    en: { title: 'NORTHERN LIGHTS', subtitle: 'Christmas pinball under the aurora' },
    color: '#2456b0',
    thumb: 'kalender/img/luke2.webp',
  },
  {
    n: 3,
    status: 'open',
    href: 'luke3/',
    title: 'KJELKENATT',
    subtitle: 'Kjelketur fra Gråkallen ned til byen',
    en: { title: 'SLED NIGHT', subtitle: 'Sledging from Gråkallen down to town' },
    net: true,
    color: '#1f6e4b',
    thumb: 'kalender/img/luke3.webp',
  },
  {
    n: 4,
    status: 'open',
    href: 'luke4/',
    title: 'HEIMOVER',
    subtitle: 'Julaftenskjøring fra Oslo til Trondheim',
    en: { title: 'HOMEWARD', subtitle: 'Christmas Eve drive from Oslo to Trondheim', thumb: 'kalender/img/luke4-en.webp' },
    net: true,
    color: '#7a2a1c',
    thumb: 'kalender/img/luke4.webp',
  },
  {
    n: 5,
    status: 'open',
    href: 'luke5/',
    title: 'FROSTLEKENE',
    subtitle: 'Skihopp, skiskyting og curling',
    en: { title: 'FROST GAMES', subtitle: 'Ski jumping, biathlon and curling', thumb: 'kalender/img/luke5-en.webp' },
    color: '#a8761a',
    thumb: 'kalender/img/luke5.webp',
  },
  {
    n: 6,
    status: 'open',
    href: 'luke6/',
    title: 'NATTFRAKT',
    subtitle: 'Rakettsleden over Trondheim',
    en: { title: 'NIGHT FREIGHT', subtitle: 'The rocket sleigh over Trondheim', thumb: 'kalender/img/luke6-en.webp' },
    net: true,
    color: '#23407e',
    thumb: 'kalender/img/luke6.webp',
  },
  {
    n: 7,
    status: 'open',
    href: 'luke7/',
    title: 'SNØBALLKRIGEN',
    subtitle: 'Snøballkrig over Trondheim',
    en: { title: 'SNOWBALL WAR', subtitle: 'A snowball war over Trondheim', thumb: 'kalender/img/luke7-en.webp' },
    net: true,
    color: '#1f7480',
    thumb: 'kalender/img/luke7.webp',
  },
  {
    n: 8,
    status: 'open',
    href: 'luke8/',
    title: 'TROLLVAKTA',
    subtitle: 'Vokt julekakene til sola står opp',
    en: { title: 'TROLL WATCH', subtitle: 'Guard the Christmas cookies until sunrise', thumb: 'kalender/img/luke8-en.webp' },
    net: true,
    color: '#4b3a8e',
    thumb: 'kalender/img/luke8.webp',
  },
];
