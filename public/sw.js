/* Service worker di KPI in tasca (scheletro della fase 0, ripreso da Svita il Legno).
   - pagina (navigazione): prima la rete, in mancanza la copia salvata;
   - file statici dello stesso sito: prima la copia salvata, aggiornata in secondo piano;
   - data/ (lo snapshot dei dati): NON intercettato in questa fase. La strategia
     "prima la rete, copia salvata come ripiego" arriva con la fase 3. */
const CACHE = 'kpi-in-tasca-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

// All'installazione si salvano anche i file generati dalla build (JavaScript e CSS con nome a codice),
// letti dalla pagina principale: senza questo, il primo caricamento non sarebbe disponibile offline.
async function precache() {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL);
  const base = new URL('./', self.location).href;
  const html = await (await fetch(base, { cache: 'reload' })).text();
  const urls = [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map((m) => new URL(m[1], base).href);
  await c.addAll([...new Set(urls)]);
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/data/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return r; })
        .catch(() => caches.match('./').then((r) => r || caches.match(req)))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((r) => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return r;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
