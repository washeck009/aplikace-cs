/**
 * Kontrola lokace (čtečka): načtení lokace, dokončení lokace jednou dávkou, dnešní počet kontrol.
 */

const DEN_MS = 24 * 60 * 60 * 1000;

/* ---------- Kódy, expirace, pomůcky ---------- */

/** Naskenovaný kód: bez mezer, velkými písmeny. */
function normalizujKod_(kod) {
  return text_(kod).toUpperCase().replace(/\s+/g, '');
}

/**
 * Rozlišení skenu: lokace = kód ve formátu lokace (H nebo P s číslicí, části oddělené pomlčkami – H2-P-37-1).
 * Všechno ostatní je kód zboží (EAN, interní čárový kód DEK104710, číslo položky).
 */
function jeKodLokace_(kod) {
  return LOKACE_FORMAT.test(normalizujKod_(kod));
}

/** Kód zboží (čárový kód): neprázdný, povolené znaky, ne ve formátu lokace. */
function jeKodZbozi_(kod) {
  const k = normalizujKod_(kod);
  return KOD_ZBOZI_ZNAKY.test(k) && !jeKodLokace_(k);
}

function overKodLokace_(kod) {
  const k = normalizujKod_(kod);
  if (!jeKodLokace_(k)) {
    throw chyba_('Neplatný kód lokace: ' + k + ' (lokace začíná H nebo P s číslicí a části odděluje pomlčka, např. H2-P-37-1).');
  }
  return k;
}

/**
 * Rozloží kód lokace podle pomlček (H2-P-37-1 → hala H2, řada P, sloupec 37, nosník 1; H1-AB-12 → hala H1,
 * řada AB, sloupec 12). Tolerantně – co nejde rozložit, zůstane prázdné. Zóna podle prvního písmene
 * (H = hala, P = policová galerie).
 */
function rozlozKodLokace_(kod) {
  const casti = kod.split('-');
  const r = { hala: '', rada: '', sloupec: '', nosnik: '', zona: /^[HP]/.test(kod) ? kod.charAt(0) : '' };
  if (casti.length === 4) {
    r.hala = casti[0]; r.rada = casti[1]; r.sloupec = casti[2]; r.nosnik = casti[3];
  } else if (casti.length === 3 && /^[HP]\d+$/.test(casti[0])) {
    r.hala = casti[0]; r.rada = casti[1]; r.sloupec = casti[2];
  } else if (casti.length === 3) {
    r.rada = casti[0]; r.sloupec = casti[1]; r.nosnik = casti[2];
  }
  return r;
}

/** Lokace v hale / policové galerii (H1, P0…) – jen ty se kontrolují, plánují a počítají do pokrytí. */
function jeKontrolovanaLokace_(kod) {
  return LOKACE_KONTROLOVANA.test(normalizujKod_(kod));
}

/**
 * Klíč kódu pro porovnání – čárového kódu i čísla položky: velkými písmeny bez mezer, čistě číselný bez úvodních nul.
 * Excel z čísla nulu zahodí (EAN 13 → 12 číslic), čtečka ji ale naskenuje – oba tvary pak najdou stejnou položku.
 */
function klicKodu_(kod) {
  const t = normalizujKod_(kod);
  return /^\d+$/.test(t) ? t.replace(/^0+(?=\d)/, '') : t;
}

/** Klíč čísla položky (stejné pravidlo jako u čárového kódu). */
function klicCisla_(cislo) {
  return klicKodu_(cislo);
}

/**
 * Hledání zboží v číselníku podniku: kód ze skenu se porovná se sloupcem `ean` (čárový kód) i `cislo_polozky`
 * (u části zboží je čárovým kódem přímo číslo položky). Vrátí funkci kód → řádek položky, nebo null.
 */
