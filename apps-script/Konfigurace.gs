/**
 * Konfigurace – role, oprávnění, moduly, listy a jejich sloupce, výchozí nastavení.
 * Kód je pro všechny sklady stejný; co se liší (podniky, zapnuté moduly), je v listech tabulky skladu
 * (Podniky, Moduly – mění jen vlastník přímo v tabulce, viz Sklad.gs).
 * Repo je veřejné: žádné PINy, e-maily, ID tabulek ani složek sem nepatří.
 */

// Podniky, které setup zakládá do listu Podniky (kód = sloupec `podnik` v ostatních listech). Každý sklad má DEK;
// STA jen sklad, kde pro něj už jsou řádky v Nastaveni (CS2). Další podniky přidá vlastník přímo do listu.
const VYCHOZI_PODNIKY = {
  DEK: { nazev: 'Stavebniny DEK', barva: '#d6001c', barva_text: '#ffffff', poradi: 1 },
  STA: { nazev: 'Stachema', barva: '#005ca9', barva_text: '#ffffff', poradi: 2 }
};

// Moduly aplikace (dlaždice). Zapínají se po skladech v listu Moduly – jen vlastník v tabulce, ne v aplikaci.
// Akce modulu nesou v mapaAkci_() klíč `modul`; přihlášení, účet, správa uživatelů a oprávnění jsou vždy zapnuté.
// Nový modul přidá řádek sem (setup ho doplní do listu jako vypnutý, když `vychozi` není true).
const MODULY_SKLADU = [
  { modul: 'expirace', popis: 'Kontrola expirací (čtečka + řízení, importy, nastavení podniků)', vychozi: true }
];
const CACHE_SKLADU_S = 300; // podniky a moduly z listů – změna v tabulce platí hned (onEdit), jinak do 5 minut

// Role a jejich úroveň. Co která role smí, určují oprávnění (MODULY_OPRAVNENI, list Opravneni) – úroveň se
// používá jen pro „přihlášen“ a pro to, že účty adminů spravuje jen admin.
const ROLE_UROVEN = {
  skladnik: 1,
  vedouci: 2,
  manazer: 3,
  admin: 4
};

/**
 * Oprávnění po skupinách: [klíč, název, popis, výchozí role (kromě admina – ten má vždy vše), modul skladu].
 * Server kontroluje u každé akce oprávnění (mapaAkci_ v Api.gs), ne pevnou roli; hodnoty se nastavují v listu
 * Opravneni / ve Správě → Oprávnění. **Nový modul jen přidá svou skupinu sem** a u svých akcí uvede klíč –
 * list Opravneni (setup, a do té doby výchozí hodnoty) i matice ve Správě se doplní samy.
 * Oprávnění s modulem (5. prvek) platí, jen když je modul ve skladu zapnutý; bez modulu = vždy (správa).
 */
const MODULY_OPRAVNENI = [
  { modul: 'Expirace – čtečka', opravneni: [
    ['kontrola', 'Kontrola lokací', 'skenování lokací, potvrzení / změny / nové zboží, fotky',
      ['skladnik', 'vedouci', 'manazer'], 'expirace'],
    ['vydano', 'Vydáno / Zlikvidováno', 'obrazovka Blíží se expirace – označit zboží jako vydané nebo zlikvidované',
      ['skladnik', 'vedouci', 'manazer'], 'expirace'],
    ['moje_ukoly', 'Moje úkoly', 'úkoly pro mě a pro „kdokoliv“ na čtečce', ['skladnik', 'vedouci', 'manazer'], 'expirace']
  ] },
  { modul: 'Expirace – řízení', opravneni: [
    ['prehledy', 'Přehledy', 'přehled podniku (pokrytí, kontroly, pásma, FEFO) a úkoly s plněním ke čtení', ['vedouci', 'manazer'],
      'expirace'],
    ['zaznamy', 'Záznamy a export', 'tabulka záznamů, export do Excelu, log kontrol', ['vedouci', 'manazer'], 'expirace'],
    ['ukoly_zadavani', 'Zadávání a rušení úkolů', 'nový úkol, zrušení úkolu', ['manazer'], 'expirace']
  ] },
  { modul: 'Správa', opravneni: [
    ['sprava_uzivatelu', 'Správa uživatelů', 'založit uživatele, role, aktivní, reset PINu (účty adminů jen admin)', ['manazer']],
    ['zarizeni_registrace', 'Registrace zařízení', 'registrační kód pro novou čtečku / PC a seznam zařízení '
      + '(blokovat, odblokovat a vyřadit smí jen admin)', ['manazer']],
    ['importy', 'Importy a číselník', 'import číselníku, lokací a stavu lokací; položky k doplnění', [], 'expirace'],
    ['nastaveni', 'Nastavení podniků', 'pásma, cíle, plánovač, příjemci reportu', [], 'expirace']
  ] }
];

