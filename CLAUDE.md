# CLAUDE.md – Aplikace CS

Tento soubor čti na začátku každé práce v repu. Podrobné zadání je v `docs/specifikace.md`,
vzhled a ovládání v klikací maketě `docs/maketa.html` (otevři v prohlížeči). Práce probíhá po etapách
podle `docs/prompty/etapa-N.md`.

## O co jde
Webová aplikace (PWA) pro sklady firmy (od 0.5.0 **více skladů**: CS2 a 2–3 další). Hlavní aplikace = rozcestník
modulů; první a zatím jediný modul je **Kontrola expirací** (doby trvanlivosti barev a dalšího zboží). Sklad CS2 hlídá
dva podniky – **Stavebniny DEK** a **Stachema**, ostatní sklady jen Stavebniny DEK. Podniky i sklady mají stejný proces
i vzhled, liší se jen daty (číselník, lokace, záznamy, nastavení pásem). Nahrazuje starou aplikaci v AppSheet.

Uživatelé: skladníci na čtečkách **Urovo DT40 / DT50S / DT66** (Android, Chrome), vedoucí a manažeři (PC i mobil),
administrátor (vlastník projektu). Skladníci **nemají žádné firemní ani Google účty**.

## Architektura (závazná)
- `web/` – frontend: **statická PWA** bez build kroku (čisté HTML + CSS + JavaScript, ES moduly).
  Nasazení na **GitHub Pages** přes GitHub Actions (publikuje se jen složka `web/`).
- `apps-script/` – backend: **Google Apps Script** navázaný na Google tabulku (container-bound, `SpreadsheetApp.getActive()`),
  nasazený jako webová aplikace „Spustit jako: já“, „Přístup: kdokoliv“. Slouží jako JSON API (`doPost`).
- **Databáze = Google tabulka** (listy viz specifikace). Fotky = Google Disk (složka nastavená v listu Nastaveni).
- Časové spouštěče Apps Scriptu: plánovač kontrol (denně ráno), týdenní report (pondělí).
- `docs/` – specifikace, maketa, prompty. Na Pages se **nepublikuje**.
- **Více skladů:** jeden frontend + pro každý sklad **vlastní tabulka a vlastní Apps Script** (stejný kód), vše pod
  jedním Gmailem aplikace. Žádný sloupec „sklad“ v datech – oddělení zajišťují samostatné backendy.

## Pravidla
- **Repo je veřejné.** Nikdy do něj nedávej hesla, PINy, tokeny, e-mailové adresy, skutečná data ze skladu,
  jména zaměstnanců ani ID tabulky/složek. Konfigurace s citlivými hodnotami patří do listu `Nastaveni`
  nebo do Script Properties. URL webové aplikace Apps Scriptu ve `web/config.js` je v pořádku (bez PINu je k ničemu).
  Vzorové exporty z ERP vlastník drží mimo repo – do repa z nich nic nekopíruj (ani čísla položek, EAN, kódy lokací
  či názvy). Testovací soubory jen se **smyšlenými** hodnotami a jen v `docs/testovaci-data/` (jediná výjimka
  z `*.xlsx` / `*.csv` v `.gitignore`).
- **UI celé česky**, srozumitelně pro skladníky. Velká tlačítka (ovládání v rukavicích), vysoký kontrast, mobil na prvním místě.
- **Skenování:** řídí se závaznými pravidly v sekci *Skenování na čtečkách Urovo* níže.
- Komunikace frontend → Apps Script: `fetch` POST s `Content-Type: text/plain` (kvůli CORS bez preflightu), tělo JSON
  `{action, token, data}`, odpověď JSON `{ok, data | error}`.
- **Bezpečnost:** PIN se ukládá jen jako hash se solí a pepřem (od 0.6.0 `HMAC-SHA256(sůl + ':' + PIN, pepř)`,
  sloupec `pin_verze` = 2; starý SHA-256 = verze 1 se převede při přihlášení). Po přihlášení dostane klient náhodný
  token s platností do konce dne (Script Properties). Každá akce ověřuje token a oprávnění na serveru.
  Zámek účtu po 5 chybných PINech v sériích 10 min → 1 h → do resetu adminem. Podrobně: *Zabezpečení přihlášení* níže.
  **PIN si nastavuje jen sám uživatel** (první přihlášení „Nastav si PIN“, Můj účet → Změnit PIN). Uživatelé se zakládají
  jen se jménem a rolí, reset PINu = smazání PINu. Nikde negeneruj, nezobrazuj ani neposílej PIN jiným lidem
  a triviální PINy (stejné číslice, řady) odmítej na serveru (`overNovyPin_`) i v klientu (`web/js/pin.js`).
