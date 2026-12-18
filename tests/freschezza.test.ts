import { describe, expect, it } from 'vitest';
import { freschezza, oraDiRoma, ultimoGiornoAtteso } from '../src/lib/freschezza';

const il = (iso: string) => new Date(iso);

describe('ora di Roma', () => {
  it('inverno (UTC+1) ed estate (UTC+2)', () => {
    expect(oraDiRoma(il('2026-12-17T09:00:00Z'))).toEqual({ data: '2026-12-17', ora: 10 });
    expect(oraDiRoma(il('2026-07-01T22:30:00Z'))).toEqual({ data: '2026-07-02', ora: 0 });
  });
});

describe('ultimo giorno atteso (ciclo delle 19:00)', () => {
  it('prima delle 19:00 è l\'altro ieri', () => {
    expect(ultimoGiornoAtteso(il('2026-12-17T10:00:00+01:00'))).toBe('2026-12-15');
    expect(ultimoGiornoAtteso(il('2026-12-17T18:59:00+01:00'))).toBe('2026-12-15');
  });
  it('dalle 19:00 è ieri', () => {
    expect(ultimoGiornoAtteso(il('2026-12-17T19:00:00+01:00'))).toBe('2026-12-16');
    expect(ultimoGiornoAtteso(il('2026-12-17T23:59:00+01:00'))).toBe('2026-12-16');
  });
  it('a cavallo di mese e anno', () => {
    expect(ultimoGiornoAtteso(il('2027-01-01T08:00:00+01:00'))).toBe('2026-12-30');
    expect(ultimoGiornoAtteso(il('2027-03-01T20:00:00+01:00'))).toBe('2027-02-28');
  });
  it('conta l\'ora di Roma, non quella del dispositivo', () => {
    // le 18:30 UTC d'estate sono le 20:30 a Roma: il ciclo è già passato
    expect(ultimoGiornoAtteso(il('2026-07-10T18:30:00Z'))).toBe('2026-07-09');
  });
});

describe('stato dei dati', () => {
  const ultimo = '2026-12-15';
  it('aggiornati la mattina del 17', () => {
    expect(freschezza(ultimo, il('2026-12-17T10:00:00+01:00'))).toEqual({ stato: 'aggiornati', atteso: '2026-12-15', giorniMancanti: 0 });
  });
  it('in ritardo la sera del 17, se il ciclo non ha caricato il 16', () => {
    expect(freschezza(ultimo, il('2026-12-17T19:30:00+01:00'))).toEqual({ stato: 'in-ritardo', atteso: '2026-12-16', giorniMancanti: 1 });
  });
  it('vecchi dal 18 sera in poi', () => {
    expect(freschezza(ultimo, il('2026-12-18T19:30:00+01:00')).stato).toBe('vecchi');
    expect(freschezza(ultimo, il('2026-12-25T12:00:00+01:00'))).toEqual({ stato: 'vecchi', atteso: '2026-12-23', giorniMancanti: 8 });
  });
  it('dati più recenti dell\'atteso restano aggiornati', () => {
    expect(freschezza('2026-12-17', il('2026-12-17T10:00:00+01:00')).giorniMancanti).toBe(0);
  });
});
