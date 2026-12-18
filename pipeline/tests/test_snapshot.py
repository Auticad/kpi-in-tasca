"""Test della pipeline sui dati congelati del 17/12/2026 (tests/fixtures).

I totali attesi sono quelli stampati dal database al momento dell'esportazione:
se la pipeline li altera, questi test falliscono."""

import json
import sys
from datetime import datetime
from pathlib import Path

import pytest
from pydantic import ValidationError

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import genera_snapshot as gs

FIXTURE = gs.RADICE / "tests" / "fixtures" / "aggregati_negozio_giorno.tsv"
GENERATO = datetime.fromisoformat("2026-12-17T10:00:21+01:00")


@pytest.fixture(scope="module")
def snapshot() -> gs.Snapshot:
    return gs.costruisci(gs.leggi_aggregati(FIXTURE), GENERATO)


def test_totali_coincidono_con_il_database(snapshot):
    t = snapshot.totali
    assert (t.righe, t.negozi, t.scontrini, t.pezzi) == (1144, 13, 152192, 328841)
    assert t.venditeCent == 849311025  # 8.493.110,25 euro


def test_periodo_e_negozi(snapshot):
    assert str(snapshot.primoGiorno) == "2026-09-19"
    assert str(snapshot.ultimoGiorno) == "2026-12-15"
    assert snapshot.totali.giorni == 88
    assert gs.giorni_mancanti(snapshot) == 0
    canali = [n.canale for n in snapshot.negozi]
    assert canali.count("ONLINE") == 1 and canali.count("STORE") == 12
    assert [n.codice for n in snapshot.negozi] == sorted(n.codice for n in snapshot.negozi)


def test_un_negozio_riconciliato_a_mano(snapshot):
    # Milano Duomo: 1.193.141,40 euro nel file esportato
    i = next(k for k, n in enumerate(snapshot.negozi) if n.codice == "MI01")
    assert sum(r[4] for r in snapshot.righe if r[1] == i) == 119314140


def test_json_compatto_stabile_e_sotto_100_kb(snapshot):
    testo = gs.serializza(snapshot)
    assert testo == gs.serializza(gs.costruisci(gs.leggi_aggregati(FIXTURE), GENERATO))
    assert len(testo.encode("utf-8")) < 100 * 1024
    riletto = gs.Snapshot.model_validate(json.loads(testo))
    assert riletto.totali == snapshot.totali


def test_lo_snapshot_congelato_e_quello_prodotto_dalla_pipeline(snapshot):
    # tests/fixtures/snapshot.json alimenta i test della pagina: deve restare allineato alla pipeline
    congelato = (gs.RADICE / "tests" / "fixtures" / "snapshot.json").read_text(encoding="utf-8")
    assert congelato == gs.serializza(snapshot)


def test_il_file_pubblicato_e_valido():
    pubblicato = gs.RADICE / "public" / "data" / "snapshot.json"
    s = gs.Snapshot.model_validate(json.loads(pubblicato.read_text(encoding="utf-8")))
    assert s.origine == "sintetico" and s.nettoIva is True


def test_totali_alterati_vengono_rifiutati(snapshot):
    dati = snapshot.model_dump(mode="json")
    dati["totali"]["scontrini"] += 1
    with pytest.raises(ValidationError):
        gs.Snapshot.model_validate(dati)


def test_riga_duplicata_viene_rifiutata(tmp_path):
    righe = FIXTURE.read_text(encoding="utf-8").splitlines()
    (tmp_path / "dup.tsv").write_text("\n".join(righe + [righe[1]]) + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="duplicate"):
        gs.leggi_aggregati(tmp_path / "dup.tsv")


def test_valore_negativo_viene_rifiutato(tmp_path):
    righe = FIXTURE.read_text(encoding="utf-8").splitlines()
    campi = righe[1].split("\t")
    campi[5] = "-3"
    (tmp_path / "neg.tsv").write_text("\n".join([righe[0], "\t".join(campi)]) + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="non positivi"):
        gs.leggi_aggregati(tmp_path / "neg.tsv")
