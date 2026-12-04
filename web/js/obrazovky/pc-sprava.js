// Řízení – Správa (kap. 6.4), záložky podle oprávnění: Uživatelé (sprava_uzivatelu – přidat jen jméno a roli, role,
// aktivní, reset PINu; PIN si každý nastaví sám; účty adminů jen admin), Nastavení podniku (nastaveni),
// Položky k doplnění (importy), Zařízení (zarizeni_registrace – registrační kódy, seznam; blokace, vyřazení
// a vyžadování registrace jen admin), Oprávnění (jen admin – matice role × oprávnění). Importy mají vlastní obrazovku.
import { volej } from '../api.js';
import { ma } from '../opravneni.js';
import { datumCas, jeAdmin, napojPrepinacPodniku, overOpravneni, pcRam, prepinacPodniku } from '../pc.js';
import { NAZVY_ROLI, podnikPodleKodu } from '../podniky.js';
import { dialog, esc, toast } from '../ui.js';
import { zvolenyPodnik } from '../uloziste.js';

const HASH = '#/pc/sprava';
// [klíč, název, smí vidět?, podle podniku?]
const ZALOZKY = [
  ['uzivatele', 'Uživatelé', () => ma('sprava_uzivatelu'), false],
  ['nastaveni', 'Nastavení podniku', () => ma('nastaveni'), true],
  ['polozky', 'Položky k doplnění', () => ma('importy'), true],
  ['zarizeni', 'Zařízení', () => ma('zarizeni_registrace'), false],
  ['opravneni', 'Oprávnění', jeAdmin, false]
];
const ROLE = ['skladnik', 'vedouci', 'manazer', 'admin'];
let zalozka = 'uzivatele';
let vykresleni = 0;

export async function zobrazPcSprava(koren, relace) {
  if (!overOpravneni(koren, relace, 'sprava', 'Správa')) return;
  const cisloVykresleni = ++vykresleni;
  const podnik = zvolenyPodnik();
  const zalozky = ZALOZKY.filter(([, , smi]) => smi());
  if (!zalozky.some(([k]) => k === zalozka)) zalozka = zalozky[0][0];
  const podlePodniku = zalozky.find(([k]) => k === zalozka)[3];
  pcRam(koren, relace, 'sprava', `<h1>Správa</h1>
    <div class="tabs">${zalozky.map(([k, n]) => `<button class="chip${k === zalozka ? ' on' : ''}" data-zalozka="${k}">${n}</button>`).join('')}</div>
    ${podlePodniku ? prepinacPodniku(podnik) : ''}
    <div id="sObsah"><p class="hint">Načítám…</p></div>`, podlePodniku ? podnik : null);
  const znovu = () => zobrazPcSprava(koren, relace);
  koren.querySelectorAll('[data-zalozka]').forEach((b) => b.addEventListener('click', () => {
    zalozka = b.dataset.zalozka;
    znovu();
  }));
  napojPrepinacPodniku(koren, znovu);
  const obsah = koren.querySelector('#sObsah');
  const aktualni = () => cisloVykresleni === vykresleni && location.hash === HASH;
  try {
    if (zalozka === 'uzivatele') await uzivatele(obsah, aktualni, znovu);
    else if (zalozka === 'nastaveni') await nastaveni(obsah, podnik, aktualni);
    else if (zalozka === 'polozky') await polozky(obsah, podnik, aktualni, znovu);
    else if (zalozka === 'zarizeni') await zarizeni(obsah, aktualni, znovu);
    else await opravneni(obsah, aktualni, znovu);
  } catch (e) {
    if (e.kod !== 'TOKEN' && aktualni()) obsah.innerHTML = `<div class="chyba">${esc(e.message)}</div>`;
  }
}

const vyberRole = (role, nabidka, attr = '') => `<select ${attr}>${nabidka.map((r) =>
  `<option value="${r}"${r === role ? ' selected' : ''}>${NAZVY_ROLI[r]}</option>`).join('')}</select>`;

