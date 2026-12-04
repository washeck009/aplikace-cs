// Sklady: který sklad zařízení používá, adresa jeho API, odkaz ?sklad=<kod>, převod dat z verzí do 0.4.5 (CS2)
// a podniky / moduly skladu, které posílá server při přihlášení (akce login, ja, data.zaklad).
// Vše, co zařízení ukládá k jednomu skladu, je v localStorage pod klíči cs.<kod skladu>.<název> (viz uloziste.js)
// a v IndexedDB s kódem skladu (db.js) – data skladů se nikdy nemíchají.
import { SKLADY } from '../config.js';

const KLIC_SKLADU = 'cs.sklad';
const KLIC_LOGU = 'cs.zmenySkladu'; // za zařízení, ne za sklad – posledních pár změn skladu pro diagnostiku
const MAX_LOGU = 10;

/** Sklad zařízení z doby před více sklady (verze do 0.4.5) – jeho data se při aktualizaci přiřadí sem. */
export const PUVODNI_SKLAD = 'cs2';
// Klíče localStorage, které jsou od verze 0.5.0 po skladech (cs.<kod>.<nazev>); do 0.4.5 byly bez skladu (cs.<nazev>).
const KLICE_PO_SKLADECH = ['relace', 'posledniJmeno', 'podnik', 'dnesZapocteno', 'ukoly', 'uzivatele'];

function ctiSurove(klic) {
  try {
    return localStorage.getItem(klic);
  } catch {
    return null;
  }
}

function pisSurove(klic, hodnota) {
  try {
    if (hodnota === null || hodnota === undefined) localStorage.removeItem(klic);
    else localStorage.setItem(klic, hodnota);
  } catch {
    // Úložiště nedostupné (anonymní okno) – aplikace funguje dál, jen si nic nepamatuje.
  }
}

function cti(klic) {
  try {
    return JSON.parse(ctiSurove(klic));
  } catch {
    return null;
  }
}

export const seznamSkladu = () => SKLADY;
export const viceSkladu = () => SKLADY.length > 1;
export const skladPodleKodu = (kod) => SKLADY.find((s) => s.kod === String(kod || '').trim().toLowerCase()) || null;

/** Sklad, se kterým zařízení pracuje ({kod, nazev, api}), nebo null – pak se ukáže výběr skladu. */
export function aktualniSklad() {
  return skladPodleKodu(cti(KLIC_SKLADU)) || (SKLADY.length === 1 ? SKLADY[0] : null);
}

export const kodSkladu = () => aktualniSklad()?.kod || null;

/** Klíč localStorage pro data skladu (bez skladu null). */
export function klicSkladu(nazev, kod = kodSkladu()) {
  return kod ? `cs.${kod}.${nazev}` : null;
}

/** Adresa API skladu (výchozí aktuální sklad); neznámý sklad = ''. */
export const apiSkladu = (kod = kodSkladu()) => skladPodleKodu(kod)?.api || '';

/** Kód skladu položky offline fronty (položky z verzí do 0.4.5 kód nemají – patří CS2). */
export const skladPolozky = (p) => p?.sklad || PUVODNI_SKLAD;

export function ulozSklad(kod) {
  pisSurove(KLIC_SKLADU, JSON.stringify(kod));
}

/**
 * Start aplikace: převede uložená data z verze do 0.4.5 (bez skladu = CS2) a zapamatuje si jediný sklad, aby po
 * přidání dalšího skladu do config.js zařízení nemuselo vybírat znovu. Vrátí true, když převáděl.
 */
export function pripravUlozeni() {
  if (skladPodleKodu(cti(KLIC_SKLADU))) return false;
  const stare = KLICE_PO_SKLADECH.filter((k) => ctiSurove('cs.' + k) !== null);
  if (stare.length) {
    const kod = (skladPodleKodu(PUVODNI_SKLAD) || SKLADY[0]).kod;
    stare.forEach((k) => {
      if (ctiSurove(`cs.${kod}.${k}`) === null) pisSurove(`cs.${kod}.${k}`, ctiSurove('cs.' + k));
      pisSurove('cs.' + k, null);
    });
    ulozSklad(kod);
    zalogujZmenuSkladu(`převod dat z verze 0.4 → sklad ${kod} (${stare.join(', ')})`);
    return true;
  }
  if (SKLADY.length === 1) ulozSklad(SKLADY[0].kod);
  return false;
}

/**
 * Odkaz …/?sklad=<kod>: vrátí {kod, sklad} (sklad null = neznámý kód), nebo null bez parametru.
 * Parametr z adresy odstraní, aby se při obnovení stránky ani v záložce nepoužil znovu.
 */
export function skladZOdkazu() {
  let url;
  try {
    url = new URL(location.href);
  } catch {
    return null;
  }
  if (!url.searchParams.has('sklad')) return null;
  const kod = url.searchParams.get('sklad') || '';
  url.searchParams.delete('sklad');
  try {
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch { /* adresa zůstane – nevadí */ }
  return { kod, sklad: skladPodleKodu(kod) };
}

/* ---------- Podniky a moduly skladu (ze serveru) ---------- */

/** Uložené {podniky, moduly} aktuálního skladu, nebo null (ještě nepřihlášen / starší server). */
export const infoSkladu = (kod = kodSkladu()) => (kod ? cti(klicSkladu('info', kod)) : null);

/**
 * Uloží podniky a moduly z odpovědi serveru (login, ja, data.zaklad). Starší server je neposílá – pak se nic nemění.
 * Vrátí true, když se něco změnilo (obrazovku je pak dobré překreslit).
 */
export function ulozInfoSkladu(odpoved, kod = kodSkladu()) {
  if (!odpoved || !kod) return false;
  const puvodni = infoSkladu(kod) || {};
  const nove = { ...puvodni };
  if (Array.isArray(odpoved.podniky) && odpoved.podniky.length) nove.podniky = odpoved.podniky;
  if (Array.isArray(odpoved.moduly)) nove.moduly = odpoved.moduly;
  if (JSON.stringify(nove) === JSON.stringify(puvodni)) return false;
  pisSurove(klicSkladu('info', kod), JSON.stringify(nove));
  return true;
}

/** Je modul ve skladu zapnutý? Bez informace ze serveru (starší server) ano – rozhoduje stejně server. */
export function modulZapnut(modul) {
  const moduly = infoSkladu()?.moduly;
  return Array.isArray(moduly) ? moduly.includes(modul) : true;
}

/**
 * Data skladu v localStorage při změně skladu: přihlášení, registrace zařízení a cache se smažou; poslední jméno,
 * seznam uživatelů a zvolený podnik zůstanou (při návratu do skladu se hodí).
 */
export function smazDataSkladu(kod) {
  ['relace', 'zarizeni', 'dnesZapocteno', 'ukoly'].forEach((k) => pisSurove(`cs.${kod}.${k}`, null));
}

/* ---------- Log změn skladu (diagnostika) ---------- */

export function zalogujZmenuSkladu(text) {
  const log = cti(KLIC_LOGU);
  const novy = (Array.isArray(log) ? log : []).concat({ cas: new Date().toISOString(), text }).slice(-MAX_LOGU);
  pisSurove(KLIC_LOGU, JSON.stringify(novy));
}

export function logZmenSkladu() {
  const log = cti(KLIC_LOGU);
  return Array.isArray(log) ? log : [];
}
