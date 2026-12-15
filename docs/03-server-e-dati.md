# Tab Manager – Specifiche: server e dati

> Modello dati, migrazioni, brani e strumenti, il server, le rotte e la validazione.
> Fa parte delle specifiche tecniche: l'indice dei file è in `01-panoramica.md`.

---

## 1. Modello dati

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
| `tab` | `text` | sì | Il **foglio**: documento formattato in formato JSON di Tiptap (vedi `05-foglio-ed-editor.md`, "Il foglio (`tab`)") |
| `created_at` / `updated_at` | `datetime` | auto | Data di creazione (non mostrata) e dell'ultimo salvataggio che ha cambiato qualcosa (colonna "Data ultimo aggiornamento" dell'elenco). Salvate in **UTC** nella forma `AAAA-MM-GG HH:MM:SS`; nelle pagine si mostrano in ora locale |
| `strings` | `integer`, può essere vuoto | no | Numero di corde: 4 o 5 per il basso, 6 per la chitarra; vuoto per la voce e per voce + accordi |

### Migrazioni (`server/db.js`)
Ogni modifica alla struttura o ai dati dell'archivio è una **migrazione** con un nome, eseguita una volta sola dentro una transazione. La tabella `migrations` (`id`, `migration`, `batch`) ricorda quelle già eseguite e il "giro" (`batch`) in cui lo sono state. `node server/cli.js migrate` (lanciato dall'installazione e da ogni aggiornamento) e l'avvio del server eseguono solo quelle nuove: i brani già salvati restano. Le modifiche all'archivio si fanno sempre **aggiungendo una migrazione nuova in fondo all'elenco**, mai cambiando quelle esistenti. Elenco:
1. `2026_11_24_182440_create_songs_table`: crea la tabella `songs` (senza `strings`);
2. `2026_11_25_150000_add_strings_to_songs_table`: aggiunge la colonna `strings` (in fondo, se manca);
3. `2026_11_26_150000_keep_existing_songs_at_10pt`: scrive `"10pt"` sul testo dei brani salvati quando la dimensione predefinita era 10 pt (testo senza dimensione propria e righe vuote senza formato), così restano identici ora che il predefinito è 12 pt. Aggiorna solo la colonna `tab`: `updated_at` non cambia;
4. `2026_12_13_000000_drop_unused_tables`: toglie le tabelle di servizio che l'app non usa (`users`, `password_reset_tokens`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`; nessuna contiene brani) e le loro righe in `migrations`.

La connessione (`db()`) si apre la prima volta che serve, con `PRAGMA foreign_keys = ON` e `busy_timeout = 5000`; `transaction(fn)` esegue più operazioni insieme (o tutte o nessuna); `timestamp()` dà l'ora attuale in UTC nel formato delle colonne.

### Brani (`server/songs.js`)
- Un brano letto dall'archivio è un oggetto con `id`, `artist`, `title`, `band`, `instrument`, `strings` (numero o null), `show_instrument` e `show_band` (vero/falso), `tab` (il foglio già decodificato dal JSON; null se illeggibile), `created_at` e `updated_at`.
- Funzioni: `findSong(id)` (null se l'id non è un numero o il brano non c'è), `listSongs({ search, sorts })` (vedi "Libreria, brani e download"), `allSongs()` (per artista e titolo, per il backup), `createSong(data)` (restituisce il nuovo id), `updateSong(song, data)` (cambia `updated_at` **solo se è cambiato qualcosa**, così un salvataggio senza modifiche non sposta il brano in cima all'elenco), `deleteSong(id)`. Tutte le query usano parametri (`?`), mai testo inserito a mano.
- Costanti, usate dal form, dalla lettura del foglio e dal file .docx:
  - `FONTS`: `Lucida Console`, `Courier New`, `Consolas` (solo font **monospaziati**, così le colonne della tabulatura restano allineate);
  - `FONT_SIZES`: 8, 9, 10, 11, 12, 14, 16, 18, 20;
  - `ALIGNMENTS`: `left` => "Allinea a sinistra", `center` => "Centra", `right` => "Allinea a destra";
  - `TEXT_COLORS`: la tavolozza del colore del testo nella barra, con i colori standard (rosso scuro, rosso, arancione, verde, azzurro, blu, blu scuro, viola, grigio), valore esadecimale => nome; senza colore il testo è "Automatico" (nero). Il testo incollato può avere anche altri colori: il foglio ammette qualsiasi colore `#RRGGBB`;
  - `HIGHLIGHTS`: i colori dell'evidenziatore (giallo, verde, turchese, rosa, rosso, grigio chiaro), valore esadecimale => [nome, nome dell'evidenziatore nel formato .docx: `yellow`, `green`, `cyan`, `magenta`, `red`, `lightGray`]. Il formato .docx ammette solo una tavolozza fissa di evidenziatori, quindi si usano quelli;
  - `DEFAULT_FONT` = `Lucida Console`, `DEFAULT_FONT_SIZE` = 12;
  - `SORTABLE`: le colonne ordinabili dell'elenco (vedi "Libreria, brani e download").

