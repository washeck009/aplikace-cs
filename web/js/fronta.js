// Offline fronta: fotky a dávky z kontroly lokací se uloží do IndexedDB a odesílají na pozadí.
// Při výpadku signálu se opakují; ikona v hlavičce ukazuje počet neodeslaných (událost cs:fronta).
import { jeBezSite, volej } from './api.js';
import { frontaPridej, frontaSmaz, frontaSmazVice, frontaUloz, frontaVse, nactiZaklad, ulozZaklad } from './db.js';
import { polozkaPodleKodu } from './expirace.js';
import { kodSkladu, skladPolozky } from './sklad.js';
import { relace } from './uloziste.js';
import { aplikujDavku } from './zaznamy.js';

// Chyby, které se samy spraví (signál, přetížený server, zařízení se znovu zaregistruje) – zkouší se znovu s rostoucí
// prodlevou. Ostatní (např. neplatná data) zůstanou ve frontě s chybou, dokud je uživatel nezahodí.
const OPAKOVAT = ['SIT', 'CAS', 'HTTP', 'SERVER', 'ZANEPRAZDNENO', 'KONFIGURACE', 'ZARIZENI'];
// Po těchto chybách nemá smysl zkoušet další položky (žádná by neprošla).
const ZASTAVIT = ['KONFIGURACE', 'ZARIZENI'];
const MAX_PRODLEVA = 15 * 60 * 1000;

let bezi = false;
let znovu = false;
let casovac = null;
let pocet = 0;

/** Počet položek aktuálního skladu ve frontě (poslední známý). */
export const pocetVeFronte = () => pocet;

/** Položky fronty aktuálního skladu (promítání do zobrazení, počty, odhlášení). */
async function frontaVseSkladu() {
  const sklad = kodSkladu();
  return (await frontaVse()).filter((p) => skladPolozky(p) === sklad);
}

/** Neodeslané položky skladu (výchozí aktuální) – změna skladu je s nimi zakázaná. */
export async function neodeslaneSkladu(sklad = kodSkladu()) {
  return (await frontaVse()).filter((p) => skladPolozky(p) === sklad);
}

/** Zahodí všechny neodeslané položky skladu (jen po dvojím potvrzení při změně skladu). Vrátí jejich počet. */
export async function zahodNeodeslaneSkladu(sklad) {
  const polozky = await neodeslaneSkladu(sklad);
  if (polozky.length) await frontaSmazVice(polozky.map((p) => p.id));
  await oznam();
  return polozky.length;
}

/**
 * Přidá položky do fronty a hned je zkusí odeslat.
 * Položka: {typ: 'foto' | 'davka', data}. Fotky musí být před dávkou, která je používá (foto_id).
 */
export async function pridejDoFronty(polozky) {
  const r = relace();
  const ted = new Date().toISOString();
  await frontaPridej(polozky.map((p) => ({
    ...p, sklad: kodSkladu(), autor: r?.jmeno || '', token: r?.token || '', vytvoreno: ted, pokusy: 0
  })));
  await oznam();
  odesliFrontu();
}

export const obsahFronty = () => frontaVse();

/** Neodeslané dávky – promítají se do zobrazení lokace a počtů, dokud je server nemá. */
export async function cekajiciDavky() {
  return (await frontaVseSkladu()).filter((p) => p.typ === 'davka');
}

/**
 * Záznamy „Na lokaci“ podniku z dat v zařízení s promítnutými neodeslanými dávkami a změnami stavu
 * (Blíží se expirace, počty na Domů).
 */
export async function zaznamySFrontou(zaklad) {
  let zaznamy = zaklad?.zaznamy || [];
  for (const p of await frontaVseSkladu()) {
    if (p.data.podnik !== zaklad.podnik) continue;
    if (p.typ === 'davka') zaznamy = aplikujDavku(zaznamy, p.data, p.autor);
    else if (p.typ === 'stav') zaznamy = zaznamy.filter((z) => z.id !== p.data.id);
  }
  return zaznamy;
}

export async function zahodZFronty(id) {
  const vse = await frontaVse();
  const p = vse.find((x) => x.id === id);
  await frontaSmaz(id);
  if (p?.typ === 'foto') await doplnFotku(p.data.id_fotky, '', skladPolozky(p));
  await oznam();
}

/** Odešle, co jde. `hned` = nečekat na prodlevu po chybě (tlačítko, návrat signálu). */
export async function odesliFrontu({ hned = false } = {}) {
  if (bezi) {
    znovu = znovu || hned;
    return;
  }
  bezi = true;
  clearTimeout(casovac);
  try {
    if (hned) {
      const vse = await frontaVse();
      await frontaUloz(vse.filter((p) => !p.trvalaChyba).map((p) => ({ ...p, dalsiPokus: 0 })));
    }
    for (;;) {
      const p = dalsiKOdeslani(await frontaVse());
      if (!p || !(await odesli(p))) break;
    }
  } catch {
    // Chyba IndexedDB – zkusí se při dalším plánovaném běhu.
  } finally {
    bezi = false;
    await oznam();
    if (znovu) {
      znovu = false;
      odesliFrontu();
    } else {
      naplanuj();
    }
  }
}

/** Autor položky je teď přihlášený ve skladu položky na tomto zařízení? */
function autorPrihlasen(p) {
  const r = relace();
  return !!r && r.jmeno === p.autor && skladPolozky(p) === kodSkladu();
}

function dalsiKOdeslani(vse) {
  const ted = Date.now();
  const cekajiciFotky = new Set(vse.filter((p) => p.typ === 'foto' && !p.trvalaChyba)
    .map((p) => skladPolozky(p) + '|' + p.data.id_fotky));
  return vse.find((p) => !p.trvalaChyba
    && (p.dalsiPokus || 0) <= ted
    && (!p.cekaNaPrihlaseni || autorPrihlasen(p))
    && !(p.typ === 'davka' && p.data.radky.some((r) => r.foto_id && cekajiciFotky.has(skladPolozky(p) + '|' + r.foto_id))));
}

