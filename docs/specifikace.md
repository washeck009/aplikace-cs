# Specifikace – Aplikace CS, modul Kontrola expirací

Verze 1.0 (2026-10-29). Vzhled a tok obrazovek: `docs/maketa.html` (odsouhlaseno vlastníkem).

## 1. Cíl
- Nahradit aplikaci v AppSheet bez placených nástrojů (Google Apps Script, Google tabulka, GitHub Pages).
- Skladníci rychle zkontrolují expirace zboží na lokacích; vedoucí a vlastník mají přehled, co kde expiruje,
  které lokace a kdo kontroloval, a mohou zadávat úkoly.
- Počet kontrol po pracovnících a týdnech slouží jako podklad pro hodnocení vedoucích.

## 1a. Sklady (od verze 0.5.0, etapa 6)
- Aplikaci používá **víc skladů** firmy (CS2 + 2–3 další). Funkce jsou pro všechny stejné, liší se jen data.
  **Data skladů jsou úplně oddělená** – každý sklad má vlastní Google tabulku a vlastní Apps Script (stejný kód,
  vše pod jedním Gmailem aplikace); frontend je jeden. V datech není sloupec „sklad“.
- Seznam skladů je ve `web/config.js` (`SKLADY`: kód, krátký název, URL API). Sklad se zvolí odkazem
  `…/aplikace-cs/?sklad=<kód>` nebo při prvním spuštění obrazovkou *Ve kterém skladu pracuješ?* (jen při víc skladech).
  Volba se pamatuje v zařízení, název skladu je v hlavičce přihlášení a rozcestníku.
- Vše uložené v zařízení je po skladech (přihlášení, poslední jméno, cache dat podniků, offline fronta). Položka fronty
  nese kód skladu a odejde vždy na API svého skladu.
- **Změnit sklad** jde jen z přihlašovací obrazovky (a jen při víc skladech) nebo odkazem `?sklad=`; znamená odhlášení
  a smazání dat starého skladu v zařízení. Dokud jsou ve frontě neodeslané změny aktuálního skladu, změna nejde
  („Nejdřív se připoj k síti a počkej, až se fronta odešle“); výjimka jen po dvojím potvrzení *Zahodit neodeslané
  a změnit sklad* s počtem zahazovaných položek (zapíše se do diagnostiky).
- Každý sklad má **svého admina** (role `admin`) – spravuje uživatele, oprávnění a nastavení svého skladu. Kód,
  nasazení, podniky a moduly mění **jen vlastník** (v tabulce a v repu; z aplikace nic z toho nejde).
- **Moduly po skladech:** list `Moduly` (`modul`, `zapnuto`, `popis`) – mění jen vlastník (menu *Aplikace CS → Moduly
  skladu*). Vypnutý modul: dlaždice, obrazovky i jeho oprávnění ve Správě zmizí a server jeho akce odmítne. Dnes modul
  `expirace` (čtečka + řízení, importy, nastavení podniků); přihlášení, účet, správa uživatelů a oprávnění jsou vždy.
- Čtečky CS2 po přechodu na 0.5.0 fungují bez nového výběru skladu (data v zařízení bez skladu patří CS2).

## 2. Podniky a pásma
Podniky skladu jsou v listu **`Podniky`** (`kod`, `nazev`, `barva`, `barva_text`, `poradi`, `aktivni`) – mění jen vlastník
v tabulce. **CS2 hlídá dva podniky** – `DEK` (Stavebniny DEK) a `STA` (Stachema), **ostatní sklady jen `DEK`**.
Podniky mají stejné funkce, oddělená data (sloupec `podnik` v každém listu). Sklad s jedním podnikem nemá přepínač
podniků. Setup naplní prázdný list: tabulka s řádky `STA` v `Nastaveni` (CS2) DEK + STA, nová tabulka jen DEK;
nastavení (pásma, cíle, plánovač) doplní pro každý aktivní podnik.

| Podnik | Červená (Expiruje brzy) | Žlutá (Pozor) |
|---|---|---|
| Stachema | ≤ 180 dní | ≤ 360 dní |
| Stavebniny DEK | ≤ 90 dní | ≤ 180 dní |

