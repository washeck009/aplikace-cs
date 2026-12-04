/**
 * Přihlášení: PIN (hash se solí a pepřem), tokeny do konce dne, zámek po chybných PINech (série), role.
 * Pepř (`pin_pepr` ve Script Properties) je jen na serveru – bez něj z listu Uzivatele PIN nezjistíš.
 */

/** Verze 1 (do 0.5.x): SHA-256 ze soli a PINu jako hex řetězec. Jen pro ověření starých hashů. */
function hashPinu_(pin, sul) {
  return sha256Hex_(sul + ':' + pin);
}

/** Verze 2 (od 0.6.0): HMAC-SHA256(sůl + ':' + PIN, pepř) jako hex. */
function hashPinuV2_(pin, sul, pepr) {
  return hex_(Utilities.computeHmacSha256Signature(sul + ':' + pin, pepr));
}

function hex_(bajty) {
  return bajty.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function sha256Hex_(text) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

/** Pepř PINů ze Script Properties, nebo null (skript bez setupu). */
function pepr_() {
  return PropertiesService.getScriptProperties().getProperty(VLASTNOST_PEPR) || null;
}

/**
 * Pepř pro uložení nového PINu. Chybí-li, založí ho – ale jen když v listu ještě není žádný PIN verze 2
 * (jinak by nový pepř potichu zneplatnil uložené PINy). Volá setup a ukládání PINu.
 */
function zajistiPepr_(radkyUzivatelu) {
  const p = pepr_();
  if (p) return p;
  const radky = radkyUzivatelu || nactiList_('Uzivatele').radky;
  if (radky.some(function (u) { return Number(u.pin_verze) === 2 && maPin_(u); })) {
    throw chyba_('Na serveru chybí klíč PINů (pin_pepr) a uložené PINy bez něj nejdou ověřit. Vlastník musí obnovit '
      + 'pin_pepr ve Script Properties, nebo uživatelům resetovat PIN.', 'PEPR');
  }
  const novy = novyTokenZarizeni_() + novyTokenZarizeni_();
  PropertiesService.getScriptProperties().setProperty(VLASTNOST_PEPR, novy);
  return novy;
}

/** Hash nového PINu (vždy verze 2): {pin_hash, pin_salt, pin_verze}. */
function hashNovehoPinu_(pin, radkyUzivatelu) {
  const sul = novaSul_();
  return { pin_hash: hashPinuV2_(String(pin), sul, zajistiPepr_(radkyUzivatelu)), pin_salt: sul, pin_verze: 2 };
}

function novaSul_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function platnyPin_(pin) {
  return /^\d{4}$/.test(String(pin));
}

/** Triviální PIN: všechny číslice stejné (1111) nebo vzestupná / sestupná řada (0123, 1234, 4321, 9876). */
function jeTrivialniPin_(pin) {
  const c = String(pin).split('').map(Number);
  const rada = function (krok) { return c.every(function (x, i) { return i === 0 || x - c[i - 1] === krok; }); };
  return rada(0) || rada(1) || rada(-1);
}

/** Kontrola PINu, který si uživatel volí sám (nastavení, změna). */
function overNovyPin_(pin) {
  if (!platnyPin_(pin)) throw chyba_('PIN musí mít přesně 4 číslice.');
  if (jeTrivialniPin_(pin)) {
    throw chyba_('Tenhle PIN se dá snadno uhodnout (stejné číslice nebo řada jako 1234 / 4321). Zvol jiný.', 'SLABY_PIN');
  }
}

/** Má uživatel nastavený PIN? Bez PINu si ho nastaví sám při prvním přihlášení. */
function maPin_(u) {
  return !!text_(u.pin_hash) && !!text_(u.pin_salt);
}

let sloupceUzivateluOvereny_ = false;

/**
 * Zápis do řádku uživatele. Nové sloupce z 0.6.0 (serie_zamku, pin_verze…) doplní sám, kdyby setup ještě neproběhl –
 * jinak by zápis chybného PINu nebo resetu skončil chybou.
 */
function upravUzivatele_(u, zmeny) {
  if (!sloupceUzivateluOvereny_) {
    zajistiSloupce_('Uzivatele');
    sloupceUzivateluOvereny_ = true;
  }
  upravRadek_('Uzivatele', u._radek, zmeny);
}

/** Zamčený do resetu adminem (3. série chybných PINů)? */
const zamcenoDoResetu_ = function (u) { return (Number(u.serie_zamku) || 0) >= ZAMEK_DO_RESETU; };

function overNezamceno_(u) {
  if (zamcenoDoResetu_(u)) {
    throw chyba_('Účet je zamčený po opakovaných chybných PINech. Odemkne ho jen admin (reset PINu).', 'ZAMCENO');
  }
  if (u.zamceno_do instanceof Date && u.zamceno_do > new Date()) {
    throw chyba_('Účet je zamčený do ' + cas_(u.zamceno_do) + ' (příliš mnoho chybných PINů).', 'ZAMCENO');
  }
}

/** Sedí PIN? Verze 2 bez pepře = srozumitelná chyba (ne „špatný PIN“). */
function pinSedi_(u, pin) {
  if (Number(u.pin_verze) === 2) {
    const pepr = pepr_();
    if (!pepr) {
      throw chyba_('Na serveru chybí klíč PINů (pin_pepr) – přihlášení nejde ověřit. Zavolej správce '
        + '(v tabulce spustí Aplikace CS → setup, případně obnoví pin_pepr).', 'PEPR');
    }
    return hashPinuV2_(String(pin), text_(u.pin_salt), pepr) === text_(u.pin_hash);
  }
  return hashPinu_(String(pin), text_(u.pin_salt)) === text_(u.pin_hash);
}

/**
 * Započítá chybný PIN (volat pod zámkem) – po ZAMEK_POKUSU zamkne účet: 1. série na 10 min, 2. na 1 h, 3. do resetu
 * adminem. Trvalý zámek (3. série) jen z platného zaregistrovaného zařízení (od 0.6.1): požadavek bez něj (možný jen
 * při vypnutém vyžadování) se zastaví na 2. stupni – kdokoliv z internetu by jinak mohl zamknout cizí účet natrvalo.
 * Každý zámek do Log_chyb (jméno a zařízení, nikdy PIN). Vždy vyhodí chybu pro uživatele.
 */
function zapocitejChybnyPin_(u, zarizeni) {
  const pokusy = (Number(u.chybne_pokusy) || 0) + 1;
  if (pokusy < ZAMEK_POKUSU) {
    upravUzivatele_(u, { chybne_pokusy: pokusy });
    throw chyba_('Špatný PIN. Zbývá pokusů: ' + (ZAMEK_POKUSU - pokusy) + '.', 'PIN');
  }
  let serie = (Number(u.serie_zamku) || 0) + 1;
  if (!zarizeni && serie >= ZAMEK_DO_RESETU) serie = ZAMEK_DO_RESETU - 1;
  const kde = zarizeni ? ' (zařízení „' + zarizeni.nazev + '“)'
    : ' (bez zaregistrovaného zařízení – trvalý zámek jen ze zaregistrovaného)';
  if (serie >= ZAMEK_DO_RESETU) {
    upravUzivatele_(u, { chybne_pokusy: 0, zamceno_do: '', serie_zamku: ZAMEK_DO_RESETU });
    zapisUdalost_('zámek účtu', 'Účet „' + text_(u.jmeno) + '“ zamčen do resetu adminem – ' + serie + '. série chybných PINů'
      + kde + '.', text_(u.jmeno));
    throw chyba_('Špatný PIN. Účet je zamčený po opakovaných chybných PINech – odemkne ho jen admin.', 'ZAMCENO');
  }
  const minut = ZAMEK_SERIE_MINUT[serie - 1];
  const zamekDo = new Date(Date.now() + minut * 60000);
  upravUzivatele_(u, { chybne_pokusy: 0, zamceno_do: zamekDo, serie_zamku: serie });
  zapisUdalost_('zámek účtu', 'Účet „' + text_(u.jmeno) + '“ zamčen do ' + cas_(zamekDo) + ' – ' + serie + '. série chybných PINů'
    + kde + '.', text_(u.jmeno));
  throw chyba_('Špatný PIN. Účet je zamčený ' + (minut >= 60 ? 'na hodinu' : 'na ' + minut + ' minut') + ' (do ' + cas_(zamekDo)
    + ').', 'ZAMCENO');
}

/**
 * Chybný PIN pod zámkem: započítá ho zařízení (limit napříč účty) i účtu (série zámků) a vyhodí chybu pro uživatele.
 * Když tímto pokusem zařízení překročilo limit, hláška řekne, že je zařízení zablokované.
 */
function chybnyPin_(u, zarizeni) {
  const blokace = zapocitejChybuZarizeni_(zarizeni, u.jmeno);
  try {
    zapocitejChybnyPin_(u, zarizeni);
  } catch (e) {
    if (blokace) {
      throw chyba_(e.message + ' Zařízení je teď zablokované pro přihlášení do ' + cas_(blokace) + ' – zavolej admina.',
        'ZARIZENI_BLOKOVANO');
    }
    throw e;
  }
}

/** Po úspěšném ověření PINu: vynulovat pokusy, zámek i sérii (jen když je co – zápis je pomalý). */
const zmenyPoUspechu_ = function (u) {
  return u.chybne_pokusy || u.zamceno_do || Number(u.serie_zamku) ? { chybne_pokusy: 0, zamceno_do: '', serie_zamku: 0 } : null;
};

/**
 * Ověří PIN uživatele (volat pod zámkem – změna PINu). Při chybě započítá pokus (zařízení i účet) a vyhodí chybu
 * pro uživatele. Při úspěchu vynuluje pokusy.
 */
function overPinUzivatele_(u, pin, zarizeni) {
  overNezamceno_(u);
  if (!pinSedi_(u, pin)) chybnyPin_(u, zarizeni);
  const zmeny = zmenyPoUspechu_(u);
  if (zmeny) upravUzivatele_(u, zmeny);
}

/**
 * Uloží nový PIN (verze 2 s pepřem), odemkne účet a zapíše, kdy a na jakém zařízení si ho uživatel nastavil.
 * Volat pod zámkem.
 */
function ulozPin_(u, pin, zarizeni) {
  const h = hashNovehoPinu_(pin);
  const zmeny = { pin_hash: h.pin_hash, pin_salt: h.pin_salt, pin_verze: 2, chybne_pokusy: 0, zamceno_do: '', serie_zamku: 0,
    pin_nastavit_do: '', pin_nastaven: new Date(), pin_zarizeni: zarizeni ? zarizeni.nazev : '' };
  Object.assign(u, zmeny);
  upravUzivatele_(u, zmeny);
}

/**
 * Starý hash (verze 1) po úspěšném přihlášení přepočítá na verzi 2. Nečeká na zámek – když je obsazený,
 * přepočet se udělá při dalším přihlášení.
 */
function prevedHashPinu_(u, pin) {
  if (Number(u.pin_verze) === 2) return;
  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(2000)) return;
  try {
    const tabulka = nactiList_('Uzivatele');
    const cerstvy = tabulka.radky.filter(function (r) { return text_(r.id) === text_(u.id); })[0];
    if (!cerstvy || Number(cerstvy.pin_verze) === 2 || text_(cerstvy.pin_hash) !== text_(u.pin_hash)) return;
    const sul = novaSul_();
    upravUzivatele_(cerstvy, {
      pin_hash: hashPinuV2_(String(pin), sul, zajistiPepr_(tabulka.radky)), pin_salt: sul, pin_verze: 2
    });
  } catch (e) {
    console.error('převod hashe PINu', e && e.message);
  } finally {
    zamek.releaseLock();
  }
}

