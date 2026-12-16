# Tab Manager – Specifiche: panoramica

> Le specifiche descrivono l'applicazione com'è: bastano per ricrearla da zero. Questo è il primo file da leggere all'inizio di una nuova sessione di lavoro.

---

## Indice e stile delle specifiche

Le specifiche sono divise in sei file nella cartella `docs/`, uno per ogni parte dell'app:

| File | Contenuto |
|---|---|
| `01-panoramica.md` | Descrizione del programma, stack tecnologico, creazione del progetto, istruzioni per l'assistente |
| `02-installazione-e-aggiornamenti.md` | Ambiente di sviluppo, avvio come app desktop, installazione, aggiornamento automatico, disinstallazione, parti comuni degli script, file esclusi dagli ZIP |
| `03-server-e-dati.md` | Modello dati e migrazioni, brani e strumenti, il server e le rotte, la validazione |
| `04-pagine.md` | Aspetto generale (temi, intestazione, menu Opzioni), pagine e finestre, icone, CSS |
| `05-foglio-ed-editor.md` | Il formato del foglio (`tab`), il form del brano, l'editor del foglio e come è diviso il suo codice |
| `06-export-e-backup.md` | File .docx e .pdf, archivio dei brani, copie automatiche, backup e ripristino |

**Come sono scritte.** Ogni file è diviso in capitoli numerati (§1, §2…), che i test citano; i capitoli lunghi sono divisi in sotto-parti. Ogni parte (il capitolo o la sotto-parte) ha due blocchi:

- **Cosa fa**: il comportamento, cioè quello che l'utente vede e le garanzie dell'app, in punti brevi. Cambia solo quando cambia il comportamento.
- **Come è fatta**: note tecniche corte per ritrovare e ricostruire il codice: file, funzioni, valori che contano e il perché delle scelte meno ovvie. Il passo-passo del codice non sta qui ma nel commento in cima a ogni file.

Fa eccezione il §4 di questo file, che contiene regole di lavoro e non descrive l'app.

---

## 1. Descrizione del programma

### Cosa fa
- **Tab Manager** è una piccola applicazione per **scrivere, archiviare, stampare ed esportare in .pdf e .docx tabulature per basso e chitarra** e parti per voce (anche con gli accordi).
- L'app **non cerca e non genera** le tabulature: l'utente le scrive o le incolla su un **foglio** che è già il documento finale (stessa pagina, stessa formattazione del file .docx). L'app lo archivia, lo stampa e lo esporta.
- **Obiettivi**:
  - snella e leggerissima: poche pagine, nessun framework JavaScript nelle pagine, nessun servizio esterno;
  - si apre in fretta: la finestra compare in pochi secondi, ogni pagina risponde in pochi millisecondi;
  - un solo utente, sul proprio computer, senza login;
  - si apre come un programma: collegamento sul desktop con la sua icona e finestra dedicata;
  - **non perde mai i brani**: archivio fuori dalla cartella dell'app, copie automatiche prima di ogni aggiornamento e della disinstallazione, backup da scaricare e ripristino.