### Foglio lato server (`server/tab-document.js`)
- `emptyDocument()`: documento vuoto (un paragrafo senza testo);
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

---

## 2. Il server e le rotte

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
| GET | `/songs/:id/pdf` | download | Genera e scarica il .pdf |
| GET | `/songs/:id/docx` | download | Genera e scarica il .docx |
| GET | `/songs/:id/print` | stampa | Pagina di stampa del foglio, aperta dal pulsante "Stampa" |
| GET | `/backup` | backup | Scarica lo ZIP di backup (tutti i brani in .docx + database) |
| POST | `/backup/restore` | – | Ripristina un backup (ZIP o .sqlite nel corpo della richiesta; risposta JSON) |
| GET | `/theme/sync` | tema | Ricopia il tema del cookie nel file della finestrella di avvio (204) |
| GET | `/updates/check` | aggiornamenti | Cerca su GitHub una Release più nuova (JSON) |
| POST | `/updates/install` | aggiornamenti | Chiede di installare l'ultima Release (JSON) |
| GET | `/updates/refresh` | aggiornamenti | Controllo in background per il pulsante "Aggiornamento disponibile" (JSON) |
| GET | `/updates/notes` | aggiornamenti | Tutte le Release con le note, per "Info aggiornamenti" (JSON) |

Un brano inesistente (o un `:id` che non è un numero) e un indirizzo sconosciuto danno la pagina **"Pagina non trovata"** (404) con il pulsante "Torna alla Libreria"; un errore imprevisto la pagina **"Si è verificato un errore"** (500; JSON `{"error": ...}` per le rotte `/updates/...` e per `/backup/restore`) e una riga nel registro `storage/logs/tab-manager.log`.

