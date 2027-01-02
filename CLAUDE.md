# Regole per Claude

## Commit
- Il messaggio di commit ha sempre 3 righe di commento (in italiano) che descrivono le modifiche.
- Non aggiungere attribuzioni a Claude: niente "Co-Authored-By: Claude", niente "Generated with Claude Code" o simili.

## Task e bug

L'utente tiene i task e i bug di questo progetto nell'app Busy Light (Project dashboard, anche sul telefono).
Quando l'utente parla dei "task" o dei "bug", leggili da lì:

```bash
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices list
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices show ID
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices edit ID --note "Cosa è stato trovato o fatto"
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices done ID
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices add "Titolo" --kind bug --priority high --description "Dettagli"
```

- Esegui `show ID` prima di lavorare su un elemento: `list` segna con `[+]` quelli che hanno una descrizione.
- Usa `done` solo quando il lavoro è finito e verificato. Prima aggiungi una breve `--note`.
- Non aprire mai direttamente il file del database. Tutte le opzioni: [README.md](README.md).
