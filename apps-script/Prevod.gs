/**
 * Jednorázový převod záznamů Stachemy (STA, sklad CS2) z AppSheetu (etapa 5a). Spouští jen vlastník z menu tabulky.
 * Zdroj: kopie listu se záznamy ze staré tabulky, vložená do tabulky skladu (Kopírovat do → Existující tabulka) –
 * skript tak nepotřebuje přístup k jiným tabulkám ani jejich ID. Po úspěšném převodu se kopie smaže.
 * Převádí se aktuální stav záznamů a datum poslední změny (= poslední kontrola) jako řádek v Kontroly s akcí
 * „převod z AppSheetu“ (do poslední kontroly lokace ano, do výkonu lidí ne). Samostatný log kontrol se nepřevádí.
 * Vždy nejdřív náhled (protokol v listu Prevod_AppSheet, nic jiného nezapíše), zápis až po potvrzení.
 * Opakované spuštění nic nezdvojí: převedené záznamy mají ID odvozené z klíče záznamu.
 */

const PREVOD_PODNIK = 'STA';
const LIST_PREVOD_PROTOKOL = 'Prevod_AppSheet';
const LIST_PREVOD_JMENA = 'Prevod_AppSheet_jmena'; // převodní tabulka přezdívka (Změnil) → jméno z Uzivatele
const PREVOD_JMENO_NEZNAME = 'AppSheet';
const PREVOD_MAX_RADKU_PROTOKOLU = 5000;
const PREVOD_EMAIL = '(e-mail – nepřebírá se)';

// Sloupce staré tabulky podle názvu v záhlaví (bez diakritiky, malými písmeny; pořadí nevadí).
const PREVOD_SLOUPCE = {
  ean: ['ean'], cislo: ['cislo polozky'], nazev: ['nazev polozky'], lokace: ['lokace'],
  expirace: ['expirace (mm/rr)', 'expirace'], stav: ['stav polozky'], zmenil: ['zmenil'], datum: ['datum zmeny'],
  poznamka: ['poznamka'], ks: ['pocet kusu']
};
const PREVOD_POVINNE = ['ean', 'lokace', 'expirace', 'stav', 'datum'];

/**
 * Stav položky v AppSheetu (bez diakritiky, malými písmeny) → stav v aplikaci. Jiná hodnota se nepřevede.
 * Ve funkci – konstanty z jiných souborů (STAV) nemusí být při načtení tohoto souboru ještě definované.
 */
function prevodStavy_() {
  return {
    '': STAV.NA_LOKACI, 'na lokaci': STAV.NA_LOKACI, 'neni na lokaci': STAV.NENI,
    'vydano': STAV.VYDANO, 'zlikvidovano': STAV.ZLIKVIDOVANO
  };
}

const normalizujHlavicku_ = function (h) { return bezDiakritiky_(h).toLowerCase().replace(/\s+/g, ' ').trim(); };

/** Listy, které vypadají jako kopie záznamů z AppSheetu (mají sloupce EAN a Lokace). */
function kandidatiPrevodu_() {
  return SpreadsheetApp.getActive().getSheets().filter(function (l) {
    const n = l.getName();
    if (LISTY[n] || n === LIST_PREVOD_PROTOKOL || n === LIST_PREVOD_JMENA || l.getLastColumn() < 1) return false;
    const h = hlavickaListu_(l).map(normalizujHlavicku_);
    return h.indexOf('ean') >= 0 && h.indexOf('lokace') >= 0;
  }).map(function (l) { return l.getName(); });
}

/** Datum změny z AppSheetu: buňka s datem nebo text DD.MM.RRRR (případně s časem). Neplatné / budoucí = null. */
function datumZAppSheetu_(hodnota, text) {
  let d = null;
  if (hodnota instanceof Date) {
    d = hodnota;
  } else {
    const m = /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text_(text));
    if (m) {
      d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
      if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) d = null; // 31.02. apod.
    }
  }
  if (!d || isNaN(d.getTime()) || d.getTime() > Date.now() + DEN_MS) return null;
  return d;
}