async function uzivatele(obsah, aktualni, znovu) {
  const data = await volej('sprava.uzivatele');
  if (!aktualni()) return;
  const nabidka = data.role_k_prirazeni || ROLE;
  const admin = jeAdmin();
  const radek = (u) => {
    const lze = u.muze_spravovat !== false;
    const zamceno = u.zamceno_do || u.zamceno_do_resetu;
    // Zámek po 3. sérii chybných PINů odemkne (resetem) jen admin.
    const lzeReset = lze && (!u.zamceno_do_resetu || admin);
    const okno = u.pin_nastavit_do ? new Date(u.pin_nastavit_do) : null;
    const stavPinu = u.pin_nastaven
      ? `<span class="pill g">ano</span>${u.pin_nastaven_cas ? `<div class="hint">${datumCas(u.pin_nastaven_cas)}${u.pin_zarizeni ? ` · ${esc(u.pin_zarizeni)}` : ''}</div>` : ''}${
        u.pin_verze === 1 ? '<div class="hint">starý hash – převede se při přihlášení</div>' : ''}`
      : okno && okno < new Date() ? '<span class="pill r">ne – čas vypršel</span><div class="hint">resetuj PIN znovu</div>'
        : `<span class="pill y">ne – nastaví si</span>${okno ? `<div class="hint">do ${datumCas(u.pin_nastavit_do)}</div>` : ''}`;
    return `<tr data-id="${esc(u.id)}">
      <td><b>${esc(u.jmeno)}</b>${u.id === data.ja ? ' <span class="hint">(ty)</span>' : ''}
        ${u.zamceno_do_resetu ? `<div class="chyba-text">zamčeno do resetu${admin ? '' : ' – odemkne jen admin'}</div>`
          : u.zamceno_do ? `<div class="chyba-text">zamčeno do ${datumCas(u.zamceno_do)}</div>` : ''}</td>
      <td>${lze ? vyberRole(u.role, nabidka.includes(u.role) ? nabidka : [...nabidka, u.role], 'data-role') : esc(NAZVY_ROLI[u.role] || u.role)}</td>
      <td><input type="checkbox" data-aktivni${u.aktivni ? ' checked' : ''}${lze ? '' : ' disabled'}></td>
      <td>${stavPinu}</td>
      <td class="akce">${lze ? `<button class="chip" data-ulozit hidden>Uložit</button>
        ${lzeReset && (u.pin_nastaven || zamceno || okno) ? `<button class="chip" data-reset>Resetovat PIN${zamceno ? ' + odemknout' : ''}</button>` : ''}` : ''}</td></tr>`;
  };
  obsah.innerHTML = `<div class="grid2">
    <div class="panel"><h2>Uživatelé</h2><div class="tblw"><table>
      <tr><th>Jméno</th><th>Role</th><th>Aktivní</th><th>PIN nastaven</th><th></th></tr>
      ${data.uzivatele.map(radek).join('')}
    </table></div>
    <div class="hint">PIN si každý nastavuje sám: nový uživatel a uživatel po resetu při příštím přihlášení (vybere jméno →
      Nastav si PIN) – do 24 hodin, potom je potřeba nový reset; změna v Můj účet. U nastaveného PINu je vidět kdy
      a na jakém zařízení – nepoznané zařízení = resetuj PIN. Reset PINu smaže PIN a odhlásí uživatele ze všech zařízení.
      Po 3. sérii chybných PINů zůstane účet zamčený, dokud ho admin neresetuje.
      Vypnutý uživatel se nepřihlásí. Jméno se nemění (vede se podle něj historie).</div></div>
    <div class="panel"><h2>Přidat uživatele</h2>
      <form id="novyUzivatel" autocomplete="off">
        <div class="field"><label for="nJmeno">Jméno (jak se bude zobrazovat)</label><input id="nJmeno" name="jmeno" required maxlength="60"></div>
        <div class="field"><label for="nRole">Role</label>${vyberRole('skladnik', nabidka, 'id="nRole" name="role"')}</div>
        <div class="chyba" id="nChyba" hidden></div>
        <button class="btn" type="submit">Přidat uživatele</button>
      </form>
      <div class="hint mt">Bez PINu – uživatel si ho nastaví při prvním přihlášení do 24 hodin. Ať to udělá hned:
        dokud účet nemá PIN, může si ho na zaregistrovaném zařízení nastavit kdokoliv, kdo vybere jeho jméno.</div>
      <div class="hint mt">Co která role smí, určuje matice ve Správě → Oprávnění (nastavuje admin). Admin má vždy vše;
        účty adminů spravuje jen admin.</div></div>
  </div>`;

  obsah.querySelectorAll('tr[data-id]').forEach((tr) => {
    const ulozit = tr.querySelector('[data-ulozit]');
    if (!ulozit) return;
    tr.querySelectorAll('[data-role], [data-aktivni]').forEach((el) => el.addEventListener('change', () => { ulozit.hidden = false; }));
    ulozit.addEventListener('click', async () => {
      try {
        await volej('sprava.uzivatel.uloz', {
          id: tr.dataset.id, role: tr.querySelector('[data-role]').value, aktivni: tr.querySelector('[data-aktivni]').checked
        });
        toast('Uloženo.');
        znovu();
      } catch (e) {
        toast(e.message);
      }
    });
    tr.querySelector('[data-reset]')?.addEventListener('click', async () => {
      const jmeno = tr.querySelector('b').textContent;
      const ano = await dialog({
        titulek: `Resetovat PIN – ${jmeno}?`,
        text: 'PIN se smaže, účet se odemkne a uživatel se odhlásí ze všech zařízení. Při dalším přihlášení si nastaví nový PIN sám.',
        tlacitka: [{ text: 'Zpět', hodnota: false, trida: 'gry' }, { text: 'Resetovat PIN', hodnota: true, trida: 'red' }]
      });
      if (!ano) return;
      try {
        await volej('sprava.uzivatel.reset', { id: tr.dataset.id });
        toast(`PIN uživatele ${jmeno} je smazaný – nový si nastaví při přihlášení.`);
        znovu();
      } catch (e) {
        toast(e.message);
      }
    });
  });

  const formular = obsah.querySelector('#novyUzivatel');
  formular.addEventListener('submit', async (e) => {
    e.preventDefault();
    const chyba = obsah.querySelector('#nChyba');
    chyba.hidden = true;
    try {
      const f = Object.fromEntries(new FormData(formular)); // formular.role by vrátil atribut ARIA, ne pole
      const v = await volej('sprava.uzivatel.uloz', { jmeno: f.jmeno, role: f.role, aktivni: true });
      toast(`${v.jmeno} přidán – PIN si nastaví při prvním přihlášení.`);
      znovu();
    } catch (chybaApi) {
      chyba.textContent = chybaApi.message;
      chyba.hidden = false;
    }
  });
}

