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

Cosa usano (ogni file di test ha i suoi):

- una **copia dell'app** in una cartella temporanea di Windows: la cartella `server` copiata e, come
  collegamenti, `node_modules` e `public/build` del progetto. I file di stato dell'app (`storage`, il registro
  degli errori, `windows/version.txt`) finiscono nella copia, quindi i test **non toccano mai la cartella del
  progetto**, nemmeno se si interrompono a metà. La copia è come un'installazione (senza `.git`); i test sul
  computer di sviluppo creano `.git` nella copia;
- un **archivio temporaneo**: l'archivio vero (`Documenti\Tab Manager`) non viene mai toccato, nemmeno le sue
  copie in `Backup`;
- un server di prova su `127.0.0.1` con una porta a caso, così non disturbano `npm run dev` acceso;
- **nessuna chiamata a Internet**: GitHub è simulato.

Alla fine la cartella temporanea si cancella (prima si tolgono i collegamenti, quindi `node_modules` e
`public/build` del progetto restano). Se un'esecuzione viene interrotta a metà, nella cartella temporanea di
Windows può restare una cartella `tab-manager-test-…`: si può cancellare (dentro ci sono solo copie e
collegamenti).

Il test del file .pdf parte solo su Windows (serve Microsoft Edge); altrove è segnato come saltato.

## Test dell'interfaccia (`tests/ui`)

Usano **Playwright** con il **Microsoft Edge già installato**: Playwright non scarica i suoi browser.
Playwright sta solo in `tests/ui` (con il suo `package.json` e la sua cartella `node_modules`, circa
20 MB): non entra nel `package.json` dell'app e non arriva agli utenti.

Prima volta: nella cartella principale `npm install` e `npm run build`; poi, dalla cartella `tests/ui`:

```
npm install
```

Per lanciarli, dalla cartella `tests/ui` (dopo ogni modifica a `resources/` rifare prima `npm run build`):

```
npm test
```

Playwright avvia da solo un server dell'app da una copia dell'app in una cartella temporanea (come i test del
server), su una porta libera scelta a ogni esecuzione e con un archivio temporaneo: la cartella del progetto e
l'archivio vero non vengono toccati. Alla fine la copia si cancella. Edge parte senza finestra. I test girano
uno alla volta.
Per usare un altro browser (per esempio Chrome su Linux) si indica il programma nella variabile
d'ambiente `TAB_MANAGER_BROWSER`.

Le finestre degli aggiornamenti ("Cerca aggiornamenti", "Info aggiornamenti") non sono provate: chiamano
GitHub.