- Expirace se zadává jako **MM/RR**, ukládá se jako **poslední den měsíce** (datum). `Zbývá dní` = expirace − dnes.
- Pásma: `< 0` Expirováno (tmavě červená), `≤ červená` Expiruje brzy, `≤ žlutá` Pozor, jinak OK.
- Hranice jsou v listu `Nastaveni` a jdou měnit bez zásahu do kódu.

## 3. Role a přihlášení
- Přihlášení: výběr jména ze seznamu aktivních uživatelů + **4místný PIN**. Token platí do konce dne.
- **PIN si každý nastavuje sám** (žádné aktivační kódy, správa PIN nikdy nevidí ani nezadává):
  - Uživatel se zakládá **jen se jménem a rolí, bez PINu** (Správa v aplikaci, menu tabulky, hromadné založení).
  - Uživatel bez PINu (nový nebo po resetu): po výběru jména se místo zadání PINu ukáže **„Nastav si PIN“**
    (nový PIN 2×) → uloží se hash se solí → rovnou přihlášen.
  - **Můj účet → Změnit PIN** (všechny role): současný PIN + nový 2×. Špatný současný PIN se počítá do zámku účtu;
    po změně se uživatel odhlásí na ostatních zařízeních.
  - **Reset PINu** (admin, manažer, menu tabulky) = smazání PINu, odemčení účtu a zrušení všech přihlášení; při dalším
    přihlášení si uživatel nastaví nový. Kdo není admin, spravuje jen účty pod adminem (admina nezaloží, nezmění,
    neresetuje).
  - **Triviální PINy jsou zakázané:** všechny číslice stejné (1111) a vzestupné / sestupné řady (0123, 1234, 4321, 9876).
  - Dokud účet nemá PIN, může si ho nastavit kdokoliv, kdo vybere jeho jméno na zaregistrovaném zařízení – nový
    uživatel / uživatel po resetu si má PIN nastavit hned, **nejpozději do 24 hodin** (pak „Čas na nastavení PINu vypršel,
    požádej o nový reset“). Ve Správě je vidět, kdy a na jakém zařízení si PIN nastavil.
  *(Upřesněno vlastníkem, verze 0.4.1; okno 24 h verze 0.6.0.)*
- **Zabezpečení přihlášení** *(etapa 7, verze 0.6.0 – rozhodnutí vlastníka)*:
  - **Registrace zařízení:** přihlásit se jde jen ze zařízení (čtečka, prohlížeč na PC), které někdo oprávněný
    zaregistroval – registračním kódem ze *Správy → Zařízení* (oprávnění *Registrace zařízení*, výchozí manažer a admin;
    6 znaků bez 0/O/1/I, platí 15 minut a jednou). Platí, když je zapnuté `vyzadovat_zarizeni` (Nastaveni, podnik `SKLAD`,
    zapíná admin). Neregistrované zařízení nedostane ani seznam jmen.
  - **Přechod:** při vypnutém vyžadování se zařízení po přihlášení zaregistruje samo; admin seznam zkontroluje, nepoznaná
    zařízení vyřadí a vyžadování zapne.
  - **Limit chybných PINů na zařízení** napříč účty (`limit_chybnych_pinu_zarizeni`, výchozí 20 za hodinu): překročení
    zablokuje **jen nová přihlášení na tom zařízení** na 1 hodinu; kdo je přihlášený, pracuje dál (fronta se odešle).
    Odblokuje se samo po hodině, nebo ho odblokuje **jen admin** (vidí chybné PINy: čas a účet).
  - **Zámek účtu:** 5 chybných PINů → 10 minut, další série → 1 hodina, třetí → zamčeno do resetu adminem.
    Úspěšné přihlášení sérii vynuluje.
  - **PIN s pepřem:** hash `HMAC-SHA256(sůl + ':' + PIN, pepř)`; pepř je jen ve Script Properties skriptu skladu –
    z listu `Uzivatele` PIN nejde zjistit. Starší hash se převede při příštím přihlášení.
  - PIN zůstává **4místný pro všechny role** (rozhodnutí vlastníka 2026-12-04).
