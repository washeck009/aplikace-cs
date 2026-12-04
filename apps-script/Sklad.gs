/**
 * Konfigurace skladu: podniky (list Podniky) a zapnuté moduly (list Moduly).
 * Každý sklad má vlastní tabulku a vlastní Apps Script se stejným kódem – tyto listy jsou to, čím se sklady liší.
 * Mění je **jen vlastník přímo v tabulce** (admin skladu do tabulky přístup nemá); aplikace je jen čte.
 * Bez listů (starší tabulka před spuštěním setupu) platí výchozí hodnoty – stejné, jaké setup do listů zapíše.
 */

const KLIC_CACHE_SKLADU = 'sklad_konfigurace';
const KOD_PODNIKU = /^[A-Z0-9]{2,10}$/;
const BARVA = /^#[0-9a-fA-F]{6}$/;

/**
 * {podniky: [{kod, nazev, barva, barva_text, poradi}], moduly: {modul: true/false}} – krátce v cache
 * (změna v listu ji smaže přes onEdit, jinak platí do CACHE_SKLADU_S).
 */
function konfiguraceSkladu_() {
  const cache = CacheService.getScriptCache();
  try {
    const ulozena = cache.get(KLIC_CACHE_SKLADU);
    if (ulozena) return JSON.parse(ulozena);
  } catch (e) { /* cache je jen zrychlení */ }

  const ss = SpreadsheetApp.getActive();
  let podniky = [];
  if (ss.getSheetByName('Podniky')) {
    nactiList_('Podniky').radky.forEach(function (r) {
      const kod = text_(r.kod).toUpperCase();
      if (!KOD_PODNIKU.test(kod) || !jeAno_(r.aktivni, true)) return;
      if (podniky.some(function (p) { return p.kod === kod; })) return;
      const vychozi = VYCHOZI_PODNIKY[kod] || {};
      podniky.push({
        kod: kod,
        nazev: text_(r.nazev) || vychozi.nazev || kod,
        barva: BARVA.test(text_(r.barva)) ? text_(r.barva) : (vychozi.barva || '#555555'),
        barva_text: BARVA.test(text_(r.barva_text)) ? text_(r.barva_text) : (vychozi.barva_text || '#ffffff'),
        poradi: typeof r.poradi === 'number' ? r.poradi : (Number(text_(r.poradi)) || 99)
      });
    });
  }
  // Bez listu (nebo bez jediného aktivního podniku) výchozí podniky jako v setupu – aplikace nesmí zůstat bez podniku.
  if (!podniky.length) podniky = vychoziPodnikySkladu_();
  podniky.sort(function (a, b) { return a.poradi - b.poradi || a.kod.localeCompare(b.kod); });

  const zListu = {};
  if (ss.getSheetByName('Moduly')) {
    nactiList_('Moduly').radky.forEach(function (r) { if (text_(r.modul)) zListu[text_(r.modul)] = r.zapnuto; });
  }
  const moduly = {};
  MODULY_SKLADU.forEach(function (m) {
    moduly[m.modul] = m.modul in zListu ? jeAno_(zListu[m.modul], m.vychozi) : !!m.vychozi;
  });

  const konfigurace = { podniky: podniky, moduly: moduly, zarizeni: nactiNastaveniSkladu_() };
  try {
    cache.put(KLIC_CACHE_SKLADU, JSON.stringify(konfigurace), CACHE_SKLADU_S);
  } catch (e) { /* cache je jen zrychlení */ }
  return konfigurace;
}

/**
 * Výchozí podniky tabulky bez listu Podniky: DEK vždy, STA jen když pro něj už jsou řádky v Nastaveni (tabulka CS2
 * z doby před více sklady). Nová tabulka tak nikdy nedostane Stachemu.
 */
function vychoziPodnikySkladu_() {
  const kody = ['DEK'];
  if (SpreadsheetApp.getActive().getSheetByName('Nastaveni')
      && nactiList_('Nastaveni').radky.some(function (r) { return text_(r.podnik) === 'STA'; })) {
    kody.push('STA');
  }
  return kody.map(function (kod) {
    const p = VYCHOZI_PODNIKY[kod];
    return { kod: kod, nazev: p.nazev, barva: p.barva, barva_text: p.barva_text, poradi: p.poradi };
  });
}

/**
 * Nastavení celého skladu (řádky Nastaveni s podnikem SKLAD): {vyzadovat: bool, limit: číslo}. Chybějící řádek =
 * výchozí hodnota z NASTAVENI_SKLADU (vyžadování vypnuté, limit 20).
 */
