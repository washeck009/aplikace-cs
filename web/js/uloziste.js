// Drobná data v localStorage: přihlášení, poslední uživatel na zařízení, zvolený podnik – vše po skladech
// (klíč cs.<kod skladu>.<název>, viz sklad.js). Bez zvoleného skladu se nic nečte ani neukládá.
import { podniky } from './podniky.js';
import { klicSkladu } from './sklad.js';

function cti(nazev, kod) {
  const klic = klicSkladu(nazev, kod);
  if (!klic) return null;
  try {
    return JSON.parse(localStorage.getItem(klic));
  } catch {
    return null;
  }
}

function pis(nazev, hodnota, kod) {
  const klic = klicSkladu(nazev, kod);
  if (!klic) return;
  try {
    if (hodnota === null || hodnota === undefined) localStorage.removeItem(klic);
    else localStorage.setItem(klic, JSON.stringify(hodnota));
  } catch {
    // Úložiště nedostupné (anonymní okno) – aplikace funguje dál, jen si nic nepamatuje.
  }
}

/** Platné přihlášení {token, jmeno, role, platnost, prihlaseno} ve skladu (výchozí aktuální), nebo null. */
export function relace(kod) {
  const r = cti('relace', kod);
  if (!r || !r.token) return null;
  if (new Date(r.platnost) <= new Date()) {
    pis('relace', null, kod);
    return null;
  }
  return r;
}

export const ulozRelaci = (r) => pis('relace', r);
export const smazRelaci = () => pis('relace', null);

/**
 * Token zařízení (etapa 7) – dostane ho zařízení při registraci kódem nebo automaticky při přechodu. Je po skladech
 * (každý sklad má vlastní registraci); změna skladu ho smaže (sklad.js smazDataSkladu).
 */
export const tokenZarizeni = (kod) => cti('zarizeni', kod) || '';
export const ulozTokenZarizeni = (token, kod) => pis('zarizeni', token, kod);
export const smazTokenZarizeni = (kod) => pis('zarizeni', null, kod);

export const posledniJmeno = () => cti('posledniJmeno');
export const ulozPosledniJmeno = (jmeno) => pis('posledniJmeno', jmeno);

/** Seznam uživatelů pro přihlášení [{jmeno, pin_nastaven}] z posledního načtení – ukáže se hned, obnoví na pozadí. */
export const ulozenySeznamUzivatelu = () => cti('uzivatele');
export const ulozSeznamUzivatelu = (seznam) => pis('uzivatele', seznam);

export function zvolenyPodnik() {
  const p = cti('podnik');
  const seznam = podniky();
  return seznam.some((x) => x.kod === p) ? p : seznam[0].kod;
}
export const ulozPodnik = (podnik) => pis('podnik', podnik);

// Poslední známý počet dnes započtených lokací (Domů ho ukáže i bez signálu).
const dnesKlic = (jmeno, podnik) => `${new Date().toDateString()}|${jmeno}|${podnik}`;

export function dnesZapocteno(jmeno, podnik) {
  const ulozene = cti('dnesZapocteno');
  return ulozene?.klic === dnesKlic(jmeno, podnik) ? ulozene.pocet : null;
}

export const ulozDnesZapocteno = (jmeno, podnik, pocet) =>
  pis('dnesZapocteno', { klic: dnesKlic(jmeno, podnik), pocet });

// Poslední stažené Moje úkoly (zobrazí se i bez signálu).
export function ulozeneUkoly(jmeno, podnik) {
  const u = cti('ukoly');
  return u?.klic === `${jmeno}|${podnik}` ? u : null;
}

export const ulozUkoly = (jmeno, podnik, ukoly, nacteno) =>
  pis('ukoly', { klic: `${jmeno}|${podnik}`, ukoly, nacteno });
