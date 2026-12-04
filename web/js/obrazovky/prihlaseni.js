// Přihlášení: 1) výběr jména ze seznamu, 2) PIN na klávesnici. Poslední uživatel se pamatuje.
// Uživatel bez PINu (nový nebo po resetu) si místo zadání PINu PIN nastaví: nový PIN 2× → uloží se → přihlášen.
// Seznam jmen (i s tím, kdo má PIN) se pamatuje v zařízení – ukáže se hned a na pozadí se obnoví.
import { volej } from '../api.js';
import { chybaNovehoPinu } from '../pin.js';
import { aktualniSklad, viceSkladu } from '../sklad.js';
import { posledniJmeno, ulozenySeznamUzivatelu, ulozPosledniJmeno, ulozRelaci, ulozSeznamUzivatelu } from '../uloziste.js';
import { esc, hlavicka, prejdi } from '../ui.js';
import { HASH_VYBERU } from './vyber-skladu.js';

const KLAVESY = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'];
const PROBOUZENI_MS = 2500; // po této době čekání na server hláška „server se probouzí“

let koren = null;
let stav = {};

/** Položka seznamu: {jmeno, pin_nastaven} (starší server vrací jen jména – pin_nastaven pak neznámé). */
const polozka = (u) => (typeof u === 'string' ? { jmeno: u, pin_nastaven: undefined } : u);
const najdi = (jmeno) => stav.jmena?.find((u) => u.jmeno === jmeno);

export function zobrazPrihlaseni(el) {
  koren = el;
  const ulozene = ulozenySeznamUzivatelu();
  stav = {
    jmena: Array.isArray(ulozene) ? ulozene.map(polozka) : null, chybaSeznamu: null, vybrane: posledniJmeno(),
    pin: '', zprava: '', chybaPinu: false, overuji: false,
    // rezim: 'nacitam' (zjišťuje se, jestli má PIN) | 'pin' (přihlášení) | 'nastav' (nastavení nového PINu)
    rezim: 'nacitam', prvniPin: ''
  };
  if (stav.vybrane) zjistiPin();
  vykresli();
  nactiJmena();
}

/** Seznam ze serveru (na pozadí) – uloží se do zařízení; obrazovka se překreslí, jen když se něco změnilo. */
async function nactiJmena() {
  stav.chybaSeznamu = null;
  const predtim = JSON.stringify(stav.jmena);
  try {
    const seznam = (await volej('uzivatele.seznam', { podrobne: true }, { token: '' })).map(polozka);
    ulozSeznamUzivatelu(seznam);
    stav.jmena = seznam;
    // Zapamatovaný uživatel mezitím zmizel ze seznamu → zpět na výběr jména.
    if (stav.vybrane && !najdi(stav.vybrane)) stav.vybrane = null;
    else if (stav.vybrane && !stav.overuji && !stav.pin && !stav.prvniPin) zjistiPin({ prekreslit: false });
  } catch (e) {
    // Neregistrované zařízení: aplikace už ukazuje registraci (app.js) – přihlášení se nesmí překreslit přes ni.
    if (e.kod === 'ZARIZENI') {
      koren = null;
      return;
    }
    // S uloženým seznamem se dá pokračovat – přihlášení samo řekne, co je se serverem. Zablokované zařízení
    // (limit chybných PINů) ukáže hlášku hned.
    if (!stav.jmena || e.kod === 'ZARIZENI_BLOKOVANO') stav.chybaSeznamu = e.message;
  }
  if (koren && !stav.overuji && (JSON.stringify(stav.jmena) !== predtim || stav.chybaSeznamu || !stav.vybrane)) vykresli();
}

/**
 * Má vybraný uživatel PIN? Ze seznamu (bez dalšího volání); u staršího serveru / neznámého jména login.info.
 * Bez signálu se ukáže zadání PINu (přihlášení stejně potřebuje server).
 */
async function zjistiPin({ prekreslit = true } = {}) {
  const jmeno = stav.vybrane;
  const znamy = najdi(jmeno);
  if (typeof znamy?.pin_nastaven === 'boolean') {
    stav.rezim = znamy.pin_nastaven ? 'pin' : 'nastav';
    if (koren && prekreslit) vykresli();
    return;
  }
  stav.rezim = 'nacitam';
  try {
    const info = await volej('login.info', { jmeno }, { token: '' });
    if (stav.vybrane !== jmeno) return;
    stav.rezim = info.pin_nastaven ? 'pin' : 'nastav';
  } catch (e) {
    if (e.kod === 'ZARIZENI') {
      koren = null; // aplikace ukazuje registraci zařízení
      return;
    }
    if (stav.vybrane !== jmeno) return;
    stav.rezim = 'pin';
  }
  if (koren) vykresli();
}

