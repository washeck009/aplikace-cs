# Aplikace CS

Webová aplikace (PWA) pro sklady firmy. Hlavní aplikace je rozcestník modulů, prvním modulem je
**Kontrola expirací**. Od verze 0.5.0 slouží **více skladům**: jeden frontend, každý sklad má vlastní Google tabulku
a vlastní Apps Script (data skladů jsou úplně oddělená). Sklad CS2 hlídá podniky Stavebniny DEK a Stachema, ostatní
sklady jen Stavebniny DEK. Podrobné zadání: [docs/specifikace.md](docs/specifikace.md),
vzhled: [docs/maketa.html](docs/maketa.html), změny: [docs/CHANGELOG.md](docs/CHANGELOG.md).

**Rychlé odkazy:** [Převod Stachemy z AppSheetu (0.7.0)](#převod-záznamů-stachemy-z-appsheetu-verze-070) ·
[Přechod na 0.6.0 (zabezpečení)](#přechod-na-verzi-060-zabezpečení-přihlášení-pro-už-nasazenou-verzi-051) ·
[Registrace nové čtečky](#registrace-nové-čtečky-nebo-pc) · [Zablokované zařízení / zamčený účet](#zablokované-zařízení-nebo-zamčený-účet) ·
[Přechod na 0.5.1 (šarže)](#přechod-na-verzi-051-šarže-pro-už-nasazenou-verzi-050) ·
[Přechod CS2 na 0.5.0](#přechod-na-verzi-050-více-skladů-pro-už-nasazenou-verzi-045) ·
[Nasazení backendu (GitHub Actions)](#nasazení-backendu-do-skladů-github-actions--clasp) ·
[Nový sklad](#nový-sklad--checklist)

## Co je hotové

**Etapa 1 – základ**
- Google tabulka s listy podle specifikace, výchozí nastavení obou podniků, první administrátor.
- Přihlášení jménem a 4místným PINem, platnost do konce dne, po 5 chybných PINech zámek účtu na 10 minut.
- PWA instalovatelná na plochu čtečky: přihlášení → rozcestník → Expirace → Domů s přepínačem DEK / Stachema.
- Po přihlášení se číselník, lokace, záznamy na lokacích a nastavení podniku uloží do zařízení (pro práci při slabém signálu).

**Etapa 2 – Kontrola lokace (čtečka)**
- Skenovací pole je dole na obrazovce, drží fokus a reaguje na Enter (hardwarový skener Urovo v režimu klávesnice).
  Zelený pruh nad polem = připraveno ke skenování, šedý = klepni na pole. Na čtečce nevyskakuje klávesnice;
  ⌨ otevře ruční zadání kódu, 📷 skenuje kamerou.
- Po naskenování lokace se ukáže evidované zboží s pásmem, zbývajícími dny, kusy, posledním ověřením a poznámkou.
  U každého řádku ✓ Je tu / ✗ Není tu / ✎ Upravit (expirace, kusy, poznámka, Vydáno / Zlikvidováno, fotka).
- Přidání zboží skenem čárového kódu, expirace MM/RR s automatickým lomítkem; neznámý kód → ruční číslo položky a příznak
  „k doplnění“. Stejné zboží se stejnou expirací se nezaloží dvakrát – existující záznam se označí ✓.
- **Lokace hotová** (dialog pro neoznačené řádky) a **Bez expiračního zboží** (s potvrzením).
- Celá lokace odchází na server jednou dávkou. Bez signálu se dávka uloží do zařízení a odešle se sama;
  v hlavičce je žlutá ikona ⇡ s počtem neodeslaných (klepnutím seznam a *Odeslat teď*).
- Lokace se započítá max. 1× za den na uživatele; na Domů je počet dnes započtených lokací.
- Fotky se zmenší v čtečce (max. 1600 px) a uloží na Google Disk, sdílené „kdokoli s odkazem“.
- Neznámá lokace se při dokončení založí s příznakem `k_overeni`.

**Etapa 3 – Úkoly, Blíží se expirace, plánovač**
- **Moje úkoly** (čtečka): úkoly pro mě a pro „kdokoliv“ ve zvoleném podniku, lokace podle trasy (hala → řada →
  sloupec → nosník), hotové přeškrtnuté, průběh x z y. *Začít / pokračovat* otevře kontrolu s nabídkou zbývajících
  lokací (klepnutím nebo skenem). Dokončení lokace (kýmkoliv) ji odškrtne ve všech otevřených úkolech; s poslední
  lokací je úkol splněný. Na Domů je počet otevřených úkolů.
- **Blíží se expirace** (čtečka): záznamy na lokacích podle zbývajících dní, filtr *Červené + expirované* / *Žluté* /
  *Vše*, akce *Na lokaci* (otevře kontrolu lokace), *Vydáno*, *Zlikvidováno* – zapíše se do logu s kým a kdy
  (i bez signálu přes frontu). Na Domů je počet červených + expirovaných.
- **PC – Úkoly** (v rozcestníku dlaždice *Expirace – řízení*): nový úkol (komu, lokace – jednotlivé,
  čárkou, rozsah „od až do“ v rámci řady, volitelně zboží, termín, poznámka), přehled úkolů s průběhem, zrušení,
  pravidla plánovače.
- **Plánovač** (každý den kolem 5:30): pro každý podnik a pravidlo (červené pásmo neověřené / lokace bez kontroly /
  zboží z importu bez záznamů) nejvýš jeden otevřený úkol pro „kdokoliv“ s max. 20 nejnaléhavějšími lokacemi
  podle trasy; bez duplicit s otevřenými úkoly. Ručně: menu *Aplikace CS → Plánovač – spustit teď*.

**Etapa 4 – Řízení: přehled, záznamy, správa, importy**
- **Oprávnění v řízení:** vedoucí vidí přehled, záznamy a úkoly (i kolik je hotovo), ale úkoly nezadává ani neruší;
  manažer navíc zadává a ruší úkoly; admin navíc Správa a Importy. Hlídá i server.
- **Přehled** za zvolený podnik: pokrytí lokací za 30 / 90 dní, kontroly tento týden proti cíli, červené pásmo,
  expirované na lokaci, zboží bez kontroly a naskladněné po kontrole (z importu), plnění úkolů, položky k doplnění;
  **mapa pokrytí** (řádek = hala · řada, barva podle dní od kontroly), kontroly po lidech za 8 týdnů, zboží podle pásem
  + trend, **FEFO** (odkud vychystávat: nejbližší expirace, při shodě dřív naskladněné). Výpočet drží server 5 minut v cache.
- **Záznamy**: hledání (lokace, EAN, číslo, název), filtr pásma a stavu, řazení kliknutím na sloupec, **export .xlsx**
  s aktuálním filtrem a **log kontrol** za období (max. 366 dní).
- **Správa** (admin): uživatelé (přidat jen jméno a roli, role, aktivní, PIN nastaven ano/ne, reset PINu – od 0.4.1
  i manažer), nastavení po podnicích, položky k doplnění (doplnit název nebo spárovat s číslem položky).
- **Importy** (admin) z xlsx / csv, podnik se volí při importu, vždy náhled → *Importovat*:
  - *Číselník* (Čárový kód / EAN, Číslo položky, Název položky) – nové přidá, změny přepíše, položky „k doplnění“ doplní.
  - *Lokace* (LOKACE) – jen H nebo P s číslicí (H1, P0…); regálové `H2-P-37-1` / `H1-AB-12` aktivní, zóny
    (`H2-ZASOBNIK`) neaktivní; BAL, RAMP, PRIJEM, PAL… se přeskočí.
  - *Stav na lokacích* (export DATUM, UMISTENI, ID_POLOZKY, POL_NAZEV, MNOZ_ZAKL_MJ, ZAKL_MJ) – prohlížeč sečte řádky
    za lokaci a položku (DATUM = nejnovější naskladnění) a pošle jen lokace H/P a hlídané zboží. Server uzavře zboží,
    které z lokace zmizelo (*Není na lokaci*, v Kontrolách `import uzavřel`; záznamy založené / ověřené po čase
    exportu se neuzavřou), založí chybějící lokace H/P a nahradí předchozí import podniku.
- **Plánovač d) Naskladněno po poslední kontrole**: lokace s hlídaným zbožím naskladněným (DATUM) po poslední dokončené
  kontrole lokace, jen naskladnění za posledních `planovac_naskladneno_dni` (výchozí 14); vypíná
  `planovac_naskladneno_zapnuto`. Do plánovače ani pokrytí nepatří lokace mimo H/P.
- Čárové kódy a čísla položek se porovnávají bez úvodních nul (Excel je u čísel zahazuje) – sken `0…` najde i EAN
  uložený bez nuly.
- Ukázkové soubory se **smyšlenými** daty pro vyzkoušení importů: [`docs/testovaci-data/`](docs/testovaci-data/).

**Verze 0.4.1 – vlastní PIN**
- Uživatel se zakládá bez PINu; po výběru jména si PIN nastaví sám (*Nastav si PIN*, 2×) a je přihlášen.
- *Můj účet* (odkaz v rozcestníku i v řízení) → změna PINu: současný + nový 2×; ostatní zařízení se odhlásí.
- Reset PINu (admin, manažer, menu tabulky) PIN smaže a odhlásí uživatele. Triviální PINy (1111, 1234, 4321…) zakázané.
- Manažer spravuje ve Správě uživatele (kromě adminů); nastavení a importy zůstávají adminovi.

**Verze 0.4.2 – oprávnění nastavitelná v aplikaci**
- Co která role smí, určuje matice *Správa → Oprávnění* (jen admin; list `Opravneni`): kontrola lokací, vydáno /
  zlikvidováno, moje úkoly, přehledy, záznamy a export, zadávání úkolů, správa uživatelů, importy, nastavení.
  Admin má vždy vše. Server kontroluje oprávnění u každé akce; aplikace podle nich skrývá dlaždice, menu a tlačítka.
- Uložení matice se zapíše do listu `Log_spravy` (kdo, kdy, co). Výchozí hodnoty = dosavadní pravidla.
- Nový modul jen přidá své klíče oprávnění (`MODULY_OPRAVNENI` v `Konfigurace.gs`).

**Verze 0.4.3 – kódy zboží nejen EAN**
- Sken: **lokace = kód ve formátu lokace** (H nebo P s číslicí, části oddělené pomlčkami – `H2-P-37-1`, `P0-K-45-1`),
  **všechno ostatní je kód zboží** – EAN, interní čárový kód `DEK104710`, číslo položky.
- Kód zboží se hledá v číselníku v *Čárovém kódu* (sloupec `ean`) i v *Čísle položky*; záznam dostane čárový kód
  z číselníku, takže sken čísla položky najde stejný záznam jako sken čárového kódu.
- Sloupec `ean` je v aplikaci „Čárový kód“ – text velkými písmeny bez mezer, bez kontroly „jen číslice“. Import
  číselníku: prázdný čárový kód = číslo položky; kód ve tvaru lokace nebo s nepovolenými znaky je chyba.

**Verze 0.5.0 – více skladů (etapa 6)**
- `web/config.js` má seznam `SKLADY` (kód, název, adresa API). Sklad se zvolí odkazem `…/aplikace-cs/?sklad=<kód>`,
  nebo při prvním spuštění obrazovkou *Ve kterém skladu pracuješ?* (jen když je skladů víc). Volba se pamatuje v zařízení;
  název skladu je v hlavičce přihlášení a rozcestníku.
- Vše, co si zařízení ukládá, je **po skladech**: přihlášení, poslední jméno, seznam uživatelů, data podniků (IndexedDB)
  i offline fronta – každá položka fronty nese kód skladu a odejde vždy na API svého skladu.
- **Změnit sklad** (na přihlašovací obrazovce, jen když je skladů víc) = odhlášení a smazání dat starého skladu ze zařízení.
  Dokud jsou ve frontě neodeslané změny aktuálního skladu, změna nejde („Nejdřív se připoj k síti a počkej, až se fronta
  odešle“); výjimka jen přes dvojí potvrzení *Zahodit neodeslané a změnit sklad* – zapíše se do diagnostiky.
- **Podniky** skladu jsou v listu `Podniky` (kód, název, barva, barva písma, pořadí, aktivní); sklad s jedním podnikem nemá
  přepínač podniků. **Moduly** skladu v listu `Moduly` (menu *Aplikace CS → Moduly skladu*) – vypnutý modul zmizí
  z rozcestníku, řízení i matice oprávnění a server jeho akce odmítne. Oba listy mění **jen vlastník v tabulce**.
- Čtečky CS2 po aktualizaci fungují bez nového výběru skladu (stará data v zařízení se přiřadí skladu `cs2`).
- Backend do všech skladů nahraje workflow **Nasadit backend** (GitHub Actions + clasp) – URL se nemění.

**Verze 0.5.1 – šarže**
- Nepovinná **šarže** u záznamu (sloupec `sarze` v `Zaznamy`) – součást klíče záznamu: stejné zboží se stejnou expirací
  a jinou šarží jsou dva záznamy. Pole *Šarže (nepovinné)* ve formuláři Nové zboží a Upravit na čtečce, šarže v řádcích
  na lokaci a v Blíží se expirace.
- Zapíná se po podnicích nastavením `sarze_pole` (Stachema zapnuto, DEK vypnuto) – *Správa → Nastavení podniku*.
- Řízení: sloupec Šarže v Záznamech (hledání, filtr), v exportu i v logu kontrol („šarže X → Y“). Jen evidence pro report
  Stachemě – jinak s šarží aplikace nic nedělá.

**Verze 0.6.0 – zabezpečení přihlášení (etapa 7)**
- **Registrace zařízení:** přihlásit se jde jen ze zaregistrované čtečky / PC (po zapnutí ve *Správě → Zařízení*).
  Registrační kód (6 znaků, 15 minut, jednou) vygeneruje manažer / admin, záložně vlastník v menu tabulky.
- **Limit chybných PINů na zařízení:** víc než 20 za hodinu (napříč účty) zablokuje na tom zařízení nová přihlášení
  na hodinu; kdo je přihlášený, pracuje dál. Odblokuje se samo, nebo ho hned odblokuje admin.
- **Zámek účtu v sériích:** 10 minut → 1 hodina → do resetu adminem.
- **PIN s pepřem:** z listu `Uzivatele` už PIN nejde zjistit; starší hashe se převedou při přihlášení.
- **Okno 24 h** na nastavení PINu po založení / resetu; Správa ukazuje, kdy a na jakém zařízení si ho uživatel nastavil.
- Setup a menu *Zkontrolovat sdílení* upozorní, když je tabulka nebo složka fotek sdílená.

**Verze 0.7.0 – převod Stachemy z AppSheetu (etapa 5a)**
- Menu *Aplikace CS → Převod z AppSheetu (Stachema)*: jednorázový převod záznamů STA ze staré aplikace (kopie listu
  v tabulce skladu) – náhled s protokolem, přiřazení přezdívek ze sloupce Změnil ke jménům, pak zápis.
- Datum poslední změny ze staré aplikace = poslední kontrola lokace (plánovač ji zná), ne výkon lidí.

## Struktura repa

| Složka | Obsah |
|---|---|
| `web/` | Frontend – statická PWA (HTML, CSS, JavaScript), nasazuje se na GitHub Pages |
| `apps-script/` | Backend – Google Apps Script navázaný na Google tabulku (JSON API) |
| `.github/workflows/pages.yml` | Automatické nasazení složky `web/` na GitHub Pages |
| `.github/workflows/nasadit-backend.yml`, `.github/scripts/nasadit-backend.sh` | Ruční nasazení `apps-script/` do Apps Scriptů skladů (clasp) |
| `docs/` | Specifikace, maketa, prompty, changelog (na web se nepublikuje) |

---

## Nasazení krok za krokem

Celé nastavení se dělá jednou pro první sklad (CS2). Další sklad: [Nový sklad – checklist](#nový-sklad--checklist).
Potřebuješ Google účet aplikace (Gmail – všechny sklady běží pod ním) a přístup k tomuto repu na GitHubu.

### 1. Založ Google tabulku

1. Otevři [sheets.google.com](https://sheets.google.com) → **Prázdná tabulka**.
2. Pojmenuj ji, např. *Aplikace CS – data*.
3. Tabulku **nesdílej** s nikým, kdo ji nemusí upravovat – jsou v ní uživatelé a hashe PINů.
   Skladníci k tabulce přístup nepotřebují, pracují jen přes aplikaci.

### 2. Vlož kód Apps Scriptu

1. V tabulce: **Rozšíření → Apps Script**. Otevře se editor s projektem navázaným na tabulku.
2. Vlevo nahoře klikni na *Projekt bez názvu* a pojmenuj ho *Aplikace CS*.
3. Vlevo **Nastavení projektu** (ozubené kolo):
   - zaškrtni **Zobrazit v editoru soubor manifestu „appsscript.json“**,
   - zkontroluj **Časové pásmo: (GMT+01:00) Praha**.
4. Zpět v **Editoru** (ikona `< >`) otevři `appsscript.json`, smaž obsah a vlož obsah souboru
   [`apps-script/appsscript.json`](apps-script/appsscript.json).
5. Pro každý soubor `.gs` ze složky [`apps-script/`](apps-script/) – `Api.gs`, `Auth.gs`, `Fotky.gs`, `Import.gs`,
   `Konfigurace.gs`, `Kontrola.gs`, `Listy.gs`, `Opravneni.gs`, `Planovac.gs`, `Prehled.gs`, `Setup.gs`, `Sklad.gs`,
   `Prevod.gs`, `Sprava.gs`, `Ukoly.gs`, `Zarizeni.gs` (16 souborů):
   - klikni na **+** vedle *Soubory* → **Skript**, zadej název bez `.gs` (např. `Api`),
   - smaž předvyplněný obsah a vlož celý obsah souboru z repa.
6. Výchozí soubor `Kód.gs` smaž (tři tečky vedle názvu → *Smazat*).
7. Ulož (ikona diskety nebo Ctrl+S).

> Kód z repa zkopíruješ nejsnáz tak, že soubor na GitHubu otevřeš a klikneš na ikonu **Copy raw file**.

### 3. Spusť setup (založí listy a prvního administrátora)

1. Vrať se do tabulky a **obnov stránku** (F5). Po chvíli se v horní liště objeví menu **Aplikace CS**.
2. **Aplikace CS → Založit / doplnit listy (setup)**.
3. Poprvé Google požádá o autorizaci: *Pokračovat* → vyber svůj účet → *Rozšířená nastavení* →
   *Přejít na Aplikace CS (nebezpečné)* → *Povolit*. (Varování je běžné u vlastních skriptů, které Google neověřoval.)
4. Po autorizaci spusť menu **znovu**. Skript založí listy a zeptá se na **jméno administrátora** (to jsi ty).
   PIN si nastavíš sám hned při prvním přihlášení v aplikaci (vybereš své jméno → *Nastav si PIN*);
   uloží se jen jako hash, nikde jinde se neobjeví.
5. Zkontroluj, že vznikly listy `Uzivatele`, `Polozky`, `Lokace`, `Zaznamy`, `Kontroly`, `Ukoly`, `Nastaveni`,
   `Podniky`, `Moduly`, `Opravneni`, `Log_spravy`, `Import_stav_lokaci` a `Log_chyb`, že v `Podniky` jsou podniky
   skladu (nová tabulka jen `DEK`; tabulka CS2 z doby před 0.5.0 `DEK` + `STA`), v `Nastaveni` hodnoty pro každý podnik,
   v `Moduly` řádek `expirace` = `TRUE` a v `Opravneni` matice oprávnění s výchozími hodnotami.
   Další podnik (CS2 má Stachemu): přidej řádek do `Podniky` a spusť setup znovu – doplní jeho nastavení.

Setup můžeš spouštět opakovaně – doplní jen to, co chybí, nic nepřepíše.

6. **Aplikace CS → Povolit fotky (Google Disk)**. Google požádá o další oprávnění (přístup k Disku) – povol stejně
   jako v bodu 3. Skript založí na tvém Disku složky *Aplikace CS – fotky – Stavebniny DEK* a *… – Stachema*
   a jejich ID zapíše do listu `Nastaveni` (`slozka_fotky_id`). Chceš-li jinou složku, přepiš ID v `Nastaveni`.
7. **Aplikace CS → Plánovač – zapnout denní spouštění (5:30)**. Google požádá o oprávnění ke spouštěčům – povol.
   Plánovač pak každé ráno vytvoří úkoly (stav spouštěče je vidět v PC části na obrazovce Úkoly).

**Co kdo smí:** *Expirace – řízení → Správa → Oprávnění* (jen admin) – zaškrtávací matice role × oprávnění.

**Další uživatelé:** v aplikaci *Expirace – řízení → Správa* (s oprávněním Správa uživatelů), nebo menu **Aplikace CS → Přidat
uživatele** – jen **jméno a role**, bez PINu. Roli napiš číslem (1 skladník, 2 vedoucí, 3 manažer, 4 admin) nebo slovem –
velká písmena ani háčky nevadí. Uživatel si PIN nastaví sám při prvním přihlášení (vybere jméno → *Nastav si PIN*,
PIN 2×) – ať to udělá hned, do té doby si ho může nastavit kdokoliv, kdo vybere jeho jméno.
**Změna PINu:** každý sám v aplikaci – rozcestník → *Můj účet*.
**Zapomenutý PIN nebo zamčený účet:** *Správa → Resetovat PIN*, nebo menu **Aplikace CS → Resetovat PIN / odemknout
uživatele** (jméno najde i bez háčků). Reset PIN smaže a odhlásí uživatele; při dalším přihlášení si nastaví nový.
PINy jako 1111, 1234 nebo 4321 aplikace nepřijme.
Deaktivace uživatele: *Správa* → zrušit *Aktivní* (nebo v listu `Uzivatele` přepiš `aktivni` na `FALSE`).

### 4. Nasaď webovou aplikaci (API)

1. V editoru Apps Scriptu vpravo nahoře **Nasadit → Nové nasazení**.
2. Ozubené kolo u *Vyberte typ* → **Webová aplikace**.
3. Vyplň:
   - Popis: např. `etapa 1`,
   - **Spustit jako: Já**,
   - **Kdo má přístup: Kdokoli**.
4. **Nasadit** → zkopíruj **URL webové aplikace** (končí na `/exec`).
5. Kontrola: otevři URL v prohlížeči – musí se ukázat text *Aplikace CS – API běží*.

**Po každé změně kódu Apps Scriptu** (další etapy): workflow
[Nasadit backend](#nasazení-backendu-do-skladů-github-actions--clasp), nebo ručně **Nasadit → Spravovat nasazení** →
tužka → *Verze: Nová verze* → **Nasadit**. URL zůstane stejná. (Nové nasazení by vytvořilo novou URL.)

### 5. Vlož URL do aplikace

1. Na GitHubu otevři soubor [`web/config.js`](web/config.js) → tužka (Edit).
2. Do seznamu `SKLADY` doplň sklad – kód (malými písmeny, bude v odkazu `?sklad=`), krátký název (vejde se do hlavičky
   čtečky) a URL z kroku 4:
   ```js
   export const SKLADY = [
     { kod: 'cs2', nazev: 'CS2', api: 'https://script.google.com/macros/s/…/exec' }
   ];
   ```
3. **Commit changes** přímo do větve `main`.

URL do veřejného repa patří – bez platného PINu se přes ni nic nedostane. ID skriptu a přihlášení clasp do repa nepatří
(jsou v GitHub Secrets).

### 6. Zapni GitHub Pages

1. Na GitHubu v repu **Settings → Pages**.
2. **Build and deployment → Source: GitHub Actions**.
3. Záložka **Actions** – běh *Nasazení na GitHub Pages* musí skončit zeleně
   (spouští se po každé změně ve `web/`; ručně: Actions → Nasazení na GitHub Pages → *Run workflow*).
4. Adresa aplikace je `https://<tvůj-github-účet>.github.io/aplikace-cs/` (najdeš ji i v Settings → Pages).

### 7. Nainstaluj aplikaci na čtečku

1. Na čtečce otevři **Chrome** a zadej adresu z kroku 6 **s kódem skladu**, např.
   `https://<tvůj-github-účet>.github.io/aplikace-cs/?sklad=cs2` (bez něj se při víc skladech aplikace na sklad zeptá).
2. Menu **⋮ → Přidat na plochu** (nebo *Instalovat aplikaci*) → *Instalovat*.
3. Spusť aplikaci z ikony **Aplikace CS** na ploše – otevře se bez lišty prohlížeče.
4. Přihlas se: vyber jméno, zadej PIN. Čtečka si pamatuje posledního uživatele.

Nová verze webu se na čtečku dostane sama: při spuštění se na pozadí stáhne a projeví se při dalším otevření aplikace.

---

## Převod záznamů Stachemy z AppSheetu (verze 0.7.0)

Jednorázově, jen podnik **Stachema (STA) ve skladu CS2**. Převádí se aktuální stav záznamů a datum jejich poslední
změny (= poslední kontrola); samostatný log kontrol ze staré aplikace se nepřevádí. Spouštěj mimo směnu – zápis drží
zámek tabulky (čtečky mezitím chvíli čekají, nic se neztratí).

1. **Backend 0.7.0** do CS2: workflow *Nasadit backend* (sklad `cs2` stačí), ručně nový soubor
   [`Prevod.gs`](apps-script/Prevod.gs) a změněné [`Konfigurace.gs`](apps-script/Konfigurace.gs),
   [`Prehled.gs`](apps-script/Prehled.gs), [`Setup.gs`](apps-script/Setup.gs) + *Nová verze*. Setup není potřeba;
   po F5 v tabulce přibude v menu *Převod z AppSheetu (Stachema)*.
2. **Sdílej starou tabulku** z AppSheetu s Gmailem aplikace **jen pro čtení** (Sdílet → zadat Gmail aplikace → *Čtenář*).
3. Přihlášený jako Gmail aplikace otevři starou tabulku → pravým na list se záznamy → **Kopírovat do → Existující
   tabulka** → vyber tabulku skladu CS2. V tabulce skladu vznikne list „Kopie … “. (Kdyby *Kopírovat do* chybělo,
   majitel staré tabulky musí čtenářům povolit stahování a kopírování.)
4. V tabulce skladu **Aplikace CS → Převod z AppSheetu (Stachema)** → potvrď název zkopírovaného listu → **náhled**.
   Nic se nezapíše kromě dvou pomocných listů:
   - `Prevod_AppSheet` – protokol: kolik řádků, kolik se převezme (podle stavu), sloučené duplicity, kolize s aplikací,
     chyby podle důvodu, všechny hodnoty *Stav položky*, zboží mimo číselník, nové lokace; pod tím řádky, které se
     nepřevedou, s důvodem,
   - `Prevod_AppSheet_jmena` – všechny přezdívky ze sloupce *Změnil* s počty. Do sloupce `jmeno` napiš jméno uživatele
     tak, jak je v listu `Uzivatele` (přesná shoda se doplní sama). Nepřiřazené se zapíšou jako `AppSheet`.
5. Zkontroluj protokol. Neznámé hodnoty *Stav položky* se nepřevedou – oprav je v kopii listu, nebo je nech být.
   Po doplnění jmen spusť menu znovu (náhled se přepočítá) a dialog **Zapsat převod teď?** potvrď **Ano**.
6. Když jsou kolize (stejný záznam už v aplikaci je, např. z testování): **Ano** = přeskočit (doporučeno),
   **Ne** = přepsat jen ty, kde je AppSheet novější.
7. Po zápisu se kopie listu sama smaže a v protokolu je *ZAPSÁNO*. Když zápis selže, protokol to napíše – **kopii listu
   pak smaž ručně** (jsou v ní údaje ze staré aplikace). Opakované spuštění nic nezdvojí.
8. **Kontrola v aplikaci:** Řízení → Záznamy (Stachema) – záznamy, stav, počty kusů, *Ověřeno* = datum ze staré
   aplikace; na čtečce otevři pár lokací Stachemy (po stažení dat). Data DEK se nemění.
9. **Zruš sdílení staré tabulky** s Gmailem aplikace (Sdílet → u Gmailu aplikace *Odebrat přístup*). Listy
   `Prevod_AppSheet` a `Prevod_AppSheet_jmena` můžeš po kontrole smazat.

Další spuštění upozorní, že převod už proběhl (`prevod_appsheet` v listu `Nastaveni`, podnik STA).
Na zkoušku: [`docs/testovaci-data/appsheet-zaznamy-ukazka.csv`](docs/testovaci-data/) do testovací tabulky.

---

## Přechod na verzi 0.6.0 (zabezpečení přihlášení, pro už nasazenou verzi 0.5.1)

Provoz se nepřeruší: dokud vyžadování registrace nezapneš, aplikace funguje jako dřív (i stará verze na čtečce).
Platí pro každý sklad zvlášť.

1. **Backend** do všech skladů: **Actions → Nasadit backend**, sklad `vse` (nejdřív *Zkouška*, pak ostře). Ručně
   ([záloha](#ruční-nasazení-záloha)): nový soubor [`Zarizeni.gs`](apps-script/Zarizeni.gs) a změněné
   [`Api.gs`](apps-script/Api.gs), [`Auth.gs`](apps-script/Auth.gs), [`Konfigurace.gs`](apps-script/Konfigurace.gs),
   [`Setup.gs`](apps-script/Setup.gs), [`Sklad.gs`](apps-script/Sklad.gs), [`Sprava.gs`](apps-script/Sprava.gs)
   + *Nová verze* nasazení.
2. **Setup v tabulce každého skladu:** F5 → **Aplikace CS → Založit / doplnit listy (setup)**. Google se může zeptat
   na oprávnění – povol (kontrola sdílení čte nastavení sdílení na Disku). Setup:
   - založí list `Zarizeni` a nové sloupce v `Uzivatele`, řádky `SKLAD` v `Nastaveni` (vyžadování **vypnuto**, limit 20),
   - vytvoří **pepř PINů** `pin_pepr` ve Script Properties (Nastavení projektu → Vlastnosti skriptu).
     **Nikdy ho nemaž ani neměň** – všechny nové PINy by přestaly platit. Nikam ho nekopíruj,
   - dá uživatelům, kteří ještě nemají PIN, **24 hodin** na jeho nastavení (pak jim PIN resetuj znovu),
   - zkontroluje sdílení tabulky a složek fotek a případně ukáže varování s návodem.
3. **Web 0.6.0** se nasadí sám po pushi. Na čtečkách a PC aplikaci **dvakrát** zavři a otevři a **přihlas se** –
   zařízení se tím samo zaregistruje (název „Jméno – datum“) a PIN se převede na nový hash.
4. Za pár dní (až se přihlásí všechny čtečky a PC) otevři jako admin **Řízení → Správa → Zařízení**:
   - přejmenuj zařízení na srozumitelné názvy (*Přejmenovat* – např. „Čtečka 07“),
   - **nepoznaná zařízení vyřaď**,
   - v panelu *Vyžadovat registraci zařízení* zvol **zapnuto** → *Uložit*. (Jde jen ze zaregistrovaného zařízení.)
5. Od té chvíle se přihlásí jen zaregistrovaná zařízení. Nové zařízení: [Registrace nové čtečky](#registrace-nové-čtečky-nebo-pc).
6. Uživatelé, kteří se od přechodu nepřihlásili, mají v *Správa → Uživatelé* starý hash PINu – zvaž jim PIN resetovat.

Vypnout vyžadování jde kdykoliv ve *Správě → Zařízení* nebo v tabulce (`Nastaveni`, podnik `SKLAD`,
`vyzadovat_zarizeni` = `FALSE`) – kdyby se admin sám odřízl.

### Registrace nové čtečky nebo PC

1. Manažer nebo admin (nebo kdo má oprávnění *Registrace zařízení*) v **Řízení → Správa → Zařízení** zadá název
   (např. „Čtečka 08“) → **Vygenerovat kód**. Kód platí 15 minut a jen jednou.
2. Na novém zařízení otevři aplikaci (`…/aplikace-cs/?sklad=<kód skladu>`) – ukáže se **Registrace zařízení**.
   Zadej kód → *Zaregistrovat zařízení* → pak normální přihlášení.
3. Nemá-li nikdo zaregistrované zařízení (první admin, ztracené čtečky): vlastník v tabulce **Aplikace CS →
   Registrační kód zařízení**.

### Zablokované zařízení nebo zamčený účet

- **Zařízení zablokované** („Zařízení je dočasně zablokované, zavolej admina“): na něm padlo víc než 20 chybných PINů
  za hodinu. Kdo je na něm přihlášený, pracuje dál. Odblokuje se samo za hodinu; hned ho odblokuje admin v *Správa →
  Zařízení → Odblokovat* – předtím v *Chybné PINy* zkontroluj, na jaké účty se zkoušelo (podezřelé → reset PINu
  těm účtům, zařízení případně *Vyřadit*).
- **Účet zamčený na 10 minut / hodinu:** počkat, nebo reset PINu (manažer, admin).
- **Účet zamčený do resetu** (3. série chybných PINů): odemkne jen admin – *Správa → Uživatelé → Resetovat PIN +
  odemknout* (nebo vlastník v menu tabulky). Uživatel si pak do 24 hodin nastaví nový PIN.
- Všechny blokace a zámky jsou v listu `Log_chyb` (bez PINů).
- **„Na serveru chybí klíč PINů (pin_pepr)“:** někdo smazal pepř. Spusť setup (založí nový jen, když ještě nikdo nemá
  nový hash) – jinak je potřeba uživatelům PIN resetovat.

---

## Přechod na verzi 0.5.1 (šarže, pro už nasazenou verzi 0.5.0)

1. **Backend** do všech skladů: **Actions → Nasadit backend**, sklad `vse` (nejdřív *Zkouška*, pak ostře). Ručně
   ([záloha](#ruční-nasazení-záloha)) se změnily jen [`Konfigurace.gs`](apps-script/Konfigurace.gs),
   [`Kontrola.gs`](apps-script/Kontrola.gs), [`Prehled.gs`](apps-script/Prehled.gs) a [`Sprava.gs`](apps-script/Sprava.gs)
   + *Nová verze* nasazení.
2. **Setup v každém skladu:** tabulka → F5 → **Aplikace CS → Založit / doplnit listy (setup)**. Do `Zaznamy` přidá sloupec
   `sarze` (text) a do `Nastaveni` klíč `sarze_pole` (STA = `TRUE`, DEK = `FALSE`). Stávající data se nemění.
   (Sloupec by se při první dávce doplnil i sám, ale nastavení `sarze_pole` jen setupem – bez něj pole na čtečce není.)
3. Web (verze **0.5.1**) se nasadí sám po pushi do `main`; na čtečkách dvakrát zavřít a otevřít.
4. Zkus: Stachema → Kontrola lokace → naskenuj zboží → ve formuláři je *Šarže (nepovinné)*; u DEK pole není.
   Pole zapneš / vypneš v *Správa → Nastavení podniku → Pole Šarže na čtečce*.

---

## Přechod na verzi 0.5.0 (více skladů, pro už nasazenou verzi 0.4.5)

Stávající tabulka a Apps Script CS2 se stanou skladem `cs2` **beze změny dat** – setup jen přidá listy `Podniky`
a `Moduly`. Pořadí nasazení webu a backendu nevadí: aplikace 0.4.5 funguje s novým serverem a aplikace 0.5.0 se starým
serverem (podniky DEK + Stachema a všechny moduly).

1. **Backend CS2** – buď workflow *Nasadit backend* (návod v další kapitole; poprvé s volbou *Zkouška*, pak ostře,
   sklad `cs2`), nebo ručně: v tabulce **Rozšíření → Apps Script**, přidej nový soubor `Sklad` a vlož
   [`Sklad.gs`](apps-script/Sklad.gs), **nahraď celý obsah** souborů [`Api.gs`](apps-script/Api.gs),
   [`Auth.gs`](apps-script/Auth.gs), [`Fotky.gs`](apps-script/Fotky.gs), [`Konfigurace.gs`](apps-script/Konfigurace.gs),
   [`Opravneni.gs`](apps-script/Opravneni.gs), [`Planovac.gs`](apps-script/Planovac.gs),
   [`Prehled.gs`](apps-script/Prehled.gs), [`Setup.gs`](apps-script/Setup.gs), ulož (Ctrl+S) a **Nasadit → Spravovat
   nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
2. V tabulce **obnov stránku** (F5) a spusť **Aplikace CS → Založit / doplnit listy (setup)**. Vzniknou listy
   `Podniky` (DEK a STA se současnými barvami – podle řádků STA v `Nastaveni`) a `Moduly` (`expirace` = `TRUE`).
   Ostatní listy a data zůstanou, jak jsou. V menu přibude **Moduly skladu**.
3. Web (verze **0.5.0**) se nasadí sám po pushi do `main`. Na čtečkách a PC aplikaci **dvakrát** zavři a otevři.
   Přihlášení, poslední jméno, uložená data i neodeslaná fronta zůstanou (patří skladu `cs2`), na sklad se aplikace
   neptá; v hlavičce rozcestníku je *Sklad CS2*.
4. Nové čtečky CS2 instaluj z odkazu `https://<tvůj-github-účet>.github.io/aplikace-cs/?sklad=cs2`.

Změna v listech `Podniky` a `Moduly` (i `Opravneni`) platí hned (spouštěč `onEdit` smaže cache), změna jinou cestou
nejpozději za 5 minut; čtečka ji uvidí po dalším otevření aplikace nebo přihlášení.

### Ověření etapy 6

- [ ] CS2 po aktualizaci funguje jako dřív: přihlášení, kontrola lokace, úkoly, přehledy; data v tabulce beze změny.
- [ ] Testovací druhý sklad (podle *Nový sklad – checklist*) má jen podnik DEK (bez přepínače podniků), vlastní uživatele
      a vidí jen svá data; čtečka s odkazem `?sklad=<kód>` se hlásí do správného skladu (název v hlavičce).
- [ ] Vypnutý modul (*Moduly skladu* → `expirace` = `FALSE`): dlaždice Expirace zmizí, v řízení zbude jen Správa
      (Uživatelé, Oprávnění) a server akce modulu odmítne. Pak modul zase zapni.
- [ ] Workflow *Nasadit backend* se skladem `vse` nahraje backend do obou skladů a URL zůstanou stejné.
- [ ] Bez signálu udělám kontrolu lokace → *Změnit sklad* nepustí (hláška o frontě); po návratu signálu se fronta odešle
      do správného skladu a teprve pak jde sklad změnit.

---

## Nasazení backendu do skladů (GitHub Actions + clasp)

Workflow **Nasadit backend** nahraje složku `apps-script/` do Apps Scriptů skladů a **aktualizuje stávající nasazení
na novou verzi** (`clasp deploy --deploymentId …` – URL zůstane stejná, nevzniká nové nasazení). Sklady jdou postupně;
když jeden selže, ostatní se dokončí a na konci je jasně napsáno, který sklad zůstal na staré verzi.
Na firemním PC nic instalovat nemusíš – clasp běží na serveru GitHubu. Potřebné údaje jsou v **GitHub Secrets**
(repo je veřejné – do repa ani do logu se nedostanou).

> clasp nahraje **všechny** soubory z `apps-script/` a soubory, které v repu nejsou (např. zapomenutý `Kód.gs`),
> v projektu Apps Scriptu smaže. Kód se v editoru Apps Scriptu ručně neupravuje – jediná pravda je repo.

### Jednorázově: zapnout Google Apps Script API

1. Přihlas se do prohlížeče **Gmailem aplikace** (účet, pod kterým jsou tabulky skladů).
2. Otevři [script.google.com/home/usersettings](https://script.google.com/home/usersettings).
3. **Google Apps Script API → Zapnuto**. (Bez toho clasp hlásí *User has not enabled the Apps Script API*; po zapnutí
   může trvat pár minut, než začne platit.)

### Jednorázově: přihlášení clasp → Secret `CLASPRC_JSON` (GitHub Codespaces)

Přihlášení se dělá v prohlížeči přes GitHub Codespaces (počítač v cloudu s terminálem) – na firemní PC se nic neinstaluje.

1. Na GitHubu otevři repo → zelené tlačítko **Code** → záložka **Codespaces** → **Create codespace on main**.
   Otevře se editor v prohlížeči; dole je **Terminál** (když ne: menu ☰ → *Terminal → New Terminal*).
2. Do terminálu napiš a potvrď Enterem:
   ```
   npm i -g @google/clasp@2.4.2
   ```
3. Pak:
   ```
   clasp login --no-localhost
   ```
   clasp vypíše dlouhý odkaz – otevři ho (Ctrl + klik). Přihlas se **Gmailem aplikace** (ne osobním ani firemním účtem)
   a povol přístup. Google pak buď ukáže kód – zkopíruj ho a vlož do terminálu, nebo skončí na stránce
   *localhost … nelze se připojit* – v tom případě zkopíruj **celou adresu z adresního řádku** a vlož ji do terminálu.
   clasp odpoví *Authorization successful* (případně *You are logged in as …*).
4. Vypiš přihlašovací soubor:
   ```
   cat ~/.clasprc.json
   ```
   a zkopíruj **celý** výpis (od `{` po `}`). Je to tajný údaj – nikam jinam ho nevkládej.
5. Na GitHubu v repu **Settings → Secrets and variables → Actions → New repository secret**:
   *Name* `CLASPRC_JSON`, *Secret* = zkopírovaný obsah → **Add secret**.
6. **Codespace smaž** (je v něm přihlášení): [github.com/codespaces](https://github.com/codespaces) → ⋯ u codespace →
   **Delete**.

### Seznam skladů → Secret `SKLADY_JSON`

Pro každý sklad potřebuješ dvě ID (oboje v projektu Apps Scriptu skladu – tabulka → **Rozšíření → Apps Script**):

- **scriptId** – **Nastavení projektu** (ozubené kolo vlevo) → *ID* → **ID skriptu** → *Kopírovat*.
- **deploymentId** – **Nasadit → Spravovat nasazení** → vyber aktivní nasazení *Webová aplikace* → **ID nasazení**
  → *Kopírovat*. (Je to i část URL webové aplikace mezi `/s/` a `/exec`.)

Secret **`SKLADY_JSON`** (Settings → Secrets and variables → Actions → New repository secret) je seznam všech skladů:

```json
[
  { "kod": "cs2", "scriptId": "ID skriptu CS2", "deploymentId": "ID nasazení CS2" },
  { "kod": "dalsi", "scriptId": "ID skriptu dalšího skladu", "deploymentId": "ID nasazení dalšího skladu" }
]
```

`kod` = stejný kód jako v `web/config.js`. GitHub hodnotu secretu už nikdy neukáže – **kopii si drž mimo repo**
(např. ve správci hesel); při přidání skladu vložíš do secretu (*Update*) celý seznam znovu.

### Nasazení

1. Na GitHubu **Actions → Nasadit backend → Run workflow**.
2. *Branch* `main`, **sklad** = kód skladu (např. `cs2`) nebo `vse` = všechny sklady ze `SKLADY_JSON`,
   **Zkouška** zaškrtnutá → **Run workflow**. Zkouška nic nenahraje – jen ověří přihlášení, přístup ke skriptu a že
   nasazení s tím ID existuje.
3. Po doběhnutí otevři běh – **Summary** ukáže tabulku skladů s výsledkem.
4. Když je zkouška zelená, spusť znovu **bez** *Zkouška* → kód se nahraje a nasazení dostane novou verzi (popis
   *Aplikace CS 0.5.0 (commit)*). Každý sklad má v souhrnu ✅ / ❌.
5. Přidala-li verze listy nebo sloupce (README to u přechodu napíše), spusť v tabulce každého skladu **setup**.

Workflow jde spustit jen ručně a jen z větve `main` tohoto repa (ne z forků ani pull requestů).

### Když nasazení selže

- Souhrn běhu řekne, který sklad **zůstal na staré verzi** – ostatní jsou nasazené. Po opravě spusť workflow jen pro ten sklad.
- *invalid_grant*, *unauthorized*, *Přihlášení vypršelo*, *No credentials found* → přihlášení clasp vypršelo nebo bylo
  zrušeno (např. změna hesla Gmailu aplikace) → zopakuj **Codespaces** výše a secret `CLASPRC_JSON` aktualizuj (*Update*).
- *User has not enabled the Apps Script API* → zapni API (výše) a za pár minut zkus znovu.
- Zkouška hlásí, že nasazení nenašla, nebo *Requested entity was not found* → špatné `scriptId` / `deploymentId`
  v `SKLADY_JSON` (nebo skript patří jinému účtu než Gmailu aplikace).
- *Kód nahrán, nasazení selhalo* → v Apps Scriptu je nový kód, ale webová aplikace běží na staré verzi; spusť workflow
  pro sklad znovu, nebo v editoru **Nasadit → Spravovat nasazení** → tužka → *Nová verze* → **Nasadit**.
- Když nic z toho nepomůže, nasaď ručně (níže) – aplikace funguje stejně.

### Ruční nasazení (záloha)

Pro **každý** sklad zvlášť:

1. Otevři tabulku skladu → **Rozšíření → Apps Script**.
2. **Nahraď celý obsah** všech souborů verzemi z repa (na GitHubu soubor otevři → *Copy raw file*):
   [`appsscript.json`](apps-script/appsscript.json) (v editoru viditelný po zaškrtnutí *Zobrazit soubor manifestu*
   v Nastavení projektu) a 16 skriptů [`Api.gs`](apps-script/Api.gs), [`Auth.gs`](apps-script/Auth.gs),
   [`Fotky.gs`](apps-script/Fotky.gs), [`Import.gs`](apps-script/Import.gs), [`Konfigurace.gs`](apps-script/Konfigurace.gs),
   [`Kontrola.gs`](apps-script/Kontrola.gs), [`Listy.gs`](apps-script/Listy.gs), [`Opravneni.gs`](apps-script/Opravneni.gs),
   [`Planovac.gs`](apps-script/Planovac.gs), [`Prehled.gs`](apps-script/Prehled.gs), [`Prevod.gs`](apps-script/Prevod.gs),
   [`Setup.gs`](apps-script/Setup.gs), [`Sklad.gs`](apps-script/Sklad.gs), [`Sprava.gs`](apps-script/Sprava.gs), [`Ukoly.gs`](apps-script/Ukoly.gs),
   [`Zarizeni.gs`](apps-script/Zarizeni.gs).
   Chybějící soubor přidej (**+** → *Skript*, název bez `.gs`). U přechodu na novou verzi README vždy píše, které
   soubory se změnily – stačí ty.
3. Ulož (Ctrl+S).
4. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
5. Když to přechod vyžaduje, v tabulce F5 a **Aplikace CS → Založit / doplnit listy (setup)**.

---

## Nový sklad – checklist

Vše pod **Gmailem aplikace** (stejný účet jako ostatní sklady – jedno přihlášení clasp pro všechny).

1. **Tabulka:** [sheets.google.com](https://sheets.google.com) → Prázdná tabulka → název např. *Aplikace CS – <sklad> – data*.
   Nesdílej ji (admin skladu pracuje jen v aplikaci, do tabulky ani Apps Scriptu přístup nemá).
2. **Apps Script:** v tabulce **Rozšíření → Apps Script** → pojmenuj projekt *Aplikace CS – <sklad>* → **Nastavení
   projektu**: zaškrtni *Zobrazit soubor manifestu*, časové pásmo *(GMT+01:00) Praha* → zkopíruj **ID skriptu**.
3. **Webová aplikace:** **Nasadit → Nové nasazení** → *Webová aplikace*, *Spustit jako: Já*, *Kdo má přístup: Kdokoli*
   → **Nasadit** (Google požádá o autorizaci – povol jako v kroku 3 nasazení) → zkopíruj **URL** a **ID nasazení**.
   Prázdný projekt jde nasadit; kód do něj nahraje workflow.
4. **Kód:** doplň sklad do Secretu `SKLADY_JSON` (celý seznam znovu – viz výše) → **Actions → Nasadit backend**
   se skladem `<kód>` (nejdřív zkouška, pak ostře). Bez workflow: [ruční nasazení](#ruční-nasazení-záloha).
   Kontrola: URL webové aplikace v prohlížeči ukáže *Aplikace CS – API běží*.
5. **Setup:** v tabulce F5 → **Aplikace CS → Založit / doplnit listy (setup)** → autorizace → spusť znovu → jméno
   **prvního admina skladu** (si nastaví PIN sám při prvním přihlášení do 24 hodin). Vznikne podnik **jen DEK**, modul
   `expirace` zapnutý, pepř PINů a vyžadování registrace zařízení **vypnuté** (zařízení se při prvním přihlášení
   zaregistrují sama). Setup zároveň zkontroluje sdílení tabulky.
6. **Fotky:** **Aplikace CS → Povolit fotky (Google Disk)** – založí složku na fotky (každý sklad svou).
7. **Plánovač:** **Aplikace CS → Plánovač – zapnout denní spouštění (5:30)** – spouštěč je v každém skriptu zvlášť,
   bez tohoto kroku nový sklad žádné úkoly z plánovače nedostane.
8. **Příjemci reportu a nastavení:** v listu `Nastaveni` (nebo v aplikaci *Správa → Nastavení podniku*) vyplň
   `report_prijemci` a zkontroluj pásma a cíle.
9. **Moduly:** **Aplikace CS → Moduly skladu** – nech zapnuté jen moduly, které sklad používá.
10. **Frontend:** do [`web/config.js`](web/config.js) přidej `{ kod: '<kód>', nazev: '<krátký název>', api: '<URL>' }`
    → commit a push do `main` → GitHub Pages se nasadí samo.
11. **Čtečky:** otevři `https://<tvůj-github-účet>.github.io/aplikace-cs/?sklad=<kód>` a nainstaluj aplikaci na plochu.
    Hlavička přihlášení ukazuje *Sklad <název>*. Zařízení, které už patří jinému skladu, se přepne až po odeslání
    fronty (a odhlásí se ze starého skladu).
12. **Ověření:** přihlas se jako admin skladu – v rozcestníku *Sklad <název>*, v Expiraci jen Stavebniny DEK bez
    přepínače, v *Správa → Uživatelé* jen uživatelé tohoto skladu. Pak založ uživatele a naimportuj data skladu.
13. **Zařízení:** až se na všech čtečkách a PC přihlásí, v *Správa → Zařízení* zkontroluj seznam, nepoznaná vyřaď
    a zapni **Vyžadovat registraci zařízení** (viz [Přechod na 0.6.0](#přechod-na-verzi-060-zabezpečení-přihlášení-pro-už-nasazenou-verzi-051)).

---

## Přechod na verzi 0.4.5 (rychlejší přihlášení, pro už nasazenou verzi 0.4.3 / 0.4.4)

Web (verze **0.4.5**) se nasadí sám po pushi do `main`. (Verze 0.4.4 – kamera – Apps Script neměnila.) V Apps Scriptu:

1. V tabulce **Rozšíření → Apps Script**.
2. **Nahraď celý obsah** šesti souborů verzí z repa: [`Api.gs`](apps-script/Api.gs), [`Auth.gs`](apps-script/Auth.gs),
   [`Konfigurace.gs`](apps-script/Konfigurace.gs), [`Kontrola.gs`](apps-script/Kontrola.gs),
   [`Planovac.gs`](apps-script/Planovac.gs), [`Setup.gs`](apps-script/Setup.gs). Ostatní se nezměnily. Ulož (Ctrl+S).
3. Vrať se do tabulky, **obnov stránku** (F5) a spusť **Aplikace CS → Založit / doplnit listy (setup)** – do listu
   `Kontroly` přidá sloupec `id_davky` a ze Script Properties smaže prošlé tokeny a záznamy dávek ze starších verzí.
   (Sloupec by se doplnil i sám při první dávce, úklid by udělal plánovač v 5:30.)
4. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
5. Na čtečkách a PC aplikaci dvakrát zavři a otevři – verze **0.4.5**.

Pořadí nasazení webu a Apps Scriptu nevadí – starší aplikace s novým serverem i nová aplikace se starým serverem
fungují (jen bez nových zrychlení). Doby volání uvidíš v diagnostice (5× verze, oddíl *Volání API*), pomalá volání
(> 10 s) v listu `Log_chyb`.

---

## Přechod na verzi 0.4.3 (kódy zboží nejen EAN, pro už nasazenou verzi 0.4.2)

Web (verze **0.4.3**) se nasadí sám po pushi do `main`. V Apps Scriptu:

1. V tabulce **Rozšíření → Apps Script**.
2. **Nahraď celý obsah** čtyř souborů verzí z repa: [`Konfigurace.gs`](apps-script/Konfigurace.gs),
   [`Kontrola.gs`](apps-script/Kontrola.gs), [`Import.gs`](apps-script/Import.gs), [`Sprava.gs`](apps-script/Sprava.gs).
   Ostatní se nezměnily. Ulož (Ctrl+S).
3. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
   Setup ani nic v menu tabulky spouštět nemusíš (listy se nemění).
4. Na čtečkách aplikaci dvakrát zavři a otevři – verze **0.4.3**.
5. Zkus: naskenuj lokaci, pak interní kód `DEK…` nebo číslo položky zboží z číselníku – ukáže se název položky.

> Po této verzi už čtečka nepozná jako lokaci kódy bez pomlček nebo mimo H/P (např. `BAL-01`, `H1A311`) – bere je
> jako kód zboží. Takové lokace se nekontrolují ani nyní (nejsou v plánovači ani pokrytí).

---

## Přechod na verzi 0.4.2 (oprávnění v aplikaci, pro už nasazenou verzi 0.4.1)

Web (verze **0.4.2**) se nasadí sám po pushi do `main`. V Apps Scriptu:

1. V tabulce **Rozšíření → Apps Script**.
2. **Nový soubor** (**+** vedle *Soubory* → **Skript**, název `Opravneni`) – obsah
   [`apps-script/Opravneni.gs`](apps-script/Opravneni.gs).
3. **Nahraď celý obsah** změněných souborů verzí z repa: `Api.gs`, `Auth.gs`, `Konfigurace.gs`, `Setup.gs`,
   `Sprava.gs`, `Ukoly.gs`. Ostatní se nezměnily. Ulož (Ctrl+S).
4. Vrať se do tabulky, **obnov stránku** (F5) a spusť **Aplikace CS → Založit / doplnit listy (setup)** – založí listy
   `Opravneni` (matice s výchozími hodnotami = dosavadní pravidla) a `Log_spravy`. Nic existujícího nepřepíše.
   (Aplikace by fungovala i bez toho – chybějící list = výchozí hodnoty – ale takhle matici uvidíš i v tabulce.)
5. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
6. Na čtečkách a PC aplikaci dvakrát zavři a otevři (PC: Ctrl+F5) – verze **0.4.2**.
7. Jako admin: *Expirace – řízení → Správa → Oprávnění* – zkontroluj / uprav matici a *Uložit oprávnění*.
   Server změnu použije hned; dlaždice a tlačítka se uživatelům přizpůsobí po dalším otevření aplikace.

---

## Přechod na verzi 0.4.1 (vlastní PIN, pro už nasazenou verzi 0.4.0)

Web (verze **0.4.1**) se nasadí sám po pushi do `main`. V Apps Scriptu:

1. V tabulce **Rozšíření → Apps Script**.
2. **Nahraď celý obsah** čtyř souborů verzí z repa: [`Api.gs`](apps-script/Api.gs), [`Auth.gs`](apps-script/Auth.gs),
   [`Setup.gs`](apps-script/Setup.gs), [`Sprava.gs`](apps-script/Sprava.gs). Ostatní se nezměnily. Ulož (Ctrl+S).
3. Vrať se do tabulky a **obnov stránku** (F5) – v menu *Aplikace CS* je místo „Změnit PIN“ položka
   **Resetovat PIN / odemknout uživatele**. Setup ani spouštěče znovu spouštět nemusíš (listy se nemění).
4. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
5. Na čtečkách a PC aplikaci dvakrát zavři a otevři (PC: Ctrl+F5) – v rozcestníku verze **0.4.1** a odkaz *Můj účet*.

Stávající PINy zůstávají platné (i kdyby byly „triviální“ – pravidlo platí pro nově nastavované PINy). Kdo má PIN,
který dostal od správce, ať si ho změní v *Můj účet*.

---

## Přechod na etapu 4 (verze 0.4.0, pro už nasazenou verzi 0.3.1)

Web (verze **0.4.0**) se nasadí sám po pushi do `main`. V Apps Scriptu udělej ručně:

1. V tabulce **Rozšíření → Apps Script**.
2. **Nové soubory** (**+** vedle *Soubory* → **Skript**, název bez `.gs`), obsah z repa:
   - `Import` – [`apps-script/Import.gs`](apps-script/Import.gs),
   - `Prehled` – [`apps-script/Prehled.gs`](apps-script/Prehled.gs),
   - `Sprava` – [`apps-script/Sprava.gs`](apps-script/Sprava.gs).
3. **Nahraď celý obsah** změněných souborů verzí z repa: `Api.gs`, `Konfigurace.gs`, `Kontrola.gs`, `Listy.gs`,
   `Planovac.gs`, `Ukoly.gs`. (`Auth.gs`, `Setup.gs`, `Fotky.gs` a `appsscript.json` se nezměnily.) Ulož (Ctrl+S).
4. Vrať se do tabulky a **obnov stránku** (F5).
5. **Aplikace CS → Založit / doplnit listy (setup)** – do listu `Import_stav_lokaci` přidá sloupce `naskladneno` a `mj`
   a do `Nastaveni` obou podniků řádky `planovac_naskladneno_zapnuto` (TRUE) a `planovac_naskladneno_dni` (14).
   Nic existujícího nepřepíše.
6. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
   (Nová oprávnění Google nežádá – cache a komprese jsou součástí Apps Scriptu.)
7. Spouštěč plánovače znovu instalovat **nemusíš** – pravidlo d) běží v tom stávajícím. Chceš-li ho vyzkoušet hned
   po prvním importu stavu: **Aplikace CS → Plánovač – spustit teď**.
8. Na PC otevři aplikaci (Ctrl+F5) – v rozcestníku verze **0.4.0**, dlaždice *Expirace – řízení* vede na Přehled.
9. **První importy** (řízení → *Importy*, jako admin, pro každý podnik zvlášť – nahoře zvol podnik):
   číselník → lokace (pokud máš seznam) → stav na lokacích. U stavu zkontroluj *Stav ke dni* (předvyplní se z data
   souboru) a v náhledu počet „Uzavře se“ – při prvním importu se uzavře zboží, které podle ERP na lokaci není.

> Role: v listu `Uzivatele` (nebo v řízení → Správa) – **vedoucí** od této verze úkoly jen čte; kdo má úkoly zadávat,
> potřebuje roli **manažer**.

---

## Ověření etapy 4

- [ ] Vedoucí na PC: Přehled za DEK i Stachemu (přepínač nahoře), Záznamy → *⬇ Excel* stáhne .xlsx s aktuálním
      filtrem (čísla položek s úvodními nulami jako text), log kontrol za období. V Úkolech nevidí formulář ani *Zrušit*.
- [ ] Admin: Importy → číselník (např. [`docs/testovaci-data/ciselnik-ukazka.csv`](docs/testovaci-data/ciselnik-ukazka.csv)
      na zkoušku, nebo ostrý export) → náhled → *Importovat*; v listu `Polozky` jsou nové řádky.
- [ ] Admin: Importy → stav na lokacích (ostrý export) → náhled ukáže lokace H/P, hlídané zboží a co se uzavře →
      *Importovat*; v `Zaznamy` mají uzavřené záznamy stav *Není na lokaci*, v `Kontroly` je akce `import uzavřel`.
- [ ] Správa → Přidat uživatele (jméno + role) → uživatel vybere jméno → *Nastav si PIN* → přihlášen.
- [ ] *Plánovač – spustit teď* po importu stavu: v Úkolech přibude úkol „Naskladněno po poslední kontrole…“.

---

## Přechod na verzi 0.3.1 (opravy po testu, pro už nasazenou etapu 3)

Web (verze **0.3.1**) se nasadí sám po pushi do `main`. V Apps Scriptu:

1. V tabulce **Rozšíření → Apps Script**.
2. **Nahraď celý obsah** tří souborů verzí z repa: [`Auth.gs`](apps-script/Auth.gs), [`Setup.gs`](apps-script/Setup.gs),
   [`Kontrola.gs`](apps-script/Kontrola.gs). Ostatní soubory se nezměnily. Ulož (Ctrl+S).
3. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
4. Setup ani spouštěč plánovače znovu spouštět nemusíš (listy ani oprávnění se nemění).
5. Na čtečce aplikaci zavři a otevři **dvakrát** – v rozcestníku musí být verze **0.3.1**.

Firemní barvy podniků (hlavička a horní pruh v Expiraci) jsou v [`web/js/podniky.js`](web/js/podniky.js) – `barva`.

---

## Přechod na etapu 3 (pro už nasazenou etapu 2)

Web (verze **0.3.0**) se nasadí sám po pushi do `main`. V Apps Scriptu udělej ručně:

1. V tabulce **Rozšíření → Apps Script**.
2. **Nové soubory** (**+** vedle *Soubory* → **Skript**, název bez `.gs`):
   - `Ukoly` – obsah [`apps-script/Ukoly.gs`](apps-script/Ukoly.gs),
   - `Planovac` – obsah [`apps-script/Planovac.gs`](apps-script/Planovac.gs).
3. **Nahraď celý obsah** změněných souborů verzí z repa: `Api.gs`, `Konfigurace.gs`, `Kontrola.gs`, `Listy.gs`,
   `Setup.gs`. (`Auth.gs`, `Fotky.gs` a `appsscript.json` se nezměnily.) Ulož (Ctrl+S).
4. Vrať se do tabulky a **obnov stránku** (F5) – v menu *Aplikace CS* přibudou položky plánovače.
5. **Aplikace CS → Založit / doplnit listy (setup)** – do listu `Ukoly` přidá sloupec `hotove_lokace`
   (aplikace by ho doplnila i sama, ale takhle ho hned uvidíš).
6. **Aplikace CS → Plánovač – zapnout denní spouštění (5:30)**. Google požádá o nové oprávnění
   (*spravovat spouštěče*): *Pokračovat → Rozšířená nastavení → Přejít na Aplikace CS → Povolit*.
   Pak menu spusť **znovu**, ať se spouštěč opravdu založí – potvrdí to hláška „Plánovač se bude spouštět…“.
   Kontrola: v editoru Apps Scriptu vlevo **Spouštěče** (budík) – je tam `planovac`, *Na základě času*, *Denní*.
7. Volitelně **Aplikace CS → Plánovač – spustit teď** – hned vytvoří první úkoly a ukáže souhrn.
8. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná.
9. Na čtečce aplikaci zavři a otevři **dvakrát** – v rozcestníku musí být verze **0.3.0**.

Plánovač upravuješ v listu `Nastaveni` (`planovac_dni_bez_kontroly`, `planovac_cervene_overit_dni`,
`planovac_max_lokaci_ukol`) – bez zásahu do kódu.

---

## Ověření etapy 3

- [ ] Vedoucí na PC (rozcestník → *Expirace – řízení* → Úkoly) zadá úkol konkrétnímu skladníkovi, např.
      `H1-A-07-1 až H1-A-12-4` – v přehledu je úkol s průběhem 0 / N.
- [ ] Skladník ho na čtečce vidí v *Moje úkoly* (číslo na dlaždici), dá *Začít*, projde lokace (klepnutím
      na lokaci nebo skenem) a po poslední se objeví „Úkol splněn ✔“; v listu `Ukoly` je `splněný`, `splnil`, `splneno`.
- [ ] *Plánovač – spustit teď* vytvoří rozumné úkoly; druhé spuštění nevytvoří duplicity (hláška „beze změny“).
- [ ] *Blíží se expirace* → *Zlikvidováno* → v `Zaznamy` je stav, `zmenil`, `zmeneno`, v `Kontroly` řádek
      `zlikvidováno` se jménem a časem.
- [ ] Zrušení úkolu na PC → stav `zrušený`, v `splnil` / `splneno` kdo a kdy.

---

## Přechod na etapu 2 (pro už nasazenou etapu 1)

Web se aktualizuje sám po pushi do `main`. Backend v Apps Scriptu je potřeba aktualizovat ručně:

1. V tabulce **Rozšíření → Apps Script**.
2. Přidej dva nové soubory (**+** vedle *Soubory* → **Skript**): `Kontrola` a `Fotky` – vlož do nich obsah
   [`apps-script/Kontrola.gs`](apps-script/Kontrola.gs) a [`apps-script/Fotky.gs`](apps-script/Fotky.gs).
3. Nahraď celý obsah změněných souborů verzí z repa: `Api.gs`, `Konfigurace.gs`, `Listy.gs`, `Setup.gs`
   (`Auth.gs` a `appsscript.json` se nezměnily). Ulož (Ctrl+S).
4. Vrať se do tabulky, **obnov stránku** (F5) a spusť **Aplikace CS → Povolit fotky (Google Disk)**.
   Povol přístup k Disku (*Rozšířená nastavení → Přejít na Aplikace CS → Povolit*). Bez tohoto kroku se fotky
   nenahrají – zůstanou čekat ve frontě čtečky.
5. **Nasadit → Spravovat nasazení** → tužka → *Verze: **Nová verze*** → **Nasadit**. URL zůstane stejná,
   `web/config.js` se nemění.
6. Na čtečce aplikaci zavři a otevři **dvakrát** (poprvé se na pozadí stáhne nová verze, podruhé se spustí).
   V rozcestníku musí být verze **0.2.0**.

Listy ani sloupce se nemění, setup znovu spouštět není potřeba.

---

## Ověření etapy 2

- [ ] Na čtečce naskenuju štítek lokace hardwarovým skenerem → zobrazí se evidované zboží.
- [ ] Označím řádky ✓ / ✗, jeden upravím (✎), přidám zboží známým EAN i neznámým EAN (zadám číslo položky).
- [ ] *Lokace hotová* → v tabulce se změní `Zaznamy` (overil/overeno, stav, nové řádky) a přibudou řádky v `Kontroly`
      (u prvního `zapocteno = TRUE`); neznámý EAN je v `Polozky` s `k_doplneni = TRUE`.
- [ ] Druhé dokončení stejné lokace týž den: toast „dnes už byla započtena“, v `Kontroly` už `zapocteno = FALSE`.
- [ ] Režim letadlo: dokončím lokaci → v hlavičce ⇡ 1; po vypnutí režimu letadlo se dávka odešle a ikona zmizí.
- [ ] Fotka u nového zboží: v `Zaznamy.foto_url` je odkaz, který se otevře i v anonymním okně.
- [ ] Na Domů sedí *Zkontrolované lokace dnes*.

## Ověření etapy 1

- [ ] Na čtečce otevřu adresu GitHub Pages a přidám aplikaci na plochu.
- [ ] Přihlásím se jménem a PINem → rozcestník → **Expirace** → Domů s přepínačem **Stavebniny DEK / Stachema**.
- [ ] U podniku se v sekci *Data podniku* ukážou pásma (DEK 90/180, Stachema 180/360 dní).
- [ ] Špatný PIN 5× → hláška o zámku; ani správný PIN 10 minut nepustí (ve `Uzivatele` je vyplněné `zamceno_do`).
- [ ] V repu nejsou žádné PINy, e-maily, jména zaměstnanců ani ID tabulky.

## Pro vývoj

- Frontend nemá build krok – soubory ve `web/` jsou přesně to, co běží v prohlížeči.
  Lokálně ho lze spustit libovolným statickým serverem ze složky `web/`.
- **Při každé změně ve `web/` zvyš verzi** v `web/sw.js` (`VERZE`) i ve `web/js/verze.js` – jinak čtečky drží starou cache.
- API: `POST` na URL webové aplikace, `Content-Type: text/plain`, tělo `{"action", "token", "data"}`,
  odpověď `{"ok": true, "data"}` nebo `{"ok": false, "error", "kod"}`.
  Každá akce má v `mapaAkci_()` (Api.gs) buď nic (bez přihlášení), `prihlaseni: true`, klíč `opravneni`, nebo
  `role: 'admin'`; akce modulu navíc `modul` (dnes `expirace`). Od 0.6.0 tělo nese i `zarizeni` (token zařízení);
  bez zařízení smí jen akce s `bezZarizeni: true` (`ping`, `zarizeni.registruj`), akce s `prihlasovaci: true`
  zablokované zařízení odmítne (`ZARIZENI_BLOKOVANO`). Zařízení: `zarizeni.seznam`, `zarizeni.kod`
  (oprávnění `zarizeni_registrace`), `zarizeni.odblokuj`, `zarizeni.vyrad`, `zarizeni.prejmenuj`, `zarizeni.nastaveni`
  (jen admin). `login` / `pin.nastav` s `registrovat_zarizeni: true` při vypnutém vyžadování vrátí `zarizeni.token`. Bez přihlášení: `uzivatele.seznam`, `login`, `login.info` (má uživatel PIN?), `pin.nastav` (jen účet
  bez PINu). Přihlášený: `logout`, `ja` (+ seznam oprávnění), `data.zaklad`, `kontroly.dnes`, `ucet.pin`,
  `diagnostika.odesli`. Podle oprávnění: `kontrola` – `lokace.nacti`, `lokace.dokonci`, `foto.nahraj`; `vydano` –
  `zaznam.stav` (idempotentní podle `id_akce`); `moje_ukoly` – `ukoly.moje`; `prehledy` – `prehled.data` (cache 5 min,
  `obnovit: true` ji obejde); `zaznamy` – `zaznamy.seznam`, `kontroly.log`; `prehledy` nebo `ukoly_zadavani` –
  `ukoly.seznam`; `ukoly_zadavani` – `ukoly.zadej`, `ukoly.zrus`; `sprava_uzivatelu` – `sprava.uzivatele`,
  `sprava.uzivatel.uloz`, `sprava.uzivatel.reset` (účty adminů jen admin); `importy` – `import.info`, `import.polozky`,
  `import.lokace`, `import.stav` (bez `potvrdit` jen náhled), `sprava.polozky`, `sprava.polozka.uloz`; `nastaveni` –
  `sprava.nastaveni`, `sprava.nastaveni.uloz`. Jen admin: `opravneni.nacti`, `opravneni.uloz`.
- **Nový modul a oprávnění:** přidej modul do `MODULY_SKLADU` a skupinu klíčů do `MODULY_OPRAVNENI` (Konfigurace.gs,
  s výchozími rolemi a modulem jako 5. prvkem), svým akcím v `mapaAkci_()` uveď `opravneni` a `modul`, v klientu klíče
  do `MODUL_OPRAVNENI` (`web/js/opravneni.js`), dlaždice / obrazovky podmiň přes `ma()` (`rozcestnik.js`,
  `OPRAVNENI_OBRAZOVEK` v `web/js/pc.js`) a adresy obrazovek do `MODUL_OBRAZOVKY` (`web/js/app.js`). Listy `Opravneni`
  a `Moduly` doplní setup, matice ve Správě se ukáže sama.
- **Více skladů (0.5.0):** akce s `modul` server u vypnutého modulu odmítne (kód `MODUL`); `login`, `pin.nastav`,
  `ucet.pin`, `ja` a `data.zaklad` vracejí navíc `podniky` (`[{kod, nazev, barva, barva_text, poradi}]`) a `moduly`
  (zapnuté). Klient: `web/js/sklad.js` (aktuální sklad, `?sklad=`, převod dat z 0.4.x), localStorage pod
  `cs.<sklad>.<název>`, IndexedDB v3 (`zaklady` s klíčem `<sklad>|<podnik>`, položky fronty s `sklad`), `volej(…, {sklad})`.
- Excel v prohlížeči: SheetJS 0.20.3 z `cdn.sheetjs.com` (pevná verze + kontrolní součet), načte se až v řízení.
- Plánovač: funkce `planovac()` (spouštěč i menu), instalace spouštěče `instalujPlanovac()`.
- `lokace.dokonci` (a `zaznam.stav` podle `id_akce`) je idempotentní: řádky v `Kontroly` nesou `id_davky`, výsledek
  drží 6 h `CacheService`; opakované odeslání vrátí výsledek z cache, nebo ho sestaví z řádků (TextFinder) – nic
  se nezdvojí. (Do 0.4.4 ve Script Properties – ty uklízí plánovač / setup.)
- `ping` (bez přihlášení, nečte tabulku) budí server při otevření aplikace; čtecí akce a `login` klient při výpadku
  sítě jednou zopakuje (`BEZPECNE_OPAKOVAT` ve `web/js/api.js`). Volání > 10 s server zapíše do `Log_chyb`.
- Čas kontroly z offline fronty se bere z čtečky, nejvýš 2 dny zpět (starší dávka dostane čas přijetí).
- Neočekávané chyby serveru se zapisují do listu `Log_chyb`.
- **Diagnostika skenování** na čtečce: v rozcestníku 5× rychle klepni na *verze …* → nahoře se ukáže panel
  s posledními událostmi klávesnice a IME a stavem fokusu (zůstane zapnutý i po restartu; vypíná se tlačítkem *Vypnout*).
  *Režim pole* C (výchozí, klávesnice nevyskakuje) / B (obyčejné pole) – kdyby C na některé čtečce nefungoval
  (pamatuje se v zařízení).
  *Odeslat výpis* uloží výpis do listu `Log_chyb` v tabulce (akce `diagnostika skenování`), *Kopírovat* do schránky.
- **Diagnostika kamery** (od 0.4.4, se zapnutou diagnostikou): v dialogu 📷 je řádek s motorem (BarcodeDetector /
  ZXing), rozlišením videa, názvem kamery, ostřením a formáty, tlačítka *Motor ⇄* (porovnat oba motory) a *Odeslat
  výpis*. Ve výpisu je oddíl *Kamera* – mimo jiné „kód se nepřečetl do 10 s“ s motorem a rozlišením.
  Když kamera na některém handheldu kód nesejme: zapni diagnostiku, zkus *Přepnout kameru*, *Svítilnu* a *Motor ⇄*,
  pak *Odeslat výpis* a pošli čas – v `Log_chyb` bude vidět, co zařízení umí.
