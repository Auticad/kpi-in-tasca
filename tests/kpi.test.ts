import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kpiDa, perNegozio, periodi, serieGiornaliera, somma, variazione } from '../src/lib/kpi';
import { dataDelGiorno, giorniTra, validaSnapshot, type Snapshot } from '../src/lib/snapshot';
import { fmtData, fmtDataOra, fmtEuro2, fmtPerc } from '../src/lib/formato';

// Snapshot congelato (esportazione del 17/12/2026): i valori attesi non cambiano quando si rigenerano i dati.
const grezzo = JSON.parse(readFileSync(new URL('./fixtures/snapshot.json', import.meta.url), 'utf-8'));
const s = validaSnapshot(grezzo);
const tutto = periodi(s, null).corrente;

describe('riconciliazione con il database (totali del 17/12/2026)', () => {
  it('tutto il periodo, tutti i canali', () => {
    const t = somma(s, 'TUTTI', null, tutto);
    expect(t).toEqual({ scontrini: 152192, pezzi: 328841, venditeCent: 849311025 });
    expect(kpiDa(t).vendite).toBe(8493110.25);
  });
  it('negozi più online danno il totale', () => {
    const negozi = somma(s, 'STORE', null, tutto), online = somma(s, 'ONLINE', null, tutto);
    expect(negozi.venditeCent + online.venditeCent).toBe(849311025);
    expect(online.venditeCent).toBe(82762583); // WEB01: 827.625,83 nel file esportato
  });
  it('un negozio: Milano Duomo', () => {
    const k = kpiDa(somma(s, 'TUTTI', 'MI01', tutto));
    expect(k.vendite).toBe(1193141.4);
    expect(k.scontrinoMedio!.toFixed(2)).toBe('57.04');
    expect(k.upt!.toFixed(2)).toBe('2.14');
  });
});

describe('periodi', () => {
  it('ultimi 7 giorni e periodo precedente', () => {
    const p = periodi(s, 7);
    expect(dataDelGiorno(s.primoGiorno, p.corrente.da)).toBe('2026-12-09');
    expect(dataDelGiorno(s.primoGiorno, p.corrente.a)).toBe('2026-12-15');
    expect(p.precedente).toEqual({ da: p.corrente.da - 7, a: p.corrente.da - 1 });
  });
  it('ultimo giorno: confronto con lo stesso giorno della settimana prima', () => {
    const p = periodi(s, 1);
    expect(dataDelGiorno(s.primoGiorno, p.corrente.da)).toBe('2026-12-15');
    expect(p.corrente.da).toBe(p.corrente.a);
    expect(dataDelGiorno(s.primoGiorno, p.precedente!.da)).toBe('2026-12-08');
    expect(p.precedente!.da).toBe(p.precedente!.a);
    // i KPI di un giorno sono la somma delle 13 righe di quel giorno
    const t = somma(s, 'TUTTI', null, p.corrente);
    const righe = s.righe.filter((r) => r[0] === p.corrente.a);
    expect(righe).toHaveLength(13);
    expect(t.venditeCent).toBe(righe.reduce((a, r) => a + r[4], 0));
  });
  it('ultimo giorno senza una settimana di storia: nessun confronto', () => {
    const corto: Snapshot = { ...s, ultimoGiorno: dataDelGiorno(s.primoGiorno, 5) };
    expect(periodi(corto, 1).precedente).toBeNull();
  });
  it('tutto il periodo non ha confronto', () => {
    expect(periodi(s, null).precedente).toBeNull();
    expect(tutto).toEqual({ da: 0, a: giorniTra(s.primoGiorno, s.ultimoGiorno) });
  });
  it('senza storia sufficiente il confronto manca', () => {
    const corto: Snapshot = { ...s, ultimoGiorno: dataDelGiorno(s.primoGiorno, 9) };
    expect(periodi(corto, 7).precedente).toBeNull();
  });
});

describe('serie e classifica', () => {
  it('la serie giornaliera somma come i KPI', () => {
    const p = periodi(s, 28).corrente;
    const serie = serieGiornaliera(s, 'STORE', null, p);
    expect(serie).toHaveLength(28);
    const cent = serie.reduce((a, x) => a + Math.round(x.vendite * 100), 0);
    expect(cent).toBe(somma(s, 'STORE', null, p).venditeCent);
  });
  it('la classifica è ordinata e rispetta il canale', () => {
    const r = perNegozio(s, 'TUTTI', tutto);
    expect(r).toHaveLength(13);
    expect(r[0].codice).toBe('MI01');
    expect(r.every((x, i) => i === 0 || r[i - 1].vendite >= x.vendite)).toBe(true);
    expect(perNegozio(s, 'STORE', tutto).some((x) => x.canale === 'ONLINE')).toBe(false);
  });
});

describe('variazione e formati', () => {
  it('variazione', () => {
    expect(variazione(110, 100)).toBeCloseTo(0.1);
    expect(variazione(110, 0)).toBeNull();
    expect(variazione(null, 100)).toBeNull();
    expect(variazione(10, null)).toBeNull();
  });
  it('formati italiani', () => {
    expect(fmtData('2026-12-15')).toBe('15/12/2026');
    expect(fmtDataOra('2026-12-17T10:00:21+01:00')).toBe('17/12/2026, 10:00');
    expect(fmtEuro2(57.04).replace(/\s/g, ' ')).toBe('57,04 €');
    expect(fmtPerc(0.051)).toBe('+5,1%');
    expect(fmtPerc(null)).toBe('n.d.');
  });
});

describe('validazione dello snapshot', () => {
  it('lo snapshot pubblicato è valido, qualunque sia la data di esportazione', () => {
    const pubblicato = validaSnapshot(JSON.parse(readFileSync(new URL('../public/data/snapshot.json', import.meta.url), 'utf-8')));
    const t = somma(pubblicato, 'TUTTI', null, periodi(pubblicato, null).corrente);
    expect(t.venditeCent).toBe(pubblicato.totali.venditeCent);
    expect(pubblicato.origine).toBe('sintetico');
  });
  it('rifiuta totali alterati', () => {
    const alterato = structuredClone(grezzo);
    alterato.totali.pezzi += 1;
    expect(() => validaSnapshot(alterato)).toThrow(/totali/);
  });
  it('rifiuta una versione sconosciuta e una riga fuori intervallo', () => {
    expect(() => validaSnapshot({ ...grezzo, schemaVersion: 2 })).toThrow(/versione/);
    const fuori = structuredClone(grezzo);
    fuori.righe[0][1] = 99;
    expect(() => validaSnapshot(fuori)).toThrow(/intervallo/);
  });
});