function vyber(jmeno) {
  stav.vybrane = jmeno;
  stav.pin = '';
  stav.prvniPin = '';
  stav.zprava = '';
  stav.chybaPinu = false;
  vykresli();
  if (jmeno) zjistiPin();
}

function vykresli() {
  const sklad = aktualniSklad();
  // Změnit sklad jen na přihlašovací obrazovce a jen když je skladů víc (změna = odhlášení, viz vyber-skladu.js).
  const zmenaSkladu = viceSkladu() && !stav.overuji
    ? `<p class="hint pata-skladu">Sklad <b>${esc(sklad?.nazev)}</b> · <button class="odkaz" data-zmenit-sklad>Změnit sklad</button></p>` : '';
  koren.innerHTML = hlavicka('Aplikace CS – přihlášení', { podtitul: sklad ? `Sklad ${sklad.nazev}` : '' })
    + `<main class="ph-body">${stav.vybrane ? krokPin() : krokJmeno()}${zmenaSkladu}</main>`;

  koren.querySelector('[data-zmenit-sklad]')?.addEventListener('click', () => prejdi(HASH_VYBERU));
  koren.querySelectorAll('[data-jmeno]').forEach((b) => b.addEventListener('click', () => vyber(b.dataset.jmeno)));
  koren.querySelector('[data-znovu]')?.addEventListener('click', () => {
    stav.jmena = null;
    vykresli();
    nactiJmena();
  });
  koren.querySelector('[data-zmenit]')?.addEventListener('click', () => vyber(null));
  koren.querySelectorAll('[data-klavesa]').forEach((b) => b.addEventListener('click', () => klavesa(b.dataset.klavesa)));
  aktualizujPin();
}

function krokJmeno() {
  let obsah;
  if (stav.chybaSeznamu) {
    obsah = `<div class="chyba">${esc(stav.chybaSeznamu)}</div>
      <button class="btn block" data-znovu>Zkusit znovu</button>`;
  } else if (!stav.jmena) {
    obsah = '<p class="hint">Načítám seznam uživatelů…</p>';
  } else if (!stav.jmena.length) {
    obsah = '<p class="hint">Zatím tu nejsou žádní uživatelé. Správce je založí v tabulce (menu Aplikace CS).</p>';
  } else {
    obsah = `<div class="users">${stav.jmena.map((u) => `<button data-jmeno="${esc(u.jmeno)}">${esc(u.jmeno)}</button>`).join('')}</div>`;
  }
  return `<div class="h">Kdo jsi?</div>${obsah}`;
}

function krokPin() {
  const kdo = `<div class="kdo"><b>${esc(stav.vybrane)}</b><button class="odkaz" data-zmenit>Nejsem to já</button></div>`;
  if (stav.rezim === 'nacitam') return kdo + '<p class="hint">Načítám…</p>';
  const nastav = stav.rezim === 'nastav';
  const nadpis = !nastav ? 'Zadej PIN' : stav.prvniPin ? 'Zadej nový PIN ještě jednou' : 'Nastav si PIN';
  const pomoc = !nastav ? 'Přihlášení platí do konce dne.'
    : 'Ještě nemáš PIN. Vymysli si 4 číslice, které si zapamatuješ – ne 1111 ani 1234. Nikomu je neříkej.';
  return `${kdo}
    <div class="h">${nadpis}</div>
    <div class="dots"></div>
    <div class="stav-pin"></div>
    <div class="pinpad">${KLAVESY.map((k) => `<button data-klavesa="${k}" aria-label="${k === '⌫' ? 'Smazat' : k}">${k}</button>`).join('')}</div>
    <p class="hint">${pomoc}</p>`;
}

/** Překreslí jen tečky, zprávu a stav klávesnice (bez ztráty pozice). */
function aktualizujPin() {
  const tecky = koren?.querySelector('.dots');
  if (!tecky) return;
  tecky.innerHTML = [0, 1, 2, 3].map((i) => `<span class="${i < stav.pin.length ? 'f' : ''}"></span>`).join('');
  const zprava = koren.querySelector('.stav-pin');
  zprava.textContent = stav.zprava;
  zprava.className = 'stav-pin' + (stav.zprava ? (stav.chybaPinu ? ' chyba' : ' hint') : '');
  koren.querySelectorAll('[data-klavesa]').forEach((b) => { b.disabled = stav.overuji; });
}

