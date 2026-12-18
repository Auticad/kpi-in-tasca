"""Verifica nel browser la build pubblicata (fasi 0-2).

Uso:  npm run build:pages
      python e2e/verifica.py [cartella_immagini]

Serve il contenuto di dist sotto /kpi-in-tasca/ (come GitHub Pages) e controlla con Chrome:
scheletro PWA, valori dei KPI (ricalcolati qui dal file TSV congelato, in modo indipendente
dal codice della pagina), filtri, grafici e resa a 390 px. Richiede: pip install playwright."""
import csv
import functools
import http.server
import os
import shutil
import sys
import tempfile
import threading
from decimal import ROUND_HALF_EVEN, Decimal
from pathlib import Path

from playwright.sync_api import sync_playwright

RADICE = Path(__file__).resolve().parent.parent
IMMAGINI = Path(sys.argv[1]) if len(sys.argv) > 1 else None
CHROME = os.environ.get("CHROME") or next((p for p in ("/usr/bin/google-chrome",) if Path(p).exists()), None)

# --- valori attesi, calcolati dal TSV senza passare dallo snapshot -----------------------------
righe = list(csv.DictReader(open(RADICE / "tests/fixtures/aggregati_negozio_giorno.tsv", encoding="utf-8"), delimiter="\t"))
giorni = sorted({r["data"] for r in righe})


def somma(filtro, date):
    sel = [r for r in righe if r["data"] in date and filtro(r)]
    return sum(int(r["scontrini"]) for r in sel), sum(int(r["pezzi"]) for r in sel), sum(Decimal(r["vendite"]) for r in sel)


def it(valore, decimali):
    q = Decimal(valore).quantize(Decimal(1).scaleb(-decimali), rounding=ROUND_HALF_EVEN)
    intero, _, frazione = f"{q:,.{decimali}f}".partition(".")
    return intero.replace(",", ".") + ("," + frazione if decimali else "")


def attesi(filtro, date):
    sc, pz, ve = somma(filtro, date)
    return {"vendite": it(ve, 0) + " €", "scontrino": it(ve / sc, 2) + " €", "upt": it(Decimal(pz) / sc, 2)}


def delta(filtro, ora, prima):
    a, b = somma(filtro, ora)[2], somma(filtro, prima)[2]
    v = (a - b) / b * 100
    return ("+" if v > 0 else "-" if v < 0 else "") + it(abs(v), 1) + "%"


tutti = lambda r: True  # noqa: E731
ult28, prec28 = set(giorni[-28:]), set(giorni[-56:-28])
ult7 = set(giorni[-7:])

# --- sito di prova -----------------------------------------------------------------------------
sito = Path(tempfile.mkdtemp())
shutil.copytree(RADICE / "dist", sito / "kpi-in-tasca")


class Muto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Muto, directory=str(sito)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_address[1]}/kpi-in-tasca/"

falliti = []


def controlla(nome, ok, extra=""):
    print(("OK  " if ok else "KO  ") + nome, extra)
    if not ok:
        falliti.append(nome)


def testo(pg, test_id):
    return pg.get_by_test_id(test_id).inner_text().replace("\u00a0", " ").strip()


def kpi(pg):
    return {k: testo(pg, f"kpi-{k}-valore") for k in ("vendite", "scontrino", "upt")}


