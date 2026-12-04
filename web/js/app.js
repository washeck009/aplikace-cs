// Start aplikace: sklad (odkaz ?sklad=, převod dat z 0.4.x), výběr obrazovky podle adresy (#/...), kontrola
// přihlášení, moduly skladu, offline fronta, service worker.
import { probudServer, volej } from './api.js';
import { obnovDiagnostiku } from './diagnostika.js';
import { odesliFrontu } from './fronta.js';
import { odpojSkener } from './skener.js';
import { aktualniSklad, infoSkladu, modulZapnut, pripravUlozeni, skladZOdkazu, ulozSklad } from './sklad.js';
import { relace, ulozDnesZapocteno, ulozRelaci } from './uloziste.js';
import { aktualizujIkonuFronty, nastavBarvuPodniku, prejdi, toast } from './ui.js';
import { vychoziObrazovkaRizeni } from './pc.js';
import { HASH_VYBERU, zmenSklad, zobrazVyberSkladu } from './obrazovky/vyber-skladu.js';
import { zobrazPrihlaseni } from './obrazovky/prihlaseni.js';
import { zobrazRegistraci } from './obrazovky/registrace.js';
import { zobrazRozcestnik } from './obrazovky/rozcestnik.js';
import { zobrazExpiraceDomu } from './obrazovky/expirace-domu.js';
import { zobrazKontroluLokace } from './obrazovky/kontrola-lokace.js';
import { zobrazMojeUkoly } from './obrazovky/moje-ukoly.js';
import { zobrazBliziSe } from './obrazovky/blizi-se.js';
import { zobrazPcUkoly } from './obrazovky/pc-ukoly.js';
import { zobrazPcPrehled } from './obrazovky/pc-prehled.js';
import { zobrazPcZaznamy } from './obrazovky/pc-zaznamy.js';
import { zobrazPcSprava } from './obrazovky/pc-sprava.js';
import { zobrazPcImporty } from './obrazovky/pc-importy.js';
import { zobrazUcet } from './obrazovky/ucet.js';

const OBRAZOVKY = {
  '#/': zobrazRozcestnik,
  '#/ucet': zobrazUcet,
  '#/expirace': zobrazExpiraceDomu,
  '#/expirace/kontrola': zobrazKontroluLokace,
  '#/expirace/ukoly': zobrazMojeUkoly,
  '#/expirace/blizi': zobrazBliziSe,
  '#/pc': () => prejdi(vychoziObrazovkaRizeni()),
  '#/pc/prehled': zobrazPcPrehled,
  '#/pc/ukoly': zobrazPcUkoly,
  '#/pc/zaznamy': zobrazPcZaznamy,
  '#/pc/sprava': zobrazPcSprava,
  '#/pc/importy': zobrazPcImporty
};

// Obrazovky modulů skladu – s vypnutým modulem (list Moduly) se nezobrazí. Obrazovky řízení hlídá ma() v pc.js.
const MODUL_OBRAZOVKY = [['#/expirace', 'expirace']];
const modulObrazovky = (hash) => MODUL_OBRAZOVKY.find(([zacatek]) => hash === zacatek || hash.startsWith(zacatek + '/'))?.[1];

// Server odpověděl ZARIZENI (zařízení není zaregistrované / je vyřazené) → obrazovka registrace s jeho hláškou.
let registraceZarizeni = null;