function hledaniPolozek_(radkyPolozek, podnik) {
  const podleKodu = {};
  const podleCisla = {};
  radkyPolozek.forEach(function (r) {
    if (text_(r.podnik) !== podnik) return;
    if (text_(r.ean)) podleKodu[klicKodu_(r.ean)] = r;
    const k = klicKodu_(r.cislo_polozky);
    // U čísla s víc čárovými kódy přednost položce s názvem, ne „k doplnění“.
    if (k && (!podleCisla[k] || (jeAno_(podleCisla[k].k_doplneni) && !jeAno_(r.k_doplneni)))) podleCisla[k] = r;
  });
  const hledej = function (kod) {
    const k = klicKodu_(kod);
    return k ? podleKodu[k] || podleCisla[k] || null : null;
  };
  hledej.pridej = function (r) {
    podleKodu[klicKodu_(r.ean)] = r;
    if (!podleCisla[klicKodu_(r.cislo_polozky)]) podleCisla[klicKodu_(r.cislo_polozky)] = r;
  };
  return hledej;
}

/** Čárový kód, pod kterým se zboží eviduje: z číselníku (u položky bez čárového kódu číslo položky), jinak naskenovaný. */
function kanonickyKod_(polozka, naskenovany) {
  if (!polozka) return normalizujKod_(naskenovany);
  return normalizujKod_(polozka.ean) || normalizujKod_(polozka.cislo_polozky);
}

function najdiLokaci_(radky, podnik, kod) {
  return radky.filter(function (r) { return text_(r.podnik) === podnik && normalizujKod_(r.kod) === kod; })[0] || null;
}

/** MM/RR → {text: 'MM/RR', datum: poslední den měsíce}, nebo null. */
function parsujExpiraci_(text) {
  const m = /^(\d{1,2})\/(\d{2})$/.exec(text_(text));
  if (!m) return null;
  const mesic = Number(m[1]);
  if (mesic < 1 || mesic > 12) return null;
  return { text: ('0' + mesic).slice(-2) + '/' + m[2], datum: new Date(2000 + Number(m[2]), mesic, 0) };
}

/** Expirace záznamu jako MM/RR – ze sloupce expirace_text, jinak z data. */
function textExpirace_(zaznam) {
  const t = zaznam.expirace_text;
  if (typeof t === 'string' && /^\d{2}\/\d{2}$/.test(t.trim())) return t.trim();
  return zaznam.expirace instanceof Date
    ? Utilities.formatDate(zaznam.expirace, Session.getScriptTimeZone(), 'MM/yy') : '';
}

/** Záznamy bez stavu se berou jako „Na lokaci“. */
function jeNaLokaci_(zaznam) {
  const s = text_(zaznam.stav);
  return !s || s === STAV.NA_LOKACI;
}

/** Šarže jako text: oříznutá, velkými písmeny, mezery uvnitř sloučené (prázdná = bez šarže). */
function normalizujSarzi_(hodnota) {
  return text_(hodnota).replace(/\s+/g, ' ').toUpperCase().slice(0, MAX_SARZE);
}

/**
 * Klíč záznamu: lokace + kód zboží + expirace + šarže (podnik se filtruje zvlášť). Prázdná šarže = stejné chování
 * jako před 0.5.1 – stávající záznamy bez šarže mají klíč beze změny.
 */
function klicZaznamu_(lokace, ean, expiraceText, sarze) {
  return normalizujKod_(lokace) + '|' + klicKodu_(ean) + '|' + expiraceText + '|' + normalizujSarzi_(sarze);
}

/** Počet kusů: celé nezáporné číslo, jinak prázdné. */
function cisloKs_(hodnota) {
  if (hodnota === '' || hodnota === null || hodnota === undefined) return '';
  const n = Math.round(Number(String(hodnota).replace(',', '.')));
  return isFinite(n) && n >= 0 ? n : '';
}