// Nastavení ano/ne a jejich hodnota, když v listu chybí (stejně jako na serveru a ve čtečce).
const ANO_NE = { planovac_naskladneno_zapnuto: true, sarze_pole: false };

/** Políčko nastavení podle klíče: ano/ne, číslo, nebo text. */
function policko(n) {
  if (n.klic in ANO_NE) {
    const ano = ['TRUE', 'true', 'ano', '1'].includes(n.hodnota) || (n.hodnota === '' && ANO_NE[n.klic]);
    return `<select name="${esc(n.klic)}"><option value="TRUE"${ano ? ' selected' : ''}>zapnuto</option><option value="FALSE"${ano ? '' : ' selected'}>vypnuto</option></select>`;
  }
  const cislo = /^(hranice_|planovac_|cil_)/.test(n.klic);
  return `<input name="${esc(n.klic)}" value="${esc(n.hodnota)}"${cislo ? ' inputmode="numeric" pattern="\\d*"' : ''}>`;
}

async function nastaveni(obsah, podnik, aktualni) {
  const data = await volej('sprava.nastaveni', { podnik });
  if (!aktualni()) return;
  const nazev = podnikPodleKodu(podnik)?.nazev || podnik;
  obsah.innerHTML = `<div class="panel"><h2>Nastavení – ${esc(nazev)}</h2>
    <form id="fNastaveni" autocomplete="off"><table class="nastaveni">
      ${data.nastaveni.map((n) => `<tr><td><b>${esc(n.popis || n.klic)}</b><div class="hint">${esc(n.klic)}</div></td><td>${policko(n)}</td></tr>`).join('')}
    </table>
    <div class="chyba" id="fChyba" hidden></div>
    <button class="btn mt" type="submit">Uložit nastavení</button></form>
    <div class="hint mt">Pásma se na čtečkách projeví po dalším stažení dat (přihlášení nebo do 30 minut).</div></div>`;
  const formular = obsah.querySelector('#fNastaveni');
  formular.addEventListener('submit', async (e) => {
    e.preventDefault();
    const chyba = obsah.querySelector('#fChyba');
    chyba.hidden = true;
    try {
      await volej('sprava.nastaveni.uloz', { podnik, hodnoty: Object.fromEntries(new FormData(formular)) });
      toast('Nastavení uloženo.');
    } catch (chybaApi) {
      chyba.textContent = chybaApi.message;
      chyba.hidden = false;
    }
  });
}

