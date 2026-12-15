# Tab Manager – Specifiche: panoramica

> Le specifiche descrivono l'applicazione com'è: bastano per ricrearla da zero. Questo è il primo file da leggere all'inizio di una nuova sessione di lavoro.
> L'indice dei file delle specifiche è qui sotto.

---

## Indice delle specifiche

Le specifiche sono divise in sei file nella cartella `docs/`, uno per ogni parte dell'app:

| File | Contenuto |
|---|---|
| `01-panoramica.md` | Descrizione del programma, stack tecnologico, creazione del progetto, istruzioni per l'assistente |
| `02-installazione-e-aggiornamenti.md` | Ambiente di sviluppo, struttura della cartella, avvio come app desktop, installazione, aggiornamento automatico, disinstallazione |
| `03-server-e-dati.md` | Modello dati e migrazioni, brani e strumenti, il server, le rotte, la validazione |
| `04-pagine.md` | Aspetto generale (temi, intestazione, menu Opzioni), pagine e finestre in `server/views`, icone, CSS |
| `05-foglio-ed-editor.md` | Il formato del foglio (`tab`), il form del brano e l'editor del foglio (barra, pagine, righe automatiche, sovrascrittura, selezione a colonna, incolla, tasti) e come è diviso il suo codice |
| `06-export-e-backup.md` | File .docx e .pdf, archivio dei brani, copie automatiche, backup da scaricare e ripristino |

---

## 1. Descrizione del programma

**Tab Manager** è una piccola applicazione web per **scrivere, archiviare, stampare ed esportare in file .pdf e .docx tabulature per basso e chitarra** e parti per voce (anche con gli accordi).

L'app **non cerca e non genera** le tabulature da sola. È l'utente che le scrive o le incolla su un **foglio** che è già il documento .docx finale (stessa pagina, stessa formattazione), e l'app lo archivia, lo stampa e lo esporta in .pdf (pronto da stampare o da condividere) e in .docx (da modificare).

