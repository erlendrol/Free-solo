'use strict';
/* Navn og språk fra kalenderen — lik fil i kalenderen og i hver luke (`<luke>/js/lang.js`), last den før alt annet.
 *
 * Kalenderen spør ved første oppstart og lagrer i localStorage (samme opprinnelse for alle lukene):
 *   kalender_lang  JSON "no" | "en"
 *   kalender_name  JSON-streng (navnet spilleren skrev, høyst 16 tegn)
 * Ingen valgt språk: nettleserens språk (nb/nn/no → norsk, ellers engelsk; uten nettleser, f.eks. i node: norsk).
 * ?lang=no / ?lang=en i adressen overstyrer (for testing).
 *
 *   KAL.lang   'no' | 'en'
 *   KAL.en     true på engelsk
 *   KAL.t(no, en)        velg tekst etter språk
 *   KAL.name   navnet slik det ble skrevet ('' hvis ingen)
 *   KAL.NAME   navnet med store bokstaver
 *   KAL.who(no, en)      navnet, eller reserveordet når det ikke finnes et navn (f.eks. KAL.who('deg', 'you'))
 *   KAL.set(lang, name)  lagre (brukes av kalenderen)
 */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const get = (k) => {
    try { const v = root.localStorage && root.localStorage.getItem('kalender_' + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; }
  };
  const put = (k, v) => { try { root.localStorage.setItem('kalender_' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
  const guess = () => {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (!nav) return 'no';
    const ls = nav.languages && nav.languages.length ? nav.languages : [nav.language || ''];
    return ls.some((l) => /^(nb|nn|no)\b/i.test(l || '')) ? 'no' : 'en';
  };
  const clean = (s) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) : '');

  let lang = get('lang');
  const chosen = lang === 'no' || lang === 'en';
  if (!chosen) lang = guess();
  try { const q = new URLSearchParams(root.location.search).get('lang'); if (q === 'no' || q === 'en') lang = q; } catch (e) { /* ignore */ }

  const KAL = {
    chosen,
    t(no, en) { return this.lang === 'en' ? en : no; },
    who(no, en) { return this.name || this.t(no, en); },
    WHO(no, en) { return this.NAME || this.t(no, en); },
    set(l, name) {
      if (l === 'no' || l === 'en') { put('lang', l); this.chosen = true; }
      if (name != null) put('name', clean(name));
      this.load(l);
    },
    load(l) {
      this.lang = l === 'en' || l === 'no' ? l : this.lang;
      this.en = this.lang === 'en';
      this.name = clean(get('name'));
      this.NAME = this.name.toLocaleUpperCase(this.en ? 'en' : 'nb');
      try { root.document.documentElement.lang = this.en ? 'en' : 'nb'; } catch (e) { /* ignore */ }
    },
    clean,
  };
  KAL.lang = lang;
  KAL.load(lang);
  root.KAL = KAL;
})();
