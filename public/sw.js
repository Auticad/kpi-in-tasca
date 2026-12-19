/* Service worker di KPI in tasca.
   - pagina (navigazione): prima la rete, in mancanza la copia salvata;
   - file statici dello stesso sito: prima la copia salvata, aggiornata in secondo piano;
   - data/ (lo snapshot dei dati): non intercettato. Lo gestisce la pagina (src/lib/dati.ts), con
     "prima la rete, copia salvata come ripiego" e una cache separata, che qui non viene mai cancellata.
   VERSIONE viene sostituita dalla build con un codice che cambia quando cambia l'applicazione:
   così il browser riconosce un service worker nuovo solo se c'è davvero una versione nuova. */
const VERSIONE = '__VERSIONE__';
const PREFISSO = 'kpi-in-tasca-';
const CACHE = PREFISSO + VERSIONE;
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
// Elenco dei file JavaScript e CSS generati dalla build, scritto qui dalla build stessa. Serve perché alcuni
// (i grafici, caricati in differita) non sono citati nella pagina principale e il solo elenco ricavato da lì li perderebbe.
const GENERATI = JSON.parse('__ASSET__');

// All'installazione si salvano anche i file generati dalla build (JavaScript e CSS con nome a codice):
// quelli citati dalla pagina principale e quelli dell'elenco GENERATI. Senza questo, il primo caricamento
// non sarebbe disponibile offline.
async function precache() {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL);
  const base = new URL('./', self.location).href;
  const html = await (await fetch(base, { cache: 'reload' })).text();
  const urls = [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map((m) => new URL(m[1], base).href);
  const tutti = [...urls, ...GENERATI.map((f) => new URL(f, base).href)];
  await c.addAll([...new Set(tutti)]);
}

// Nessun skipWaiting automatico: una versione nuova aspetta il consenso dato dalla pagina.
self.addEventListener('install', (e) => {
  e.waitUntil(precache());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.tipo === 'ATTIVA') self.skipWaiting();
});

// Si cancellano solo le cache dell'applicazione di versioni precedenti, mai quella dei dati.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFISSO) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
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