- **Fuori dallo scopo**: scaricare tabulature da siti esterni (problemi legali e di diritto d'autore), generare note con l'intelligenza artificiale, trascrivere dall'audio, gestire più utenti.

### Come è fatta
- Un solo programma, **Node.js**, fa da server web (solo su `127.0.0.1`) e da archivio (SQLite incluso in Node).
- Le pagine sono HTML scritto dal server; nel browser c'è solo un editor di testo per il foglio e poco altro JavaScript.
- La "finestra del programma" è **Microsoft Edge in modalità app**, aperta da uno script di Windows; lo stesso Edge crea i file .pdf.

---

## 2. Stack tecnologico

### Cosa fa
- Un solo programma installato (Node.js), più Microsoft Edge, già presente in Windows: niente database, servizi o programmi compilati da installare.
- All'avvio il server carica solo Express e SQLite: le altre librerie si caricano la prima volta che servono (primo .docx, primo backup, prime note da mostrare), così risponde in una frazione di secondo.

### Come è fatta

| Parte | Tecnologia | Note |
|---|---|---|
| Server | **Node.js** (≥ 22.13) con **Express 5** | JavaScript (moduli ES), senza compilazione per il server |
| Pagine | Funzioni JavaScript che restituiscono HTML (`server/views`) + **Tailwind CSS 4** (via Vite) | Template tag `html\`…\`` di `server/html.js`, che fa l'escaping di tutto ciò che si inserisce |
| Editor del foglio | **Tiptap 3** (`@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-text-style`, `@tiptap/extension-text-align`, `@tiptap/extension-highlight`; MIT) | Caricato solo nelle pagine del form (`resources/js/tab-editor.js` e la cartella `resources/js/tab-editor/`) |
| JavaScript nelle pagine | Nessun'altra libreria | `resources/js/tab-pages.js` (pagine A4 di form, anteprima e leggio), `resources/js/library.js` (spunte e barra della selezione nella Libreria), `resources/js/music-stand.js` (modalità leggio) e `resources/js/app.js` (tema, menu Opzioni, finestre degli aggiornamenti e del ripristino, stampa, menu "Scarica / esporta", Esc nell'anteprima). Ordinamento, riga cliccabile e conferme funzionano senza JavaScript |
| Database | **SQLite**, modulo `node:sqlite` di Node | File unico `Documenti\Tab Manager\database.sqlite` (vedi `06-export-e-backup.md`, §2) |
| Export .docx | **docx** (MIT) | Documento creato in memoria |
| Export .pdf | **Microsoft Edge** senza finestra (`--headless --print-to-pdf`) | Nessuna libreria (vedi `06-export-e-backup.md`, §1) |
| ZIP di backup | **fflate** (MIT) | Già usata dalla libreria `docx` |
| Note delle Release | **markdown-it** (MIT) | Markdown → HTML sicuro |
| Compilazione | **Vite 8** con `@tailwindcss/vite`; **concurrently** per `npm run dev` | Solo per lo sviluppo e per `npm run build` |
| Test (solo sviluppo) | `node:test` per il server; **Playwright** (Apache 2.0) con Edge per l'interfaccia; **Pester** (5 o successivo) per gli script di Windows | Cartella `tests/`, esclusa dagli ZIP di GitHub; tutti con `npm test` dalla cartella `tests`, anche su **GitHub Actions** (Windows) per le pull request da `develop` verso `main`; Playwright (in `tests/package.json`) e Pester non entrano nelle librerie dell'app |
| App desktop | **Microsoft Edge** in modalità app + script **PowerShell** | Vedi `02-installazione-e-aggiornamenti.md`, §2 |

**Collegamento con Vite** (`vite.config.js`, `server/vite.js`):
- `npm run build` compila `resources/css/app.css`, `resources/js/app.js`, `resources/js/tab-editor.js`, `resources/js/tab-pages.js`, `resources/js/library.js` e `resources/js/music-stand.js` in `public/build/assets` (nomi con un codice che cambia a ogni compilazione) e scrive `public/build/manifest.json`.
- `vite(entries)` scrive nelle pagine i tag `<link rel="stylesheet">`, `<link rel="modulepreload">` e `<script type="module">` leggendo il manifest (riletto solo se cambia). I file di `/build` si servono con cache di un anno (`immutable`).
- `npm run dev`: il server di Vite su `http://127.0.0.1:5173` (porta fissa, `cors`); un plugin scrive il suo indirizzo in `public/hot` quando parte e lo toglie quando si chiude. Finché `public/hot` esiste, le pagine caricano `@vite/client` e i sorgenti da lì.
- Tailwind cerca le classi anche in `server/` (`@source '../../server'` in `app.css`).

**Escluso volutamente**: React, Vue e altri framework nelle pagine, motori di template, ORM, librerie per cookie o sessioni, MySQL/PostgreSQL, pacchetti di icone o di traduzioni, programmi compilati (Electron e simili: non firmati, Smart App Control li bloccherebbe).