/** Okno na nastavení PINu po založení / resetu (PIN_OKNO_H). */
function oknoNastaveniPinu_() {
  return new Date(Date.now() + PIN_OKNO_H * 3600000);
}

/** Dnešní půlnoc (konec dne v časovém pásmu skriptu). */
function konecDne_() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

/** Najde aktivního uživatele podle jména (bez ohledu na velikost písmen). */
function najdiUzivatele_(jmeno) {
  const hledane = text_(jmeno).toLowerCase();
  return nactiList_('Uzivatele').radky.filter(function (u) {
    return jeAno_(u.aktivni, true) && text_(u.jmeno).toLowerCase() === hledane;
  })[0] || null;
}

function maRoli_(uzivatel, minimalniRole) {
  return (ROLE_UROVEN[uzivatel.role] || 0) >= (ROLE_UROVEN[minimalniRole] || 99);
}

// Role podle čísla v dialogu (1–4) a české názvy pro hlášky.
const ROLE_PODLE_CISLA = ['skladnik', 'vedouci', 'manazer', 'admin'];
const NAZVY_ROLI = { skladnik: 'skladník', vedouci: 'vedoucí', manazer: 'manažer', admin: 'admin (správce)' };

function bezDiakritiky_(text) {
  return text_(text).normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Role z dialogu nebo z listu: „skladník“, „Vedoucí“, „MANAŽER“, „správce“ i číslo 1–4.
 * Vrátí klíč role (skladnik, vedouci, manazer, admin), nebo '' když roli nezná.
 */
function normalizujRoli_(vstup) {
  const t = bezDiakritiky_(vstup).toLowerCase().replace(/\s+/g, '');
  if (/^[1-4]$/.test(t)) return ROLE_PODLE_CISLA[Number(t) - 1];
  if (t === 'spravce' || t === 'administrator') return 'admin';
  return ROLE_UROVEN[t] ? t : '';
}

/** Role uživatele z listu; neznámá role zůstane, jak je (oprávnění pak nemá žádné). */
function roleUzivatele_(u) {
  return normalizujRoli_(u.role) || text_(u.role);
}

/* ---------- Tokeny ---------- */

function vytvorToken_(uzivatel) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const platnost = konecDne_();
  const vlastnosti = PropertiesService.getScriptProperties();
  // Prošlé tokeny se uklízejí denně (uklidVlastnosti_) – přihlášení nečte celé Script Properties.
  vlastnosti.setProperty(PREFIX_TOKENU + sha256Hex_(token),
    JSON.stringify({ id: text_(uzivatel.id), platnost: platnost.getTime() }));
  const sklad = infoSkladu_();
  return {
    token: token,
    jmeno: text_(uzivatel.jmeno),
    role: roleUzivatele_(uzivatel),
    // Klient podle seznamu skrývá dlaždice a tlačítka; rozhoduje vždy server.
    opravneni: opravneniRole_(roleUzivatele_(uzivatel)),
    platnost: platnost.toISOString(),
    // Podniky a zapnuté moduly skladu (od 0.5.0; starší klient je ignoruje).
    podniky: sklad.podniky,
    moduly: sklad.moduly
  };
}

