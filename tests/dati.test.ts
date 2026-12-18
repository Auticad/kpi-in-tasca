import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CACHE_DATI, NessunDato, ottieniSnapshot } from '../src/lib/dati';

const TESTO = readFileSync(new URL('./fixtures/snapshot.json', import.meta.url), 'utf-8');
const URL_DATI = 'https://esempio.test/data/snapshot.json';

// Archivio finto al posto della Cache API del browser.
let archivio: Map<string, string>;
beforeEach(() => {
  archivio = new Map();
  vi.stubGlobal('caches', {
    open: async (nome: string) => ({
      put: async (url: string, r: Response) => { archivio.set(`${nome}|${url}`, await r.text()); },
      match: async (url: string) => (archivio.has(`${nome}|${url}`) ? new Response(archivio.get(`${nome}|${url}`)) : undefined)
    })
  });
});
afterEach(() => vi.unstubAllGlobals());

const rete = (f: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(f));

describe('prima la rete, copia salvata come ripiego', () => {
  it('con la rete: dati dalla rete e copia salvata', async () => {
    rete(async () => new Response(TESTO));
    const esito = await ottieniSnapshot(URL_DATI);
    expect(esito.provenienza).toBe('rete');
    expect(archivio.get(`${CACHE_DATI}|${URL_DATI}`)).toBe(TESTO);
  });

  it('senza rete: dati dalla copia', async () => {
    archivio.set(`${CACHE_DATI}|${URL_DATI}`, TESTO);
    rete(async () => { throw new TypeError('Failed to fetch'); });
    const esito = await ottieniSnapshot(URL_DATI);
    expect(esito.provenienza).toBe('copia');
    expect(esito.snapshot.totali.venditeCent).toBe(849311025);
  });

  it('senza rete e senza copia: primo avvio offline', async () => {
    rete(async () => { throw new TypeError('Failed to fetch'); });
    await expect(ottieniSnapshot(URL_DATI)).rejects.toBeInstanceOf(NessunDato);
  });

  it('errore del server: si usa la copia', async () => {
    archivio.set(`${CACHE_DATI}|${URL_DATI}`, TESTO);
    rete(async () => new Response('non trovato', { status: 404 }));
    expect((await ottieniSnapshot(URL_DATI)).provenienza).toBe('copia');
  });

  it('uno snapshot non valido dalla rete non sostituisce la copia buona', async () => {
    archivio.set(`${CACHE_DATI}|${URL_DATI}`, TESTO);
    const alterato = JSON.parse(TESTO);
    alterato.totali.scontrini += 1;
    rete(async () => new Response(JSON.stringify(alterato)));
    const esito = await ottieniSnapshot(URL_DATI);
    expect(esito.provenienza).toBe('copia');
    expect(archivio.get(`${CACHE_DATI}|${URL_DATI}`)).toBe(TESTO);
  });

  it('rete troppo lenta: dopo il tempo massimo si passa alla copia', async () => {
    archivio.set(`${CACHE_DATI}|${URL_DATI}`, TESTO);
    vi.stubGlobal('fetch', vi.fn((_u: string, o: RequestInit) => new Promise((_ok, ko) => {
      o.signal!.addEventListener('abort', () => ko(new DOMException('interrotta', 'AbortError')));
    })));
    expect((await ottieniSnapshot(URL_DATI, 30)).provenienza).toBe('copia');
  });
});