- Role: **skladník**, **vedoucí**, **manažer**, **admin**. Co která role smí, určují **oprávnění nastavitelná
  v aplikaci** (*Správa → Oprávnění*, jen admin; list `Opravneni`). **Admin má vždy vše** – jeho sloupec se nedá měnit.
  Server kontroluje u každé akce oprávnění (ne pevnou roli); klient podle seznamu oprávnění jen skrývá dlaždice
  a tlačítka. *(Upřesněno vlastníkem, verze 0.4.2.)*

  | Oprávnění (klíč) | Co povoluje | Výchozí role |
  |---|---|---|
  | Kontrola lokací (`kontrola`) | skenování lokací, potvrzení / změny / nové zboží, fotky | skladník, vedoucí, manažer |
  | Vydáno / Zlikvidováno (`vydano`) | Blíží se expirace – označit zboží | skladník, vedoucí, manažer |
  | Moje úkoly (`moje_ukoly`) | úkoly na čtečce | skladník, vedoucí, manažer |
  | Přehledy (`prehledy`) | přehled podniku, úkoly s plněním ke čtení | vedoucí, manažer |
  | Záznamy a export (`zaznamy`) | tabulka záznamů, export .xlsx, log kontrol | vedoucí, manažer |
  | Zadávání a rušení úkolů (`ukoly_zadavani`) | nový úkol, zrušení | manažer |
  | Správa uživatelů (`sprava_uzivatelu`) | založit, role, aktivní, reset PINu (účty adminů jen admin) | manažer |
  | Registrace zařízení (`zarizeni_registrace`) | registrační kód, seznam zařízení (blokace, vyřazení jen admin) | manažer |
  | Importy a číselník (`importy`) | importy, položky k doplnění | jen admin |
  | Nastavení podniků (`nastaveni`) | pásma, cíle, plánovač, příjemci reportu | jen admin |

  Výchozí hodnoty odpovídají dosavadním pravidlům (vedoucí si ponechává práci na čtečce). Úkoly ke čtení vidí, kdo má
  *Přehledy* nebo *Zadávání úkolů*. Nastavovat oprávnění smí jen admin. Uložení matice se zapíše do listu `Log_spravy`
  (kdo, kdy, co). Nový modul jen přidá své klíče oprávnění (registr `MODULY_OPRAVNENI` v `Konfigurace.gs`) –
  list i matice se doplní samy, chybějící hodnota = výchozí z registru.
- Data obou podniků vidí všichni přihlášení (žádné omezení po podnicích).

## 4. Datový model (Google tabulka)
Každý list má v 1. řádku hlavičku. ID = krátký náhodný řetězec (např. `Utilities.getUuid()` zkrácený).
Datumy jako datum/čas tabulky, časové pásmo Europe/Prague.

**Uzivatele**: id, jmeno, role (skladnik/vedouci/manazer/admin), pin_hash, pin_salt, aktivni (TRUE/FALSE),
chybne_pokusy, zamceno_do, serie_zamku (0–3, od 0.6.0), pin_verze (prázdné/1 = SHA-256 se solí, 2 = HMAC s pepřem),
pin_nastavit_do (okno na nastavení PINu), pin_nastaven (kdy), pin_zarizeni (na jakém zařízení).

**Zarizeni** (od 0.6.0): id, nazev, token_hash (SHA-256 tokenu – token se nikde neukládá), aktivni, registroval,
registrovano, naposledy (zapisuje se nejvýš 1× za hodinu), chybne_piny (za poslední hodinu), blokovano_do, poznamka,
pokusy (posledních 30 chybných PINů: čas + účet, bez PINu).

**Polozky** (číselník): podnik, ean, cislo_polozky, nazev, aktivni, zdroj (import/rucni), k_doplneni (TRUE/FALSE).
Sloupec `ean` je v aplikaci **„Čárový kód“** – nejen EAN: i interní čárové kódy DEK (`DEK` + číslice, např.
`DEK104710`) a u části zboží je čárovým kódem přímo číslo položky. Ukládá se **vždy jako text, velkými písmeny bez
mezer**; validace nevyžaduje jen číslice (jen povolené znaky a ne tvar kódu lokace). Prázdný čárový kód v importu =
čárovým kódem je číslo položky. Jedna položka může mít víc čárových kódů (víc řádků). Číslo položky vždy jako **text**
(úvodní nuly), může být i textové (např. `BZ…`).
**Kód zboží ze skenu se hledá v číselníku podniku ve sloupci `ean` i ve sloupci `cislo_polozky`.** Záznam dostane
čárový kód z číselníku (sken čísla položky nebo kódu s úvodní nulou najde stejnou položku – nevznikne druhý záznam).
Kódy se **porovnávají bez úvodních nul** u čistě číselných (Excel z čísla nulu zahodí: EAN 13 → 12 číslic) a bez
ohledu na velikost písmen a mezery. *(Upřesněno vlastníkem, verze 0.4.3.)*