- **Script Properties jen pro malá a krátkodobá data** (tokeny) – limit 500 kB. Nic, co roste s provozem (idempotence
  dávek, logy), tam nepatří: dávky = `Kontroly.id_davky` + `CacheService`. Přihlášení nesmí číst celé Script Properties
  ani čekat na globální zámek (zámek jen na zápis chybného pokusu). Nová čtecí akce API patří do `BEZPECNE_OPAKOVAT`
  ve `web/js/api.js` (automatické opakování při výpadku sítě); zápisy ne – ty opakuje offline fronta.
- Zápisy do tabulky pod `LockService`. Log `Kontroly` se **nikdy nemaže**, záznamy se jen mění/uzavírají se stopou kdo/kdy.
- Výpadek signálu: záznamy se ukládají do fronty v IndexedDB a odesílají se na pozadí; fronta musí být vidět.
- Kód piš jednoduše a čitelně, s krátkými komentáři česky. Žádné frameworky bez důvodu; knihovny jen z CDN s pevnou verzí.
- Při každé změně ve `web/` zvyš `VERZE` v `web/sw.js` i `web/js/verze.js` (jinak čtečky drží starou cache)
  a nové soubory přidej do seznamu `SOUBORY` v `web/sw.js`.
- Po každé etapě: aktualizuj `README.md` (jak nasadit / co je hotové) a `docs/CHANGELOG.md`, commitni s popisným
  českým commitem. Push jen se souhlasem vlastníka.
- Když něco ve specifikaci chybí nebo si odporuje, **zeptej se**, nevymýšlej.

## Data a oprávnění (závazné – rozhodnutí vlastníka z etapy 4, 2026-11-01)
1. **Oprávnění, ne pevné role (od 0.4.2):** co role smí, určuje list `Opravneni` / *Správa → Oprávnění* (jen admin);
   admin má vždy vše. Každou novou akci API zařaď do `mapaAkci_()` s klíčem `opravneni` (nebo `prihlaseni: true`) –
   **oprávnění vždy ověřuje server** (`maOpravneni_`), klient podle `ma()` z `web/js/opravneni.js` jen skrývá ovládání.
   **Nový modul** přidá svou skupinu klíčů do `MODULY_OPRAVNENI` (Konfigurace.gs) s výchozími rolemi, svým akcím
   klíče v `mapaAkci_()` a dlaždici / obrazovky s klíči v klientu (`rozcestnik.js`, `OPRAVNENI_OBRAZOVEK` v `pc.js`);
   list a matice se doplní samy. Účty adminů spravuje jen admin (`muzeSpravovat_`).
2. **Kontrolují se jen lokace H nebo P s číslicí** (`LOKACE_KONTROLOVANA` = `/^[HP]\d/` – H1, P0…; ne PAL, PRIJEM,
   BAL, RAMP). Jen ty patří do plánovače a pokrytí (`mapaHlidanychLokaci_`). Klient importů má stejný regulár –
   při změně uprav obě místa.
3. **Podnik se ze souboru neurčuje** – Stachema a Stavebniny DEK mají oddělené exporty, podnik volí admin při importu.
4. **DATUM v exportu stavu = poslední naskladnění do lokace** (`Import_stav_lokaci.naskladneno`); používá se ve FEFO
   a v pravidle plánovače d). Import stavu ukládá jen hlídané zboží a vždy nahradí předchozí import podniku.