/**
 * Denní úklid Script Properties (plánovač, setup): prošlé tokeny a záznamy dávek z verzí do 0.4.4
 * (idempotence je teď ve sloupci Kontroly.id_davky). Vrátí počet smazaných klíčů.
 */
function uklidVlastnosti_() {
  const vlastnosti = PropertiesService.getScriptProperties();
  const vse = vlastnosti.getProperties();
  const ted = Date.now();
  let smazano = 0;
  Object.keys(vse).forEach(function (k) {
    let smazat = k.indexOf(PREFIX_DAVKY) === 0;
    if (k.indexOf(PREFIX_TOKENU) === 0) {
      try {
        smazat = JSON.parse(vse[k]).platnost < ted;
      } catch (e) {
        smazat = true;
      }
    }
    if (smazat) {
      vlastnosti.deleteProperty(k);
      smazano++;
    }
  });
  return smazano;
}

/** Zruší všechna přihlášení uživatele (po změně PINu). */
function zrusTokenyUzivatele_(idUzivatele) {
  const vlastnosti = PropertiesService.getScriptProperties();
  const vse = vlastnosti.getProperties();
  Object.keys(vse).forEach(function (k) {
    if (k.indexOf(PREFIX_TOKENU) !== 0) return;
    try {
      if (JSON.parse(vse[k]).id === String(idUzivatele)) vlastnosti.deleteProperty(k);
    } catch (e) { /* poškozený záznam smaže úklid */ }
  });
}

