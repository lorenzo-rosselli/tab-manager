# Tab Manager – Specifiche tecniche

> Descrizione completa dell'applicazione com'è: basta per ricrearla da zero.
> Da passare all'assistente all'inizio di una nuova sessione di lavoro.

---

## 1. Descrizione del programma

**Tab Manager** è una piccola applicazione web, personale e locale, per **scrivere, archiviare ed esportare in Word (.docx) tabulature per basso e chitarra** e parti per voce (anche con gli accordi).

L'app **non cerca e non genera** le tabulature da sola. È l'utente che le scrive o le incolla su un **foglio** che è già il documento Word finale (stessa pagina, stessa formattazione), e l'app lo archivia e lo esporta in .docx, pronto da stampare o da modificare.

### Obiettivi
- Essere **snella e leggerissima**: poche pagine, nessun framework JavaScript nelle pagine (solo un editor di testo per il foglio, l'impaginazione del foglio in pagine A4 e poche righe per il tema, le finestre degli aggiornamenti e il tasto Esc), nessun servizio esterno.
- **Aprirsi in fretta**: un solo programma (Node.js) fa da server e da archivio; la finestra compare in pochi secondi anche dopo l'accensione del PC, e ogni pagina risponde in pochi millisecondi.
- Usare un solo utente, sul proprio computer, senza login.
- Aprirsi come un programma: collegamento sul desktop con la sua icona e finestra dedicata (vedi sezione 2, "Avvio come app desktop").
- **Non perdere mai i brani**: archivio fuori dalla cartella dell'app (in Documenti), copie automatiche prima di ogni aggiornamento e della disinstallazione, e backup ZIP scaricabile (vedi sezione 2, "Archivio dei brani e copie di sicurezza").

### Cosa NON fa (fuori dallo scopo)
- Non scarica le tabulature da siti esterni (niente scraping: ci sono problemi legali e di diritto d'autore).
- Non usa l'intelligenza artificiale per generare le note musicali.
- Non trascrive dall'audio.
- Non gestisce più utenti: niente registrazione né login.

---

## 2. Ambiente di sviluppo

| Elemento | Valore |
|---|---|
| Sistema operativo | Windows 11 (con Smart App Control attivo) |
| Node.js / npm | Node v26 (installazione Windows); l'app chiede almeno **Node 22.13** (modulo `node:sqlite` senza opzioni) |
| Editor | Visual Studio Code |
| Terminale | Windows PowerShell 5.1 (consigliato PowerShell 7) |
| Cartella progetto | `D:\Workspaces\Rosse Production\Tab Manager` (repository GitHub `lorenzo-rosselli/tab-manager`, ramo `main`) |

### Struttura della cartella del progetto
- `server/`: il server dell'app (Node.js, moduli ES): `server.js` (avvio), `app.js` (Express), `routes.js` (rotte), `config.js`, `db.js` (archivio e migrazioni), `songs.js`, `instrument.js`, `tab-document.js`, `validation.js`, `flash.js`, `docx.js`, `backup.js`, `update-checker.js`, `update-notes.js`, `app-version.js`, `app-theme.js`, `vite.js`, `html.js`, `seed.js`, `cli.js` (comandi per gli script di Windows); `server/views/` le pagine (`layout.js`, `songs.js`, `form.js`, `updates.js`, `icons.js`); `server/icons/` le icone SVG;
- `resources/`: i sorgenti delle pagine compilati da Vite: `css/app.css`, `js/app.js`, `js/tab-editor.js`, `js/tab-pages.js`;
- `public/`: icona dell'app (`favicon.svg`, `favicon.ico`) e, dopo `npm run build`, i file compilati in `public/build` (non su git);
- `storage/app/private/`: piccoli file di stato scritti dall'app (tema per la finestrella di avvio, elenco delle Release, note dell'ultimo aggiornamento, richiesta di aggiornamento; non su git); `storage/logs/`: registro degli errori del server (`tab-manager.log`, non su git);
- `database/`: solo un `.gitignore` (qui finirebbe l'archivio se mancasse `DB_DATABASE` nel `.env`);
- `docs/`: questo documento, `Specifiche-Tecniche.md`;
- `windows/`: gli script per Windows, cioè avvio in finestra dedicata, collegamenti, installazione, aggiornamento automatico e disinstallazione (vedi "Avvio come app desktop");
- nella cartella principale: `package.json` e `package-lock.json`, `vite.config.js`, `.env.example`, `README.md` (istruzioni per chi installa l'app, mostrate da GitHub), `Installa Tab Manager.cmd` (il file da cliccare per installare o aggiornare), `Disinstalla Tab Manager.cmd` (il file da cliccare per disinstallare), il collegamento `Tab Manager.lnk` (creato dall'installazione, non su git) e il file segnaposto `artisan` (senza codice: l'`update.ps1` delle installazioni più vecchie accetta lo ZIP di una nuova versione solo se lo contiene; non va cancellato).

### Note sull'ambiente
- **Smart App Control** blocca i programmi non firmati (anche un `.exe` costruito da noi). Node.js e Microsoft Edge sono firmati: l'app usa solo loro, più gli script di Windows (file locali sbloccati).
- **PowerShell 5.1 non supporta `&&`**: i comandi vanno eseguiti uno alla volta, oppure si usa PowerShell 7.
- La **Execution Policy** è stata impostata a `RemoteSigned` per l'utente corrente, così `npm` funziona.
- Il percorso `Rosse Production\Tab Manager` contiene spazi: nei comandi va scritto **tra virgolette**.
- **Sviluppo**: `npm install` una volta, poi **`npm run dev`**, che accende insieme (con `concurrently`) il server di Vite (CSS e JavaScript sempre aggiornati, su `http://127.0.0.1:5173`) e il server dell'app su `http://127.0.0.1:8000`, che si riavvia da solo a ogni modifica di `server/` (`node --watch`). Usa l'archivio vero, indicato da `DB_DATABASE` nel `.env`. `npm start` accende solo il server (porta 8000, con i file di `npm run build`).

### Avvio come app desktop (finestra dedicata)
Per l'uso di tutti i giorni l'app si apre dal collegamento **"Tab Manager"** (sul desktop e nella cartella del progetto), senza terminali: una finestra tutta sua, senza barra degli indirizzi, schede o menu, con titolo e icona di Tab Manager (anche nella barra delle applicazioni).
- **Perché non un programma compilato** (per esempio con Electron): un eseguibile costruito da noi non sarebbe firmato e Smart App Control lo bloccherebbe. Si usa invece Microsoft Edge, già installato e firmato, in "modalità app" (`--app=`), che mostra solo la pagina, con il server dell'app eseguito da Node.js (anch'esso firmato). Nessuna libreria in più.
- File nella cartella `windows/` del progetto (oltre a `setup.ps1`, `update.ps1` e `uninstall.ps1`, vedi "Installazione su un altro computer", "Aggiornamento automatico" e "Disinstallazione"):
  - `tab-manager.ps1`: script di avvio. **Un solo avvio alla volta**: all'inizio prende un "lucchetto" di Windows con nome (`System.Threading.Mutex` `Local\TabManager-Avvio`); se è già preso (l'app si sta avviando, o `update.ps1` la sta aggiornando) esce senza fare niente, così cliccare più volte il collegamento non apre più finestre. Lo libera appena la finestra dell'app è aperta (da lì un altro clic apre un'altra finestra, come prima); `update.ps1` lo prende e lo tiene fino alla fine dell'aggiornamento. Un lucchetto rimasto da uno script chiuso male (`AbandonedMutexException`) vale come libero. **Chiudere e riaprire subito**: un secondo lucchetto, `Local\TabManager-Arresto`, protegge lo spegnimento del server. Lo script che ha acceso il server, quando trova la finestra chiusa, prende senza aspettare prima questo lucchetto e poi quello dell'avvio (`Enter-StopLock`); se quello dell'avvio è occupato (un nuovo avvio sta per usare questo server) non spegne niente e continua a controllare la finestra. Con i due lucchetti ricontrolla la finestra, spegne il server, aspetta che la porta 8765 sia chiusa (al massimo 5 secondi) e solo allora li libera. Ogni avvio, prima di tutto, aspetta che il lucchetto dello spegnimento sia libero (`Wait-Stop`, al massimo 15 secondi): così chi riapre l'app mentre il server si sta spegnendo trova la porta libera e accende un server nuovo, invece di aprire la finestra su un server che sta per spegnersi (errore di Edge "127.0.0.1 ha rifiutato la connessione"). **Finestrella di avanzamento** (`splash.ps1`): se l'app non è già aperta compare subito e dice cosa sta succedendo: il messaggio principale "Tab Manager" e, sotto, il passaggio in corso ("Avvio del server", "Apertura della finestra"). Si chiude quando la prima pagina è caricata, cioè quando la finestra di Edge dell'app ha il titolo della pagina ("Tab-Manager …"; `Get-AppWindow` guarda solo il processo di Edge appena avviato e quelli con il profilo dell'app, così una scheda con lo stesso titolo nel browser di tutti i giorni non conta), più 0,3 secondi perché Edge la disegni (al massimo 20 secondi), oppure prima di un messaggio di errore. **La finestra dell'app si apre in primo piano**, davanti alle altre finestre aperte e con il focus: Windows non lascia passare davanti la finestra di un programma avviato da uno script senza finestra, quindi, prima di chiudere la finestrella (che è dello script e gli dà il diritto di cambiare la finestra in primo piano), `Show-AppWindow` usa le funzioni di Windows (`user32.dll`, con `Add-Type`, compilato mentre Edge carica la pagina): ripristina la finestra se è ridotta a icona, la mette sopra tutte (`SetWindowPos` con `HWND_TOPMOST`) e subito dopo la toglie da "sempre in primo piano" (`HWND_NOTOPMOST`), poi le dà il focus (`SetForegroundWindow`); se Windows lo rifiuta, simula la pressione del tasto Alt, che sblocca il cambio di finestra, e riprova. Se qualcosa non riesce, l'app si apre lo stesso. All'avvio lo script non cerca e non installa aggiornamenti: la ricerca per il pulsante "Aggiornamento disponibile" la fa la pagina, in background, dopo l'apertura della finestra (vedi "Aggiornamento automatico"), così l'avvio non aspetta GitHub, nemmeno senza Internet; il parametro `-SkipUpdate` non fa niente e resta solo perché l'`update.ps1` delle versioni precedenti riapre l'app passandolo. **Quale Node.js**: `node.exe` nel PATH, altrimenti quello della cartella predefinita `C:\Program Files\nodejs`; se manca, un messaggio dice di rilanciare `Installa Tab Manager.cmd`. Poi trova Edge; avvia di nascosto il server dell'app sulla **porta 8765** (`node --disable-warning=ExperimentalWarning server\server.js --port 8765`, dalla cartella dell'app; `--disable-warning` nasconde l'avviso di Node sul modulo SQLite ancora segnato come sperimentale; porta diversa dalla 8000 dello sviluppo) e aspetta che risponda: di solito meno di un secondo, al massimo 30 secondi; se il processo del server si chiude da solo (per esempio porta occupata) smette subito di aspettare e il messaggio di errore indica il registro `storage\logs\tab-manager.log`. **Controllo della porta** (`Test-Port`): prova a collegarsi aspettando al massimo 250 ms, perché su una porta chiusa Windows riprova la connessione per circa 2 secondi prima di arrendersi, mentre un server acceso risponde subito; prima di accendere il server la porta si controlla una volta sola (lo stesso risultato decide se mostrare la finestrella e se accendere il server: nel frattempo nessun altro avvio può accenderlo, perché lo script tiene il lucchetto), poi ogni 100 ms finché il server risponde. Quando il server risponde apre Edge con `--app=http://127.0.0.1:8765` e un profilo tutto suo (`--user-data-dir=%LOCALAPPDATA%\TabManager\Edge`), con la finestra di 1280 × 900 **al centro dello schermo principale** (`--window-size` e `--window-position`, calcolati dall'area di lavoro `[System.Windows.SystemParameters]::WorkArea`, cioè lo schermo senza la barra delle applicazioni, in unità logiche come le misure di Edge; su uno schermo più piccolo la finestra lo riempie). Finché la finestra è aperta controlla se dall'app è stato chiesto un aggiornamento (vedi "Aggiornamento automatico"). Quando non resta nessun processo di Edge con quel profilo (finestra chiusa), spegne il server (`Stop-Process`). Se il server è già acceso (seconda finestra), apre solo la finestra. Gli errori (Node.js o Edge non trovati, interfaccia non compilata, server che non parte) compaiono in una finestra di messaggio;
  - `splash.ps1`: la finestrella di avanzamento, usata da `tab-manager.ps1` e `update.ps1` con il dot-sourcing (`. splash.ps1`): `Start-Splash 'messaggio' 'dettaglio' [minuti]` la mostra, `Set-Splash` cambia i due messaggi, `Stop-Splash` la chiude. È una finestra WPF sempre in primo piano al centro dello schermo, con il messaggio principale, sotto un messaggio più piccolo e grigio (nascosto se vuoto) e una barra di avanzamento arancione. **Ha il tema scelto nell'app**: `Get-SplashColors` legge `storage\app\private\theme.txt` (la copia del tema che l'app scrive, vedi sezione 5, "Aspetto generale") e usa gli stessi colori delle pagine: scuro (anche se il file manca, come il tema predefinito dell'app) con sfondo `gray-900`, bordo e barra `gray-700`, testo bianco e dettaglio `gray-400`; chiaro con sfondo bianco, bordo e barra `gray-200`, testo `gray-900` e dettaglio `gray-600`. I colori sostituiscono i segnaposto `__Nome__` nel XAML prima di caricarlo. L'icona della finestra (`tab-manager.ico`) viene letta tutta in memoria (`MemoryStream` e `BitmapCacheOption.OnLoad`): caricata dal percorso, WPF terrebbe il file aperto finché lo script è in esecuzione e `update.ps1` non potrebbe sostituirlo. Gira in un runspace a parte, in modalità STA, così resta viva mentre lo script aspetta; lo script le parla attraverso una tabella condivisa (`[hashtable]::Synchronized`), che un timer della finestra legge ogni 200 ms per ricopiare i messaggi e controllare il segnale `Close`. Si chiude da sola dopo i minuti indicati (2 per l'avvio, 30 per l'aggiornamento), per sicurezza, e comunque quando lo script finisce;
  - `install-shortcut.ps1`: crea il collegamento `Tab Manager.lnk` sul desktop e nella cartella del progetto (da eseguire una volta, e di nuovo se si sposta la cartella del progetto, con `powershell -NoProfile -File windows\install-shortcut.ps1`: funziona sia da PowerShell sia dal Prompt dei comandi, dove scrivere solo il nome del file `.ps1` lo aprirebbe nel Blocco note). Il collegamento lancia `conhost.exe --headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File windows\tab-manager.ps1`, cioè lo script senza nessuna finestra del terminale (`-ExecutionPolicy Bypass` vale solo per quell'avvio: l'app parte anche dove PowerShell non esegue script, impostazione predefinita `Restricted`), con l'icona `windows\tab-manager.ico`. Il collegamento contiene percorsi assoluti di questo computer, quindi quello nella cartella del progetto è nel `.gitignore` (`/Tab Manager.lnk`);
  - `tab-manager.ico`: l'icona (16–256 px).
- `setup.ps1` e `uninstall.ps1`, che girano in una finestra del terminale visibile, all'inizio disattivano la **Modifica rapida** di quella finestra (`SetConsoleMode` di `kernel32.dll` tramite `Add-Type`: toglie `ENABLE_QUICK_EDIT_MODE`), perché con la modifica rapida un clic nella finestra mette in pausa lo script finché non si preme un tasto. Se non riesce, proseguono lo stesso. Inoltre i programmi esterni (`npm`, `node`) partono con l'input vuoto (`$null | & ...`), così non restano mai in attesa della tastiera.
- Gli script sono salvati in UTF-8 **con BOM**: Windows PowerShell 5.1 senza BOM leggerebbe male le lettere accentate. Girano con la Execution Policy `RemoteSigned` già impostata (sono file locali).
- L'interfaccia usa i file compilati da **`npm run build`** (cartella `public/build`), da rifare dopo ogni modifica a `resources/`. Se `npm run dev` è acceso, la finestra usa quello (file `public/hot`, vedi sezione 3). Il file `public/hot` rimasto da un `npm run dev` chiuso male (server di Vite spento) viene tolto dallo script, altrimenti le pagine resterebbero senza stile.

### Installazione su un altro computer
Su un computer senza l'ambiente di sviluppo l'app si installa con un doppio clic, senza comandi (istruzioni nel `README.md`):
1. su GitHub **Code → Download ZIP**;
2. prima di estrarre: tasto destro sullo ZIP → Proprietà → **Sblocca**. Windows segna i file scaricati da Internet ("Mark of the Web") e i file estratti ereditano il segno; con Smart App Control attivo i file eseguibili segnati (`.cmd`, `.ps1`, `.lnk`, …) vengono bloccati senza possibilità di aggirare il blocco. Un `.exe` costruito da noi sarebbe bloccato comunque, perché non firmato: per questo l'"eseguibile" è un file di comandi;
3. "Estrai tutto" e doppio clic su **`Installa Tab Manager.cmd`** (nella cartella principale del progetto). Il file avvia `windows\setup.ps1` con `-ExecutionPolicy Bypass` (solo per quell'avvio) e alla fine resta aperto con `pause`, così si leggono eventuali errori.

`windows\setup.ps1` (installazione **e** aggiornamento: si può rilanciare quando si vuole):
- se la cartella dell'app è dentro OneDrive (`%OneDrive%`, `%OneDriveConsumer%` o `%OneDriveCommercial%`) avvisa in giallo di spostarla fuori, per esempio in `C:\TabManager`, e prosegue (il `README.md` consiglia di estrarre lo ZIP fuori da OneDrive);
- toglie il segno di Internet ai file dell'app (`Unblock-File`), nel caso lo ZIP non fosse stato sbloccato;
- **Node.js**: se manca o è più vecchio della **22.13**, lo aggiorna (`winget upgrade OpenJS.NodeJS.LTS`) o lo installa (`winget install --id OpenJS.NodeJS.LTS`; Windows chiede una conferma); se dopo non c'è ancora una versione adatta si ferma e rimanda a https://nodejs.org. Prima di controllare rilegge il PATH (i programmi appena installati lo cambiano);
- **`.env`**: solo se non esiste, lo crea copiando `.env.example`;
- **archivio dei brani** in **`Documenti\Tab Manager\database.sqlite`** (cartella Documenti da `[Environment]::GetFolderPath('MyDocuments')`, quindi anche se è su OneDrive), vedi "Archivio dei brani e copie di sicurezza":
  - crea `Documenti\Tab Manager` e `Documenti\Tab Manager\Backup`;
  - scrive nel `.env` `DB_DATABASE` con il percorso di Documenti (barre `/`, tra apici perché contiene spazi), togliendo le righe `DB_DATABASE` vecchie;
- `npm install` (librerie) e `npm run build` (interfaccia);
- **archivio**: se il file non esiste, `node server\cli.js migrate` lo crea e `node server\cli.js seed` inserisce i tre brani di prova; se esiste, prima `node server\cli.js backup --label="prima dell'aggiornamento"` (copia in `Backup`), poi solo `migrate` (i brani restano). I comandi partono con `--disable-warning=ExperimentalWarning`;
- esegue `install-shortcut.ps1`;
- **pulizia dei resti delle versioni precedenti** (solo se ce ne sono: cartella `vendor`, `composer.json` o `%USERPROFILE%\.config\herd-lite`), fatta **per ultima**, quando tutto il resto è riuscito: così, se l'installazione si ferma prima, la versione precedente funziona ancora e l'aggiornamento automatico la può rimettere al suo posto. Toglie dalla cartella dell'app le cartelle e i file che le versioni precedenti usavano e che questa non usa più (`vendor`, `bootstrap`, `app`, `config`, `lang`, `routes`, `resources\views`, `storage\framework`, `storage\app\public`, `database\migrations`, `database\seeders`, `database\factories`, `composer.json`, `composer.lock`, `public\index.php`, `public\.htaccess`, `public\robots.txt`, `storage\logs\laravel.log`; mai i file `.sqlite`) e il PHP che quelle versioni installavano con php.new: la cartella `%USERPROFILE%\.config\herd-lite` e la sua voce nel PATH dell'utente (e `%USERPROFILE%\.config`, se resta vuota). Se qualcosa non si riesce a togliere, avvisa in giallo e prosegue;
- apre l'app dal collegamento (con il parametro `-NoLaunch`, usato da `update.ps1`, non la apre).

### Aggiornamento automatico
Le installazioni da ZIP si aggiornano, quando lo chiede l'utente, con le **Release** di GitHub (repository pubblico `lorenzo-rosselli/tab-manager`): un push su `main` non arriva agli altri computer finché non si pubblica una Release (pagina del repository → Releases → "Draft a new release", con un tag come `v1.1`).
- **Un solo elenco per tutto**: `server/update-checker.js` scarica da GitHub, con il `fetch` di Node e una sola chiamata, tutte le Release (`GET https://api.github.com/repos/lorenzo-rosselli/tab-manager/releases?per_page=100`, intestazioni `User-Agent` e `Accept`). Tiene solo quelle pubblicate (né bozze né pre-release) con tag fatto di numeri e punti (`v1.0.5`, perché il tag finisce nella riga di comando di `update.ps1`), le ordina dalla più recente per data di pubblicazione (`published_at`) e le salva in `storage/app/private/release-notes.json` con l'ora del download (`fetched_at`), se l'ultimo tentativo non è riuscito la sua ora (`failed_at`) e, mentre una ricerca in background è in corso, l'ora in cui è partita (`checking_at`); le ore sono in secondi (Unix). La prima dell'elenco è l'**ultima versione**: non conta la spunta "Set as the latest release" di GitHub, quindi modificare le note di una Release vecchia non cambia niente. Lo stesso elenco serve al pulsante "Aggiornamento disponibile", alla ricerca a mano e alla finestra "Info aggiornamenti". La versione installata è `windows\version.txt` (nel `.gitignore`, letta da `server/app-version.js`): c'è un aggiornamento se l'ultima versione è diversa, anche quando `version.txt` manca (installazione mai aggiornata).
- **Limite di tempo vero**: ogni chiamata a GitHub ha un limite (`AbortSignal.timeout`) che vale per tutta la richiesta, compresa la ricerca dell'indirizzo di GitHub: senza Internet si arrende davvero dopo quei secondi. Mentre aspetta, il server risponde normalmente alle pagine (Node non si blocca sulle richieste di rete).
- **Pulsante "Aggiornamento disponibile"** (intestazione, vedi sezione 5): il layout lo mostra già nella pagina quando l'ultima versione dell'elenco salvato è diversa da quella installata, e sempre sul computer di sviluppo (cartella con `.git`), così si può provare. Per saperlo legge solo il file (`status()`, nessuna chiamata a GitHub). L'elenco si riscarica in background (`background()`, rotta `GET /updates/refresh`) quando ha più di 3 minuti (`RELEASES_TTL` = 180 secondi). Lo chiede solo la pagina (`resources/js/app.js`), mai lo script di avvio: **appena aperta la finestra**, se l'elenco è scaduto, e poi ogni 3 minuti finché resta aperta (non nel form, che non ha il pulsante). Così l'utente inizia subito a usare l'app e, se c'è una versione nuova, il pulsante compare dopo qualche istante. In background il limite di tempo verso GitHub è di **3 secondi** e, se GitHub non risponde, si annota `failed_at` e si riprova solo dopo **15 minuti** (`RETRY_AFTER`): senza Internet l'app non rallenta e il pulsante resta com'era. **Una ricerca alla volta**: prima di chiamare GitHub si scrive `checking_at`; finché vale (30 secondi, `CHECKING_FOR`) le altre richieste in background non ne fanno partire una seconda e rispondono subito. Il download riuscito riscrive il file senza `checking_at`, un errore lo sostituisce con `failed_at`. Il controllo in background non dà mai errore. Così ogni computer fa al massimo 20 richieste all'ora a GitHub, sotto il limite di 60 all'ora senza login, che però vale per indirizzo IP ed è condiviso dai computer della stessa rete.
- **Ricerca a mano** (`check()`, rotta `GET /updates/check`, dal pulsante "Aggiornamento disponibile" o dal menu Opzioni → "Cerca aggiornamenti"): riscarica sempre l'elenco (massimo 10 secondi) e risponde in JSON con `current`, `latest`, `tag`, `available` e `development` (vero sul computer di sviluppo: lì gli aggiornamenti si fanno con git, quindi la ricerca mostra solo l'ultima versione e non si può installare); se GitHub non risponde, errore 502.
- **Richiesta di installazione** (rotta `POST /updates/install`, dopo "Sì"): il server ricontrolla l'ultima Release (il browser non sceglie il tag), rifiuta sul computer di sviluppo (403) o se non c'è niente da installare (409) e scrive il tag in `storage\app\private\update-request.txt` (`requestInstall()`). Il server non avvia programmi di Windows: lascia solo la richiesta.
- **Avvio dell'aggiornamento** (`tab-manager.ps1`): lo script che ha acceso il server resta in esecuzione finché la finestra dell'app è aperta e controlla quel file ogni due secondi (ogni secondo nei primi cinque). Quando lo trova lo cancella, controlla il tag (numeri e punti, mai sul computer di sviluppo), mostra la finestrella "Aggiornamento di Tab Manager in corso" con la versione, chiude la finestra dell'app (prima chiedendo a Edge di chiudersi con `CloseMainWindow()`, dopo 5 secondi per forza), spegne il server e avvia `update.ps1 -Tag <tag>` **senza finestra del terminale** (`conhost.exe --headless`, come il collegamento avvia l'app); la sua finestrella resta tre secondi, finché compare quella di `update.ps1` nello stesso punto. Una richiesta rimasta da una chiusura non regolare si cancella al prossimo avvio del server. Edge parte con `--hide-crash-restore-bubble`, così dopo la chiusura per l'aggiornamento non propone di ripristinare le pagine.
- **`update.ps1`** (senza finestra del terminale): per tutto l'aggiornamento mostra la finestrella "**Aggiornamento di Tab Manager in corso**" (`splash.ps1`) con, sotto, la versione e il passaggio in corso ("Versione 1.1.0 – download della nuova versione", "copia di sicurezza della versione attuale", "sostituzione dei file", "installazione della nuova versione (qualche minuto)": librerie, interfaccia e archivio); alla fine "Tab Manager aggiornato!", che resta tre secondi dopo aver avviato l'app. È l'unica cosa che si vede. Tutti i messaggi, compresi quelli di `setup.ps1` e `npm`, finiscono nel registro `%LOCALAPPDATA%\TabManager\aggiornamento.log` (`Start-Transcript`, riscritto a ogni aggiornamento): `setup.ps1` parte con `2>&1 | Out-Host`, in un blocco con `$ErrorActionPreference = 'Continue'`, perché Windows PowerShell trasforma in errori le righe scritte su stderr (npm ci scrive anche i messaggi normali) e conta solo il codice di uscita. Passaggi:
  1. scarica `https://github.com/lorenzo-rosselli/tab-manager/archive/refs/tags/<tag>.zip` in `%TEMP%\TabManager-update` con `Invoke-WebRequest` (senza barra di avanzamento, che in PowerShell 5.1 rallenta molto il download) e lo estrae con `Expand-Archive`; lo ZIP contiene una sola cartella (es. `tab-manager-1.1`), che deve contenere `package.json` e `server\server.js`. Un file scaricato da PowerShell non ha il segno di Internet: Smart App Control non lo blocca;
  2. copia la versione attuale in `%LOCALAPPDATA%\TabManager\versione-precedente` (senza `node_modules`);
  3. mette i file nuovi al posto dei vecchi con `robocopy /MIR` (toglie anche i file che la nuova versione non ha più). Restano quelli di questo computer: cartelle `.git`, `node_modules`, `storage`, `public\build` (passate a `/XD` con il percorso di origine e di arrivo) e file `.env`, `Tab Manager.lnk`, `hot`, `version.txt`, `database.sqlite*` (`/XF`). Codici di uscita di robocopy da 0 a 7 = riuscito. Ogni copia a specchio riprova fino a 10 volte ogni 3 secondi (`/R:10 /W:3`) i file bloccati per poco (antivirus, OneDrive, indicizzazione di Windows) e scrive nel registro i file che non riesce a copiare, con il motivo;
  4. esegue il `setup.ps1` della nuova versione con `-NoLaunch` (Node.js, librerie, interfaccia, copia di sicurezza dell'archivio, migrazioni, pulizia dei resti delle versioni precedenti);
  5. scrive il tag in `version.txt`;
  6. legge le note della Release (`https://api.github.com/repos/lorenzo-rosselli/tab-manager/releases/tags/<tag>`, campo `body`: il testo in Markdown della sezione "Release notes") e le scrive con il tag in `storage\app\private\update-notes.json` (`{"version": "v1.1.0", "notes": "..."}`, UTF-8 senza BOM). Se le note non si leggono il file si scrive con `notes` vuoto; se il file non si scrive l'aggiornamento resta valido. La cartella `storage` non viene toccata dagli aggiornamenti, quindi il file resta lì;
  7. cancella la cartella temporanea e apre l'app (`conhost.exe --headless powershell.exe ... tab-manager.ps1`, come il collegamento).
- **Finestra "Tab-Manager aggiornato alla versione …!"**: alla prima pagina aperta dopo un aggiornamento compare una finestra con il titolo "Tab-Manager aggiornato alla versione 1.1.0!" (il tag senza la "v") e, sotto, le note della Release. Compare una volta sola (vedi sezione 5, "Pagine", `updateNotesDialog`).

  Se un passo fallisce, la finestrella diventa "Aggiornamento non riuscito – ripristino della versione precedente", rimette la versione precedente (stessa copia a specchio, al contrario), poi una finestra di messaggio spiega l'errore e aggiunge "Tab Manager resta alla versione precedente." (oppure, se anche il ripristino non riesce, "Errore nel ripristino della versione precedente. Rilancia "Installa Tab Manager.cmd" oppure scarica di nuovo l'app da GitHub.") e dove si trova il registro; premendo OK si apre l'app: `version.txt` non cambia, quindi il pulsante "Aggiornamento disponibile" resta e si può riprovare. Durante l'aggiornamento il file `update.ps1` stesso viene sostituito: non è un problema, perché PowerShell legge tutto lo script prima di eseguirlo.

### Disinstallazione
Doppio clic su **`Disinstalla Tab Manager.cmd`** (nella cartella principale): avvia `windows\uninstall.ps1` come l'installatore avvia `setup.ps1` (`-ExecutionPolicy Bypass` solo per quell'avvio, `pause` alla fine). Lo script:
- chiede conferma (S/N) prima di fare qualsiasi cosa;
- chiude l'app se è aperta: i processi di Edge con il profilo `%LOCALAPPDATA%\TabManager\Edge` e il server dell'app (`node.exe` con `server\server.js` e `--port 8765`);
- fa una **copia di sicurezza dell'archivio dei brani** con `node server\cli.js backup --label="prima della disinstallazione"`. Se manca l'archivio, la cartella `node_modules` o Node.js la salta; se non riesce avvisa in giallo e prosegue, perché la disinstallazione non tocca comunque l'archivio;
- cancella i collegamenti `Tab Manager.lnk` sul desktop e nella cartella dell'app (quello sul desktop solo se è davvero di Tab Manager, cioè se lancia `tab-manager.ps1`);
- cancella il profilo di Edge dell'app (riprova per qualche secondo se Edge tiene ancora i file aperti), la copia `%LOCALAPPDATA%\TabManager\versione-precedente` e il registro `aggiornamento.log` lasciati dall'aggiornamento automatico;
- **non tocca mai l'archivio dei brani né le sue copie** (`Documenti\Tab Manager`): alla fine dice dov'è (da `DB_DATABASE` nel `.env`). Se l'archivio è dentro la cartella dell'app (succede solo se `setup.ps1` non è stato eseguito), avvisa di rilanciare l'installazione o di copiarlo prima di cancellare la cartella. Chi vuole davvero cancellare i brani lo fa a mano. La cartella `%LOCALAPPDATA%\TabManager` viene tolta se resta vuota;
- **non** cancella la cartella dell'app (uno script non può cancellare la cartella da cui è in esecuzione, e sul computer di sviluppo è il progetto con git): alla fine ne scrive il percorso, da cancellare a mano (non apre Esplora file);
- **non** disinstalla Node.js, che può servire ad altri programmi. Il `README.md` spiega come toglierlo a mano (Impostazioni → App).

