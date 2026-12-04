# Testovací soubory pro importy

Všechna data jsou **smyšlená** (EAN `8599999…`, čísla položek `1000000…`, lokace hal H9 / P9) – žádná firemní data.
Repo je veřejné, ostré exporty z ERP sem nepatří.

| Soubor | Import | Co vyzkouší |
|---|---|---|
| `ciselnik-ukazka.csv` | Číselník | UTF-8, oddělovač `;`, sloupec „Čárový kód“; EAN s úvodní nulou, EAN s 12 číslicemi (jako po Excelu), interní kód `DEK…`, řádek bez čárového kódu (= číslo položky), textové číslo položky `BZ…` |
| `lokace-ukazka.csv` | Lokace | regálové lokace H9 / P9, třídílná `H9-AB-07`, zóny se slovem (založí se neaktivní), BAL / RAMP / PRIJEM / PAL (přeskočí se) |
| `appsheet-zaznamy-ukazka.csv` | Převod z AppSheetu (menu tabulky) | stejné sloupce jako list záznamů staré aplikace; duplicitní klíč (zůstane novější), stavy Vydáno / Zlikvidováno / Není na lokaci / prázdný / neznámý „Vráceno“, expirace `6/27` i neplatná `13/27`, prázdný čárový kód (= číslo položky), EAN bez úvodní nuly, zboží mimo číselník, lokace BAL (nepřevede se), třídílná `H9-AB-07`, řádek bez data změny, nečíselný počet kusů, smyšlené přezdívky ve sloupci Změnil |
| `stav-lokaci-ukazka.xlsx` | Stav na lokacích | stejné sloupce jako export z ERP; čísla položek jako čísla, DATUM s časem, stejná lokace + položka ve dvou řádcích (sečte se), zboží mimo číselník (nehlídané), lokace mimo H/P |

**Ukázka převodu z AppSheetu:** v Google Tabulkách *Soubor → Nová tabulka*, pak *Soubor → Importovat → Nahrát*
`appsheet-zaznamy-ukazka.csv`, oddělovač středník a **Převést text na čísla, data a vzorce: Ne** (jinak se z `11/28`
může stát datum). Vzniklý list zkopíruj do **testovací** tabulky skladu (*Kopírovat do → Existující tabulka*) a spusť
*Aplikace CS → Převod z AppSheetu*. Převádí se do podniku Stachema (STA); nejdřív do STA naimportuj ukázkový číselník
a lokace, ať je vidět rozdíl „v číselníku / mimo číselník“.

Doporučené pořadí: číselník → lokace → stav. Na zkoušku importuj do podniku, kde nevadí smyšlené lokace H9 / P9
(nebo je po zkoušce v listech `Polozky`, `Lokace` a `Import_stav_lokaci` smaž).