/** Ověří token a vrátí přihlášeného uživatele {id, jmeno, role, platnost}. */
function overToken_(token) {
  if (!token) throw chyba_('Nejsi přihlášený.', 'TOKEN');
  const vlastnosti = PropertiesService.getScriptProperties();
  const klic = PREFIX_TOKENU + sha256Hex_(String(token));
  const ulozeny = vlastnosti.getProperty(klic);
  if (!ulozeny) throw chyba_('Přihlášení vypršelo, přihlas se znovu.', 'TOKEN');
  const t = JSON.parse(ulozeny);
  if (t.platnost < Date.now()) {
    vlastnosti.deleteProperty(klic);
    throw chyba_('Přihlášení vypršelo, přihlas se znovu.', 'TOKEN');
  }
  const u = nactiList_('Uzivatele').radky.filter(function (r) { return text_(r.id) === t.id; })[0];
  if (!u || !jeAno_(u.aktivni, true)) {
    vlastnosti.deleteProperty(klic);
    throw chyba_('Účet není aktivní.', 'TOKEN');
  }
  return {
    id: t.id,
    jmeno: text_(u.jmeno),
    role: roleUzivatele_(u),
    opravneni: opravneniRole_(roleUzivatele_(u)),
    platnost: new Date(t.platnost).toISOString(),
    _klic: klic
  };
}

