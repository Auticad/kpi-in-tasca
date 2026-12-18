// Contratto dei dati tra la pipeline (pipeline/genera_snapshot.py) e la PWA.
// Le righe sono array compatti: [giorno, negozio, scontrini, pezzi, venditeCent]
//  - giorno: giorni trascorsi da primoGiorno (0 = primoGiorno)
//  - negozio: posizione nella tabella negozi
//  - venditeCent: vendite in centesimi, al netto di IVA (interi: somme esatte)

export type Canale = 'STORE' | 'ONLINE';

export interface Negozio {
  codice: string;
  nome: string;
  citta: string;
  canale: Canale;
}

export type Riga = [giorno: number, negozio: number, scontrini: number, pezzi: number, venditeCent: number];

export interface Snapshot {
  schemaVersion: 1;
  generatoIl: string;
  origine: 'sintetico';
  nota: string;
  valuta: 'EUR';
  nettoIva: true;
  primoGiorno: string;
  ultimoGiorno: string;
  negozi: Negozio[];
  colonne: string[];
  righe: Riga[];
  totali: { righe: number; negozi: number; giorni: number; scontrini: number; pezzi: number; venditeCent: number };
}

export const VERSIONE_SCHEMA = 1;
const MS_GIORNO = 86_400_000;

/** Giorni tra due date ISO (aaaa-mm-gg), calcolati in UTC per non dipendere dall'ora legale. */
export function giorniTra(da: string, a: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${da}T00:00:00Z`)) / MS_GIORNO);
}

/** Data ISO del giorno numero `indice` a partire da `primoGiorno`. */
export function dataDelGiorno(primoGiorno: string, indice: number): string {
  return new Date(Date.parse(`${primoGiorno}T00:00:00Z`) + indice * MS_GIORNO).toISOString().slice(0, 10);
}

function errore(messaggio: string): never {
  throw new Error(`Snapshot non valido: ${messaggio}`);
}

/** Controlla struttura e totali: uno snapshot incoerente non viene mostrato. */
export function validaSnapshot(dati: unknown): Snapshot {
  if (typeof dati !== 'object' || dati === null) errore('non è un oggetto');
  const s = dati as Snapshot;
  if (s.schemaVersion !== VERSIONE_SCHEMA) errore(`versione ${String(s.schemaVersion)} non supportata`);
  if (s.origine !== 'sintetico') errore('origine inattesa');
  if (!Array.isArray(s.negozi) || s.negozi.length === 0) errore('nessun negozio');
  if (!Array.isArray(s.righe) || s.righe.length === 0) errore('nessuna riga');
  if (Number.isNaN(Date.parse(s.generatoIl))) errore('data di generazione non leggibile');
  const ultimoIndice = giorniTra(s.primoGiorno, s.ultimoGiorno);
  if (!Number.isInteger(ultimoIndice) || ultimoIndice < 0) errore('periodo non valido');

  let scontrini = 0, pezzi = 0, cent = 0;
  for (const r of s.righe) {
    if (!Array.isArray(r) || r.length !== 5 || !r.every(Number.isInteger)) errore('riga malformata');
    if (r[0] < 0 || r[0] > ultimoIndice || r[1] < 0 || r[1] >= s.negozi.length) errore('riga fuori intervallo');
    scontrini += r[2]; pezzi += r[3]; cent += r[4];
  }
  const t = s.totali;
  if (!t || t.righe !== s.righe.length || t.scontrini !== scontrini || t.pezzi !== pezzi || t.venditeCent !== cent) {
    errore('i totali di controllo non coincidono con le righe');
  }
  return s;
}

/** Scarica lo snapshot dal sito. In fase 3 la copia salvata farà da ripiego quando manca la rete. */
export async function caricaSnapshot(url: string): Promise<Snapshot> {
  const risposta = await fetch(url, { cache: 'no-cache' });
  if (!risposta.ok) throw new Error(`Dati non disponibili (HTTP ${risposta.status})`);
  return validaSnapshot(await risposta.json());
}
