/**
 * @OnlyCurrentDoc
 * JSON API pro PWA: POST {action, token, data} → {ok, data} nebo {ok: false, error, kod}.
 * Klient posílá Content-Type text/plain (CORS bez preflightu), tělo je JSON.
 */

/**
 * Seznam akcí. Bez `prihlaseni` = bez přihlášení; `prihlaseni: true` = stačí platné přihlášení;
 * `opravneni` = klíč oprávnění (nebo pole – stačí jedno z nich) podle listu Opravneni (MODULY_OPRAVNENI);
 * `role: 'admin'` = jen admin (oprávnění samotná); `modul` = modul skladu (MODULY_SKLADU, list Moduly) – když je ve
 * skladu vypnutý, server akci odmítne (kód MODUL) i adminovi. Nový modul přidá své akce s vlastními klíči
 * oprávnění a svým modulem. Přihlášení, účet, správa uživatelů a oprávnění nemají modul – fungují vždy.
 * Zařízení (etapa 7): při zapnutém `vyzadovat_zarizeni` projde bez platného tokenu zařízení jen akce s
 * `bezZarizeni: true` (ping, registrace); `prihlasovaci: true` = akce, které zablokované zařízení (limit chybných
 * PINů) odmítne. **Nová akce: rozhodni, jestli smí bez zařízení** – výchozí je ne.
 * Ve funkci, ne v konstantě – funkce z ostatních souborů nemusí být při načtení souboru ještě definované.
 */
function mapaAkci_() {
  const E = 'expirace';
  return {
    'ping': { bezZarizeni: true, fn: akcePing_ },
    'zarizeni.registruj': { bezZarizeni: true, fn: akceZarizeniRegistruj_ },
    'uzivatele.seznam': { prihlasovaci: true, fn: akceSeznamUzivatelu_ },
    'login': { prihlasovaci: true, fn: akceLogin_ },
    'login.info': { prihlasovaci: true, fn: akceLoginInfo_ },
    'pin.nastav': { prihlasovaci: true, fn: akcePinNastav_ },
    'ucet.pin': { prihlaseni: true, fn: akceUcetPin_ },
    'logout': { prihlaseni: true, fn: akceLogout_ },
    'ja': { prihlaseni: true, fn: akceJa_ },
    'data.zaklad': { prihlaseni: true, modul: E, fn: akceDataZaklad_ },
    'kontroly.dnes': { prihlaseni: true, modul: E, fn: akceKontrolyDnes_ },
    'diagnostika.odesli': { prihlaseni: true, fn: akceDiagnostikaOdesli_ },
    // Expirace – čtečka
    'lokace.nacti': { opravneni: 'kontrola', modul: E, fn: akceLokaceNacti_ },
    'lokace.dokonci': { opravneni: 'kontrola', modul: E, fn: akceLokaceDokonci_ },
    'foto.nahraj': { opravneni: 'kontrola', modul: E, fn: akceFotoNahraj_ },
    'zaznam.stav': { opravneni: 'vydano', modul: E, fn: akceZaznamStav_ },
    'ukoly.moje': { opravneni: 'moje_ukoly', modul: E, fn: akceUkolyMoje_ },
    // Expirace – řízení (úkoly ke čtení vidí, kdo má přehledy nebo zadávání)
    'prehled.data': { opravneni: 'prehledy', modul: E, fn: akcePrehledData_ },
    'zaznamy.seznam': { opravneni: 'zaznamy', modul: E, fn: akceZaznamySeznam_ },
    'kontroly.log': { opravneni: 'zaznamy', modul: E, fn: akceKontrolyLog_ },
    'ukoly.seznam': { opravneni: ['prehledy', 'ukoly_zadavani'], modul: E, fn: akceUkolySeznam_ },
    'ukoly.zadej': { opravneni: 'ukoly_zadavani', modul: E, fn: akceUkolyZadej_ },
    'ukoly.zrus': { opravneni: 'ukoly_zadavani', modul: E, fn: akceUkolyZrus_ },
    // Správa (účty adminů spravuje jen admin – hlídá Sprava.gs)
    'sprava.uzivatele': { opravneni: 'sprava_uzivatelu', fn: akceSpravaUzivatele_ },
    'sprava.uzivatel.uloz': { opravneni: 'sprava_uzivatelu', fn: akceSpravaUzivatelUloz_ },
    'sprava.uzivatel.reset': { opravneni: 'sprava_uzivatelu', fn: akceSpravaUzivatelReset_ },
    // Zařízení: kód a seznam s oprávněním, blokace / vyřazení / nastavení skladu jen admin.
    'zarizeni.seznam': { opravneni: 'zarizeni_registrace', fn: akceZarizeniSeznam_ },
    'zarizeni.kod': { opravneni: 'zarizeni_registrace', fn: akceZarizeniKod_ },
    'zarizeni.odblokuj': { role: 'admin', fn: akceZarizeniOdblokuj_ },
    'zarizeni.vyrad': { role: 'admin', fn: akceZarizeniVyrad_ },
    'zarizeni.prejmenuj': { role: 'admin', fn: akceZarizeniPrejmenuj_ },
    'zarizeni.nastaveni': { role: 'admin', fn: akceZarizeniNastaveni_ },
    'import.info': { opravneni: 'importy', modul: E, fn: akceImportInfo_ },
    'import.polozky': { opravneni: 'importy', modul: E, fn: akceImportPolozky_ },
    'import.lokace': { opravneni: 'importy', modul: E, fn: akceImportLokace_ },
    'import.stav': { opravneni: 'importy', modul: E, fn: akceImportStav_ },
    'sprava.polozky': { opravneni: 'importy', modul: E, fn: akceSpravaPolozky_ },
    'sprava.polozka.uloz': { opravneni: 'importy', modul: E, fn: akceSpravaPolozkaUloz_ },
    'sprava.nastaveni': { opravneni: 'nastaveni', modul: E, fn: akceSpravaNastaveni_ },
    'sprava.nastaveni.uloz': { opravneni: 'nastaveni', modul: E, fn: akceSpravaNastaveniUloz_ },
    // Oprávnění samotná nastavuje jen admin (admin má vždy vše).
    'opravneni.nacti': { role: 'admin', fn: akceOpravneniNacti_ },
    'opravneni.uloz': { role: 'admin', fn: akceOpravneniUloz_ }
  };
}