// Role ve sloupcích listu Opravneni (admin jen pro přehlednost – vždy TRUE, nemění se).
const ROLE_OPRAVNENI = ['skladnik', 'vedouci', 'manazer', 'admin'];
const CACHE_OPRAVNENI_S = 300; // změna přímo v listu se projeví nejpozději za 5 minut, ze Správy hned

// Kontrolují se jen lokace v halách a policové galerii: H nebo P a hned číslice (H1, H2, P0…; ne PAL, PRIJEM).
const LOKACE_KONTROLOVANA = /^[HP]\d/;
// Formát kódu lokace (rozlišení skenu): H nebo P s číslicí a části oddělené pomlčkami – H2-P-37-1, P0-K-45-1,
// H2-ZASOBNIK. Všechno ostatní je kód zboží: EAN, interní čárový kód DEK104710, číslo položky (stejně ve web/js/expirace.js).
const LOKACE_FORMAT = /^[HP]\d+(-[A-Z0-9.\/]+)+$/;
// Povolené znaky kódu zboží (čárový kód je vždy text, velká písmena, bez mezer).
const KOD_ZBOZI_ZNAKY = /^[A-Z0-9][A-Z0-9._\/-]{0,39}$/;
// Regálová lokace hala-řada-sloupec(-nosník), např. H2-P-37-1, H1-AB-12. H/P lokace jiného tvaru
// (H2-ZASOBNIK, P0-NEJAKE MISTO) se při importu založí jako neaktivní – admin je může zapnout.
const LOKACE_REGALOVA = /^[HP]\d+-[A-Z0-9]{1,3}-\d+(-[A-Z0-9]{1,3})?$/;

// Zámek účtu po chybných PINech: série ZAMEK_POKUSU chyb → 1. zámek 10 min, 2. zámek 1 h, 3. zámek do resetu adminem
// (sloupec serie_zamku; úspěšné přihlášení sérii vynuluje).
const ZAMEK_POKUSU = 5;
const ZAMEK_MINUT = 10;
const ZAMEK_SERIE_MINUT = [10, 60];
const ZAMEK_DO_RESETU = 3;

