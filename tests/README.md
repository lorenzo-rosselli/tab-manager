# Test di Tab Manager

Cartella **solo per lo sviluppo**. È su git, ma è esclusa dagli ZIP che GitHub crea per gli utenti
(`/tests export-ignore` in `.gitattributes`): non arriva né con "Code → Download ZIP" né con gli
aggiornamenti automatici, che scaricano l'archivio della Release.

## Tutti i test con un solo comando

La prima volta: nella cartella principale del progetto `npm install`; nella cartella `tests`
`npm install` (installa Playwright, circa 20 MB, solo qui: non entra nel `package.json` dell'app);
da PowerShell, Pester 5 per gli script di Windows (vedi più sotto).

Poi, dalla cartella `tests`:

```
npm test
```

`run-all.js` fa, uno dopo l'altro:

1. `npm run build` nella cartella principale, così i test dell'interfaccia provano le pagine dei sorgenti
   attuali;
2. i test del **server** (`tests/server`);
3. i test dell'**interfaccia** (`tests/ui`), se la compilazione è riuscita;
4. i test degli **script di Windows** (`tests/windows`), solo su Windows.

Un gruppo che non passa non ferma gli altri. Alla fine c'è un riepilogo, per esempio:

```
✔ Compilazione       interfaccia compilata  (4,1 s)
✔ Server             176 passati · 2 saltati  (5,9 s)
✔ Interfaccia        64 passati  (22,3 s)
✔ Script di Windows  … passati  (… s)
```

Il comando finisce con un errore se almeno un gruppo non è passato. Se Pester 5 non è installato, gli script
di Windows risultano saltati, con il comando per installarlo.

Per lanciare un gruppo solo:

```
npm run test:server
npm run test:ui
npm run test:windows
```

(`npm run test:ui` rifà anche la compilazione; per saltarla, se è già aggiornata:
`node run-all.js ui --no-build`.)

## GitHub Actions

Le **pull request da `develop` verso `main`** lanciano gli stessi test su una macchina Windows di GitHub
(`.github/workflows/test.yml`, escluso dagli ZIP come questa cartella): Node.js LTS, `npm ci` nella cartella
principale e in `tests`, Pester 5 se manca, poi `npm test`. Il risultato compare nella pull request (spunta
verde o croce rossa) e il dettaglio nella scheda **Actions** del repository. Un nuovo push sulla stessa pull
request ferma i test ancora in corso. Su GitHub Actions (variabile `CI`) un Pester mancante è un errore, non un
gruppo saltato.

## Come sono scritti

I test sono scritti **a partire dalle specifiche** in `docs/`, non dal codice: verificano che l'app
faccia quello che le specifiche descrivono.

- Un file di test per ogni parte di specifica: il nome inizia con il numero del file di specifica
  (`03-…` → `docs/03-server-e-dati.md`, `06-…` → `docs/06-export-e-backup.md`).
  I test degli script di Windows (`tests/windows`) indicano la specifica nel commento in cima al file.
- Il nome di ogni test cita il punto della specifica che verifica, per esempio
  `03 §2 %, _ e \ nella ricerca sono caratteri come gli altri`.
- Se un test non passa, o è sbagliato il codice o è sbagliata (o poco chiara) la specifica: si decide
  caso per caso quale correggere. Quando cambia un comportamento si aggiornano insieme la specifica e
  il suo test.

## Test del server (`tests/server`)

Usano `node:test`, già incluso in Node: **nessuna libreria in più**. Si lanciano con `npm test` (tutti i
test) o `npm run test:server` dalla cartella `tests`; le pagine usano i file compilati di `npm run build`.

Cosa usano (ogni file di test ha i suoi):

- una **copia dell'app** in una cartella temporanea di Windows: la cartella `server` copiata e, come
  collegamenti, `node_modules` e `public/build` del progetto. I file di stato dell'app (`storage`, il registro
  degli errori, `windows/version.txt`) finiscono nella copia, quindi i test **non toccano mai la cartella del
  progetto**, nemmeno se si interrompono a metà. La copia è come un'installazione (senza `.git`); i test sul
  computer di sviluppo creano `.git` nella copia;
- un **archivio temporaneo**: l'archivio vero (`Documenti\Tab Manager`) non viene mai toccato, nemmeno le sue
  copie in `Backup`;
- un server di prova su `127.0.0.1` con una porta a caso, così non disturbano `npm run dev` acceso;
- una **cartella temporanea dell'app** tutta sua (`TEMP`, `TMP` e `TMPDIR` dentro la cartella del test): il file .pdf
  usa lì la sua cartella `TabManager-pdf` e il suo profilo di Edge, non quelli veri, e i file di test, che `node --test`
  fa girare insieme, non si contendono lo stesso profilo;