async function polozky(obsah, podnik, aktualni, znovu) {
  const data = await volej('sprava.polozky', { podnik });
  if (!aktualni()) return;
  obsah.innerHTML = `<div class="panel"><h2>Položky k doplnění <span class="hint">(${data.polozky.length})</span></h2>
    <div class="hint mb">Neznámé kódy zboží, které skladníci naskenovali a zadali k nim číslo položky ručně. Doplň název, nebo oprav číslo
      položky a název nech prázdný – převezme se ze známé položky se stejným číslem (spárování). Záznamy s tímto čárovým kódem se opraví také.</div>
    ${data.polozky.length ? `<div class="tblw"><table>
      <tr><th>Čárový kód</th><th>Číslo položky</th><th>Název</th><th class="num">Záznamů</th><th></th></tr>
      ${data.polozky.map((p) => `<tr data-ean="${esc(p.ean)}">
        <td>${esc(p.ean)}</td>
        <td><input data-cislo value="${esc(p.cislo_polozky)}" size="14" autocapitalize="characters"></td>
        <td class="sirsi"><input data-nazev value="${esc(p.nazev)}" placeholder="${esc(p.navrh_nazvu ? 'prázdné = ' + p.navrh_nazvu : 'název zboží')}"></td>
        <td class="num">${p.zaznamu}</td>
        <td><button class="chip" data-ulozit>Uložit</button></td></tr>`).join('')}
    </table></div>` : '<p class="hint">Nic k doplnění. 👍</p>'}</div>`;
  obsah.querySelectorAll('tr[data-ean]').forEach((tr) => tr.querySelector('[data-ulozit]').addEventListener('click', async () => {
    try {
      const v = await volej('sprava.polozka.uloz', {
        podnik, ean: tr.dataset.ean, cislo_polozky: tr.querySelector('[data-cislo]').value, nazev: tr.querySelector('[data-nazev]').value
      });
      toast(v.k_doplneni ? 'Uloženo, ale bez názvu zůstává k doplnění (číslo položky nikde jinde není).'
        : `Doplněno: ${v.nazev}${v.zaznamu ? ` (opraveno ${v.zaznamu} záznamů)` : ''}.`);
      znovu();
    } catch (e) {
      toast(e.message);
    }
  }));
}

/**
 * Zařízení (etapa 7): nový registrační kód (oprávnění zarizeni_registrace), seznam zařízení; jen admin: vyžadování
 * registrace a limit chybných PINů, přejmenovat, odblokovat (s výpisem chybných PINů), vyřadit.
 */