// Zabezpečení (etapa 7): registrace zařízení, limit chybných PINů na zařízení, PIN s pepřem.
const PODNIK_SKLAD = 'SKLAD'; // řádky Nastaveni pro celý sklad (ne pro podnik)
// [klíč, popis, výchozí hodnota] – nastavení celého skladu; mění admin ve Správě → Zařízení nebo vlastník v tabulce.
const NASTAVENI_SKLADU = [
  ['vyzadovat_zarizeni', 'Vyžadovat registraci zařízení (TRUE/FALSE) – bez registrace se nikdo nepřihlásí', false],
  ['limit_chybnych_pinu_zarizeni', 'Víc chybných PINů za hodinu z jednoho zařízení zablokuje na něm přihlášení na 1 hodinu', 20]
];
const BLOKACE_ZARIZENI_MIN = 60;
const KOD_ZNAKY = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 znaků bez zaměnitelných 0/O, 1/I
const KOD_DELKA = 6;
const KOD_PLATNOST_S = 900; // 15 minut
const PREFIX_KODU = 'regkod_';
const MAX_SPATNYCH_KODU_HODINA = 30; // brzda proti hádání registračních kódů (celý sklad)
const NAPOSLEDY_INTERVAL_MS = 3600000; // sloupec Zarizeni.naposledy se zapisuje nejvýš 1× za hodinu
const MAX_ZAZNAMU_POKUSU = 30; // posledních N chybných PINů zařízení (čas + účet) pro admina
const PIN_OKNO_H = 24; // na nastavení PINu po založení / resetu
const VLASTNOST_PEPR = 'pin_pepr'; // Script Properties – nikdy v tabulce ani v repu

// Klíč tokenu ve Script Properties = prefix + SHA-256 tokenu (samotný token se neukládá).
const PREFIX_TOKENU = 'token_';

// Zpracované dávky z čtečky (idempotence): sloupec `id_davky` v listu Kontroly + výsledek krátce v CacheService
// (`davka_<id>`, 6 h). Do verze 0.4.4 byly ve Script Properties – ty se jen čtou (jeden klíč) a denně uklízejí.
const PREFIX_DAVKY = 'davka_';
const CACHE_DAVKY_S = 21600; // max. doba CacheService

// Volání delší než tohle se zapíše do Log_chyb (měření pomalých odpovědí).
const POMALE_VOLANI_MS = 10000;

// Dávka z offline fronty smí nést čas kontroly nejvýš 2 dny zpět, starší dostane čas přijetí.
const ZPETNY_ZAPIS_DNI = 2;

// Stavy záznamů (list Zaznamy).
const STAV = {
  NA_LOKACI: 'Na lokaci',
  NENI: 'Není na lokaci',
  VYDANO: 'Vydáno',
  ZLIKVIDOVANO: 'Zlikvidováno'
};

// Úkoly (list Ukoly).
const STAV_UKOLU = { OTEVRENY: 'otevřený', SPLNENY: 'splněný', ZRUSENY: 'zrušený' };
const TYP_UKOLU = { RUCNI: 'ruční', PLANOVAC: 'plánovač' };
const KDOKOLIV = 'kdokoliv';
const MAX_LOKACI_RUCNI_UKOL = 300;

// Pravidla plánovače (kap. 7). Úkol plánovače se k pravidlu přiřazuje podle začátku popisu.
const PRAVIDLA_PLANOVACE = {
  a: 'Lokace nekontrolované déle než',
  b: 'Červené pásmo – ověřit, že zboží je na lokaci',
  c: 'Zboží na skladě bez kontroly',
  d: 'Naskladněno po poslední kontrole'
};

// Pořadí pravidel plánovače – nejnaléhavější první (jeho lokace mají přednost).
const PORADI_PRAVIDEL = ['b', 'd', 'a', 'c'];

// Kontroly, které nejsou dokončenou kontrolou lokace (nepočítají se do pokrytí ani „poslední kontroly“).
const AKCE_IMPORT_UZAVREL = 'import uzavřel';
// Převod z AppSheetu (etapa 5a): datum poslední kontroly ze staré aplikace – počítá se do poslední kontroly lokace,
// ne do výkonu lidí (zapocteno = ne).
const AKCE_PREVOD_APPSHEET = 'převod z AppSheetu';
const POZNAMKA_BLIZI_SE = 'Blíží se expirace';

