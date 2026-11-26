// Výběr skladu: první spuštění zařízení (víc skladů v config.js a sklad ještě není uložený), tlačítko „Změnit sklad“
// na přihlašovací obrazovce a odkaz …/?sklad=<kod>.
// Změna skladu = odhlášení a smazání cache starého skladu. Dokud jsou ve frontě neodeslané položky aktuálního skladu,
// změna nejde – výjimka jen přes dvojí potvrzení „Zahodit neodeslané a změnit sklad“ (zapíše se do diagnostiky).
import { volej } from '../api.js';
import { smazZakladySkladu } from '../db.js';
import { neodeslaneSkladu, odesliFrontu, zahodNeodeslaneSkladu } from '../fronta.js';
import {
  aktualniSklad, seznamSkladu, skladPodleKodu, smazDataSkladu, ulozSklad, zalogujZmenuSkladu
} from '../sklad.js';
import { dialog, esc, hlavicka, napojHlavicku, prejdi, toast } from '../ui.js';
import { relace } from '../uloziste.js';

export const HASH_VYBERU = '#/sklad';

export function zobrazVyberSkladu(koren) {
  const aktualni = aktualniSklad();
  koren.innerHTML = hlavicka('Aplikace CS – sklad', { zpet: aktualni ? '#/' : undefined }) + `<main class="ph-body">
    <div class="h">Ve kterém skladu pracuješ?</div>
    <div class="users">${seznamSkladu().map((s) => `<button data-sklad="${esc(s.kod)}">${esc(s.nazev)}${
      s.kod === aktualni?.kod ? ' ✔' : ''}</button>`).join('')}</div>
    <p class="hint">Volba se pamatuje v tomto zařízení.${aktualni
      ? ' Při změně skladu se odhlásíš a data aktuálního skladu se ze zařízení smažou.' : ''}</p>
  </main>`;
  napojHlavicku(koren);
  koren.querySelectorAll('[data-sklad]').forEach((b) => b.addEventListener('click', () => zmenSklad(b.dataset.sklad)));
}

const popisPolozky = (p) => `${p.typ}${p.data?.lokace ? ' ' + p.data.lokace : ''}${p.autor ? ' (' + p.autor + ')' : ''}`;

/**
 * Přepne zařízení do skladu `kod`. Vrátí false, když ke změně nedošlo (neodeslaná fronta, zrušeno);
 * po úspěšné změně se aplikace načte znovu (už v novém skladu).
 */
export async function zmenSklad(kod) {
  const novy = skladPodleKodu(kod);
  const stary = aktualniSklad();
  if (!novy) {
    toast(`Sklad „${kod}“ v aplikaci není.`);
    return false;
  }
  if (stary?.kod === novy.kod) {
    ulozSklad(novy.kod);
    prejdi('#/');
    return true;
  }

  if (stary) {
    const cekajici = await neodeslaneSkladu(stary.kod);
    if (cekajici.length) {
      const volba = await dialog({
        titulek: 'Sklad teď nejde změnit',
        text: `Ve frontě ${cekajici.length === 1 ? 'je 1 neodeslaná změna' : `je ${cekajici.length} neodeslaných změn`} skladu `
          + `${stary.nazev}. Nejdřív se připoj k síti a počkej, až se fronta odešle.`,
        tlacitka: [
          { text: 'Zpět', hodnota: null, trida: 'gry' },
          { text: 'Odeslat teď', hodnota: 'odeslat' },
          { text: 'Zahodit neodeslané a změnit sklad', hodnota: 'zahodit', trida: 'red' }
        ]
      });
      if (volba === 'odeslat') {
        toast('Odesílám…');
        odesliFrontu({ hned: true });
        return false;
      }
      if (volba !== 'zahodit') return false;
      const potvrzeni = await dialog({
        titulek: `Opravdu zahodit ${cekajici.length} neodeslaných změn?`,
        text: `Změny skladu ${stary.nazev} (kontroly lokací, fotky, Vydáno / Zlikvidováno) se do tabulky už nikdy `
          + 'nezapíšou. Nejde to vrátit.',
        tlacitka: [
          { text: 'Ne, nechat', hodnota: null, trida: 'gry' },
          { text: `Zahodit ${cekajici.length} a změnit sklad na ${novy.nazev}`, hodnota: 'ano', trida: 'red' }
        ]
      });
      if (potvrzeni !== 'ano') return false;
      const zahozeno = await zahodNeodeslaneSkladu(stary.kod);
      zalogujZmenuSkladu(`ZAHOZENO ${zahozeno} neodeslaných položek skladu ${stary.kod} před změnou na ${novy.kod}: `
        + cekajici.slice(0, 30).map(popisPolozky).join(', '));
    }
    // Odhlásit ve starém skladu (bez signálu nevadí – token na serveru vyprší o půlnoci).
    const r = relace();
    if (r) await volej('logout', {}, { token: r.token, sklad: stary.kod, opakovat: false, timeout: 5000 }).catch(() => {});
    smazDataSkladu(stary.kod);
    await smazZakladySkladu(stary.kod);
  }
  ulozSklad(novy.kod);
  zalogujZmenuSkladu(`sklad ${stary?.kod || '–'} → ${novy.kod}`);
  location.replace(location.pathname + location.search);
  return true;
}