async function zarizeni(obsah, aktualni, znovu) {
  const data = await volej('zarizeni.seznam');
  if (!aktualni()) return;
  const admin = data.admin;
  const zablokovana = data.zarizeni.filter((z) => z.aktivni && z.blokovano_do);
  const stav = (z) => (!z.aktivni ? '<span class="pill k">vyřazené</span>'
    : z.blokovano_do ? `<span class="pill r">zablokované do ${datumCas(z.blokovano_do)}</span>` : '<span class="pill g">aktivní</span>');
  const pokusy = (z) => (admin && z.pokusy?.length ? `<details class="mt"><summary>Chybné PINy (${z.pokusy.length})</summary>
    <ul class="zmeny">${z.pokusy.slice().reverse().map((p) => `<li>${datumCas(p.cas)} · ${esc(p.ucet)}</li>`).join('')}</ul></details>` : '');
  const akce = (z) => (!admin ? '' : `${z.aktivni ? `<button class="chip" data-prejmenovat>Přejmenovat</button>` : ''}
    ${z.aktivni && z.blokovano_do ? '<button class="chip" data-odblokovat>Odblokovat</button>' : ''}
    ${z.aktivni && z.id !== data.toto ? '<button class="chip" data-vyradit>Vyřadit</button>' : ''}`);
  const upozorneni = [
    ...zablokovana.map((z) => `Zařízení <b>${esc(z.nazev)}</b> je zablokované pro přihlášení do ${datumCas(z.blokovano_do)}
      (${z.chybne_piny} chybných PINů za hodinu).`),
    ...data.zamcene_ucty.map((u) => `Účet <b>${esc(u.jmeno)}</b> je ${u.do_resetu ? 'zamčený do resetu adminem' : `zamčený do ${datumCas(u.zamceno_do)}`}.`)
  ];

  obsah.innerHTML = `
    ${upozorneni.length ? `<div class="panel"><h2>Upozornění</h2>${upozorneni.map((t) => `<div class="upozorneni">${t}</div>`).join('')}
      <div class="hint">Chybné PINy a zámky jsou i v tabulce v listu <code>Log_chyb</code>.</div></div>` : ''}
    <div class="grid2">
      <div class="panel"><h2>Nový registrační kód</h2>
        <form id="fKod" autocomplete="off">
          <div class="field"><label for="kNazev">Název zařízení</label>
            <input id="kNazev" name="nazev" required maxlength="60" placeholder="např. Čtečka 07, PC – jméno"></div>
          <button class="btn" type="submit">Vygenerovat kód</button>
        </form>
        <div id="kVysledek"></div>
        <div class="hint mt">Kód zadej na novém zařízení na obrazovce Registrace zařízení. Platí 15 minut a jen jednou.</div>
      </div>
      ${admin ? `<div class="panel"><h2>Vyžadovat registraci zařízení</h2>
        <form id="fNastaveniZarizeni" autocomplete="off">
          <div class="field"><label for="zVyzadovat">Přihlášení jen ze zaregistrovaných zařízení</label>
            <select id="zVyzadovat" name="vyzadovat"><option value="FALSE"${data.nastaveni.vyzadovat ? '' : ' selected'}>vypnuto (přechod – zařízení se registrují samy)</option>
            <option value="TRUE"${data.nastaveni.vyzadovat ? ' selected' : ''}>zapnuto</option></select></div>
          <div class="field"><label for="zLimit">Zablokovat přihlašování na zařízení po víc než … chybných PINech za hodinu</label>
            <input id="zLimit" name="limit" inputmode="numeric" value="${esc(data.nastaveni.limit)}"></div>
          <div class="chyba" id="zChyba" hidden></div>
          <button class="btn" type="submit">Uložit</button>
        </form>
        <div class="hint mt">Než vyžadování zapneš: zkontroluj seznam níže, nepoznaná zařízení vyřaď. Po zapnutí se neregistrované
          zařízení nepřihlásí, nedostane seznam jmen ani nenastaví PIN. Platí jen pro tento sklad.</div></div>` : ''}
    </div>
    <div class="panel"><h2>Zařízení <span class="hint">(${data.zarizeni.filter((z) => z.aktivni).length} aktivních)</span></h2>
      ${data.zarizeni.length ? `<div class="tblw"><table>
        <tr><th>Název</th><th>Registroval</th><th>Registrováno</th><th>Naposledy</th><th>Stav</th><th></th></tr>
        ${data.zarizeni.map((z) => `<tr data-id="${esc(z.id)}"${z.aktivni ? '' : ' class="neaktivni"'}>
          <td><b data-nazev>${esc(z.nazev)}</b>${z.id === data.toto ? ' <span class="hint">(toto zařízení)</span>' : ''}
            ${z.poznamka ? `<div class="hint">${esc(z.poznamka)}</div>` : ''}${pokusy(z)}</td>
          <td>${esc(z.registroval)}</td><td>${datumCas(z.registrovano)}</td>
          <td>${z.naposledy ? datumCas(z.naposledy) : '–'}</td><td>${stav(z)}</td>
          <td class="akce">${akce(z)}</td></tr>`).join('')}
      </table></div>` : '<p class="hint">Zatím žádné zařízení. Při vypnutém vyžadování se zařízení zaregistrují samy po přihlášení.</p>'}
      ${admin ? '' : '<div class="hint mt">Odblokovat, přejmenovat a vyřadit zařízení smí jen admin.</div>'}
    </div>`;

  obsah.querySelector('#fKod').addEventListener('submit', async (e) => {
    e.preventDefault();
    const vysledek = obsah.querySelector('#kVysledek');
    try {
      const k = await volej('zarizeni.kod', { nazev: obsah.querySelector('#kNazev').value });
      vysledek.innerHTML = `<div class="registracni-kod">${esc(k.kod)}</div>
        <div class="hint">Pro „${esc(k.nazev)}“ · platí do ${datumCas(k.platnost_do)} (15 minut), jen jednou.</div>`;
      obsah.querySelector('#kNazev').value = '';
    } catch (chyba) {
      vysledek.innerHTML = `<div class="chyba">${esc(chyba.message)}</div>`;
    }
  });

  obsah.querySelector('#fNastaveniZarizeni')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const chyba = obsah.querySelector('#zChyba');
    chyba.hidden = true;
    const vyzadovat = obsah.querySelector('#zVyzadovat').value === 'TRUE';
    if (vyzadovat && !data.nastaveni.vyzadovat) {
      const ano = await dialog({
        titulek: 'Zapnout vyžadování registrace?',
        text: 'Neregistrovaná zařízení se pak nepřihlásí. Zkontroluj, že všechny čtečky a PC jsou v seznamu a nepoznaná jsou vyřazená.',
        tlacitka: [{ text: 'Zpět', hodnota: false, trida: 'gry' }, { text: 'Zapnout', hodnota: true }]
      });
      if (!ano) return;
    }
    try {
      await volej('zarizeni.nastaveni', { vyzadovat, limit: Number(obsah.querySelector('#zLimit').value) });
      toast('Uloženo.');
      znovu();
    } catch (chybaApi) {
      chyba.textContent = chybaApi.message;
      chyba.hidden = false;
    }
  });

  obsah.querySelectorAll('tr[data-id]').forEach((tr) => {
    const id = tr.dataset.id;
    const nazev = tr.querySelector('[data-nazev]').textContent;
    const proved = async (akceApi, data2, hlaska) => {
      try {
        await volej(akceApi, { id, ...data2 });
        toast(hlaska);
        znovu();
      } catch (e) {
        toast(e.message);
      }
    };
    tr.querySelector('[data-odblokovat]')?.addEventListener('click', () => proved('zarizeni.odblokuj', {}, `${nazev} odblokováno.`));
    tr.querySelector('[data-prejmenovat]')?.addEventListener('click', () => {
      const novy = prompt('Nový název zařízení:', nazev);
      if (novy && novy.trim() && novy.trim() !== nazev) proved('zarizeni.prejmenuj', { nazev: novy.trim() }, 'Přejmenováno.');
    });
    tr.querySelector('[data-vyradit]')?.addEventListener('click', async () => {
      const ano = await dialog({
        titulek: `Vyřadit zařízení ${nazev}?`,
        text: 'Zařízení se už nepřihlásí ani nic neodešle. Znovu ho jde použít jen po nové registraci kódem.',
        tlacitka: [{ text: 'Zpět', hodnota: false, trida: 'gry' }, { text: 'Vyřadit', hodnota: true, trida: 'red' }]
      });
      if (ano) proved('zarizeni.vyrad', {}, `${nazev} vyřazeno.`);
    });
  });
}