// Listy a jejich sloupce. Pořadí slouží jen pro založení – kód vždy čte podle názvů.
const LISTY = {
  // Od 0.6.0: serie_zamku (0–3), pin_verze (prázdné/1 = SHA-256 se solí, 2 = HMAC s pepřem), pin_nastavit_do (okno 24 h
  // po založení / resetu), pin_nastaven (kdy si PIN nastavil), pin_zarizeni (na jakém zařízení).
  Uzivatele: ['id', 'jmeno', 'role', 'pin_hash', 'pin_salt', 'aktivni', 'chybne_pokusy', 'zamceno_do', 'serie_zamku',
    'pin_verze', 'pin_nastavit_do', 'pin_nastaven', 'pin_zarizeni'],
  // Zaregistrovaná zařízení (etapa 7): token jen jako SHA-256 hash; pokusy = posledních N chybných PINů (JSON [čas, účet]).
  Zarizeni: ['id', 'nazev', 'token_hash', 'aktivni', 'registroval', 'registrovano', 'naposledy', 'chybne_piny', 'blokovano_do',
    'poznamka', 'pokusy'],
  Polozky: ['podnik', 'ean', 'cislo_polozky', 'nazev', 'aktivni', 'zdroj', 'k_doplneni'],
  Lokace: ['podnik', 'kod', 'hala', 'rada', 'sloupec', 'nosnik', 'zona', 'aktivni', 'k_overeni'],
  // sarze = šarže zboží (od 0.5.1, nepovinná; text velkými písmeny) – součást klíče záznamu, jen evidence pro report.
  Zaznamy: ['id', 'podnik', 'lokace', 'ean', 'cislo_polozky', 'expirace', 'expirace_text', 'pocet_ks', 'stav',
    'zalozil', 'zalozeno', 'overil', 'overeno', 'zmenil', 'zmeneno', 'poznamka', 'foto_url', 'k_doplneni', 'sarze'],
  // id_davky = dávka ze čtečky / akce Vydáno-Zlikvidováno, ze které řádek vznikl (opakované odeslání nic nezdvojí).
  Kontroly: ['id', 'cas', 'uzivatel', 'podnik', 'lokace', 'id_zaznamu', 'akce', 'pocet_ks', 'poznamka', 'id_ukolu', 'zapocteno',
    'id_davky'],
  // hotove_lokace: lokace úkolu, které už někdo po zadání zkontroloval (přidáno v etapě 3).
  // U zrušeného úkolu je ve splneno/splnil kdy a kdo ho zrušil.
  Ukoly: ['id', 'podnik', 'typ', 'komu', 'lokace', 'polozka', 'termin', 'popis', 'stav', 'zadal', 'zadano', 'splneno', 'splnil',
    'hotove_lokace'],
  Nastaveni: ['podnik', 'klic', 'hodnota', 'popis'],
  // Podniky skladu (CS2: DEK + STA, ostatní sklady DEK) a zapnuté moduly – mění jen vlastník přímo v tabulce.
  Podniky: ['kod', 'nazev', 'barva', 'barva_text', 'poradi', 'aktivni'],
  Moduly: ['modul', 'zapnuto', 'popis'],
  // Matice oprávnění: řádek = klíč oprávnění, sloupce rolí TRUE/FALSE (admin vždy TRUE). Doplní setup podle MODULY_OPRAVNENI.
  Opravneni: ['klic', 'modul', 'nazev', 'skladnik', 'vedouci', 'manazer', 'admin'],
  // Log změn ve správě (oprávnění): kdo, kdy, co.
  Log_spravy: ['cas', 'uzivatel', 'akce', 'detail'],
  // naskladneno = DATUM z ERP (poslední naskladnění položky do lokace), mj = základní měrná jednotka (etapa 4).
  // Jen hlídané zboží (z číselníku podniku); každý import stavu nahradí předchozí import podniku.
  Import_stav_lokaci: ['podnik', 'lokace', 'cislo_polozky', 'mnozstvi', 'datum_importu', 'naskladneno', 'mj'],
  Log_chyb: ['cas', 'akce', 'uzivatel', 'chyba']
};

