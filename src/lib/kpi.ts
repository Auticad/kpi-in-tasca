// Calcolo dei KPI a partire dallo snapshot. Funzioni pure: nessun accesso a rete o pagina.
import { dataDelGiorno, giorniTra, type Canale, type Snapshot } from './snapshot';

export type FiltroCanale = 'TUTTI' | Canale;
/** Ampiezza del periodo in giorni (1 = solo l'ultimo giorno con dati); null = tutto il periodo disponibile. */
export type Ampiezza = 1 | 7 | 28 | null;

export interface Filtro {
  canale: FiltroCanale;
  /** codice del negozio, oppure null per tutti i negozi del canale */
  negozio: string | null;
  ampiezza: Ampiezza;
}

/** Intervallo di giorni (indici inclusi) rispetto a primoGiorno. */
export interface Intervallo { da: number; a: number }

export interface Somma { scontrini: number; pezzi: number; venditeCent: number }

export interface Kpi {
  vendite: number;
  /** vendite / scontrini; null se non ci sono scontrini */
  scontrinoMedio: number | null;
  /** pezzi per scontrino (units per transaction); null se non ci sono scontrini */
  upt: number | null;
  scontrini: number;
  pezzi: number;
}

/**
 * Periodo corrente (gli ultimi N giorni con dati) e periodo di confronto, se esiste.
 * Con 7 e 28 giorni il confronto è il periodo precedente di pari ampiezza.
 * Con un giorno solo il confronto è lo stesso giorno della settimana precedente: confrontare un
 * giovedì con il mercoledì misurerebbe soprattutto la differenza tra i giorni della settimana.
 */
export function periodi(s: Snapshot, ampiezza: Ampiezza): { corrente: Intervallo; precedente: Intervallo | null } {
  const ultimo = giorniTra(s.primoGiorno, s.ultimoGiorno);
  if (ampiezza === null) return { corrente: { da: 0, a: ultimo }, precedente: null };
  if (ampiezza === 1) {
    return { corrente: { da: ultimo, a: ultimo }, precedente: ultimo - 7 >= 0 ? { da: ultimo - 7, a: ultimo - 7 } : null };
  }
  const da = Math.max(0, ultimo - ampiezza + 1);
  const corrente = { da, a: ultimo };
  const precedente = da - ampiezza >= 0 ? { da: da - ampiezza, a: da - 1 } : null;
  return { corrente, precedente };
}

function negoziAmmessi(s: Snapshot, canale: FiltroCanale, negozio: string | null): boolean[] {
  return s.negozi.map((n) => (canale === 'TUTTI' || n.canale === canale) && (negozio === null || n.codice === negozio));
}

export function somma(s: Snapshot, canale: FiltroCanale, negozio: string | null, i: Intervallo): Somma {
  const ammessi = negoziAmmessi(s, canale, negozio);
  const t: Somma = { scontrini: 0, pezzi: 0, venditeCent: 0 };
  for (const [giorno, n, scontrini, pezzi, cent] of s.righe) {
    if (giorno < i.da || giorno > i.a || !ammessi[n]) continue;
    t.scontrini += scontrini; t.pezzi += pezzi; t.venditeCent += cent;
  }
  return t;
}

export function kpiDa(t: Somma): Kpi {
  return {
    vendite: t.venditeCent / 100,
    scontrinoMedio: t.scontrini > 0 ? t.venditeCent / 100 / t.scontrini : null,
    upt: t.scontrini > 0 ? t.pezzi / t.scontrini : null,
    scontrini: t.scontrini,
    pezzi: t.pezzi
  };
}

/** Variazione relativa (0,05 = +5%); null se manca uno dei due valori o il precedente è zero. */
export function variazione(corrente: number | null, precedente: number | null | undefined): number | null {
  if (corrente === null || precedente === null || precedente === undefined || precedente === 0) return null;
  return (corrente - precedente) / precedente;
}

export interface PuntoGiornaliero { data: string; vendite: number }

/** Vendite per giorno nell'intervallo; i giorni senza righe valgono zero. */
export function serieGiornaliera(s: Snapshot, canale: FiltroCanale, negozio: string | null, i: Intervallo): PuntoGiornaliero[] {
  const ammessi = negoziAmmessi(s, canale, negozio);
  const cent = Array.from({ length: i.a - i.da + 1 }, () => 0);
  for (const [giorno, n, , , c] of s.righe) {
    if (giorno >= i.da && giorno <= i.a && ammessi[n]) cent[giorno - i.da] += c;
  }
  return cent.map((c, k) => ({ data: dataDelGiorno(s.primoGiorno, i.da + k), vendite: c / 100 }));
}

export interface RigaNegozio extends Kpi { codice: string; nome: string; canale: Canale }

/** KPI per negozio nell'intervallo, ordinati per vendite decrescenti. Rispetta solo il filtro di canale. */
export function perNegozio(s: Snapshot, canale: FiltroCanale, i: Intervallo): RigaNegozio[] {
  return s.negozi
    .filter((n) => canale === 'TUTTI' || n.canale === canale)
    .map((n) => ({ codice: n.codice, nome: n.nome, canale: n.canale, ...kpiDa(somma(s, canale, n.codice, i)) }))
    .sort((x, y) => y.vendite - x.vendite || x.codice.localeCompare(y.codice));
}
