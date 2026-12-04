/**
 * Registrace zařízení (etapa 7): do aplikace se přihlásí jen zařízení, které někdo oprávněný zaregistroval
 * (při zapnutém `vyzadovat_zarizeni` v Nastaveni, podnik SKLAD). Zařízení dostane náhodný token, v listu Zarizeni je
 * jen jeho SHA-256 hash. Registrační kódy (6 znaků, 15 minut, jedno použití) jsou jen v CacheService.
 * Limit chybných PINů na zařízení (napříč účty) blokuje jen nová přihlášení na tom zařízení – přihlášení pracují dál.
 * Token zařízení, registrační kód ani PIN se nikdy nezapisují do tabulky, logu ani Log_chyb.
 */

const KLIC_CACHE_ZARIZENI = 'zarizeni_vse';
const KLIC_SPATNE_KODY = 'regkod_chyby';

/* ---------- Pomůcky ---------- */

/** Náhodné bajty (0–255) z kryptograficky náhodných UUID. */
function nahodneBajty_(pocet) {
  let bajty = [];
  while (bajty.length < pocet) {
    bajty = bajty.concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid(),
      Utilities.Charset.UTF_8).map(function (b) { return b & 0xff; }));
  }
  return bajty.slice(0, pocet);
}

/** Token zařízení: 64 hex znaků (256 bitů). */
function novyTokenZarizeni_() {
  return nahodneBajty_(32).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
}

/** Registrační kód: 6 znaků z KOD_ZNAKY (32 znaků → bez zkreslení). */
function novyRegistracniKod_() {
  return nahodneBajty_(KOD_DELKA).map(function (b) { return KOD_ZNAKY.charAt(b & 31); }).join('');
}

/** Kód tak, jak ho uživatel napsal: velká písmena, bez mezer a pomlček. */
function normalizujRegistracniKod_(kod) {
  return text_(kod).toUpperCase().replace(/[\s-]/g, '');
}

const casMs_ = function (d) { return d instanceof Date ? d.getTime() : 0; };

/** Zařízení pro klienta / správu. `sPokusy` = i chybné PINy (čas, účet) – jen pro admina. */
function zarizeniProKlienta_(r, sPokusy) {
  const ted = Date.now();
  const o = {
    id: text_(r.id),
    nazev: text_(r.nazev),
    aktivni: jeAno_(r.aktivni, true),
    registroval: text_(r.registroval),
    registrovano: r.registrovano instanceof Date ? r.registrovano.toISOString() : null,
    naposledy: r.naposledy instanceof Date ? r.naposledy.toISOString() : null,
    blokovano_do: casMs_(r.blokovano_do) > ted ? r.blokovano_do.toISOString() : null,
    chybne_piny: Number(r.chybne_piny) || 0,
    poznamka: text_(r.poznamka)
  };
  if (sPokusy) {
    o.pokusy = pokusyZarizeni_(r).map(function (p) { return { cas: new Date(p[0]).toISOString(), ucet: p[1] }; });
  }
  return o;
}

/** Chybné PINy zařízení [[čas ms, účet]] ze sloupce pokusy (poškozený JSON = žádné). */
function pokusyZarizeni_(r) {
  try {
    const p = JSON.parse(text_(r.pokusy) || '[]');
    return Array.isArray(p) ? p.filter(function (x) { return Array.isArray(x) && isFinite(x[0]); }) : [];
  } catch (e) {
    return [];
  }
}

/* ---------- Cache zařízení (list Zarizeni je malý – drží se celý pod jedním klíčem) ---------- */

/** {hash tokenu: {id, nazev, aktivni, blokovano_do (ms), naposledy (ms)}} – krátce v cache. */
function mapaZarizeni_() {
  const cache = CacheService.getScriptCache();
  try {
    const ulozena = cache.get(KLIC_CACHE_ZARIZENI);
    if (ulozena) return JSON.parse(ulozena);
  } catch (e) { /* cache je jen zrychlení */ }
  const mapa = {};
  if (SpreadsheetApp.getActive().getSheetByName('Zarizeni')) {
    nactiList_('Zarizeni').radky.forEach(function (r) {
      if (!text_(r.token_hash)) return;
      mapa[text_(r.token_hash)] = {
        id: text_(r.id), nazev: text_(r.nazev), aktivni: jeAno_(r.aktivni, true),
        blokovano_do: casMs_(r.blokovano_do), naposledy: casMs_(r.naposledy)
      };
    });
  }
  try {
    cache.put(KLIC_CACHE_ZARIZENI, JSON.stringify(mapa), CACHE_SKLADU_S);
  } catch (e) { /* cache je jen zrychlení */ }
  return mapa;
}

