// Podniky skladu v pořadí přepínače (první = výchozí) a názvy rolí pro zobrazení.
// Podniky posílá server skladu při přihlášení (list Podniky v tabulce skladu – mění jen vlastník), viz sklad.js.
// barva = firemní barva podniku pro hlavičku a horní pruh v modulu Expirace (barvy pásem expirace jsou jinde
// a s podnikem se nemění). barvaText = barva písma na ní.
import { infoSkladu } from './sklad.js';

// Server do verze 0.4.5 podniky neposílá – to byl jen sklad CS2 (DEK + STA se současnými barvami).
const PODNIKY_STARSIHO_SERVERU = [
  { kod: 'DEK', nazev: 'Stavebniny DEK', barva: '#d6001c', barvaText: '#fff' },
  { kod: 'STA', nazev: 'Stachema', barva: '#005ca9', barvaText: '#fff' }
];

const BARVA = /^#[0-9a-fA-F]{3,8}$/;

/** Podniky aktuálního skladu [{kod, nazev, barva, barvaText}] – vždy aspoň jeden. */
export function podniky() {
  const zeServeru = infoSkladu()?.podniky;
  const seznam = (Array.isArray(zeServeru) ? zeServeru : []).filter((p) => p && p.kod).map((p) => ({
    kod: String(p.kod),
    nazev: String(p.nazev || p.kod),
    barva: BARVA.test(p.barva) ? p.barva : '#555',
    barvaText: BARVA.test(p.barva_text) ? p.barva_text : '#fff'
  }));
  return seznam.length ? seznam : PODNIKY_STARSIHO_SERVERU;
}

/** Má sklad víc podniků? Jinak se přepínač podniků nezobrazuje. */
export const vicePodniku = () => podniky().length > 1;

/** Podnik podle kódu (neznámý kód = null). */
export const podnikPodleKodu = (kod) => podniky().find((p) => p.kod === kod) || null;

/** Název podniku (neznámý kód vrátí jako kód). */
export const nazevPodniku = (kod) => podnikPodleKodu(kod)?.nazev || kod;

const escHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (z) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));

/** Přepínač podniku na čtečce (HTML, tlačítka data-podnik); sklad s jedním podnikem ho nemá. */
export const segmentPodniku = (podnik) => (vicePodniku() ? `<div class="seg">${podniky().map((p) =>
  `<button data-podnik="${escHtml(p.kod)}" class="${p.kod === podnik ? 'on' : ''}">${escHtml(p.nazev)}</button>`).join('')}</div>` : '');

export const NAZVY_ROLI = {
  skladnik: 'skladník',
  vedouci: 'vedoucí',
  manazer: 'manažer',
  admin: 'admin'
};
