// Caricamento dei dati: prima la rete, in mancanza la copia salvata sul dispositivo.
// La copia sta in una cache separata da quella dell'applicazione (gestita dal service worker),
// così un aggiornamento dell'app non cancella gli ultimi dati visti.
// La pagina sa sempre da dove arrivano i dati e lo dichiara a chi guarda.
import { validaSnapshot, type Snapshot } from './snapshot';

export const CACHE_DATI = 'kpi-dati-v1';
export type Provenienza = 'rete' | 'copia';

export interface Esito {
  snapshot: Snapshot;
  provenienza: Provenienza;
}

/** Nessun dato dalla rete e nessuna copia salvata: tipico del primo avvio senza connessione. */
export class NessunDato extends Error {
  constructor(public readonly causa: string) {
    super('Nessun dato disponibile');
    this.name = 'NessunDato';
  }
}

async function dallaRete(url: string, attesaMs: number): Promise<{ snapshot: Snapshot; testo: string }> {
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), attesaMs);
  try {
    const risposta = await fetch(url, { cache: 'no-store', signal: controllo.signal });
    if (!risposta.ok) throw new Error(`HTTP ${risposta.status}`);
    const testo = await risposta.text();
    return { snapshot: validaSnapshot(JSON.parse(testo)), testo };
  } finally {
    clearTimeout(timer);
  }
}

async function salvaCopia(url: string, testo: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(CACHE_DATI);
    await cache.put(url, new Response(testo, { headers: { 'Content-Type': 'application/json' } }));
  } catch {
    /* spazio esaurito o archivio non disponibile: i dati si vedono lo stesso, ma non offline */
  }
}

async function dallaCopia(url: string): Promise<Snapshot | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const risposta = await (await caches.open(CACHE_DATI)).match(url);
    return risposta ? validaSnapshot(await risposta.json()) : null;
  } catch {
    return null;
  }
}

/**
 * Prima la rete (con un tempo massimo, per non restare appesi a una rete lenta); se fallisce,
 * la copia salvata. Si salva solo uno snapshot che ha superato la validazione.
 */
export async function ottieniSnapshot(url: string, attesaMs = 6000): Promise<Esito> {
  try {
    const { snapshot, testo } = await dallaRete(url, attesaMs);
    await salvaCopia(url, testo);
    return { snapshot, provenienza: 'rete' };
  } catch (e) {
    const copia = await dallaCopia(url);
    if (copia) return { snapshot: copia, provenienza: 'copia' };
    throw new NessunDato(e instanceof Error ? e.message : String(e));
  }
}