**Lokace**: podnik, kod, hala, rada, sloupec, nosnik, zona (P = policová galerie / H = hala), aktivni, k_overeni.
Kód lokace se rozkládá podle pomlček (např. `H2-P-37-1` → hala H2, řada P, sloupec 37, nosník 1; třídílný
`H1-AB-12` → hala H1, řada AB, sloupec 12). Formát se může mezi podniky lišit – rozklad musí být tolerantní (co nejde
rozložit, zůstane prázdné). Rozklad se dělá vždy z kódu, ne ze sloupců importu (Excel u čísel zahazuje úvodní nuly,
např. sloupec `07` → 7). Neznámá naskenovaná lokace se založí s příznakem `k_overeni`.
**Kontrolují se jen lokace v halách a policové galerii: kód začíná `H` nebo `P` a hned za tím je číslice** (H1, H2, P0…;
ne PAL, PRIJEM, BAL, RAMP). Jen ty jsou v plánovači a v pokrytí. Regálové lokace (hala-řada-sloupec(-nosník)) jsou
aktivní, lokace H/P jiného tvaru (`H2-ZASOBNIK`, zóny se slovem) se při importu založí jako neaktivní – admin je může
zapnout. Ostatní prefixy se při importu přeskočí, existující se vypnou. *(Upřesněno vlastníkem 2026-11-01.)*

**Zaznamy** (aktuální stav; 1 řádek = jedno zboží s jednou expirací na jedné lokaci):
id, podnik, lokace, ean, cislo_polozky, expirace (datum), expirace_text (MM/RR), pocet_ks (volitelné), stav
(`Na lokaci` / `Není na lokaci` / `Vydáno` / `Zlikvidováno`), zalozil, zalozeno, overil, overeno, zmenil, zmeneno,
poznamka, foto_url, k_doplneni, sarze (od 0.5.1).
**Klíč: podnik + lokace + kód zboží (ean) + expirace + šarže.** Stejné zboží se dvěma expiracemi nebo dvěma šaržemi
na jedné lokaci = dva záznamy; prázdná šarže je jedna z hodnot (bez šarže = chování do 0.5.0). Duplicitní založení stejného
klíče se nepovolí (aplikace nabídne ✓ u existujícího) a úprava expirace / šarže na klíč, který na lokaci už je, se odmítne.
**Šarže** (`sarze`, od 0.5.1): nepovinný text – oříznutý, velkými písmeny, mezery uvnitř sloučené, max. 40 znaků; v listu
vždy jako text. Aplikace se šarží jinak nepracuje (žádné přelepování ani jiná logika) – jen evidence pro report Stachemě.
Stávající záznamy mají šarži prázdnou.

**Kontroly** (log, nikdy se nemaže): id, cas, uzivatel, podnik, lokace, id_zaznamu, akce
(`nový` / `potvrzeno` / `změna` / `není na lokaci` / `bez expiračního zboží` / `vydáno` / `zlikvidováno` / `import uzavřel`),
pocet_ks, poznamka, id_ukolu, zapocteno (TRUE když tato akce byla první dokončená kontrola lokace toho uživatele v daném dni),
id_davky (dávka ze čtečky / akce Vydáno-Zlikvidováno, ze které řádek vznikl – idempotence).
„Poslední kontrola lokace“ (plánovač, pokrytí) se počítá jen z dokončených kontrol – ne z `import uzavřel` ani
z Vydáno / Zlikvidováno z obrazovky Blíží se expirace.

**Ukoly**: id, podnik, typ (`ruční` / `plánovač`), komu (jméno nebo `kdokoliv`), lokace (seznam kódů oddělený čárkou),
polozka (volitelně čárový kód nebo číslo položky), termin, popis, stav (`otevřený` / `splněný` / `zrušený`), zadal, zadano,
splneno, splnil. Úkol je splněný, když jsou zkontrolované všechny jeho lokace (kýmkoliv po zadání).