5. **Kódy zboží (od 0.4.3):** sken = lokace jen ve formátu lokace (`LOKACE_FORMAT`: H/P s číslicí a pomlčkami),
   všechno ostatní je kód zboží – EAN, interní `DEK104710`, číslo položky. Sloupec `ean` = „Čárový kód“, vždy text
   velkými písmeny bez mezer, nikdy validace „jen číslice“. Zboží hledej v `ean` i `cislo_polozky`
   (`hledaniPolozek_` / `kanonickyKod_` na serveru, `polozkaPodleKodu` / `kanonickyKod` v klientu).
   **Excel zahazuje úvodní nuly:** kódy porovnávej přes `klicKodu_` / `klicCisla_` (server) a `klicKodu` (klient), ne přes `===`. Kódy čti z buněk jako text (`hodnotaNaText`),
   rozklad lokace dělej z kódu, ne ze sloupců SLOUPEC / NOSNÍK. V tabulce drž kódy jako text (`TEXTOVE_SLOUPCE`).
6. **Velké objemy:** import musí zvládnout desítky tisíc řádků (DEK ~30 000) – čti a sčítej v prohlížeči, na server
   posílej jen výsledek; zapisuj hromadně (`zapisRadkyHromadne_`, `nahradRadkyPodniku_`), ne po řádcích.
   Cache Apps Scriptu pojme max. 100 kB na klíč (větší hodnoty komprimuj).
7. Import má vždy **náhled** (nic nezapíše) a teprve pak potvrzení; uzavření zboží importem (`import uzavřel`)
   nesmí zavřít záznam založený / ověřený / změněný po „stavu ke dni“.
8. **Klíč záznamu (od 0.5.1) = podnik + lokace + kód zboží + expirace + šarže** – `klicZaznamu_(lokace, ean, expirace,
   sarze)` na serveru, v klientu porovnání přes `klicKodu` + expirace + `stejnaSarze` (`web/js/zaznamy.js`). Prázdná šarže
   = chování do 0.5.0. Šarži vždy normalizuj (`normalizujSarzi_` / `normalizujSarzi`: oříznout, velká písmena, max. 40)
   a drž jako text (`TEXTOVE_SLOUPCE`). Kontrola duplicit (nové zboží) i kolizí (úprava expirace / šarže) musí brát
   všechny části klíče. **Šarže je jen evidence** (report Stachemě) – žádná další logika; pole na čtečce podle
   `sarze_pole` v `Nastaveni` (běžné textové pole, ruční zadání – pravidla skenování níže platí).
9. **Převod z AppSheetu (0.7.0):** řádky `Kontroly` s akcí `převod z AppSheetu` (`AKCE_PREVOD_APPSHEET`) se počítají
   do poslední kontroly lokace, **nikdy do výkonu lidí** (`zapocteno` = ne a statistiky po lidech je vynechávají i podle
   akce). Převod čte jen kopii listu v tabulce skladu – žádné ID jiných tabulek v kódu ani logu, e-maily ze sloupce
   Změnil nikdy do tabulky.

## Více skladů (závazné – rozhodnutí vlastníka z etapy 6, verze 0.5.0)
1. **Data skladů jsou úplně oddělená** – žádný sklad nevidí data jiného. Klient ukládá vše **po skladech**: localStorage
   jen přes `uloziste.js` / `sklad.js` (klíč `cs.<sklad>.<název>`; za zařízení jen `cs.sklad`, `cs.diagnostika`,
   `cs.rezimSkeneru`, `cs.kamera`, `cs.zmenySkladu`), IndexedDB `zaklady` s klíčem `<sklad>|<podnik>`. **Každá položka
   offline fronty nese `sklad` a odchází vždy na API svého skladu** (`volej(…, {sklad})`), nikdy na API aktuálního
   skladu, pokud je jiný. Položka bez `sklad` (z 0.4.x) patří `cs2`.
2. **Změna skladu je zakázaná, dokud jsou ve frontě neodeslané položky aktuálního skladu**; výjimka jen přes dvojí
   potvrzení se zahozením (zápis do diagnostiky). Změna = odhlášení a smazání dat starého skladu v zařízení.
3. **Podniky z listu `Podniky`** (server `podnikySkladu_()` / `podniky_()`, klient `podniky()` z `podniky.js`) – nikdy
   pevný seznam v kódu. Výchozí podniky (bez listu): DEK, STA jen když jsou pro něj řádky v `Nastaveni` (CS2).
   Sklad s jedním podnikem nemá přepínač podniků.