def foto(pg, nome):
    if IMMAGINI:
        IMMAGINI.mkdir(parents=True, exist_ok=True)
        pg.screenshot(path=str(IMMAGINI / nome), full_page=True)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, locale="it-IT")
    pg = ctx.new_page()
    errori = []
    pg.on("pageerror", lambda e: errori.append(str(e)))
    pg.on("console", lambda m: errori.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.get_by_test_id("kpi-vendite-valore").wait_for()

    # fase 0: scheletro PWA
    man = pg.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r=>r.json())")
    controlla("manifest: nome e display", man["name"] == "KPI in tasca" and man["display"] == "standalone")
    stati = pg.evaluate("""(async()=>{const l=document.querySelector('link[rel=manifest]').href;const m=await fetch(l).then(r=>r.json());
        const o=[];for(const i of m.icons)o.push((await fetch(new URL(i.src,l))).status);
        o.push((await fetch(document.querySelector('link[rel=apple-touch-icon]').href)).status);return o})()""")
    controlla("icone raggiungibili (manifest e iPhone)", all(s == 200 for s in stati), str(stati))
    controlla("avviso «dati sintetici» visibile", pg.get_by_test_id("avviso-sintetici").is_visible())

    # fase 1: i dati mostrati sono quelli dello snapshot
    controlla("ultimo giorno dei dati", testo(pg, "ultimo-giorno") == "15/12/2026", testo(pg, "ultimo-giorno"))
    controlla("data di esportazione", testo(pg, "generato-il") == "17/12/2026, 10:00", testo(pg, "generato-il"))

    # fase 2: KPI, confronto, filtri
    controlla("KPI predefiniti (28 giorni, tutti)", kpi(pg) == attesi(tutti, ult28), str(kpi(pg)))
    d = testo(pg, "kpi-vendite-delta")
    controlla("variazione sul periodo precedente", d.endswith(delta(tutti, ult28, prec28) + " sul periodo precedente"), d)
    foto(pg, "01-telefono-28-giorni.png")

    pg.get_by_test_id("periodo-7").click()
    controlla("KPI a 7 giorni", kpi(pg) == attesi(tutti, ult7), str(kpi(pg)))
    pg.get_by_test_id("periodo-tutto").click()
    controlla("KPI su tutto il periodo = totali del database", kpi(pg) == attesi(tutti, set(giorni)) and kpi(pg)["vendite"] == "8.493.110 €", str(kpi(pg)))
    controlla("tutto il periodo: nessun confronto", "non disponibile" in testo(pg, "kpi-vendite-delta"))

    pg.get_by_test_id("filtro-negozio").select_option("MI01")
    controlla("filtro negozio (Milano Duomo)", kpi(pg) == {"vendite": "1.193.141 €", "scontrino": "57,04 €", "upt": "2,14"}, str(kpi(pg)))
    controlla("nota del grafico aggiornata", testo(pg, "nota-andamento").startswith("Milano Duomo · dal 19/09/2026 al 15/12/2026"), testo(pg, "nota-andamento"))
    opachi = pg.evaluate("[...document.querySelectorAll('[data-testid=grafico-negozi] .recharts-bar-rectangle path')].filter(e=>e.getAttribute('fill-opacity')==='1').length")
    controlla("negozio scelto evidenziato nel grafico", opachi == 1, str(opachi))
    foto(pg, "02-telefono-negozio.png")

    pg.get_by_test_id("filtro-canale").select_option("ONLINE")
    controlla("cambio canale: il negozio non più valido si azzera", pg.get_by_test_id("filtro-negozio").input_value() == "")
    controlla("KPI canale online", kpi(pg) == attesi(lambda r: r["canale"] == "ONLINE", set(giorni)), str(kpi(pg)))
    controlla("legenda nascosta con un solo canale", pg.get_by_test_id("legenda-canali").count() == 0)
    pg.get_by_test_id("filtro-canale").select_option("STORE")
    barre = pg.locator("[data-testid=grafico-negozi] .recharts-bar-rectangle").count()
    controlla("12 barre per i negozi fisici", barre == 12, str(barre))
    pg.get_by_test_id("filtro-canale").select_option("TUTTI")
    barre = pg.locator("[data-testid=grafico-negozi] .recharts-bar-rectangle").count()
    controlla("13 barre e legenda con tutti i canali", barre == 13 and pg.get_by_test_id("legenda-canali").is_visible(), str(barre))
    controlla("linea dell'andamento disegnata", pg.locator("[data-testid=grafico-andamento] .recharts-line-curve").count() == 1)

    pg.get_by_test_id("tabella-negozi").locator("summary").click()
    n = pg.get_by_test_id("tabella-negozi").locator("tbody tr").count()
    prima = pg.get_by_test_id("tabella-negozi").locator("tbody tr").first.inner_text().replace("\u00a0", " ")
    controlla("tabella dei valori: 13 righe, prima Milano Duomo", n == 13 and "Milano Duomo" in prima and "1.193.141 €" in prima, prima.replace("\t", " | "))

    larghezze = pg.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
    controlla("390 px: nessuno scorrimento orizzontale", larghezze[0] <= larghezze[1], str(larghezze))
    piccoli = pg.evaluate("[...document.querySelectorAll('button,select,summary')].filter(e=>e.getBoundingClientRect().height<44).length")
    controlla("comandi alti almeno 44 px", piccoli == 0, str(piccoli))
    foto(pg, "03-telefono-tabella.png")

    # tocco su una barra: compare il suggerimento
    pg.get_by_test_id("tabella-negozi").locator("summary").click()
    riquadro = pg.locator("[data-testid=grafico-negozi] .recharts-bar-rectangle").first.bounding_box()
    pg.mouse.move(riquadro["x"] + 20, riquadro["y"] + riquadro["height"] / 2)
    pg.wait_for_timeout(200)
    controlla("suggerimento sulla barra", pg.locator(".suggerimento").filter(has_text="Milano Duomo").count() == 1)

    # service worker e offline (fase 0: la pagina si apre, i dati arrivano offline con la fase 3)
    pg.wait_for_function("navigator.serviceWorker.ready.then(()=>true)", timeout=10000)
    pg.reload()
    pg.get_by_test_id("kpi-vendite-valore").wait_for()
    controlla("service worker attivo e pagina controllata", pg.evaluate("!!navigator.serviceWorker.controller"))
    chiavi = pg.evaluate("caches.keys().then(async ks=>{const c=await caches.open(ks[0]);return (await c.keys()).map(r=>new URL(r.url).pathname)})")
    controlla("copia locale di JavaScript e CSS", any(k.endswith(".js") for k in chiavi) and any(k.endswith(".css") for k in chiavi), f"{len(chiavi)} file")
    controlla("nessun errore in console (online)", not errori, str(errori))
    ctx.set_offline(True)
    pg.reload()
    pg.get_by_test_id("errore-dati").wait_for(timeout=8000)
    controlla("offline: la pagina si apre e spiega che i dati mancano (fase 3: dati offline)", pg.get_by_test_id("avviso-sintetici").is_visible())
    foto(pg, "04-telefono-offline-fase0.png")
    ctx.set_offline(False)

    # schermo largo
    largo = b.new_context(viewport={"width": 1100, "height": 800}, locale="it-IT").new_page()
    largo.goto(URL)
    largo.get_by_test_id("kpi-vendite-valore").wait_for()
    colonne = largo.evaluate("getComputedStyle(document.querySelector('.griglia-kpi')).gridTemplateColumns.split(' ').length")
    controlla("schermo largo: KPI su tre colonne", colonne == 3, str(colonne))
    foto(largo, "05-schermo-largo.png")
    b.close()

server.shutdown()
shutil.rmtree(sito, ignore_errors=True)
print(f"\n{'TUTTO OK' if not falliti else 'FALLITI: ' + ', '.join(falliti)}")
sys.exit(1 if falliti else 0)