function zacatekDne_(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Čas kontroly z čtečky: ne v budoucnu a nejvýš ZPETNY_ZAPIS_DNI zpět, jinak čas přijetí. */
function casDavky_(iso, ted) {
  const d = new Date(iso);
  if (isNaN(d.getTime()) || d > ted || ted - d > ZPETNY_ZAPIS_DNI * DEN_MS) return ted;
  return d;
}

/** Záznam pro čtečku (jen to, co potřebuje). */
function zaznamProKlienta_(r) {
  return {
    id: text_(r.id),
    lokace: text_(r.lokace),
    ean: text_(r.ean),
    cislo_polozky: text_(r.cislo_polozky),
    expirace: textExpirace_(r),
    sarze: normalizujSarzi_(r.sarze),
    pocet_ks: r.pocet_ks === '' || r.pocet_ks === null ? null : Number(r.pocet_ks),
    overil: text_(r.overil),
    overeno: r.overeno instanceof Date ? r.overeno.toISOString() : null,
    poznamka: text_(r.poznamka),
    foto_url: text_(r.foto_url),
    k_doplneni: jeAno_(r.k_doplneni)
  };
}

/**
 * Řádky listu Kontroly s časem od `od` (včetně). Čte od konce po blocích – log se nikdy nemaže a roste.
 * Řádky přibývají podle času přijetí a čas kontroly je nejvýš ZPETNY_ZAPIS_DNI starší,
 * proto se čtení zastaví u řádku staršího než `od` minus tato rezerva.
 */
function kontrolyOd_(od) {
  const list = list_('Kontroly');
  const hlavicka = hlavickaListu_(list);
  const iCas = hlavicka.indexOf('cas');
  const hranice = od.getTime() - ZPETNY_ZAPIS_DNI * DEN_MS;
  const vysledek = [];
  let konec = list.getLastRow();
  while (konec >= 2) {
    const zacatek = Math.max(2, konec - 499);
    const hodnoty = list.getRange(zacatek, 1, konec - zacatek + 1, hlavicka.length).getValues();
    for (let i = hodnoty.length - 1; i >= 0; i--) {
      const cas = hodnoty[i][iCas];
      if (!(cas instanceof Date)) continue;
      if (cas.getTime() < hranice) return vysledek;
      if (cas >= od) {
        const o = {};
        hlavicka.forEach(function (h, j) { if (h) o[h] = hodnoty[i][j]; });
        vysledek.push(o);
      }
    }
    konec = zacatek - 1;
  }
  return vysledek;
}

/** Kolik lokací má uživatel v podniku započteno v den `den` (podle již zapsaných kontrol). */
function pocetZapoctenych_(kontroly, podnik, jmeno, den) {
  const konec = new Date(den.getTime() + DEN_MS);
  return kontroly.filter(function (k) {
    return jeAno_(k.zapocteno) && text_(k.podnik) === podnik
      && text_(k.uzivatel).toLowerCase() === jmeno.toLowerCase() && k.cas >= den && k.cas < konec;
  }).length;
}

/* ---------- Akce API ---------- */

/** Evidované záznamy „Na lokaci“ na jedné lokaci. */
function akceLokaceNacti_(data) {
  const podnik = overPodnik_(data.podnik);
  const kod = overKodLokace_(data.kod);
  const lokace = najdiLokaci_(nactiList_('Lokace').radky, podnik, kod);
  const zaznamy = nactiList_('Zaznamy').radky
    .filter(function (r) { return text_(r.podnik) === podnik && normalizujKod_(r.lokace) === kod && jeNaLokaci_(r); })
    .map(zaznamProKlienta_);
  return {
    kod: lokace ? text_(lokace.kod) : kod,
    existuje: !!lokace,
    k_overeni: lokace ? jeAno_(lokace.k_overeni) : true,
    zaznamy: zaznamy,
    nacteno: new Date().toISOString()
  };
}

/** Dlaždice Domů: počet dnes započtených lokací přihlášeného uživatele a jeho otevřených úkolů v podniku. */
function akceKontrolyDnes_(data, uzivatel) {
  const podnik = overPodnik_(data.podnik);
  const dnes = zacatekDne_(new Date());
  return {
    zapocteno: pocetZapoctenych_(kontrolyOd_(dnes), podnik, uzivatel.jmeno, dnes),
    ukoly: mojeOtevreneUkoly_(podnik, uzivatel.jmeno).length
  };
}

/**
 * Dokončení lokace – jedna dávka ze čtečky:
 * {id_davky, podnik, lokace, typ: 'hotovo'|'bez_zbozi', cas, radky: [{akce, id, …}]}.
 * Akce řádků: 'potvrzeno', 'není na lokaci', 'změna' (expirace, pocet_ks, poznamka, stav, foto_url), 'nový'.
 * Stejná dávka poslaná znovu (výpadek signálu) vrátí původní výsledek a nic nezdvojí.
 */
function akceLokaceDokonci_(data, uzivatel) {
  const podnik = overPodnik_(data.podnik);
  const kod = overKodLokace_(data.lokace);
  const idDavky = text_(data.id_davky);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(idDavky)) throw chyba_('Chybí ID dávky.');
  if (['hotovo', 'bez_zbozi'].indexOf(data.typ) < 0) throw chyba_('Neznámý typ dokončení lokace: ' + data.typ);
  const radky = Array.isArray(data.radky) ? data.radky : [];
  if (radky.length > 500) throw chyba_('Dávka je příliš velká.');

  return sZamkem_(function () {
    zajistiSloupce_('Kontroly');
    zajistiSloupce_('Zaznamy'); // sloupec sarze (0.5.1) i bez spuštění setupu – jinak by se šarže nezapsala
    const zpracovana = zpracovanaDavka_(idDavky, function (radkyKontrol) {
      return vysledekDavkyZRadku_(radkyKontrol, podnik, uzivatel.jmeno);
    });
    if (zpracovana) return zpracovana;

    const ted = new Date();
    const vysledek = zpracujDavku_(podnik, kod, data.typ, radky, casDavky_(data.cas, ted), uzivatel.jmeno, ted, idDavky);
    SpreadsheetApp.flush();
    ulozDavkuDoCache_(idDavky, vysledek);
    return vysledek;
  });
}

