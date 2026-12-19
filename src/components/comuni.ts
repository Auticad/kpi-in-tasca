/* Costanti condivise tra l'app e i grafici. Stanno fuori dai grafici perché questi si caricano in
   differita (vedi grafici.ts): l'app deve poterle usare subito, senza trascinarsi dietro Recharts. */

export const COLORE = { STORE: 'var(--serie-negozi)', ONLINE: 'var(--serie-online)' } as const;

/** Altezza del grafico dell'andamento, in pixel. */
export const ALTEZZA_ANDAMENTO = 220;

/** Altezza del grafico per negozio: cresce con il numero di negozi. */
export function altezzaClassifica(negozi: number): number {
  return Math.max(120, negozi * 26 + 30);
}