- **nessuna chiamata a Internet**: GitHub è simulato.

**Errori nel registro.** Quando l'app incontra un errore imprevisto lo scrive nel registro
`storage/logs/tab-manager.log` (della copia) e lo stampa nel terminale. Alcuni test lo provocano apposta (form
oltre i 20 MB, ripristino oltre i 500 MB, .pdf senza Edge): l'errore è vero, non simulato, ma `expectErrors(t)`
di `helpers.js` ne cattura la stampa per la durata del test, che poi controlla che sia proprio quello atteso.
Così nell'uscita dei test restano solo gli errori inattesi. Alla fine di ogni file di test, inoltre, il registro
deve contenere **solo** gli errori provocati apposta: un errore in più (anche in una pagina che ha risposto) fa
fallire il file, con l'elenco degli errori trovati.

Alla fine la cartella temporanea si cancella (prima si tolgono i collegamenti, quindi `node_modules` e
`public/build` del progetto restano). Se un'esecuzione viene interrotta a metà, nella cartella temporanea di
Windows può restare una cartella `tab-manager-test-…`: si può cancellare (dentro ci sono solo copie e
collegamenti).

Il test del file .pdf parte solo su Windows (serve Microsoft Edge); altrove è segnato come saltato.

## Test dell'interfaccia (`tests/ui`)

Usano **Playwright** con il **Microsoft Edge già installato**: Playwright non scarica i suoi browser.
Playwright è installato nella cartella `tests` (`tests/package.json`, `npm install` la prima volta). Si
lanciano con `npm test` (tutti i test) o `npm run test:ui` dalla cartella `tests`: prima si rifà
`npm run build`, così le pagine sono quelle dei sorgenti attuali. La configurazione è
`tests/ui/playwright.config.js`.

Playwright avvia da solo un server dell'app da una copia dell'app in una cartella temporanea (come i test del
server), su una porta libera scelta a ogni esecuzione, con un archivio temporaneo e una cartella temporanea dell'app tutta sua: la cartella del progetto e
l'archivio vero non vengono toccati. Alla fine la copia si cancella. Edge parte senza finestra. I test girano
uno alla volta.
Per usare un altro browser (per esempio Chrome su Linux) si indica il programma nella variabile
d'ambiente `TAB_MANAGER_BROWSER`.

Le finestre degli aggiornamenti ("Cerca aggiornamenti", "Info aggiornamenti") non sono provate: chiamano
GitHub.

## Test degli script di Windows (`tests/windows`)

Usano **Pester** (versione 5 o successiva), il sistema di test di PowerShell, solo sul computer di sviluppo: non arriva agli utenti.
Windows 11 contiene già Pester 3.4, troppo vecchio: la prima volta si installa una versione recente (5 o successiva), solo per l'utente,
da PowerShell:

```
Install-Module Pester -MinimumVersion 5.0 -Scope CurrentUser -Force -SkipPublisherCheck
```

Si lanciano con `npm test` (tutti i test) o `npm run test:windows` dalla cartella `tests`: `run-all.js` li
esegue con Windows PowerShell 5.1 (lo stesso degli script dell'app) e la versione di Pester più recente
installata. Si possono lanciare anche da PowerShell, nella cartella principale del progetto:

```
Import-Module Pester -MinimumVersion 5.0
Invoke-Pester tests\windows
```

Cosa provano:

- `common.Tests.ps1`: le funzioni di `windows\common.ps1` (forma del tag, controllo della porta, richiesta di
  aggiornamento, copia a specchio con le esclusioni, ricerca di Node.js e di Edge, comandi di `server\cli.js`). Le
  cartelle e i file di prova stanno nella cartella temporanea di Pester (`TestDrive:`), che si cancella alla fine;
- `scripts.Tests.ps1`: tutti gli script `.ps1` si leggono senza errori di sintassi, sono in UTF-8 con BOM e con
  a capo CRLF (anche i file `.cmd`), e quelli che lo usano caricano `common.ps1`.

Non avviano l'app, Edge o il server e non toccano l'archivio dei brani. Le parti che hanno bisogno di Windows
"vero" (finestre, lucchetti, aggiornamento completo, disinstallazione) si provano a mano.

## Prove a mano (`PROVE-MANUALI.md`)

L'elenco delle prove da fare a mano prima di pubblicare una Release: installazione, avvio, una sola finestra,
chiusura e riapertura veloce, senza Internet, aggiornamento riuscito e non riuscito, backup e ripristino,
disinstallazione, file e stampa.
