# Tab Manager – Specifiche: export e backup

> I file che escono dall'app e quelli che rientrano: .docx, .pdf, copie automatiche, backup da scaricare e ripristino.
> Fa parte delle specifiche tecniche: l'indice dei file è in `01-panoramica.md`.

---

## 1. Generazione dei file .docx e .pdf

Il file .docx e il file .pdf sono **esattamente il contenuto del foglio**: non c'è nessuna intestazione aggiunta dall'app (titolo, artista, strumento e gruppo stanno nelle righe automatiche del foglio).

### `server/docx.js`
- `generateDocx(song)`: crea il documento in memoria con la libreria **docx** (caricata la prima volta che serve) e restituisce il contenuto del file (Buffer): niente file temporanei.
- `docxFilename(song)`: nome `Artista - Titolo.docx`, cioè `songFilename(song)` + `.docx`.
- `songFilename(song)`: il nome dei file del brano senza estensione, `Artista - Titolo` (dai campi del brano), ripulito dai caratteri non validi per Windows (`\ / : * ? " < > |`) e dagli spazi doppi, **al massimo 150 caratteri** (`FILENAME_MAX`, contati come Windows: un'emoji vale 2; Windows non accetta nomi oltre 255 e il backup aggiunge " (2)" e l'estensione), senza punti e spazi finali; `tabulatura` se non resta nessuna lettera o cifra (per esempio artista e titolo fatti solo di caratteri non validi, che lascerebbero solo il trattino). Lo usano il file .docx, il file .pdf e il backup.