function klavesa(k) {
  if (stav.overuji || stav.rezim === 'nacitam') return;
  if (k === '⌫') {
    stav.pin = stav.pin.slice(0, -1);
  } else if (k === 'OK') {
    if (stav.pin.length === 4) hotovyPin();
    return;
  } else if (stav.pin.length < 4) {
    stav.pin += k;
    stav.zprava = '';
    stav.chybaPinu = false;
  }
  aktualizujPin();
  if (stav.pin.length === 4) hotovyPin();
}

function hotovyPin() {
  if (stav.rezim === 'pin') prihlas();
  else nastavPin();
}

/** Nastavení PINu: 1. zadání se zkontroluje (ne triviální), 2. zadání musí souhlasit → uložit a přihlásit. */
function nastavPin() {
  if (!stav.prvniPin) {
    const chyba = chybaNovehoPinu(stav.pin);
    if (chyba) {
      stav.pin = '';
      stav.zprava = chyba;
      stav.chybaPinu = true;
      aktualizujPin();
      return;
    }
    stav.prvniPin = stav.pin;
    stav.pin = '';
    stav.zprava = '';
    vykresli();
    return;
  }
  if (stav.pin !== stav.prvniPin) {
    stav.pin = '';
    stav.prvniPin = '';
    stav.zprava = 'PINy se neshodují – vymysli PIN a zadej ho znovu.';
    stav.chybaPinu = true;
    vykresli();
    return;
  }
  odesli('pin.nastav', { jmeno: stav.vybrane, pin: stav.pin, registrovat_zarizeni: true });
}

// registrovat_zarizeni: při přechodu (vyžadování vypnuté) server nezaregistrované zařízení zaregistruje sám
// a vrátí token – api.js ho uloží.
async function prihlas() {
  await odesli('login', { jmeno: stav.vybrane, pin: stav.pin, registrovat_zarizeni: true });
}

/** Login / nastavení PINu → uložit přihlášení a na rozcestník. Chybu ukáže pod tečkami. */
async function odesli(akce, data) {
  stav.overuji = true;
  stav.zprava = akce === 'login' ? 'Přihlašuji…' : 'Ukládám PIN…';
  stav.chybaPinu = false;
  aktualizujPin();
  // Apps Script po nečinnosti startuje i několik sekund (a login se při výpadku jednou sám zopakuje).
  const probouzeni = setTimeout(() => {
    if (!stav.overuji) return;
    stav.zprava = (akce === 'login' ? 'Přihlašuji…' : 'Ukládám PIN…') + ' (server se probouzí)';
    aktualizujPin();
  }, PROBOUZENI_MS);
  try {
    const r = await volej(akce, data, { token: '' });
    ulozRelaci({ ...r, prihlaseno: new Date().toISOString() });
    ulozPosledniJmeno(r.jmeno);
    if (akce === 'pin.nastav') zapamatujPin(r.jmeno, true);
    koren = null;
    prejdi('#/');
    return;
  } catch (e) {
    if (e.kod === 'ZARIZENI') {
      // Aplikace přepnula na registraci zařízení – nepřekreslovat přes ni.
      clearTimeout(probouzeni);
      stav.overuji = false;
      stav.pin = '';
      koren = null;
      return;
    }
    stav.pin = '';
    stav.zprava = e.message;
    stav.chybaPinu = true;
    stav.overuji = false;
    // PIN mezitím někdo resetoval / nastavil → přepnout režim (a opravit uložený seznam).
    if (e.kod === 'BEZ_PINU' || e.kod === 'PIN_NASTAVEN') {
      zapamatujPin(stav.vybrane, e.kod === 'PIN_NASTAVEN');
      stav.rezim = e.kod === 'BEZ_PINU' ? 'nastav' : 'pin';
      stav.prvniPin = '';
      vykresli();
      return;
    }
    if (akce === 'pin.nastav') stav.prvniPin = '';
  } finally {
    clearTimeout(probouzeni);
  }
  vykresli();
}

/** Opraví v uloženém seznamu, jestli má uživatel PIN (po nastavení PINu nebo když server řekne opak). */
function zapamatujPin(jmeno, pinNastaven) {
  const u = najdi(jmeno);
  if (!u) return;
  u.pin_nastaven = pinNastaven;
  ulozSeznamUzivatelu(stav.jmena);
}

// Fyzická klávesnice (čtečka Urovo má číselnou klávesnici).
window.addEventListener('keydown', (e) => {
  if (!koren?.querySelector('.pinpad')) return;
  if (/^\d$/.test(e.key)) klavesa(e.key);
  else if (e.key === 'Backspace') klavesa('⌫');
  else if (e.key === 'Enter') klavesa('OK');
  else return;
  e.preventDefault();
});
