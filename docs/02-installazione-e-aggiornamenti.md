# Tab Manager – Specifiche: installazione e aggiornamenti

> Ambiente di sviluppo, avvio come app desktop, installazione, aggiornamento automatico, disinstallazione, parti comuni degli script e file esclusi dagli ZIP.
> Fa parte delle specifiche tecniche: l'indice e lo stile sono in `01-panoramica.md`.

---

## 1. Ambiente di sviluppo

### Cosa fa
- **`npm run dev`** accende insieme il server di Vite (CSS e JavaScript sempre aggiornati) e il server dell'app su `http://127.0.0.1:8000`, che si riavvia da solo a ogni modifica di `server/`. Usa l'archivio vero.
- Per provare su un archivio pulito senza toccare quello vero: `DB_DATABASE` verso un altro file (per esempio `$env:DB_DATABASE='C:/temp/prova.sqlite'` in PowerShell, prima di `npm run dev`): il server lo crea vuoto all'avvio.
- `npm start` accende solo il server (porta 8000, con i file di `npm run build`).
- Sul computer di sviluppo (cartella con `.git`) gli aggiornamenti automatici non partono mai: lì si aggiorna con git.

### Come è fatta

| Elemento | Valore |
|---|---|
| Sistema operativo | Windows 11 (con Smart App Control attivo) |
| Node.js / npm | Node v26 (installazione Windows); l'app chiede almeno **Node 22.13** (modulo `node:sqlite` senza opzioni) |
| Editor | Visual Studio Code |
| Terminale | Windows PowerShell 5.1 (consigliato PowerShell 7) |
| Cartella progetto | `D:\Workspaces\Rosse Production\Tab Manager` (repository GitHub `lorenzo-rosselli/tab-manager`, ramo `main`) |

