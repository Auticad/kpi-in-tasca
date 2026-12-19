import { lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ALTEZZA_ANDAMENTO, altezzaClassifica, COLORE } from './components/comuni';
import { Differito } from './components/Differito';
import { Kpi } from './components/Kpi';
import { TabellaNegozi } from './components/TabellaNegozi';
import { fmtData, fmtDataOra, fmtDec2, fmtEuro, fmtEuro2 } from './lib/formato';
import { kpiDa, perNegozio, periodi, serieGiornaliera, somma, variazione, type Ampiezza, type FiltroCanale } from './lib/kpi';
import { applicaNuovaVersione, suNuovaVersione } from './lib/aggiornamento';
import { NessunDato, ottieniSnapshot, type Provenienza } from './lib/dati';
import { freschezza } from './lib/freschezza';
import { dataDelGiorno, type Snapshot } from './lib/snapshot';

// I grafici (Recharts) si scaricano a parte. La richiesta parte subito, in parallelo a quella dei dati:
// così quando i dati arrivano il file dei grafici è già in viaggio, o già arrivato.
const caricaGrafici = () => import('./components/grafici');
const Andamento = lazy(() => caricaGrafici().then((m) => ({ default: m.Andamento })));
const PerNegozio = lazy(() => caricaGrafici().then((m) => ({ default: m.PerNegozio })));
void caricaGrafici().catch(() => undefined); // un eventuale errore lo gestisce Differito al momento del disegno

const URL_DATI = `${import.meta.env.BASE_URL}data/snapshot.json`;
const AMPIEZZE: { valore: Ampiezza; etichetta: string }[] = [
  { valore: 1, etichetta: 'Ultimo giorno' },
  { valore: 7, etichetta: '7 giorni' },
  { valore: 28, etichetta: '28 giorni' },
  { valore: null, etichetta: 'Tutto' }
];

type Stato =
  | { fase: 'carico' }
  | { fase: 'errore'; primoAvvio: boolean; messaggio: string }
  | { fase: 'pronto'; snapshot: Snapshot; provenienza: Provenienza };

/** L'istante corrente, riletto ogni minuto e quando l'app torna in primo piano. */
function useAdesso(): Date {
  const [adesso, setAdesso] = useState(() => new Date());
  useEffect(() => {
    const aggiorna = () => setAdesso(new Date());
    const timer = setInterval(aggiorna, 60_000);
    document.addEventListener('visibilitychange', aggiorna);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', aggiorna); };
  }, []);
  return adesso;
}

export function App() {
  const [stato, setStato] = useState<Stato>({ fase: 'carico' });
  const [inCorso, setInCorso] = useState(false);
  const [nuovaVersione, setNuovaVersione] = useState(false);

  const carica = useCallback(async () => {
    setInCorso(true);
    try {
      const esito = await ottieniSnapshot(URL_DATI);
      setStato({ fase: 'pronto', ...esito });
    } catch (e) {
      // Se sullo schermo ci sono già dei dati, un tentativo fallito non li toglie.
      setStato((prima) => prima.fase === 'pronto' ? { ...prima, provenienza: 'copia' } : {
        fase: 'errore', primoAvvio: e instanceof NessunDato, messaggio: e instanceof NessunDato ? e.causa : String(e)
      });
    } finally {
      setInCorso(false);
    }
  }, []);

  useEffect(() => {
    void carica();
    const tornataLaRete = () => { void carica(); };
    window.addEventListener('online', tornataLaRete);
    return () => window.removeEventListener('online', tornataLaRete);
  }, [carica]);
  useEffect(() => suNuovaVersione(setNuovaVersione), []);

  return (
    <>
      <header className="barra-alta">
        <h1>KPI in tasca</h1>
        <div className="sottotitolo">Vendite per negozio · <span data-testid="avviso-sintetici">dati sintetici</span></div>
      </header>
      {nuovaVersione && (
        <div className="striscia nuova-versione" role="status" data-testid="nuova-versione">
          <span>È disponibile una nuova versione dell'app.</span>
          <button className="btn btn-sm btn-light" data-testid="applica-versione" onClick={applicaNuovaVersione}>Aggiorna</button>
        </div>
      )}
      <main className="contenuto">
        {stato.fase === 'carico' && <p className="messaggio" role="status">Carico i dati…</p>}
        {stato.fase === 'errore' && (
          <div className="messaggio" role="alert" data-testid="errore-dati">
            {stato.primoAvvio ? (
              <>
                <p><b>Nessun dato salvato su questo dispositivo.</b></p>
                <p>Per vedere i dati senza rete, l'app deve averli scaricati almeno una volta. Collegati e riprova.</p>
              </>
            ) : (
              <>
                <p><b>Non riesco a leggere i dati.</b></p>
                <p>{stato.messaggio}</p>
              </>
            )}
            <button className="btn btn-primary" data-testid="riprova" disabled={inCorso} onClick={() => void carica()}>
              {inCorso ? 'Carico…' : 'Riprova'}
            </button>
          </div>
        )}
        {stato.fase === 'pronto' && (
          <>
            <StatoDati s={stato.snapshot} provenienza={stato.provenienza} inCorso={inCorso} suAggiorna={() => void carica()} />
            <Cruscotto s={stato.snapshot} />
          </>
        )}
      </main>
    </>
  );
}

