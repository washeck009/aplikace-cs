# Etapa 7 – Zabezpečení přihlášení (registrace zařízení, ochrana PINů)

Přečti `CLAUDE.md` a `docs/specifikace.md`. Tento prompt ulož do `docs/prompty/etapa-7-zabezpeceni.md` a doplň řádek
do tabulky v `docs/prompty/README.md`.

## Proč
Bezpečnostní revize pro IT našla tři slabá místa. Všechna mají stejnou příčinu: API je „Přístup: kdokoliv“ a jeho
adresa je ve veřejném repu, takže přihlašovací akce může volat kdokoliv z internetu.
1. **Veřejný seznam zaměstnanců** – `uzivatele.seznam` vrátí jména všech uživatelů bez přihlášení.
2. **Hádání PINu** – zámek je jen na účet (5 chyb → 10 min). Útočník může zkoušet všechny účty souběžně
   (~720 pokusů denně na účet). Při ~60 uživatelích během dne s vysokou pravděpodobností uhodne aspoň jeden PIN.
3. **Převzetí účtu bez PINu** – nový uživatel nebo uživatel po resetu nemá PIN. Kdo zná jméno a adresu API,
   nastaví mu PIN dřív než on (`pin.nastav`).

Navíc: hash PINu je SHA-256 se solí. Čtyřmístný PIN má jen 10 000 možností, takže kdo by získal list `Uzivatele`
(export, kopie, omyl ve sdílení), zjistí všechny PINy během chvilky.

**Data ani provoz CS2 se nesmí ztratit ani přerušit.** Skladníci budou dál pracovat na čtečkách Urovo, závazná
pravidla skenování v `CLAUDE.md` platí beze změny.

## Rozhodnutí vlastníka (závazná)
- **Registrace zařízení:** do aplikace se dá přihlásit jen ze zařízení (čtečka, prohlížeč na PC), které někdo
  oprávněný zaregistroval.
- **Limit chybných PINů na zařízení** (napříč všemi účty): překročení zablokuje **jen nová přihlášení na tom
  zařízení**. Kdo je na něm už přihlášený, pracuje dál – nesmí se přerušit rozdělaná kontrola ani ztratit fronta.
  Ostatní zařízení fungují normálně.
- **Odblokování zařízení:** automaticky po 1 hodině, nebo **ručně jen adminem** (ne vedoucí, ne manažer).
  Při ručním odblokování admin vidí, kolik chybných PINů padlo a na jaké účty.
- **Žádné generované PINy ani aktivační kódy pro uživatele** (pravidlo z 0.4.1 platí): PIN si dál nastavuje jen
  uživatel sám.

## Co udělat

### 1. Registrace zařízení
- **Nový list `Zarizeni`:** `id`, `nazev`, `token_hash`, `aktivni`, `registroval`, `registrovano`, `naposledy`,
  `chybne_piny`, `blokovano_do`, `poznamka`. Token zařízení se ukládá **jen jako SHA-256 hash**, nikdy v čitelné podobě.
- **Registrační kód:** oprávněný uživatel vygeneruje ve *Správě → Zařízení* jednorázový kód (6 znaků bez
  zaměnitelných znaků 0/O, 1/I, platnost 15 minut, jen jedno použití) a zadá název zařízení (např. „Čtečka 07“,
  „PC David“). Kódy drž v `CacheService`, ne v tabulce.
  - Nový klíč oprávnění **`zarizeni_registrace`**: výchozí role manažer a admin, admin ho může dát i vedoucím
    v matici Oprávnění.
  - **Blokovat, odblokovat a vyřadit zařízení smí jen admin** (`role: 'admin'`, jako `opravneni.uloz`).
- **Na zařízení:** neregistrované zařízení ukáže místo přihlášení obrazovku „Registrace zařízení“ s polem pro kód
  (velké pole, číselná i písmenná klávesnice, na čtečce běžné pole – žádné skenovací triky). Po zadání platného kódu
  server vydá **token zařízení** (náhodný, aspoň 64 hex znaků) a klient si ho uloží v `localStorage` **po skladech**
  přes `uloziste.js` (`cs.<sklad>.zarizeni`). Změna skladu ho smaže stejně jako ostatní data skladu.