4. **Moduly zapíná po skladech jen vlastník** v listu `Moduly` (menu *Moduly skladu*). Každá akce modulu má v `mapaAkci_()`
   klíč `modul` – server ji u vypnutého modulu odmítne (`MODUL`), oprávnění vypnutého modulu se klientovi neposílají ani
   neukazují v matici. Přihlášení, účet, správa uživatelů a oprávnění jsou vždy zapnuté.
5. **Z aplikace nesmí jít nic, co mění kód, moduly nebo podniky** (admin skladu = role `admin` v aplikaci, do tabulky
   ani Apps Scriptu přístup nemá).
6. **Kompatibilita při přechodu:** nový backend musí fungovat se starším frontendem a nový frontend se starším backendem
   (nová pole v odpovědích jen přidávat, chybějící pole v klientu nahradit chováním CS2). Na čtečkách se nová verze
   projeví až po druhém otevření.
7. **Nasazení backendu** jen workflow *Nasadit backend* (ručně, z `main`; clasp 2.4.2 na runneru) nebo ručně v editoru.
   `scriptId`, `deploymentId` a přihlášení clasp jsou jen v GitHub Secrets (`SKLADY_JSON`, `CLASPRC_JSON`) – nikdy do
   repa ani do logu. Na firemním PC se nic neinstaluje (Node.js nejde – chybí práva správce).

## Zabezpečení přihlášení (závazné – rozhodnutí vlastníka z etapy 7, verze 0.6.0)
API je „Přístup: kdokoliv“ a jeho adresa je ve veřejném repu – přihlašovací akce může volat kdokoliv z internetu.
1. **Registrace zařízení:** při `vyzadovat_zarizeni` = TRUE (Nastaveni, podnik `SKLAD`) projde jen požadavek s platným
   tokenem zařízení (pole `zarizeni` vedle `token`). Token je náhodný (64 hex), v listu `Zarizeni` **jen jako SHA-256 hash**,
   v klientu po skladech (`cs.<sklad>.zarizeni`). Registrační kódy (6 znaků bez 0/O/1/I, 15 min, jedno použití) jen
   v `CacheService`. Token, kód ani PIN nikdy do tabulky, logu, `Log_chyb` ani repa.
2. **Každá nová akce API: rozhodni, jestli smí bez zařízení.** Výchozí je ne; `bezZarizeni: true` mají jen `ping`
   a `zarizeni.registruj`. Akce přihlášení (`uzivatele.seznam`, `login`, `login.info`, `pin.nastav`) mají
   `prihlasovaci: true` – zablokované zařízení je odmítne, ostatní akce s platným přihlášením fungují dál.
3. **Limit chybných PINů na zařízení** (napříč účty, `limit_chybnych_pinu_zarizeni`, výchozí 20/h): víc chyb za hodinu
   zablokuje **jen nová přihlášení na tom zařízení** na 1 hodinu – rozdělaná práce a fronta se nesmí přerušit.
   Odblokovat, vyřadit, přejmenovat zařízení a zapnout vyžadování smí **jen admin** (`role: 'admin'`); kód vygeneruje
   oprávnění `zarizeni_registrace` (výchozí manažer). Chybné PINy počítej pod zámkem jen při chybě.
4. **Zámek účtu po sériích** (`serie_zamku`): 10 min → 1 h → do resetu; 3. sérii odemkne jen admin (Správa) nebo
   vlastník (menu tabulky). Každý zámek a blokace zařízení do `Log_chyb` (jméno, zařízení, čas – bez PINu).
5. **Pepř** (`pin_pepr`) je jen ve Script Properties (každý sklad vlastní, založí ho `setup()`). Nikdy ho nemaž ani
   nepřepisuj – všechny PINy verze 2 by přestaly platit. Bez pepře musí přihlášení skončit srozumitelnou chybou `PEPR`.
6. **Okno 24 h na nastavení PINu** (`pin_nastavit_do`) po založení uživatele i resetu (Správa i menu tabulky);
   `pin.nastav` jen ze zaregistrovaného zařízení (při zapnutém vyžadování). Ukládej `pin_nastaven` a `pin_zarizeni`.
   PIN si dál nastavuje jen uživatel sám – žádné generované PINy ani aktivační kódy pro uživatele.