Nient'altro resta sul computer: l'app non crea servizi, voci nel registro o avvii automatici.

### Archivio dei brani e copie di sicurezza
L'archivio è indipendente dall'app: si può cancellare, riscaricare, aggiornare o disinstallare l'app, anche su un altro computer, senza perdere i brani.
- **Dove**: `Documenti\Tab Manager\database.sqlite` (indicato da `DB_DATABASE` nel `.env`, che `setup.ps1` scrive da solo; una variabile d'ambiente `DB_DATABASE` vince sul `.env`; senza nessuna delle due, `database\database.sqlite` nella cartella dell'app). Cartella visibile in Esplora file; se Documenti è sincronizzata con OneDrive, l'archivio finisce anche nel cloud.
- **Copie automatiche** in `Documenti\Tab Manager\Backup`, con il comando **`node server/cli.js backup`** (usa `server/backup.js`):
  - `--label="prima dell'aggiornamento"`: prima di ogni `migrate` di `setup.ps1` (quindi anche a ogni aggiornamento automatico);
  - `--label="prima della disinstallazione"`: all'inizio di `uninstall.ps1`, dopo aver chiuso l'app;
  - senza opzioni, a mano: etichetta "manuale".
  
  Nome della copia: data, ora (locali) ed etichetta, es. `2026-11-25 17-05-12 prima dell'aggiornamento.sqlite`. Si tengono le ultime **30** (`KEEP`), le più vecchie vengono cancellate. Se il database non esiste ancora, il comando non fa niente.