**Nastaveni** (klíč–hodnota, řádek = podnik + klíč): hranice_cervena, hranice_zluta, cil_kontrol_tyden (prázdné = bez cíle),
report_prijemci (e-maily), planovac_dni_bez_kontroly (výchozí 60), planovac_cervene_overit_dni (30),
planovac_max_lokaci_ukol (20), planovac_naskladneno_zapnuto (TRUE), planovac_naskladneno_dni (14), slozka_fotky_id,
sarze_pole (od 0.5.1; TRUE/FALSE – pole Šarže na čtečce; setup: STA = TRUE, DEK = FALSE; při FALSE se pole nezobrazuje,
data se nemažou; nastavitelné ve Správě → Nastavení podniku).
Řádky s podnikem **`SKLAD`** (od 0.6.0) platí pro celý sklad: vyzadovat_zarizeni (FALSE), limit_chybnych_pinu_zarizeni
(20) – mění admin ve Správě → Zařízení nebo vlastník v tabulce.

**Opravneni**: klic, modul, nazev, skladnik, vedouci, manazer, admin (TRUE/FALSE; řádek = oprávnění, admin vždy TRUE).
Změna přímo v listu i ve Správě se projeví hned (bez spouštěče `onEdit` nejpozději za 5 minut).

**Podniky** (od 0.5.0): kod, nazev, barva, barva_text, poradi, aktivni – podniky skladu (viz kap. 2).

**Moduly** (od 0.5.0): modul, zapnuto (TRUE/FALSE), popis – moduly skladu (viz kap. 1a). Změna platí hned.

**Log_spravy**: cas, uzivatel, akce, detail – změny ve správě (zatím oprávnění: kdo, kdy, co).

**Import_stav_lokaci**: podnik, lokace, cislo_polozky, mnozstvi, datum_importu, naskladneno, mj. Nahrává se 1× týdně
(export z ERP). Ukládá se **jen hlídané zboží** (položky z číselníku podniku a položky záznamů na lokacích) na lokacích
H/P, sečtené za lokaci + položku; každý import **nahradí** předchozí import podniku (list neroste).
`naskladneno` = sloupec **DATUM** exportu = **poslední naskladnění položky do lokace** (při víc řádcích nejnovější).

**Exporty z ERP** (podnik se ze souboru neurčuje – Stachema a Stavebniny DEK se exportují zvlášť, podnik volí admin
při importu; sloupce se hledají podle názvů v hlavičce bez ohledu na velikost písmen a diakritiku):
- *Stav na lokacích:* DATUM, BALKOD (nepoužívá se), UMISTENI → lokace, ID_POLOZKY → cislo_polozky (vždy text),
  POL_NAZEV (doplní prázdný název v číselníku), MNOZ_ZAKL_MJ → mnozstvi (součet), ZAKL_MJ → mj.
- *Číselník:* Čárový kód (EAN, DEK…; sloupec může být nadepsaný i „EAN“; prázdný = číslo položky), Číslo položky,
  Název položky.
- *Lokace:* LOKACE (HALA, ŘADA, SLOUPEC, NOSNÍK se nepoužívají – rozklad z kódu).
Import musí zvládnout desítky tisíc řádků (DEK ~30 000): soubor se čte a sčítá v prohlížeči, na server jde jen
výsledek. *(Upřesněno vlastníkem 2026-11-01.)*

## 5. Čtečka – obrazovky a pravidla
1. **Přihlášení** – seznam jmen, PIN klávesnice (uživatel bez PINu: „Nastav si PIN“). Zapamatovat posledního
   uživatele na zařízení. Z rozcestníku **Můj účet** (změna PINu).
2. **Domů** – přepínač podniku (pamatuje si poslední), dlaždice *Kontrola lokace*, *Moje úkoly (počet)*,
   *Blíží se expirace (počet červených + expirovaných)*, počet dnes započtených lokací.