function vykresli() {
  const koren = document.getElementById('app');
  const r = relace();
  // Skeny během překreslení čekají ve frontě; obrazovka se skenováním si pole znovu zobrazí.
  odpojSkener();
  // PC část má širokou stránku s postranním menu.
  document.body.classList.toggle('pc-rezim', !!r && location.hash.startsWith('#/pc'));
  // Barvu podniku si nastaví obrazovky modulu Expirace (hlavička / PC rám); jinde výchozí.
  nastavBarvuPodniku(null);
  if (!aktualniSklad() || location.hash === HASH_VYBERU) {
    zobrazVyberSkladu(koren);
  } else if (registraceZarizeni !== null) {
    zobrazRegistraci(koren, {
      duvod: registraceZarizeni,
      hotovo: () => {
        registraceZarizeni = null;
        vykresli();
      }
    });
  } else if (!r) {
    zobrazPrihlaseni(koren);
  } else {
    const modul = modulObrazovky(location.hash);
    if (modul && !modulZapnut(modul)) {
      toast('Tato část aplikace je v tomto skladu vypnutá.');
      prejdi('#/');
      return;
    }
    (OBRAZOVKY[location.hash] || zobrazRozcestnik)(koren, r);
    // Po přihlášení mohou odejít položky, které čekaly na tohoto uživatele.
    odesliFrontu();
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', vykresli);
window.addEventListener('cs:prekresli', vykresli);
window.addEventListener('cs:odhlaseno', (e) => {
  toast(e.detail || 'Přihlášení vypršelo, přihlas se znovu.');
  vykresli();
});
window.addEventListener('cs:fronta', (e) => aktualizujIkonuFronty(e.detail));
window.addEventListener('cs:zarizeni', (e) => {
  const prvni = registraceZarizeni === null;
  registraceZarizeni = e.detail || '';
  if (prvni) vykresli();
});

// Dávka z kontroly lokace dorazila na server – souhrn a nový dnešní počet.
window.addEventListener('cs:davka-odeslana', (e) => {
  const { davka, autor, vysledek } = e.detail;
  if (relace()?.jmeno !== autor) return;
  ulozDnesZapocteno(autor, davka.podnik, vysledek.dnes);
  const preskoceno = vysledek.souhrn?.preskoceno
    ? ` (${vysledek.souhrn.preskoceno} řádků přeskočeno – mezitím se změnily)` : '';
  const splnene = (vysledek.ukoly_splnene || []).length ? ` Úkol splněn ✔ ${vysledek.ukoly_splnene.join(', ')}.` : '';
  toast(vysledek.zapocteno
    ? `Lokace ${vysledek.lokace} odeslána a započtena (dnes ${vysledek.dnes}).${preskoceno}${splnene}`
    : `Lokace ${vysledek.lokace} odeslána – dnes už byla započtena, počítá se jen 1×.${preskoceno}${splnene}`);
  if (location.hash === '#/expirace' || location.hash === '#/expirace/ukoly') vykresli();
});

// Sklad: data z verze do 0.4.5 patří CS2 (čtečka nemusí vybírat znovu); odkaz ?sklad=<kod> zvolí sklad.
pripravUlozeni();
const odkaz = skladZOdkazu();
let zmenaZOdkazu = null;
if (odkaz && odkaz.sklad && odkaz.sklad.kod !== aktualniSklad()?.kod) {
  // Bez zvoleného skladu rovnou; jinak běžná změna skladu (hlídá neodeslanou frontu) – až po vykreslení.
  if (!aktualniSklad()) ulozSklad(odkaz.sklad.kod);
  else zmenaZOdkazu = odkaz.sklad.kod;
}

obnovDiagnostiku();
// Probudit Apps Script hned při otevření (i na přihlašovací obrazovce) – než uživatel zadá PIN, je připravený.
probudServer();
vykresli();
if (odkaz && !odkaz.sklad) toast(`Odkaz na neznámý sklad „${odkaz.kod}“ – zkontroluj odkaz.`);
if (zmenaZOdkazu) zmenSklad(zmenaZOdkazu);

// Po delší nečinnosti (aplikace na pozadí) server zase usne – při návratu ho probudit dopředu.
const PROBUDIT_PO_MS = 5 * 60 * 1000;
let skryto = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') skryto = Date.now();
  else if (skryto && Date.now() - skryto > PROBUDIT_PO_MS) probudServer();
});

// Ověření přihlášení na serveru (účet mohl být deaktivován, role, oprávnění, podniky nebo moduly skladu změněny).
// Bez signálu se nic neděje.
if (relace() && !zmenaZOdkazu) {
  const predtim = JSON.stringify(infoSkladu());
  volej('ja').then((ja) => {
    const r = relace();
    const opravneni = ja.opravneni || r?.opravneni;
    const zmenaSkladu = JSON.stringify(infoSkladu()) !== predtim; // volej('ja') uložil podniky a moduly
    if (r && (r.role !== ja.role || JSON.stringify(r.opravneni) !== JSON.stringify(opravneni))) {
      ulozRelaci({ ...r, role: ja.role, opravneni });
      vykresli();
    } else if (zmenaSkladu && !location.hash.startsWith('#/expirace/kontrola')) {
      // Kontrolu lokace nepřekreslovat (rozpracovaná lokace) – změna se projeví při dalším přechodu.
      vykresli();
    }
  }).catch(() => {});
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