function doPost(e) {
  const zacatek = Date.now();
  let pozadavek = {};
  let uzivatel = null;
  let zarizeni = null;
  let odpoved;
  try {
    try {
      pozadavek = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (chybaJson) {
      throw chyba_('Neplatný požadavek.');
    }
    const akce = mapaAkci_()[pozadavek.action];
    if (!akce) throw chyba_('Neznámá akce: ' + pozadavek.action);
    // Token zařízení (pole `zarizeni`, od 0.6.0) – vyřazené / neregistrované / zablokované zařízení neprojde.
    zarizeni = overZarizeni_(pozadavek.zarizeni, akce);
    if (akce.prihlaseni || akce.opravneni || akce.role) {
      uzivatel = overToken_(pozadavek.token);
      if (akce.modul && !modulZapnut_(akce.modul)) {
        throw chyba_('Tato část aplikace (' + akce.modul + ') je v tomto skladu vypnutá.', 'MODUL');
      }
      const smi = akce.role ? maRoli_(uzivatel, akce.role) : !akce.opravneni || maOpravneni_(uzivatel, akce.opravneni);
      if (!smi) throw chyba_('Na tuto akci nemáš oprávnění.', 'ROLE');
    }
    odpoved = { ok: true, data: akce.fn(pozadavek.data || {}, uzivatel, { zarizeni: zarizeni }) };
    aktualizujNaposledy_(zarizeni);
  } catch (err) {
    if (err && err.kod) {
      odpoved = { ok: false, error: err.message, kod: err.kod };
    } else {
      zalogujChybu_(pozadavek.action, err, uzivatel && uzivatel.jmeno);
      odpoved = { ok: false, error: 'Chyba na serveru: ' + ((err && err.message) || err), kod: 'SERVER' };
    }
  }
  // Měření: volání delší než POMALE_VOLANI_MS do Log_chyb (probouzení serveru, pomalá tabulka).
  const trvani = Date.now() - zacatek;
  if (trvani > POMALE_VOLANI_MS) {
    zalogujChybu_(pozadavek.action, 'Pomalé volání: ' + trvani + ' ms (' + (odpoved.ok ? 'OK' : odpoved.kod) + ')',
      uzivatel && uzivatel.jmeno);
  }
  return odpoved_(odpoved);
}

/** Otevření adresy v prohlížeči – jen kontrola, že nasazení funguje. */
function doGet() {
  return ContentService.createTextOutput('Aplikace CS – API běží. Tuto adresu vlož do web/config.js.');
}

/** Výpis diagnostiky skenování z čtečky → řádek v listu Log_chyb (na čtečce nejde kopírovat do schránky). */
function akceDiagnostikaOdesli_(data, uzivatel) {
  const text = String(data.text || '').slice(0, 45000); // buňka pojme max. 50 000 znaků
  if (!text) throw chyba_('Výpis je prázdný.');
  sZamkem_(function () {
    pridejRadky_('Log_chyb', [{ cas: new Date(), akce: 'diagnostika skenování', uzivatel: uzivatel.jmeno, chyba: text }]);
  });
  return true;
}

function odpoved_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Kód podniku, jen když je ve skladu aktivní (list Podniky). */
function overPodnik_(podnik) {
  if (!podniky_()[podnik]) throw chyba_('Neznámý podnik: ' + podnik);
  return podnik;
}

/** Nastavení podniku jako objekt {klic: hodnota}; číselné hodnoty jako čísla, prázdné jako null. */
function nactiNastaveni_(podnik) {
  const vysledek = {};
  nactiList_('Nastaveni').radky.forEach(function (r) {
    if (text_(r.podnik) !== podnik || !text_(r.klic)) return;
    const h = r.hodnota;
    if (h === '' || h === null) vysledek[text_(r.klic)] = null;
    else if (typeof h === 'number') vysledek[text_(r.klic)] = h;
    else if (/^-?\d+([.,]\d+)?$/.test(text_(h))) vysledek[text_(r.klic)] = Number(text_(h).replace(',', '.'));
    else vysledek[text_(r.klic)] = text_(h);
  });
  return vysledek;
}

/**
 * Číselník, lokace, záznamy „Na lokaci“ a nastavení podniku – klient si je uloží do cache,
 * aby šlo lokaci zobrazit i bez signálu.
 */
function akceDataZaklad_(data) {
  const podnik = overPodnik_(data.podnik);

  const polozky = nactiList_('Polozky').radky
    .filter(function (r) { return text_(r.podnik) === podnik && jeAno_(r.aktivni, true); })
    .map(function (r) {
      return {
        ean: text_(r.ean),
        cislo_polozky: text_(r.cislo_polozky),
        nazev: text_(r.nazev),
        k_doplneni: jeAno_(r.k_doplneni)
      };
    });

  const lokace = nactiList_('Lokace').radky
    .filter(function (r) { return text_(r.podnik) === podnik && jeAno_(r.aktivni, true); })
    .map(function (r) {
      return {
        kod: text_(r.kod),
        hala: text_(r.hala),
        rada: text_(r.rada),
        sloupec: text_(r.sloupec),
        nosnik: text_(r.nosnik),
        zona: text_(r.zona),
        k_overeni: jeAno_(r.k_overeni)
      };
    });

  const zaznamy = nactiList_('Zaznamy').radky
    .filter(function (r) { return text_(r.podnik) === podnik && jeNaLokaci_(r); })
    .map(zaznamProKlienta_);

  const nastaveni = nactiNastaveni_(podnik);
  NASTAVENI_JEN_SERVER.forEach(function (k) { delete nastaveni[k]; });

  const sklad = infoSkladu_();
  return {
    podnik: podnik,
    // Podniky a moduly skladu – klient si je obnoví i při stahování dat (změna v tabulce bez nového přihlášení).
    podniky: sklad.podniky,
    moduly: sklad.moduly,
    polozky: polozky,
    lokace: lokace,
    zaznamy: zaznamy,
    nastaveni: nastaveni,
    stazeno: new Date().toISOString()
  };
}