/** Matice oprávnění (jen admin): řádky = oprávnění po modulech, sloupce = role; admin vždy vše (needitovatelné). */
async function opravneni(obsah, aktualni, znovu) {
  const data = await volej('opravneni.nacti');
  if (!aktualni()) return;
  const bunka = (o, role) => `<td class="stred"><input type="checkbox" data-klic="${esc(o.klic)}" data-role="${role}"${o.hodnoty[role] ? ' checked' : ''}${
    role === 'admin' ? ' disabled title="Admin má vždy všechna oprávnění"' : ''}></td>`;
  obsah.innerHTML = `<div class="panel"><h2>Oprávnění rolí</h2>
    <div class="hint mb">Zaškrtnuté = role to smí. Server kontroluje oprávnění u každé akce hned po uložení; aplikace podle nich
      skrývá dlaždice a tlačítka po dalším otevření. Admin má vždy vše.</div>
    <div class="tblw"><table class="matice">
      <tr><th>Oprávnění</th>${data.role.map((r) => `<th class="stred">${esc(NAZVY_ROLI[r] || r)}</th>`).join('')}</tr>
      ${data.moduly.map((m) => `<tr class="modul"><td colspan="${data.role.length + 1}">${esc(m.modul)}</td></tr>
        ${m.opravneni.map((o) => `<tr><td><b>${esc(o.nazev)}</b><div class="hint">${esc(o.popis)}</div></td>
          ${data.role.map((r) => bunka(o, r)).join('')}</tr>`).join('')}`).join('')}
    </table></div>
    <div class="row mt"><button class="btn" data-ulozit disabled>Uložit oprávnění</button></div></div>
    <div class="panel"><h2>Poslední změny oprávnění</h2>
      ${data.zmeny.length ? `<ul class="zmeny">${data.zmeny.map((z) => `<li><b>${datumCas(z.cas)}</b> · ${esc(z.uzivatel)}<div class="hint">${esc(z.detail)}</div></li>`).join('')}</ul>`
        : '<p class="hint">Zatím žádné změny.</p>'}
      <div class="hint">Celý log je v tabulce v listu <code>Log_spravy</code>.</div></div>`;
  const ulozit = obsah.querySelector('[data-ulozit]');
  obsah.querySelectorAll('input[data-klic]').forEach((c) => c.addEventListener('change', () => { ulozit.disabled = false; }));
  ulozit.addEventListener('click', async () => {
    const hodnoty = {};
    obsah.querySelectorAll('input[data-klic]:not([disabled])').forEach((c) => {
      (hodnoty[c.dataset.klic] = hodnoty[c.dataset.klic] || {})[c.dataset.role] = c.checked;
    });
    ulozit.disabled = true;
    try {
      const v = await volej('opravneni.uloz', { hodnoty });
      toast(v.zmeneno ? `Uloženo – změn: ${v.zmeneno}. Zapsáno do logu.` : 'Beze změny.');
      znovu();
    } catch (e) {
      ulozit.disabled = false;
      toast(e.message);
    }
  });
}