- **Záložní cesta pro vlastníka:** menu tabulky *Aplikace CS → Registrační kód zařízení* vygeneruje kód i bez
  aplikace (první admin, ztracená všechna zařízení).
- **API:** klient posílá token zařízení v každém požadavku jako pole `zarizeni` vedle `token`.
  - Při zapnutém vyžadování (viz bod 5) server odmítne **každou akci kromě `ping` a registrace** bez platného
    a aktivního tokenu zařízení (kód chyby `ZARIZENI`). Klient na `ZARIZENI` ukáže obrazovku registrace,
    offline frontu přitom **nemaže** – odešle se po nové registraci.
  - Zablokované zařízení (limit PINů) odmítá jen `uzivatele.seznam`, `login`, `login.info` a `pin.nastav`
    (kód `ZARIZENI_BLOKOVANO`, hláška „Zařízení je dočasně zablokované, zavolej admina“ s časem odblokování).
    Ostatní akce s platným přihlášením fungují dál.
  - Vyřazené zařízení (`aktivni` = ne) neprojde vůbec.
  - `naposledy` aktualizuj nejvýš jednou za hodinu (ne při každém volání – zápis do tabulky je pomalý).
- **Správa → Zařízení (PC):** seznam zařízení (název, registroval, kdy, naposledy použito, stav), tlačítko
  *Nový registrační kód*. Jen admin: *Odblokovat*, *Vyřadit*, *Přejmenovat*. U zablokovaného zařízení výpis
  chybných pokusů (čas, účet) z listu `Log_chyb` nebo z vlastního záznamu – co je jednodušší a rychlé.

### 2. Ochrana proti hádání PINu
- **Limit na zařízení:** víc než **20 chybných PINů za hodinu** z jednoho zařízení (napříč účty) → `blokovano_do` =
  teď + 1 hodina. Limit je v `Nastaveni` (`limit_chybnych_pinu_zarizeni`, výchozí 20). Počítání pod zámkem jen při
  chybném pokusu (pravidlo z `CLAUDE.md`: přihlášení nečeká na globální zámek).
- **Prodlužující se zámek účtu:** 1. série 5 chyb → 10 minut, 2. série → 1 hodina, 3. série → zamčeno až do resetu
  adminem. Série se vynuluje úspěšným přihlášením. Nový sloupec `serie_zamku` v `Uzivatele`.
- **Záznam:** každé zablokování zařízení a každý zámek účtu zapiš do `Log_chyb` (bez PINu, jen jméno účtu,
  zařízení, čas). Admin je uvidí v *Přehledu* nebo ve *Správě → Zařízení* jako upozornění.
- **Zesílený hash PINu (pepř):** nový hash = `HMAC-SHA256(sůl + ':' + PIN, pepř)`
  (`Utilities.computeHmacSha256Signature`). Pepř je náhodná hodnota ve **Script Properties** (`pin_pepr`),
  vytvoří ji `setup()`, nikdy není v tabulce ani v repu. Sloupec `pin_verze` (prázdné/1 = starý hash, 2 = nový).
  Při úspěšném přihlášení se starým hashem přepočítej na nový. Nové a měněné PINy rovnou verze 2.
  Když pepř chybí (skript bez setupu), přihlášení s verzí 2 musí skončit srozumitelnou chybou, ne „špatný PIN“.

### 3. Bezpečné nastavení PINu
- `pin.nastav` jen ze zaregistrovaného zařízení (vyplývá z bodu 1).
- **Okno 24 hodin:** při založení uživatele nebo resetu PINu se uloží `pin_nastavit_do` = teď + 24 h. Po této době
  `pin.nastav` odmítne s hláškou „Čas na nastavení PINu vypršel, požádej o nový reset“. Platí pro Správu i menu tabulky.
- Uložit `pin_nastaven` (čas) a `pin_zarizeni` (název zařízení). Ve *Správě → Uživatelé* je ukaž u uživatele,
  aby šlo poznat podezřelé nastavení.
- **6místný PIN pro manažery a adminy:** jen pokud to vlastník potvrdí při shrnutí plánu (zeptej se). Skladníci
  a vedoucí zůstávají na 4 číslicích (rukavice).

