/**
 * Menu v tabulce, založení listů a správa uživatelů přes dialogy.
 * Dialogy fungují jen při spuštění z menu v tabulce (ne z editoru Apps Scriptu).
 */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Aplikace CS')
    .addItem('Založit / doplnit listy (setup)', 'menuSetup')
    .addSeparator()
    .addItem('Přidat uživatele', 'menuPridatUzivatele')
    .addItem('Resetovat PIN / odemknout uživatele', 'menuResetovatPin')
    .addItem('Registrační kód zařízení', 'menuRegistracniKod')
    .addItem('Zkontrolovat sdílení', 'menuSdileni')
    .addSeparator()
    .addItem('Převod z AppSheetu (Stachema)', 'menuPrevodAppSheet')
    .addSeparator()
    .addItem('Povolit fotky (Google Disk)', 'menuFotky')
    .addItem('Moduly skladu', 'menuModuly')
    .addSeparator()
    .addItem('Plánovač – spustit teď', 'menuPlanovacTed')
    .addItem('Plánovač – zapnout denní spouštění (5:30)', 'menuInstalovatPlanovac')
    .addToUi();
}

/**
 * Vyžádá oprávnění ke Google Disku a založí složky na fotky podniků skladu (pokud nejsou).
 * Bez tohoto povolení webová aplikace fotky nenahraje.
 */
function menuFotky() {
  const slozky = podnikySkladu_().map(function (p) {
    return p.nazev + ': ' + slozkaFotek_(p.kod).getName();
  });
  oznam_('Fotky jsou povolené. Složky na Google Disku:\n' + slozky.join('\n'));
}

function menuSetup() {
  setup();
}

/**
 * Založí chybějící listy a sloupce, podniky a moduly skladu (jen když chybí), doplní výchozí nastavení podniků
 * a pokud ještě není žádný admin, založí prvního (jméno přes dialog nebo parametr; PIN si nastaví při prvním
 * přihlášení – `pinAdmina` jen pro testy). Spouštět lze opakovaně – nic existujícího nepřepíše.
 */
function setup(jmenoAdmina, pinAdmina) {
  const varovani = [];
  sZamkem_(function () {
    zalozListy_();
    // Podniky před nastavením: výchozí podniky se poznají podle řádků STA v Nastaveni (CS2), nová tabulka jen DEK.
    doplnPodniky_();
    doplnModuly_();
    vymazCacheSkladu_();
    doplnNastaveni_();
    doplnOpravneni_();
    doplnOknaPinu_();
    try {
      zajistiPepr_(); // klíč PINů (pin_pepr) ve Script Properties – nikdy v tabulce
    } catch (e) {
      varovani.push(e.message);
    }
  });
  uklidVlastnosti_(); // prošlé tokeny a záznamy dávek ze Script Properties (do verze 0.4.4)
  varovani.push.apply(varovani, zkontrolujSdileni_());
  const poznamka = varovani.length ? '\n\n⚠ ' + varovani.join('\n\n⚠ ') : '';

  const maAdmina = nactiList_('Uzivatele').radky.some(function (u) {
    return roleUzivatele_(u) === 'admin' && jeAno_(u.aktivni, true);
  });
  if (maAdmina) {
    oznam_('Listy a nastavení jsou v pořádku. Administrátor už existuje.' + poznamka);
    return;
  }

  if (typeof jmenoAdmina !== 'string') {
    const ui = uiNeboChyba_();
    jmenoAdmina = zeptejSe_(ui, 'První administrátor', 'Jméno administrátora (tak, jak se bude zobrazovat v aplikaci):');
    if (jmenoAdmina === null) return;
  }
  try {
    pridejUzivatele_(jmenoAdmina, 'admin', pinAdmina);
  } catch (e) {
    oznam_('Administrátor nebyl založen: ' + e.message + ' Spusť setup znovu.');
    return;
  }
  oznam_('Hotovo. Listy jsou založené. Administrátor „' + text_(jmenoAdmina) + '“ si PIN nastaví hned při prvním '
    + 'přihlášení v aplikaci (vybere své jméno → Nastav si PIN) do ' + PIN_OKNO_H + ' hodin – udělej to co nejdřív.' + poznamka);
}

/**
 * Uživatelé bez PINu ze starší verze (bez `pin_nastavit_do`) dostanou okno PIN_OKNO_H od spuštění setupu
 * (rozhodnutí vlastníka, etapa 7). Volat pod zámkem.
 */
function doplnOknaPinu_() {
  const okno = oknoNastaveniPinu_();
  nactiList_('Uzivatele').radky.forEach(function (u) {
    if (!maPin_(u) && !(u.pin_nastavit_do instanceof Date)) upravRadek_('Uzivatele', u._radek, { pin_nastavit_do: okno });
  });
}

