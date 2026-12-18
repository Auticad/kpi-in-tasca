// Formati in italiano per importi, numeri, percentuali e date.
const euro0 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
const euro2 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dec2 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const intero = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const perc = new Intl.NumberFormat('it-IT', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const compatto = new Intl.NumberFormat('it-IT', { notation: 'compact', maximumFractionDigits: 1 });

export const fmtEuro = (v: number): string => euro0.format(v);
export const fmtEuro2 = (v: number | null): string => (v === null ? 'n.d.' : euro2.format(v));
export const fmtDec2 = (v: number | null): string => (v === null ? 'n.d.' : dec2.format(v));
export const fmtIntero = (v: number): string => intero.format(v);
export const fmtPerc = (v: number | null): string => (v === null ? 'n.d.' : perc.format(v));
export const fmtCompatto = (v: number): string => compatto.format(v);

/** 2026-12-15 -> 15/12/2026 */
export function fmtData(iso: string): string {
  const [a, m, g] = iso.slice(0, 10).split('-');
  return `${g}/${m}/${a}`;
}

/** 2026-12-15 -> 15/12 */
export function fmtDataBreve(iso: string): string {
  const [, m, g] = iso.slice(0, 10).split('-');
  return `${g}/${m}`;
}

/** Data e ora nel fuso di Roma: 17/12/2026, 10:00 */
export function fmtDataOra(iso: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(new Date(iso));
}