/* ---------- Idempotence dávek (opakované odeslání z offline fronty nic nezdvojí) ---------- */

/**
 * Výsledek už zpracované dávky / akce, nebo null. Hledá se v CacheService (6 h), u starých dávek v jednom klíči
 * Script Properties (do verze 0.4.4) a nakonec ve sloupci Kontroly.id_davky (TextFinder – nečte celý list);
 * z nalezených řádků výsledek sestaví `sestav(radky)`.
 */
function zpracovanaDavka_(idDavky, sestav) {
  const klic = PREFIX_DAVKY + idDavky;
  try {
    const vCache = CacheService.getScriptCache().get(klic);
    if (vCache) return JSON.parse(vCache);
  } catch (e) { /* cache je jen zrychlení */ }
  const stara = PropertiesService.getScriptProperties().getProperty(klic);
  if (stara) return JSON.parse(stara).vysledek;
  const radky = radkyDavky_(idDavky);
  return radky.length ? sestav(radky) : null;
}

function ulozDavkuDoCache_(idDavky, vysledek) {
  try {
    CacheService.getScriptCache().put(PREFIX_DAVKY + idDavky, JSON.stringify(vysledek), CACHE_DAVKY_S);
  } catch (e) { /* idempotenci drží i list Kontroly */ }
}

/** Řádky listu Kontroly s daným id_davky (zapisují se pohromadě, čte se jen jejich úsek). */
function radkyDavky_(idDavky) {
  const list = list_('Kontroly');
  const hlavicka = hlavickaListu_(list);
  const c = hlavicka.indexOf('id_davky');
  const posledni = list.getLastRow();
  if (c < 0 || posledni < 2) return [];
  const nalezy = list.getRange(2, c + 1, posledni - 1, 1).createTextFinder(idDavky).matchEntireCell(true).findAll();
  if (!nalezy.length) return [];
  const cisla = nalezy.map(function (r) { return r.getRow(); });
  const od = Math.min.apply(null, cisla);
  const hodnoty = list.getRange(od, 1, Math.max.apply(null, cisla) - od + 1, hlavicka.length).getValues();
  return hodnoty.map(function (r) {
    const o = {};
    hlavicka.forEach(function (h, j) { if (h) o[h] = r[j]; });
    return o;
  }).filter(function (o) { return text_(o.id_davky) === idDavky; });
}

