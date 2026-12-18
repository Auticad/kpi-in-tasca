"""Genera lo snapshot JSON della PWA dagli aggregati negozio/giorno esportati da retail-analytics.

Uso (dalla cartella pipeline):
    uv run genera_snapshot.py
    uv run genera_snapshot.py --ingresso ..\\data\\aggregati_negozio_giorno.tsv --uscita ..\\public\\data\\snapshot.json

Che cosa fa:
  1. legge il file TSV con DuckDB e controlla la struttura (niente duplicati, niente valori non positivi);
  2. costruisce uno snapshot compatto: negozi in una tabella, righe come array, vendite in centesimi;
  3. valida il risultato con Pydantic e verifica che i totali dello snapshot coincidano con quelli del file.

Le vendite sono in centesimi (numeri interi) per evitare errori di arrotondamento nelle somme fatte dal
browser. I dati sono sintetici e gli importi sono al netto di IVA.
"""

from __future__ import annotations

import argparse
import json
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

import duckdb
from pydantic import BaseModel, ConfigDict, Field, model_validator

RADICE = Path(__file__).resolve().parent.parent
INGRESSO = RADICE / "data" / "aggregati_negozio_giorno.tsv"
USCITA = RADICE / "public" / "data" / "snapshot.json"
VERSIONE_SCHEMA = 1
ROMA = ZoneInfo("Europe/Rome")

COLONNE_TSV = {
    "data": "DATE",
    "negozio_codice": "VARCHAR",
    "negozio_nome": "VARCHAR",
    "citta": "VARCHAR",
    "canale": "VARCHAR",
    "scontrini": "BIGINT",
    "pezzi": "BIGINT",
    "vendite": "DECIMAL(14,2)",
}


class Negozio(BaseModel):
    model_config = ConfigDict(extra="forbid")
    codice: str = Field(min_length=1)
    nome: str = Field(min_length=1)
    citta: str
    canale: Literal["STORE", "ONLINE"]


class Totali(BaseModel):
    model_config = ConfigDict(extra="forbid")
    righe: int = Field(gt=0)
    negozi: int = Field(gt=0)
    giorni: int = Field(gt=0)
    scontrini: int = Field(gt=0)
    pezzi: int = Field(gt=0)
    venditeCent: int = Field(gt=0)


class Snapshot(BaseModel):
    """Contratto tra la pipeline e la PWA: la stessa struttura e' descritta in src/lib/snapshot.ts."""

    model_config = ConfigDict(extra="forbid")
    schemaVersion: Literal[1]
    generatoIl: datetime
    origine: Literal["sintetico"]
    nota: str
    valuta: Literal["EUR"]
    nettoIva: Literal[True]
    primoGiorno: date
    ultimoGiorno: date
    negozi: list[Negozio]
    colonne: list[str]
    righe: list[tuple[int, int, int, int, int]]
    totali: Totali

    @model_validator(mode="after")
    def coerenza(self) -> Snapshot:
        if self.colonne != ["giorno", "negozio", "scontrini", "pezzi", "venditeCent"]:
            raise ValueError("colonne inattese")
        if self.generatoIl.tzinfo is None:
            raise ValueError("generatoIl deve avere il fuso orario")
        giorni_max = (self.ultimoGiorno - self.primoGiorno).days
        visti: set[tuple[int, int]] = set()
        for giorno, negozio, scontrini, pezzi, cent in self.righe:
            if not (0 <= giorno <= giorni_max and 0 <= negozio < len(self.negozi)):
                raise ValueError(f"riga fuori intervallo: giorno {giorno}, negozio {negozio}")
            if scontrini <= 0 or pezzi <= 0 or cent <= 0:
                raise ValueError("valori non positivi")
            if (giorno, negozio) in visti:
                raise ValueError("coppia giorno/negozio duplicata")
            visti.add((giorno, negozio))
        somme = (
            len(self.righe),
            sum(r[2] for r in self.righe),
            sum(r[3] for r in self.righe),
            sum(r[4] for r in self.righe),
        )
        attesi = (self.totali.righe, self.totali.scontrini, self.totali.pezzi, self.totali.venditeCent)
        if somme != attesi:
            raise ValueError(f"i totali non coincidono con le righe: {somme} contro {attesi}")
        return self


def leggi_aggregati(percorso: Path) -> duckdb.DuckDBPyConnection:
    """Carica il TSV in una tabella DuckDB in memoria e controlla i dati di partenza."""
    if not percorso.exists():
        raise FileNotFoundError(f"File non trovato: {percorso}. Lancia prima export\\esporta.ps1.")
    con = duckdb.connect()
    con.execute(
        "CREATE TABLE agg AS SELECT * FROM read_csv(?, delim='\t', header=true, columns=?)",
        [str(percorso), COLONNE_TSV],
    )
    righe, duplicati, non_positivi = con.execute(
        """SELECT count(*),
                  count(*) - count(DISTINCT (data, negozio_codice)),
                  count(*) FILTER (WHERE scontrini <= 0 OR pezzi <= 0 OR vendite <= 0)
           FROM agg"""
    ).fetchone()
    if righe == 0:
        raise ValueError("Il file non contiene righe.")
    if duplicati:
        raise ValueError(f"{duplicati} righe duplicate per giorno e negozio.")
    if non_positivi:
        raise ValueError(f"{non_positivi} righe con scontrini, pezzi o vendite non positivi.")
    incoerenti = con.execute(
        """SELECT count(*) FROM (SELECT negozio_codice FROM agg GROUP BY negozio_codice
           HAVING count(DISTINCT (negozio_nome, citta, canale)) > 1)"""
    ).fetchone()[0]
    if incoerenti:
        raise ValueError(f"{incoerenti} negozi con nome, citta' o canale non costanti.")
    return con