/** Expirace z AppSheetu: text MM/RR (i M/RR), případně buňka s datem → {text, datum} jako ze čtečky, nebo null. */
function expiraceZAppSheetu_(hodnota, text) {
  if (hodnota instanceof Date) {
    return parsujExpiraci_(('0' + (hodnota.getMonth() + 1)).slice(-2) + '/' + ('0' + (hodnota.getFullYear() % 100)).slice(-2));
  }
  return parsujExpiraci_(text_(text).replace(/\s+/g, ''));
}

/** ID převedeného záznamu odvozené z klíče – opakovaný převod pozná, co už převedl. */
function idPrevodu_(klic) {
  return sha256Hex_('appsheet|' + klic).slice(0, 12);
}

/** Převodní tabulka přezdívek {přezdívka: jméno} z listu Prevod_AppSheet_jmena (prázdné jméno = AppSheet). */
function nactiPrezdivky_() {
  const mapa = {};
  const list = SpreadsheetApp.getActive().getSheetByName(LIST_PREVOD_JMENA);
  if (!list || list.getLastRow() < 2) return mapa;
  list.getRange(2, 1, list.getLastRow() - 1, 3).getDisplayValues().forEach(function (r) {
    if (text_(r[0]) && text_(r[0]) !== PREVOD_EMAIL) mapa[text_(r[0])] = text_(r[2]);
  });
  return mapa;
}

/**
 * Spočítá převod (nic nezapíše): přečte kopii listu `nazevListu`, sloučí duplicity, porovná s daty v aplikaci.
 * Vrátí {souhrn, protokol (řádky), nove, prepsat, kontroly, noveLokace, prezdivky, varovani}.
 */