/**
 * Kontrola sdílení (setup a menu): tabulka a složky fotek mají mít přístup „Omezený“ a žádné další editory ani čtenáře
 * kromě vlastníka. Nic nemění – vrátí seznam varování s návodem (prázdný = v pořádku).
 */
function zkontrolujSdileni_() {
  const varovani = [];
  const zkontroluj = function (polozka, popis) {
    const pristup = String(polozka.getSharingAccess());
    const vlastnik = polozka.getOwner() ? polozka.getOwner().getEmail() : '';
    const dalsi = polozka.getEditors().concat(polozka.getViewers()).map(function (x) { return x.getEmail(); })
      .filter(function (e, i, a) { return e && e !== vlastnik && a.indexOf(e) === i; });
    if (pristup !== String(DriveApp.Access.PRIVATE)) {
      varovani.push(popis + ': obecný přístup je „' + pristup + '“ (kdo má odkaz). Oprav: Sdílet → Obecný přístup → Omezený.');
    }
    if (dalsi.length) {
      varovani.push(popis + ': sdíleno s ' + dalsi.join(', ') + '. Oprav: Sdílet → u každého Odebrat přístup '
        + '(správci a skladníci pracují jen přes aplikaci).');
    }
  };
  try {
    zkontroluj(DriveApp.getFileById(SpreadsheetApp.getActive().getId()), 'Tabulka');
    nactiList_('Nastaveni').radky.forEach(function (r) {
      if (text_(r.klic) !== 'slozka_fotky_id' || !text_(r.hodnota)) return;
      let slozka = null;
      try {
        slozka = DriveApp.getFolderById(text_(r.hodnota));
      } catch (e) {
        return; // složka neexistuje / nejde otevřít – hlásí Fotky.gs při nahrání
      }
      zkontroluj(slozka, 'Složka fotek (' + nazevPodniku_(text_(r.podnik)) + ')');
    });
  } catch (e) {
    varovani.push('Sdílení se nepodařilo ověřit (' + e.message + '). Spusť Aplikace CS → Povolit fotky (Google Disk) '
      + 'a pak Zkontrolovat sdílení.');
  }
  return varovani;
}

/** Menu Aplikace CS → Zkontrolovat sdílení. */
function menuSdileni() {
  const varovani = zkontrolujSdileni_();
  oznam_(varovani.length ? '⚠ ' + varovani.join('\n\n⚠ ')
    : 'Sdílení je v pořádku: tabulka i složky fotek mají přístup Omezený a nikoho dalšího kromě vlastníka.');
}

/** Založí chybějící listy, doplní chybějící sloupce a nastaví formáty. */
function zalozListy_() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(LISTY).forEach(function (nazev) {
    const list = ss.getSheetByName(nazev) || ss.insertSheet(nazev);
    const stavajici = hlavickaListu_(list);
    const chybi = LISTY[nazev].filter(function (s) { return stavajici.indexOf(s) < 0; });
    if (chybi.length) list.getRange(1, stavajici.length + 1, 1, chybi.length).setValues([chybi]);

    const hlavicka = hlavickaListu_(list);
    list.getRange(1, 1, 1, hlavicka.length).setFontWeight('bold').setBackground('#e6f0fa');
    list.setFrozenRows(1);

    const radku = list.getMaxRows() - 1;
    if (radku < 1) return;
    const formatuj = function (sloupce, format) {
      (sloupce || []).forEach(function (s) {
        const c = hlavicka.indexOf(s);
        if (c >= 0) list.getRange(2, c + 1, radku, 1).setNumberFormat(format);
      });
    };
    formatuj(TEXTOVE_SLOUPCE[nazev], '@');
    formatuj(DATUMOVE_SLOUPCE[nazev], 'd.M.yyyy H:mm');
    formatuj(DATUMOVE_SLOUPCE_BEZ_CASU[nazev], 'd.M.yyyy');
  });

  // Prázdný výchozí list nové tabulky („List 1“, „Sheet1“) už nepotřebujeme.
  ss.getSheets().forEach(function (list) {
    if (!LISTY[list.getName()] && /^(List|Sheet|Hárok)\s?\d+$/.test(list.getName())
        && list.getLastRow() === 0 && ss.getSheets().length > 1) {
      ss.deleteSheet(list);
    }
  });
}