### Il server (`server/server.js`, `server/app.js`)
- `server.js`: esegue le migrazioni non ancora eseguite (di solito nessuna: le fa già l'installazione), poi ascolta **solo su 127.0.0.1**, sulla porta di `--port` (8765 per l'app, vedi `02-installazione-e-aggiornamenti.md`) o di `PORT`, altrimenti 8000. Un errore imprevisto (`uncaughtException`, `unhandledRejection`) viene scritto nel registro e il server resta acceso: una pagina sbagliata non spegne l'app. Se la porta è occupata scrive l'errore e si chiude.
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
- Salvataggio (`save`, per un brano nuovo e per una modifica): ripulisce e controlla i campi (`cleanInput` e `validateSong`, vedi "Validazione"). Se qualcosa non va, torna al form con i campi davvero inviati e gli errori; altrimenti salva e va all'anteprima con il messaggio "Brano salvato." / "Modifiche salvate.". L'eliminazione torna all'elenco con "Brano eliminato.".
- **Libreria** (`GET /songs`):
  - **ricerca** `?q=testo` (senza spazi all'inizio e alla fine): mostra i brani che contengono il testo nell'artista, nel titolo, nel gruppo o nel nome dello strumento (`LIKE`, che in SQLite non distingue maiuscole e minuscole per le lettere senza accento). `%`, `_` e `\` sono caratteri come gli altri, non hanno un significato speciale: nella ricerca si fanno precedere da `\` (`LIKE ? ESCAPE '\'`), così `%` trova solo i brani che contengono `%`. Lo strumento è salvato come `bass`/`guitar`/`voice`/`chords`: si cercano gli strumenti la cui etichetta ("Basso", "Chitarra", "Voce", "Voce + Accordi") contiene il testo e si aggiunge `"instrument" IN (...)`, così "basso", "chit" o "accordi" trovano i brani giusti ("voce" trova sia la voce sia voce + accordi);
  - **ordinamento multiplo** `?sort=artist,-title`: lista di colonne separate da virgole, nell'ordine di priorità; il `-` davanti indica l'ordine decrescente. Chiavi ammesse (`SORTABLE` in `server/songs.js`, che fa da lista bianca e dà l'ordine delle colonne): `artist`, `title`, `band`, `instrument`, `date` (→ `updated_at`). **Ordine predefinito**: senza `sort` (anche durante una ricerca) l'elenco va per `updated_at` decrescente: in cima il brano modificato più di recente. Non compare nella riga "Ordinato per:" né con le frecce delle intestazioni: è l'ordine normale della tabella, e togliendo tutti gli ordinamenti si torna lì. In SQLite i gruppi vuoti (NULL) vengono prima in ordine crescente;
  - funzioni: `parseSorts()` (testo → `{ colonna: direzione }`, chiavi sconosciute o ripetute ignorate), `sortParam()` (l'inverso), `sortColumns()` (per ogni intestazione: etichetta, stato attuale, posizione e link del clic successivo); gli indirizzi si costruiscono con `indexUrl()` (`server/views/songs.js`), che tiene solo i parametri non vuoti.
- **Download del .pdf** (`GET /songs/:id/pdf`): `generatePdf()` e `pdfFilename()` (vedi `06-export-e-backup.md`), `Content-Type: application/pdf` e `Content-Disposition: attachment`. Se Edge non c'è o non riesce, la pagina "Si è verificato un errore".
- **Download del .docx** (`GET /songs/:id/docx`): `generateDocx()` e `docxFilename()` (vedi `06-export-e-backup.md`), risposta con `Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document` e `Content-Disposition: attachment` (nome del file anche con lettere accentate).
- **Stampa** (`GET /songs/:id/print`): la pagina di `printPage()` (vedi `04-pagine.md`, "Pagine"), senza la struttura comune: non legge i messaggi per la pagina successiva né le note dell'ultimo aggiornamento.
- **Backup** (`GET /backup`): `backupZip()` e `zipName()` (vedi `06-export-e-backup.md`, "Archivio dei brani e copie di sicurezza"), `Content-Type: application/zip`.
- **Tema** (`GET /theme/sync`): `syncTheme()` con il cookie `theme`, risposta 204.

### Aggiornamenti (`server/routes.js` e `server/update-checker.js`)
`/updates/check` risponde con l'esito di `check()` (502 se GitHub non risponde); `/updates/install` lo ripete e, se c'è un aggiornamento e non è il computer di sviluppo, chiama `requestInstall()` con il tag e risponde con la versione (vedi `02-installazione-e-aggiornamenti.md`, "Aggiornamento automatico"); `/updates/refresh` risponde sempre con `background()` (`show`, `version`, `refreshIn` = fra quanti secondi ricontrollare); `/updates/notes` risponde con `releases()` (502 se GitHub non risponde e non c'è nessuna copia salvata).

`releases()` (finestra "Info aggiornamenti"): usa l'elenco salvato (vedi `02-installazione-e-aggiornamenti.md`, "Aggiornamento automatico") se ha meno di 3 minuti, altrimenti lo riscarica (massimo 10 secondi): riaprire la finestra subito dopo è immediato. Se GitHub non risponde usa l'ultima copia, anche più vecchia, e lo segnala (`offline`). Risponde con `offline` e l'elenco: `version`, `date` (`gg/mm/aaaa`, ora locale), `notes` (HTML con `notesToHtml()`, la stessa conversione sicura della finestra "Tab-Manager aggiornato") e `installed` (vero per la versione di `windows/version.txt`). È un file in `storage/app/private`: niente cache nell'archivio dei brani. `server/app-version.js` ha anche `isDevelopment()` (cartella con `.git`), usata dal titolo della finestra e dagli aggiornamenti.

---

## 3. Validazione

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
