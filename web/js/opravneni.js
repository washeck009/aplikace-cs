// Oprávnění přihlášeného uživatele (seznam klíčů z přihlášení / akce `ja`, nastavuje admin ve Správě → Oprávnění)
// a moduly skladu (list Moduly – zapíná jen vlastník). Klient podle nich jen skrývá dlaždice, obrazovky a záložky –
// každou akci kontroluje server.
import { modulZapnut } from './sklad.js';
import { relace } from './uloziste.js';

// Modul skladu, ke kterému oprávnění patří (stejně jako 5. prvek v MODULY_OPRAVNENI v Konfigurace.gs).
// Oprávnění bez modulu (správa uživatelů) platí vždy. Nový modul sem přidá své klíče.
const MODUL_OPRAVNENI = {
  kontrola: 'expirace',
  vydano: 'expirace',
  moje_ukoly: 'expirace',
  prehledy: 'expirace',
  zaznamy: 'expirace',
  ukoly_zadavani: 'expirace',
  importy: 'expirace',
  nastaveni: 'expirace'
};

const zapnuto = (klic) => !MODUL_OPRAVNENI[klic] || modulZapnut(MODUL_OPRAVNENI[klic]);

/** Má přihlášený uživatel aspoň jedno z oprávnění (jen ze zapnutých modulů skladu)? Admin vždy. */
export function ma(...klice) {
  const r = relace();
  if (!r) return false;
  const platne = klice.filter(zapnuto);
  if (!platne.length) return false;
  if (r.role === 'admin') return true;
  // Přihlášení ze starší verze (před 0.4.2) seznam nemá – nic neskrývat, doplní ho `ja` po startu; rozhoduje server.
  if (!Array.isArray(r.opravneni)) return true;
  return platne.some((k) => r.opravneni.includes(k));
}

/** Oprávnění, která otevírají řízení (PC část). */
export const OPRAVNENI_RIZENI = ['prehledy', 'zaznamy', 'ukoly_zadavani', 'sprava_uzivatelu', 'importy', 'nastaveni',
  'zarizeni_registrace'];