function spocitejPrevod_(nazevListu, prepsatNovejsi) {
  const ss = SpreadsheetApp.getActive();
  const list = ss.getSheetByName(text_(nazevListu));
  if (!list) throw new Error('List „' + text_(nazevListu) + '“ v tabulce není. Zkopíruj do ní list se záznamy z AppSheetu.');
  if (!podniky_()[PREVOD_PODNIK]) throw new Error('Podnik Stachema (STA) v tomto skladu není – převod patří jen do CS2.');

  const hodnoty = list.getDataRange().getValues();
  const texty = list.getDataRange().getDisplayValues();
  const hlavicka = (texty.shift() || []).map(normalizujHlavicku_);
  hodnoty.shift();
  const sl = {};
  Object.keys(PREVOD_SLOUPCE).forEach(function (k) {
    sl[k] = -1;
    PREVOD_SLOUPCE[k].some(function (n) { sl[k] = hlavicka.indexOf(n); return sl[k] >= 0; });
  });
  const chybi = PREVOD_POVINNE.filter(function (k) { return sl[k] < 0; });
  if (chybi.length) {
    throw new Error('V listu „' + list.getName() + '“ chybí sloupce: ' + chybi.map(function (k) { return PREVOD_SLOUPCE[k][0]; }).join(', ')
      + '. Je to opravdu list záznamů z AppSheetu?');
  }

  // Uživatelé a převodní tabulka přezdívek (Změnil → jméno; e-maily se nikdy nepřebírají).
  const jmena = {};
  nactiList_('Uzivatele').radky.forEach(function (u) { if (text_(u.jmeno)) jmena[text_(u.jmeno).toLowerCase()] = text_(u.jmeno); });
  const mapaPrezdivek = nactiPrezdivky_();
  const prezdivky = {};
  const varovani = [];
  const jmenoKdo = function (prezdivka) {
    if (!prezdivka || prezdivka.indexOf('@') >= 0) return PREVOD_JMENO_NEZNAME;
    const prirazeno = mapaPrezdivek[prezdivka];
    if (prirazeno) return jmena[prirazeno.toLowerCase()] || PREVOD_JMENO_NEZNAME;
    return jmena[prezdivka.toLowerCase()] === prezdivka ? prezdivka : PREVOD_JMENO_NEZNAME;
  };
  Object.keys(mapaPrezdivek).forEach(function (p) {
    if (mapaPrezdivek[p] && !jmena[mapaPrezdivek[p].toLowerCase()]) {
      varovani.push('Přezdívka „' + p + '“: jméno „' + mapaPrezdivek[p] + '“ není v listu Uzivatele → zapíše se ' + PREVOD_JMENO_NEZNAME + '.');
    }
  });

  const PREVOD_STAVY = prevodStavy_();
  const najdiPolozku = hledaniPolozek_(nactiList_('Polozky').radky, PREVOD_PODNIK);
  const chyby = {};
  const stavy = {};
  const protokol = [];
  const mimoCiselnik = {};
  const kandidati = {};
  let radkuZdroje = 0;
  let slouceno = 0;
  const chyba = function (cislo, r, duvod) {
    chyby[duvod] = (chyby[duvod] || 0) + 1;
    protokol.push([cislo, r.lokace, r.ean, r.cislo, r.expirace, r.stav, 'nepřevede se – ' + duvod]);
  };

  texty.forEach(function (t, i) {
    const v = hodnoty[i];
    if (t.every(function (x) { return !text_(x); })) return;
    radkuZdroje++;
    const cislo = i + 2;
    const pole = function (k) { return sl[k] >= 0 ? text_(t[sl[k]]) : ''; };
    const r = { lokace: normalizujKod_(pole('lokace')), ean: normalizujKod_(pole('ean')), cislo: pole('cislo').toUpperCase().replace(/\s+/g, ''),
      expirace: pole('expirace'), stav: pole('stav') };
    const stavKlic = bezDiakritiky_(r.stav).toLowerCase().replace(/\s+/g, ' ');
    stavy[r.stav || '(prázdné)'] = (stavy[r.stav || '(prázdné)'] || 0) + 1;
    const prezdivka = pole('zmenil');
    const klicPrezdivky = prezdivka.indexOf('@') >= 0 ? PREVOD_EMAIL : prezdivka;
    if (klicPrezdivky) prezdivky[klicPrezdivky] = (prezdivky[klicPrezdivky] || 0) + 1;

    if (!r.lokace) return chyba(cislo, r, 'prázdná lokace');
    if (!jeKodLokace_(r.lokace)) return chyba(cislo, r, 'lokace mimo formát (' + (r.lokace.split('-')[0] || r.lokace) + ')');
    const kodZbozi = r.ean || r.cislo; // prázdný čárový kód = číslo položky (jako import číselníku)
    if (!kodZbozi) return chyba(cislo, r, 'chybí čárový kód i číslo položky');
    if (!jeKodZbozi_(kodZbozi)) return chyba(cislo, r, 'neplatný čárový kód');
    const exp = expiraceZAppSheetu_(v[sl.expirace], r.expirace);
    if (!exp) return chyba(cislo, r, 'neplatná expirace (čeká se MM/RR)');
    if (!(stavKlic in PREVOD_STAVY)) return chyba(cislo, r, 'neznámý stav položky „' + r.stav + '“');

    const polozka = najdiPolozku(kodZbozi);
    const ean = kanonickyKod_(polozka, kodZbozi);
    const cisloPolozky = polozka ? text_(polozka.cislo_polozky) : r.cislo;
    if (!polozka) {
      const k = klicKodu_(ean);
      if (!mimoCiselnik[k]) {
        mimoCiselnik[k] = true;
        protokol.push([cislo, r.lokace, ean, cisloPolozky, exp.text, r.stav, 'převede se – zboží není v číselníku STA (k doplnění; '
          + (pole('nazev') || 'bez názvu') + ')']);
      }
    }
    const datum = datumZAppSheetu_(v[sl.datum], t[sl.datum]);
    const zaznam = {
      radek: cislo, lokace: r.lokace, ean: ean, cislo_polozky: cisloPolozky, exp: exp, stav: PREVOD_STAVY[stavKlic],
      pocet_ks: cisloKs_(pole('ks')), poznamka: pole('poznamka').slice(0, 500), datum: datum, kdo: jmenoKdo(prezdivka),
      k_doplneni: !polozka || jeAno_(polozka.k_doplneni)
    };
    const klic = klicZaznamu_(r.lokace, ean, exp.text, '');
    const pred = kandidati[klic];
    if (pred) {
      slouceno++;
      // Duplicitní klíč: zůstane řádek s nejnovějším Datum změny (bez data = nejstarší).
      if ((datum ? datum.getTime() : -1) > (pred.datum ? pred.datum.getTime() : -1)) kandidati[klic] = zaznam;
      return;
    }
    kandidati[klic] = zaznam;
  });

  // Porovnání s aplikací: vlastní dřívější převod (stejné ID) / kolize s existujícím záznamem / nový.
  const zaznamy = nactiList_('Zaznamy');
  const podleKlice = {};
  const podleId = {};
  zaznamy.radky.forEach(function (z) {
    podleId[text_(z.id)] = z;
    if (text_(z.podnik) !== PREVOD_PODNIK) return;
    const k = klicZaznamu_(z.lokace, z.ean, textExpirace_(z), z.sarze);
    if (!podleKlice[k] || jeNaLokaci_(z)) podleKlice[k] = z;
  });
  const sKontrolou = idZaznamuSPrevodem_();
  const lokace = {};
  nactiList_('Lokace').radky.forEach(function (l) { if (text_(l.podnik) === PREVOD_PODNIK) lokace[normalizujKod_(l.kod)] = l; });

  const nove = [];
  const prepsat = [];
  const kontroly = [];
  const noveLokace = {};
  const podleStavu = {};
  let uzPrevedeno = 0;
  let koliziPreskoceno = 0;
  let koliziStarsich = 0;
  let bezData = 0;
  const ted = new Date();
  const kontrola = function (z, idZaznamu) {
    if (!z.datum) return;
    if (sKontrolou[idZaznamu]) return;
    kontroly.push({ id: noveId_(), cas: z.datum, uzivatel: z.kdo, podnik: PREVOD_PODNIK, lokace: kodLokace(z.lokace), id_zaznamu: idZaznamu,
      akce: AKCE_PREVOD_APPSHEET, pocet_ks: z.pocet_ks, poznamka: 'datum změny z AppSheetu', id_ukolu: '', zapocteno: false, id_davky: '' });
  };
  const kodLokace = function (k) { return lokace[k] ? text_(lokace[k].kod) : k; };

  Object.keys(kandidati).forEach(function (klic) {
    const z = kandidati[klic];
    if (!z.datum) bezData++;
    const id = idPrevodu_(klic);
    const zaznamRadek = [z.radek, z.lokace, z.ean, z.cislo_polozky, z.exp.text, z.stav];
    if (podleId[id]) {
      uzPrevedeno++;
      kontrola(z, id); // dokončit případně chybějící řádek Kontroly z přerušeného převodu
      return;
    }
    const ex = podleKlice[klic];
    if (ex) {
      const casEx = Math.max(casMs_(ex.zmeneno), casMs_(ex.overeno), casMs_(ex.zalozeno));
      const novejsi = z.datum && z.datum.getTime() > casEx;
      if (prepsatNovejsi && novejsi) {
        Object.assign(ex, { stav: z.stav, pocet_ks: z.pocet_ks, poznamka: z.poznamka, overil: z.kdo, overeno: z.datum, zmenil: z.kdo,
          zmeneno: z.datum });
        prepsat.push(ex);
        kontrola(z, text_(ex.id));
        protokol.push(zaznamRadek.concat(['kolize – přepíše se (AppSheet je novější)']));
      } else {
        koliziPreskoceno++;
        if (!novejsi) koliziStarsich++;
        protokol.push(zaznamRadek.concat(['kolize – přeskočí se (v aplikaci už je, ' + (novejsi ? 'AppSheet je novější' : 'AppSheet není novější') + ')']));
      }
      return;
    }
    if (!lokace[z.lokace] && !noveLokace[z.lokace]) {
      noveLokace[z.lokace] = Object.assign({ podnik: PREVOD_PODNIK, kod: z.lokace, aktivni: LOKACE_REGALOVA.test(z.lokace), k_overeni: false },
        rozlozKodLokace_(z.lokace));
    }
    podleStavu[z.stav] = (podleStavu[z.stav] || 0) + 1;
    nove.push({
      id: id, podnik: PREVOD_PODNIK, lokace: kodLokace(z.lokace), ean: z.ean, cislo_polozky: z.cislo_polozky,
      expirace: z.exp.datum, expirace_text: z.exp.text, pocet_ks: z.pocet_ks, stav: z.stav,
      zalozil: z.kdo, zalozeno: z.datum || ted, overil: z.datum ? z.kdo : '', overeno: z.datum || '',
      zmenil: z.kdo, zmeneno: z.datum || '', poznamka: z.poznamka, foto_url: '', k_doplneni: z.k_doplneni, sarze: ''
    });
    kontrola(z, id);
  });
  Object.keys(noveLokace).forEach(function (k) {
    protokol.push(['', k, '', '', '', '', 'nová lokace – založí se ' + (noveLokace[k].aktivni ? 'aktivní' : 'neaktivní (není regálová)')]);
  });

  return {
    souhrn: {
      radku: radkuZdroje, nove: nove.length, podle_stavu: podleStavu, slouceno: slouceno, uz_prevedeno: uzPrevedeno,
      kolize_prepise: prepsat.length, kolize_preskoci: koliziPreskoceno, kolize_starsi: koliziStarsich, chyby: chyby,
      chyb: Object.keys(chyby).reduce(function (s, k) { return s + chyby[k]; }, 0), bez_data: bezData,
      mimo_ciselnik: Object.keys(mimoCiselnik).length, nove_lokace: Object.keys(noveLokace).length, stavy: stavy,
      kontrol: kontroly.length
    },
    protokol: protokol, nove: nove, prepsat: prepsat, kontroly: kontroly, noveLokace: Object.keys(noveLokace).map(function (k) { return noveLokace[k]; }),
    prezdivky: prezdivky, varovani: varovani, tabulkaZaznamu: zaznamy, jmenoListu: list.getName()
  };
}