/** Výsledek dávky z jejích řádků v Kontroly (když výsledek už není v cache) – souhrn, započtení, dnešní počet. */
function vysledekDavkyZRadku_(radky, podnik, jmeno) {
  const souhrn = { potvrzeno: 0, neni: 0, zmena: 0, novy: 0, vydano: 0, zlikvidovano: 0, preskoceno: 0 };
  const podleAkce = { 'potvrzeno': 'potvrzeno', 'není na lokaci': 'neni', 'změna': 'zmena', 'nový': 'novy',
    'vydáno': 'vydano', 'zlikvidováno': 'zlikvidovano' };
  radky.forEach(function (r) { if (podleAkce[text_(r.akce)]) souhrn[podleAkce[text_(r.akce)]]++; });
  const dnes = zacatekDne_(new Date());
  return {
    lokace: text_(radky[0].lokace), zapocteno: radky.some(function (r) { return jeAno_(r.zapocteno); }),
    dnes: pocetZapoctenych_(kontrolyOd_(dnes), podnik, jmeno, dnes), nova_lokace: false, souhrn: souhrn,
    ukoly_splnene: [], opakovano: true
  };
}

function zpracujDavku_(podnik, kod, typ, radky, cas, jmeno, ted, idDavky) {
  const lokace = najdiLokaci_(nactiList_('Lokace').radky, podnik, kod);
  const kodLokace = lokace ? text_(lokace.kod) : kod;

  const zaznamy = nactiList_('Zaznamy');
  const vsechnaId = {};
  const podleId = {};
  const podleKlice = {};
  zaznamy.radky.forEach(function (r) {
    vsechnaId[text_(r.id)] = true;
    if (text_(r.podnik) !== podnik) return;
    podleId[text_(r.id)] = r;
    const k = klicZaznamu_(r.lokace, r.ean, textExpirace_(r), r.sarze);
    if (!podleKlice[k] || jeNaLokaci_(r)) podleKlice[k] = r;
  });

  const radkyPolozek = nactiList_('Polozky').radky;
  const najdiPolozku = hledaniPolozek_(radkyPolozek, podnik);
  const nazevPodleCisla = {};
  radkyPolozek.forEach(function (r) {
    if (text_(r.podnik) === podnik && text_(r.nazev)) nazevPodleCisla[klicCisla_(r.cislo_polozky)] = text_(r.nazev);
  });

  const zmenene = [];
  const noveZaznamy = [];
  const novePolozky = [];
  const kontroly = [];
  const souhrn = { potvrzeno: 0, neni: 0, zmena: 0, novy: 0, vydano: 0, zlikvidovano: 0, preskoceno: 0 };

  const uloz = function (r) {
    if (r._radek && zmenene.indexOf(r) < 0) zmenene.push(r);
  };
  const zmenil = function (r) {
    r.zmenil = jmeno;
    r.zmeneno = cas;
  };
  const zaloguj = function (akce, r, poznamka) {
    kontroly.push({ akce: akce, id_zaznamu: r ? text_(r.id) : '', pocet_ks: r ? r.pocet_ks : '', poznamka: poznamka || '' });
  };

  const upravZaznam = function (r, radek) {
    const poznamky = [];
    // Expirace a šarže tvoří klíč záznamu – mění se spolu a jen když nový klíč na lokaci ještě není.
    const puvodniExp = textExpirace_(r);
    const puvodniSarze = normalizujSarzi_(r.sarze);
    let novaExp = null;
    if (radek.expirace !== undefined && radek.expirace !== null && radek.expirace !== '') {
      const exp = parsujExpiraci_(radek.expirace);
      if (!exp) poznamky.push('neplatná expirace ' + text_(radek.expirace) + ' – nezměněna');
      else if (exp.text !== puvodniExp) novaExp = exp;
    }
    // Čtečka posílá šarži jen, když ji uživatel změnil (prázdná = šarži smazat).
    const sarze = radek.sarze !== undefined && radek.sarze !== null ? normalizujSarzi_(radek.sarze) : puvodniSarze;
    const novaSarze = sarze !== puvodniSarze;
    if (novaExp || novaSarze) {
      const cilExp = novaExp ? novaExp.text : puvodniExp;
      const novyKlic = klicZaznamu_(kod, r.ean, cilExp, sarze);
      const jiny = podleKlice[novyKlic];
      if (jiny && jiny !== r && jeNaLokaci_(jiny)) {
        poznamky.push([novaExp ? 'expirace ' + cilExp : '', novaSarze ? 'šarže ' + (sarze || '(bez šarže)') : '']
          .filter(String).join(' a ') + ' už na lokaci je – nezměněna');
      } else {
        const staryKlic = klicZaznamu_(kod, r.ean, puvodniExp, puvodniSarze);
        if (podleKlice[staryKlic] === r) delete podleKlice[staryKlic];
        podleKlice[novyKlic] = r;
        if (novaExp) {
          r.expirace = novaExp.datum;
          r.expirace_text = novaExp.text;
          poznamky.push('expirace ' + puvodniExp + ' → ' + novaExp.text);
        }
        if (novaSarze) {
          r.sarze = sarze;
          poznamky.push('šarže ' + (puvodniSarze || '–') + ' → ' + (sarze || '–'));
        }
      }
    }
    if (radek.pocet_ks !== undefined) r.pocet_ks = cisloKs_(radek.pocet_ks);
    // Čtečka posílá poznámku jen, když ji uživatel změnil – pak patří i do Kontroly.
    if (radek.poznamka !== undefined) {
      r.poznamka = text_(radek.poznamka).slice(0, 500);
      poznamky.push(r.poznamka ? 'pozn.: ' + r.poznamka : 'poznámka smazána');
    }
    if (text_(radek.foto_url)) r.foto_url = text_(radek.foto_url);

    const stav = text_(radek.stav);
    let akce;
    if (stav === STAV.VYDANO || stav === STAV.ZLIKVIDOVANO) {
      r.stav = stav;
      akce = stav === STAV.VYDANO ? 'vydáno' : 'zlikvidováno';
      souhrn[stav === STAV.VYDANO ? 'vydano' : 'zlikvidovano']++;
    } else {
      r.stav = STAV.NA_LOKACI;
      r.overil = jmeno;
      r.overeno = cas;
      akce = 'změna';
      souhrn.zmena++;
    }
    zmenil(r);
    uloz(r);
    zaloguj(akce, r, poznamky.join('; '));
  };

  const pridejZaznam = function (radek) {
    // Kód zboží se hledá v čárových kódech i číslech položek; záznam dostane čárový kód z číselníku
    // (sken s úvodní nulou nebo číslem položky najde stejnou položku – nevznikne druhý klíč).
    const znamy = najdiPolozku(radek.ean);
    const ean = kanonickyKod_(znamy, radek.ean);
    const exp = parsujExpiraci_(radek.expirace);
    if (!jeKodZbozi_(ean) || !exp) {
      souhrn.preskoceno++;
      return;
    }
    const ks = cisloKs_(radek.pocet_ks);
    const poznamka = text_(radek.poznamka).slice(0, 500);
    const foto = text_(radek.foto_url);

    const sarze = normalizujSarzi_(radek.sarze);
    // Klíč podnik + lokace + kód zboží + expirace + šarže je jedinečný – existující záznam se potvrdí, případně vrátí
    // na lokaci.
    const existujici = podleKlice[klicZaznamu_(kod, ean, exp.text, sarze)];
    if (existujici) {
      const bylNaLokaci = jeNaLokaci_(existujici);
      if (!bylNaLokaci || ks !== '' || poznamka || foto) zmenil(existujici);
      existujici.stav = STAV.NA_LOKACI;
      existujici.overil = jmeno;
      existujici.overeno = cas;
      if (ks !== '') existujici.pocet_ks = ks;
      if (poznamka) existujici.poznamka = poznamka;
      if (foto) existujici.foto_url = foto;
      uloz(existujici);
      zaloguj(bylNaLokaci ? 'potvrzeno' : 'nový', existujici, poznamka ? 'pozn.: ' + poznamka : '');
      souhrn[bylNaLokaci ? 'potvrzeno' : 'novy']++;
      return;
    }

    let polozka = najdiPolozku(ean);
    const cislo = polozka ? text_(polozka.cislo_polozky) : text_(radek.cislo_polozky).toUpperCase();
    if (!cislo) {
      souhrn.preskoceno++;
      return;
    }
    if (!polozka) {
      // Neznámý kód zboží – do číselníku k doplnění (název převezme od stejného čísla položky, je-li).
      polozka = { podnik: podnik, ean: ean, cislo_polozky: cislo, nazev: nazevPodleCisla[klicCisla_(cislo)] || '',
        aktivni: true, zdroj: 'rucni', k_doplneni: true };
      novePolozky.push(polozka);
      najdiPolozku.pridej(polozka);
    }

    const id = /^[a-f0-9]{12}$/.test(text_(radek.id)) && !vsechnaId[text_(radek.id)] ? text_(radek.id) : noveId_();
    vsechnaId[id] = true;
    const r = {
      id: id, podnik: podnik, lokace: kodLokace, ean: ean, cislo_polozky: cislo,
      expirace: exp.datum, expirace_text: exp.text, pocet_ks: ks, stav: STAV.NA_LOKACI,
      zalozil: jmeno, zalozeno: cas, overil: jmeno, overeno: cas, zmenil: '', zmeneno: '',
      poznamka: poznamka, foto_url: foto, k_doplneni: jeAno_(polozka.k_doplneni), sarze: sarze
    };
    noveZaznamy.push(r);
    podleId[id] = r;
    podleKlice[klicZaznamu_(kod, ean, exp.text, sarze)] = r;
    zaloguj('nový', r, poznamka ? 'pozn.: ' + poznamka : '');
    souhrn.novy++;
  };

  radky.forEach(function (radek) {
    const akce = text_(radek && radek.akce);
    if (akce === 'nový') {
      pridejZaznam(radek);
      return;
    }
    const r = podleId[text_(radek && radek.id)];
    // Záznam z jiné lokace nebo mezitím smazaný řádek – přeskočit, zbytek dávky se zpracuje.
    if (!r || normalizujKod_(r.lokace) !== kod) {
      souhrn.preskoceno++;
      return;
    }
    if (akce === 'potvrzeno') {
      if (!jeNaLokaci_(r)) zmenil(r);
      r.stav = STAV.NA_LOKACI;
      r.overil = jmeno;
      r.overeno = cas;
      uloz(r);
      zaloguj('potvrzeno', r);
      souhrn.potvrzeno++;
    } else if (akce === 'není na lokaci') {
      r.stav = STAV.NENI;
      zmenil(r);
      uloz(r);
      zaloguj('není na lokaci', r);
      souhrn.neni++;
    } else if (akce === 'změna') {
      upravZaznam(r, radek);
    } else {
      souhrn.preskoceno++;
    }
  });

  if (typ === 'bez_zbozi' || !kontroly.length) {
    kontroly.unshift({ akce: 'bez expiračního zboží', id_zaznamu: '', pocet_ks: '', poznamka: '' });
  }

  // Započtení: první dokončená kontrola této lokace tímto uživatelem v daném dni.
  const den = zacatekDne_(cas);
  const dnes = zacatekDne_(ted);
  const posledni = kontrolyOd_(den < dnes ? den : dnes);
  const konecDne = new Date(den.getTime() + DEN_MS);
  const uzZapocteno = posledni.some(function (k) {
    return jeAno_(k.zapocteno) && text_(k.podnik) === podnik && normalizujKod_(k.lokace) === kod
      && text_(k.uzivatel).toLowerCase() === jmeno.toLowerCase() && k.cas >= den && k.cas < konecDne;
  });
  // Dokončená lokace (kýmkoliv) se odškrtne ve všech otevřených úkolech podniku.
  const ukoly = odskrtniLokaciVUkolech_(podnik, kod, jmeno, cas);
  kontroly.forEach(function (k, i) {
    k.id = noveId_();
    k.cas = cas;
    k.uzivatel = jmeno;
    k.podnik = podnik;
    k.lokace = kodLokace;
    k.id_ukolu = ukoly.ids.join(',');
    k.id_davky = idDavky || '';
    k.zapocteno = i === 0 && !uzZapocteno;
  });

  if (!lokace) {
    pridejRadky_('Lokace', [Object.assign({ podnik: podnik, kod: kod, aktivni: true, k_overeni: true }, rozlozKodLokace_(kod))]);
  }
  pridejRadky_('Polozky', novePolozky);
  zapisRadky_(zaznamy, zmenene);
  pridejRadky_('Zaznamy', noveZaznamy);
  pridejRadky_('Kontroly', kontroly);

  const dnesPocet = pocetZapoctenych_(posledni, podnik, jmeno, dnes)
    + (!uzZapocteno && den.getTime() === dnes.getTime() ? 1 : 0);
  return {
    lokace: kodLokace, zapocteno: !uzZapocteno, dnes: dnesPocet, nova_lokace: !lokace, souhrn: souhrn,
    ukoly_splnene: ukoly.splnene
  };
}