def costruisci(con: duckdb.DuckDBPyConnection, generato_il: datetime) -> Snapshot:
    """Trasforma la tabella degli aggregati nello snapshot compatto."""
    primo, ultimo = con.execute("SELECT min(data), max(data) FROM agg").fetchone()
    negozi = con.execute(
        "SELECT DISTINCT negozio_codice, negozio_nome, citta, canale FROM agg ORDER BY negozio_codice"
    ).fetchall()
    indice = {codice: i for i, (codice, *_resto) in enumerate(negozi)}
    righe = [
        (giorno, indice[codice], scontrini, pezzi, cent)
        for giorno, codice, scontrini, pezzi, cent in con.execute(
            """SELECT date_diff('day', ?::DATE, data), negozio_codice, scontrini, pezzi,
                      CAST(vendite * 100 AS BIGINT)
               FROM agg ORDER BY data, negozio_codice""",
            [primo],
        ).fetchall()
    ]
    n_righe, n_negozi, n_giorni, scontrini, pezzi, cent = con.execute(
        """SELECT count(*), count(DISTINCT negozio_codice), count(DISTINCT data),
                  sum(scontrini), sum(pezzi), CAST(sum(vendite) * 100 AS BIGINT)
           FROM agg"""
    ).fetchone()
    return Snapshot(
        schemaVersion=VERSIONE_SCHEMA,
        generatoIl=generato_il,
        origine="sintetico",
        nota="Dati sintetici del progetto retail-analytics. Importi al netto di IVA.",
        valuta="EUR",
        nettoIva=True,
        primoGiorno=primo,
        ultimoGiorno=ultimo,
        negozi=[Negozio(codice=c, nome=n, citta=ci, canale=ca) for c, n, ci, ca in negozi],
        colonne=["giorno", "negozio", "scontrini", "pezzi", "venditeCent"],
        righe=righe,
        totali=Totali(
            righe=n_righe,
            negozi=n_negozi,
            giorni=n_giorni,
            scontrini=scontrini,
            pezzi=pezzi,
            venditeCent=cent,
        ),
    )


def serializza(snapshot: Snapshot) -> str:
    """JSON compatto e stabile (stesso ingresso, stesso file)."""
    dati = snapshot.model_dump(mode="json")
    return json.dumps(dati, ensure_ascii=False, separators=(",", ":")) + "\n"


def giorni_mancanti(snapshot: Snapshot) -> int:
    """Coppie giorno/negozio assenti nell'intervallo: informazione, non errore."""
    giorni = (snapshot.ultimoGiorno - snapshot.primoGiorno + timedelta(days=1)).days
    return giorni * len(snapshot.negozi) - len(snapshot.righe)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ingresso", type=Path, default=INGRESSO)
    parser.add_argument("--uscita", type=Path, default=USCITA)
    parser.add_argument(
        "--generato-il",
        type=datetime.fromisoformat,
        default=None,
        help="data e ora dell'esportazione (ISO 8601); se manca si usa la data di modifica del file",
    )
    args = parser.parse_args()

    con = leggi_aggregati(args.ingresso)
    generato_il = args.generato_il or datetime.fromtimestamp(args.ingresso.stat().st_mtime, tz=ROMA)
    if generato_il.tzinfo is None:
        generato_il = generato_il.replace(tzinfo=ROMA)
    snapshot = costruisci(con, generato_il.replace(microsecond=0))

    testo = serializza(snapshot)
    args.uscita.parent.mkdir(parents=True, exist_ok=True)
    args.uscita.write_text(testo, encoding="utf-8", newline="\n")

    t = snapshot.totali
    print(f"Snapshot scritto in: {args.uscita} ({len(testo.encode('utf-8')) / 1024:.1f} KB)")
    print(
        f"Periodo: {snapshot.primoGiorno} - {snapshot.ultimoGiorno}, generato il {snapshot.generatoIl.isoformat()}"
    )
    print(
        f"Righe {t.righe}, negozi {t.negozi}, giorni con dati {t.giorni}, coppie mancanti {giorni_mancanti(snapshot)}"
    )
    print(f"Totali: scontrini {t.scontrini}, pezzi {t.pezzi}, vendite {t.venditeCent / 100:.2f}")
    print("Confronta questi totali con quelli stampati da export\\esporta.ps1: devono coincidere.")


if __name__ == "__main__":
    main()
