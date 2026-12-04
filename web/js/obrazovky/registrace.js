// Registrace zařízení (etapa 7): když server odpoví ZARIZENI (zařízení není zaregistrované nebo je vyřazené),
// aplikace místo přihlášení ukáže pole na registrační kód. Kód vygeneruje vedoucí / manažer ve Správě → Zařízení
// (6 znaků, platí 15 minut a jen jednou). Server vydá token zařízení, uloží se po skladech (uloziste.js).
// Offline fronta se nemaže – po registraci se odešle. Běžné textové pole (žádné skenovací triky, CLAUDE.md).
import { volej } from '../api.js';
import { odesliFrontu } from '../fronta.js';
import { aktualniSklad, viceSkladu } from '../sklad.js';
import { esc, hlavicka, napojHlavicku, prejdi, toast } from '../ui.js';
import { HASH_VYBERU } from './vyber-skladu.js';

let stav = { zprava: '', chyba: false, odesila: false, kod: '' };

/** `duvod` = hláška serveru – zvlášť se ukáže jen u vyřazeného zařízení (neregistrované vysvětluje text obrazovky). */
export function zobrazRegistraci(koren, { duvod = '', hotovo } = {}) {
  const sklad = aktualniSklad();
  const vykresli = () => {
    koren.innerHTML = hlavicka('Registrace zařízení', { podtitul: sklad ? `Sklad ${sklad.nazev}` : '' }) + `<main class="ph-body">
      ${/vyřazen/i.test(duvod) ? `<div class="upozorneni">${esc(duvod)}</div>` : ''}
      <p>Toto zařízení zatím není zaregistrované. Požádej vedoucího nebo manažera o <b>registrační kód</b>
        (v Řízení → Správa → Zařízení → Nový registrační kód) a zadej ho sem.</p>
      <div class="field"><label for="rKod">Registrační kód (6 znaků)</label>
        <input id="rKod" class="big registrace-kod" maxlength="9" autocomplete="off" autocapitalize="characters"
          spellcheck="false" enterkeyhint="go" placeholder="K7P2XM" value="${esc(stav.kod)}"></div>
      <div class="stav-pin ${stav.chyba ? 'chyba' : 'hint'}">${esc(stav.zprava)}</div>
      <button class="btn block" data-registrovat${stav.odesila ? ' disabled' : ''}>${stav.odesila ? 'Registruji…' : 'Zaregistrovat zařízení'}</button>
      <p class="hint mt">Kód platí 15 minut a jen jednou. Neodeslané změny v zařízení zůstanou a odešlou se po registraci.</p>
      ${viceSkladu() ? `<p class="hint">Jiný sklad? <button class="odkaz" data-sklad>Změnit sklad</button></p>` : ''}
    </main>`;
    napojHlavicku(koren);
    const pole = koren.querySelector('#rKod');
    pole.addEventListener('input', () => { stav.kod = pole.value; });
    pole.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      registruj();
    });
    koren.querySelector('[data-registrovat]').addEventListener('click', registruj);
    koren.querySelector('[data-sklad]')?.addEventListener('click', () => prejdi(HASH_VYBERU));
  };

  async function registruj() {
    const kod = stav.kod.toUpperCase().replace(/[\s-]/g, '');
    if (kod.length !== 6) {
      stav = { ...stav, zprava: 'Kód má 6 znaků (písmena a číslice).', chyba: true };
      vykresli();
      return;
    }
    stav = { ...stav, zprava: '', chyba: false, odesila: true };
    vykresli();
    try {
      // Token zařízení uloží api.js k aktuálnímu skladu.
      const v = await volej('zarizeni.registruj', { kod }, { token: '', opakovat: false });
      stav = { zprava: '', chyba: false, odesila: false, kod: '' };
      toast(`Zařízení „${v.zarizeni.nazev}“ je zaregistrované.`);
      odesliFrontu({ hned: true });
      hotovo?.();
    } catch (e) {
      stav = { ...stav, zprava: e.message, chyba: true, odesila: false };
      vykresli();
    }
  }

  vykresli();
}