function nactiNastaveniSkladu_() {
  const n = SpreadsheetApp.getActive().getSheetByName('Nastaveni') ? nactiNastaveni_(PODNIK_SKLAD) : {};
  const limit = Number(n.limit_chybnych_pinu_zarizeni);
  return {
    vyzadovat: jeAno_(n.vyzadovat_zarizeni, false),
    limit: isFinite(limit) && limit >= 1 ? Math.round(limit) : NASTAVENI_SKLADU[1][2]
  };
}

/** {vyzadovat, limit} z cache konfigurace skladu. */
function nastaveniZarizeni_() {
  return konfiguraceSkladu_().zarizeni || nactiNastaveniSkladu_();
}

/** Aktivní podniky skladu v pořadí pro aplikaci. */
function podnikySkladu_() {
  return konfiguraceSkladu_().podniky;
}

/** {kod: nazev} aktivních podniků skladu. */
function podniky_() {
  const mapa = {};
  podnikySkladu_().forEach(function (p) { mapa[p.kod] = p.nazev; });
  return mapa;
}

/** Název podniku (neznámý kód vrátí jako kód). */
function nazevPodniku_(kod) {
  return podniky_()[kod] || kod;
}

/** Kódy zapnutých modulů skladu. */
function zapnuteModuly_() {
  const moduly = konfiguraceSkladu_().moduly;
  return Object.keys(moduly).filter(function (m) { return moduly[m]; });
}

function modulZapnut_(modul) {
  return zapnuteModuly_().indexOf(modul) >= 0;
}

/** Co klient potřebuje vědět o skladu (přihlášení, `ja`, `data.zaklad`). */
function infoSkladu_() {
  return { podniky: podnikySkladu_(), moduly: zapnuteModuly_() };
}

function vymazCacheSkladu_() {
  try {
    CacheService.getScriptCache().remove(KLIC_CACHE_SKLADU);
  } catch (e) { /* nic */ }
}

/* ---------- Setup ---------- */

/**
 * Setup: prázdný list Podniky naplní výchozími podniky (CS2 DEK + STA se současnými barvami, nová tabulka jen DEK).
 * Existující řádky nemění – další podniky a jejich barvy upravuje vlastník přímo v listu. Volat pod zámkem.
 */
function doplnPodniky_() {
  if (nactiList_('Podniky').radky.length) return;
  pridejRadky_('Podniky', vychoziPodnikySkladu_().map(function (p) {
    return { kod: p.kod, nazev: p.nazev, barva: p.barva, barva_text: p.barva_text, poradi: p.poradi, aktivni: true };
  }));
  vymazCacheSkladu_();
}

/** Setup: doplní do listu Moduly chybějící moduly (zapnuto podle výchozí hodnoty); existující řádky nemění. */
function doplnModuly_() {
  const existujici = {};
  nactiList_('Moduly').radky.forEach(function (r) { existujici[text_(r.modul)] = true; });
  pridejRadky_('Moduly', MODULY_SKLADU.filter(function (m) { return !existujici[m.modul]; }).map(function (m) {
    return { modul: m.modul, zapnuto: !!m.vychozi, popis: m.popis };
  }));
  vymazCacheSkladu_();
}

/* ---------- Menu a úpravy v tabulce ---------- */

/** Menu Aplikace CS → Moduly skladu: otevře list Moduly a vysvětlí, jak modul zapnout / vypnout. */
function menuModuly() {
  const ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName('Moduly')) {
    sZamkem_(function () {
      zalozListy_();
      doplnModuly_();
    });
  }
  ss.setActiveSheet(ss.getSheetByName('Moduly'));
  oznam_('Moduly skladu: ve sloupci „zapnuto“ napiš TRUE (zapnuto) nebo FALSE (vypnuto).\n\n'
    + 'Vypnutý modul zmizí čtečkám i v řízení (dlaždice, obrazovky, oprávnění ve Správě) a server jeho akce odmítne. '
    + 'Změna platí hned; čtečka ji uvidí po dalším přihlášení nebo otevření aplikace.\n\n'
    + 'Podniky skladu (kód, název, barvy, pořadí, aktivní) jsou v listu Podniky. Nový podnik: přidej řádek a spusť setup '
    + '(doplní jeho nastavení).');
}

/**
 * Jednoduchý spouštěč při úpravě tabulky: změna v listu Podniky, Moduly, Nastaveni, Opravneni nebo Zarizeni platí
 * v aplikaci hned
 * (jinak až po vypršení cache). Simple trigger – nesmí volat nic, co potřebuje autorizaci.
 */
function onEdit(e) {
  try {
    const nazev = e && e.range ? e.range.getSheet().getName() : '';
    if (nazev === 'Podniky' || nazev === 'Moduly' || nazev === 'Nastaveni') vymazCacheSkladu_();
    if (nazev === 'Opravneni') vymazCacheOpravneni_();
    if (nazev === 'Zarizeni') vymazCacheZarizeni_();
  } catch (err) { /* úprava tabulky nesmí skončit chybou */ }
}