- **Backup da scaricare**: pulsante **Backup** nella pagina "Libreria" (vedi sezione 5). Scarica `Tab Manager backup AAAA-MM-GG HH-MM.zip` con:
  - `Brani/Artista - Titolo.docx`: tutti i brani (per artista e titolo), come il download del singolo brano; con artista e titolo uguali si aggiunge " (2)", " (3)"…;
  - `database.sqlite`: l'archivio completo;
  - `LEGGIMI.txt`: contenuto e istruzioni di ripristino (a capo di Windows).
  
  I `.docx` servono per leggere e stampare (l'app non li sa rileggere); per ripristinare serve `database.sqlite`. Lo ZIP si crea in memoria con la libreria **fflate** (la stessa che la libreria `docx` usa per i file Word), con i nomi dei file in UTF-8.
- **Copie coerenti**: le copie del database si fanno con `VACUUM INTO` di SQLite, corrette anche se l'app sta scrivendo (una semplice copia del file potrebbe prenderne una versione a metà).
- **Ripristino** (spiegato nel `README.md` e nel `LEGGIMI.txt`): chiudere l'app e mettere il `database.sqlite` del backup (o una copia automatica rinominata) in `Documenti\Tab Manager`, al posto di quello esistente. Su un altro computer: prima installare l'app e aprirla una volta. Nell'app non c'è un pulsante "Ripristina".
- **`server/backup.js`**: `backupFolder()` (la cartella `Backup` accanto al database), `snapshot(label)` (copia datata + pulizia delle più vecchie), `backupZip(date)` (contenuto dello ZIP), `zipName(date)`.
- **`server/cli.js`**, i comandi per l'archivio usati dagli script di Windows: `migrate` (migrazioni nuove), `seed` (i tre brani di prova), `backup [--label=testo]`. Codice di uscita 0 se tutto è andato bene, 1 in caso di errore.

In `.gitattributes`, `*.cmd` e `*.ps1` hanno terminazioni di riga **CRLF** (anche nello ZIP di GitHub): `cmd.exe` e PowerShell 5.1 le vogliono così.

---

## 3. Stack tecnologico

| Parte | Tecnologia | Note |
|---|---|---|
| Server | **Node.js** (≥ 22.13) con **Express 5** | Rotte, pagine, validazione, file da scaricare. JavaScript (moduli ES), senza compilazione per il server |
| Pagine | Funzioni JavaScript che restituiscono HTML (`server/views`) + **Tailwind CSS 4** (via Vite) | HTML generato dal server con il "template tag" `html\`…\`` di `server/html.js`, che fa l'escaping di tutto ciò che si inserisce. Tema chiaro e scuro, con interruttore |
| Editor del foglio | **Tiptap 3** (`@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-text-style`, `@tiptap/extension-text-align`, `@tiptap/extension-highlight`; licenza MIT) | Editor di testo ricco, caricato da Vite solo nelle pagine del form (`resources/js/tab-editor.js`) |
| JavaScript nelle pagine | Nessun'altra libreria | Oltre all'editor: `resources/js/tab-pages.js` per mostrare il foglio su pagine A4 (form e anteprima) e `resources/js/app.js` (poche righe) per l'interruttore del tema, il menu Opzioni, le finestre "Info aggiornamenti" e della ricerca degli aggiornamenti, il tasto Esc nell'anteprima e l'apertura della finestra dopo un aggiornamento. Tutto il resto (ordinamento, riga cliccabile, modale di conferma) funziona senza JavaScript |
| Database | **SQLite**, con il modulo `node:sqlite` incluso in Node | File unico `Documenti\Tab Manager\database.sqlite`, fuori dalla cartella dell'app (sezione 2, "Archivio dei brani e copie di sicurezza") |
| Export Word | **docx** (licenza MIT) | Documento .docx creato in memoria |
| ZIP di backup | **fflate** (licenza MIT) | Già usata dalla libreria `docx` |
| Note delle Release | **markdown-it** (licenza MIT) | Markdown → HTML sicuro |
| Compilazione | **Vite 8** con `@tailwindcss/vite`; **concurrently** per `npm run dev` | Solo per lo sviluppo e per `npm run build` |
| App desktop | **Microsoft Edge** in modalità app + script **PowerShell** | Finestra dedicata e collegamento sul desktop (sezione 2); nessuna dipendenza in più |

Le librerie `docx`, `fflate` e `markdown-it` si caricano solo la prima volta che servono (primo .docx, primo backup, prime note da mostrare): all'avvio il server carica solo Express e SQLite, e risponde in una frazione di secondo.

### Collegamento con Vite (`vite.config.js` e `server/vite.js`)
- `npm run build` compila i quattro sorgenti (`resources/css/app.css`, `resources/js/app.js`, `resources/js/tab-editor.js`, `resources/js/tab-pages.js`) in `public/build/assets` (nomi con un codice che cambia a ogni compilazione) e scrive `public/build/manifest.json` (base `/build/`).
- `vite(entries)` in `server/vite.js` scrive nelle pagine i tag `<link rel="stylesheet">`, `<link rel="modulepreload">` (moduli importati, es. `tab-pages.js` dall'editor) e `<script type="module">` leggendo il manifest (riletto solo se il file cambia). I file di `/build` si servono con una cache lunga (`immutable`, 1 anno): i nomi cambiano a ogni compilazione.
- `npm run dev`: il server di Vite gira su `http://127.0.0.1:5173` (porta fissa, `cors` attivo, `origin` impostato) e un piccolo plugin di `vite.config.js` scrive il suo indirizzo nel file `public/hot` quando parte e lo toglie quando si chiude. Finché `public/hot` esiste, `vite()` carica `@vite/client` e i sorgenti direttamente da lì.
- Tailwind cerca le classi anche in `server/` (`@source '../../server'` in `app.css`), dove sono scritte le pagine.

### Escluso volutamente
React, Vue, framework JavaScript nelle pagine, motori di template, ORM, librerie per i cookie o le sessioni, MySQL/PostgreSQL, pacchetti di icone o di traduzioni, programmi compilati (Electron e simili).

---

## 4. Modello dati

### Tabella `songs`

| Campo | Tipo (SQLite) | Obbligatorio | Significato |
|---|---|---|---|
| `id` | `integer primary key autoincrement` | sì | — |
| `title` | `varchar` | sì | Titolo del brano (es. Another One Bites the Dust) |
| `artist` | `varchar` | sì | Artista del brano (es. Queen) |
| `band` | `varchar`, può essere vuoto | no | Il gruppo con cui si suona il brano |
| `instrument` | `varchar` (al massimo 10 caratteri): valori `bass` / `guitar` / `voice` / `chords` | sì | Strumento |
| `show_instrument` | `tinyint(1)`, predefinito `0` | sì | Scrivere lo strumento nella seconda riga del foglio |
| `show_band` | `tinyint(1)`, predefinito `0` | sì | Scrivere il gruppo nella seconda riga del foglio |
| `tab` | `text` | sì | Il **foglio**: documento formattato in formato JSON di Tiptap (vedi sotto) |
| `created_at` / `updated_at` | `datetime` | auto | Data di creazione (non mostrata) e dell'ultimo salvataggio che ha cambiato qualcosa (colonna "Data ultimo aggiornamento" dell'elenco). Salvate in **UTC** nella forma `AAAA-MM-GG HH:MM:SS`; nelle pagine si mostrano in ora locale |
| `strings` | `integer`, può essere vuoto | no | Numero di corde: 4 o 5 per il basso, 6 per la chitarra; vuoto per la voce e per voce + accordi |

### Migrazioni (`server/db.js`)
Ogni modifica alla struttura o ai dati dell'archivio è una **migrazione** con un nome, eseguita una volta sola dentro una transazione. La tabella `migrations` (`id`, `migration`, `batch`) ricorda quelle già eseguite e il "giro" (`batch`) in cui lo sono state. `node server/cli.js migrate` (lanciato dall'installazione e da ogni aggiornamento) e l'avvio del server eseguono solo quelle nuove: i brani già salvati restano. Le modifiche all'archivio si fanno sempre **aggiungendo una migrazione nuova in fondo all'elenco**, mai cambiando quelle esistenti. Elenco:
1. `2026_11_24_182440_create_songs_table`: crea la tabella `songs` (senza `strings`);
2. `2026_11_25_150000_add_strings_to_songs_table`: aggiunge la colonna `strings` (in fondo, se manca);
3. `2026_11_26_150000_keep_existing_songs_at_10pt`: scrive `"10pt"` sul testo dei brani salvati quando la dimensione predefinita era 10 pt (testo senza dimensione propria e righe vuote senza formato), così restano identici ora che il predefinito è 12 pt. Aggiorna solo la colonna `tab`: `updated_at` non cambia;
4. `2026_12_13_000000_drop_unused_tables`: toglie le tabelle di servizio che l'app non usa (`users`, `password_reset_tokens`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`; nessuna contiene brani) e le loro righe in `migrations`.