3. **Kontrola lokace**
   - Sken lokace (pole s fokusem, Enter). **Rozlišení skenu: lokace = kód ve formátu lokace** – `H` nebo `P` s číslicí
     a části oddělené pomlčkami (`H2-P-37-1`, `P0-K-45-1`); **všechno ostatní je kód zboží** (EAN, `DEK104710`,
     číslo položky). *(Od verze 0.4.3; dřív EAN = jen číslice.)*
   - Zobrazí záznamy se stavem `Na lokaci` na této lokaci: název, expirace, šarže (je-li vyplněná), pásmo + zbývá dní, ks,
     kdy a kdo naposledy ověřil, poznámka.
   - U každého: **✓ Je tu** (ověřeno), **✗ Není tu** (stav `Není na lokaci`), **✎ Upravit** (oprava expirace/šarže/ks/poznámky,
     fotka, případně stav Vydáno/Zlikvidováno).
   - **Přidání zboží**: sken kódu zboží → najde položku v číselníku podniku (čárový kód nebo číslo položky) → expirace MM/RR (číselná klávesnice, automatické lomítko,
     validace měsíce 1–12) → **šarže (nepovinné; jen v podniku se `sarze_pole` = TRUE, běžné textové pole – ruční zadání)**
     → ks (nepovinné) → poznámka (nepovinné) → fotka (nepovinné) → uložit; nový záznam je rovnou ✓.
   - **Neznámý kód zboží**: skladník zadá číslo položky ručně; do číselníku se přidá řádek s `k_doplneni = TRUE`, záznam také.
   - **Lokace hotová**: povolit až po rozhodnutí u všech řádků; jinak dialog „Neoznačené řádky: N“ s volbou
     *Zpět* / *Vše ostatní je tu*.
   - **Bez expiračního zboží**: lokace je zkontrolovaná a nic na ní není; pokud tam jsou evidované záznamy, vyžádat potvrzení
     a označit je `Není na lokaci`.
   - Po dokončení zápis do `Kontroly` + aktualizace `Zaznamy` a úkolů; toast se souhrnem.
4. **Moje úkoly** – úkoly pro mě a pro „kdokoliv“ ve zvoleném podniku; lokace seřazené podle trasy (hala → řada → sloupec → nosník),
   hotové přeškrtnuté, průběh x z y; tlačítko *Začít/pokračovat* otevře kontrolu s nabídkou zbývajících lokací.
5. **Blíží se expirace** – záznamy `Na lokaci` seřazené podle zbývajících dní (se šarží, je-li vyplněná);
   filtr *Červené + expirované* / *Žluté* / *Vše*;
   akce *Na lokaci* (otevře kontrolu lokace), *Vydáno*, *Zlikvidováno* (smí kdokoliv, zapíše se do logu).

**Počítání kontrol:** 1 kontrola = 1 dokončená lokace (Lokace hotová / Bez expiračního zboží). Tatáž lokace se jednomu
uživateli započítá **max. 1× za den** (`zapocteno`). Týden = pondělí–neděle (ISO).

**Offline:** akce se ukládají do fronty (IndexedDB), odesílají se na pozadí, ikona s počtem neodeslaných. Číselník a lokace
se po přihlášení nacachují, aby šlo skenovat i při slabém signálu.

**Fotky:** zmenšit v prohlížeči na max. 1600 px, JPEG ~0,8; nahrát na Google Disk do složky z nastavení; URL do záznamu.

## 6. PC část (řízení – obrazovky podle oprávnění) – responzivní, funguje i na mobilu
1. **Přehled** (za vybraný podnik):
   - KPI: pokrytí lokací za 30 a 90 dní (% aktivních lokací s dokončenou kontrolou), kontroly tento týden (+ cíl, je-li),
     počet záznamů v červeném pásmu, expirované a stále na lokaci, zboží na skladě bez kontroly (z importu), položky k doplnění,
     lokace naskladněné po poslední kontrole, plnění otevřených úkolů (hotové lokace / všechny).
   - **Mapa pokrytí**: řádky = hala+řada, buňky = lokace (sloupce), barva podle dní od poslední kontroly
     (≤30 zelená, 31–60 světle zelená, 61–90 žlutá, >90 červená, nikdy šedá), tooltip s detailem.
   - **Kontroly po lidech a týdnech** (posledních 8 týdnů), součet proti cíli.
   - **Zboží podle pásem** + trend (počet červených po týdnech).
   - **FEFO upozornění**: stejná položka (číslo položky) se záznamy na více lokacích nebo s více expiracemi → pořadí, odkud vychystávat
     (nejdřív nejbližší expirace, při stejné expiraci dřív naskladněné podle DATUM z importu).
   - Týdenní report: kdy odchází, komu, *Náhled* / *Odeslat teď*.
