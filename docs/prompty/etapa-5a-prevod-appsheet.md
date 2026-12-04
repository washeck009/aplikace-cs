# Etapa 5a – Převod dat Stachemy z AppSheetu (jednorázově)

Přečti `CLAUDE.md` a `docs/specifikace.md` (hlavně kap. 4 a 8). Tento prompt ulož do
`docs/prompty/etapa-5a-prevod-appsheet.md` a doplň řádek do tabulky v `docs/prompty/README.md`.
Původní `etapa-5.md` vznikla před verzemi 0.5–0.6. Z ní teď děláme **jen převod dat**. Týdenní report, doladění
pro pilot a hromadné založení uživatelů budou v samostatném kroku.

## Rozhodnutí vlastníka (závazná)
- Převádí se **jen podnik Stachema (`STA`) ve skladu CS2**, jednorázově. Stavebniny DEK se z AppSheetu nepřevádějí.
- Převádí se aktuální stav záznamů **a datum jejich poslední kontroly** (historie kontrol podle data, viz níže).
  E-mailové adresy ze starého sloupce `Změnil` se nepřebírají.
- Převod spouští **jen vlastník z menu tabulky** (*Aplikace CS → Převod z AppSheetu*), ne z aplikace.
- **ID staré tabulky** zadá vlastník v dialogu. Nikdy ho nepiš do kódu, repa ani logu. Účet aplikace bude mít ke staré
  tabulce přístup jen pro čtení a vlastník ho po převodu zruší (napiš to do README).
- Nejdřív vždy **náhled** (nic nezapíše), teprve po potvrzení zápis.

## Stará tabulka – list záznamů
Sloupce (čti podle názvů v záhlaví, ne podle pořadí):
`EAN`, `Číslo položky`, `Název položky`, `Lokace`, `Expirace (MM/RR)`, `Zbývá dní`, `Stav expirace`, `Stav položky`,
`Změnil`, `Datum změny`, `Poznámka`, `Počet kusů`.
Název listu se zeptej v dialogu (výchozí nabídni první list, který má sloupce `EAN` a `Lokace`). Šarže ve staré
aplikaci není → `sarze` zůstane prázdná.

## Převod sloupců
- **EAN** → `ean`: čárový kód podle pravidel z `CLAUDE.md` (Data a oprávnění, bod 5): text, velká písmena, bez mezer,
  i `DEK…` nebo číslo položky, žádná kontrola „jen číslice“, úvodní nuly přes `klicKodu_`. Zboží hledej v číselníku
  STA podle čárového kódu i čísla položky (`hledaniPolozek_`).
- **Číslo položky**, **Název položky** → když zboží v číselníku STA není, záznam převezmi a označ `k_doplneni`
  stejně jako u nového zboží ze čtečky. Do číselníku zboží automaticky nezakládej, jen ho ukaž v protokolu.
- **Lokace** → jen ve formátu lokace (`LOKACE_FORMAT`). Ostatní (BAL, RAMP, prázdné…) nepřevádět, uvést v protokolu.
  Lokace H/P, která v listu `Lokace` pro STA chybí, se založí stejně jako při importu lokací (pravidla z etapy 4).
- **Expirace (MM/RR)** → `expirace` a `expirace_text` stejně, jako je ukládá čtečka. Neplatný formát = chyba
  v protokolu, záznam se nepřevede.
- **Zbývá dní**, **Stav expirace** → ignorovat (počítá si je nová aplikace).
- **Stav položky** → prázdné = `Na lokaci`. Hodnoty odpovídající `Vydáno`, `Zlikvidováno` a `Není na lokaci` převzít.
  V náhledu ukaž **všechny nalezené hodnoty a jejich počty**. Neznámou hodnotu nehádej: záznam nepřevádět a uvést
  v protokolu (vlastník rozhodne).
- **Počet kusů** → `pocet_ks` (prázdné nebo nečíselné = prázdné, ne 0).
- **Poznámka** → `poznamka`.
- **Datum změny** → `zmeneno` a `overeno`; `zalozeno` = totéž datum (skutečné datum založení se nezná).
- **Změnil** → kvůli ochraně osobních údajů **nepřebírat e-mailové adresy**. Do `zalozil`, `overil` a `zmenil` zapiš
  jméno uživatele z listu `Uzivatele`, pokud mu hodnota přesně odpovídá. Jinak zapiš `AppSheet`.
- `podnik` = `STA`, `id` nové, `foto_url` prázdné.

