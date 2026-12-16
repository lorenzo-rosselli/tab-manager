# Tab Manager – Specifiche: server e dati

> Modello dati, migrazioni, brani e strumenti, il server, le rotte e la validazione.
> Fa parte delle specifiche tecniche: l'indice e lo stile sono in `01-panoramica.md`.

---

## 1. Modello dati

### Cosa fa
- Ogni brano ha: **artista originale** (chi ha fatto il brano), **titolo**, **il mio gruppo** (la band con cui lo suona l'utente, facoltativo), **strumento** (Basso, Chitarra, Voce, Voce + Accordi), **accordatura** (con il suo numero di corde; nessuna per voce e voce + accordi), due spunte per **scrivere strumento e gruppo nel foglio**, il **foglio** e le date di creazione e dell'ultimo salvataggio.
- La "Data ultimo aggiornamento" cambia solo quando un salvataggio cambia davvero qualcosa: salvare senza modifiche non sposta il brano in cima all'elenco.
- Le modifiche alla struttura dell'archivio non fanno mai perdere i brani: ogni modifica si esegue una volta sola, tutta o niente.
- **Accordature**, dalla corda più acuta alla più grave (l'ordine delle righe di una tabulatura), con i diesis; sulla chitarra la corda più acuta è in minuscolo ("e" = Mi acuto). La prima di ogni numero di corde è la standard, che è anche quella proposta:
  - basso a 4 corde: Standard `G D A E`, Drop D `G D A D`, Mezzo tono sotto `F# C# G# D#`, Un tono sotto `F C G D`, Drop C `F C G C`;
  - basso a 5 corde: Standard `G D A E B`, Mezzo tono sotto `F# C# G# D# A#`, Drop A `G D A E A`, Con il Do acuto `C G D A E`;
  - basso a 6 corde: Standard `C G D A E B`;
  - chitarra a 6 corde: Standard `e B G D A E`, Drop D `e B G D A D`, Mezzo tono sotto `d# A# F# C# G# D#`, Un tono sotto `d A F C G D`, Drop C `d A F C G C`, Drop C# `d# A# F# C# G# C#`, DADGAD `d A G D A D`, Open G `d B G D G D`, Open D `d A F# D A D`;
  - chitarra a 7 corde: Standard `e B G D A E B`, Drop A `e B G D A E A`.
- La formattazione ammessa nel foglio: font **monospaziati** (`Lucida Console`, `Courier New`, `Consolas`, così le colonne restano allineate), dimensioni 8, 9, 10, 11, 12, 14, 16, 18, 20 pt, allineamento a sinistra, centrato o a destra, qualsiasi colore del testo e sei colori di evidenziatore (giallo, verde, turchese, rosa, rosso, grigio chiaro). Il testo senza formato proprio è Lucida Console 12 pt.

### Come è fatta

**Tabella `songs`**:

| Campo | Tipo (SQLite) | Obbligatorio | Significato |
|---|---|---|---|
| `id` | `integer primary key autoincrement` | sì | — |
| `title` | `varchar` | sì | Titolo |
| `artist` | `varchar` | sì | Artista originale |
| `band` | `varchar`, può essere vuoto | no | Il mio gruppo |
| `instrument` | `varchar` (al massimo 10 caratteri): `bass` / `guitar` / `voice` / `chords` | sì | Strumento |
| `show_instrument` | `tinyint(1)`, predefinito `0` | sì | Strumento nella seconda riga del foglio |
| `show_band` | `tinyint(1)`, predefinito `0` | sì | Gruppo nella seconda riga del foglio |
| `tab` | `text` | sì | Il foglio, documento JSON di Tiptap (vedi `05-foglio-ed-editor.md`, §1) |
| `created_at` / `updated_at` | `datetime` | auto | In **UTC**, forma `AAAA-MM-GG HH:MM:SS`; nelle pagine in ora locale |
| `strings` | `integer`, può essere vuoto | no | Numero di corde (quello dell'accordatura) |
| `tuning` | `varchar`, può essere vuoto | no | Accordatura: chiave di `server/instrument.js` (`4-standard`, `6-drop-d`…) |

**Migrazioni** (`server/db.js`): ognuna ha un nome ed è eseguita una volta sola dentro una transazione; la tabella `migrations` (`id`, `migration`, `batch`) ricorda quelle eseguite. Le eseguono `node server/cli.js migrate` (installazione e aggiornamenti) e l'avvio del server. Si aggiungono sempre **in fondo all'elenco**, mai cambiando quelle esistenti:
1. `2026_11_24_182440_create_songs_table`: crea la tabella `songs` (senza `strings`);
2. `2026_11_25_150000_add_strings_to_songs_table`: aggiunge `strings` (se manca);
3. `2026_11_26_150000_keep_existing_songs_at_10pt`: scrive `"10pt"` sul testo dei brani salvati quando il predefinito era 10 pt (testo senza dimensione propria e righe vuote senza formato), così restano identici ora che il predefinito è 12 pt; cambia solo `tab`, non `updated_at`;
4. `2026_12_13_000000_drop_unused_tables`: toglie le tabelle di servizio della vecchia versione in PHP (`users`, `password_reset_tokens`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`; nessuna contiene brani) e le loro righe in `migrations`;
5. `2026_12_16_000000_add_tuning_to_songs_table`: aggiunge `tuning` (se manca) e la scrive ai brani di basso e chitarra con il numero di corde: l'accordatura standard di quel numero (`strings || '-standard'`), quella che il foglio usava, così per loro non cambia niente; non cambia `updated_at`.

La connessione (`db()`) si apre la prima volta che serve, con `PRAGMA foreign_keys = ON` e `busy_timeout = 5000`; `transaction(fn)` esegue più operazioni insieme; `timestamp()` dà l'ora attuale in UTC. `closeDb()` la chiude (ripristino del backup). La tabella `sqlite_sequence` la gestisce SQLite.

**Brani** (`server/songs.js`): un brano letto è un oggetto con `id`, `artist`, `title`, `band`, `instrument`, `strings` (numero o null), `tuning` (chiave o null), `show_instrument` e `show_band` (vero/falso), `tab` (già decodificato; null se illeggibile), `created_at`, `updated_at`. Funzioni: `findSong(id)` (null se l'id non è un numero o il brano non c'è), `listSongs({ search, sorts })` (vedi §2), `allSongs()` (per artista e titolo, per il backup), `createSong(data)` (restituisce l'id), `updateSong(song, data)` (cambia `updated_at` solo se è cambiato qualcosa), `deleteSong(id)`. Per i brani selezionati nella Libreria (§2): `findSongs(ids)` (nell'ordine degli id, cioè di selezione; id doppi, non numerici o inesistenti ignorati), `deleteSongs(ids)` (un'istruzione sola: o tutti o nessuno; restituisce quanti ne ha eliminati), `songIds()` (gli id di tutti i brani). Gli id passano come un solo parametro JSON (`IN (SELECT value FROM json_each(?))`), senza limite al loro numero. Tutte le query usano parametri (`?`). Costanti usate dal form, dalla lettura del foglio e dal file .docx: `FONTS`, `FONT_SIZES`, `ALIGNMENTS` (`left` / `center` / `right` con le etichette "Allinea a sinistra", "Centra", "Allinea a destra"), `TEXT_COLORS` (la tavolozza della barra: rosso scuro, rosso, arancione, verde, azzurro, blu, blu scuro, viola, grigio; senza colore = "Automatico"), `HIGHLIGHTS` (colore → [nome, nome nel formato .docx: `yellow`, `green`, `cyan`, `magenta`, `red`, `lightGray`], perché il .docx ammette solo una tavolozza fissa), `DEFAULT_FONT`, `DEFAULT_FONT_SIZE` (12), `SORTABLE` (§2).

**Foglio lato server** (`server/tab-document.js`):
- `emptyDocument()`: un paragrafo vuoto;
- `paragraphs(doc)`: restituisce solo ciò che l'app conosce, già controllato (paragrafi con allineamento, `pageBreakBefore`, `font` e `size` della riga vuota, e pezzi di testo con grassetto, corsivo, sottolineato, font, dimensione, colore ed evidenziatore); elementi, font, dimensioni e colori non ammessi vengono ignorati; il nero vale come "automatico". Due interruzioni di pagina di fila danno una pagina vuota; un'interruzione in fondo al foglio si ignora;
- `hexColor(value)`: `#RGB`, `#RRGGBB` o `rgb(r, g, b)` → `#RRGGBB` maiuscolo, altrimenti null (anche per un colore trasparente);
- `hasText(doc)`: vero se c'è almeno un carattere che non sia uno spazio;
- `toHtml(doc)`: HTML per l'anteprima e la stampa, con l'escaping di tutto il testo e solo valori ammessi negli stili. Prima di un paragrafo con `pageBreakBefore` scrive `<div class="tab-page-break" data-page-break>`; un paragrafo vuoto diventa `<p><br></p>` con il suo font e la sua dimensione.

**Strumenti** (`server/instrument.js`): `INSTRUMENTS` (Basso `bass`, Chitarra `guitar`, Voce `voice`, Voce + Accordi `chords`), ognuno con `value`, `label` e `tunings`: l'elenco delle accordature nell'ordine del menu, ognuna con `key` (`"4-drop-d"`: numero di corde e nome, unica per strumento), `strings`, `name` e `notes` (`['G', 'D', 'A', 'D']`). Funzioni: `findInstrument`, `instrumentLabel`, `findTuning(strumento, chiave)` (null se non è di quello strumento), `defaultTuning` (la prima: basso 4 corde standard, chitarra 6 corde standard, voce null), `tuningGroups` (le accordature raggruppate per numero di corde, con l'intestazione "4 corde"), `tuningLabel` (voce del menu sotto il suo gruppo: "Drop D (G D A D)") e `tuningDescription` (accanto allo strumento nel foglio: "4 corde, Drop D: G D A D"). È l'unico punto in cui sono elencati strumenti e accordature: menu del form, validazione, ricerca ed elenco li leggono da qui.

---

## 2. Il server e le rotte

### Cosa fa
- Il server ascolta **solo su 127.0.0.1**: sulla porta 8765 per l'app, sulla 8000 in sviluppo.
- **Libreria**: elenco dei brani con **ricerca** (nell'artista, nel titolo, nel gruppo e nel nome dello strumento: "basso", "chit" o "accordi" trovano i brani giusti, "voce" trova voce e voce + accordi; maiuscole e minuscole non contano per le lettere senza accento; `%`, `_` e `\` sono caratteri come gli altri) e **ordinamento su più colonne** (artista, titolo, gruppo, strumento, data; crescente o decrescente). Senza ordinamento, anche durante una ricerca, in cima c'è il brano modificato più di recente.
- Salvando si va all'anteprima con "Brano salvato." / "Modifiche salvate."; eliminando si torna all'elenco con "Brano eliminato." (più brani selezionati: "3 brani eliminati.", con la stessa ricerca e lo stesso ordinamento); con un errore di validazione si torna al form con i campi inviati e gli errori.
- Download del .pdf e del .docx (nome del file anche con lettere accentate), pagina di stampa, backup ZIP e ripristino. Per i brani selezionati nella Libreria: un solo .pdf, uno ZIP di .docx e una sola stampa con tutti i brani, nell'ordine di selezione (con un solo brano i suoi file); se nessuno dei brani esiste più, "Pagina non trovata".
- Un brano o un indirizzo che non esistono danno la pagina **"Pagina non trovata"** (404) con il pulsante "Torna alla Libreria"; un errore imprevisto la pagina **"Si è verificato un errore"** (500; JSON per `/updates/...` e `/backup/restore`) e una riga nel registro `storage/logs/tab-manager.log`.
- **Protezione dalle pagine esterne**: salvare, eliminare, ripristinare un backup o avviare un aggiornamento è possibile solo da una pagina dell'app; da un altro sito la risposta è "Richiesta non permessa" (403).
- Un errore imprevisto non spegne il server; se la porta è occupata il server scrive l'errore e si chiude.

### Come è fatta

| Metodo | URL | Descrizione |
|---|---|---|
| GET | `/` | Redirect a `/songs` |
| GET | `/songs` | Libreria, con ricerca (`?q=`) e ordinamento (`?sort=`) |
| GET | `/songs/create` | Form nuovo brano |
| POST | `/songs` | Salva nuovo brano |
| GET | `/songs/:id` | Anteprima del foglio |
| GET | `/songs/:id/edit` | Form modifica |
| PUT | `/songs/:id` | Aggiorna brano |
| DELETE | `/songs/:id` | Elimina brano |
| GET | `/songs/:id/pdf` | Scarica il .pdf |
| GET | `/songs/:id/docx` | Scarica il .docx |
| GET | `/songs/:id/print` | Pagina di stampa (pulsante "Stampa" e file .pdf) |
| GET | `/songs/:id/stand` | Modalità leggio (vedi `04-pagine.md`, §2) |
| GET | `/selection/print` | Pagina di stampa dei brani selezionati (`?ids=3,1,2`, in quell'ordine) |
| GET | `/selection/pdf` | Un solo .pdf dei brani selezionati |
| GET | `/selection/docx` | ZIP dei .docx dei brani selezionati |
| DELETE | `/selection` | Elimina i brani selezionati (campi `ids` e `back`) |
| GET | `/backup` | Scarica lo ZIP di backup |
| POST | `/backup/restore` | Ripristina un backup (file nel corpo; risposta JSON) |
| GET | `/theme/sync` | Ricopia il tema del cookie nel file della finestrella di avvio (204) |
| GET | `/updates/check` | Cerca una Release più nuova (JSON; 502 se GitHub non risponde) |
| POST | `/updates/install` | Chiede di installare l'ultima Release (JSON) |
| GET | `/updates/refresh` | Controllo in background per il pulsante (JSON) |
| GET | `/updates/notes` | Tutte le Release con le note, per "Info aggiornamenti" (JSON) |

- **`server/server.js`**: esegue le migrazioni nuove, poi ascolta sulla porta di `--port` o di `PORT`, altrimenti 8000; `uncaughtException` e `unhandledRejection` finiscono nel registro. **`server/config.js`**: cartella dell'app, `.env` (letto con `process.loadEnvFile`, non sovrascrive le variabili già impostate), percorso dell'archivio, porta.
- **`server/app.js`** (Express 5, `x-powered-by` ed ETag spenti): file statici di `public` e `public/build` (cache di un anno, `immutable`); cookie letti da una piccola funzione (`req.cookies`); campi dei form con `express.urlencoded` fino a 20 MB (il foglio viaggia come testo JSON); campo nascosto **`_method`** (`PUT` / `DELETE`), perché i form HTML inviano solo GET e POST; protezione dalle pagine esterne: POST, PUT e DELETE accettati solo con `Origin` uguale a `http://` + `Host` oppure, senza `Origin`, con `Sec-Fetch-Site` assente, `same-origin` o `none` (così non servono token nei form).
- **Ogni pagina** (`sendPage` in `server/routes.js`) passa da `layout()` con le note dell'ultimo aggiornamento (`pullNotes()`, una volta sola), il titolo della finestra (`windowTitle()`), lo stato del pulsante "Aggiornamento disponibile" (`status()`, solo dal file salvato) e la copia del tema (`syncTheme()`).
- **Messaggi per la pagina successiva** (`server/flash.js`): dopo un salvataggio o un'eliminazione il server fa un redirect 302; il messaggio resta nella memoria del server, legato al cookie `tab_flash` (codice casuale, `HttpOnly`, `SameSite=Lax`), vale una volta sola e scade dopo 5 minuti. Lo leggono solo le pagine (Libreria, anteprima, form). Dopo un errore di validazione il redirect riporta a `/songs/create` o `/songs/:id/edit`, che mostrano i campi inviati e gli errori.
- **Ricerca** `?q=` (senza spazi all'inizio e alla fine): `LIKE` su artista, titolo e gruppo, con `%`, `_` e `\` preceduti da `\` (`LIKE ? ESCAPE '\'`); per lo strumento si cercano le etichette che contengono il testo e si aggiunge `"instrument" IN (...)`.
- **Ordinamento** `?sort=artist,-title`: colonne separate da virgole nell'ordine di priorità, `-` per il decrescente. Chiavi ammesse (`SORTABLE`, che fa da lista bianca): `artist`, `title`, `band`, `instrument`, `date` (→ `updated_at`). Senza `sort`: `updated_at` decrescente, che non compare tra gli ordinamenti scelti. In SQLite i valori vuoti vengono prima in ordine crescente. Funzioni: `parseSorts()` (chiavi sconosciute o ripetute ignorate), `sortParam()`, `sortColumns()` (per ogni intestazione: etichetta, stato, posizione e link del clic successivo); gli indirizzi li costruisce `indexUrl()` (`server/views/songs.js`), che tiene solo i parametri non vuoti.
- **Download**: `.pdf` con `generatePdf()` e `pdfFilename()`, `Content-Type: application/pdf` (se Edge non c'è o non riesce, pagina di errore); `.docx` con `generateDocx()` e `docxFilename()`, `Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document`; entrambi con `Content-Disposition: attachment` (vedi `06-export-e-backup.md`, §1). **Stampa**: `printPage(songs, title)` senza la struttura comune (non legge i messaggi né le note). **Brani selezionati** (`withSelection` in `server/routes.js`): `?ids=` separati da virgole, nell'ordine di selezione, letti con `findSongs()`; nessun brano → 404. `/selection/print` ha il titolo "Artista - Titolo" con un brano, altrimenti "Tab Manager brani AAAA-MM-GG HH-MM"; `/selection/pdf` fa stampare a Edge `/selection/print` con gli stessi brani; `/selection/docx` con più brani risponde con `selectionZip()` (`server/selection.js`, vedi `06-export-e-backup.md`, §1). `DELETE /selection` usa `deleteSongs()` e torna all'indirizzo del campo `back` (la Libreria con ricerca e ordinamento; se non è `/songs…`, a `/songs`); senza brani eliminati nessun messaggio. **Backup**: `backupZip()` e `zipName()`, `Content-Type: application/zip` (vedi `06-export-e-backup.md`, §2).
- **Aggiornamenti** (`server/update-checker.js`, vedi `02-installazione-e-aggiornamenti.md`, §4): `/updates/check` risponde con `check()` (`current`, `latest`, `tag`, `available`, `development`); `/updates/install` lo ripete e, se c'è un aggiornamento e non è il computer di sviluppo, chiama `requestInstall()` (altrimenti 403 o 409); `/updates/refresh` risponde sempre con `background()` (`show`, `version`, `refreshIn`); `/updates/notes` con `releases()`: usa l'elenco salvato se ha meno di 3 minuti, altrimenti lo riscarica (massimo 10 secondi); senza Internet usa l'ultima copia e lo segnala (`offline`); 502 se non c'è nessuna copia. Ogni Release ha `version`, `date` (`gg/mm/aaaa`, ora locale), `notes` (HTML con `notesToHtml()`) e `installed`. `server/app-version.js` ha anche `isDevelopment()` (cartella con `.git`).

---

## 3. Validazione

### Cosa fa

| Campo | Regole |
|---|---|
| Artista originale, titolo | obbligatori, testo, al massimo 255 caratteri |
| Il mio gruppo | facoltativo, testo, al massimo 255 caratteri |
| Strumento | obbligatorio, uno dei quattro strumenti |
| Accordatura | facoltativa, solo quelle dello strumento scelto; con voce, voce + accordi o uno strumento non valido, nessuna |
| Mostra strumento, mostra gruppo | obbligatori, sì o no |
| Tabulatura | obbligatoria: un foglio valido con almeno un carattere che non sia uno spazio |

- Gli spazi all'inizio e alla fine dei testi si tolgono; un testo vuoto vale come non compilato. I caratteri si contano come lettere (anche quelle accentate valgono uno).
- Per ogni campo si mostra il **primo** errore, sotto il campo (per tabulatura, mostra gruppo e mostra strumento sotto il foglio).
- Se l'accordatura non arriva, vale quella proposta per lo strumento (basso 4 corde standard, chitarra 6 corde standard); con voce e voce + accordi resta vuota, anche in modifica. Il numero di corde è sempre quello dell'accordatura.
- Messaggi in italiano, con il nome del campo come lo vede l'utente (artista originale, titolo, il mio gruppo, strumento, accordatura, mostra strumento, mostra gruppo, tabulatura): "Il campo :attribute è obbligatorio.", "Il campo :attribute deve essere un testo.", "Il valore scelto per :attribute non è valido.", "Il campo :attribute deve essere sì o no.", "Il contenuto di :attribute non è valido." (JSON non valido), "Il campo :attribute non può superare :max caratteri.".

### Come è fatta
- `server/validation.js`, usata per un brano nuovo e per una modifica.
- `cleanInput`: con un nome ripetuto (campo nascosto `0` + spunta `1`) vale l'ultimo; testi senza spazi all'inizio e alla fine; testo vuoto → null. È anche ciò che il form mostra di nuovo se la validazione non riesce.
- `validateSong`: regole della tabella; `instrument` tra i valori di `INSTRUMENTS`; spunte con `0`, `1`, `true`, `false`; `tab` JSON valido e con `hasText`. Dati pronti per l'archivio solo senza errori: `tab` decodificato, spunte vero/falso, `tuning` (la chiave scelta, o quella di `defaultTuning()` se non è arrivata: con voce e voce + accordi il menu è disattivato e il browser non la invia, quindi diventa null) e `strings` dall'accordatura.
