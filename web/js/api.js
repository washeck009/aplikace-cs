// Klient API Apps Scriptu: POST text/plain (bez CORS preflightu), tělo {action, token, data}.
// Každý sklad má vlastní Apps Script – volání jde na API aktuálního skladu, položky offline fronty na API svého skladu.
// Čtecí volání a přihlášení se při výpadku sítě / vypršení času jednou zopakují (Apps Script se po nečinnosti
// probouzí i několik sekund). Doba každého volání jde do diagnostiky (událost cs:api).
import { apiSkladu, kodSkladu, ulozInfoSkladu } from './sklad.js';
import { relace, smazRelaci, tokenZarizeni, ulozTokenZarizeni } from './uloziste.js';

export class ChybaApi extends Error {
  constructor(zprava, kod) {
    super(zprava);
    this.kod = kod;
  }
}

// Akce, které nic nemění (nebo je opakování bezpečné – přihlášení jen vydá další token): při chybě sítě se jednou
// zopakují. Zápisy (dávky, fotky, Vydáno…) opakuje offline fronta sama a server je idempotentní.
const BEZPECNE_OPAKOVAT = new Set(['ping', 'uzivatele.seznam', 'login', 'login.info', 'ja', 'data.zaklad', 'lokace.nacti',
  'kontroly.dnes', 'ukoly.moje', 'ukoly.seznam', 'prehled.data', 'zaznamy.seznam', 'kontroly.log', 'import.info',
  'sprava.uzivatele', 'sprava.nastaveni', 'sprava.polozky', 'opravneni.nacti', 'zarizeni.seznam']);
const PRODLEVA_PRED_OPAKOVANIM_MS = 1000;
// Odpovědi s podniky a moduly skladu (server od 0.5.0) – uloží se k jeho skladu.
const AKCE_S_INFO_SKLADU = new Set(['login', 'pin.nastav', 'ucet.pin', 'ja', 'data.zaklad']);
// Odpovědi s tokenem zařízení (registrace kódem, automatická registrace při přechodu) – uloží se k jeho skladu.
const AKCE_S_TOKENEM_ZARIZENI = new Set(['zarizeni.registruj', 'login', 'pin.nastav']);

/** Chyba spojení (bez sítě nebo vypršel čas) – data se dají ukázat ze zařízení. */
export const jeBezSite = (e) => e?.kod === 'SIT' || e?.kod === 'CAS';

/** Doba volání do diagnostiky (5× verze). */
const zmer = (action, ms, vysledek, pokus) =>
  window.dispatchEvent(new CustomEvent('cs:api', { detail: { akce: action, ms: Math.round(ms), vysledek, pokus } }));

/** Jeden pokus o volání – vrátí odpověď serveru {ok, data | error, kod}, nebo vyhodí ChybaApi (síť, čas, HTTP). */
async function pokus(url, action, data, tok, zarizeni, timeout) {
  if (navigator.onLine === false) {
    throw new ChybaApi('Zařízení je bez připojení (offline) – zkontroluj Wi-Fi nebo mobilní data.', 'SIT');
  }
  const prerus = new AbortController();
  const casovac = setTimeout(() => prerus.abort(), timeout);
  let r;
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      // zarizeni = token zařízení (od 0.6.0); starší server pole ignoruje.
      body: JSON.stringify({ action, token: tok, zarizeni, data }),
      signal: prerus.signal
    });
  } catch (e) {
    throw e.name === 'AbortError'
      ? new ChybaApi(`Server neodpověděl do ${Math.round(timeout / 1000)} s (vypršel čas) – mohl se probouzet, zkus to znovu.`, 'CAS')
      : new ChybaApi('Bez spojení se serverem – zkontroluj signál.', 'SIT');
  } finally {
    clearTimeout(casovac);
  }
  if (!r.ok) {
    throw new ChybaApi(r.status === 429 ? 'Server je zaneprázdněný (příliš mnoho požadavků) – zkus to za chvíli.'
      : `Server je dočasně nedostupný (HTTP ${r.status}) – zkus to za chvíli.`, r.status === 429 ? 'ZANEPRAZDNENO' : 'HTTP');
  }
  try {
    return JSON.parse(await r.text());
  } catch {
    throw new ChybaApi('Server vrátil neplatnou odpověď – zkontroluj nasazení Apps Scriptu.', 'SERVER');
  }
}