### Impaginazione del documento
| Elemento | Formato |
|---|---|
| Pagina | A4 (11906 × 16838 twip), margini 2 cm (1134 twip) |
| Formattazione predefinita | Lucida Console 12 pt (stile predefinito del documento, da `DEFAULT_FONT` e `DEFAULT_FONT_SIZE`; la libreria misura le dimensioni in mezzi punti) |
| Paragrafi | Uno per ogni paragrafo del foglio, con il suo allineamento; interlinea singola (`line: 240`, `auto`), spaziatura prima/dopo = 0; i paragrafi vuoti restano righe vuote. Una riga vuota con un font o una dimensione contiene uno spazio con quel formato, così nel file .docx ha la stessa altezza che ha nel foglio |
| Interruzioni di pagina | Il paragrafo che segue un'interruzione ha `pageBreakBefore`: inizia su una pagina nuova, senza lasciare una riga vuota in cima |
| Testo | Ogni pezzo di testo con il suo font, la sua dimensione, grassetto, corsivo, sottolineato (`single`), colore (qualsiasi `RRGGBB`; senza colore = automatico) ed evidenziatore (`highlight` con il nome dell'evidenziatore del formato .docx, es. `yellow`); gli a capo dentro un paragrafo diventano un'interruzione di riga (`break`) |

### Regole importanti
- Il foglio si legge solo attraverso `paragraphs()` di `server/tab-document.js`: nel file .docx finisce solo ciò che l'app conosce e ammette.
- **Gli spazi restano** all'inizio e dentro le righe (la libreria scrive il testo con `xml:space="preserve"`), altrimenti la tabulatura si disallineerebbe.
- I caratteri speciali dell'XML come `&` o `<` (es. armonici `<7>`) vengono protetti dalla libreria: il file resta sempre leggibile.
- Allineamento con `left` / `center` / `right`: i valori "classici" del formato .docx, letti da tutti i programmi che aprono i file .docx.
- La zona utile della pagina è 17 × 25,7 cm: a 12 pt ci stanno circa 66 caratteri per riga (a 10 pt circa 80). Il foglio del form ha le stesse misure e mostra già dove il testo andrà a capo e dove inizierà una nuova pagina.

### File .pdf (`server/pdf.js`)
Il PDF lo crea **Microsoft Edge senza finestra**, partendo dalla pagina di stampa del brano (`/songs/:id/print`, la stessa del pulsante "Stampa", vedi `04-pagine.md`): è lo stesso motore che disegna l'editor e l'anteprima, quindi font (anche il grassetto e il corsivo simulati di Lucida Console), a capo, colori ed evidenziatori sono quelli del foglio. Le pagine le decidono le regole di stampa di `app.css`: A4, margini 2 cm, nessuna intestazione né piè di pagina, una riga di tabulatura mai spezzata, pagina nuova dopo un'interruzione. Nessuna libreria in più. È l'unico punto in cui il server avvia un programma di Windows (Edge, firmato).
- `generatePdf(song)`: avvia `msedge.exe` (cercato negli stessi percorsi di `windows\tab-manager.ps1`: `%ProgramFiles(x86)%` e `%ProgramFiles%\Microsoft\Edge\Application`) con `--headless`, `--disable-gpu`, `--no-first-run`, `--no-default-browser-check`, `--disable-extensions`, `--disable-sync`, `--disable-features=msImplicitSignin,msEdgeStartupBoost`, `--no-pdf-header-footer`, `--print-to-pdf=<file>` e l'indirizzo `http://127.0.0.1:<porta del server>/songs/:id/print`, senza finestra (`windowsHide`), al massimo 60 secondi. Restituisce il contenuto del file (Buffer); il file creato da Edge si cancella subito.
- **Profilo di Edge tutto suo**: `--user-data-dir=%TEMP%\TabManager-pdf\profilo`, non quello della finestra dell'app (già aperto: Edge passerebbe la richiesta alla finestra aperta senza creare il PDF). Resta tra un PDF e l'altro, così Edge parte più in fretta; lo cancella la disinstallazione.
- **Un PDF alla volta**: con lo stesso profilo due Edge insieme non partono, quindi le richieste aspettano il loro turno; un errore non blocca le successive.
- `pdfFilename(song)`: `songFilename(song)` + `.pdf`, lo stesso nome del file .docx.
- Tempo: di solito un secondo o due (l'avvio di Edge); la prima volta un po' di più (Edge prepara il profilo).

---

## 2. Archivio dei brani e copie di sicurezza
L'archivio è indipendente dall'app: si può cancellare, riscaricare, aggiornare o disinstallare l'app, anche su un altro computer, senza perdere i brani.
- **Dove**: `Documenti\Tab Manager\database.sqlite` (indicato da `DB_DATABASE` nel `.env`, che `setup.ps1` scrive da solo; una variabile d'ambiente `DB_DATABASE` vince sul `.env`; senza nessuna delle due, `database\database.sqlite` nella cartella dell'app). Cartella visibile in Esplora file; se Documenti è sincronizzata con OneDrive, l'archivio finisce anche nel cloud.
- **Copie automatiche** in `Documenti\Tab Manager\Backup`, con il comando **`node server/cli.js backup`** (usa `server/backup.js`):
  - `--label="prima dell'aggiornamento"`: prima di ogni `migrate` di `setup.ps1` (quindi anche a ogni aggiornamento automatico);
  - `--label="prima della disinstallazione"`: all'inizio di `uninstall.ps1`, dopo aver chiuso l'app;
  - senza opzioni, a mano: etichetta "manuale".
  
  Nome della copia: data, ora (locali) ed etichetta, es. `2026-11-25 17-05-12 prima dell'aggiornamento.sqlite`. Si tengono le ultime **30** (`KEEP`), le più vecchie vengono cancellate. Se il database non esiste ancora, il comando non fa niente.
- **Backup da scaricare**: menu Opzioni → **"Scarica backup"** (vedi `04-pagine.md`, "Menu Opzioni"). Scarica `Tab Manager backup AAAA-MM-GG HH-MM.zip` con:
  - `Brani/Artista - Titolo.docx`: tutti i brani (per artista e titolo), come il download del singolo brano; con artista e titolo uguali si aggiunge " (2)", " (3)"…;
  - `database.sqlite`: l'archivio completo;
  - `LEGGIMI.txt`: contenuto e istruzioni di ripristino (a capo di Windows).
  
  I `.docx` servono per leggere e stampare (l'app non li sa rileggere); per ripristinare serve `database.sqlite`. Lo ZIP si crea in memoria con la libreria **fflate** (la stessa che la libreria `docx` usa per i file .docx), con i nomi dei file in UTF-8.
- **Copie coerenti**: le copie del database si fanno con `VACUUM INTO` di SQLite, corrette anche se l'app sta scrivendo (una semplice copia del file potrebbe prenderne una versione a metà).
- **Ripristino dall'app**: menu Opzioni → **"Ripristina backup"** (vedi `04-pagine.md`, `restoreDialog`). Si sceglie lo ZIP di "Scarica backup" oppure un file `.sqlite` (per esempio una copia automatica della cartella `Backup`); il browser lo invia così com'è (`POST /backup/restore`, corpo `application/octet-stream`, al massimo 500 MB, letto con `express.raw` di Express: nessuna libreria in più). Lo fa `server/restore.js` (`restoreBackup(buffer)`):
  - **che file è**: si riconosce dai primi byte, non dall'estensione (`SQLite format 3` oppure ZIP `PK`). Dello ZIP si usa **solo `database.sqlite`** (letto con fflate; se ce n'è più di uno, quello meno annidato nelle cartelle): i `.docx` e il `LEGGIMI.txt` vengono ignorati;
  - **controlli, prima di toccare l'archivio**: il database viene scritto in un file temporaneo e aperto in sola lettura; deve superare `PRAGMA integrity_check`, avere la tabella `songs` con le colonne `id`, `title`, `artist`, `instrument` e `tab`, e non avere migrazioni sconosciute a questa versione dell'app (un backup fatto con una versione più recente viene rifiutato; le migrazioni `0001_01_01_…` della vecchia versione in PHP sono ammesse). Se un controllo non va, il messaggio spiega il motivo (`RestoreError`: file non di Tab Manager, ZIP senza `database.sqlite`, ZIP o database danneggiato, database senza brani, versione più recente) e l'archivio non cambia;
  - **ripristino**: 1) copia dell'archivio attuale in `Backup` con etichetta **"prima del ripristino"** (`snapshot()`, es. `2026-12-15 10-22-53 prima del ripristino.sqlite`); 2) chiusura della connessione (`closeDb()` di `db.js`) e copia del file del backup al posto di `database.sqlite`, togliendo gli eventuali file di appoggio di SQLite (`-journal`, `-wal`, `-shm`); 3) migrazioni (`migrate()`), così un backup di una versione precedente viene aggiornato; 4) copia dell'archivio ripristinato in `Backup` con etichetta **"dopo il ripristino"**. Se il passo 2 o 3 non riesce, si rimette la copia del passo 1. I passi 1-4 sono sincroni: nel frattempo il server non risponde ad altre richieste, quindi nessuno usa il database mentre il file cambia. Le due copie contano tra le ultime 30 (`KEEP`);
  - **risposta** in JSON: `{ songs, redirect: "/songs" }` e il messaggio "Backup ripristinato: N brani." per la pagina successiva; oppure `{ error }` con codice 422 (file non valido), 413 (file troppo grande) o 500 (errore imprevisto, scritto nel registro).
- **Ripristino a mano** (spiegato nel `README.md` e nel `LEGGIMI.txt`, per esempio su un computer dove l'app non si apre): chiudere l'app e mettere il `database.sqlite` del backup (o una copia automatica rinominata) in `Documenti\Tab Manager`, al posto di quello esistente. Su un altro computer: prima installare l'app e aprirla una volta.
- **`server/backup.js`**: `backupFolder()` (la cartella `Backup` accanto al database), `snapshot(label)` (copia datata + pulizia delle più vecchie), `backupZip(date)` (contenuto dello ZIP), `zipName(date)`.
- **`server/cli.js`**, i comandi per l'archivio usati dagli script di Windows: `migrate` (migrazioni nuove; su un archivio che non c'è ancora lo crea), `backup [--label=testo]`. Codice di uscita 0 se tutto è andato bene, 1 in caso di errore.
