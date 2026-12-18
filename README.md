# KPI in tasca

> **Esercizio didattico.** Dashboard vendite per negozio, installabile sul telefono come PWA.
> I dati sono **sintetici** (generati dal progetto retail-analytics) e gli importi sono al netto di IVA:
> i numeri non descrivono un'azienda reale. Il valore dell'esercizio sta nel percorso del dato,
> nella gestione della copia locale e nelle verifiche, non nelle conclusioni di business.

*Abstract (EN): a small offline-capable PWA sales dashboard built as a learning exercise. Synthetic data only.*

## Stato

| Fase | Contenuto | Stato |
|---|---|---|
| 0 | Scheletro PWA: Vite, React, TypeScript, manifest, service worker, icone | fatta |
| 1 | Pipeline dei dati: esportazione, snapshot JSON, riconciliazione | fatta |
| 2 | Dashboard: 3 KPI, 2 grafici, filtri | fatta |
| 3 | Dati consultabili offline, età dei dati, avviso di nuova versione | da fare |
| 4 | Test offline completi e prova su iPhone | da fare |
| 5 | Documentazione finale | da fare |

Oggi, senza rete, la pagina si apre ma i dati non compaiono: arrivano con la fase 3.

## Percorso del dato

```
MySQL (retail-analytics)  ->  export/esporta.ps1  ->  data/aggregati_negozio_giorno.tsv
        ->  pipeline/genera_snapshot.py (DuckDB, Pydantic)  ->  public/data/snapshot.json  ->  PWA
```

A ogni passaggio i totali (righe, scontrini, pezzi, vendite) vengono confrontati con quelli del
database. Le vendite viaggiano in centesimi, come numeri interi, perché le somme fatte dal
browser restino esatte.

## Comandi

```
npm install            # una volta
npm run dev            # sviluppo, http://localhost:5174
npm test               # test dei KPI (Vitest)
npm run build:pages    # build per GitHub Pages (base /kpi-in-tasca/)
python e2e/verifica.py # verifica nel browser della build (richiede playwright)
```

Aggiornare i dati (richiede il database di retail-analytics in funzione):

```
powershell -ExecutionPolicy Bypass -File .\export\esporta.ps1
cd pipeline
uv run genera_snapshot.py
uv run pytest
```

## KPI

| KPI | Formula |
|---|---|
| Vendite | somma degli importi degli scontrini completati, al netto di IVA |
| Scontrino medio | vendite / numero di scontrini |
| UPT | pezzi / numero di scontrini |

La variazione confronta il periodo scelto con il periodo precedente di pari durata.

## Licenza

MIT.