### 4. Kontrola sdílení v `setup()`
- `setup()` (a nová položka menu *Aplikace CS → Zkontrolovat sdílení*) ověří přes `DriveApp`, že tabulka
  i složka fotek (pokud existuje) mají přístup „Omezený“ a žádné další editory/čtenáře kromě vlastníka.
  Když ne, ukáže jasné varování s návodem. Nic sama nemění.
- Složka fotek se při založení vytvoří jako soukromá (dnes výchozí stav – jen ověř a zachovej). Jednotlivé fotky
  zůstávají sdílené odkazem (rozhodnutí vlastníka).

### 5. Přechod bez výpadku
- Nové nastavení `vyzadovat_zarizeni` (TRUE/FALSE, výchozí **FALSE**) – mění ho admin ve Správě nebo vlastník
  v tabulce.
- Dokud je FALSE: aplikace funguje jako dnes (i starší frontend se starším tokenem). **Po úspěšném přihlášení
  na neregistrovaném zařízení server zařízení zaregistruje automaticky** (název „<jméno> – <datum>“, poznámka
  „automaticky při přechodu“), aby se čtečky nemusely registrovat ručně.
- Admin pak ve *Správě → Zařízení* zkontroluje seznam, nepoznaná zařízení vyřadí a zapne `vyzadovat_zarizeni`.
  Teprve od té chvíle platí bod 1 naplno a automatická registrace se vypne.
- Kompatibilita podle `CLAUDE.md` (Více skladů, bod 6): nový backend se starším frontendem a naopak, dokud je
  vyžadování vypnuté. Nová pole jen přidávat.
- Platí pro každý sklad zvlášť (každý backend má vlastní list `Zarizeni` a vlastní pepř).

### 6. Dokumentace a verze
- Aktualizuj `CLAUDE.md` (sekce Bezpečnost – závazná pravidla: token zařízení, limity, pepř, okno 24 h, nová akce
  API = rozhodnout, zda smí bez zařízení), `docs/specifikace.md`, `README.md` (postup přechodu krok za krokem pro
  vlastníka, registrace nové čtečky, co dělat při zablokování), `docs/CHANGELOG.md`.
- Verze **0.6.0** – zvyš `VERZE` v `web/sw.js` i `web/js/verze.js`, nové soubory do `SOUBORY` v `web/sw.js`.
- Do repa nic tajného: pepř, tokeny ani registrační kódy nikdy ne do kódu, logu ani `Log_chyb`.

## Postup
Než začneš psát kód, **shrň mi plán** a ukaž: nové listy a sloupce, změny v `mapaAkci_()` (které akce smí bez
zařízení), obrazovku registrace a záložku Zařízení (stačí textově), jak proběhne přechod hashů PINů a přechod na
vyžadování zařízení. Zeptej se na 6místný PIN pro manažery a adminy a na všechno, co je nejasné. Push jen se
souhlasem vlastníka; backend se nasazuje workflow *Nasadit backend* (nejdřív Zkouška).

## Hotovo, když
- Po nasazení s `vyzadovat_zarizeni` = FALSE funguje CS2 jako dřív a čtečky se po přihlášení samy objeví
  ve *Správě → Zařízení*. Data jsou beze změny.
- Po zapnutí vyžadování: požadavek bez tokenu zařízení (např. z jiného prohlížeče) nedostane seznam jmen,
  nepřihlásí se ani nenastaví PIN.
- Nová čtečka se zaregistruje kódem ze Správy; kód po použití nebo po 15 minutách nefunguje.
- 21 chybných PINů z jednoho zařízení za hodinu ho zablokuje pro přihlášení; přihlášený uživatel na něm dál
  pracuje a jeho fronta se odešle; jiná zařízení fungují. Za hodinu se odblokuje samo, admin ho odblokuje hned
  a vidí pokusy. Vedoucí ani manažer odblokovat nemůže.
- Třetí série chyb zamkne účet až do resetu adminem.
- Uživatel se starým PINem se přihlásí a jeho hash se přepočítá na verzi 2; v listu `Uzivatele` už nejde PIN zjistit
  bez pepře.
- PIN po resetu jde nastavit jen 24 hodin a jen ze zaregistrovaného zařízení.
- `setup()` upozorní, když je tabulka sdílená s někým dalším.