/**
 * Vydáno / Zlikvidováno mimo kontrolu lokace (obrazovka Blíží se expirace) – smí kdokoliv.
 * {id_akce, podnik, id, stav, cas}. Zapíše se do Kontroly (bez započtení). Opakované odeslání nic nezdvojí.
 */
function akceZaznamStav_(data, uzivatel) {
  const podnik = overPodnik_(data.podnik);
  const idAkce = text_(data.id_akce);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(idAkce)) throw chyba_('Chybí ID akce.');
  const stav = text_(data.stav);
  if (stav !== STAV.VYDANO && stav !== STAV.ZLIKVIDOVANO) throw chyba_('Neplatný stav: ' + stav);

  return sZamkem_(function () {
    zajistiSloupce_('Kontroly');
    const zpracovana = zpracovanaDavka_(idAkce, function (radky) {
      return { id: text_(radky[0].id_zaznamu), stav: text_(radky[0].akce) === 'vydáno' ? STAV.VYDANO : STAV.ZLIKVIDOVANO,
        lokace: text_(radky[0].lokace), opakovano: true };
    });
    if (zpracovana) return zpracovana;

    const ted = new Date();
    const cas = casDavky_(data.cas, ted);
    const zaznamy = nactiList_('Zaznamy');
    const r = zaznamy.radky.filter(function (x) { return text_(x.id) === text_(data.id) && text_(x.podnik) === podnik; })[0];
    if (!r) throw chyba_('Záznam neexistuje (mohl být mezitím smazán).');
    r.stav = stav;
    r.zmenil = uzivatel.jmeno;
    r.zmeneno = cas;
    zapisRadky_(zaznamy, [r]);
    pridejRadky_('Kontroly', [{
      id: noveId_(), cas: cas, uzivatel: uzivatel.jmeno, podnik: podnik, lokace: text_(r.lokace), id_zaznamu: text_(r.id),
      akce: stav === STAV.VYDANO ? 'vydáno' : 'zlikvidováno', pocet_ks: r.pocet_ks, poznamka: POZNAMKA_BLIZI_SE,
      id_ukolu: '', zapocteno: false, id_davky: idAkce
    }]);
    const vysledek = { id: text_(r.id), stav: stav, lokace: text_(r.lokace) };
    SpreadsheetApp.flush();
    ulozDavkuDoCache_(idAkce, vysledek);
    return vysledek;
  });
}