/** ID záznamů, které už mají v Kontroly řádek převodu (čte jen dva sloupce). */
function idZaznamuSPrevodem_() {
  const list = list_('Kontroly');
  const h = hlavickaListu_(list);
  const radku = list.getLastRow() - 1;
  const vysledek = {};
  if (radku < 1 || h.indexOf('akce') < 0 || h.indexOf('id_zaznamu') < 0) return vysledek;
  const akce = list.getRange(2, h.indexOf('akce') + 1, radku, 1).getValues();
  const idz = list.getRange(2, h.indexOf('id_zaznamu') + 1, radku, 1).getValues();
  for (let i = 0; i < radku; i++) if (text_(akce[i][0]) === AKCE_PREVOD_APPSHEET) vysledek[text_(idz[i][0])] = true;
  return vysledek;
}

/**
 * Náhled nebo zápis převodu. Náhled zapíše jen protokol (Prevod_AppSheet) a převodní tabulku přezdívek
 * (Prevod_AppSheet_jmena). Zápis pod zámkem: lokace, záznamy, přepsané kolize, Kontroly, Nastaveni STA
 * `prevod_appsheet`, smazání cache a kopie zdrojového listu. Vrátí souhrn.
 */
function prevedAppSheet_(nazevListu, moznosti) {
  const zapsat = !!(moznosti && moznosti.zapsat);
  const prepsat = !!(moznosti && moznosti.prepsat);
  if (!zapsat) {
    const v = spocitejPrevod_(nazevListu, prepsat);
    zapisPrezdivky_(v.prezdivky);
    zapisProtokol_(v, 'NÁHLED – nic se nezapsalo. Zkontroluj protokol a převodní tabulku přezdívek (' + LIST_PREVOD_JMENA + ').');
    return v.souhrn;
  }
  try {
    return sZamkem_(function () {
      zajistiSloupce_('Zaznamy');
      zajistiSloupce_('Kontroly');
      const v = spocitejPrevod_(nazevListu, prepsat);
      pridejRadky_('Lokace', v.noveLokace);
      pridejRadky_('Zaznamy', v.nove);
      if (v.prepsat.length) zapisRadkyHromadne_(v.tabulkaZaznamu, v.prepsat);
      pridejRadky_('Kontroly', v.kontroly);
      ulozDatumPrevodu_();
      vymazCachePrehledu_();
      zapisLogSpravy_({ jmeno: 'vlastník (menu tabulky)' }, 'převod z AppSheetu',
        'STA: nové ' + v.souhrn.nove + ', přepsané ' + v.souhrn.kolize_prepise + ', řádků Kontroly ' + v.souhrn.kontrol);
      SpreadsheetApp.flush();
      // Kopie staré tabulky (přezdívky, poznámky) v tabulce skladu nezůstane.
      const ss = SpreadsheetApp.getActive();
      const zdroj = ss.getSheetByName(v.jmenoListu);
      if (zdroj) ss.deleteSheet(zdroj);
      zapisProtokol_(v, 'ZAPSÁNO ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'd.M.yyyy H:mm')
        + '. Kopie listu „' + v.jmenoListu + '“ je smazaná.');
      return v.souhrn;
    });
  } catch (e) {
    try {
      zapisStavProtokolu_('PŘEVOD SELHAL: ' + e.message + ' Kopii listu „' + text_(nazevListu) + '“ smaž ručně (jsou v ní údaje ze '
        + 'staré aplikace). Opakované spuštění nic nezdvojí.');
    } catch (e2) { /* protokol je jen pomůcka */ }
    throw e;
  }
}

