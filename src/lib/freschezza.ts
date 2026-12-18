// Età dei dati rispetto al ciclo di caricamento reale di retail-analytics:
// ogni sera alle 19:00 (ora di Roma) vengono caricate le vendite del giorno precedente.
//   prima delle 19:00 del giorno D  -> l'ultimo giorno atteso è D-2
//   dalle 19:00 del giorno D        -> l'ultimo giorno atteso è D-1
// La regola vale per questi dati: non è una soglia universale.
import { dataDelGiorno, giorniTra } from './snapshot';

export const ORA_CICLO = 19;
export type StatoFreschezza = 'aggiornati' | 'in-ritardo' | 'vecchi';

export interface Freschezza {
  stato: StatoFreschezza;
  /** ultimo giorno che dovrebbe essere presente (aaaa-mm-gg) */
  atteso: string;
  /** giorni mancanti rispetto all'atteso (0 se i dati sono aggiornati) */
  giorniMancanti: number;
}

const formatoRoma = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23'
});

/** Data (aaaa-mm-gg) e ora (0-23) di un istante nel fuso di Roma, ora legale compresa. */
export function oraDiRoma(istante: Date): { data: string; ora: number } {
  const p = Object.fromEntries(formatoRoma.formatToParts(istante).map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, ora: Number(p.hour) };
}

export function ultimoGiornoAtteso(istante: Date): string {
  const { data, ora } = oraDiRoma(istante);
  return dataDelGiorno(data, ora >= ORA_CICLO ? -1 : -2);
}

export function freschezza(ultimoGiorno: string, istante: Date): Freschezza {
  const atteso = ultimoGiornoAtteso(istante);
  const giorniMancanti = Math.max(0, giorniTra(ultimoGiorno, atteso));
  const stato: StatoFreschezza = giorniMancanti === 0 ? 'aggiornati' : giorniMancanti === 1 ? 'in-ritardo' : 'vecchi';
  return { stato, atteso, giorniMancanti };
}