7. **Přechod:** dokud je vyžadování vypnuté, server po úspěšném přihlášení na neregistrovaném zařízení zařízení
   zaregistruje sám – jen když o to klient požádá (`registrovat_zarizeni: true`, aplikace 0.6.0+). Nová pole jen přidávat.
8. `setup()` a menu *Zkontrolovat sdílení* hlídají, že tabulka a složky fotek nejsou sdílené (nic samy nemění).

## Skenování na čtečkách Urovo (závazné – ověřeno na Urovo DT66, verze 0.2.3)
Hardwarový skener posílá kód **přes IME (commitText)**, ne jako stisky kláves. Každé z pravidel níže vzniklo z chyby,
kdy se skeny ztrácely (fungoval jen první sken). Při jakékoliv úpravě skenování nebo obrazovek se skenováním je
**neporušuj**; když se zdá, že je porušit potřeba, nejdřív se zeptej vlastníka.

1. **Nikdy `inputmode="none"`** na skenovacím poli – zavírá cestu, kterou sken chodí. Klávesnice se potlačuje
   readonly trikem (režim C: před `focus()` krátce `readOnly = true`, po ~50 ms zpět), záloha je obyčejné pole (režim B).
2. **Pole je viditelné a zaměřené** – ne mimo obrazovku, ne `display:none`, ne průhledné/0 px, dokud se na obrazovce
   skenuje. Je **jedno trvalé** (`#sken` v `web/index.html`, obsluha `web/js/skener.js`); obrazovky ho nikdy
   nepřekreslují ani nenahrazují, jen volají `zobrazSkener` / `skryjSkener` / `pripravSkener`.
3. **`focus()` jen synchronně v obsluze klepnutí** (přechod na skenovací obrazovku, ✓/✗, zavření dialogu, klepnutí
   kamkoliv). Fokus ze `setTimeout` / po `await` Android ignoruje – časovač smí jen kontrolovat stav (ukazatel
   zelená/šedá), ne fokus opravovat. Žádné „blur → časovač → focus“.
4. **Jen jedna cesta zachytávání:** zaměřené pole + událost `input`. Žádný globální `keydown` buffer ani jiný
   souběžný posluchač, který by skládal kód – dvě cesty si kradou text.
5. **Konec skenu = Enter, nebo pauza 250 ms od posledního `input`** (některé kusy Enter neposílají; IME může text
   doručit až po Enteru). Během skládání IME (`compositionstart`–`compositionend`) se nečeká na pauzu.
   Pauzou se ukončí jen **rychlý vstup** (celý text najednou přes IME, nebo znaky do ~50 ms po sobě); pomalé
   ruční psaní do pole ukončí jen Enter nebo tlačítko OK (od verze 0.3.1).
6. **Kamera jen za tlačítkem 📷** a po skenu, Zrušit i odchodu z aplikace se vždy vypne (zastavit všechny stopy streamu – `track.stop()`).
   Při přepnutí kamery nejdřív zastavit starý stream. ZXing se načítá z cache service workeru (pevná verze z CDN + SRI),
   ne až při otevření kamery ze sítě.

Ladění na čtečce: diagnostika je v aplikaci skrytá; zapne se 5× klepnutím na číslo verze v rozcestníku (události
klávesnice/IME, stav fokusu, přepínač režimu C/B, *Odeslat výpis* do listu `Log_chyb`). Ve výchozím stavu je vypnutá
a tak ji nech.

## Nasazení
1. Backend: workflow **Actions → Nasadit backend** (sklad / `vse`, nejdřív *Zkouška*) – `clasp push` + `clasp deploy
   --deploymentId` (stejná URL). Záloha: ručně v editoru Apps Scriptu každého skladu (README). Pak `setup()`, když verze
   přidala listy nebo sloupce.
2. Nový sklad: README → *Nový sklad – checklist* (tabulka, Apps Script, nasazení, `SKLADY_JSON`, setup, fotky, plánovač,
   příjemci reportu, moduly, `SKLADY` ve `web/config.js`, odkaz `?sklad=<kód>`).
3. Push do `main` → GitHub Actions nasadí `web/` na GitHub Pages.