function ulozDatumPrevodu_() {
  const radky = nactiList_('Nastaveni').radky;
  const r = radky.filter(function (x) { return text_(x.podnik) === PREVOD_PODNIK && text_(x.klic) === 'prevod_appsheet'; })[0];
  if (r) upravRadek_('Nastaveni', r._radek, { hodnota: new Date() });
  else pridejRadky_('Nastaveni', [{ podnik: PREVOD_PODNIK, klic: 'prevod_appsheet', hodnota: new Date(), popis: 'Datum převodu záznamů z AppSheetu' }]);
}

/** Datum dřívějšího převodu (Nastaveni STA prevod_appsheet), nebo null. */
function datumPrevodu_() {
  const r = nactiList_('Nastaveni').radky.filter(function (x) {
    return text_(x.podnik) === PREVOD_PODNIK && text_(x.klic) === 'prevod_appsheet' && x.hodnota !== '';
  })[0];
  return r ? r.hodnota : null;
}

/** Převodní tabulka přezdívek: všechny hodnoty Změnil s počty; vyplněná jména zůstanou, přesná shoda se doplní. */
function zapisPrezdivky_(prezdivky) {
  const ss = SpreadsheetApp.getActive();
  const stare = nactiPrezdivky_();
  const jmena = {};
  nactiList_('Uzivatele').radky.forEach(function (u) { if (text_(u.jmeno)) jmena[text_(u.jmeno)] = true; });
  const list = ss.getSheetByName(LIST_PREVOD_JMENA) || ss.insertSheet(LIST_PREVOD_JMENA);
  list.clear();
  const radky = Object.keys(prezdivky).sort(function (a, b) { return prezdivky[b] - prezdivky[a]; }).map(function (p) {
    return [p, prezdivky[p], p === PREVOD_EMAIL ? '' : (stare[p] || (jmena[p] ? p : ''))];
  });
  const vse = [['prezdivka (Změnil v AppSheetu)', 'zaznamu', 'jmeno (z listu Uzivatele – doplň; prázdné = ' + PREVOD_JMENO_NEZNAME + ')']].concat(radky);
  list.getRange(1, 1, vse.length, 3).setNumberFormat('@').setValues(vse.map(function (r) { return [r[0], String(r[1]), r[2]]; }));
  list.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#e6f0fa');
  list.setFrozenRows(1);
}