/** Doplní řádky nastavení, které pro aktivní podniky skladu ještě chybí (existující hodnoty nemění). */
function doplnNastaveni_() {
  const existujici = {};
  nactiList_('Nastaveni').radky.forEach(function (r) {
    existujici[text_(r.podnik) + '|' + text_(r.klic)] = true;
  });
  const nove = [];
  podnikySkladu_().forEach(function (p) {
    const podnik = p.kod;
    VYCHOZI_NASTAVENI.forEach(function (n) {
      if (existujici[podnik + '|' + n[0]]) return;
      nove.push({ podnik: podnik, klic: n[0], hodnota: podnik === 'STA' ? n[3] : n[2], popis: n[1] });
    });
  });
  // Nastavení celého skladu (podnik SKLAD): vyžadování registrace zařízení, limit chybných PINů na zařízení.
  NASTAVENI_SKLADU.forEach(function (n) {
    if (!existujici[PODNIK_SKLAD + '|' + n[0]]) nove.push({ podnik: PODNIK_SKLAD, klic: n[0], hodnota: n[2], popis: n[1] });
  });
  pridejRadky_('Nastaveni', nove);
}

const TEXT_ROLI = 'Napiš číslo nebo název role:\n1 = skladník\n2 = vedoucí\n3 = manažer\n4 = admin (správce)';
const CHYBA_PINU = 'PIN musí mít přesně 4 číslice, např. 0427 – bez písmen a mezer.';

/** PIN z dialogu bez mezer (např. „04 27“). */
function upravPin_(pin) {
  return text_(pin).replace(/\s+/g, '');
}

function chybaRole_(role) {
  return (text_(role) ? 'Roli „' + text_(role) + '“ neznám.' : 'Role není vyplněná.')
    + ' Napiš číslo 1–4 (1 skladník, 2 vedoucí, 3 manažer, 4 admin) nebo název role – velká písmena ani háčky nevadí.';
}

/**
 * Najde uživatele podle jména – velikost písmen nevadí, háčky a čárky taky ne (když je shoda jednoznačná).
 * Když ho nenajde, vyhodí srozumitelnou chybu.
 */
function najdiUzivatelePodleJmena_(radky, jmeno) {
  const hledane = text_(jmeno).replace(/\s+/g, ' ').toLowerCase();
  if (!hledane) throw new Error('Jméno je prázdné – napiš jméno uživatele tak, jak je v listu Uzivatele.');
  const presne = radky.filter(function (u) { return text_(u.jmeno).toLowerCase() === hledane; });
  if (presne.length) return presne[0];
  const bez = bezDiakritiky_(hledane);
  const podobne = radky.filter(function (u) { return bezDiakritiky_(u.jmeno).toLowerCase() === bez; });
  if (podobne.length === 1) return podobne[0];
  if (podobne.length > 1) {
    throw new Error('Jménu „' + text_(jmeno) + '“ odpovídá víc uživatelů ('
      + podobne.map(function (u) { return text_(u.jmeno); }).join(', ') + '). Napiš ho přesně i s háčky a čárkami.');
  }
  throw new Error('Uživatel „' + text_(jmeno) + '“ v listu Uzivatele není. Zkontroluj jméno ve sloupci jmeno '
    + '(velká písmena ani háčky nevadí), nebo ho přidej přes Přidat uživatele.');
}

/**
 * Přidá uživatele – jen jméno a role, bez PINu: PIN si uživatel nastaví sám při prvním přihlášení v aplikaci.
 * Role i jako „Skladník“ nebo číslo 1–4. `pin` je nepovinný (jen pro testy a skripty – uloží se hash se solí).
 */
function pridejUzivatele_(jmeno, role, pin) {
  jmeno = text_(jmeno).replace(/\s+/g, ' ');
  const klicRole = normalizujRoli_(role);
  pin = upravPin_(pin);
  if (!jmeno) throw new Error('Jméno je prázdné – napiš jméno, které se bude zobrazovat v aplikaci.');
  if (!klicRole) throw new Error(chybaRole_(role));
  if (pin && !platnyPin_(pin)) throw new Error(CHYBA_PINU);

  sZamkem_(function () {
    zajistiSloupce_('Uzivatele'); // pin_verze, pin_nastavit_do… (bez nich by se hash verze 2 četl jako starý)
    const radky = nactiList_('Uzivatele').radky;
    const existuje = radky.some(function (u) {
      return text_(u.jmeno).toLowerCase() === jmeno.toLowerCase();
    });
    if (existuje) throw new Error('Uživatel „' + jmeno + '“ už v listu Uzivatele je. Zapomenutý PIN vyřeší Resetovat PIN.');
    const h = pin ? hashNovehoPinu_(pin, radky) : { pin_hash: '', pin_salt: '', pin_verze: '' };
    pridejRadky_('Uzivatele', [{
      id: noveId_(),
      jmeno: jmeno,
      role: klicRole,
      pin_hash: h.pin_hash,
      pin_salt: h.pin_salt,
      pin_verze: h.pin_verze,
      aktivni: true,
      chybne_pokusy: 0,
      zamceno_do: '',
      serie_zamku: 0,
      // PIN si nastaví sám – nejpozději do PIN_OKNO_H hodin, pak je potřeba nový reset.
      pin_nastavit_do: pin ? '' : oknoNastaveniPinu_(),
      pin_nastaven: pin ? new Date() : ''
    }]);
  });
}