// Sloupce, které musí zůstat textem (úvodní nuly, MM/RR, kódy lokací) – jinak z nich tabulka udělá číslo či datum.
const TEXTOVE_SLOUPCE = {
  Uzivatele: ['id', 'jmeno', 'pin_hash', 'pin_salt', 'pin_zarizeni'],
  Zarizeni: ['id', 'nazev', 'token_hash', 'registroval', 'poznamka', 'pokusy'],
  Polozky: ['ean', 'cislo_polozky'],
  Lokace: ['kod', 'hala', 'rada', 'sloupec', 'nosnik'],
  Zaznamy: ['id', 'lokace', 'ean', 'cislo_polozky', 'expirace_text', 'sarze'],
  Kontroly: ['id', 'lokace', 'id_zaznamu', 'id_ukolu', 'id_davky'],
  Ukoly: ['id', 'lokace', 'polozka', 'hotove_lokace'],
  Import_stav_lokaci: ['lokace', 'cislo_polozky'],
  Podniky: ['kod', 'barva', 'barva_text'],
  Moduly: ['modul']
};

// Sloupce s datem a časem (jen formát zobrazení v tabulce).
const DATUMOVE_SLOUPCE = {
  Uzivatele: ['zamceno_do', 'pin_nastavit_do', 'pin_nastaven'],
  Zarizeni: ['registrovano', 'naposledy', 'blokovano_do'],
  Zaznamy: ['zalozeno', 'overeno', 'zmeneno'],
  Kontroly: ['cas'],
  Ukoly: ['zadano', 'splneno'],
  Import_stav_lokaci: ['datum_importu', 'naskladneno'],
  Log_spravy: ['cas'],
  Log_chyb: ['cas']
};
const DATUMOVE_SLOUPCE_BEZ_CASU = {
  Zaznamy: ['expirace'],
  Ukoly: ['termin']
};

// Výchozí nastavení: [klíč, popis, hodnota DEK, hodnota STA]. Setup doplní jen chybějící řádky – pro každý aktivní
// podnik skladu; podnik jiný než DEK a STA dostane hodnoty DEK.
const VYCHOZI_NASTAVENI = [
  ['hranice_cervena', 'Červené pásmo (Expiruje brzy): max. dní do expirace', 90, 180],
  ['hranice_zluta', 'Žluté pásmo (Pozor): max. dní do expirace', 180, 360],
  ['cil_kontrol_tyden', 'Týdenní cíl kontrol (lokací); prázdné = bez cíle', '', ''],
  ['report_prijemci', 'Příjemci týdenního reportu (e-maily oddělené čárkou)', '', ''],
  ['planovac_dni_bez_kontroly', 'Plánovač: lokace bez kontroly déle než (dní)', 60, 60],
  ['planovac_cervene_overit_dni', 'Plánovač: červené pásmo ověřit alespoň 1× za (dní)', 30, 30],
  ['planovac_max_lokaci_ukol', 'Plánovač: max. lokací v jednom úkolu', 20, 20],
  ['planovac_naskladneno_zapnuto', 'Plánovač: pravidlo d) Naskladněno po poslední kontrole (TRUE/FALSE)', true, true],
  ['planovac_naskladneno_dni', 'Plánovač d): jen naskladnění za posledních N dní', 14, 14],
  ['slozka_fotky_id', 'ID složky na Google Disku pro fotky', '', ''],
  ['sarze_pole', 'Pole Šarže na čtečce (TRUE/FALSE) – při FALSE se nezobrazuje, data zůstanou', false, true]
];

// Šarže: nepovinný text (oříznutý, velkými písmeny, mezery uvnitř sloučené), nejvýš tolik znaků.
const MAX_SARZE = 40;

// Nastavení, která se do čtečky neposílají (e-maily, ID složek).
const NASTAVENI_JEN_SERVER = ['report_prijemci', 'slozka_fotky_id'];