/* ---------- Akce API ---------- */

/** Probuzení serveru po otevření aplikace – nic nečte, jen ať je Apps Script připravený, než uživatel zadá PIN. */
function akcePing_() {
  return { cas: new Date().toISOString() };
}

/**
 * Jména aktivních uživatelů pro přihlašovací obrazovku. {podrobne: true} → [{jmeno, pin_nastaven}] (od 0.4.5,
 * odpadne login.info); bez něj jen jména (starší verze aplikace).
 */
function akceSeznamUzivatelu_(data) {
  const uzivatele = nactiList_('Uzivatele').radky
    .filter(function (u) { return jeAno_(u.aktivni, true) && text_(u.jmeno); })
    .sort(function (a, b) { return text_(a.jmeno).localeCompare(text_(b.jmeno), 'cs'); });
  if (data && data.podrobne) {
    return uzivatele.map(function (u) { return { jmeno: text_(u.jmeno), pin_nastaven: maPin_(u) }; });
  }
  return uzivatele.map(function (u) { return text_(u.jmeno); });
}

/**
 * Jméno + PIN → token platný do konce dne. Po 5 chybách zámek účtu (série 10 min → 1 h → do resetu adminem),
 * chybné PINy se počítají i zařízení (limit napříč účty).
 * Ověření běží bez globálního zámku (nečeká na zápisy jiných); zámek jen na zápis chybného pokusu / jeho vynulování,
 * jednorázový převod hashe na verzi 2 a automatickou registraci zařízení při přechodu.
 */
function akceLogin_(data, _, kontext) {
  const jmeno = text_(data.jmeno);
  const pin = String(data.pin || '');
  const zarizeni = kontext && kontext.zarizeni;
  if (!jmeno || !platnyPin_(pin)) throw chyba_('Vyber jméno a zadej 4místný PIN.');

  const u = najdiUzivatele_(jmeno);
  if (!u) throw chyba_('Neplatné jméno nebo PIN.', 'PIN');
  if (!maPin_(u)) throw chyba_('Ještě nemáš nastavený PIN – nastav si ho.', 'BEZ_PINU');
  overNezamceno_(u);
  if (!pinSedi_(u, pin)) {
    sZamkem_(function () {
      // Počet pokusů z čerstvého řádku – mezitím mohl zapsat jiný pokus.
      const cerstvy = nactiList_('Uzivatele').radky.filter(function (r) { return text_(r.id) === text_(u.id); })[0] || u;
      overNezamceno_(cerstvy);
      chybnyPin_(cerstvy, zarizeni);
    });
  }
  const zmeny = zmenyPoUspechu_(u);
  let auto = null;
  if (zmeny || (data.registrovat_zarizeni === true && !zarizeni && !nastaveniZarizeni_().vyzadovat)) {
    sZamkem_(function () {
      if (zmeny) upravUzivatele_(u, zmeny);
      auto = automatickaRegistrace_(data, kontext, u.jmeno);
    });
  }
  prevedHashPinu_(u, pin);
  const vysledek = vytvorToken_(u);
  if (auto) vysledek.zarizeni = auto;
  return vysledek;
}