La connessione (`db()`) si apre la prima volta che serve, con `PRAGMA foreign_keys = ON` e `busy_timeout = 5000`; `transaction(fn)` esegue più operazioni insieme (o tutte o nessuna); `timestamp()` dà l'ora attuale in UTC nel formato delle colonne.

### Il foglio (`tab`)
Un documento JSON di Tiptap: una lista di paragrafi, ognuno con il suo allineamento e i suoi pezzi di testo, ognuno con la sua formattazione.

```json
{"type": "doc", "content": [
  {"type": "paragraph", "attrs": {"textAlign": "center", "auto": "header", "autoText": "Queen - Another One Bites the Dust"},
   "content": [{"type": "text", "text": "Queen - Another One Bites the Dust",
                "marks": [{"type": "bold"}, {"type": "textStyle", "attrs": {"fontSize": "16pt"}}]}]},
  {"type": "paragraph"},
  {"type": "paragraph", "content": [{"type": "text", "text": "G|-----------------|"}]}
]}
```

- Elementi usati: paragrafi (`paragraph`, attributo `textAlign`: `left` / `center` / `right`; attributi `fontSize` es. `"12pt"` e `fontFamily` es. `"Courier New"`: font e dimensione della riga quando è vuota, come il segno di paragrafo di Word, vedi sezione 5 "Form"), interruzioni di pagina (`pageBreak`, blocco senza contenuto: il paragrafo che segue inizia su una pagina nuova), a capo (`hardBreak`), testo (`text`) con i segni `bold`, `italic`, `underline`, `textStyle` (attributi `fontFamily`, `fontSize` es. `"14pt"`, `color` es. `"#C00000"`, qualsiasi colore nella forma `#RRGGBB`) e `highlight` (attributo `color`, uno dei colori di `HIGHLIGHTS`, es. `"#FFFF00"`).
- Il testo senza formattazione propria usa **Lucida Console 12 pt**, colore automatico (nero), nessuna evidenziazione.
- Righe automatiche: i paragrafi con l'attributo `auto` (`header` = "Artista - Titolo", `info` = "Strumento: … - Gruppo") sono le righe scritte dall'app in cima al foglio; `autoText` ricorda il testo scritto in automatico (vedi sezione 5, "Form").

### Brani (`server/songs.js`)
- Un brano letto dall'archivio è un oggetto con `id`, `artist`, `title`, `band`, `instrument`, `strings` (numero o null), `show_instrument` e `show_band` (vero/falso), `tab` (il foglio già decodificato dal JSON; null se illeggibile), `created_at` e `updated_at`.
- Funzioni: `findSong(id)` (null se l'id non è un numero o il brano non c'è), `listSongs({ search, sorts })` (vedi sezione 5, "Libreria"), `allSongs()` (per artista e titolo, per il backup), `createSong(data)` (restituisce il nuovo id), `updateSong(song, data)` (cambia `updated_at` **solo se è cambiato qualcosa**, così un salvataggio senza modifiche non sposta il brano in cima all'elenco), `deleteSong(id)`. Tutte le query usano parametri (`?`), mai testo inserito a mano.
- Costanti, usate dal form, dalla lettura del foglio e dal Word:
  - `FONTS`: `Lucida Console`, `Courier New`, `Consolas` (solo font **monospaziati**, così le colonne della tabulatura restano allineate);
  - `FONT_SIZES`: 8, 9, 10, 11, 12, 14, 16, 18, 20;
  - `ALIGNMENTS`: `left` => "Allinea a sinistra", `center` => "Centra", `right` => "Allinea a destra";
  - `TEXT_COLORS`: la tavolozza del colore del testo nella barra, con i "colori standard" di Word (rosso scuro, rosso, arancione, verde, azzurro, blu, blu scuro, viola, grigio), valore esadecimale => nome; senza colore il testo è "Automatico" (nero). Il testo incollato può avere anche altri colori: il foglio ammette qualsiasi colore `#RRGGBB`;
  - `HIGHLIGHTS`: i colori dell'evidenziatore (giallo, verde, turchese, rosa, rosso, grigio chiaro), valore esadecimale => [nome, nome dell'evidenziatore in Word: `yellow`, `green`, `cyan`, `magenta`, `red`, `lightGray`]. Word ammette solo una tavolozza fissa di evidenziatori, quindi si usano quelli;
  - `DEFAULT_FONT` = `Lucida Console`, `DEFAULT_FONT_SIZE` = 12;
  - `SORTABLE`: le colonne ordinabili dell'elenco (vedi sezione 5).

### Foglio lato server (`server/tab-document.js`)
- `emptyDocument()`: documento vuoto (un paragrafo senza testo);
- `makeDocument(artist, title, instrument, band, text)`: costruisce un foglio con le righe automatiche e il testo dato (una riga = un paragrafo); usata dai dati di prova;
- `infoLine(instrument, band)`: testo della seconda riga automatica, "Strumento: Basso - Nome del gruppo" (o solo una delle due parti);
- `paragraphs(doc)`: legge il documento e restituisce solo ciò che l'app conosce, già controllato (paragrafi con allineamento, `pageBreakBefore` e pezzi di testo con grassetto, corsivo, sottolineato, font, dimensione, colore ed evidenziatore). Elementi sconosciuti, font, dimensioni e colori non ammessi vengono ignorati. I colori passano da `hexColor()`; il nero vale come "automatico" e l'evidenziatore deve essere uno di `HIGHLIGHTS`. Ogni paragrafo ha anche `font` e `size` (dagli attributi `fontFamily` e `fontSize`, controllati come quelli del testo), che contano solo se il paragrafo è vuoto. `pageBreakBefore` è vero per il paragrafo che segue un'interruzione di pagina; due interruzioni di fila danno una pagina vuota (un paragrafo vuoto), un'interruzione in fondo al foglio viene ignorata;
- `hexColor(value)`: porta un colore nella forma `#RRGGBB` maiuscola; accetta `#RGB`, `#RRGGBB` e `rgb(r, g, b)` (il formato in cui il browser legge i colori), altrimenti restituisce null (anche per un colore trasparente);
- `hasText(doc)`: vero se il foglio contiene almeno un carattere che non sia uno spazio;
- `toHtml(doc)`: HTML del foglio per l'anteprima, con l'escaping di tutto il testo e solo valori ammessi negli stili: sicuro da inserire nella pagina così com'è. Prima di un paragrafo con `pageBreakBefore` scrive `<div class="tab-page-break" data-page-break>` (invisibile), che l'impaginazione usa per andare a pagina nuova. Un paragrafo vuoto diventa `<p><br></p>` con il suo `font-family` e `font-size`, se li ha, così nell'anteprima è alto come nel foglio.

### Strumenti (`server/instrument.js`)
- `INSTRUMENTS`: Basso (`bass`), Chitarra (`guitar`), Voce (`voice`), Voce + Accordi (`chords`; il valore sta nei 10 caratteri della colonna), ognuno con `value`, `label` e `tunings`.
- `tunings`: i numeri di corde che si possono scegliere, ognuno con l'accordatura standard dalla corda più acuta alla più grave (l'ordine delle righe di una tabulatura): basso `4 => G D A E` e `5 => G D A E B`; chitarra `6 => e B G D A E` (la "e" minuscola è il Mi acuto, come si usa nelle tablature); voce e voce + accordi nessuno.
- Funzioni: `findInstrument(value)`, `instrumentLabel(value)` ("Basso" / "Chitarra" / "Voce" / "Voce + Accordi"), `instrumentStrings(value)` (solo i numeri: `[4, 5]`, `[6]`, `[]`), `defaultStrings(value)` (il numero proposto, cioè il primo: basso 4, chitarra 6, voce e voce + accordi null).
- È l'unico punto in cui sono elencati gli strumenti e le loro corde: menu del form, validazione, ricerca ed elenco li leggono da qui.

### Altro
- La tabella `sqlite_sequence` la gestisce SQLite (contatori degli `id`).
- I dati di prova sono in `server/seed.js` (vedi sezione 8).

---

## 5. Pagine e rotte