2. **Úkoly**: nový úkol (komu, lokace – jednotlivé, oddělené čárkou nebo rozsah „od–do“ v rámci řady, volitelně položka,
   termín, poznámka), přehled úkolů s průběhem, zrušení úkolu, pravidla plánovače (zobrazení).
   Zadávat a rušit smí, kdo má oprávnění *Zadávání a rušení úkolů* (výchozí manažer); s *Přehledy* úkoly a plnění jen vidí.
3. **Záznamy**: tabulka s hledáním (lokace, čárový kód, číslo, název, šarže), filtry (podnik, pásmo, stav, šarže: se / bez),
   řazení, **export do Excelu (.xlsx)** s aktuálním filtrem (sloupec Šarže); export logu kontrol za období (sloupec Šarže
   = aktuální šarže záznamu; změna šarže je v logu akce `změna` s poznámkou „šarže X → Y“).
4. **Správa** (záložky podle oprávnění; **Oprávnění** – matice role × oprávnění se zaškrtávátky – jen admin): uživatelé (přidat jen jméno a roli, role, aktivní, sloupec „PIN nastaven
   ano/ne“, reset PINu = smazání PINu), nastavení po podnicích,
   import číselníku (xlsx/csv: čárový kód, číslo položky, název), import lokací, import stavu lokací, položky k doplnění (doplnit název / spárovat).
   Každý import: zvolit podnik → nahrát soubor → **náhled** (počty nových / změněných / přeskočených / chybných řádků,
   co se uzavře, varování) → *Importovat*. U stavu lokací admin potvrdí „stav ke dni“ (čas exportu).

## 7. Automatika (časové spouštěče Apps Scriptu)
- **Plánovač (denně 5:30)** pro každý podnik vytvoří/aktualizuje úkoly typu `plánovač` pro „kdokoliv“:
  a) aktivní lokace bez kontroly déle než `planovac_dni_bez_kontroly`;
  b) lokace se záznamem v červeném pásmu neověřeným déle než `planovac_cervene_overit_dni`;
  c) lokace, kde podle importu leží zboží z číselníku, ale nejsou na ní žádné záznamy (zboží bez kontroly);
  d) **naskladněno po poslední kontrole**: lokace s hlídaným zbožím, kde `naskladneno` (DATUM z importu) je pozdější než
  poslední dokončená kontrola lokace – zachytí nové šarže. Jen naskladnění za posledních `planovac_naskladneno_dni`
  (výchozí 14); vypíná se `planovac_naskladneno_zapnuto`. *(Upřesněno vlastníkem 2026-11-01.)*
  Pořadí pravidel b → d → a → c (lokace naléhavějšího pravidla mají přednost). Jen aktivní lokace H/P.
  Maximálně `planovac_max_lokaci_ukol` lokací na úkol, seřazeno podle trasy; nevytvářet duplicity s otevřenými úkoly.
- **Zpracování importu stavu lokací** (po nahrání): záznam `Na lokaci` na lokaci H/P, jehož číslo položky na lokaci
  podle importu není → stav `Není na lokaci`, akce `import uzavřel`; **neuzavírat** záznamy založené, ověřené nebo
  změněné po čase exportu („stav ke dni“). Chybějící lokace H/P z exportu se založí. Spočítat „zboží bez kontroly“;
  přepočítat FEFO.
- **Týdenní report (pondělí 7:00)** pro každý podnik e-mail příjemcům z nastavení: souhrn + příloha xlsx se záznamy
  v červeném pásmu a expirovanými (lokace, číslo, název, čárový kód, expirace, **šarže**, zbývá dní, ks, naposledy ověřeno).
  Šarži pro report vrací už `zaznamy.seznam` (pole `sarze`) – report ji jen převezme do sloupce za expirací.