function vymazCacheZarizeni_() {
  try {
    CacheService.getScriptCache().remove(KLIC_CACHE_ZARIZENI);
  } catch (e) { /* nic */ }
}

/** Zařízení podle tokenu z požadavku ({…, token_hash}), nebo null. */
function najdiZarizeni_(token) {
  const t = text_(token);
  if (!/^[a-f0-9]{32,128}$/.test(t)) return null;
  const hash = sha256Hex_(t);
  const z = mapaZarizeni_()[hash];
  return z ? Object.assign({ token_hash: hash }, z) : null;
}

/** Řádek zařízení v listu podle id (čerstvě z tabulky – pro zápis pod zámkem). */
function radekZarizeni_(tabulka, id) {
  return tabulka.radky.filter(function (r) { return text_(r.id) === text_(id); })[0] || null;
}

/* ---------- Kontrola v doPost ---------- */

/**
 * Ověří zařízení požadavku podle akce (mapaAkci_): vyřazené neprojde nikdy; bez zařízení jen akce `bezZarizeni`,
 * když je vyžadování zapnuté; zablokované (limit PINů) neprojde přihlašovacími akcemi. Vrátí zařízení, nebo null.
 */
function overZarizeni_(token, akce) {
  const z = najdiZarizeni_(token);
  if (akce.bezZarizeni) return z && z.aktivni ? z : null;
  if (z && !z.aktivni) {
    throw chyba_('Toto zařízení je vyřazené. Zaregistruj ho znovu kódem od vedoucího (Správa → Zařízení).', 'ZARIZENI');
  }
  if (!z && nastaveniZarizeni_().vyzadovat) {
    throw chyba_('Zařízení není zaregistrované. Zadej registrační kód od vedoucího (Správa → Zařízení).', 'ZARIZENI');
  }
  if (z && akce.prihlasovaci && z.blokovano_do > Date.now()) {
    throw chyba_('Zařízení je dočasně zablokované (příliš mnoho chybných PINů) do ' + cas_(new Date(z.blokovano_do))
      + '. Zavolej admina.', 'ZARIZENI_BLOKOVANO');
  }
  return z;
}

/** Zapíše `naposledy` nejvýš 1× za NAPOSLEDY_INTERVAL_MS; bez čekání na zámek (zaneprázdněno = příště). */
function aktualizujNaposledy_(z) {
  if (!z || Date.now() - (z.naposledy || 0) < NAPOSLEDY_INTERVAL_MS) return;
  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(500)) return;
  try {
    const tabulka = nactiList_('Zarizeni');
    const r = radekZarizeni_(tabulka, z.id);
    if (r) upravRadek_('Zarizeni', r._radek, { naposledy: new Date() });
    vymazCacheZarizeni_();
  } catch (e) {
    console.error('Zarizeni.naposledy', e);
  } finally {
    zamek.releaseLock();
  }
}

/**
 * Chybný PIN ze zařízení (volat pod zámkem): zapíše pokus (čas, účet), spočítá chyby za poslední hodinu a při
 * překročení limitu zablokuje přihlašování na zařízení. Vrátí čas blokace (Date), nebo null.
 */
