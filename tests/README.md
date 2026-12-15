# Test di Tab Manager

Cartella **solo per lo sviluppo**. È su git, ma è esclusa dagli ZIP che GitHub crea per gli utenti
(`/tests export-ignore` in `.gitattributes`): non arriva né con "Code → Download ZIP" né con gli
aggiornamenti automatici, che scaricano l'archivio della Release.

## Come sono scritti

I test sono scritti **a partire dalle specifiche** in `docs/`, non dal codice: verificano che l'app
faccia quello che le specifiche descrivono.

- Un file di test per ogni parte di specifica: il nome inizia con il numero del file di specifica
  (`03-…` → `docs/03-server-e-dati.md`, `06-…` → `docs/06-export-e-backup.md`).
- Il nome di ogni test cita il punto della specifica che verifica, per esempio
  `03 §2 %, _ e \ nella ricerca sono caratteri come gli altri`.
- Se un test non passa, o è sbagliato il codice o è sbagliata (o poco chiara) la specifica: si decide
  caso per caso quale correggere. Quando cambia un comportamento si aggiornano insieme la specifica e
  il suo test.

## Test del server (`tests/server`)

Usano `node:test`, già incluso in Node: **nessuna libreria in più**.

Prima volta: nella cartella principale del progetto `npm install` e `npm run build` (le pagine usano i
file compilati). Poi, dalla cartella `tests`:

```
npm test
```

oppure dalla cartella principale:

```
node --test --disable-warning=ExperimentalWarning "tests/server/*.test.js"
```

Cosa usano:

- un **archivio temporaneo**, nuovo per ogni file di test, in una cartella temporanea di Windows che si
  cancella alla fine: l'archivio vero (`Documenti\Tab Manager`) non viene mai toccato, nemmeno le sue
  copie in `Backup`;
- un server di prova su `127.0.0.1` con una porta a caso, così non disturbano `npm run dev` acceso;
- nessuna chiamata a GitHub.

Le pagine dell'app, come sempre, leggono i file di stato in `storage/app/private` (per esempio le note
dell'ultimo aggiornamento, che dopo essere state mostrate si cancellano: sul computer di sviluppo non ci
sono, perché si aggiorna con git).

Il test del file .pdf parte solo su Windows (serve Microsoft Edge); altrove è segnato come saltato.