## 8. Převod dat z AppSheet
*(Upřesněno vlastníkem, etapa 5a, verze 0.7.0.)* Jednorázový převod **jen podniku Stachema (`STA`) ve skladu CS2**;
Stavebniny DEK se nepřevádějí. Spouští jen vlastník z menu tabulky *Aplikace CS → Převod z AppSheetu (Stachema)*.
- **Zdroj:** kopie listu záznamů ze staré tabulky vložená do tabulky skladu (*Kopírovat do → Existující tabulka*).
  Skript nečte jiné tabulky ani nepotřebuje jejich ID. Po úspěšném převodu se kopie smaže; když převod selže, protokol
  řekne, že ji má vlastník smazat ručně.
- **Sloupce** (podle názvů v záhlaví): `EAN` → čárový kód (text, velká písmena, bez mezer, úvodní nuly přes `klicKodu_`;
  prázdný = číslo položky; zboží v číselníku STA podle čárového kódu i čísla položky → kód z číselníku, jinak záznam
  `k_doplneni` bez založení v číselníku), `Lokace` → jen ve formátu lokace (BAL, RAMP… se nepřevádí; chybějící lokace H/P
  se založí jako při importu lokací), `Expirace (MM/RR)` → jako ze čtečky (poslední den měsíce, stejně jako AppSheet),
  `Stav položky` → prázdné / Na lokaci / Není na lokaci / Vydáno / Zlikvidováno (velikost písmen a diakritika nevadí;
  jiná hodnota = nepřevede se), `Počet kusů` → `pocet_ks` (nečíselné = prázdné), `Poznámka`, `Datum změny` (text
  DD.MM.RRRR) → `zalozeno` = `overeno` = `zmeneno`. `Zbývá dní` a `Stav expirace` se ignorují, šarže zůstane prázdná.
- **Změnil** = přezdívky: náhled je vypíše s počty do listu `Prevod_AppSheet_jmena`, kde je vlastník přiřadí ke jménům
  z `Uzivatele` (přesná shoda se doplní sama). Nepřiřazené = `AppSheet`. E-mailové adresy se nikdy nepřebírají.
- **Duplicity** ve staré tabulce (klíč podnik + lokace + kód + expirace + prázdná šarže) se sloučí – zůstane řádek
  s nejnovějším `Datum změny`. **Kolize** s existujícím záznamem v aplikaci se nepřepíšou (výchozí); vlastník může zvolit
  přepsání jen tam, kde je AppSheet novější.
- **Historie kontrol:** ke každému převedenému záznamu s platným datem jeden řádek v `Kontroly` s akcí
  `převod z AppSheetu`, časem = `Datum změny` a `zapocteno` = ne. Počítá se do poslední kontroly lokace (plánovač,
  pokrytí), ne do výkonu lidí. Záznam bez data se převede bez řádku v `Kontroly`. Samostatný log kontrol staré aplikace
  se nepřevádí.
- Vždy nejdřív **náhled** (protokol v listu `Prevod_AppSheet`, nic jiného se nezapíše), pak zápis pod zámkem. Opakované
  spuštění nic nezdvojí (převedené záznamy mají ID odvozené z klíče). Po zápisu `prevod_appsheet` = datum v `Nastaveni` (STA).

## 9. Nefunkční požadavky
- Rychlost: sken → zobrazení lokace do 2 s při běžném signálu; zápis neblokuje další sken.
- Odolnost: nic se neztratí při výpadku signálu (fronta). Opakované odeslání dávky nic nezdvojí – idempotence přes
  `Kontroly.id_davky` + krátkodobou cache (ne Script Properties, ty mají limit 500 kB).
- Probouzení serveru: aplikace při otevření pošle `ping`, čtecí volání a přihlášení se při výpadku sítě jednou samy
  zopakují; přihlášení nečeká na globální zámek. Volání delší než 10 s se zapisují do `Log_chyb`. *(Verze 0.4.5.)*
- Stopa: každá změna nese kdo a kdy.
- Čtečky Urovo: Chrome, obrazovka ~5–6", ovládání palcem. PWA instalovatelná na plochu (manifest, ikony, service worker).

## 10. Výhled (není součástí verze 1)
- Další moduly v rozcestníku (návrhy později).
- Hlubší napojení na ERP.
