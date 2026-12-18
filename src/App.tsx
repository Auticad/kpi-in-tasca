import { useEffect, useMemo, useState } from 'react';
import { Andamento } from './components/Andamento';
import { Kpi } from './components/Kpi';
import { COLORE, PerNegozio, TabellaNegozi } from './components/PerNegozio';
import { fmtData, fmtDataOra, fmtDec2, fmtEuro, fmtEuro2 } from './lib/formato';
import { kpiDa, perNegozio, periodi, serieGiornaliera, somma, variazione, type Ampiezza, type FiltroCanale } from './lib/kpi';
import { caricaSnapshot, dataDelGiorno, type Snapshot } from './lib/snapshot';

const URL_DATI = `${import.meta.env.BASE_URL}data/snapshot.json`;
const AMPIEZZE: { valore: Ampiezza; etichetta: string }[] = [
  { valore: 7, etichetta: '7 giorni' },
  { valore: 28, etichetta: '28 giorni' },
  { valore: null, etichetta: 'Tutto' }
];

type Stato = { fase: 'carico' } | { fase: 'errore'; messaggio: string } | { fase: 'pronto'; snapshot: Snapshot };

export function App() {
  const [stato, setStato] = useState<Stato>({ fase: 'carico' });
  useEffect(() => {
    let attivo = true;
    caricaSnapshot(URL_DATI)
      .then((snapshot) => { if (attivo) setStato({ fase: 'pronto', snapshot }); })
      .catch((e: unknown) => { if (attivo) setStato({ fase: 'errore', messaggio: e instanceof Error ? e.message : String(e) }); });
    return () => { attivo = false; };
  }, []);

  return (
    <>
      <header className="barra-alta">
        <h1>KPI in tasca</h1>
        <div className="sottotitolo">Vendite per negozio · <span data-testid="avviso-sintetici">dati sintetici</span></div>
      </header>
      <main className="contenuto">
        {stato.fase === 'carico' && <p className="messaggio" role="status">Carico i dati…</p>}
        {stato.fase === 'errore' && (
          <div className="messaggio" role="alert" data-testid="errore-dati">
            <p><b>Non riesco a leggere i dati.</b></p>
            <p>{stato.messaggio}</p>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>Riprova</button>
          </div>
        )}
        {stato.fase === 'pronto' && <Cruscotto s={stato.snapshot} />}
      </main>
    </>
  );
}

function Cruscotto({ s }: { s: Snapshot }) {
  const [ampiezza, setAmpiezza] = useState<Ampiezza>(28);
  const [canale, setCanale] = useState<FiltroCanale>('TUTTI');
  const [negozio, setNegozio] = useState<string | null>(null);

  const negoziDelCanale = useMemo(() => s.negozi.filter((n) => canale === 'TUTTI' || n.canale === canale), [s, canale]);
  // Cambiando canale, un negozio che non ne fa parte non può restare selezionato.
  const negozioValido = negozio !== null && negoziDelCanale.some((n) => n.codice === negozio) ? negozio : null;

  const v = useMemo(() => {
    const { corrente, precedente } = periodi(s, ampiezza);
    const ora = kpiDa(somma(s, canale, negozioValido, corrente));
    const prima = precedente ? kpiDa(somma(s, canale, negozioValido, precedente)) : null;
    return {
      corrente, ora, prima,
      serie: serieGiornaliera(s, canale, negozioValido, corrente),
      classifica: perNegozio(s, canale, corrente)
    };
  }, [s, ampiezza, canale, negozioValido]);

  const senzaConfronto = 'periodo precedente non disponibile';
  const dal = fmtData(dataDelGiorno(s.primoGiorno, v.corrente.da));
  const al = fmtData(dataDelGiorno(s.primoGiorno, v.corrente.a));
  const soggetto = negozioValido
    ? s.negozi.find((n) => n.codice === negozioValido)!.nome
    : canale === 'TUTTI' ? 'tutti i canali' : canale === 'STORE' ? 'negozi fisici' : 'canale online';
  const coloreLinea = negozioValido
    ? COLORE[s.negozi.find((n) => n.codice === negozioValido)!.canale]
    : canale === 'ONLINE' ? COLORE.ONLINE : COLORE.STORE;

  return (
    <>
      <p className="stato-dati" data-testid="stato-dati">
        Dati fino al <b data-testid="ultimo-giorno">{fmtData(s.ultimoGiorno)}</b> · esportati il{' '}
        <span data-testid="generato-il">{fmtDataOra(s.generatoIl)}</span> · importi al netto di IVA
      </p>

      <div className="filtri">
        <div className="periodo">
          <label id="et-periodo">Periodo</label>
          <div className="btn-group w-100" role="group" aria-labelledby="et-periodo">
            {AMPIEZZE.map((a) => (
              <button key={a.etichetta} type="button" data-testid={`periodo-${a.valore ?? 'tutto'}`}
                className={`btn ${ampiezza === a.valore ? 'btn-primary' : 'btn-outline-primary'}`}
                aria-pressed={ampiezza === a.valore} onClick={() => setAmpiezza(a.valore)}>
                {a.etichetta}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="f-canale">Canale</label>
          <select id="f-canale" className="form-select" data-testid="filtro-canale" value={canale}
            onChange={(e) => setCanale(e.target.value as FiltroCanale)}>
            <option value="TUTTI">Tutti</option>
            <option value="STORE">Negozi</option>
            <option value="ONLINE">Online</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-negozio">Negozio</label>
          <select id="f-negozio" className="form-select" data-testid="filtro-negozio" value={negozioValido ?? ''}
            onChange={(e) => setNegozio(e.target.value || null)}>
            <option value="">Tutti ({negoziDelCanale.length})</option>
            {negoziDelCanale.map((n) => <option key={n.codice} value={n.codice}>{n.nome}</option>)}
          </select>
        </div>
      </div>

      <section className="griglia-kpi" aria-label="Indicatori del periodo">
        <Kpi id="vendite" etichetta="Vendite" valore={fmtEuro(v.ora.vendite)}
          delta={variazione(v.ora.vendite, v.prima?.vendite)} senzaConfronto={senzaConfronto} />
        <Kpi id="scontrino" etichetta="Scontrino medio" valore={fmtEuro2(v.ora.scontrinoMedio)}
          delta={variazione(v.ora.scontrinoMedio, v.prima?.scontrinoMedio)} senzaConfronto={senzaConfronto} />
        <Kpi id="upt" etichetta="UPT (pezzi per scontrino)" valore={fmtDec2(v.ora.upt)}
          delta={variazione(v.ora.upt, v.prima?.upt)} senzaConfronto={senzaConfronto} />
      </section>

      <section className="riquadro">
        <h2>Vendite giornaliere</h2>
        <p className="nota" data-testid="nota-andamento">{soggetto} · dal {dal} al {al}</p>
        <Andamento serie={v.serie} colore={coloreLinea} />
      </section>

      <section className="riquadro">
        <h2>Vendite per negozio</h2>
        <p className="nota">dal {dal} al {al} · in ordine decrescente</p>
        {canale === 'TUTTI' && (
          <div className="legenda" data-testid="legenda-canali">
            <span><i style={{ background: COLORE.STORE }} />Negozio</span>
            <span><i style={{ background: COLORE.ONLINE }} />Online</span>
          </div>
        )}
        <PerNegozio righe={v.classifica} evidenziato={negozioValido} />
        <TabellaNegozi righe={v.classifica} />
      </section>

      <p className="piede">Esercizio didattico: {s.nota}</p>
    </>
  );
}