function zapocitejChybuZarizeni_(z, jmeno) {
  if (!z) return null;
  const tabulka = nactiList_('Zarizeni');
  const r = radekZarizeni_(tabulka, z.id);
  if (!r) return null;
  const ted = Date.now();
  const pokusy = pokusyZarizeni_(r).concat([[ted, text_(jmeno)]]).slice(-MAX_ZAZNAMU_POKUSU);
  const zaHodinu = pokusy.filter(function (p) { return ted - p[0] < 3600000; });
  const zmeny = { pokusy: JSON.stringify(pokusy), chybne_piny: zaHodinu.length };
  let blokace = null;
  const uzBlokovano = casMs_(r.blokovano_do) > ted;
  if (!uzBlokovano && zaHodinu.length > nastaveniZarizeni_().limit) {
    blokace = new Date(ted + BLOKACE_ZARIZENI_MIN * 60000);
    zmeny.blokovano_do = blokace;
    const ucty = zaHodinu.map(function (p) { return p[1]; }).filter(function (j, i, a) { return a.indexOf(j) === i; });
    zapisUdalost_('blokace zařízení', 'Zařízení „' + text_(r.nazev) + '“ zablokováno pro přihlášení do ' + cas_(blokace) + ' – '
      + zaHodinu.length + ' chybných PINů za hodinu (účty: ' + ucty.join(', ') + ').', text_(jmeno));
  }
  upravRadek_('Zarizeni', r._radek, zmeny);
  vymazCacheZarizeni_();
  return blokace;
}

/** Bezpečnostní událost do Log_chyb (volat pod zámkem). Nikdy PIN, token ani registrační kód. */
function zapisUdalost_(akce, text, uzivatel) {
  try {
    pridejRadky_('Log_chyb', [{ cas: new Date(), akce: akce, uzivatel: uzivatel || '', chyba: text }]);
  } catch (e) {
    console.error(akce, e);
  }
}

/* ---------- Registrace ---------- */

/** Vytvoří registrační kód pro zařízení `nazev` (kdo = kdo ho vytvořil). Vrátí {kod, nazev, platnost_do}. */
function vytvorRegistracniKod_(nazev, kdo) {
  const n = text_(nazev).replace(/\s+/g, ' ').slice(0, 60);
  if (!n) throw chyba_('Zadej název zařízení (např. Čtečka 07 nebo PC – jméno).');
  const cache = CacheService.getScriptCache();
  let kod;
  for (let i = 0; i < 5 && !kod; i++) {
    const k = novyRegistracniKod_();
    if (!cache.get(PREFIX_KODU + k)) kod = k;
  }
  if (!kod) throw chyba_('Kód se nepodařilo vytvořit, zkus to znovu.');
  const platnost = new Date(Date.now() + KOD_PLATNOST_S * 1000);
  cache.put(PREFIX_KODU + kod, JSON.stringify({ nazev: n, registroval: text_(kdo) }), KOD_PLATNOST_S);
  return { kod: kod, nazev: n, platnost_do: platnost.toISOString() };
}

/** Založí zařízení v listu (volat pod zámkem) a vrátí {token, id, nazev}. */
function zalozZarizeni_(nazev, registroval, poznamka) {
  if (!SpreadsheetApp.getActive().getSheetByName('Zarizeni')) zalozListy_();
  const token = novyTokenZarizeni_();
  const id = noveId_();
  const ted = new Date();
  pridejRadky_('Zarizeni', [{
    id: id, nazev: nazev, token_hash: sha256Hex_(token), aktivni: true, registroval: registroval, registrovano: ted,
    naposledy: ted, chybne_piny: 0, blokovano_do: '', poznamka: poznamka || '', pokusy: ''
  }]);
  vymazCacheZarizeni_();
  return { token: token, id: id, nazev: nazev };
}

/**
 * Po úspěšném přihlášení / nastavení PINu na nezaregistrovaném zařízení při vypnutém vyžadování (přechod):
 * zaregistruje zařízení automaticky – jen nová aplikace (0.6.0+), která o to požádá a token si uloží.
 * Volat pod zámkem. Vrátí {token, nazev} pro odpověď, nebo null.
 */
function automatickaRegistrace_(data, kontext, jmeno) {
  if (!data || data.registrovat_zarizeni !== true || (kontext && kontext.zarizeni)) return null;
  if (nastaveniZarizeni_().vyzadovat) return null;
  const nazev = text_(jmeno) + ' – ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'd.M.yyyy');
  const z = zalozZarizeni_(nazev, text_(jmeno), 'automaticky při přechodu');
  return { token: z.token, nazev: z.nazev };
}

/* ---------- Akce API ---------- */

