# Tab Manager – Specifiche: export e backup

> I file che escono dall'app e quelli che rientrano: .docx, .pdf, copie automatiche, backup da scaricare e ripristino.
> Fa parte delle specifiche tecniche: l'indice e lo stile sono in `01-panoramica.md`.

---

## 1. File .docx e .pdf

### Cosa fa
- Il file .docx e il file .pdf sono **esattamente il contenuto del foglio**: nessuna intestazione aggiunta dall'app (titolo, artista, strumento e gruppo stanno nelle righe automatiche del foglio).
- **Nome del file**: `Artista - Titolo.docx` / `.pdf`, senza i caratteri che Windows non accetta (`\ / : * ? " < > |`) e senza spazi doppi, al massimo 150 caratteri, senza punti e spazi finali; "tabulatura" se non resta nessuna lettera o cifra.
- **Pagina**: A4, margini 2 cm; testo predefinito Lucida Console 12 pt; interlinea singola, nessuna spaziatura tra le righe. Ogni riga del foglio è una riga del file, con il suo allineamento; le righe vuote restano (con il loro font e la loro dimensione, così hanno la stessa altezza); dopo un'interruzione si va a pagina nuova senza una riga vuota in cima.
- **Testo**: font, dimensione, grassetto, corsivo, sottolineato, colore (senza colore = automatico) ed evidenziatore di ogni pezzo. Gli spazi all'inizio e dentro le righe restano, così la tabulatura resta allineata; i caratteri speciali (es. armonici `<7>`) non rovinano il file.
- La zona utile della pagina è 17 × 25,7 cm: a 12 pt ci stanno circa 66 caratteri per riga (a 10 pt circa 80). Il foglio del form ha le stesse misure.
- Il **.pdf** è identico a quello che si vede nel foglio e nella stampa (stessi font, anche il grassetto e il corsivo simulati di Lucida Console, stessi a capo, colori ed evidenziatori), senza intestazione e piè di pagina, con una riga di tabulatura mai spezzata e pagina nuova dopo un'interruzione. Arriva di solito in un secondo o due (la prima volta un po' di più). Funziona anche con due server accesi insieme (l'app e `npm run dev`).

### Come è fatta
- **`server/docx.js`**: `generateDocx(song)` crea il documento in memoria con la libreria **docx** (caricata la prima volta che serve) e restituisce un Buffer, senza file temporanei. `songFilename(song)` (nome senza estensione; i 150 caratteri sono `FILENAME_MAX`, contati come Windows: un'emoji vale 2 — Windows non accetta nomi oltre 255 e il backup aggiunge " (2)" e l'estensione), `docxFilename(song)` = `songFilename` + `.docx`.
- Il foglio si legge solo attraverso `paragraphs()` di `server/tab-document.js`: nel file finisce solo ciò che l'app conosce e ammette.
- Formato: pagina 11906 × 16838 twip, margini 1134 twip; stile predefinito da `DEFAULT_FONT` e `DEFAULT_FONT_SIZE` (la libreria misura in mezzi punti); interlinea `line: 240` `auto`, spaziatura prima/dopo 0; una riga vuota con font o dimensione contiene uno spazio con quel formato; `pageBreakBefore` sul paragrafo che segue un'interruzione; sottolineato `single`; colore `RRGGBB`; evidenziatore con il nome del formato .docx (`highlight`, es. `yellow`); a capo dentro un paragrafo → interruzione di riga (`break`); allineamento `left` / `center` / `right`, letti da tutti i programmi. La libreria scrive il testo con `xml:space="preserve"` e protegge `&` e `<`.
- **`server/pdf.js`**: il PDF lo crea **Microsoft Edge senza finestra** dalla pagina di stampa del brano (`/songs/:id/print`, vedi `04-pagine.md`, §2): lo stesso motore dell'editor e dell'anteprima, con le regole di stampa di `app.css`. Nessuna libreria; è l'unico punto in cui il server avvia un programma di Windows (Edge, firmato).
  - `generatePdf(song)`: `msedge.exe` (cercato in `%ProgramFiles(x86)%` e `%ProgramFiles%\Microsoft\Edge\Application`, come gli script) con `--headless`, `--disable-gpu`, `--no-first-run`, `--no-default-browser-check`, `--disable-extensions`, `--disable-sync`, `--disable-features=msImplicitSignin,msEdgeStartupBoost`, `--no-pdf-header-footer`, `--print-to-pdf=<file>` e `http://127.0.0.1:<porta del server>/songs/:id/print`, senza finestra (`windowsHide`), al massimo 60 secondi; restituisce il contenuto e cancella subito il file.
  - **Profilo di Edge tutto suo**: `--user-data-dir=%TEMP%\TabManager-pdf\profilo-<porta del server>`, non quello della finestra dell'app (già aperto: Edge passerebbe la richiesta alla finestra senza creare il PDF). Uno per porta: due server accesi insieme (8765 e 8000, o i test) non si contendono lo stesso profilo, che Edge rifiuterebbe uscendo con il codice 21 ("profilo già in uso"). Resta tra un PDF e l'altro, così Edge parte prima; lo cancella la disinstallazione.
  - **Un PDF alla volta**: con lo stesso profilo due Edge insieme non partono, quindi le richieste aspettano il loro turno; un errore non blocca le successive.
  - `pdfFilename(song)` = `songFilename` + `.pdf`.

---

## 2. Archivio dei brani e copie di sicurezza

### Cosa fa
- **L'archivio è indipendente dall'app**: si può cancellare, riscaricare, aggiornare o disinstallare l'app, anche su un altro computer, senza perdere i brani. Sta in `Documenti\Tab Manager\database.sqlite`, cartella visibile in Esplora file; se Documenti è sincronizzata con OneDrive finisce anche nel cloud.
- **Copie automatiche** nella cartella `Documenti\Tab Manager\Backup`, con data, ora ed etichetta nel nome (es. `2026-11-25 17-05-12 prima dell'aggiornamento.sqlite`): "prima dell'aggiornamento" (a ogni installazione o aggiornamento di un archivio che esiste già), "prima della disinstallazione", "prima del ripristino" e "dopo il ripristino". Si tengono le ultime **30**; le più vecchie si cancellano. Le copie sono sempre coerenti, anche se l'app sta scrivendo.
- **Backup da scaricare**: menu Opzioni → "Scarica backup" scarica `Tab Manager backup AAAA-MM-GG HH-MM.zip` con:
  - `Brani/Artista - Titolo.docx`: tutti i brani, per artista e titolo, come il download del singolo brano (con artista e titolo uguali si aggiunge " (2)", " (3)"…); servono per leggere e stampare, l'app non li sa rileggere;
  - `database.sqlite`: l'archivio completo, quello che serve per ripristinare;
  - `LEGGIMI.txt`: contenuto e istruzioni di ripristino.
- **Ripristino dall'app**: menu Opzioni → "Ripristina backup" (vedi `04-pagine.md`, §2), con lo ZIP di "Scarica backup" oppure un file `.sqlite` (per esempio una copia della cartella `Backup`). Un file sbagliato o danneggiato viene rifiutato con il motivo (file non di Tab Manager, ZIP senza `database.sqlite`, ZIP o database danneggiato, database senza brani, backup di una versione più recente dell'app) e l'archivio non cambia. Un backup di una versione precedente viene aggiornato. Prima di sostituire i brani l'app copia l'archivio attuale ("prima del ripristino"); se qualcosa va storto a metà rimette quello di prima. Riuscito il ripristino, la Libreria mostra "Backup ripristinato: N brani.".
- **Ripristino a mano** (spiegato nel `README.md` e nel `LEGGIMI.txt`, per esempio dove l'app non si apre): chiudere l'app e mettere il `database.sqlite` del backup (o una copia automatica rinominata) in `Documenti\Tab Manager`, al posto di quello esistente. Su un altro computer: prima installare l'app e aprirla una volta.

### Come è fatta
- **Dove**: `DB_DATABASE` nel `.env`, che l'installazione scrive da sola (vedi `02-installazione-e-aggiornamenti.md`, §3 e §6); una variabile d'ambiente `DB_DATABASE` vince sul `.env`; senza nessuna delle due, `database\database.sqlite` nella cartella dell'app (`server/config.js`).
- **`server/backup.js`**: `backupFolder()` (la cartella `Backup` accanto al database), `snapshot(label)` (copia datata, poi pulizia delle più vecchie oltre `KEEP` = 30; se il database non esiste non fa niente), `backupZip(date)` (contenuto dello ZIP, creato in memoria con **fflate**, nomi dei file in UTF-8, `LEGGIMI.txt` con a capo di Windows), `zipName(date)`. Le copie si fanno con `VACUUM INTO` di SQLite (una semplice copia del file potrebbe prenderne una versione a metà). A mano: `node server/cli.js backup [--label=testo]` (senza etichetta: "manuale"; vedi `02-installazione-e-aggiornamenti.md`, §6).
- **`server/restore.js`**, `restoreBackup(buffer)`, chiamato da `POST /backup/restore` (corpo `application/octet-stream`, al massimo 500 MB, letto con `express.raw`):
  - **che file è**: si riconosce dai primi byte, non dall'estensione (`SQLite format 3` oppure ZIP `PK`). Dello ZIP si usa **solo `database.sqlite`** (letto con fflate; se ce n'è più di uno, quello meno annidato);
  - **controlli prima di toccare l'archivio**: il database si scrive in un file temporaneo e si apre in sola lettura; deve superare `PRAGMA integrity_check`, avere la tabella `songs` con `id`, `title`, `artist`, `instrument` e `tab`, e non avere migrazioni sconosciute (le `0001_01_01_…` della vecchia versione in PHP sono ammesse). Un controllo che non va lancia `RestoreError` con il motivo;
  - **ripristino**: 1) `snapshot('prima del ripristino')`; 2) chiusura della connessione (`closeDb()`) e copia del backup al posto di `database.sqlite`, togliendo gli eventuali `-journal`, `-wal`, `-shm`; 3) `migrate()`; 4) `snapshot('dopo il ripristino')`. Se il passo 2 o 3 non riesce si rimette la copia del passo 1. I passi sono sincroni: nel frattempo il server non risponde ad altre richieste, quindi nessuno usa il database mentre il file cambia;
  - **risposta** JSON: `{ songs, redirect: "/songs" }` più il messaggio "Backup ripristinato: N brani." per la pagina successiva; oppure `{ error }` con 422 (file non valido), 413 (file troppo grande) o 500 (errore imprevisto, scritto nel registro).