---

## 3. Creazione del progetto

### Cosa fa
- Il progetto è un pacchetto npm privato con tre comandi: `npm run dev` (sviluppo), `npm run build` (compila l'interfaccia), `npm start` (solo il server).
- Durante l'installazione delle librerie nessuna libreria esegue programmi.

### Come è fatta
- `package.json`: `"type": "module"`, `"private": true`, `"engines": { "node": ">=22.13.0" }`;
- librerie dell'app: `express docx fflate markdown-it @tiptap/core @tiptap/pm @tiptap/starter-kit @tiptap/extension-text-style @tiptap/extension-text-align @tiptap/extension-highlight`; strumenti di sviluppo: `vite @tailwindcss/vite tailwindcss concurrently`;
- comandi: `build` = `vite build`; `dev` = `concurrently -k -n vite,server -c yellow,cyan "vite" "node --watch --disable-warning=ExperimentalWarning server/server.js"`; `start` = `node --disable-warning=ExperimentalWarning server/server.js`;
- `.npmrc`: `ignore-scripts=true` e `audit=true`;
- versioni: Express 5.3, docx 9.16, fflate 0.8, markdown-it 15, Tiptap 3.x, Vite 8, Tailwind CSS 4;
- `.env.example`: solo commenti (l'installazione aggiunge `DB_DATABASE`, vedi `02-installazione-e-aggiornamenti.md`, §3).

---

## 4. Istruzioni per l'assistente

Quando ricevi queste specifiche:
- Considera l'ambiente descritto in `02-installazione-e-aggiornamenti.md`, §1 (Windows, PowerShell 5.1, Smart App Control, percorso con spazi).
- Lavora **per gradi**, spiegando cosa fa ogni file e ogni comando.
- Rispondi in **italiano**.
- Mantieni l'app **semplice**: non aggiungere librerie o funzioni non previste senza chiedere.
- **Non gestire commit e push su git**: li fa l'utente quando lo ritiene opportuno.
- Se una decisione modifica quanto scritto qui, **aggiorna il file delle specifiche che ne parla** (sia nel Project sia nella cartella `docs/`), correggendo direttamente il punto interessato: le specifiche descrivono sempre l'app com'è, come se fosse stata progettata così fin dall'inizio, senza la storia delle modifiche. Rispetta lo stile descritto in cima a questo file: comportamento in "Cosa fa", note tecniche corte in "Come è fatta".
- Il `README.md` è la guida iniziale per chi usa l'app (requisiti, installazione, primi passi, brani e backup, aggiornamento, disinstallazione, problemi frequenti), senza entrare troppo nei particolari. Va aggiornato solo se cambia qualcosa negli argomenti che tratta; per le nuove funzionalità si valuta di volta in volta.
- Il database contiene i brani veri dell'utente: le modifiche all'archivio si fanno con una **migrazione nuova** in fondo all'elenco di `server/db.js` (mai cambiando quelle esistenti, mai ricreando l'archivio da zero).
- Gli script `.ps1` vanno salvati in UTF-8 con BOM e con a capo CRLF.
- Negli script di Windows: le costanti e le funzioni usate da più script stanno in `windows/common.ps1`; le parti che non dipendono da Windows stanno in Node, come comandi di `server/cli.js`, dove i test del server le provano (vedi `02-installazione-e-aggiornamenti.md`, §6).
- I **test** (cartella `tests/`, vedi `tests/README.md`) sono scritti a partire da queste specifiche, non dal codice: il nome di ogni test cita il file e il capitolo della specifica che verifica (per esempio `03 §2`). Quando cambia un comportamento si aggiornano insieme la specifica e il test che lo riguarda. Se un test non passa, si chiede all'utente se correggere il codice o la specifica. Tutti i test si lanciano con un solo comando, `npm test` dalla cartella `tests`.
- Prima di una Release si fanno le prove a mano di `tests/PROVE-MANUALI.md`.