/** {kod} → token zařízení (bez přihlášení i bez zařízení). Kód platí jednou; neplatné kódy se počítají (brzda). */
function akceZarizeniRegistruj_(data) {
  const kod = normalizujRegistracniKod_(data.kod);
  const cache = CacheService.getScriptCache();
  const spatne = Number(cache.get(KLIC_SPATNE_KODY)) || 0;
  if (spatne >= MAX_SPATNYCH_KODU_HODINA) {
    throw chyba_('Příliš mnoho neplatných kódů – registrace je na chvíli pozastavená. Zkus to za hodinu.', 'KOD');
  }
  return sZamkem_(function () {
    const ulozeny = kod.length === KOD_DELKA ? cache.get(PREFIX_KODU + kod) : null;
    if (!ulozeny) {
      try {
        cache.put(KLIC_SPATNE_KODY, String(spatne + 1), 3600);
      } catch (e) { /* nic */ }
      throw chyba_('Neplatný nebo prošlý kód. Kód platí 15 minut a jen jednou – požádej o nový.', 'KOD');
    }
    cache.remove(PREFIX_KODU + kod); // jen jedno použití
    const k = JSON.parse(ulozeny);
    const z = zalozZarizeni_(k.nazev, k.registroval, '');
    zapisLogSpravy_({ jmeno: k.registroval }, 'zařízení', 'zaregistrováno „' + z.nazev + '“');
    return { zarizeni: { token: z.token, nazev: z.nazev } };
  });
}

/** {nazev} → nový registrační kód (oprávnění zarizeni_registrace). */
function akceZarizeniKod_(data, uzivatel) {
  return vytvorRegistracniKod_(data.nazev, uzivatel.jmeno);
}

/**
 * Seznam zařízení (oprávnění zarizeni_registrace). Admin navíc dostane chybné PINy zařízení, upozornění na zamčené
 * účty a nastavení skladu (vyžadování, limit).
 */
function akceZarizeniSeznam_(data, uzivatel, kontext) {
  const admin = uzivatel.role === 'admin';
  const radky = SpreadsheetApp.getActive().getSheetByName('Zarizeni') ? nactiList_('Zarizeni').radky : [];
  const zarizeni = radky.filter(function (r) { return text_(r.id); }).map(function (r) { return zarizeniProKlienta_(r, admin); })
    .sort(function (a, b) { return (b.aktivni - a.aktivni) || a.nazev.localeCompare(b.nazev, 'cs'); });
  const ted = new Date();
  const zamcene = nactiList_('Uzivatele').radky.filter(function (u) {
    return text_(u.jmeno) && (Number(u.serie_zamku) >= ZAMEK_DO_RESETU || (u.zamceno_do instanceof Date && u.zamceno_do > ted));
  }).map(function (u) {
    return { jmeno: text_(u.jmeno), do_resetu: Number(u.serie_zamku) >= ZAMEK_DO_RESETU,
      zamceno_do: u.zamceno_do instanceof Date && u.zamceno_do > ted ? u.zamceno_do.toISOString() : null };
  });
  const n = nastaveniZarizeni_();
  return {
    zarizeni: zarizeni,
    toto: kontext && kontext.zarizeni ? kontext.zarizeni.id : null,
    zamcene_ucty: zamcene,
    nastaveni: { vyzadovat: n.vyzadovat, limit: n.limit },
    admin: admin
  };
}

/** Úprava zařízení (jen admin) pod zámkem: `zmena(r)` vrátí změny řádku a popis do Log_spravy. */
function upravZarizeni_(id, uzivatel, zmena) {
  return sZamkem_(function () {
    const tabulka = nactiList_('Zarizeni');
    const r = radekZarizeni_(tabulka, id);
    if (!r) throw chyba_('Zařízení neexistuje.');
    const v = zmena(r);
    upravRadek_('Zarizeni', r._radek, v.zmeny);
    Object.assign(r, v.zmeny);
    vymazCacheZarizeni_();
    zapisLogSpravy_(uzivatel, 'zařízení', v.popis);
    return zarizeniProKlienta_(r, true);
  });
}

/** {id} – zrušit blokaci po chybných PINech (jen admin). */
function akceZarizeniOdblokuj_(data, uzivatel) {
  return upravZarizeni_(data.id, uzivatel, function (r) {
    return { zmeny: { blokovano_do: '', chybne_piny: 0, pokusy: '' },
      popis: 'odblokováno „' + text_(r.nazev) + '“ (chybných PINů: ' + pokusyZarizeni_(r).length + ')' };
  });
}