/** Po výběru jména: má uživatel PIN? Bez PINu ukáže aplikace „Nastav si PIN“. */
function akceLoginInfo_(data) {
  const u = najdiUzivatele_(data.jmeno);
  if (!u) throw chyba_('Uživatel není v seznamu (nebo je vypnutý).');
  return { jmeno: text_(u.jmeno), pin_nastaven: maPin_(u) };
}

/**
 * {jmeno, pin} – první nastavení PINu uživatelem bez PINu (nový uživatel nebo po resetu). Jen když PIN nemá
 * a jen do `pin_nastavit_do` (24 h po založení / resetu; prázdné = účet ze starší verze před setupem); pak rovnou
 * přihlásí. Triviální PINy (1111, 1234, 4321…) odmítne. Při zapnutém vyžadování jen ze zaregistrovaného zařízení
 * (hlídá doPost).
 */
function akcePinNastav_(data, _, kontext) {
  const pin = String(data.pin || '');
  overNovyPin_(pin);
  return sZamkem_(function () {
    const u = najdiUzivatele_(data.jmeno);
    if (!u) throw chyba_('Uživatel není v seznamu (nebo je vypnutý).');
    if (maPin_(u)) throw chyba_('PIN už je nastavený. Přihlas se jím, nebo požádej vedoucího o reset PINu.', 'PIN_NASTAVEN');
    if (zamcenoDoResetu_(u)) overNezamceno_(u);
    if (u.pin_nastavit_do instanceof Date && u.pin_nastavit_do < new Date()) {
      throw chyba_('Čas na nastavení PINu vypršel, požádej o nový reset.', 'PIN_OKNO');
    }
    ulozPin_(u, pin, kontext && kontext.zarizeni);
    zrusTokenyUzivatele_(text_(u.id));
    const auto = automatickaRegistrace_(data, kontext, u.jmeno);
    const vysledek = vytvorToken_(u);
    if (auto) {
      vysledek.zarizeni = auto;
      upravUzivatele_(u, { pin_zarizeni: auto.nazev });
    }
    return vysledek;
  });
}

/**
 * Můj účet – změna PINu (všechny role): {stary, novy}. Špatný starý PIN se počítá do zámku účtu jako při přihlášení.
 * Ostatní přihlášení uživatele se zruší; vrátí nový token pro toto zařízení.
 */
function akceUcetPin_(data, uzivatel, kontext) {
  const novy = String(data.novy || '');
  overNovyPin_(novy);
  if (String(data.stary || '') === novy) throw chyba_('Nový PIN je stejný jako současný.');
  const zarizeni = kontext && kontext.zarizeni;
  return sZamkem_(function () {
    const u = nactiList_('Uzivatele').radky.filter(function (r) { return text_(r.id) === uzivatel.id; })[0];
    if (!u || !maPin_(u)) throw chyba_('Účet nemá PIN – odhlas se a nastav si ho při přihlášení.');
    overPinUzivatele_(u, String(data.stary || ''), zarizeni);
    ulozPin_(u, novy, zarizeni);
    zrusTokenyUzivatele_(text_(u.id));
    return vytvorToken_(u);
  });
}

/**
 * Reset PINu (Správa nebo menu tabulky): smaže PIN, odemkne účet (i zámek do resetu – hlídá volající),
 * odhlásí uživatele ze všech zařízení a otevře okno PIN_OKNO_H na nastavení nového PINu. Volat pod zámkem.
 */
function resetujPinUzivatele_(u) {
  const zmeny = { pin_hash: '', pin_salt: '', pin_verze: '', chybne_pokusy: 0, zamceno_do: '', serie_zamku: 0,
    pin_nastavit_do: oknoNastaveniPinu_(), pin_nastaven: '', pin_zarizeni: '' };
  Object.assign(u, zmeny);
  upravUzivatele_(u, zmeny);
  zrusTokenyUzivatele_(text_(u.id));
}

function akceLogout_(data, uzivatel) {
  PropertiesService.getScriptProperties().deleteProperty(uzivatel._klic);
  return true;
}

function akceJa_(data, uzivatel) {
  const sklad = infoSkladu_();
  return { jmeno: uzivatel.jmeno, role: uzivatel.role, opravneni: uzivatel.opravneni, platnost: uzivatel.platnost,
    podniky: sklad.podniky, moduly: sklad.moduly };
}
