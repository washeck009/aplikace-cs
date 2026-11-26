# Etapa 6 – Více skladů (přestavba před ostrým provozem)

Přečti `CLAUDE.md` a `docs/specifikace.md`. Aplikaci budou používat i **2–3 další sklady** stejné firmy.
Přestavbu dělej teď, dokud nemá ostré uživatele. **Data CS2 se nesmí ztratit ani poškodit.**

## Rozhodnutí vlastníka (závazná)
- Funkčnost je pro všechny sklady stejná, liší se jen data. **Data skladů jsou úplně oddělená** – žádný sklad nevidí data jiného.
- Všechny tabulky a backendy běží pod účty aplikace, které spravuje **jen vlastník**. Kód a nasazení smí měnit jen on.
- Každý sklad má **svého admina** (role `admin` v aplikaci) – spravuje uživatele, oprávnění a nastavení **svého** skladu,
  ale nemůže měnit kód, zapínat moduly ani nic mimo aplikaci (do tabulky a Apps Scriptu nemá přístup).
- **Moduly (dlaždice) zapíná po skladech jen vlastník.**
- Lokace mají ve všech skladech **stejný formát** (H/P, `H2-P-37-1`). Exporty z ERP jsou ze stejného systému, stejný formát.
- **Podniky:** CS2 hlídá Stavebniny DEK a Stachemu, ostatní sklady **jen Stavebniny DEK**.
- Wi-Fi ve skladech je stejná (řeší se s IT zvlášť, ne v kódu).

## Architektura
- **Jeden frontend** (GitHub Pages, stejný kód) + **pro každý sklad vlastní Google tabulka a vlastní Apps Script**.
  Kód Apps Scriptu je pro všechny sklady stejný.
- **Všechny sklady pod jedním Gmailem aplikace** (rozhodnutí vlastníka – jedno přihlášení clasp, jeden příkaz pro nasazení).
  Při 2–3 skladech kvóty Googlu stačí; kdyby později ne, sklad půjde přesunout na vlastní účet.
- Žádný sloupec „sklad“ v datech – oddělení zajišťují samostatné backendy.

## Co udělat
1. **Výběr skladu ve frontendu**
   - `web/config.js`: místo jedné `API_URL` seznam `SKLADY` (`kod`, `nazev`, `api`). URL webových aplikací smí být veřejné.
   - Sklad se zvolí odkazem `…/aplikace-cs/?sklad=<kod>` nebo při prvním spuštění obrazovkou „Vyber sklad“ (jen když je
     skladů víc a sklad ještě není uložený). Volba se pamatuje v zařízení; změna skladu = odhlášení a smazání cache.
   - Název skladu je vidět v hlavičce rozcestníku a na přihlášení.
   - **Vše uložené v zařízení odděl podle skladu:** přihlášení, cache `data.zaklad`, poslední jméno, **offline fronta
     (IndexedDB)** – každá položka fronty nese kód skladu a odejde vždy na API svého skladu, i když se mezitím sklad změnil.
2. **Podniky z konfigurace skladu, ne z kódu**
   - Nový list `Podniky` (`kod`, `nazev`, `barva`, `barva_text`, `poradi`, `aktivni`). `setup()` ho naplní: na existující
     tabulce CS2 **DEK + STA** se současnými barvami, na nové tabulce jen **DEK**.
   - `PODNIKY` v `Konfigurace.gs` a `web/js/podniky.js` nahraď načtením z listu (server) / z `data.zaklad` a přihlášení
     (klient). Pásma, cíle a plánovač zůstávají v `Nastaveni` po podnicích; `setup()` je doplní pro každý aktivní podnik.
   - Když má sklad **jen jeden podnik**, přepínač podniků se nezobrazuje.
3. **Moduly po skladech (jen vlastník)**
   - Nový list `Moduly` (`modul`, `zapnuto`) – mění se **jen v tabulce** (menu *Aplikace CS → Moduly skladu*), v aplikaci
     ne. Tím je zajištěno, že je mění jen vlastník.
   - Server odmítne akce vypnutého modulu (`mapaAkci_()` – akce nese klíč modulu); klient skryje dlaždice a obrazovky.
     Oprávnění vypnutého modulu se ve Správě → Oprávnění nezobrazují.
   - Dnešní moduly: `expirace` (čtečka + řízení). Správa a účet jsou vždy zapnuté.
4. **Role:** `admin` = admin skladu (beze změny). Nic, co mění kód, moduly nebo podniky, nesmí jít z aplikace.
5. **Nasazení backendu do všech skladů jedním příkazem (clasp)**
   - Připrav skript (PowerShell, Windows), který nahraje `apps-script/` do všech backendů a **aktualizuje stávající nasazení
     na novou verzi** (stejná URL – `clasp deploy -i <deploymentId>`), ne nové nasazení.
   - Seznam backendů (`kod`, `scriptId`, `deploymentId`) v lokálním souboru mimo repo (např. `sklady.local.json`, v `.gitignore`),
     v repu jen vzor `sklady.example.json`.
   - Skript nahraje kód do skladů **postupně** a u každého vypíše výsledek; když jeden selže, ostatní dokončí a na konci
     jasně řekne, který sklad zůstal na staré verzi. Volitelně jde nasadit jen jeden sklad (`-Sklad cs2`) – na test.
   - Návod v README: instalace Node.js a clasp, `clasp login`, zapnutí *Google Apps Script API* v nastavení každého účtu,
     první propojení existujícího CS2 backendu, nasazení, co dělat při chybě. Ruční cesta (kopírování v editoru) zůstává jako záloha.
6. **Nový sklad – postup v README** (checklist): tabulka pod Gmailem aplikace → Apps Script (clasp `create --parentId`
   nebo ručně) → `setup()` (podnik DEK, první admin skladu) → nasazení webové aplikace → doplnit do `SKLADY`
   v `web/config.js` a do `sklady.local.json` → push → odkaz `?sklad=<kod>` pro čtečky → zapnout moduly.
7. **CS2 jako první sklad:** stávající tabulka a Apps Script CS2 se stanou skladem `cs2` beze změny dat
   (jen `setup()` doplní listy `Podniky` a `Moduly`). Čtečky CS2 musí po aktualizaci fungovat bez nového výběru skladu
   (když je v zařízení staré přihlášení bez skladu, přiřaď ho k `cs2`).
8. **Dokumentace:** aktualizuj `CLAUDE.md` (závazná pravidla pro více skladů), `docs/specifikace.md`, `README.md`,
   `docs/CHANGELOG.md`. Zvyš verzi.

## Postup
Než začneš psát kód, **shrň mi plán** a ukaž: strukturu `SKLADY` v `config.js`, listy `Podniky` a `Moduly`, jak se
změní offline fronta a jak bude vypadat nasazovací skript. Zeptej se na nejasnosti.

## Hotovo, když
- CS2 po aktualizaci funguje jako dřív (přihlášení, kontrola lokace, úkoly, přehledy), data jsou beze změny.
- Testovací druhý sklad (vlastník založí podle README) má jen podnik DEK, vlastní uživatele a vidí jen svá data;
  čtečka s odkazem `?sklad=<kod>` se hlásí do správného skladu.
- Vypnutý modul ve skladu: dlaždice zmizí a server jeho akce odmítne.
- Jeden příkaz nahraje backend do obou skladů a URL zůstanou stejné.
- Offline fronta po změně skladu neodešle nic do špatného skladu.