### Obiettivi
- Essere **snella e leggerissima**: poche pagine, nessun framework JavaScript nelle pagine (solo un editor di testo per il foglio, l'impaginazione del foglio in pagine A4 e poche righe per il tema, le finestre degli aggiornamenti, il ripristino del backup, la stampa e il tasto Esc), nessun servizio esterno.
- **Aprirsi in fretta**: un solo programma (Node.js) fa da server e da archivio; la finestra compare in pochi secondi anche dopo l'accensione del PC, e ogni pagina risponde in pochi millisecondi.
- Usare un solo utente, sul proprio computer, senza login.
- Aprirsi come un programma: collegamento sul desktop con la sua icona e finestra dedicata (vedi `02-installazione-e-aggiornamenti.md`, "Avvio come app desktop").
- **Non perdere mai i brani**: archivio fuori dalla cartella dell'app (in Documenti), copie automatiche prima di ogni aggiornamento e della disinstallazione, e backup ZIP scaricabile (vedi `06-export-e-backup.md`, "Archivio dei brani e copie di sicurezza").

### Cosa NON fa (fuori dallo scopo)
- Non scarica le tabulature da siti esterni (niente scraping: ci sono problemi legali e di diritto d'autore).
- Non usa l'intelligenza artificiale per generare le note musicali.
- Non trascrive dall'audio.
- Non gestisce più utenti: niente registrazione né login.

---

## 2. Stack tecnologico

| Parte | Tecnologia | Note |
|---|---|---|
| Server | **Node.js** (≥ 22.13) con **Express 5** | Rotte, pagine, validazione, file da scaricare. JavaScript (moduli ES), senza compilazione per il server |
| Pagine | Funzioni JavaScript che restituiscono HTML (`server/views`) + **Tailwind CSS 4** (via Vite) | HTML generato dal server con il "template tag" `html\`…\`` di `server/html.js`, che fa l'escaping di tutto ciò che si inserisce. Tema chiaro e scuro, con interruttore |
| Editor del foglio | **Tiptap 3** (`@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-text-style`, `@tiptap/extension-text-align`, `@tiptap/extension-highlight`; licenza MIT) | Editor di testo ricco, caricato da Vite solo nelle pagine del form (`resources/js/tab-editor.js`) |
| JavaScript nelle pagine | Nessun'altra libreria | Oltre all'editor (`resources/js/tab-editor.js`, che crea l'editor e collega i pezzi della cartella `resources/js/tab-editor/`: righe automatiche, righe e righe vuote, tasti, sovrascrittura, selezione a colonna, interruzione di pagina, incolla, barra, tabulatura vuota, uscita dal form; vedi `05-foglio-ed-editor.md`): `resources/js/tab-pages.js` per mostrare il foglio su pagine A4 (form e anteprima) e `resources/js/app.js` per l'interruttore del tema, il menu Opzioni, le finestre "Info aggiornamenti", della ricerca degli aggiornamenti e "Ripristina backup", la stampa, la chiusura del menu "Scarica / esporta" dopo la scelta, il tasto Esc nell'anteprima e l'apertura della finestra dopo un aggiornamento. Tutto il resto (ordinamento, riga cliccabile, modale di conferma) funziona senza JavaScript |
| Database | **SQLite**, con il modulo `node:sqlite` incluso in Node | File unico `Documenti\Tab Manager\database.sqlite`, fuori dalla cartella dell'app (vedi `06-export-e-backup.md`, "Archivio dei brani e copie di sicurezza") |
| Export .docx | **docx** (licenza MIT) | Documento .docx creato in memoria |
| Export .pdf | **Microsoft Edge** senza finestra (`--headless --print-to-pdf`) | Nessuna libreria: Edge stampa in PDF la pagina di stampa del brano (vedi `06-export-e-backup.md`) |
| ZIP di backup | **fflate** (licenza MIT) | Già usata dalla libreria `docx` |
| Note delle Release | **markdown-it** (licenza MIT) | Markdown → HTML sicuro |
| Compilazione | **Vite 8** con `@tailwindcss/vite`; **concurrently** per `npm run dev` | Solo per lo sviluppo e per `npm run build` |
| Test (solo sviluppo) | `node:test` di Node per il server; **Playwright** (licenza Apache 2.0) con Microsoft Edge per l'interfaccia | Nella cartella `tests/`, esclusa dagli ZIP di GitHub; Playwright ha un `package.json` suo in `tests/ui` e non entra nelle librerie dell'app (vedi `02-installazione-e-aggiornamenti.md`) |
| App desktop | **Microsoft Edge** in modalità app + script **PowerShell** | Finestra dedicata e collegamento sul desktop (vedi `02-installazione-e-aggiornamenti.md`); nessuna dipendenza in più |

Le librerie `docx`, `fflate` e `markdown-it` si caricano solo la prima volta che servono (primo .docx, primo backup, prime note da mostrare): all'avvio il server carica solo Express e SQLite, e risponde in una frazione di secondo.

### Collegamento con Vite (`vite.config.js` e `server/vite.js`)
- `npm run build` compila i quattro sorgenti (`resources/css/app.css`, `resources/js/app.js`, `resources/js/tab-editor.js`, `resources/js/tab-pages.js`) in `public/build/assets` (i file di `resources/js/tab-editor/` sono importati dall'editor e finiscono nel suo file; nomi con un codice che cambia a ogni compilazione) e scrive `public/build/manifest.json` (base `/build/`).
- `vite(entries)` in `server/vite.js` scrive nelle pagine i tag `<link rel="stylesheet">`, `<link rel="modulepreload">` (moduli importati, es. `tab-pages.js` dall'editor) e `<script type="module">` leggendo il manifest (riletto solo se il file cambia). I file di `/build` si servono con una cache lunga (`immutable`, 1 anno): i nomi cambiano a ogni compilazione.
- `npm run dev`: il server di Vite gira su `http://127.0.0.1:5173` (porta fissa, `cors` attivo, `origin` impostato) e un piccolo plugin di `vite.config.js` scrive il suo indirizzo nel file `public/hot` quando parte e lo toglie quando si chiude. Finché `public/hot` esiste, `vite()` carica `@vite/client` e i sorgenti direttamente da lì.
- Tailwind cerca le classi anche in `server/` (`@source '../../server'` in `app.css`), dove sono scritte le pagine.

### Escluso volutamente
React, Vue, framework JavaScript nelle pagine, motori di template, ORM, librerie per i cookie o le sessioni, MySQL/PostgreSQL, pacchetti di icone o di traduzioni, programmi compilati (Electron e simili).

---

## 3. Creazione del progetto
- `npm init`, con `"type": "module"` (moduli ES), `"private": true` ed `"engines": { "node": ">=22.13.0" }` in `package.json`;
- librerie dell'app: `npm install express docx fflate markdown-it @tiptap/core @tiptap/pm @tiptap/starter-kit @tiptap/extension-text-style @tiptap/extension-text-align @tiptap/extension-highlight`;
- strumenti di sviluppo: `npm install -D vite @tailwindcss/vite tailwindcss concurrently`;
- comandi in `package.json`: `build` (`vite build`), `dev` (`concurrently -k -n vite,server -c yellow,cyan "vite" "node --watch --disable-warning=ExperimentalWarning server/server.js"`), `start` (`node --disable-warning=ExperimentalWarning server/server.js`);
- `.npmrc`: `ignore-scripts=true` (le librerie non eseguono programmi durante l'installazione) e `audit=true`;
- versioni: Express 5.3, docx 9.16, fflate 0.8, markdown-it 15, Tiptap 3.x, Vite 8, Tailwind CSS 4;
- `.env.example`: solo commenti (l'installazione aggiunge `DB_DATABASE`, vedi `02-installazione-e-aggiornamenti.md`).

---

## 4. Istruzioni per l'assistente

Quando ricevi queste specifiche:
- Considera l'ambiente descritto in `02-installazione-e-aggiornamenti.md` (Windows, PowerShell 5.1, Smart App Control, percorso con spazi).
- Lavora **per gradi**, spiegando cosa fa ogni file e ogni comando.
- Rispondi in **italiano**.
- Mantieni l'app **semplice**: non aggiungere librerie o funzioni non previste senza chiedere.
- **Non gestire commit e push su git**: li fa l'utente quando lo ritiene opportuno.
- Se una decisione modifica quanto scritto qui, **aggiorna il file delle specifiche che ne parla** (sia nel Project sia nella cartella `docs/`; l'indice è all'inizio di questo file), correggendo direttamente il punto interessato: le specifiche descrivono sempre l'app com'è, come se fosse stata progettata così fin dall'inizio, senza la storia delle modifiche.
- Il `README.md` è la guida iniziale per chi usa l'app (requisiti, installazione, primi passi, brani e backup, aggiornamento, disinstallazione, problemi frequenti), senza entrare troppo nei particolari. Il README viene aggiornato solo se ci sono cambiamenti relativi agli argomenti che tratta; in caso di nuove funzionalità si valuta di volta in volta se aggiungerle nel README.
- Il database contiene i brani veri dell'utente: le modifiche all'archivio si fanno con una **migrazione nuova** in fondo all'elenco di `server/db.js` (mai cambiando quelle esistenti, mai ricreando l'archivio da zero).
- Gli script `.ps1` vanno salvati in UTF-8 con BOM e con a capo CRLF.
- I **test** (cartella `tests/`, vedi `tests/README.md`) sono scritti a partire da queste specifiche, non dal codice: il nome di ogni test cita il punto della specifica che verifica. Quando cambia un comportamento si aggiornano insieme la specifica e il test che lo riguarda. Se un test non passa, si chiede all'utente se correggere il codice o la specifica.