/**
 * Zavolá akci API a vrátí `data` z odpovědi, při chybě vyhodí ChybaApi.
 * Kód chyby: SIT (bez spojení), CAS (vypršel čas), HTTP (server dočasně nedostupný), ZANEPRAZDNENO (zámek / limit),
 * TOKEN (přihlášení vypršelo), PIN, ZAMCENO, ROLE, MODUL (modul je ve skladu vypnutý), KONFIGURACE, SERVER…
 * `opakovat` (výchozí podle BEZPECNE_OPAKOVAT): při SIT / CAS / HTTP jednou zopakovat.
 * `sklad` (výchozí aktuální): kód skladu, na jehož API volání jde (offline fronta posílá položky na jejich sklad).
 */
export async function volej(action, data = {}, {
  token, timeout = 25000, opakovat = BEZPECNE_OPAKOVAT.has(action), sklad = kodSkladu()
} = {}) {
  const url = apiSkladu(sklad);
  if (!url) {
    throw new ChybaApi(sklad ? `Sklad „${sklad}“ není v config.js (viz README).` : 'Není vybraný sklad.', 'KONFIGURACE');
  }
  const aktualni = sklad === kodSkladu();
  const tok = token !== undefined ? token : (aktualni ? relace()?.token || '' : '');
  const zarizeni = tokenZarizeni(sklad);

  let odp;
  for (let cislo = 1; ; cislo++) {
    const zacatek = performance.now();
    try {
      odp = await pokus(url, action, data, tok, zarizeni, timeout);
      zmer(action, performance.now() - zacatek, odp.ok ? 'OK' : odp.kod, cislo);
      break;
    } catch (e) {
      zmer(action, performance.now() - zacatek, e.kod, cislo);
      const lzeOpakovat = opakovat && cislo === 1 && ['SIT', 'CAS', 'HTTP'].includes(e.kod) && navigator.onLine !== false;
      if (!lzeOpakovat) throw e;
      await new Promise((hotovo) => setTimeout(hotovo, PRODLEVA_PRED_OPAKOVANIM_MS));
    }
  }

  if (!odp.ok) {
    // Odhlásit jen při neplatném tokenu aktuálního přihlášení (fronta posílá i starší tokeny).
    if (odp.kod === 'TOKEN' && tok && aktualni && tok === relace()?.token) {
      smazRelaci();
      window.dispatchEvent(new CustomEvent('cs:odhlaseno', { detail: odp.error }));
    }
    // Zařízení není zaregistrované (nebo je vyřazené) – aplikace ukáže registraci; fronta zůstává.
    if (odp.kod === 'ZARIZENI' && aktualni) {
      window.dispatchEvent(new CustomEvent('cs:zarizeni', { detail: odp.error }));
    }
    throw new ChybaApi(odp.error || 'Neznámá chyba.', odp.kod);
  }
  if (AKCE_S_INFO_SKLADU.has(action)) ulozInfoSkladu(odp.data, sklad);
  if (AKCE_S_TOKENEM_ZARIZENI.has(action) && odp.data?.zarizeni?.token) ulozTokenZarizeni(odp.data.zarizeni.token, sklad);
  return odp.data;
}

/** Probudí server aktuálního skladu (Apps Script po nečinnosti startuje i několik sekund) – na pozadí, bez chyb. */
export function probudServer() {
  if (!apiSkladu()) return;
  volej('ping', {}, { token: '', timeout: 30000, opakovat: false }).catch(() => {});
}