const ETICHETTE = {
  aggiornati: { simbolo: '✓', testo: () => 'Dati aggiornati' },
  'in-ritardo': { simbolo: '!', testo: () => 'Dati in ritardo di un giorno' },
  vecchi: { simbolo: '✕', testo: (n: number) => `Dati vecchi: mancano ${n} giorni` }
} as const;

interface PropsStato { s: Snapshot; provenienza: Provenienza; inCorso: boolean; suAggiorna: () => void }

/** Da dove arrivano i dati (rete o copia salvata) e quanto sono vecchi rispetto al ciclo delle 19:00. */
function StatoDati({ s, provenienza, inCorso, suAggiorna }: PropsStato) {
  const adesso = useAdesso();
  const f = freschezza(s.ultimoGiorno, adesso);
  const e = ETICHETTE[f.stato];
  return (
    <section className="stato-dati" aria-label="Stato dei dati">
      {provenienza === 'copia' && (
        <div className="striscia copia" role="status" data-testid="avviso-copia">
          Senza rete: stai vedendo la copia salvata su questo dispositivo.
        </div>
      )}
      <div className="riga-stato">
        <span className={`pillola ${f.stato}`} data-testid="freschezza" data-stato={f.stato}>
          <span aria-hidden="true">{e.simbolo}</span> {e.testo(f.giorniMancanti)}
        </span>
        <button className="btn btn-sm btn-outline-primary" data-testid="aggiorna-dati" disabled={inCorso} onClick={suAggiorna}>
          {inCorso ? 'Carico…' : 'Aggiorna dati'}
        </button>
      </div>
      <p className="dettaglio-stato" data-testid="stato-dati">
        Dati fino al <b data-testid="ultimo-giorno">{fmtData(s.ultimoGiorno)}</b>
        {f.stato !== 'aggiornati' && <> (attesi fino al <span data-testid="giorno-atteso">{fmtData(f.atteso)}</span>)</>}
        {' '}· esportati il <span data-testid="generato-il">{fmtDataOra(s.generatoIl)}</span> · importi al netto di IVA
      </p>
    </section>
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
      // Un giorno solo non fa un andamento: il grafico mostra anche i sei giorni prima, per contesto.
      serie: serieGiornaliera(s, canale, negozioValido, ampiezza === 1 ? { da: Math.max(0, corrente.a - 6), a: corrente.a } : corrente),
      classifica: perNegozio(s, canale, corrente)
    };
  }, [s, ampiezza, canale, negozioValido]);

  const unGiorno = ampiezza === 1;
  const senzaConfronto = unGiorno ? 'confronto non disponibile' : 'periodo precedente non disponibile';
  const rispettoA = unGiorno ? 'su 7 giorni prima' : 'sul periodo precedente';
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
      <div className="filtri">
        <div className="periodo">
          <label id="et-periodo">Periodo</label>
          <div className="btn-group w-100" role="group" aria-labelledby="et-periodo">
            {AMPIEZZE.map((a) => (
              <button key={a.etichetta} type="button" data-testid={`periodo-${a.valore ?? 'tutto'}`}
                className={`btn px-1 ${ampiezza === a.valore ? 'btn-primary' : 'btn-outline-primary'}`}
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
          delta={variazione(v.ora.vendite, v.prima?.vendite)} senzaConfronto={senzaConfronto} rispettoA={rispettoA} />
        <Kpi id="scontrino" etichetta="Scontrino medio" valore={fmtEuro2(v.ora.scontrinoMedio)}
          delta={variazione(v.ora.scontrinoMedio, v.prima?.scontrinoMedio)} senzaConfronto={senzaConfronto} rispettoA={rispettoA} />
        <Kpi id="upt" etichetta="UPT (pezzi per scontrino)" valore={fmtDec2(v.ora.upt)}
          delta={variazione(v.ora.upt, v.prima?.upt)} senzaConfronto={senzaConfronto} rispettoA={rispettoA} />
      </section>

      <section className="riquadro">
        <h2>Vendite giornaliere</h2>
        <p className="nota" data-testid="nota-andamento">
          {soggetto} · {unGiorno ? `${al} e i sei giorni precedenti, per contesto` : `dal ${dal} al ${al}`}
        </p>
        <Differito altezza={ALTEZZA_ANDAMENTO}>
          <Andamento serie={v.serie} colore={coloreLinea} evidenziaUltimo={unGiorno} />
        </Differito>
      </section>

      <section className="riquadro">
        <h2>Vendite per negozio</h2>
        <p className="nota" data-testid="nota-negozi">{unGiorno ? `il ${al}` : `dal ${dal} al ${al}`} · in ordine decrescente</p>
        {canale === 'TUTTI' && (
          <div className="legenda" data-testid="legenda-canali">
            <span><i style={{ background: COLORE.STORE }} />Negozio</span>
            <span><i style={{ background: COLORE.ONLINE }} />Online</span>
          </div>
        )}
        <Differito altezza={altezzaClassifica(v.classifica.length)}>
          <PerNegozio righe={v.classifica} evidenziato={negozioValido} />
        </Differito>
        <TabellaNegozi righe={v.classifica} />
      </section>

      <p className="piede">
        Esercizio didattico: {s.nota} La demo pubblica mostra un'esportazione fissa: l'avviso di dati vecchi è il comportamento atteso.
      </p>
    </>
  );
}
