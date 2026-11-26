// Sklady a adresy jejich webových aplikací Apps Scriptu (Nasadit → Spravovat nasazení → URL končící /exec).
// Každý sklad má vlastní tabulku a vlastní Apps Script; frontend je jeden. Bez platného PINu je adresa k ničemu,
// proto smí být ve veřejném repu (scriptId, deploymentId a přihlašovací údaje sem nepatří – jsou v GitHub Secrets).
// kod = malými písmeny, v odkazu …/aplikace-cs/?sklad=<kod>; nazev = krátký (vejde se do hlavičky čtečky).
// Nový sklad: README → „Nový sklad“.
export const SKLADY = [
  {
    kod: 'cs2',
    nazev: 'CS2',
    api: 'https://script.google.com/macros/s/AKfycbxjvRBHXE5kOF-a02DOWR29e4cpT7k5m2GzOzGtOONjSzYL13BSNrXYOc6SJZ9D1DPaCQ/exec'
  }
];

// Jen pro verze do 0.4.5, které by při přechodu na novou verzi načetly tento soubor z mezipaměti spolu se starým
// api.js – nový kód ji nepoužívá. Odstranit nejdřív ve verzi, kdy už žádná čtečka 0.4.x neběží.
export const API_URL = SKLADY[0].api;