function zapisProtokol_(v, stav) {
  const s = v.souhrn;
  const radky = [
    ['Převod z AppSheetu – Stachema (STA)', stav],
    ['Zdrojový list', v.jmenoListu],
    ['Řádků se záznamy ve zdroji', s.radku],
    ['Převezme se (nové záznamy)', s.nove]
  ];
  Object.keys(s.podle_stavu).forEach(function (k) { radky.push(['  z toho ' + k, s.podle_stavu[k]]); });
  radky.push(['Sloučeno duplicit (zůstal nejnovější řádek)', s.slouceno]);
  radky.push(['Už převedeno dříve (přeskočí se)', s.uz_prevedeno]);
  radky.push(['Kolize s aplikací – přepíše se (AppSheet novější)', s.kolize_prepise]);
  radky.push(['Kolize s aplikací – přeskočí se', s.kolize_preskoci + (s.kolize_starsi ? ' (z toho AppSheet není novější: ' + s.kolize_starsi + ')' : '')]);
  radky.push(['Nepřevede se (chyby celkem)', s.chyb]);
  Object.keys(s.chyby).forEach(function (k) { radky.push(['  ' + k, s.chyby[k]]); });
  radky.push(['Bez platného Datum změny (převede se, bez řádku v Kontroly)', s.bez_data]);
  radky.push(['Řádků do Kontroly (datum poslední kontroly)', s.kontrol]);
  radky.push(['Zboží mimo číselník STA (převede se k doplnění)', s.mimo_ciselnik]);
  radky.push(['Nové lokace', s.nove_lokace]);
  radky.push(['Hodnoty „Stav položky“ ve zdroji:', '']);
  Object.keys(s.stavy).forEach(function (k) { radky.push(['  ' + k, s.stavy[k]]); });
  radky.push(['Přezdívky (Změnil) → jména:', 'list ' + LIST_PREVOD_JMENA]);
  v.varovani.forEach(function (t) { radky.push(['⚠', t]); });
  radky.push(['', '']);
  const sirka = 7;
  const tabulka = radky.map(function (r) { return [r[0], r[1]].concat(['', '', '', '', '']); });
  tabulka.push(['Řádek', 'Lokace', 'Čárový kód', 'Číslo položky', 'Expirace', 'Stav položky', 'Výsledek / důvod']);
  v.protokol.slice(0, PREVOD_MAX_RADKU_PROTOKOLU).forEach(function (r) { tabulka.push(r); });
  if (v.protokol.length > PREVOD_MAX_RADKU_PROTOKOLU) tabulka.push(['…', 'dalších ' + (v.protokol.length - PREVOD_MAX_RADKU_PROTOKOLU), '', '', '', '', '']);

  const ss = SpreadsheetApp.getActive();
  const list = ss.getSheetByName(LIST_PREVOD_PROTOKOL) || ss.insertSheet(LIST_PREVOD_PROTOKOL);
  list.clear();
  const data = tabulka.map(function (r) { return r.slice(0, sirka).map(function (x) { return x === null || x === undefined ? '' : String(x); }); });
  list.getRange(1, 1, data.length, sirka).setNumberFormat('@').setValues(data);
  list.getRange(1, 1, 1, sirka).setFontWeight('bold').setBackground('#e6f0fa');
  list.getRange(radky.length + 1, 1, 1, sirka).setFontWeight('bold');
}