| Metodo | URL | Gestore (`server/routes.js`) | Descrizione |
|---|---|---|---|
| GET | `/` | — | Redirect a `/songs` |
| GET | `/songs` | Libreria | Elenco brani, con ricerca (`?q=`) e ordinamento (`?sort=`) |
| GET | `/songs/create` | form nuovo | Form nuovo brano |
| POST | `/songs` | `save` | Salva nuovo brano |
| GET | `/songs/:id` | anteprima | Anteprima del foglio |
| GET | `/songs/:id/edit` | form modifica | Form modifica |
| PUT | `/songs/:id` | `save` | Aggiorna brano |
| DELETE | `/songs/:id` | elimina | Elimina brano |
| GET | `/songs/:id/docx` | download | Genera e scarica il .docx |
| GET | `/backup` | backup | Scarica lo ZIP di backup (tutti i brani in .docx + database) |
| GET | `/theme/sync` | tema | Ricopia il tema del cookie nel file della finestrella di avvio (204) |
| GET | `/updates/check` | aggiornamenti | Cerca su GitHub una Release più nuova (JSON) |
| POST | `/updates/install` | aggiornamenti | Chiede di installare l'ultima Release (JSON) |
| GET | `/updates/refresh` | aggiornamenti | Controllo in background per il pulsante "Aggiornamento disponibile" (JSON) |
| GET | `/updates/notes` | aggiornamenti | Tutte le Release con le note, per "Info aggiornamenti" (JSON) |

Un brano inesistente (o un `:id` che non è un numero) e un indirizzo sconosciuto danno la pagina **"Pagina non trovata"** (404) con il pulsante "Torna alla Libreria"; un errore imprevisto la pagina **"Si è verificato un errore"** (500; JSON `{"error": ...}` per le rotte `/updates/...`) e una riga nel registro `storage/logs/tab-manager.log`.

