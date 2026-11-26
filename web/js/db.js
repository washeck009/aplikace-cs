// IndexedDB: cache dat podniku (číselník, lokace, záznamy, nastavení) po skladech a offline fronta odesílání.
// Verze 3 (0.5.0): data podniku jsou ve store `zaklady` pod klíčem „<sklad>|<podnik>“ (dva sklady mohou mít stejný
// podnik). Data ze store `zaklad` (do 0.4.5, jen CS2) se při otevření převedou pod sklad CS2. Položky fronty nesou
// kód skladu (`sklad`); starší položky bez něj patří CS2 (skladPolozky v sklad.js).
import { kodSkladu, PUVODNI_SKLAD } from './sklad.js';

const NAZEV_DB = 'aplikace-cs';
const VERZE_DB = 3;

const klicZakladu = (sklad, podnik) => `${sklad}|${podnik}`;

function otevri() {
  return new Promise((hotovo, chyba) => {
    const pozadavek = indexedDB.open(NAZEV_DB, VERZE_DB);
    pozadavek.onupgradeneeded = () => {
      const db = pozadavek.result;
      const tx = pozadavek.transaction;
      if (!db.objectStoreNames.contains('fronta')) db.createObjectStore('fronta', { keyPath: 'id', autoIncrement: true });
      if (!db.objectStoreNames.contains('zaklady')) db.createObjectStore('zaklady', { keyPath: 'klic' });
      if (db.objectStoreNames.contains('zaklad')) {
        // Převod 0.4.x → 0.5.0: všechno ze starého store patří skladu CS2. Starý store se smaže až po zápisu.
        const cteni = tx.objectStore('zaklad').getAll();
        cteni.onsuccess = () => {
          const nove = tx.objectStore('zaklady');
          (cteni.result || []).forEach((z) => {
            if (z && z.podnik) nove.put({ ...z, sklad: PUVODNI_SKLAD, klic: klicZakladu(PUVODNI_SKLAD, z.podnik) });
          });
          db.deleteObjectStore('zaklad');
        };
      }
    };
    pozadavek.onsuccess = () => hotovo(pozadavek.result);
    pozadavek.onerror = () => chyba(pozadavek.error);
  });
}

/** Spustí akci nad úložištěm v jedné transakci; vrátí výsledek posledního požadavku. */
function transakce(store, rezim, akce) {
  return otevri().then((db) => new Promise((hotovo, chyba) => {
    const tx = db.transaction(store, rezim);
    const pozadavek = akce(tx.objectStore(store));
    tx.oncomplete = () => { db.close(); hotovo(pozadavek?.result); };
    tx.onerror = () => { db.close(); chyba(tx.error); };
    tx.onabort = () => { db.close(); chyba(tx.error); };
  }));
}

/* ---------- Data podniku (po skladech) ---------- */

/** Uložená data podniku {sklad, podnik, polozky, lokace, zaznamy, nastaveni, stazeno}, nebo null. */
export async function nactiZaklad(podnik, sklad = kodSkladu()) {
  if (!sklad) return null;
  try {
    return (await transakce('zaklady', 'readonly', (s) => s.get(klicZakladu(sklad, podnik)))) || null;
  } catch {
    return null;
  }
}

/** Uloží data podniku pod sklad (výchozí aktuální; data z jiného skladu nesou svůj `sklad`). */
export async function ulozZaklad(zaklad, sklad = zaklad.sklad || kodSkladu()) {
  if (!sklad) return;
  try {
    await transakce('zaklady', 'readwrite', (s) => s.put({ ...zaklad, sklad, klic: klicZakladu(sklad, zaklad.podnik) }));
  } catch {
    // Bez IndexedDB aplikace funguje dál, jen bez offline cache.
  }
}

/** Smaže uložená data všech podniků skladu (změna skladu). */
export async function smazZakladySkladu(sklad) {
  try {
    await transakce('zaklady', 'readwrite', (s) =>
      s.delete(IDBKeyRange.bound(`${sklad}|`, `${sklad}|￿`)));
  } catch {
    // Nevadí – data jiného skladu se bez jeho výběru nikdy nečtou.
  }
}

/* ---------- Fronta odesílání ---------- */

/** Všechny položky fronty v pořadí, jak vznikly. */
export async function frontaVse() {
  try {
    return (await transakce('fronta', 'readonly', (s) => s.getAll())) || [];
  } catch {
    return [];
  }
}

/** Přidá položky do fronty najednou (všechny, nebo žádnou). Při chybě vyhodí výjimku – data se nesmí ztratit potichu. */
export function frontaPridej(polozky) {
  return transakce('fronta', 'readwrite', (s) => {
    let posledni;
    polozky.forEach((p) => { posledni = s.add(p); });
    return posledni;
  });
}

export function frontaUloz(polozky) {
  return transakce('fronta', 'readwrite', (s) => {
    let posledni;
    polozky.forEach((p) => { posledni = s.put(p); });
    return posledni;
  });
}

export function frontaSmaz(id) {
  return transakce('fronta', 'readwrite', (s) => s.delete(id));
}

/** Smaže víc položek fronty najednou (zahození neodeslaných při změně skladu). */
export function frontaSmazVice(idcka) {
  return transakce('fronta', 'readwrite', (s) => {
    let posledni;
    idcka.forEach((id) => { posledni = s.delete(id); });
    return posledni;
  });
}