/** Přepíše jen stavový řádek protokolu (selhání zápisu). */
function zapisStavProtokolu_(text) {
  const ss = SpreadsheetApp.getActive();
  const list = ss.getSheetByName(LIST_PREVOD_PROTOKOL) || ss.insertSheet(LIST_PREVOD_PROTOKOL);
  list.getRange(1, 1, 1, 2).setNumberFormat('@').setValues([['Převod z AppSheetu – Stachema (STA)', text]]);
}

/** Text souhrnu pro dialog. */
function textSouhrnuPrevodu_(s) {
  return 'Řádků: ' + s.radku + '\nPřevezme se: ' + s.nove + '\nSloučeno duplicit: ' + s.slouceno + '\nUž převedeno dříve: ' + s.uz_prevedeno
    + '\nKolize: přepíše se ' + s.kolize_prepise + ', přeskočí se ' + s.kolize_preskoci + '\nNepřevede se: ' + s.chyb
    + '\nBez data změny: ' + s.bez_data + '\nMimo číselník: ' + s.mimo_ciselnik + '\nNové lokace: ' + s.nove_lokace;
}

/* ---------- Menu tabulky ---------- */

/** Menu Aplikace CS → Převod z AppSheetu (Stachema): náhled → kontrola protokolu → potvrzení → zápis. */
function menuPrevodAppSheet() {
  const ui = uiNeboChyba_();
  const titulek = 'Převod z AppSheetu (Stachema)';
  const drive = datumPrevodu_();
  if (drive) {
    const dal = ui.alert(titulek, 'Převod už proběhl (' + (drive instanceof Date ? Utilities.formatDate(drive, Session.getScriptTimeZone(), 'd.M.yyyy H:mm') : drive)
      + '). Opakování nic nezdvojí, převede jen to, co ještě v aplikaci není. Pokračovat?', ui.ButtonSet.YES_NO);
    if (dal !== ui.Button.YES) return;
  }
  const kandidati = kandidatiPrevodu_();
  if (!kandidati.length) {
    ui.alert(titulek, 'V tabulce není list se záznamy z AppSheetu (se sloupci EAN a Lokace).\n\nV staré tabulce klikni pravým na list '
      + 'se záznamy → Kopírovat do → Existující tabulka → vyber tuto tabulku. Pak spusť převod znovu.', ui.ButtonSet.OK);
    return;
  }
  const odpoved = zeptejSe_(ui, titulek, 'Název listu s kopií záznamů z AppSheetu (prázdné = „' + kandidati[0] + '“):');
  if (odpoved === null) return;
  const nazev = odpoved || kandidati[0];

  let souhrn;
  try {
    souhrn = prevedAppSheet_(nazev, { zapsat: false, prepsat: false });
  } catch (e) {
    ui.alert(titulek, 'Náhled nejde udělat: ' + e.message, ui.ButtonSet.OK);
    return;
  }
  const napovedaPrezdivek = 'Přezdívky ze sloupce Změnil jsou v listu ' + LIST_PREVOD_JMENA + ' – ve sloupci jmeno je přiřaď ke jménům '
    + 'z listu Uzivatele (nepřiřazené = ' + PREVOD_JMENO_NEZNAME + '). Po úpravě spusť převod znovu – náhled se přepočítá.';
  const zapsat = ui.alert(titulek, 'NÁHLED (nic se nezapsalo) – podrobnosti v listu ' + LIST_PREVOD_PROTOKOL + '.\n\n'
    + textSouhrnuPrevodu_(souhrn) + '\n\n' + napovedaPrezdivek + '\n\nZapsat převod teď?', ui.ButtonSet.YES_NO);
  if (zapsat !== ui.Button.YES) return;

  let prepsat = false;
  if (souhrn.kolize_preskoci) {
    const volba = ui.alert(titulek, 'Kolize s aplikací (stejný klíč už existuje): ' + souhrn.kolize_preskoci + '.\n\nANO = kolize přeskočit '
      + '(doporučeno)\nNE = přepsat ty, kde je AppSheet novější\nZRUŠIT = nic nezapisovat', ui.ButtonSet.YES_NO_CANCEL);
    if (volba === ui.Button.CANCEL || volba === ui.Button.CLOSE) return;
    prepsat = volba === ui.Button.NO;
  }
  try {
    const v = prevedAppSheet_(nazev, { zapsat: true, prepsat: prepsat });
    ui.alert(titulek, 'Hotovo.\n\n' + textSouhrnuPrevodu_(v) + '\n\nKopie listu „' + nazev + '“ je smazaná. Zkontroluj záznamy v aplikaci '
      + '(Řízení → Záznamy, Stachema) a zruš sdílení staré tabulky.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert(titulek, 'Převod selhal: ' + e.message + '\n\nKopii listu „' + nazev + '“ smaž ručně. Opakované spuštění nic nezdvojí.', ui.ButtonSet.OK);
  }
}