## Duplicity a existující data
- Klíč záznamu podle `CLAUDE.md` (bod 8): podnik + lokace + kód zboží + expirace + šarže (prázdná).
- Duplicity ve staré tabulce slouč a ponech řádek s nejnovějším `Datum změny`. Počet sloučených uveď v protokolu.
- Když v nové aplikaci záznam se stejným klíčem už existuje (např. z testování), **nepřepisuj ho**. Uveď ho
  v protokolu jako kolizi. Vlastník rozhodne v dialogu, jestli kolize přeskočit (výchozí), nebo přepsat novějším datem.

## Historie kontrol (datum)
Ve staré tabulce je u každého záznamu jen datum poslední změny (`Datum změny`). To je datum poslední kontroly.
Zachovej ho jako historii kontrol, aby nová aplikace věděla, kdy byla lokace a zboží naposledy kontrolované.
- Ke každému převedenému záznamu zapiš jeden řádek do `Kontroly`: `cas` = `Datum změny`, `podnik` = `STA`,
  `lokace`, `id_zaznamu` = nový záznam, `pocet_ks`, `akce` = `převod z AppSheetu`, `uzivatel` = jméno podle pravidla
  pro sloupec `Změnil` (shoda s listem `Uzivatele`, jinak `AppSheet`), `zapocteno` = ne.
- Tyto řádky se **počítají do poslední kontroly lokace** (plánovač, „naposledy ověřeno“, pokrytí podle data), takže
  plánovač po převodu nezaloží úkoly na všechny lokace Stachemy najednou.
- **Nepočítají se do výkonu ani statistik jednotlivých lidí.** Skutečný kontrolor není jistý, proto `zapocteno` = ne
  a v přehledech výkonu je vynech podle akce.
- Záznam bez platného `Datum změny`: převezmi ho, ale řádek v `Kontroly` nezakládej (v protokolu uveď počet).
- Když stará tabulka obsahuje i samostatný list s logem kontrol, **zeptej se vlastníka**, než ho budeš převádět.

## Náhled, zápis a pojistky
- Náhled = nový list `Prevod_AppSheet` (protokol). Bude v něm souhrn (řádků celkem, převezme se, sloučeno, kolize,
  chyby podle důvodu, hodnoty `Stav položky`, zboží mimo číselník, nové lokace) a pod ním řádky, které se nepřevedou,
  s důvodem. Do protokolu nepiš e-maily ze sloupce `Změnil`.
- Zápis hromadně (`zapisRadkyHromadne_`) pod zámkem. Musí zvládnout tisíce řádků v časovém limitu Apps Scriptu.
  Když se nevejde, rozděl ho na dávky, které jde bezpečně spustit znovu (nic se nezdvojí).
- Po úspěšném zápisu ulož do `Nastaveni` (podnik `STA`) `prevod_appsheet` = datum převodu. Další spuštění pak
  upozorní, že převod už proběhl, a pokračovat jde jen po dalším potvrzení.
- Po převodu vymaž cache, aby čtečky po stažení dat (`data.zaklad`) viděly převedené záznamy.

## Dokumentace a verze
- `README.md`: postup převodu krok za krokem: sdílet starou tabulku účtu aplikace jen pro čtení → menu převodu →
  náhled → kontrola protokolu → potvrzení → kontrola v aplikaci → **zrušit sdílení staré tabulky**.
- `docs/specifikace.md` kap. 8 uprav podle tohoto zadání (jen STA, bez historie, nové sloupce). Aktualizuj
  `docs/CHANGELOG.md` a zvyš verzi (0.7.0; změna ve `web/` jen pokud bude potřeba).
- Připrav ukázkovou starou tabulku se **smyšlenými** daty do `docs/testovaci-data/` (stejné sloupce) na vyzkoušení.

## Postup
Než začneš psát kód, **shrň mi plán**: mapování sloupců a stavů, převod historie kontrol (datum) a jak bude vypadat
protokol. Zeptej se na nejasnosti. Push jen s mým souhlasem.

## Hotovo, když
- Náhled na ukázkové tabulce nic nezapíše a protokol správně spočítá převzaté záznamy, duplicity, kolize a chyby.
- Po potvrzení jsou záznamy Stachemy v aplikaci, na čtečce jsou vidět na svých lokacích se správnou expirací,
  stavem a počtem kusů. Data DEK zůstala beze změny.
- V tabulce nejsou e-mailové adresy ze starého sloupce `Změnil`.
- Každý převedený záznam má v `Kontroly` řádek s datem poslední změny ze staré aplikace; „naposledy ověřeno“
  u záznamů i poslední kontrola lokací odpovídají staré tabulce a plánovač po převodu nezaloží úkoly na všechny lokace
  Stachemy najednou. Převedené kontroly nejsou ve výkonu jednotlivých lidí.
- Opakované spuštění převodu nic nezdvojí a upozorní, že převod už proběhl.
