// Registrazione del service worker e avviso di nuova versione.
// Una versione nuova resta "in attesa" finché chi usa l'app non sceglie di aggiornare:
// così la pagina aperta non si trova mai con metà file vecchi e metà nuovi.
type Ascoltatore = (disponibile: boolean) => void;

let inAttesa: ServiceWorker | null = null;
let richiesto = false;
const ascoltatori = new Set<Ascoltatore>();

function segnala(sw: ServiceWorker): void {
  inAttesa = sw;
  ascoltatori.forEach((f) => f(true));
}

/** Avvisa quando una nuova versione è pronta. Restituisce la funzione per smettere di ascoltare. */
export function suNuovaVersione(f: Ascoltatore): () => void {
  ascoltatori.add(f);
  if (inAttesa) f(true);
  return () => { ascoltatori.delete(f); };
}

/** Attiva la versione in attesa: la pagina si ricarica quando il nuovo service worker prende il controllo. */
export function applicaNuovaVersione(): void {
  richiesto = true;
  inAttesa?.postMessage({ tipo: 'ATTIVA' });
}

export async function registraServiceWorker(base: string): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register(`${base}sw.js`);
    // Con "controller" presente c'è già una versione in uso: quella appena installata è un aggiornamento.
    if (reg.waiting && navigator.serviceWorker.controller) segnala(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nuovo = reg.installing;
      nuovo?.addEventListener('statechange', () => {
        if (nuovo.state === 'installed' && navigator.serviceWorker.controller) segnala(nuovo);
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (richiesto) window.location.reload();
    });
    // Un'app installata resta aperta a lungo: si cerca una nuova versione ogni volta che torna in primo piano.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => { /* senza rete: si riprova dopo */ });
    });
  } catch {
    /* senza service worker l'app funziona comunque, ma non si apre offline */
  }
}
