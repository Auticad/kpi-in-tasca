# KPI in tasca

> **Esercizio didattico.** Dashboard vendite per negozio, installabile sul telefono come PWA e
> consultabile senza rete. I dati sono **sintetici** (generati dal progetto [retail-analytics-omnichannel](https://github.com/Auticad/retail-analytics-omnichannel)) e gli
> importi sono al netto di IVA: i numeri non descrivono un'azienda reale. Il valore dell'esercizio
> sta nel percorso del dato, nella gestione della copia locale e nelle verifiche, non nelle
> conclusioni di business.

*Abstract (EN): a small offline-capable PWA sales dashboard built as a learning exercise.
Data pipeline with reconciliation, network-first data with a saved copy, data-freshness rule tied
to the real load cycle, update prompt, automated offline tests. Synthetic data only.*

**Demo:** https://auticad.github.io/kpi-in-tasca/

**Risultato:** una dashboard che si apre anche senza rete, dichiara da dove arrivano i dati e quanto sono vecchi, e rifiuta uno snapshot i cui totali non tornano.

**Avvio in un comando:** `npm install && npm run dev` (poi http://localhost:5174).

<p>
  <img src="docs/stati-dei-dati.gif" alt="Tre stati: dati aggiornati, copia salvata senza rete, dati vecchi" width="260">
  <img src="docs/nuova-versione.png" alt="Avviso di nuova versione" width="260">
</p>

La demo mostra l'ultima esportazione pubblicata. I dati cambiano solo quando viene lanciato
`aggiorna-dati.ps1`: se non lo è stato da qualche giorno, l'avviso «Dati vecchi» è il
comportamento atteso, non un errore.

## Che cosa dimostra

| Tema | Come |
|---|---|
| Percorso del dato | MySQL → file esportato → snapshot JSON → pagina, con gli stessi totali a ogni passaggio |
| Dati senza rete | prima la rete, in mancanza la copia salvata; la pagina dichiara sempre da dove arrivano i dati |
| Età dei dati | regola legata al ciclo reale di caricamento (ogni sera alle 19:00 arrivano le vendite del giorno prima) |
| Aggiornamento dell'app | una versione nuova aspetta il consenso: avviso e pulsante «Aggiorna» |
| Verifiche | test della pipeline, test dei KPI e prova nel browser con rete spenta e orologio fissato |

## Percorso del dato

```
MySQL (retail-analytics-omnichannel)  ->  export/esporta.ps1  ->  data/aggregati_negozio_giorno.tsv
        ->  pipeline/genera_snapshot.py (DuckDB, Pydantic)  ->  public/data/snapshot.json  ->  PWA
```

Riconciliazione dell'esportazione del 17/12/2026 (90 giorni, 13 negozi):

| Misura | Database | File esportato | Snapshot | Pagina |
|---|---|---|---|---|
| Scontrini | 152.192 | 152.192 | 152.192 | usati nei KPI |
| Pezzi | 328.841 | 328.841 | 328.841 | usati nei KPI |
| Vendite | 8.493.110,25 | 8.493.110,25 | 849.311.025 centesimi | 8.493.110 € |

Le vendite viaggiano in centesimi, come numeri interi, perché le somme fatte dal browser restino
esatte. Lo snapshot contiene i propri totali di controllo: la pagina rifiuta un file le cui righe
non sommano a quei totali.

## KPI

| KPI | Formula |
|---|---|
| Vendite | somma degli importi degli scontrini completati, al netto di IVA |
| Scontrino medio | vendite / numero di scontrini |
| UPT | pezzi / numero di scontrini |

Periodi: ultimo giorno, 7 giorni, 28 giorni, tutto. La variazione confronta il periodo scelto con
il periodo precedente di pari durata; per l'ultimo giorno il confronto è con lo stesso giorno
della settimana precedente, per non misurare la differenza tra i giorni della settimana.

<img src="docs/dashboard.png" alt="La dashboard su telefono: KPI, andamento giornaliero, vendite per negozio" width="300">

## Dati senza rete e età dei dati

- **Applicazione** (pagina, JavaScript, CSS, icone): salvata dal service worker in una cache che
  porta il codice della versione.
- **Dati**: salvati dalla pagina in una cache separata, che gli aggiornamenti dell'app non
  cancellano. Si salva solo uno snapshot valido. Se la rete non risponde entro 6 secondi si usa
  la copia.
- **Età dei dati**: prima delle 19:00 (ora di Roma) l'ultimo giorno atteso è l'altro ieri, dalle
  19:00 è ieri. Zero giorni mancanti: «aggiornati»; uno: «in ritardo»; due o più: «vecchi».
  La regola vale per il ciclo di questi dati, non è una soglia universale.

## Decisioni di progetto

| Decisione | Perché | Compromesso |
|---|---|---|
| Snapshot JSON pubblicato, nessun collegamento al database | Il sito sta su GitHub Pages e non può raggiungere un database che gira su un PC; uno snapshot statico si verifica e si apre anche senza rete | I dati cambiano solo quando si pubblica un nuovo snapshot (`aggiorna-dati.ps1`) |
| Vendite in centesimi, come interi | Le somme fatte dal browser restano esatte, senza errori di arrotondamento dei decimali | La conversione in euro avviene solo al momento di mostrare il valore |
| Totali di controllo dentro lo snapshot | Un file troncato o alterato non deve produrre numeri plausibili ma sbagliati | La pagina scarta il file e ripiega sull'ultima copia valida |
| Prima la rete, poi la copia salvata, con attesa massima di 6 secondi | Su una rete lenta l'app non resta appesa, e senza rete mostra l'ultimo dato visto | Il dato può essere vecchio: per questo la pagina dichiara sempre se arriva dalla rete o dalla copia |
| Dati in una cache separata da quella del codice | Un aggiornamento dell'app elimina le cache delle versioni precedenti, mai la copia dei dati: il service worker non intercetta `data/` | Due cache da tenere distinte e due punti da testare |
| Nuova versione dell'app solo con il consenso di chi la usa | Una pagina aperta non si trova con file in parte vecchi e in parte nuovi | Serve un tocco su «Aggiorna» prima che la versione nuova sia attiva |
| Età dei dati calcolata sull'ora di Roma e sul ciclo delle 19:00 | Un dato è «vecchio» rispetto a quando se ne aspetta uno nuovo: prima delle 19:00 il giorno precedente non è ancora stato caricato, e contarlo come mancante darebbe un falso allarme | La regola vale per questo ciclo di caricamento, non è una soglia universale |
| Grafici caricati a parte, dopo l'avvio | Recharts e le sue dipendenze sono circa due terzi del JavaScript: tenerli fuori dal file iniziale lascia al telefono meno codice da leggere prima di mostrare i KPI. La richiesta parte subito, in parallelo a quella dei dati, e un segnaposto della stessa altezza evita spostamenti di pagina | Un file in più da tenere nella copia offline: l'elenco dei file generati lo scrive la build nel service worker, e un controllo del browser verifica che i grafici si disegnino a rete spenta |
| Solo gli stili di Tabler che l'app usa | Il CSS completo pesa 790 kB (98 compressi) e blocca il disegno della pagina finché non è letto; nella build restano le regole che il codice può usare (circa 66 kB, 11 compressi) | Un nuovo componente di Tabler va scritto nel codice perché i suoi stili vengano tenuti; se una classe non è citata nel codice il suo stile non viene incluso e non compare alcun errore: dopo ogni modifica dell'interfaccia va controllata a vista |
| Recharts mantenuto, pur con il suo peso | Linea, barre, assi e suggerimenti al tocco funzionano senza scrivere codice di disegno, e i controlli del browser verificano proprio gli elementi che la libreria produce | Recharts e le sue dipendenze sono circa due terzi del JavaScript: su un telefono simulato il Total Blocking Time resta tra 0,9 e 1,1 secondi (vedi «Qualità misurata») |

## Comandi

```
npm install            # una volta
npm run dev            # sviluppo, http://localhost:5174 (senza service worker)
npm test               # test di KPI, età dei dati e caricamento (Vitest)
npm run build:pages    # build per GitHub Pages (base /kpi-in-tasca/)
python e2e/verifica.py # prova nel browser della build (richiede playwright)
```

Aggiornare i dati pubblicati (richiede il database di retail-analytics in funzione):

```
powershell -ExecutionPolicy Bypass -File .\aggiorna-dati.ps1
```

Lo script esporta gli aggregati, genera lo snapshot e, solo se i dati sono cambiati, fa commit
e push del file. Il sito non è collegato al database: i dati arrivano all'app quando viene
pubblicato un nuovo snapshot. Con `-SenzaPush` si ferma prima di commit e push.

I test usano una copia congelata dell'esportazione (`tests/fixtures`): restano validi anche
dopo aver rigenerato i dati pubblicati.

## Verifiche

| Livello | Che cosa controlla | Numero |
|---|---|---|
| Pipeline (pytest) | totali, periodo, righe duplicate o negative rifiutate, snapshot stabile | 9 test |
| Logica (Vitest) | KPI, periodi, età dei dati, rete e copia salvata | 30 test |
| Browser (Playwright, Chrome) | valori a schermo, filtri, 390 px, rete spenta, dati vecchi, primo avvio, aggiornamento | 57 controlli |

## Qualità misurata

Lighthouse in modalità mobile (telefono simulato, rete lenta, primo caricamento a freddo) sul sito
pubblicato, il 19/12/2026, quattro prove dopo l'ultimo rilascio:

| Categoria | Risultato |
|---|---|
| Prestazioni | 76–78 |
| Accessibilità | 100 |
| Best practice | 100 |
| SEO | 100 |

Metriche delle prestazioni: First Contentful Paint 0,8–0,9 s, Largest Contentful Paint 1,9–2,2 s,
Speed Index 1,1–1,5 s, spostamenti di layout 0, **Total Blocking Time 890–1100 ms**.

Il punto debole è l'ultimo valore: il codice dei grafici (Recharts, circa 124 kB compressi) gira subito
dopo il primo disegno e blocca il telefono simulato per circa un secondo. Prima della separazione dei
grafici dal file iniziale le prove davano 63 e 76, con FCP 1,3–1,4 s e LCP 3,2–3,5 s. Calcolando il punteggio
con le costanti di Lighthouse, a parità delle altre metriche servirebbe un blocco sotto circa 580 ms per
arrivare a 85 e sotto circa 400 ms per arrivare a 90: l'unica via sarebbe sostituire Recharts con grafici
scritti nel progetto, scelta rimandata (vedi «Decisioni di progetto»). Dopo il primo caricamento l'app si
apre dalla copia salvata nel telefono, senza rete.

## Limiti

- Dati sintetici e molto omogenei tra i negozi: non se ne ricavano conclusioni di business.
- Safari può cancellare i dati salvati di un sito non usato per settimane: in quel caso l'app
  chiede di ricollegarsi una volta.
- Nessuna notifica e nessuna sincronizzazione in background: i dati si aggiornano quando l'app
  viene aperta o con «Aggiorna dati».
- Il manifest non contiene `screenshots`: Chrome offre l'installazione semplice, senza l'anteprima estesa.
- File dell'applicazione: circa 211 kB compressi in tutto. All'avvio ne servono circa 87 (pagina, stili e codice
  dell'app); i grafici (Recharts, circa 124 kB) si scaricano a parte e restano salvati per l'uso offline.

## Struttura

```
src/lib/        snapshot, kpi, formato, freschezza, dati, aggiornamento
src/components/ Kpi, Andamento, PerNegozio, TabellaNegozi, Differito (grafici caricati in differita)
public/         manifest, service worker, icone, data/snapshot.json
pipeline/       genera_snapshot.py e test
export/         script e query di esportazione
tests/          test Vitest e dati congelati
e2e/            prova nel browser
```

## Licenza

MIT.
