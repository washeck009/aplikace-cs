// Service worker: statické soubory z cache (aplikace se otevře i bez signálu), na pozadí se obnovují.
// Při každé změně ve web/ zvyš VERZE (a stejnou v js/verze.js) – stará cache se pak smaže.
const VERZE = '0.6.0';
const CACHE = 'aplikace-cs-' + VERZE;

const SOUBORY = [
  './',
  './index.html',
  './manifest.webmanifest',
  './config.js',
  './css/app.css',
  './js/app.js',
  './js/api.js',
  './js/db.js',
  './js/diagnostika.js',
  './js/expirace.js',
  './js/fotky.js',
  './js/fronta.js',
  './js/podniky.js',
  './js/sklad.js',
  './js/skener.js',
  './js/ui.js',
  './js/uloziste.js',
  './js/verze.js',
  './js/zaznamy.js',
  './js/obrazovky/prihlaseni.js',
  './js/obrazovky/rozcestnik.js',
  './js/obrazovky/expirace-domu.js',
  './js/obrazovky/kontrola-lokace.js',
  './js/obrazovky/moje-ukoly.js',
  './js/obrazovky/blizi-se.js',
  './js/obrazovky/pc-ukoly.js',
  './js/obrazovky/pc-prehled.js',
  './js/obrazovky/pc-zaznamy.js',
  './js/obrazovky/pc-sprava.js',
  './js/obrazovky/pc-importy.js',
  './js/obrazovky/ucet.js',
  './js/obrazovky/vyber-skladu.js',
  './js/obrazovky/registrace.js',
  './js/pin.js',
  './js/opravneni.js',
  './js/pc.js',
  './js/xlsx.js',
  './ikony/ikona-192.png',
  './ikony/ikona-512.png',
  './ikony/ikona-maskable-512.png'
];

// Knihovna pro skenování kamerou (ZXing, pevná verze z CDN – adresa stejná jako ve web/js/skener.js).
// Stáhne se s aplikací do cache, aby kamera fungovala i bez signálu; kontrolní součet (SRI) ověřuje prohlížeč.
const ZXING_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';

/** ZXing do nové cache – z předchozí verze aplikace, jinak z CDN. Bez signálu instalace nespadne (zkusí se příště). */
async function ulozZxing(cache) {
  const stara = await caches.match(ZXING_URL);
  if (stara) return cache.put(ZXING_URL, stara);
  try {
    const odp = await fetch(new Request(ZXING_URL, { mode: 'cors' }));
    if (odp.ok) await cache.put(ZXING_URL, odp);
  } catch { /* bez signálu – stáhne se při prvním otevření kamery */ }
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SOUBORY.map((u) => new Request(u, { cache: 'reload' }))).then(() => ulozZxing(c)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((klice) => Promise.all(klice
        .filter((k) => k.startsWith('aplikace-cs-') && k !== CACHE)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // ZXing (pevná verze – nemění se): z cache, jinak ze sítě a uložit.
  if (req.method === 'GET' && req.url === ZXING_URL) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const ulozena = await cache.match(ZXING_URL);
      if (ulozena) return ulozena;
      const odp = await fetch(req);
      if (odp.ok) cache.put(ZXING_URL, odp.clone());
      return odp;
    })());
    return;
  }
  // API (POST na Apps Script) a cizí adresy jdou vždy přímo na síť.
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  const klic = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const ulozena = await cache.match(klic, { ignoreSearch: true });
    const zeSite = fetch(req)
      .then((odp) => {
        if (odp.ok && !odp.redirected && odp.type === 'basic') cache.put(klic, odp.clone());
        return odp;
      })
      .catch(() => null);
    if (ulozena) {
      e.waitUntil(zeSite);
      return ulozena;
    }
    return (await zeSite) || new Response('Bez připojení', { status: 503 });
  })());
});