/**
 * Odešle jednu položku – vždy na API jejího skladu (i když se mezitím sklad zařízení změnil).
 * Vrátí false, když nemá smysl pokračovat dalšími (není signál).
 */
async function odesli(p) {
  const sklad = skladPolozky(p);
  // Dávku podepisuje autor: jeho aktuální přihlášení ve skladu položky, jinak token z doby vzniku.
  const token = autorPrihlasen(p) ? relace().token : p.token;
  try {
    if (p.typ === 'foto') {
      const { url } = await volej('foto.nahraj', p.data, { token, timeout: 90000, sklad });
      await doplnFotku(p.data.id_fotky, url, sklad);
      await frontaSmaz(p.id);
    } else if (p.typ === 'stav') {
      // Vydáno / Zlikvidováno z obrazovky Blíží se expirace.
      await volej('zaznam.stav', p.data, { token, timeout: 60000, sklad });
      await frontaSmaz(p.id);
      await promitniDoCache(p);
    } else {
      const vysledek = await volej('lokace.dokonci', p.data, { token, timeout: 60000, sklad });
      await frontaSmaz(p.id);
      await promitniDoCache(p);
      window.dispatchEvent(new CustomEvent('cs:davka-odeslana', { detail: { davka: p.data, autor: p.autor, vysledek } }));
    }
    return true;
  } catch (e) {
    if (e.kod === 'TOKEN') {
      // Přihlášení autora vypršelo – položka počká, až se autor na tomto zařízení znovu přihlásí.
      await frontaUloz([{ ...p, cekaNaPrihlaseni: true, chyba: 'Čeká na přihlášení: ' + p.autor }]);
      return true;
    }
    if (OPAKOVAT.includes(e.kod)) {
      const pokusy = (p.pokusy || 0) + 1;
      await frontaUloz([{
        ...p, pokusy, cekaNaPrihlaseni: false, chyba: e.message,
        dalsiPokus: Date.now() + Math.min(MAX_PRODLEVA, 15000 * 2 ** (pokusy - 1))
      }]);
      // Bez spojení nemá smysl zkoušet další položky; po chybě serveru ano.
      return !jeBezSite(e) && !ZASTAVIT.includes(e.kod);
    }
    await frontaUloz([{ ...p, trvalaChyba: true, cekaNaPrihlaseni: false, chyba: e.message }]);
    // Fotka, která nejde nahrát, nesmí zablokovat dávku – ta odejde bez ní.
    if (p.typ === 'foto') await doplnFotku(p.data.id_fotky, '', sklad);
    return true;
  }
}

/** Do dávek skladu, které čekají na fotku, doplní její adresu (nebo odkaz na fotku zruší). */
async function doplnFotku(idFotky, url, sklad) {
  const davky = (await frontaVse()).filter((p) => p.typ === 'davka' && skladPolozky(p) === sklad
    && p.data.radky.some((r) => r.foto_id === idFotky));
  if (!davky.length) return;
  await frontaUloz(davky.map((p) => ({
    ...p,
    data: {
      ...p.data,
      radky: p.data.radky.map((r) => {
        if (r.foto_id !== idFotky) return r;
        const { foto_id: _, ...zbytek } = r;
        return url ? { ...zbytek, foto_url: url } : zbytek;
      })
    }
  })));
}

/** Odeslanou dávku / změnu stavu promítne do uložených dat podniku jejího skladu (stav bez signálu). */
async function promitniDoCache(p) {
  const zaklad = await nactiZaklad(p.data.podnik, skladPolozky(p));
  if (!zaklad?.zaznamy) return;
  if (p.typ === 'stav') {
    zaklad.zaznamy = zaklad.zaznamy.filter((z) => z.id !== p.data.id);
    await ulozZaklad(zaklad);
    return;
  }
  const kod = p.data.lokace.toUpperCase();
  if (!zaklad.lokace.some((l) => l.kod.toUpperCase() === kod)) {
    zaklad.lokace.push({ kod: p.data.lokace, k_overeni: true });
  }
  p.data.radky.filter((r) => r.akce === 'nový' && r.k_doplneni).forEach((r) => {
    if (!polozkaPodleKodu(zaklad, r.ean)) {
      zaklad.polozky.push({ ean: r.ean, cislo_polozky: r.cislo_polozky, nazev: '', k_doplneni: true });
    }
  });
  zaklad.zaznamy = aplikujDavku(zaklad.zaznamy, p.data, p.autor);
  await ulozZaklad(zaklad);
}

/** Ikona fronty: jen položky aktuálního skladu (položky jiného skladu ukáže dialog fronty s popiskem skladu). */
async function oznam() {
  const vse = await frontaVseSkladu();
  pocet = vse.length;
  window.dispatchEvent(new CustomEvent('cs:fronta', {
    detail: { pocet, chyby: vse.filter((p) => p.trvalaChyba).length }
  }));
}

function naplanuj() {
  frontaVse().then((vse) => {
    const cekajici = vse.filter((p) => !p.trvalaChyba);
    if (!cekajici.length) return;
    const nejdriv = Math.min(...cekajici.map((p) => p.dalsiPokus || 0));
    clearTimeout(casovac);
    casovac = setTimeout(() => odesliFrontu(), Math.min(60000, Math.max(5000, nejdriv - Date.now())));
  });
}

window.addEventListener('online', () => odesliFrontu({ hned: true }));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') odesliFrontu();
});
oznam();