/** Reset PINu podle jména (menu tabulky): smaže PIN, odemkne účet, odhlásí ze všech zařízení. Vrátí jméno z listu. */
function resetujPin_(jmeno) {
  return sZamkem_(function () {
    const u = najdiUzivatelePodleJmena_(nactiList_('Uzivatele').radky, jmeno);
    resetujPinUzivatele_(u);
    return text_(u.jmeno);
  });
}

function menuPridatUzivatele() {
  const ui = uiNeboChyba_();
  const titulek = 'Nový uživatel';
  const jmeno = zeptejSeDokud_(ui, titulek, 'Jméno (tak, jak se bude zobrazovat v aplikaci):', function (t) {
    return t ? '' : 'Jméno je prázdné.';
  });
  if (jmeno === null) return;
  const role = zeptejSeDokud_(ui, titulek, 'Role pro „' + jmeno + '“. ' + TEXT_ROLI, function (t) {
    return normalizujRoli_(t) ? '' : chybaRole_(t);
  });
  if (role === null) return;
  try {
    pridejUzivatele_(jmeno, role);
    ui.alert('Hotovo', 'Uživatel „' + text_(jmeno) + '“ přidán jako ' + NAZVY_ROLI[normalizujRoli_(role)]
      + '. PIN si nastaví sám při prvním přihlášení v aplikaci (vybere své jméno → Nastav si PIN) – do ' + PIN_OKNO_H
      + ' hodin, potom je potřeba nový reset.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Uživatel nebyl přidán', e.message, ui.ButtonSet.OK);
  }
}

function menuResetovatPin() {
  const ui = uiNeboChyba_();
  const titulek = 'Resetovat PIN / odemknout';
  const radky = nactiList_('Uzivatele').radky;
  const jmeno = zeptejSeDokud_(ui, titulek, 'Jméno uživatele (velká písmena ani háčky nevadí):', function (t) {
    try {
      najdiUzivatelePodleJmena_(radky, t);
      return '';
    } catch (e) {
      return e.message;
    }
  });
  if (jmeno === null) return;
  const kdo = text_(najdiUzivatelePodleJmena_(radky, jmeno).jmeno);
  const ano = ui.alert(titulek, 'Smazat PIN uživatele „' + kdo + '“? Odhlásí se ze všech zařízení a při dalším přihlášení '
    + 'si nastaví nový PIN sám.', ui.ButtonSet.OK_CANCEL);
  if (ano !== ui.Button.OK) return;
  try {
    resetujPin_(jmeno);
    ui.alert('Hotovo', 'PIN uživatele „' + kdo + '“ je smazaný a účet odemčený. Při dalším přihlášení si nastaví nový PIN – do '
      + PIN_OKNO_H + ' hodin.',
      ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('PIN nebyl resetován', e.message, ui.ButtonSet.OK);
  }
}

/* ---------- Dialogy ---------- */

function uiNeboChyba_() {
  try {
    return SpreadsheetApp.getUi();
  } catch (e) {
    throw new Error('Dialog nejde otevřít z editoru. Spusť to z tabulky: menu Aplikace CS.');
  }
}

/** Zeptá se dialogem; vrátí oříznutý text, nebo null při Zrušit. */
function zeptejSe_(ui, titulek, otazka) {
  const odpoved = ui.prompt(titulek, otazka, ui.ButtonSet.OK_CANCEL);
  if (odpoved.getSelectedButton() !== ui.Button.OK) return null;
  return odpoved.getResponseText().trim();
}

/**
 * Ptá se, dokud odpověď neprojde kontrolou (`chyba(text)` vrátí '' = v pořádku, jinak text chyby,
 * který se ukáže v dalším dotazu). Vrátí odpověď, nebo null při Zrušit.
 */
function zeptejSeDokud_(ui, titulek, otazka, chyba) {
  let text = otazka;
  for (;;) {
    const odpoved = zeptejSe_(ui, titulek, text);
    if (odpoved === null) return null;
    const problem = chyba(odpoved);
    if (!problem) return odpoved;
    text = '⚠ ' + problem + '\n\n' + otazka;
  }
}

/** Upozornění v tabulce, nebo do protokolu, když dialog nejde zobrazit. */
function oznam_(text) {
  try {
    SpreadsheetApp.getUi().alert(text);
  } catch (e) {
    console.log(text);
  }
}
