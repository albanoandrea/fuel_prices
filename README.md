# I miei benzinai

App per il telefono che mostra l'ultimo prezzo conosciuto dei tuoi benzinai preferiti.
I dati sono quelli ufficiali del MIMIT (open data, licenza IODL 2.0), aggiornati ogni giorno in automatico da GitHub Actions.

## Comandi

Dalla cartella del progetto:

```sh
# Aggiorna i prezzi da questo PC e pubblica la pagina (quando il MIMIT blocca GitHub Actions)
python scripts/aggiorna_a_mano.py

# Aggiorna solo data.json in locale, senza commit né push (per provare)
python scripts/aggiorna.py

# Fa partire subito il workflow su GitHub
gh workflow run aggiorna.yml

# Ultimi run del workflow
gh run list -L 5

# Dettaglio di un run con gli avvisi (chiede quale run scegliere)
gh run view
```

## Come funziona

- `scripts/aggiorna.py` scarica i CSV del MIMIT e crea `data.json` con i benzinai delle province in `config.json`.
- `scripts/aggiorna_a_mano.py` fa lo stesso da questo PC, poi commit e push: serve quando il MIMIT non risponde a GitHub Actions.
- In `config.json`, `live` elenca i codici MIMIT dei benzinai da aggiornare anche in tempo reale (servizio Osservaprezzi, non ufficiale come open data).
- `.github/workflows/aggiorna.yml` esegue lo script due volte al giorno (8:17 e 14:17 UTC; GitHub può ritardare i run di qualche ora) e pubblica il sito su GitHub Pages.
- `index.html` è l'app: scegli i benzinai con la stella, restano salvati sul telefono.
- `worker/` è un Worker Cloudflare che fa da tramite verso il MIMIT, che blocca GitHub Actions e non accetta chiamate dal browser. Se in `config.json` c'è `proxy`, lo usano sia lo script (per CSV e prezzi live) sia l'app, che a ogni apertura chiede i prezzi in tempo reale dei tuoi preferiti. Se il Worker non risponde, lo script prova direttamente il MIMIT e l'app mostra i prezzi di `data.json`.

## Buoni benzina

La scheda **Buoni** dell'app (`buoni.js`, `codici.js`) tiene i buoni benzina solo sul telefono: niente finisce su GitHub o sul Worker.

- Tocca **Aggiungi un buono** e scrivi il codice, il valore e la scadenza: mentre scrivi, l'app disegna il codice a barre (Code 128, come nei buoni Q8 Ticketfuel).
- Confronta sempre il numero con quello del buono: l'app non può sapere se è sbagliato.
- **Mostra codice a barre** lo apre a schermo intero, con il numero sotto.
- Segna ogni utilizzo: l'app calcola quanto resta.
- **Copia di sicurezza** (facoltativa, serve Chrome per Android 132 o successivo): tocca **Scegli la cartella**. L'app ci salva `buoni.json`, con i buoni e gli utilizzi, a ogni modifica.
- Se cambi telefono o cancelli i dati di Chrome, copia la cartella e sceglila di nuovo nell'app: ritrovi tutto. Senza la cartella i buoni vanno persi.
- Quando riapri l'app, Chrome può chiedere di nuovo il permesso per la cartella: tocca **Consenti**.
- Non modificare `buoni.json` a mano.

## Worker Cloudflare

Il Worker è online all'indirizzo **https://benzinai.albano-andrea.workers.dev** (account Cloudflare gratuito, Worker `benzinai`), già scritto in `config.json` alla voce `proxy`.

Per provarlo:

- [/prezzi?ids=53735](https://benzinai.albano-andrea.workers.dev/prezzi?ids=53735): prezzi in tempo reale in JSON.
- [/csv/prezzi](https://benzinai.albano-andrea.workers.dev/csv/prezzi) e [/csv/anagrafica](https://benzinai.albano-andrea.workers.dev/csv/anagrafica): i CSV del MIMIT (circa 4 MB l'uno).

Se `/prezzi` restituisce `{}`, o le pagine non finiscono di caricare, il MIMIT ha bloccato anche Cloudflare. L'app mostra i prezzi di `data.json` e lo script prova il MIMIT diretto.

Il MIMIT risponde solo agli IP italiani. Per questo `worker/wrangler.toml` fa girare il Worker vicino a Milano (`[placement]`), anche quando lo chiama GitHub Actions dagli Stati Uniti.

### Aggiornare il codice del Worker

`.github/workflows/worker.yml` pubblica `worker/` su Cloudflare a ogni push che lo modifica (oppure a mano: `gh workflow run worker.yml`).
Non modificare il codice dal pannello di Cloudflare: verrebbe sovrascritto, e l'impostazione `[placement]` si applica solo da `wrangler.toml`.

Il workflow usa due secret del repository, da impostare una volta sola:

- `CLOUDFLARE_API_TOKEN`: su [dash.cloudflare.com](https://dash.cloudflare.com) → icona del profilo → **Profile** → **API Tokens** → **Create Token** → modello **Edit Cloudflare Workers**.
- `CLOUDFLARE_ACCOUNT_ID`: nella pagina **Workers & Pages**, a destra sotto **Account ID**.

```sh
gh secret set CLOUDFLARE_API_TOKEN
gh secret set CLOUDFLARE_ACCOUNT_ID
```

Se il sito cambia indirizzo, aggiorna `ORIGINI` in `worker/worker.js`. Per provare l'app in locale usa `python -m http.server 8000`.

## Task e bug

I task e i bug di questo progetto sono nell'app Busy Light: icona nel tray → **Project dashboard** → **Open dashboard** → clic sul progetto.
Si possono leggere e modificare anche da terminale, sul PC dove è installato Busy Light. L'app può essere chiusa.
I comandi funzionano in PowerShell e in Git Bash, da qualsiasi cartella.

Leggere:

```bash
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices list
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices list --kind bug
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices list --completed
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices show ID
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices --json list
```

Modificare (`ID` è il numero dopo `#` nella lista):

```bash
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices add "Titolo" --kind bug --priority high --description "Dettagli"
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices edit ID --title "Nuovo titolo" --priority low --due 2027-01-31 --tags "ui, sync"
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices edit ID --note "Testo aggiunto in fondo alla descrizione"
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices done ID
D:/Project/Andrea/busy_light/.venv/Scripts/python.exe D:/Project/Andrea/busy_light/project_dashboard/items_cli.py --project fuel_prices reopen ID
```

- `--kind`: `task` o `bug`. `--priority`: `lower`, `low`, `medium`, `high`, `higher`.
- `edit` cambia solo i campi indicati. `--tags` sostituisce tutti i tag. `--due none` toglie la data.
- Per un testo lungo usa `--description-file FILE` (UTF-8) al posto di `--description`.
- Non c'è un comando per eliminare: si fa dalla dashboard.
- Gli elementi completati vengono eliminati dopo 30 giorni.
- Il telefono riceve le modifiche entro circa 5 minuti, se il tray di Busy Light è aperto.