/** {id} – vyřadit zařízení (jen admin); znovu jen novou registrací. Vlastní zařízení vyřadit nejde. */
function akceZarizeniVyrad_(data, uzivatel, kontext) {
  if (kontext && kontext.zarizeni && kontext.zarizeni.id === text_(data.id)) {
    throw chyba_('Zařízení, ze kterého teď pracuješ, vyřadit nejde.');
  }
  return upravZarizeni_(data.id, uzivatel, function (r) {
    return { zmeny: { aktivni: false }, popis: 'vyřazeno „' + text_(r.nazev) + '“' };
  });
}

/** {id, nazev} – přejmenovat zařízení (jen admin). */
function akceZarizeniPrejmenuj_(data, uzivatel) {
  const nazev = text_(data.nazev).replace(/\s+/g, ' ').slice(0, 60);
  if (!nazev) throw chyba_('Zadej název zařízení.');
  return upravZarizeni_(data.id, uzivatel, function (r) {
    return { zmeny: { nazev: nazev }, popis: 'přejmenováno „' + text_(r.nazev) + '“ → „' + nazev + '“' };
  });
}

/**
 * {vyzadovat, limit} – nastavení skladu (jen admin). Zapnout vyžadování jde jen ze zaregistrovaného zařízení
 * (jinak by se admin sám odřízl).
 */
function akceZarizeniNastaveni_(data, uzivatel, kontext) {
  const vyzadovat = data.vyzadovat === true || jeAno_(data.vyzadovat);
  const limit = Number(data.limit);
  if (!isFinite(limit) || limit < 3 || limit > 1000 || Math.round(limit) !== limit) {
    throw chyba_('Limit chybných PINů musí být celé číslo 3–1000.');
  }
  if (vyzadovat && !(kontext && kontext.zarizeni)) {
    throw chyba_('Nejdřív zaregistruj toto zařízení (přihlas se v nové verzi aplikace) – jinak by ses odřízl.');
  }
  sZamkem_(function () {
    const radky = nactiList_('Nastaveni').radky.filter(function (r) { return text_(r.podnik) === PODNIK_SKLAD; });
    const hodnoty = { vyzadovat_zarizeni: vyzadovat, limit_chybnych_pinu_zarizeni: limit };
    const nove = [];
    const zmeny = [];
    NASTAVENI_SKLADU.forEach(function (n) {
      const r = radky.filter(function (x) { return text_(x.klic) === n[0]; })[0];
      if (r && hodnotaNastaveni_(r.hodnota) === hodnotaNastaveni_(hodnoty[n[0]])) return;
      zmeny.push(n[0] + ' = ' + hodnotaNastaveni_(hodnoty[n[0]]));
      if (r) upravRadek_('Nastaveni', r._radek, { hodnota: hodnoty[n[0]] });
      else nove.push({ podnik: PODNIK_SKLAD, klic: n[0], hodnota: hodnoty[n[0]], popis: n[1] });
    });
    pridejRadky_('Nastaveni', nove);
    if (zmeny.length) zapisLogSpravy_(uzivatel, 'zařízení – nastavení', zmeny.join('; '));
    vymazCacheSkladu_();
  });
  return nastaveniZarizeni_();
}

/* ---------- Menu tabulky ---------- */

/** Menu Aplikace CS → Registrační kód zařízení: záložní cesta pro vlastníka (první admin, ztracená zařízení). */
function menuRegistracniKod() {
  const ui = uiNeboChyba_();
  const nazev = zeptejSeDokud_(ui, 'Registrační kód zařízení', 'Název zařízení (např. Čtečka 07, PC – jméno):', function (t) {
    return t ? '' : 'Název je prázdný.';
  });
  if (nazev === null) return;
  const k = vytvorRegistracniKod_(nazev, 'vlastník (menu tabulky)');
  ui.alert('Registrační kód', 'Kód pro zařízení „' + k.nazev + '“:\n\n' + k.kod + '\n\nZadej ho na zařízení na obrazovce '
    + 'Registrace zařízení. Platí 15 minut (do ' + cas_(new Date(k.platnost_do)) + ') a jen jednou.', ui.ButtonSet.OK);
}