**Struttura della cartella del progetto**:
- `server/`: il server (Node.js, moduli ES); `server/views/` le pagine; `server/icons/` le icone SVG; `server/cli.js` i comandi per gli script di Windows (vedi §6);
- `resources/`: i sorgenti compilati da Vite (`css/app.css`, `js/app.js`, `js/tab-editor.js` con la cartella `js/tab-editor/`, `js/tab-pages.js`, `js/library.js`);
- `public/`: icona dell'app (`favicon.svg`, `favicon.ico`) e, dopo `npm run build`, `public/build` (non su git);
- `storage/app/private/`: piccoli file di stato (tema per la finestrella di avvio, elenco delle Release, note dell'ultimo aggiornamento, richiesta di aggiornamento); `storage/logs/tab-manager.log`: errori del server (entrambi non su git);
- `database/`: solo un `.gitignore` (qui finirebbe l'archivio se mancasse `DB_DATABASE`);
- `windows/`: gli script di Windows (avvio, finestrella, collegamenti, installazione, aggiornamento, disinstallazione, parti comuni) e l'icona `tab-manager.ico`;
- `docs/`: le specifiche; `tests/`: i test e le prove a mano (`tests/README.md`): `tests/server` (`node:test`), `tests/ui` (Playwright con l'Edge installato), `tests/windows` (Pester 5 o successivo), `tests/PROVE-MANUALI.md`. Un solo `package.json` (con Playwright) nella cartella `tests`: `npm test` rifà `npm run build` e lancia tutti i gruppi, con un riepilogo finale (`tests/run-all.js`); `npm run test:server`, `test:ui` e `test:windows` ne lanciano uno. `.github/workflows/test.yml`: gli stessi test su GitHub Actions (Windows, Node.js LTS) per le pull request da `develop` verso `main`. I test usano una copia dell'app in una cartella temporanea, con un archivio temporaneo e una cartella temporanea dell'app tutta loro (`TEMP`: file .pdf e profilo di Edge); GitHub è simulato. Gli script di Windows si provano con Windows PowerShell 5.1, con l'uscita di Pester riscritta come testo (altrimenti, fuori da una finestra del terminale, PowerShell la manderebbe in XML). `docs`, `tests` e `.github` sono solo per lo sviluppo (vedi §7);
- nella cartella principale: `package.json`, `package-lock.json`, `vite.config.js`, `.env.example`, `README.md`, `Installa Tab Manager.cmd`, `Disinstalla Tab Manager.cmd` e il collegamento `Tab Manager.lnk` (creato dall'installazione, non su git).

**Note sull'ambiente**:
- **Smart App Control** blocca i programmi non firmati (anche un `.exe` costruito da noi): l'app usa solo Node.js e Microsoft Edge, che sono firmati, più gli script di Windows.
- **PowerShell 5.1 non supporta `&&`**: i comandi vanno eseguiti uno alla volta, oppure si usa PowerShell 7.
- La **Execution Policy** è `RemoteSigned` per l'utente corrente, così `npm` funziona.
- Il percorso contiene spazi: nei comandi va scritto **tra virgolette**.

---

## 2. Avvio come app desktop

### Cosa fa
- L'app si apre dal collegamento **"Tab Manager"** (sul desktop e nella cartella del progetto), senza terminali: una finestra tutta sua, senza barra degli indirizzi, schede o menu, con titolo e icona di Tab Manager (anche nella barra delle applicazioni).
- Appena cliccato il collegamento compare una **finestrella di avanzamento** con il tema scelto nell'app: "Tab Manager" e, sotto, il passaggio in corso ("Avvio del server", "Apertura della finestra"). Si chiude quando la prima pagina è caricata.
- La finestra dell'app è di 1280 × 900, **al centro dello schermo principale** (su uno schermo più piccolo lo riempie), e si apre **in primo piano**, con il focus.
- **Un solo avvio alla volta**: cliccare più volte il collegamento non apre più finestre. **Una sola finestra**: se l'app è già aperta, il collegamento porta davanti quella che c'è (ripristinandola se è ridotta a icona); se non la trova (per esempio si sta chiudendo proprio in quel momento) ne apre una nuova.
- **Chiudere e riaprire subito** funziona: la nuova finestra non trova un server che si sta spegnendo (errore di Edge "127.0.0.1 ha rifiutato la connessione").
- Chiudendo la finestra il server si spegne.
- L'avvio non aspetta GitHub, nemmeno senza Internet: gli aggiornamenti si cercano dopo, dalla pagina (vedi §4).
- La finestra usa un profilo di Edge tutto suo: non entra nell'account Microsoft, non sincronizza niente (niente avviso "È in corso la sincronizzazione dei dati di esplorazione"), niente preferiti, password o estensioni dell'utente, niente schermate del primo avvio.
- Gli errori (Node.js o Edge non trovati, interfaccia non compilata, server che non parte) compaiono in una finestra di messaggio; se il server non parte, il messaggio indica il registro `storage\logs\tab-manager.log`. Se manca Node.js dice di rilanciare `Installa Tab Manager.cmd`.
- La finestra usa i file di `npm run build`; se `npm run dev` è acceso usa quello.

### Come è fatta
- **Perché Edge e non un programma compilato**: un eseguibile nostro non sarebbe firmato e Smart App Control lo bloccherebbe. Edge in "modalità app" (`--app=`) mostra solo la pagina; il server lo esegue Node.js. Nessuna libreria in più.
- **`windows/install-shortcut.ps1`** crea `Tab Manager.lnk` sul desktop e nella cartella del progetto: lancia `conhost.exe --headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File windows\tab-manager.ps1` (nessuna finestra del terminale; `Bypass` vale solo per quell'avvio, così l'app parte anche dove PowerShell non esegue script) con l'icona `windows\tab-manager.ico`. Contiene percorsi assoluti: quello della cartella del progetto è nel `.gitignore`; spostando la cartella si rilancia con `powershell -NoProfile -File windows\install-shortcut.ps1`.
- **`windows/tab-manager.ps1`**, lo script di avvio (usa `common.ps1`, vedi §6):
  - **lucchetti** (mutex di Windows con nome): `Local\TabManager-Avvio` lo tiene chi sta avviando l'app (o `update.ps1` per tutto l'aggiornamento) e si libera appena la finestra è aperta; un altro avvio che lo trova occupato esce. `Local\TabManager-Arresto` protegge lo spegnimento: ogni avvio prima aspetta che sia libero (al massimo 15 secondi); lo script che ha acceso il server, trovata la finestra chiusa, prende entrambi i lucchetti senza aspettare (se quello di avvio è occupato non spegne niente: un nuovo avvio sta per usare quel server), ricontrolla la finestra, spegne il server, aspetta che la porta si chiuda (al massimo 5 secondi) e solo allora li libera. Un lucchetto rimasto da uno script chiuso male vale come libero;
  - **app già aperta**: se la porta 8765 risponde, cerca la finestra (`Get-AppWindow`: processo di Edge con il profilo dell'app e titolo "Tab-Manager …") e la porta davanti, poi esce senza finestrella;
  - **server**: `node --disable-warning=ExperimentalWarning server\server.js --port 8765`, nascosto, dalla cartella dell'app (`--disable-warning` nasconde l'avviso sul modulo SQLite "sperimentale"); aspetta che risponda (di solito meno di un secondo, al massimo 30), ma smette subito se il processo si chiude da solo. La porta si controlla una volta prima di accendere il server (nel frattempo nessun altro avvio può accenderlo: lo script tiene il lucchetto), poi ogni 100 ms;
  - **Edge**: `--app=http://127.0.0.1:8765`, `--user-data-dir=%LOCALAPPDATA%\TabManager\Edge`, `--window-size` e `--window-position` calcolati dall'area di lavoro (`[System.Windows.SystemParameters]::WorkArea`, in unità logiche come Edge), `--no-first-run`, `--no-default-browser-check`, `--hide-crash-restore-bubble` (niente "Ripristina pagine" dopo la chiusura per l'aggiornamento), `--disable-features=msImplicitSignin,msEdgeStartupBoost` (niente accesso automatico all'account e niente Edge che riparte in background con il profilo di tutti i giorni; nomi interni di Edge, in un solo `--disable-features` perché Edge legge solo l'ultimo) e `--disable-sync`;
  - **finestrella e primo piano**: la finestrella si chiude quando la finestra di Edge ha il titolo della pagina (si guardano solo i processi con il profilo dell'app), più 0,3 secondi, al massimo 20 secondi. Prima di chiuderla, `Show-AppWindow` porta la finestra davanti con le funzioni di `user32.dll` (ripristina se ridotta a icona, `SetWindowPos` con `HWND_TOPMOST` e subito `HWND_NOTOPMOST`, `SetForegroundWindow`; se Windows rifiuta, simula il tasto Alt e riprova): Windows lascia cambiare la finestra in primo piano solo a chi ne ha una, e la finestrella è dello script. Se non riesce, l'app si apre lo stesso;
  - **dopo l'apertura**: lo script che ha acceso il server resta acceso finché la finestra è aperta, controlla le richieste di aggiornamento (vedi §4) e alla fine spegne il server;
  - **`public\hot`** rimasto da un `npm run dev` chiuso male (server di Vite che non risponde) viene tolto, altrimenti le pagine resterebbero senza stile; senza `public\hot` e senza `public\build\manifest.json` dà l'errore "Mancano i file dell'interfaccia".
- **`windows/splash.ps1`**, la finestrella, caricata con il dot-sourcing da `tab-manager.ps1` e `update.ps1`: `Start-Splash 'messaggio' 'dettaglio' [minuti]`, `Set-Splash`, `Stop-Splash`. Finestra WPF sempre in primo piano al centro dello schermo, con messaggio, dettaglio grigio (nascosto se vuoto) e barra di avanzamento. Il tema viene da `storage\app\private\theme.txt` (la copia del tema scritta dall'app, vedi `04-pagine.md`, §1): scuro anche se il file manca. Gira in un runspace STA a parte; lo script le parla con una tabella condivisa, che un timer legge ogni 200 ms. L'icona si legge tutta in memoria, perché un file tenuto aperto da WPF non si potrebbe sostituire durante l'aggiornamento. Si chiude da sola dopo i minuti indicati (2 per l'avvio, 30 per l'aggiornamento).

---

## 3. Installazione

### Cosa fa
- Su un computer senza l'ambiente di sviluppo l'app si installa con un doppio clic (istruzioni nel `README.md`): su GitHub **Code → Download ZIP**; prima di estrarre, tasto destro sullo ZIP → Proprietà → **Sblocca**; "Estrai tutto" e doppio clic su **`Installa Tab Manager.cmd`**.
- La finestra dell'installazione si chiude da sola se tutto è andato bene; se qualcosa non va resta aperta con l'errore.
- Lo stesso file serve per reinstallare e per aggiornare a mano: si può rilanciare quando si vuole.
- Se la cartella dell'app è dentro OneDrive avvisa (in giallo) di spostarla fuori, per esempio in `C:\TabManager`, e prosegue.
- Se Node.js manca o è più vecchio della 22.13 lo installa o lo aggiorna con winget (Windows chiede una conferma); se non ci riesce si ferma e rimanda a https://nodejs.org.
- L'archivio dei brani va in **`Documenti\Tab Manager\database.sqlite`** (anche se Documenti è su OneDrive), con la cartella `Backup` accanto. Un archivio che esiste già non si perde: prima se ne fa una copia "prima dell'aggiornamento", poi si aggiorna. Alla prima installazione l'archivio è vuoto.
- Alla fine crea i collegamenti e apre l'app.

### Come è fatta
- **Perché "Sblocca"**: Windows segna i file scaricati da Internet e i file estratti ereditano il segno; con Smart App Control attivo i file eseguibili segnati (`.cmd`, `.ps1`, `.lnk`) vengono bloccati senza possibilità di aggirare il blocco. Per lo stesso motivo l'"eseguibile" è un file di comandi e non un `.exe`.
- `Installa Tab Manager.cmd` avvia `windows\setup.ps1` con `-ExecutionPolicy Bypass` (solo per quell'avvio) e si ferma con `pause` se il codice di uscita non è 0.
- **`windows\setup.ps1`** (usa `common.ps1`, vedi §6):
  1. disattiva la "Modifica rapida" della console (`Disable-QuickEdit`);
  2. controlla OneDrive (`%OneDrive%`, `%OneDriveConsumer%`, `%OneDriveCommercial%`) e toglie il segno di Internet ai file dell'app (`Unblock-File`, tranne `node_modules`);
  3. Node.js: rilegge il PATH, poi `winget upgrade` o `winget install --id OpenJS.NodeJS.LTS`;
  4. `.env`: solo se manca, copia di `.env.example`; crea `Documenti\Tab Manager` e `Backup` (`[Environment]::GetFolderPath('MyDocuments')`);
  5. `npm install --no-fund --no-audit` e `npm run build`, con l'input vuoto (non restano mai in attesa della tastiera);
  6. `node server\cli.js set-database <Documenti\Tab Manager\database.sqlite>`: scrive `DB_DATABASE` nel `.env` solo se cambia (vedi §6);
  7. se l'archivio non c'è, `cli.js migrate` (lo crea vuoto); se c'è, `cli.js backup --label="prima dell'aggiornamento"` e poi `migrate`;
  8. esegue `install-shortcut.ps1` e apre l'app dal collegamento (con `-NoLaunch`, usato da `update.ps1`, non la apre).
  
  I comandi di `cli.js` partono con `--disable-warning=ExperimentalWarning`; se uno non riesce, l'installazione si ferma.

---

## 4. Aggiornamento automatico

### Cosa fa
- Le installazioni da ZIP si aggiornano, **quando lo chiede l'utente**, con le **Release** di GitHub (repository pubblico `lorenzo-rosselli/tab-manager`): un push su `main` non arriva agli altri computer finché non si pubblica una Release (con un tag come `v1.1`).
- Il **pulsante "Aggiornamento disponibile"** (vedi `04-pagine.md`, §1) compare quando l'ultima versione pubblicata è diversa da quella installata (sempre sul computer di sviluppo, per provarlo). L'app controlla in background appena aperta la finestra e poi ogni 3 minuti: l'utente usa subito l'app e il pulsante compare dopo qualche istante. Senza Internet l'app non rallenta, il pulsante resta com'era e si riprova dopo 15 minuti.
- La **ricerca a mano** (pulsante, o menu Opzioni → "Cerca aggiornamenti") chiede sempre a GitHub. Sul computer di sviluppo mostra solo l'ultima versione e non installa.
- Dopo "Sì" l'app si chiude e compare solo la finestrella **"Aggiornamento di Tab Manager in corso"** con la versione e il passaggio ("Versione 1.1.0 – download della nuova versione", poi "copia di sicurezza della versione attuale", "sostituzione dei file", "installazione della nuova versione (qualche minuto)"); alla fine "Tab Manager aggiornato!" e l'app si riapre da sola. Nessuna finestra del terminale.
- I brani non vengono mai toccati (prima si fa la copia "prima dell'aggiornamento"); restano anche i file di questo computer (`.env`, librerie, interfaccia compilata, stato dell'app, collegamento, versione installata).
- Alla prima pagina dopo l'aggiornamento compare, una volta sola, la finestra **"Tab-Manager aggiornato alla versione …!"** con le note della Release (vedi `04-pagine.md`, §2).
- **Se un passo non riesce**: la finestrella diventa "Aggiornamento non riuscito – ripristino della versione precedente", la versione precedente viene rimessa, poi un messaggio spiega l'errore, aggiunge "Tab Manager resta alla versione precedente." (oppure, se anche il ripristino non riesce, "Errore nel ripristino della versione precedente. Rilancia "Installa Tab Manager.cmd" oppure scarica di nuovo l'app da GitHub.") e dice dov'è il registro; con OK si apre l'app. Il pulsante resta: si può riprovare.
- Ogni computer fa al massimo 20 richieste all'ora a GitHub, sotto il limite di 60 all'ora senza login (che vale per indirizzo IP).

### Come è fatta
- **Un solo elenco** (`server/update-checker.js`): una chiamata `GET https://api.github.com/repos/lorenzo-rosselli/tab-manager/releases?per_page=100` (intestazioni `User-Agent` e `Accept`); si tengono le Release pubblicate (né bozze né pre-release) con tag fatto di numeri e punti, ordinate dalla più recente per `published_at`, salvate in `storage/app/private/release-notes.json` con `fetched_at`, `failed_at` (ultimo tentativo fallito) e `checking_at` (ricerca in corso), in secondi Unix. La prima è l'ultima versione (la spunta "latest" di GitHub non conta). La versione installata è `windows\version.txt` (nel `.gitignore`, letta da `server/app-version.js`): c'è un aggiornamento se l'ultima è diversa, anche quando il file manca.
- **Tempi**: ogni chiamata ha un limite (`AbortSignal.timeout`) che vale per tutta la richiesta; 3 secondi in background, 10 a mano. `RELEASES_TTL` = 180 s (età massima dell'elenco), `RETRY_AFTER` = 900 s (attesa dopo un errore), `CHECKING_FOR` = 30 s (durata del segno "ricerca in corso": nel frattempo le altre richieste non chiamano GitHub). Il controllo in background non dà mai errore.
- **Chi chiede cosa**: la pagina (`resources/js/app.js`, non nel form) chiama `GET /updates/refresh`; il layout legge solo il file (`status()`). La ricerca a mano è `GET /updates/check`; "Sì" è `POST /updates/install`, che ricontrolla l'ultima Release (il browser non sceglie il tag), rifiuta sul computer di sviluppo (403) o se non c'è niente da installare (409) e scrive il tag in `storage\app\private\update-request.txt` (`requestInstall()`). Il server non avvia programmi di Windows (vedi `03-server-e-dati.md`, §2).
- **Avvio dell'aggiornamento** (`tab-manager.ps1`, lo script che ha acceso il server): controlla la richiesta ogni secondo nei primi cinque, poi ogni due (`Get-UpdateRequest`: cancella il file e accetta solo un tag valido, mai sul computer di sviluppo). Quando la trova mostra la finestrella con la versione, chiude la finestra dell'app (`CloseMainWindow()`, dopo 5 secondi per forza), spegne il server e avvia `update.ps1 -Tag <tag>` con `conhost.exe --headless`; la sua finestrella resta 3 secondi, finché compare quella di `update.ps1` nello stesso punto. Una richiesta rimasta da una chiusura non regolare si cancella al prossimo avvio del server.
- **`windows/update.ps1`** (usa `common.ps1`): rifiuta un tag non valido, prende il lucchetto di avvio e scrive tutto nel registro `%LOCALAPPDATA%\TabManager\aggiornamento.log` (`Start-Transcript`, riscritto a ogni aggiornamento); l'uscita di `setup.ps1` e di npm passa da `2>&1 | Out-Host` con `$ErrorActionPreference = 'Continue'`, perché Windows PowerShell trasformerebbe in errori le righe che npm scrive su stderr: conta solo il codice di uscita. Passaggi:
  1. scarica `https://github.com/lorenzo-rosselli/tab-manager/archive/refs/tags/<tag>.zip` in `%TEMP%\TabManager-update` (`Invoke-WebRequest` senza barra di avanzamento, che in PowerShell 5.1 lo rallenta molto) e lo estrae; lo ZIP contiene una sola cartella, che deve avere `package.json` e `server\server.js`. Un file scaricato da PowerShell non ha il segno di Internet;
  2. copia la versione attuale in `%LOCALAPPDATA%\TabManager\versione-precedente` (senza `node_modules`);
  3. mette i file nuovi al posto dei vecchi con la copia a specchio (`Invoke-Mirror`), che toglie anche i file che la nuova versione non ha più; restano le cartelle `.git`, `node_modules`, `storage`, `public\build` e i file `.env`, `Tab Manager.lnk`, `hot`, `version.txt`, `database.sqlite*`;
  4. esegue il `setup.ps1` della nuova versione con `-NoLaunch` (Node.js, librerie, interfaccia, copia dell'archivio, migrazioni);
  5. scrive il tag in `version.txt`;
  6. `node server\cli.js save-update-notes --tag=<tag>`: legge le note da `https://api.github.com/repos/lorenzo-rosselli/tab-manager/releases/tags/<tag>` (campo `body`, al massimo 10 secondi) e scrive `storage\app\private\update-notes.json` (`{"version": "v1.1.0", "notes": "..."}`; note vuote se GitHub non risponde). Se non riesce, l'aggiornamento resta valido;
  7. cancella la cartella temporanea e apre l'app come il collegamento.
  
  Se un passo fallisce rimette la versione precedente con la stessa copia a specchio al contrario e lascia `version.txt` com'era. Il file `update.ps1` viene sostituito mentre gira: non è un problema, perché PowerShell legge tutto lo script prima di eseguirlo.

---

## 5. Disinstallazione

### Cosa fa
- Doppio clic su **`Disinstalla Tab Manager.cmd`**: chiede conferma (S/N) prima di fare qualsiasi cosa; con N non tocca niente.
- Chiude l'app se è aperta e fa una **copia dell'archivio** "prima della disinstallazione" (se non riesce avvisa in giallo e prosegue: l'archivio comunque non si tocca).
- Cancella i collegamenti (quello sul desktop solo se è davvero di Tab Manager), il profilo di Edge dell'app, la cartella usata per creare i file .pdf, la copia della versione precedente e il registro dell'aggiornamento; la cartella `%LOCALAPPDATA%\TabManager` se resta vuota.
- **Non tocca mai l'archivio dei brani né le sue copie** (`Documenti\Tab Manager`); chi vuole cancellarli lo fa a mano.
- **Non cancella la cartella dell'app** (uno script non può cancellare la cartella da cui è in esecuzione, e sul computer di sviluppo è il progetto con git) e **non disinstalla Node.js**, che può servire ad altri programmi (il `README.md` spiega come toglierlo).
- Alla fine mostra un **riepilogo in una finestra di messaggio**: dov'è l'archivio con le sue copie, la cartella dell'app da cancellare a mano e la nota su Node.js; icona di avviso se la copia non è riuscita o se l'archivio è dentro la cartella dell'app (in quel caso consiglia di rilanciare l'installazione o di copiarlo prima di cancellare la cartella).
- Nient'altro resta sul computer: l'app non crea servizi, voci nel registro o avvii automatici.

### Come è fatta
- `Disinstalla Tab Manager.cmd` avvia `windows\uninstall.ps1` come l'installatore avvia `setup.ps1`. Lo script usa `common.ps1` e disattiva la "Modifica rapida".
- Chiusura dell'app: i processi di Edge con il profilo dell'app (`Get-AppEdgeProcess`) e `node.exe` con `server\server.js` e `--port 8765`.
- Archivio: il percorso lo dà `node server\cli.js database-path` (la stessa regola dell'app, vedi `06-export-e-backup.md`, §2); senza Node.js si indica `Documenti\Tab Manager\database.sqlite`. La copia è `cli.js backup --label="prima della disinstallazione"`.
- Cartelle cancellate: `%LOCALAPPDATA%\TabManager\Edge` (riprova per qualche secondo se Edge tiene ancora i file aperti), `%TEMP%\TabManager-pdf` (vedi `06-export-e-backup.md`, §1), `%LOCALAPPDATA%\TabManager\versione-precedente` e `aggiornamento.log`.
- Il riepilogo usa `System.Windows.MessageBox` perché la finestra del terminale si chiude da sola appena lo script finisce.

---

## 6. Parti comuni degli script

### Cosa fa
- Gli script di Windows condividono costanti e funzioni in un solo file: un valore come la porta, il profilo di Edge o il nome di un lucchetto si cambia in un punto solo.
- Le parti che non dipendono da Windows (percorso dell'archivio nel `.env`, note della Release) sono comandi di Node, provati dai test del server. Le funzioni PowerShell sono provate con Pester 5 o successivo (`tests/windows`); quello che richiede Windows "vero" (finestre, lucchetti, aggiornamento completo) si prova a mano con `tests/PROVE-MANUALI.md`.

### Come è fatta
- **`windows/common.ps1`**, caricato con il dot-sourcing (`. (Join-Path $PSScriptRoot 'common.ps1')`) da `tab-manager.ps1`, `update.ps1`, `setup.ps1` e `uninstall.ps1`:
  - costanti: `$AppRoot` (cartella dell'app), `$AppPort` (8765), `$AppDataDir` (`%LOCALAPPDATA%\TabManager`), `$EdgeProfile` (`…\TabManager\Edge`), `$StartLockName` (`Local\TabManager-Avvio`), `$UpdateRequestFile` (`storage\app\private\update-request.txt`);
  - `Write-Step` (messaggio di un passaggio), `Disable-QuickEdit` (toglie la "Modifica rapida" della console con `SetConsoleMode`: con la modifica rapida un clic nella finestra mette in pausa lo script);
  - `Get-Node` (`node.exe` nel PATH, altrimenti in `C:\Program Files\nodejs`), `Find-Edge` (`%ProgramFiles(x86)%` e `%ProgramFiles%\Microsoft\Edge\Application`, come `server/pdf.js`);
  - `Test-Port` (aspetta al massimo 250 ms: su una porta chiusa Windows riproverebbe per circa 2 secondi, mentre un server acceso risponde subito), `Get-AppEdgeProcess` (processi di Edge con il profilo dell'app);
  - `Test-ReleaseTag` (`^v?\d+(\.\d+)*$` con `-cmatch`, che distingue le maiuscole: la stessa regola di `server/update-checker.js`, perché il tag finisce in una riga di comando), `Get-UpdateRequest`;
  - `Invoke-Mirror` (robocopy `/MIR`; le cartelle escluse si passano con il percorso di origine e di arrivo; riprova 10 volte ogni 3 secondi i file bloccati per poco da antivirus, OneDrive o indicizzazione; scrive nel registro i file che non riesce a copiare; codici 0–7 = riuscito);
  - `Invoke-NodeCli` (esegue un comando di `server/cli.js` con l'input vuoto e ne restituisce le righe; non ferma mai lo script: com'è andata lo dice `$LASTEXITCODE`).
- **`server/cli.js`**, i comandi per gli script (codice di uscita 0 se riuscito, 1 in caso di errore; nessuno usa `node_modules`, quindi funzionano anche prima di `npm install`):

  | Comando | Cosa fa | Chi lo usa |
  |---|---|---|
  | `migrate` | Migrazioni nuove; su un archivio che non c'è lo crea | `setup.ps1` |
  | `backup [--label=testo]` | Copia dell'archivio in `Backup` (senza etichetta: "manuale"; vedi `06-export-e-backup.md`, §2) | `setup.ps1`, `uninstall.ps1` |
  | `database-path` | Scrive il percorso dell'archivio che l'app usa | `uninstall.ps1` |
  | `set-database <percorso>` | Scrive il percorso dell'archivio nel `.env` | `setup.ps1` |
  | `save-update-notes --tag=<tag>` | Salva le note della Release installata | `update.ps1` |

- `set-database` usa `server/env-file.js`: se `DB_DATABASE` indica già quel file (maiuscole, barre e percorsi relativi non contano) il `.env` non cambia; altrimenti toglie le righe `DB_DATABASE` vecchie (anche commentate) e aggiunge in fondo `DB_DATABASE='C:/…/database.sqlite'`: barre `/`, che Node accetta anche su Windows, tra apici perché il percorso ha spazi (tra virgolette doppie se contiene un apice). Il file resta in UTF-8 senza BOM, con gli a capo che aveva (un file nuovo o vuoto prende quelli di Windows). `save-update-notes` usa `saveUpdateNotes()` di `server/update-checker.js`.
- Gli script sono in UTF-8 **con BOM** (Windows PowerShell 5.1 senza BOM leggerebbe male le lettere accentate) e con a capo CRLF.

---

## 7. File esclusi dagli ZIP di GitHub

### Cosa fa
- Gli ZIP che GitHub crea ("Download ZIP" e archivi delle Release) contengono solo quello che serve a chi installa: niente test, specifiche, GitHub Actions e file di configurazione dell'editor. Nelle installazioni esistenti la cartella `docs` sparisce al primo aggiornamento (la copia a specchio toglie i file che la nuova versione non ha più).
- I file `.cmd` e `.ps1` hanno a capo CRLF anche nello ZIP: `cmd.exe` e PowerShell 5.1 li vogliono così.

### Come è fatta
- `.gitattributes`: `* text=auto eol=lf`; `*.cmd` e `*.ps1` con `eol=crlf`; `*.ico` e `*.sqlite` binari; `export-ignore` per `/tests`, `/docs`, `/.github`, `/.editorconfig` e `/.gitattributes` (le terminazioni di riga si applicano comunque quando GitHub crea lo ZIP).
- `.editorconfig` (VS Code con l'estensione EditorConfig): `*.cmd` e `*.ps1` con a capo CRLF, `*.ps1` in UTF-8 con BOM; tutti gli altri file in UTF-8 con a capo LF.