### Il server (`server/server.js`, `server/app.js`)
- `server.js`: esegue le migrazioni non ancora eseguite (di solito nessuna: le fa già l'installazione), poi ascolta **solo su 127.0.0.1**, sulla porta di `--port` (8765 per l'app, vedi sezione 2) o di `PORT`, altrimenti 8000. Un errore imprevisto (`uncaughtException`, `unhandledRejection`) viene scritto nel registro e il server resta acceso: una pagina sbagliata non spegne l'app. Se la porta è occupata scrive l'errore e si chiude.
- `config.js`: cartella dell'app, `.env` (letto con `process.loadEnvFile`, non sovrascrive le variabili già impostate), percorso dell'archivio, porta.
- `app.js` prepara ogni richiesta (Express 5, `x-powered-by` ed ETag spenti):
  - file statici di `public` (icona dell'app) e di `public/build` (cache di un anno, `immutable`);
  - **cookie** letti da una piccola funzione (`req.cookies`), senza librerie;
  - campi dei form (`express.urlencoded`, fino a 20 MB: il foglio viaggia come testo JSON);
  - **`_method`**: i form HTML inviano solo GET e POST, quindi "Salva modifiche" e "Elimina" inviano un POST con il campo nascosto `_method` = `PUT` / `DELETE`, che diventa il metodo della richiesta;
  - **protezione dalle pagine esterne**: una richiesta che modifica qualcosa (POST, PUT, DELETE) è accettata solo se arriva da una pagina dell'app stessa: intestazione `Origin` uguale a `http://` + `Host`, oppure, senza `Origin`, `Sec-Fetch-Site` assente, `same-origin` o `none`. Altrimenti pagina "Richiesta non permessa" (403). Così un sito qualsiasi aperto nel browser non può salvare o cancellare brani né avviare un aggiornamento. Non servono token nei form;
  - le rotte, la pagina "non trovata" e il gestore degli errori.
- **Ogni pagina** (`sendPage` in `routes.js`) passa da `layout()` con: note dell'ultimo aggiornamento (`pullNotes()`, una volta sola), titolo della finestra (`windowTitle()`), stato del pulsante "Aggiornamento disponibile" (`status()`, solo dal file salvato, senza chiamare GitHub) e copia del tema per la finestrella di avvio (`syncTheme()`).
- **Messaggi per la pagina successiva** (`server/flash.js`): dopo un salvataggio o un'eliminazione il server porta a un'altra pagina (redirect 302) e quella mostra il messaggio verde; dopo un errore di validazione riporta al form (`/songs/create` o `/songs/:id/edit`), che mostra di nuovo i campi inviati e gli errori. Il messaggio resta nella memoria del server, legato al cookie `tab_flash` (codice casuale, `HttpOnly`, `SameSite=Lax`), e vale una volta sola: la pagina successiva lo legge e lo cancella (scade comunque dopo 5 minuti). Lo leggono solo le pagine (Libreria, anteprima, form), non le richieste in background.

### Libreria, brani e download (`server/routes.js`)
- Salvataggio (`save`, per un brano nuovo e per una modifica): ripulisce e controlla i campi (`cleanInput` e `validateSong`, sezione 6). Se qualcosa non va, torna al form con i campi davvero inviati e gli errori; altrimenti salva e va all'anteprima con il messaggio "Brano salvato." / "Modifiche salvate.". L'eliminazione torna all'elenco con "Brano eliminato.".
- **Libreria** (`GET /songs`):
  - **ricerca** `?q=testo` (senza spazi all'inizio e alla fine): mostra i brani che contengono il testo nell'artista, nel titolo, nel gruppo o nel nome dello strumento (`LIKE`, che in SQLite non distingue maiuscole e minuscole per le lettere senza accento). Lo strumento è salvato come `bass`/`guitar`/`voice`/`chords`: si cercano gli strumenti la cui etichetta ("Basso", "Chitarra", "Voce", "Voce + Accordi") contiene il testo e si aggiunge `"instrument" IN (...)`, così "basso", "chit" o "accordi" trovano i brani giusti ("voce" trova sia la voce sia voce + accordi);
  - **ordinamento multiplo** `?sort=artist,-title`: lista di colonne separate da virgole, nell'ordine di priorità; il `-` davanti indica l'ordine decrescente. Chiavi ammesse (`SORTABLE` in `server/songs.js`, che fa da lista bianca e dà l'ordine delle colonne): `artist`, `title`, `band`, `instrument`, `date` (→ `updated_at`). **Ordine predefinito**: senza `sort` (anche durante una ricerca) l'elenco va per `updated_at` decrescente: in cima il brano modificato più di recente. Non compare nella riga "Ordinato per:" né con le frecce delle intestazioni: è l'ordine normale della tabella, e togliendo tutti gli ordinamenti si torna lì. In SQLite i gruppi vuoti (NULL) vengono prima in ordine crescente;
  - funzioni: `parseSorts()` (testo → `{ colonna: direzione }`, chiavi sconosciute o ripetute ignorate), `sortParam()` (l'inverso), `sortColumns()` (per ogni intestazione: etichetta, stato attuale, posizione e link del clic successivo); gli indirizzi si costruiscono con `indexUrl()` (`server/views/songs.js`), che tiene solo i parametri non vuoti.
- **Download del .docx** (`GET /songs/:id/docx`): `generateDocx()` e `docxFilename()` (sezione 7), risposta con `Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document` e `Content-Disposition: attachment` (nome del file anche con lettere accentate).
- **Backup** (`GET /backup`): `backupZip()` e `zipName()` (sezione 2, "Archivio dei brani e copie di sicurezza"), `Content-Type: application/zip`.
- **Tema** (`GET /theme/sync`): `syncTheme()` con il cookie `theme`, risposta 204.

### Aggiornamenti (`server/routes.js` e `server/update-checker.js`)
`/updates/check` risponde con l'esito di `check()` (502 se GitHub non risponde); `/updates/install` lo ripete e, se c'è un aggiornamento e non è il computer di sviluppo, chiama `requestInstall()` con il tag e risponde con la versione (vedi sezione 2, "Aggiornamento automatico"); `/updates/refresh` risponde sempre con `background()` (`show`, `version`, `refreshIn` = fra quanti secondi ricontrollare); `/updates/notes` risponde con `releases()` (502 se GitHub non risponde e non c'è nessuna copia salvata).

`releases()` (finestra "Info aggiornamenti"): usa l'elenco salvato (vedi sezione 2, "Aggiornamento automatico") se ha meno di 3 minuti, altrimenti lo riscarica (massimo 10 secondi): riaprire la finestra subito dopo è immediato. Se GitHub non risponde usa l'ultima copia, anche più vecchia, e lo segnala (`offline`). Risponde con `offline` e l'elenco: `version`, `date` (`gg/mm/aaaa`, ora locale), `notes` (HTML con `notesToHtml()`, la stessa conversione sicura della finestra "Tab-Manager aggiornato") e `installed` (vero per la versione di `windows/version.txt`). È un file in `storage/app/private`: niente cache nell'archivio dei brani. `server/app-version.js` ha anche `isDevelopment()` (cartella con `.git`), usata dal titolo della finestra e dagli aggiornamenti.

### Aspetto generale (tema chiaro e scuro)
- Ogni pagina è il suo contenuto dentro la struttura comune (`layout()` in `server/views/layout.js`).
- Due temi con i grigi di Tailwind (`gray`); ogni elemento ha la classe del tema chiaro e quella del tema scuro con il prefisso `dark:`:
  - **scuro** (predefinito), tonalità notturne classiche: sfondo `gray-900`, intestazione `gray-950`, tabella, riquadri e modale `gray-800`, bordi `gray-700`; testi bianchi o grigio chiaro; errori `red-400`; messaggio flash verde scuro;
  - **chiaro**: sfondo `gray-100`, intestazione, tabella e modale bianchi, bordi `gray-200`/`gray-300`; testi scuri; errori `red-600`; messaggio flash verde chiaro.
- I **campi** (input, select, ricerca) e il **foglio** sono **bianchi** con testo scuro in entrambi i temi.
- I **pulsanti principali** (icona "Nuovo brano", Salva nel form, Scarica .docx nell'anteprima, Sì e OK nella finestra degli aggiornamenti) hanno lo stesso colore in entrambi i temi: sfondo giallo `amber-500` (`#F59E0B`, il giallo del logo), più chiaro al passaggio del mouse (`amber-400`), con testo e icona neri.
- Il tema scuro si attiva con la classe `dark` su `<html>`: in `resources/css/app.css` la variante è dichiarata con `@custom-variant dark (&:where(.dark, .dark *));` (quindi non dipende dalle impostazioni del sistema operativo). Sull'`<html>` c'è anche `scheme-dark` o `scheme-light`, così barre di scorrimento e controlli del browser seguono il tema.
- **Pulsante "Aggiornamento disponibile"** nell'intestazione, il primo a sinistra, prima dell'icona "Nuovo brano" (ordine: aggiornamento, "Nuovo brano", Opzioni; non nel form): solo l'icona `arrow-path` (frecce che girano), con tooltip e `aria-label` "Aggiornamento disponibile" e lo stile delle icone senza sfondo (`#update-available`), con un pallino giallo come il logo (`amber-500`, `#F59E0B`, 8 px) nell'angolo in alto a destra, solo decorativo (`aria-hidden`), che lo rende più visibile. **C'è solo quando è uscita una versione più nuova di quella installata** (sempre sul computer di sviluppo): il layout scrive l'attributo `hidden` secondo `updateStatus` (da `status()` di `server/update-checker.js`, vedi "Il server") e `resources/js/app.js` lo aggiorna in background (attributi `data-refresh-url` e `data-refresh-in`; vedi sezione 2, "Aggiornamento automatico"). Al clic apre la finestra della ricerca degli aggiornamenti (`updateCheckDialog`), come la voce "Cerca aggiornamenti" del menu Opzioni; anche l'esito di una ricerca a mano mostra o nasconde il pulsante.
- **Menu Opzioni** nell'intestazione, a destra dell'icona "Nuovo brano" (non nel form, come l'icona "Nuovo brano" e il pulsante dell'aggiornamento: aggiornare chiude l'app e si perderebbe il lavoro non salvato; quindi nel form non si cambia nemmeno il tema): l'icona ingranaggio (`cog`) apre un menu a tendina sotto di sé (`<details id="options-menu">`, come le tavolozze del foglio; pannello bianco o `gray-800` secondo il tema, allineato a destra). Contiene, in quest'ordine: la riga "**Tema:**" con l'interruttore del tema; una linea di separazione (l'unica del menu); la voce "**Info aggiornamenti**" con l'icona `information-circle` (`#release-notes`), che apre la finestra con le note di tutte le versioni (`releaseNotesDialog`); la voce "**Cerca aggiornamenti**" con l'icona `arrow-path` (`#check-updates`), che apre la finestra della ricerca degli aggiornamenti (`updateCheckDialog`) e cerca sempre su GitHub, anche quando il pulsante "Aggiornamento disponibile" non c'è. Le due voci sono pulsanti larghi quanto il menu. Il menu si chiude cliccando di nuovo l'ingranaggio, cliccando fuori dal menu o con Esc (`resources/js/app.js`): Esc chiude solo il menu, quindi nell'anteprima non torna all'elenco; cliccare l'interruttore del tema o dentro una finestra non lo chiude, così chiudendo la finestra si torna al menu aperto.
- **Interruttore del tema** nel menu Opzioni: un interruttore a pillola (`<button role="switch" aria-checked>`). In chiaro mostra il sole a sinistra e il pomello a destra; in scuro il pomello a sinistra e la luna a destra. L'aspetto dipende solo dalla classe `dark` (pomello con `translate-x`, icone con `opacity`).
  - Il clic è gestito da `resources/js/app.js`: cambia subito il tema (senza ricaricare la pagina, così nel form non si perde niente) e salva la scelta nel cookie `theme` (`light` / `dark`, durata un anno).
  - Il layout legge il cookie `theme` e scrive già la classe giusta su `<html>`: nessun "lampo" di colore al caricamento. Senza cookie: tema scuro. Il cookie è scritto dal browser, in chiaro.
  - **Copia per la finestrella di avvio**: la finestrella di avvio e di aggiornamento (`windows\splash.ps1`) è un programma di Windows e non vede i cookie di Edge. Per lei `syncTheme()` (`server/app-theme.js`) ricopia il valore del cookie (`light` / `dark`) nel file `storage/app/private/theme.txt`, solo se è valido e diverso da quello già scritto: a ogni pagina e subito dopo ogni clic sull'interruttore (`resources/js/app.js` chiama `GET /theme/sync`, che risponde 204; se la chiamata non riesce, ci pensa la pagina successiva). Il file è solo una copia: le pagine usano sempre il cookie. La cartella `storage` resta al suo posto durante gli aggiornamenti, quindi la scelta vale anche per la finestrella dell'aggiornamento.
- Il layout carica `vite(['resources/css/app.css', 'resources/js/app.js'])` (sezione 3); nessun font da scaricare, si usano i font di sistema. Le pagine del form caricano in più `vite('resources/js/tab-editor.js')` (che a sua volta usa `tab-pages.js`), l'anteprima `vite('resources/js/tab-pages.js')`.
- **Tutti i comandi sono icone**, con il nome come tooltip (attributo `title`) e `aria-label` per i lettori di schermo. Fanno eccezione, come in Word, le lettere della barra di formattazione (**G** / *C* / <u>S</u>, la "A" del colore e "INS") il link dentro la frase dell'elenco vuoto ("Aggiungi il primo") e le voci del menu Opzioni ("Tema:", "Info aggiornamenti") e i pulsanti della finestra degli aggiornamenti ("Sì", "No", "OK").

### Pagine (`server/views`)
Ogni pagina è una funzione che restituisce HTML, scritta con `html\`…\`` di `server/html.js`: tutto ciò che si inserisce con `${...}` passa dall'escaping, tranne i valori marcati sicuri con `raw()` (icone, HTML del foglio di `toHtml()`, note già convertite). Valori `null`, `undefined` e `false` non scrivono niente; un array scrive i suoi elementi uno dopo l'altro.
- `updates.js`, `updateNotesDialog` (in fondo alla pagina): la finestra **"Tab-Manager aggiornato alla versione …!"** dopo un aggiornamento automatico. Modale con l'API Popover come quella dell'eliminazione (`id="update-notes"`, alta al massimo l'80% della finestra, con scorrimento), in alto il titolo e, sulla stessa riga a destra, l'icona ✕ "Chiudi" (come nella finestra "Info aggiornamenti"), sotto le note della Release (classe `.release-notes`) se non sono vuote; si chiude anche con Esc o cliccando fuori. C'è solo quando ci sono note da mostrare: `pullNotes()` (`server/update-notes.js`) legge `storage/app/private/update-notes.json` e **lo cancella subito** (così la finestra compare una volta sola), toglie la "v" iniziale dal tag e converte le note da Markdown in HTML con `notesToHtml()`, che usa **markdown-it**: l'HTML scritto a mano nelle note viene tolto (le regole `html_block` e `html_inline` non scrivono niente) e i link pericolosi (`javascript:`, `vbscript:`, `file:`, `data:`) non vengono creati, quindi il risultato si inserisce così com'è. `resources/js/app.js` apre la finestra appena la trova nella pagina (`showPopover()`) e fa aprire i link delle note in un'altra finestra (`target="_blank"`). In `app.css` la classe `.release-notes` rimette gli stili di titoli, elenchi puntati e numerati, link, grassetto e codice, che il reset di Tailwind toglie.
- `updates.js`, `releaseNotesDialog` (in fondo alla pagina, non nel form): la finestra "**Info aggiornamenti**", un `<dialog>` aperto con `showModal()` come quella degli aggiornamenti (al centro, sfondo sfocato, larga al massimo `max-w-2xl` e alta al massimo l'80% della finestra, con lo scorrimento solo nell'elenco). In alto il titolo "Info aggiornamenti" e l'icona ✕ "Chiudi"; si chiude anche con Esc o cliccando fuori (il `<dialog>` non ha margini interni: un clic che arriva a lui è sullo sfondo). `resources/js/app.js` chiede l'elenco (`GET /updates/notes`) **solo quando la finestra si apre** e, se è riuscito con Internet, lo tiene in memoria finché la pagina resta aperta. Mentre carica mostra "Caricamento delle note degli aggiornamenti…" con la barra di avanzamento; poi tutte le Release **dalla più recente**, separate da una linea orizzontale (`<hr>`): titolo "Versione 1.0.5", con l'etichetta gialla "installata" accanto a quella di questo computer, la data "Pubblicata il giorno 03/12/2026" e le note (classe `.release-notes`, link in un'altra finestra), oppure "Nessuna nota." in corsivo. Senza Internet mostra l'ultima copia salvata con l'avviso "Elenco non aggiornato: nessuna connessione a Internet."; senza nessuna copia, "Impossibile scaricare le note degli aggiornamenti. Controlla la connessione a Internet e riprova.". Senza Release: "Non ci sono ancora versioni pubblicate.".
- `updates.js`, `updateCheckDialog` (in fondo alla pagina, non nel form): la finestra della **ricerca degli aggiornamenti** (pulsante "Aggiornamento disponibile" e menu Opzioni → "Cerca aggiornamenti", entrambi con l'attributo `data-check-updates`). È un `<dialog>` aperto con `showModal()`: al centro della finestra, con lo sfondo scurito e sfocato (`backdrop:backdrop-blur-sm`), e il resto dell'app non si può usare finché è aperta. `resources/js/app.js` mostra una sola delle sue sezioni (`data-state`) alla volta:
  - `searching`: "Ricerca degli aggiornamenti in corso…" con una barra di avanzamento arancione che scorre, come la finestrella di avvio (classe `.progress-bar` in `app.css`). Dura almeno 0,8 secondi, così non lampeggia; intanto chiama `GET /updates/check`;
  - `found`: "È stato trovato l'aggiornamento 1.0.5. Si desidera scaricare?", con i pulsanti **No** (senza sfondo) e **Sì** (pieno, giallo come l'icona "Nuovo brano", già selezionato). "No" chiude la finestra e torna all'app;
  - `latest`: "Tab Manager è aggiornato: la versione 1.0.4 è l'ultima." (o "Non ci sono aggiornamenti disponibili." se la versione installata non si conosce o non ci sono Release), con **OK**;
  - `development`: sul computer di sviluppo, "L'ultima versione pubblicata è la 1.0.5." e "In ambiente di sviluppo gli aggiornamenti sono allineati al git.", con **OK**;
  - `error`: "Impossibile cercare gli aggiornamenti. Controlla la connessione a Internet e riprova.", con **OK** (anche quando la richiesta di installazione non riesce);
  - `starting`: dopo "Sì", chiama `POST /updates/install` (il server accetta la richiesta perché arriva dalla pagina dell'app, vedi "Il server") e mostra "Avvio dell'aggiornamento: Tab Manager si chiuderà e si riaprirà al termine dell'installazione." con la barra di avanzamento; `tab-manager.ps1` chiude la finestra entro pochi secondi;
  - `not-started`: se dopo 20 secondi la finestra è ancora aperta (app aperta senza il collegamento, per esempio con `npm run dev`): "L'aggiornamento non è andato a buon fine. Chiudere e riaprire Tab Manager e riprovare.", con **OK**.
  
  Durante `searching` e `starting` Esc non chiude la finestra (evento `cancel` annullato); negli altri stati Esc fa come "No" / "OK". Gli indirizzi delle rotte sono negli attributi `data-check-url` e `data-install-url`.
- `layout.js`: struttura comune; **titolo della finestra** sempre uguale in tutte le pagine: "Tab-Manager v.1.0.1", da `windowTitle()` di `server/app-version.js`, che legge la versione installata da `windows/version.txt` (il tag della Release scritto da `update.ps1`, es. `v1.0.1`, mostrato senza la "v" iniziale e accettato solo se fatto di numeri e punti); senza `version.txt` il titolo è "Tab-Manager (sviluppo)" sul computer di sviluppo (cartella con `.git`), altrimenti solo "Tab-Manager" (per esempio prima del primo aggiornamento automatico di un'installazione nuova); classe del tema su `<html>`; icona dell'app (`public/favicon.svg` e `public/favicon.ico`, usata dalla scheda del browser, dalla finestra dedicata e dalla barra delle applicazioni); intestazione con il logo e il nome dell'app (solo testo, **non sono un link** in nessuna pagina: per tornare all'elenco si usano i comandi della pagina, come "Torna all'elenco" nell'anteprima o Annulla nel form), il pulsante "Aggiornamento disponibile", l'icona "Nuovo brano" e il menu Opzioni; messaggio verde della pagina precedente ("Brano salvato."). **Nel form** (pagine "Nuovo brano" e "Modifica brano", anche dopo un errore di validazione) l'icona "Nuovo brano", il pulsante dell'aggiornamento e il menu Opzioni non ci sono: dall'intestazione non si può uscire dalla pagina e perdere il lavoro non salvato; si esce solo con l'icona Annulla, che chiede conferma se ci sono modifiche.
- `songs.js`, `indexPage`: la pagina "**Libreria**" (titolo `<h1>`), l'elenco di tutti i brani.
  - in alto: casella di ricerca larga `w-128` (32rem) con il suggerimento "Cerca per artista, titolo, gruppo o strumento" (per i lettori di schermo, `aria-label`, con i nomi completi delle colonne: "Cerca per artista originale, titolo, il mio gruppo o strumento") (form GET con icona lente e icona per annullare la ricerca) e, dopo un separatore, l'icona **Backup** (`archive-box`, link a `/backup`: scarica lo ZIP con tutti i brani e il database; tooltip e `aria-label` "Scarica backup completo della libreria: brani .docx + database"). Ricerca e ordinamento si conservano a vicenda (campo nascosto `sort` nel form, `q` nei link delle intestazioni);
  - **sopra la tabella**, solo quando c'è almeno un ordinamento: la riga "Ordinato per:" con le colonne ordinate nell'ordine di priorità (etichette a pillola con la freccia su/giù) e l'icona ✕ "Azzera ordinamento", che toglie tutti gli ordinamenti e mantiene la ricerca;
  - tabella con **Artista originale**, **Titolo**, **Il mio gruppo** ("—" se vuoto), Strumento, **Data ultimo aggiornamento** (`updated_at`, `gg/mm/aaaa` in ora locale) e Azioni (Modifica, Scarica .docx, Elimina);
  - **intestazioni ordinabili**: ogni clic su una colonna fa crescente → decrescente → tolta; le colonne si accumulano nell'ordine di scelta. La colonna ordinata mostra una freccia (su/giù) e, se le colonne ordinate sono più di una, il numero di priorità. Il tooltip dice cosa farà il clic successivo;
  - **riga cliccabile**: cliccando ovunque su una riga si apre l'anteprima del brano. Senza JavaScript: il link del titolo ha uno pseudo-elemento `after:absolute after:inset-0` che copre tutta la riga (`<tr class="relative">`); la cella delle azioni sta sopra (`relative z-10`), così le icone restano cliccabili;
  - messaggi per elenco vuoto e per ricerca senza risultati.
- `songs.js`, `deleteButton`: icona cestino + **finestra modale di conferma** fatta con l'**API Popover** di HTML (`popover` + `popovertarget`), senza JavaScript. Il testo è "Artista - Titolo verrà eliminato definitivamente."; si chiude con l'icona Annulla, con Esc o cliccando fuori; il form (POST con `_method` = `DELETE`) parte solo dal pulsante di conferma. Il pannello è centrato con `m-auto h-fit` (il reset CSS di Tailwind azzera il `margin: auto` dei popover). Richiede un browser recente (Chrome/Edge 114+, Firefox 125+, Safari 17+). Usata nell'elenco e nell'anteprima.
- `form.js`, `formPage`: il `<form>` del brano nuovo (POST su `/songs`) o della modifica (POST su `/songs/:id` con `_method` = `PUT`), con la riga in cima (`header`) e i campi (vedi "Form").
- la riga in cima al form (`header` in `form.js`), con il titolo della pagina ("Nuovo brano" / "Modifica brano") a sinistra e, sulla stessa riga a destra, le icone floppy "Salva brano" / "Salva modifiche" e "Annulla". Sta dentro il `<form>`, così il floppy lo invia.
  - **Annulla** porta a un indirizzo fisso: l'elenco per un brano nuovo, l'anteprima del brano in modifica (non "la pagina precedente", che dopo un errore di validazione sarebbe il form stesso).
  - Se ci sono **modifiche non salvate**, Annulla non esce subito ma apre una finestra di conferma (API Popover, come quella dell'eliminazione, id `discard-changes`): "Uscire senza salvare? Le modifiche non salvate andranno perse.", con le icone "Continua a modificare" (matita, chiude la finestra) ed "Esci senza salvare" (✕ su fondo rosso). Il controllo lo fa `tab-editor.js`: confronta lo stato del form all'apertura della pagina (tutti i campi tranne `_token`, `_method` e `tab`, più il documento dell'editor con `getJSON()`) con quello attuale; scrivere e poi annullare con Ctrl+Z non conta come modifica. Senza JavaScript Annulla esce senza chiedere.
- `songs.js`, `showPage`: titolo, artista, riga "Strumento: … – Il mio gruppo: …" (il gruppo solo se presente); a destra, sulla stessa riga del titolo, le icone in quest'ordine: **Torna all'elenco**, **Modifica**, **Scarica .docx** (pulsante pieno), **Elimina**; sotto, il **foglio** sulle stesse pagine A4 del form (elemento con `data-paginate`, impaginato da `tab-pages.js`; nell'anteprima le pagine sono pulite, senza bordo tratteggiato né scritta dell'interruzione), con l'HTML di `toHtml()` (`server/tab-document.js`). **Tasto Esc**: torna all'elenco. L'indirizzo è nell'attributo `data-escape-to` e il tasto è gestito da `resources/js/app.js`; se è aperta la modale di eliminazione, Esc chiude solo quella.
- `icons.js` e la cartella `server/icons`: icone SVG scritte direttamente nell'HTML con `icon('nome')` (lette dal disco una volta sola; il commento in cima a ogni file, con fonte e licenza, non finisce nelle pagine), senza pacchetti: `logo` (il logo dell'app), `plus`, `pencil`, `download`, `trash`, `save`, `x-mark`, `arrow-left`, `magnifying-glass`, `chevron-up`, `chevron-down`, `align-left`, `align-center`, `align-right`, `page-break`, `tab-staff`, `archive-box`, `highlighter`, `sun`, `moon`, `cog` (ingranaggio, "cog-6-tooth" delle Heroicons), `arrow-path`, `information-circle`. Fonti: Heroicons v2 outline (licenza MIT); il floppy `save` e l'evidenziatore `highlighter` vengono da Lucide (licenza ISC), con lo spessore portato a 1.5; le icone di allineamento, `page-break` (fondo di una pagina, linea tratteggiata, inizio della successiva) e `tab-staff` (le righe di una tabulatura con un "+") sono disegnate sul modello delle Heroicons.
- **Icona e logo dell'app**, disegnati per Tab Manager: quadrato arancione (`#F59E0B`) con gli angoli arrotondati, quattro corde scure (`#1F2937`) e i numeri 3, 5, 7 sulle corde come in una tablatura. Le cifre sono tracciati (non testo), così l'icona è identica su ogni computer. Stessa immagine in `server/icons/logo.svg` (intestazione, 64 px, classe `size-16`), `public/favicon.svg`, `public/favicon.ico` e `windows/tab-manager.ico` (16–256 px).
- `resources/css/app.css`: oltre a Tailwind, la classe `.tab-sheet` del foglio (editor e anteprima): Lucida Console 12 pt, interlinea `normal` (quella del font, come l'interlinea singola del Word), testo scuro, `white-space: pre-wrap` (gli spazi restano), paragrafi senza margini. Inoltre le classi delle pagine: `.tab-paper` (il foglio, largo 21 cm; bianco finché lo script non disegna le pagine), `.tab-paper-pages` e `.tab-page` (le pagine bianche con l'ombra e, solo nell'editor, il bordo tratteggiato della zona scrivibile, più scuro quando si sta scrivendo), `.tab-page-spacer` (spazio fino alla pagina successiva) e `.tab-page-break` (interruzione di pagina: alta 0 nell'anteprima; nell'editor una riga tratteggiata grigia con la scritta "Interruzione di pagina", blu quando è selezionata).

### Form (`server/views/form.js`)
- I campi sono su due colonne, in quest'ordine: **Artista originale**, **Titolo** / **Strumento**, **Corde** / **Il mio gruppo** (da solo nella colonna di sinistra). "Artista originale" è chi ha fatto il brano, "Il mio gruppo" la band con cui lo suona l'utente: le stesse etichette sono usate nell'intestazione dell'elenco (`SORTABLE` in `server/songs.js`), nell'anteprima e nei messaggi di errore.
- `artist`, `title`: input di testo.
- `instrument`: select (Basso / Chitarra / Voce / Voce + Accordi), costruita da `INSTRUMENTS`, con accanto la spunta **"Mostra nel foglio"** (`show_instrument`).
- `strings`: select **"Corde"**, accanto allo strumento, con le voci "—" e "4 corde", "5 corde", "6 corde" (da `tunings` in `server/instrument.js`; ogni voce ha `data-instrument` e `data-tuning` con le corde, es. `"G D A E"`), senza i nomi degli strumenti. Lo script dell'editor mostra solo le voci dello strumento scelto: basso "4 corde" e "5 corde", chitarra "6 corde"; con la voce e con voce + accordi resta solo "—" e il menu è disattivato. Il valore proposto è `defaultStrings()` (basso 4, chitarra 6): per un brano nuovo, per un brano senza numero di corde e quando si cambia strumento. Serve solo per il pulsante "Inserisci tabulatura vuota": non compare nel foglio, nell'elenco, nell'anteprima né nel Word.
- `band`: input di testo "Il mio gruppo (facoltativo)", con accanto la spunta **"Mostra nel foglio"** (`show_band`).
- Le spunte sono caselle precedute da un campo nascosto con valore `0` (inviato quando la casella è vuota).
- **Il foglio** (`tab`) è esattamente il documento Word che verrà scaricato. È composto da:
  - una **barra di formattazione** in alto (`role="toolbar"`, grigio chiaro o quasi nera secondo il tema), simile a quella di Word: menu **font** (`FONTS`), menu **dimensione** (`FONT_SIZES`), pulsanti **G** / *C* / <u>S</u> (grassetto, corsivo, sottolineato, come nel Word italiano), **colore carattere** ("A" con una barretta del colore attuale) ed **evidenziatore** (icona con una barretta del colore attuale), tre pulsanti di **allineamento**, il pulsante **Interruzione di pagina** (anche con Ctrl+Invio, come in Word), il pulsante **Inserisci tabulatura vuota** (icona `tab-staff`), attivo solo quando è scelto il numero di corde (il tooltip dice quante, oppure di sceglierle prima), e il pulsante **INS** (sovrascrittura, anche con il tasto Ins; premuto quando è acceso). Colore ed evidenziatore aprono un menu a tendina (`<details>`) con la tavolozza (`TEXT_COLORS` più "Automatico" = nero; `HIGHLIGHTS` più "Nessuno"). Il menu si chiude scegliendo un colore, cliccando in qualsiasi altro punto della pagina (aprendo l'altra tavolozza la prima si chiude, quindi ne è aperta al massimo una) o con Esc. Font, dimensione, G/C/S, colore ed evidenziatore si applicano al **testo selezionato**; l'allineamento ai **paragrafi** selezionati. La barra mostra la formattazione del punto in cui si trova il cursore (pulsanti attivi con `aria-pressed`, stile Tailwind `aria-pressed:`);
  - le **pagine**: A4 bianche (21 × 29,7 cm), centrate nello schermo, una sotto l'altra a 1 cm di distanza, con margini di 2 cm. La zona scrivibile (17 × 25,7 cm, la stessa del .docx) è segnata da un bordo tratteggiato, senza righello; il testo va a capo al margine come in Word e, quando la pagina è piena, il paragrafo successivo passa alla pagina dopo (un paragrafo non viene mai spezzato tra due pagine: una riga di tabulatura resta intera);
  - **come si impagina** (`resources/js/tab-pages.js`, condiviso con l'anteprima): dopo ogni modifica si misura l'altezza di ogni blocco del foglio e `paginate()` calcola davanti a quali paragrafi serve uno spazio che li porti all'inizio della pagina successiva; dopo un'interruzione di pagina si va sempre a pagina nuova; un paragrafo più alto di una pagina resta dov'è. Nell'editor gli spazi sono **decorazioni** di Tiptap (si vedono ma non fanno parte del documento: non finiscono né nel JSON né nel Word); dietro al testo `drawPages()` disegna le pagine bianche. Il calcolo si ripete anche quando arrivano i font e quando cambia la finestra. I salti pagina sono molto vicini a quelli del Word, ma non garantiti al millimetro (browser e Word misurano le righe in modo leggermente diverso);
  - la **tabulatura vuota**: il pulsante aggiunge in fondo al foglio un paragrafo per corda, dalla più acuta alla più grave, nella forma `G|` seguito da 38 trattini (40 caratteri, `STAFF_DASHES = 38`; a 12 pt nella riga ce ne stanno circa 66) (basso a 4 corde: righe G, D, A, E; a 5 corde: G, D, A, E, B; chitarra: e, B, G, D, A, E), in Lucida Console, a sinistra, con la **dimensione scelta in quel momento nella barra** (quella del punto in cui si trova il cursore): se è diversa da quella predefinita le righe hanno il segno `textStyle` con quella dimensione, e la riga vuota di distacco aggiunta prima l'attributo `fontSize` (vedi le righe vuote). Tra il testo sopra e la tabulatura resta una riga vuota (se il foglio finisce già con una riga vuota si usa quella); su un foglio vuoto o subito dopo un'interruzione di pagina parte dalla prima riga. Il cursore va in fondo all'ultima riga inserita. Si può premere più volte;
  - la **sovrascrittura** (estensione `Overwrite` in `tab-editor.js`), come il tasto Ins di Word: con la modalità accesa ogni carattere scritto sostituisce quello a destra del cursore invece di spingerlo avanti, così scrivendo un "5" su `G|-----` la riga non si allunga e la tabulatura resta allineata. Vale solo scrivendo senza selezione e dentro lo stesso paragrafo: in fondo alla riga si aggiunge come sempre; con del testo selezionato la selezione viene sostituita come sempre; Canc e l'incolla non cambiano. **Backspace** non accorcia la riga: il carattere a sinistra del cursore diventa un trattino `-` e il cursore torna indietro di uno (il trattino tiene solo font e dimensione del carattere cancellato, non grassetto, colori o evidenziatore); all'inizio del paragrafo o con una selezione Backspace fa come sempre. Anche la **barra spaziatrice** non lascia buchi: senza selezione scrive un trattino `-` invece dello spazio (sostituisce il carattere a destra del cursore, o in fondo alla riga lo aggiunge) e il cursore va avanti di uno; con del testo selezionato fa come sempre. Si accende e spegne con il pulsante "INS" o con il tasto Ins; la scelta resta salvata nel browser (`localStorage`, chiave `tab-manager-overwrite`) e vale per tutti i brani. Quando è accesa il foglio ha la classe `is-overwrite` e il cursore diventa un blocco (`caret-shape: block` in `app.css`, dove il browser lo supporta);
  - le **righe vuote** (estensione `EmptyLineFont` in `tab-editor.js`): una riga vuota non ha testo e quindi non ha segni di font o dimensione; come il segno di paragrafo di Word, il paragrafo ha i suoi attributi `fontSize` e `fontFamily`, che contano solo finché è vuoto (in `app.css`: `p[data-line-size]` / `p[data-line-font]` con un solo `<br>`, con le variabili CSS `--line-size` e `--line-font`). Così cambiando da 10 a 12 pt più righe, anche quelle vuote in mezzo diventano alte 12 pt. Il formato di una riga vuota si decide così: scegliendo font o dimensione dalla barra con una selezione, anche le righe vuote selezionate lo prendono (comando `setEmptyLinesFormat`, chiamato dalla barra insieme a `setFontFamily`/`setFontSize`); con il cursore in una riga vuota, la riga prende i segni "in attesa" (font o dimensione scelti lì dalla barra, oppure portati da Invio dalla riga di sopra: Invio a fine di una riga a 12 pt crea una riga vuota a 12 pt) e, se è appena stata svuotata, il formato dell'ultimo pezzo di testo che aveva; scrivendo in una riga vuota, il testo prende il suo formato (il plugin lo mette nei segni "in attesa"). Gli attributi hanno `keepOnSplit: false`: con Invio il formato arriva dai segni, non dal paragrafo di sopra;
  - l'**interruzione di pagina**: il testo dopo il cursore va sulla pagina nuova, insieme al cursore; a fine riga si crea un paragrafo vuoto sulla pagina nuova; il nuovo paragrafo tiene l'allineamento ma non è mai una riga automatica. Si seleziona e si cancella come un carattere;
  - l'**editor Tiptap** (`resources/js/tab-editor.js`), configurato con paragrafi, interruzioni di pagina, a capo, grassetto, corsivo, sottolineato, font, dimensione, colore, evidenziatore a più colori, allineamento e annulla/ripeti; le scorciatoie "markdown" sono disattivate (in una tabulatura `*` e `_` sono testo). Il testo incollato senza formattazione diventa un paragrafo per riga, **comprese le righe vuote**. Il testo incollato con formattazione (dal foglio stesso, da un altro brano, da Word o da una pagina web) la conserva:
    - colore del testo: riconosciuto in qualsiasi forma (`#C00000`, `rgb(...)`, nomi come `red`) e salvato come `#RRGGBB`. Quasi nero diventa "Automatico"; quasi bianco viene ignorato, perché sul foglio bianco sarebbe invisibile (per esempio copiando da una pagina con il tema scuro);
    - evidenziatore: riconosciuto da `<mark>` e dagli sfondi del testo (`background-color`, e da Word `background` e `mso-highlight`). Diventa il colore più vicino di `HIGHLIGHTS`; sfondi bianchi o lontani da ogni colore (per esempio lo sfondo di una pagina) vengono ignorati;
    - font e dimensione: puliti (virgolette tolte, solo il primo font; `10.0pt` → `10pt`, `px` convertiti in punti).
  
  A ogni modifica il documento JSON viene copiato nel campo nascosto `tab`, che parte con il form.
- **Righe automatiche** in cima al foglio, inserite dall'editor appena i campi sono compilati:
  1. "**Artista - Titolo**": centrata, grassetto, 16 pt (nei brani creati prima resta com'era, 14 pt: è scritta nel foglio);
  2. "**Strumento: Basso - Nome del gruppo**": centrata, corsivo, 8 pt. Contiene solo le parti spuntate con "Mostra nel foglio" ("Strumento: Basso", oppure solo il nome del gruppo); senza spunte (o con il gruppo vuoto e solo la sua spunta) la riga non c'è.
  
  Seguono i campi: se cambiano titolo, artista, strumento, gruppo o le spunte, le righe si aggiornano (togliendo tutte le spunte la seconda riga sparisce). Ogni riga ricorda il testo scritto in automatico (`autoText`): se nel foglio il testo è diverso, vuol dire che è stata **modificata a mano** e da lì in poi non viene più toccata. Andando a capo dentro una riga automatica, il nuovo paragrafo è normale.
- I valori iniziali sono i campi appena inviati se la validazione non è riuscita (solo quelli davvero inviati), altrimenti quelli del brano (o, per un brano nuovo, un foglio vuoto, Basso e 4 corde).
- Gli errori di validazione compaiono sotto ogni campo.
- I pulsanti Salva e Annulla stanno in alto, accanto al titolo della pagina (`header` in `form.js`), non in fondo al form. **Ctrl+S** (Cmd+S su Mac) invia il form come il pulsante Salva (`requestSubmit` sul pulsante `#form-save`, gestito da `resources/js/tab-editor.js` con un ascoltatore in fase di cattura sulla finestra, così il browser non apre la finestra di salvataggio della pagina). Fuori dal form Ctrl+S non fa nulla, ma `resources/js/app.js` ne blocca comunque la finestra di salvataggio in ogni pagina.
- **Tasto Tab** nel foglio (estensione `TabKey` in `tab-editor.js`): non passa al campo successivo del form ma porta il cursore alla colonna successiva multipla di 4 (`TAB_SIZE`), contando i caratteri dall'inizio della riga (o dall'ultimo a capo). Usa **spazi**, non il carattere di tabulazione: con un font a larghezza fissa gli spazi restano allineati uguali sullo schermo e nel Word, mentre le tabulazioni del Word cadono in altre posizioni. Scrivendo normalmente inserisce gli spazi che servono (con del testo selezionato lo sostituisce); con la sovrascrittura accesa non cambia il testo e sposta solo il cursore a destra, allungando la riga con spazi se finisce prima. Maiuscolo+Tab fa come sempre (va al campo precedente), così con la tastiera si può uscire dal foglio.
- **Tasto Esc**: chiude la tavolozza aperta e nient'altro. Nel form non fa uscire dalla pagina, così non si perdono le modifiche per sbaglio (nell'anteprima invece Esc torna all'elenco).

---

## 6. Validazione

In `server/validation.js`, usata sia per un brano nuovo sia per una modifica.

**Pulizia dei campi** (`cleanInput`): con un nome ripetuto (campo nascosto `0` + spunta `1`) vale l'ultimo; i testi perdono gli spazi all'inizio e alla fine; un testo vuoto diventa "non compilato" (null). È anche ciò che il form mostra di nuovo se la validazione non riesce.

**Regole** (`validateSong`):

| Campo | Regole |
|---|---|
| `artist`, `title` | obbligatori, testo, al massimo 255 caratteri |
| `band` | facoltativo, testo, al massimo 255 caratteri |
| `instrument` | obbligatorio, uno dei valori di `INSTRUMENTS` (`bass`, `guitar`, `voice`, `chords`) |
| `strings` | facoltativo, solo i numeri di corde dello strumento scelto (basso 4 o 5, chitarra 6); con la voce, con voce + accordi o con uno strumento non valido, nessun numero |
| `show_instrument`, `show_band` | obbligatori, sì o no (`0`, `1`, `true`, `false`) |
| `tab` | obbligatorio, JSON valido, e il foglio deve contenere almeno un carattere (`hasText`): altrimenti vale come non compilato |

- I caratteri si contano come lettere (anche quelle accentate valgono uno).
- Per ogni campo si mostra il **primo** errore, sotto il campo (per `tab`, `show_band` e `show_instrument` sotto il foglio).
- Dati pronti per l'archivio (solo se non ci sono errori): `tab` già decodificato, le spunte come vero/falso, e `strings`, se non è arrivato, uguale a `defaultStrings()` dello strumento (con la voce e con voce + accordi il menu è disattivato e il browser non lo invia: diventa null, e in modifica non resta il numero vecchio).
- Messaggi in italiano, con il nome del campo come lo vede l'utente (artista originale, titolo, il mio gruppo, strumento, numero di corde, mostra strumento, mostra gruppo, tabulatura):
  - obbligatorio: "Il campo :attribute è obbligatorio.";
  - testo: "Il campo :attribute deve essere un testo.";
  - valore non ammesso: "Il valore scelto per :attribute non è valido.";
  - sì o no: "Il campo :attribute deve essere sì o no.";
  - JSON non valido: "Il contenuto di :attribute non è valido.";
  - troppo lungo: "Il campo :attribute non può superare :max caratteri.".

---

## 7. Generazione del file .docx

Il documento Word è **esattamente il contenuto del foglio**: non c'è nessuna intestazione aggiunta dall'app (titolo, artista, strumento e gruppo stanno nelle righe automatiche del foglio).

### `server/docx.js`
- `generateDocx(song)`: crea il documento in memoria con la libreria **docx** (caricata la prima volta che serve) e restituisce il contenuto del file (Buffer): niente file temporanei.
- `docxFilename(song)`: nome `Artista - Titolo.docx` (dai campi del brano), ripulito dai caratteri non validi per Windows (`\ / : * ? " < > |`) e dagli spazi doppi; `tabulatura.docx` se resta vuoto.

### Impaginazione del documento
| Elemento | Formato |
|---|---|
| Pagina | A4 (11906 × 16838 twip), margini 2 cm (1134 twip) |
| Formattazione predefinita | Lucida Console 12 pt (stile predefinito del documento, da `DEFAULT_FONT` e `DEFAULT_FONT_SIZE`; la libreria misura le dimensioni in mezzi punti) |
| Paragrafi | Uno per ogni paragrafo del foglio, con il suo allineamento; interlinea singola (`line: 240`, `auto`), spaziatura prima/dopo = 0; i paragrafi vuoti restano righe vuote. Una riga vuota con un font o una dimensione contiene uno spazio con quel formato, così Word le dà la stessa altezza che ha nel foglio |
| Interruzioni di pagina | Il paragrafo che segue un'interruzione ha `pageBreakBefore` ("Anteponi interruzione di pagina"): inizia su una pagina nuova, senza lasciare una riga vuota in cima |
| Testo | Ogni pezzo di testo con il suo font, la sua dimensione, grassetto, corsivo, sottolineato (`single`), colore (qualsiasi `RRGGBB`; senza colore = automatico) ed evidenziatore (`highlight` con il nome dell'evidenziatore di Word, es. `yellow`); gli a capo dentro un paragrafo diventano un'interruzione di riga (`break`) |

### Regole importanti
- Il foglio si legge solo attraverso `paragraphs()` di `server/tab-document.js`: nel Word finisce solo ciò che l'app conosce e ammette.
- **Gli spazi restano** all'inizio e dentro le righe (la libreria scrive il testo con `xml:space="preserve"`), altrimenti la tabulatura si disallineerebbe.
- I caratteri speciali dell'XML come `&` o `<` (es. armonici `<7>`) vengono protetti dalla libreria: il file resta sempre leggibile.
- Allineamento con `left` / `center` / `right`: i valori "classici" del formato .docx, letti da tutte le versioni di Word.
- La zona utile della pagina è 17 × 25,7 cm: a 12 pt ci stanno circa 66 caratteri per riga (a 10 pt circa 80). Il foglio del form ha le stesse misure e mostra già dove il testo andrà a capo e dove inizierà una nuova pagina.

---

## 8. Dati di prova

Esempio di tabulatura:

```
G|-----------------|-----------------|
D|-----------------|-----------------|
A|-----5---7-------|-----5---7---5---|
E|--5--------------|--5--------------|
```

`server/seed.js` inserisce tre brani con tabulature **inventate** (non di brani reali protetti), artista "Esercizi Tab Manager". Ogni foglio è costruito con `makeDocument()`: righe automatiche, una riga vuota, poi la tabulatura.
- "Groove di prova in La": basso a 4 corde, gruppo "I Prova Generale"; seconda riga "Strumento: Basso - I Prova Generale";
- "Linea a cinque corde": basso a 5 corde, senza gruppo; seconda riga "Strumento: Basso"; la tabulatura inizia con "Accordatura: B E A D G";
- "Arpeggio di studio": chitarra a 6 corde, gruppo "Trio Acustico"; seconda riga "Trio Acustico" (strumento non spuntato).

I brani di prova si inseriscono solo quando l'installazione crea un archivio nuovo (`node server/cli.js seed`). Per provare su un archivio pulito senza toccare quello vero: `DB_DATABASE` verso un altro file (per esempio `$env:DB_DATABASE='C:/temp/prova.sqlite'` prima di `npm run dev` in PowerShell), poi `node server/cli.js migrate` e `node server/cli.js seed` nello stesso terminale.

---

## 9. Creazione del progetto
- `npm init`, con `"type": "module"` (moduli ES), `"private": true` ed `"engines": { "node": ">=22.13.0" }` in `package.json`;
- librerie dell'app: `npm install express docx fflate markdown-it @tiptap/core @tiptap/pm @tiptap/starter-kit @tiptap/extension-text-style @tiptap/extension-text-align @tiptap/extension-highlight`;
- strumenti di sviluppo: `npm install -D vite @tailwindcss/vite tailwindcss concurrently`;
- comandi in `package.json`: `build` (`vite build`), `dev` (`concurrently -k -n vite,server -c yellow,cyan "vite" "node --watch --disable-warning=ExperimentalWarning server/server.js"`), `start` (`node --disable-warning=ExperimentalWarning server/server.js`);
- `.npmrc`: `ignore-scripts=true` (le librerie non eseguono programmi durante l'installazione) e `audit=true`;
- versioni: Express 5.3, docx 9.16, fflate 0.8, markdown-it 15, Tiptap 3.x, Vite 8, Tailwind CSS 4;
- `.env.example`: solo commenti (l'installazione aggiunge `DB_DATABASE`, sezione 2).

---

## 10. Istruzioni per l'assistente

Quando ricevi questo file:
- Considera l'ambiente descritto nella sezione 2 (Windows, PowerShell 5.1, Smart App Control, percorso con spazi).
- Lavora **per gradi**, spiegando cosa fa ogni file e ogni comando.
- Rispondi in **italiano**.
- Mantieni l'app **semplice**: non aggiungere librerie o funzioni non previste senza chiedere.
- **Non gestire commit e push su git**: li fa l'utente quando lo ritiene opportuno.
- Se una decisione modifica quanto scritto qui, **aggiorna questo file** (sia nel Project sia nella cartella `docs/`) e il `README.md`, correggendo direttamente il punto interessato: le specifiche e il README descrivono sempre l'app com'è, come se fosse stata progettata così fin dall'inizio, senza la storia delle modifiche.
- Il database contiene i brani veri dell'utente: le modifiche all'archivio si fanno con una **migrazione nuova** in fondo all'elenco di `server/db.js` (mai cambiando quelle esistenti, mai ricreando l'archivio da zero).
- Gli script `.ps1` vanno salvati in UTF-8 con BOM e con a capo CRLF.
