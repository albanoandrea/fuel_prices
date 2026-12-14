"""
Controlla che il servizio pubblicato funzioni, senza modificare niente.

- Il data.json pubblicato su GitHub Pages è recente e non ha avvisi
  (gli avvisi sono gli errori di scaricamento scritti da aggiorna.py).
- Contiene tutti i benzinai "live" di config.json.
- Il Worker Cloudflare restituisce i prezzi in tempo reale di ognuno.

Esce con 1 se qualcosa non va. Uso: python scripts/controlla_servizio.py
"""

import json
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

SITO = "https://albanoandrea.github.io/fuel_prices/data.json"
# Il workflow gira una o due volte al giorno, e GitHub può ritardarlo di ore.
MAX_ORE_AGGIORNAMENTO = 36
# Il file delle 8 del giorno N ha come estrazione il giorno N-1.
MAX_GIORNI_ESTRAZIONE = 3

CONFIG = Path(__file__).resolve().parent.parent / "config.json"
errori = []


def esito(ok, msg):
    print(f"{'ok    ' if ok else 'ERRORE'} {msg}")
    if not ok:
        errori.append(msg)


def leggi_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "controlla-servizio/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def controlla_sito(live):
    try:
        dati = leggi_json(f"{SITO}?t={int(time.time())}")
    except Exception as e:  # noqa: BLE001
        esito(False, f"sito: data.json non leggibile ({e})")
        return
    esito(True, "sito: data.json raggiungibile")

    avvisi = dati.get("avvisi") or []
    esito(not avvisi, "sito: nessun avviso" if not avvisi else f"sito: avvisi: {' | '.join(avvisi)}")

    try:
        aggiornato = datetime.fromisoformat(dati["aggiornato"])
        ore = (datetime.now(timezone.utc) - aggiornato).total_seconds() / 3600
        esito(ore <= MAX_ORE_AGGIORNAMENTO, f"sito: aggiornato {ore:.0f} ore fa ({dati['aggiornato']})")
    except (KeyError, ValueError) as e:
        esito(False, f"sito: data di aggiornamento non valida ({e})")

    try:
        giorni = (date.today() - date.fromisoformat(dati["estrazione"])).days
        esito(giorni <= MAX_GIORNI_ESTRAZIONE, f"sito: CSV MIMIT del {dati['estrazione']} ({giorni} giorni fa)")
    except (KeyError, ValueError) as e:
        esito(False, f"sito: data di estrazione non valida ({e})")

    impianti = dati.get("impianti") or {}
    esito(bool(impianti), f"sito: {len(impianti)} benzinai")
    mancanti = [i for i in live if i not in impianti]
    esito(not mancanti, "sito: tutti i benzinai live presenti" if not mancanti
          else f"sito: benzinai live mancanti: {', '.join(mancanti)}")


def controlla_worker(proxy, live):
    if not proxy:
        print("--     worker: nessun proxy in config.json")
        return
    try:
        dati = leggi_json(f"{proxy}/prezzi?ids={','.join(live)}")
    except Exception as e:  # noqa: BLE001
        esito(False, f"worker: /prezzi non risponde ({e})")
        return
    senza = [i for i in live
             if not any(isinstance(f.get("price"), (int, float)) for f in dati.get(i) or [])]
    esito(not senza, f"worker: prezzi in tempo reale per {len(live) - len(senza)} benzinai su {len(live)}"
          + (f" (mancano: {', '.join(senza)})" if senza else ""))


def main():
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    live = [str(x).strip() for x in config.get("live", []) if str(x).strip()]
    proxy = str(config.get("proxy", "")).strip().rstrip("/")
    controlla_sito(live)
    if live:
        controlla_worker(proxy, live)
    if errori:
        print(f"\n{len(errori)} problemi")
        sys.exit(1)
    print("\nTutto ok")


if __name__ == "__main__":
    main()
