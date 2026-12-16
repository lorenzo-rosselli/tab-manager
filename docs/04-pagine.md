# Tab Manager – Specifiche: pagine

> Aspetto generale dell'app, le pagine e le finestre di `server/views`, le icone e il CSS.
> Fa parte delle specifiche tecniche: l'indice e lo stile sono in `01-panoramica.md`.

---

## 1. Aspetto generale

### Temi e colori

**Cosa fa**
- Due temi, **scuro** (predefinito) e **chiaro**, con i grigi di Tailwind: scuro con sfondo `gray-900`, intestazione `gray-950`, tabella e riquadri `gray-800`, bordi `gray-700`, testi bianchi o grigio chiaro, errori `red-400`, messaggio verde scuro; chiaro con sfondo `gray-100`, intestazione e tabella bianchi, bordi `gray-200`/`gray-300`, testi scuri, errori `red-600`, messaggio verde chiaro.
- Il tema si cambia dal menu Opzioni, subito e senza ricaricare la pagina; la scelta resta per un anno. Nessun "lampo" di colore al caricamento. Barre di scorrimento e controlli del browser seguono il tema.
- La finestrella di avvio e di aggiornamento usa lo stesso tema (vedi `02-installazione-e-aggiornamenti.md`, §2).
- I **pannelli** (menu a tendina, finestre e modali: menu Opzioni, menu "Scarica / esporta", tavolozze del foglio, conferme di eliminazione, di Annulla e di Ricarica, finestre degli aggiornamenti, del ripristino e "Info pulsanti") hanno uno sfondo diverso dal resto della pagina: tema chiaro `gray-50`, linee e passaggio del mouse `gray-200`; tema scuro `gray-700`, linee e passaggio del mouse `gray-600`.
- I **campi** (input, select, ricerca) e il **foglio** sono **bianchi** con testo scuro in entrambi i temi.
- I **pulsanti principali** (icona "Nuovo brano", Salva nel form, Sì e OK nella finestra degli aggiornamenti, Ripristina e OK nella finestra "Ripristina backup", "Torna alla Libreria" nelle pagine di errore) sono gialli come il logo in entrambi i temi (`amber-500`, `#F59E0B`; `amber-400` al passaggio del mouse), con testo e icona neri.

**Come è fatta**
- Ogni elemento ha la classe del tema chiaro e quella del tema scuro con il prefisso `dark:`. Il tema scuro è la classe `dark` su `<html>`, dichiarata in `resources/css/app.css` con `@custom-variant dark (&:where(.dark, .dark *));` (non dipende dal sistema operativo); sull'`<html>` c'è anche `scheme-dark` o `scheme-light`.
- La scelta sta nel cookie `theme` (`light` / `dark`, un anno), scritto da `resources/js/app.js`; il layout legge il cookie e scrive già la classe giusta (senza cookie: scuro).
- **Copia per la finestrella** (un programma di Windows che non vede i cookie di Edge): `syncTheme()` (`server/app-theme.js`) ricopia il valore valido del cookie in `storage/app/private/theme.txt`, solo se è cambiato, a ogni pagina e subito dopo ogni clic sull'interruttore (`GET /theme/sync`, 204). La cartella `storage` resta durante gli aggiornamenti.
- Pannelli: classe **`panel`** con le variabili `--color-panel`, `--color-panel-line`, `--color-panel-text` (ridefinite sotto `.dark`) e `--color-panel-hover` (`hover:bg-panel-hover`, etichette dei tasti, icone della guida, fondo delle barre di avanzamento), `border-panel-line` / `divide-panel-line` per le linee. Per cambiare tutti i pannelli basta cambiare queste variabili in `app.css`.
- Il layout carica `vite(['resources/css/app.css', 'resources/js/app.js'])`; il form in più `vite('resources/js/tab-editor.js')`, l'anteprima `vite('resources/js/tab-pages.js')`, la Libreria `vite('resources/js/library.js')`. Nessun font da scaricare: font di sistema.

### Intestazione e menu Opzioni

**Cosa fa**
- L'intestazione ha il logo e il nome dell'app (solo testo, **non sono un link**: per tornare all'elenco si usano i comandi della pagina) e, a destra, in quest'ordine: il pulsante **"Aggiornamento disponibile"**, l'icona **"Nuovo brano"** e il **menu Opzioni**.
- **Nel form** (nuovo brano e modifica, anche dopo un errore di validazione) i tre comandi non ci sono: dall'intestazione non si può uscire perdendo il lavoro, e aggiornare chiuderebbe l'app. Nel form quindi non si cambia nemmeno il tema.
- Il pulsante **"Aggiornamento disponibile"** (icona `arrow-path` con un pallino giallo nell'angolo) c'è solo quando è uscita una versione più nuova di quella installata (sempre sul computer di sviluppo); al clic apre la ricerca degli aggiornamenti, come "Cerca aggiornamenti". Anche l'esito di una ricerca a mano lo mostra o lo nasconde.
- Il **menu Opzioni** (ingranaggio) contiene, in quest'ordine: "**Tema:**" con l'interruttore; una linea; "**Scarica backup**" e "**Ripristina backup**"; una linea; "**Info aggiornamenti**" e "**Cerca aggiornamenti**" (che cerca sempre su GitHub, anche senza il pulsante). Si chiude cliccando di nuovo l'ingranaggio, cliccando fuori o con Esc (che chiude solo il menu: nell'anteprima non torna all'elenco); cliccare l'interruttore o dentro una finestra aperta dal menu non lo chiude; "Scarica backup" lo chiude.
- L'**interruttore del tema** è a pillola: in chiaro il sole a sinistra e il pomello a destra, in scuro il pomello a sinistra e la luna a destra.

**Come è fatta**
- `#update-available`: icona senza sfondo, tooltip e `aria-label` "Aggiornamento disponibile", pallino `amber-500` di 8 px decorativo (`aria-hidden`). Il layout scrive `hidden` secondo `updateStatus` (`status()`, vedi `03-server-e-dati.md`, §2); `resources/js/app.js` lo aggiorna in background con gli attributi `data-refresh-url` e `data-refresh-in` (vedi `02-installazione-e-aggiornamenti.md`, §4). Il pulsante e la voce "Cerca aggiornamenti" hanno `data-check-updates`.
- Menu: `<details id="options-menu">` con pannello `panel` allineato a destra; voci larghe quanto il menu: `#download-backup` (icona `archive-box`, link a `/backup`), `#restore-backup` (icona `archive-box-arrow-up`, apre la scelta del file e poi `restoreDialog`), `#release-notes` (icona `information-circle`, apre `releaseNotesDialog`), `#check-updates` (icona `arrow-path`, apre `updateCheckDialog`). La chiusura la gestisce `resources/js/app.js`.
- Interruttore: `<button role="switch" aria-checked>`; l'aspetto dipende solo dalla classe `dark` (pomello con `translate-x`, icone con `opacity`).

### Comandi

**Cosa fa**
- **Tutti i comandi sono icone**, con il nome come tooltip e per i lettori di schermo. Fanno eccezione: le lettere della barra del foglio (**G** / *C* / <u>S</u>, la "A" del colore e "INS"), il link "Aggiungi il primo" dell'elenco vuoto, le voci del menu Opzioni, i pulsanti delle finestre degli aggiornamenti ("Sì", "No", "OK") e del ripristino ("Annulla", "Ripristina", "OK") e "Torna alla Libreria" delle pagine di errore.

**Come è fatta**
- Attributi `title` e `aria-label` su ogni icona.

---

## 2. Pagine e finestre (`server/views`)

### Struttura comune (`layout.js`) e pagine di errore

**Cosa fa**
- Il **titolo della finestra** è uguale in tutte le pagine: "Tab-Manager v.1.0.1" con la versione installata; sul computer di sviluppo senza versione "Tab-Manager (sviluppo)", altrimenti solo "Tab-Manager" (installazione mai aggiornata).
- Sotto l'intestazione compare il messaggio verde della pagina precedente ("Brano salvato.").
- "Pagina non trovata" ed "Si è verificato un errore" hanno il pulsante "Torna alla Libreria".

**Come è fatta**
- Ogni pagina è una funzione che restituisce HTML con `html\`…\`` di `server/html.js`: tutto ciò che si inserisce con `${...}` passa dall'escaping, tranne i valori marcati sicuri con `raw()` (icone, HTML del foglio di `toHtml()`, note già convertite); `null`, `undefined` e `false` non scrivono niente; un array scrive i suoi elementi.
- `windowTitle()` (`server/app-version.js`) legge `windows/version.txt` (il tag scritto da `update.ps1`, es. `v1.0.1`, mostrato senza la "v" e accettato solo se fatto di numeri e punti).
- Icona dell'app: `public/favicon.svg` e `public/favicon.ico` (scheda, finestra dedicata, barra delle applicazioni).

### Libreria (`songs.js`, `indexPage`)

**Cosa fa**
- La pagina "**Libreria**" elenca tutti i brani in una tabella: una **spunta** per selezionare il brano (vedi "Selezione di più brani"), **Artista originale**, **Titolo**, **Il mio gruppo** ("—" se vuoto), Strumento, **Data ultimo aggiornamento** (`gg/mm/aaaa`, ora locale) e Azioni (Modifica, Scarica / esporta, Stampa, Elimina).
- In alto la ricerca, con il suggerimento "Cerca per artista, titolo, gruppo o strumento", la lente e l'icona per annullare la ricerca. Ricerca e ordinamento si conservano a vicenda.
- **Intestazioni ordinabili**: ogni clic su una colonna fa crescente → decrescente → tolta; le colonne si accumulano nell'ordine di scelta. La colonna ordinata mostra una freccia e, se le colonne ordinate sono più di una, il numero di priorità; il tooltip dice cosa farà il clic successivo.
- Sopra la tabella, solo con almeno un ordinamento, la riga "**Ordinato per:**" con le colonne in ordine di priorità (pillole con la freccia) e l'icona ✕ "Azzera ordinamento", che toglie gli ordinamenti e mantiene la ricerca.
- Cliccando ovunque su una riga si apre l'anteprima del brano; le icone delle azioni restano cliccabili.
- Messaggi per l'elenco vuoto (con il link "Aggiungi il primo") e per la ricerca senza risultati.

**Come è fatta**
- Ricerca: form GET, casella larga `w-128`, `aria-label` "Cerca per artista originale, titolo, il mio gruppo o strumento"; campo nascosto `sort` nel form e `q` nei link delle intestazioni.
- Riga cliccabile senza JavaScript: il link del titolo ha uno pseudo-elemento `after:absolute after:inset-0` che copre la riga (`<tr class="relative">`); le celle della spunta e delle azioni stanno sopra (`relative z-10`).

### Selezione di più brani (`songs.js`, `selectionBar`; `resources/js/library.js`)

**Cosa fa**
- Ogni riga della Libreria inizia con una **spunta**; quella dell'intestazione seleziona o deseleziona tutti i brani dell'elenco (con una parte selezionata appare a metà). La spunta non apre l'anteprima; le righe selezionate hanno lo sfondo giallo chiaro (scuro nel tema scuro).
- Con **un** brano spuntato non cambia niente: valgono le icone della sua riga.
- Con **due o più** brani spuntati le icone di tutte le righe e il titolo "Azioni" spariscono (la colonna resta larga uguale) e sopra la tabella compare la **barra della selezione**: "3 brani selezionati" e, a destra, le icone:
  - **Scarica / esporta**: lo stesso menu delle righe, con "Scarica .pdf" (**un solo PDF** con tutti i brani, ognuno su una pagina nuova) e "Scarica .docx" (**uno ZIP** con un .docx per brano), vedi `06-export-e-backup.md`, §1;
  - **Stampa**: **una sola stampa** con tutti i brani, ognuno su una pagina nuova;
  - **Elimina**: la stessa finestra di conferma di un brano, con "Eliminare i brani?", "3 brani verranno eliminati definitivamente:" e l'elenco "Artista - Titolo" (con lo scorrimento se sono tanti). Confermando si torna alla Libreria com'era (ricerca e ordinamento) con "3 brani eliminati.";
  - **Deseleziona tutti** (✕).
- I brani vanno nell'**ordine di selezione** (nel PDF, nella stampa e nell'elenco della conferma); "Seleziona tutti" li aggiunge nell'ordine dell'elenco.
- Le **spunte restano** finché la finestra è aperta: cambiando ricerca o ordinamento, ricaricando, aprendo un brano e tornando indietro. Le spunte dei brani che la ricerca nasconde restano e contano per i comandi; la barra lo dice ("(2 non visibili nell'elenco)"). I brani eliminati spariscono dalla selezione.

**Come è fatta**
- Spunte `data-select-song="<id>"` con `data-song-name="Artista - Titolo"` (dentro un `<label>` che riempie la cella) e `data-select-all`, con `autocomplete="off"` (tornando indietro il browser non rimette le spunte di prima); colore `accent-amber-500`; riga selezionata con l'attributo `data-selected` (`data-selected:bg-amber-50`, `dark:data-selected:bg-amber-950/40`).
- Con due o più brani `library.js` mette `data-multiple` sulla tabella: `table[data-multiple] [data-row-actions] { visibility: hidden }` (`app.css`) nasconde le icone delle righe e il titolo "Azioni" ma non le celle.
- Barra `#selection-bar` (classe `panel`, `hidden` finché non servono), solo se l'archivio ha almeno un brano; `data-all-ids`: gli id di tutti i brani (`songIds()`). Conferma `#delete-selection` (popover come quella della riga) con il form `POST /selection`, `_method` = `DELETE`, campi `ids` e `back` (l'indirizzo attuale della Libreria).
- `resources/js/library.js` (caricato solo nella Libreria, compilato da Vite): tiene in `sessionStorage` (`tab-manager-selection`, letto con `try`) l'elenco `[{ id, name }]` nell'ordine di selezione, senza i brani che non sono in `data-all-ids` (il nome serve per i brani nascosti dalla ricerca); lo rilegge a ogni `pageshow`, così tornando con Indietro le spunte sono quelle attuali. A ogni cambio scrive il conteggio, gli indirizzi `/selection/pdf?ids=…` e `/selection/docx?ids=…`, il `data-print` di Stampa (`/selection/print?ids=…`, stampato da `resources/js/app.js` come le righe), il testo e l'elenco della conferma (`textContent`) e i campi del form.

### Anteprima (`songs.js`, `showPage`)

**Cosa fa**
- Titolo, artista, riga "Strumento: … – Il mio gruppo: …" (il gruppo solo se c'è) e, sulla stessa riga del titolo, le icone **Torna all'elenco**, **Modifica**, **Scarica / esporta**, **Stampa**, **Elimina**.
- Sotto, il **foglio** sulle stesse pagine A4 del form, pulite (senza bordo tratteggiato né scritta dell'interruzione). Nell'angolo in alto a destra del foglio, sotto le altre icone, l'icona **Modalità leggio** (28 px, più grande delle altre), che apre il leggio (vedi sotto). Tornando dal leggio l'icona non resta evidenziata dal contorno del focus.
- **Esc** torna all'elenco; se è aperta una modale o un menu, Esc chiude solo quello.

**Come è fatta**
- Il foglio è l'HTML di `toHtml()` in un elemento con `data-paginate`, impaginato da `resources/js/tab-pages.js`. L'indirizzo di Esc è in `data-escape-to`; il tasto lo gestisce `resources/js/app.js`.
- Icona del leggio: link `#music-stand-open` a `/songs/:id/stand` (`[&_svg]:size-7`); a ogni `pageshow`, se ha il focus, `resources/js/app.js` lo toglie (`blur()`).

### Modalità leggio (`songs.js`, `standPage`; `resources/js/music-stand.js`)

**Cosa fa**
- Serve a leggere il brano mentre si suona. È una **pagina a sé** (`/songs/:id/stand`), senza intestazione, con una sola barra di scorrimento: il foglio intero (righe automatiche comprese) riempie la finestra dell'app (non lo schermo intero), su sfondo scuro, ingrandito in modo che al 100% se ne veda **mezza pagina**, senza superare la larghezza della finestra. Si parte sempre dall'inizio del foglio, fermi, alla velocità 1 e con lo zoom al 100%.
- In alto a destra **Esci** (✕). In basso **tre blocchi** separati, in quest'ordine e alla stessa distanza l'uno dall'altro: a sinistra **Più lento** (−), la velocità ("Velocità 1"), **Più veloce** (+); al centro della finestra **Torna all'inizio** e **Avvia scorrimento / Pausa** (tooltip "Avvia scorrimento (spazio)"), con sopra, centrato, il conto alla rovescia; a destra **Rimpicciolisci** (−), lo zoom ("Zoom 100%"), **Ingrandisci** (+).
- **Avvia / Pausa** come in un lettore multimediale, anche con la **barra spaziatrice**. Partendo dall'inizio del foglio (la prima volta, dopo "Torna all'inizio" da fermi, dopo la fine del foglio) lo scorrimento parte dopo **45 secondi**, con "45 s allo scorrimento" che scende accanto al pulsante (che diventa "Parti subito": premendolo si parte subito). Ripartendo da una pausa a metà foglio si parte subito. A fine foglio si ferma; premendo di nuovo riparte dall'inizio.
- **Cinque velocità**, in righe del foglio al minuto (righe senza formattazione propria, Lucida Console 12 pt), così non dipendono dallo schermo né dallo zoom: **1 = 10**, **2 = 15**, **3 = 20**, **4 = 25**, **5 = 30**. Si cambiano con i pulsanti o con i tasti − e + (anche mentre scorre); a ogni apertura si riparte dalla 1.
- **Zoom** del solo foglio, non della finestra: dal **100%** al **10%**, di 10 in 10, con i pulsanti o con **Ctrl −** / **Ctrl +** (che nel leggio non ingrandiscono la finestra); si tiene il punto del foglio in cui si era. A ogni apertura si riparte dal 100%.
- **Torna all'inizio** (anche con il tasto **Home**) riporta subito all'inizio del foglio, come "brano precedente" in un lettore: se stava scorrendo continua a scorrere (senza attesa), se era in pausa resta in pausa.
- Frecce, Pagina su / giù e rotella scorrono a mano, anche mentre va: lo scorrimento riparte da lì.
- Mentre scorre, comandi, ✕ e puntatore spariscono dopo 2,5 secondi senza muovere il mouse e ricompaiono muovendolo; da fermi e durante il conto alla rovescia restano visibili.
- Finché il leggio è aperto lo schermo non si spegne (dove il browser lo permette).
- **Esc** o **Esci** tornano all'anteprima del brano com'era (un altro Esc torna all'elenco); se il leggio è stato aperto direttamente, aprono l'anteprima.

**Come è fatta**
- `GET /songs/:id/stand` → `standPage(song, title)`: documento HTML completo senza `layout()` (come la pagina di stampa), titolo `windowTitle()`, tema scuro fisso; `<body data-stand data-back="/songs/:id">`; il foglio in `[data-stand-view]` con `data-paginate`; `vite('resources/css/app.css')`, `vite('resources/js/tab-pages.js')` e `vite('resources/js/music-stand.js')`.
- `resources/js/music-stand.js`: aspetta `document.fonts.ready` (dopo l'ultima impaginazione di `tab-pages.js`, che misura le righe senza zoom; fino ad allora il foglio è nascosto, poi `<body>` ha `data-stand-ready`) e ingrandisce `[data-stand-view]` con la proprietà CSS `zoom` = il minore tra 2 × altezza della finestra / altezza della pagina e (larghezza della finestra − 32 px) / larghezza della pagina, per la percentuale dello zoom (`ZOOMS`, 10–100); lo ricalcola quando cambia la finestra o lo zoom, tenendo il punto. `SPEEDS = [10, 15, 20, 25, 30]`, `START_DELAY = 45`; i pixel al secondo vengono dall'altezza di una riga misurata nel foglio ingrandito. Lo scorrimento è quello del documento (`document.scrollingElement`), con `requestAnimationFrame` e il tempo trascorso tra un fotogramma e l'altro; se `scrollTop` è cambiato da fuori (scorrimento a mano) riparte da lì.
- Tasti sul documento (Alt e Cmd esclusi): spazio, − / +, Home, Esc; con Ctrl solo − / + (zoom del foglio, `preventDefault` sullo zoom del browser). La barra spaziatrice è bloccata anche al rilascio, perché non "clicchi" il pulsante con il focus; cliccando i comandi il focus non si sposta (`mousedown` senza effetto).
- Esc / ✕: `history.back()` se si arriva dall'anteprima (`document.referrer`), altrimenti `location.replace('/songs/:id')`. Tornando al leggio con Avanti (cache del browser) si riparte fermi dall'inizio.
- Comandi: `[data-stand-controls]` largo quanto la finestra, griglia di tre colonne uguali (`grid-cols-3`) con un blocco `[data-stand-block]` (`speed`, `play`, `zoom`) al centro di ognuna (`justify-self-center`), così il blocco di play è al centro e gli altri due alla stessa distanza; il contenitore lascia passare i clic al foglio (`pointer-events-none`, i blocchi `pointer-events-auto`). Il conto alla rovescia è sopra il blocco di play (`absolute bottom-full`, centrato).
- Comandi e ✕ nascosti con `opacity-0`, puntatore con `cursor-none` su `<body>`. Schermo acceso con la Screen Wake Lock API (`navigator.wakeLock`), richiesta di nuovo quando la finestra torna visibile.

### Conferma di eliminazione (`songs.js`, `deleteButton`)

**Cosa fa**
- L'icona cestino apre una **finestra di conferma**: `"Artista - Titolo" verrà eliminato definitivamente.`; si chiude con l'icona Annulla, con Esc o cliccando fuori; il brano si elimina solo dal pulsante di conferma. Nell'elenco e nell'anteprima.

**Come è fatta**
- **API Popover** di HTML (`popover` + `popovertarget`), senza JavaScript; il form invia POST con `_method` = `DELETE`. Pannello centrato con `m-auto h-fit` (il reset di Tailwind azzera il `margin: auto` dei popover). Serve un browser recente (Edge 114+).

### Menu "Scarica / esporta" (`songs.js`, `downloadMenu`)

**Cosa fa**
- Il pulsante "**Scarica / esporta**" (freccia in giù), nell'elenco e nell'anteprima, apre un menu con due icone da 48 px una sopra l'altra: "Scarica .pdf" e "Scarica .docx". Scelto un formato il download parte e il menu si chiude; si chiude anche cliccando fuori o con Esc. Il menu sta sopra a tutto e si apre sotto il pulsante, oppure sopra se sotto non c'è spazio. Il .pdf arriva dopo un secondo o due.

**Come è fatta**
- Popover di HTML (`data-download-menu`), posizionato con l'"anchor positioning" del CSS: `anchor-name` sul pulsante, `position-anchor`, `position-area: bottom`, `position-try-fallbacks: flip-block`. Pannello `panel`. Link `/songs/:id/pdf` e `/songs/:id/docx` con le icone `file-pdf` e `file-docx`; `resources/js/app.js` chiude il menu dopo la scelta (`hidePopover()`).

### Stampa (`songs.js`, `printButton` e `printPage`)

**Cosa fa**
- L'icona stampante "**Stampa**", nell'elenco e nell'anteprima, apre la **finestra di stampa del browser** per il foglio del brano, restando sulla pagina in cui si è.
- La stampa ha le pagine A4 con margini di 2 cm come il file .docx, **senza intestazione e piè di pagina del browser** anche se sono attivi; i salti pagina sono molto vicini a quelli del .docx e dell'anteprima, ma non garantiti al millimetro. Salvando in PDF il nome proposto è "Artista - Titolo".

**Come è fatta**
- `<button data-print="/songs/:id/print">`: `resources/js/app.js` toglie il riquadro di una stampa precedente, crea un `<iframe>` largo e alto zero fuori dalla vista (`position: fixed`, `aria-hidden`), ci carica la pagina di stampa e, a pagina caricata e font pronti (`document.fonts.ready`), chiama `contentWindow.print()`. Senza JavaScript il pulsante non fa niente.
- `printPage(songs, title)`: documento HTML completo senza `layout()`, titolo "Artista - Titolo" (più brani selezionati: "Tab Manager brani AAAA-MM-GG HH-MM"), solo `vite('resources/css/app.css')` e, per ogni brano, il foglio di `toHtml()` in `<div class="tab-sheet tab-print">`. Le pagine le fa il browser con le regole di stampa di `app.css`, non `tab-pages.js`.

### Finestra "Tab-Manager aggiornato alla versione …!" (`updates.js`, `updateNotesDialog`)

**Cosa fa**
- Dopo un aggiornamento automatico, alla prima pagina compare **una volta sola** la finestra "Tab-Manager aggiornato alla versione 1.1.0!" (senza la "v"), con l'icona ✕ "Chiudi" in alto a destra e, sotto, le note della Release, se non sono vuote. Si chiude anche con Esc o cliccando fuori. I link delle note si aprono in un'altra finestra.

**Come è fatta**
- Modale con l'API Popover (`id="update-notes"`, alta al massimo l'80% della finestra, con scorrimento), aperta da `resources/js/app.js` con `showPopover()`, che apre i link delle note in un'altra finestra (`target="_blank"`, anche in "Info aggiornamenti").
- `pullNotes()` (`server/update-notes.js`) legge `storage/app/private/update-notes.json` e **lo cancella subito**; `notesToHtml()` converte il Markdown con **markdown-it**: l'HTML scritto a mano viene tolto (regole `html_block` e `html_inline` vuote) e i link pericolosi (`javascript:`, `vbscript:`, `file:`, `data:`) non vengono creati, quindi il risultato si inserisce così com'è. La classe `.release-notes` di `app.css` rimette gli stili di titoli, elenchi, link, grassetto e codice tolti dal reset di Tailwind.

### Finestra "Info aggiornamenti" (`updates.js`, `releaseNotesDialog`)

**Cosa fa**
- Dal menu Opzioni: al centro, con lo sfondo sfocato, il titolo "Info aggiornamenti" e l'icona ✕ "Chiudi"; si chiude anche con Esc o cliccando fuori. Non nel form.
- Mentre carica: "Caricamento delle note degli aggiornamenti…" con la barra di avanzamento. Poi tutte le Release **dalla più recente**, separate da una linea: "Versione 1.0.5" (con l'etichetta gialla "installata" accanto a quella di questo computer), "Pubblicata il giorno 03/12/2026" e le note, oppure "Nessuna nota." in corsivo. I link si aprono in un'altra finestra.
- Senza Internet: l'ultima copia salvata con l'avviso "Elenco non aggiornato: nessuna connessione a Internet."; senza nessuna copia: "Impossibile scaricare le note degli aggiornamenti. Controlla la connessione a Internet e riprova.". Senza Release: "Non ci sono ancora versioni pubblicate.".

**Come è fatta**
- `<dialog>` aperto con `showModal()`, largo al massimo `max-w-2xl`, alto al massimo l'80% della finestra, con lo scorrimento solo nell'elenco; senza margini interni, così un clic che arriva al `<dialog>` è sullo sfondo. `resources/js/app.js` chiede `GET /updates/notes` solo quando la finestra si apre e, se è riuscito con Internet, tiene l'elenco in memoria finché la pagina resta aperta.

### Ricerca degli aggiornamenti (`updates.js`, `updateCheckDialog`)

**Cosa fa**
- Dal pulsante "Aggiornamento disponibile" o da "Cerca aggiornamenti": una finestra al centro, con lo sfondo scurito e sfocato; il resto dell'app non si usa finché è aperta. Mostra uno stato alla volta:
  - "Ricerca degli aggiornamenti in corso…" con la barra arancione che scorre (almeno 0,8 secondi, così non lampeggia);
  - "È stato trovato l'aggiornamento 1.0.5. Si desidera scaricare?" con **No** (senza sfondo, chiude) e **Sì** (giallo, già selezionato);
  - "Tab Manager è aggiornato: la versione 1.0.4 è l'ultima." (o "Non ci sono aggiornamenti disponibili." se la versione installata non si conosce o non ci sono Release), con **OK**;
  - sul computer di sviluppo: "L'ultima versione pubblicata è la 1.0.5." e "In ambiente di sviluppo gli aggiornamenti sono allineati al git.", con **OK**;
  - "Impossibile cercare gli aggiornamenti. Controlla la connessione a Internet e riprova.", con **OK** (anche se la richiesta di installazione non riesce);
  - dopo "Sì": "Avvio dell'aggiornamento: Tab Manager si chiuderà e si riaprirà al termine dell'installazione." con la barra di avanzamento;
  - se dopo 20 secondi la finestra è ancora aperta (app aperta senza il collegamento, per esempio con `npm run dev`): "L'aggiornamento non è andato a buon fine. Chiudere e riaprire Tab Manager e riprovare.", con **OK**.
- Durante la ricerca e l'avvio Esc non chiude la finestra; negli altri stati fa come "No" / "OK". Non nel form.

**Come è fatta**
- `<dialog>` aperto con `showModal()` (`backdrop:backdrop-blur-sm`); `resources/js/app.js` mostra una sezione `data-state` alla volta (`searching`, `found`, `latest`, `development`, `error`, `starting`, `not-started`) e annulla l'evento `cancel` durante `searching` e `starting`. Rotte negli attributi `data-check-url` (`GET /updates/check`) e `data-install-url` (`POST /updates/install`, accettata perché arriva dalla pagina dell'app). La barra è la classe `.progress-bar` di `app.css`; dopo "Sì" la finestra la chiude `tab-manager.ps1` (vedi `02-installazione-e-aggiornamenti.md`, §4).

### Finestra "Ripristina backup" (`restore.js`, `restoreDialog`)

**Cosa fa**
- Opzioni → "Ripristina backup" apre la scelta di un file (`.zip` o `.sqlite`); scelto il file si apre la finestra "Ripristina backup", con uno stato alla volta:
  - conferma: "Ripristinare il backup **nome del file**? Tutti i brani attuali verranno sostituiti da quelli del backup. Prima del ripristino l'archivio attuale viene copiato nella cartella Backup ("prima del ripristino")." con **Annulla** (senza sfondo) e **Ripristina** (giallo, già selezionato); Annulla, Esc o un clic fuori chiudono senza fare niente;
  - "Ripristino del backup in corso…" con la barra di avanzamento; non si chiude né con Esc né cliccando fuori;
  - errore: il motivo e "L'archivio dei brani non è stato modificato.", con **OK**.
- Se il ripristino riesce la pagina va alla Libreria, con "Backup ripristinato: N brani.". Non nel form.

**Come è fatta**
- `<dialog>` aperto con `showModal()`, campo nascosto `accept=".zip,.sqlite"`, sezioni `data-state` `confirm`, `restoring`, `error`, gestite da `resources/js/app.js`, che invia il file a `POST /backup/restore` (vedi `06-export-e-backup.md`, §2).

### Icone e logo (`icons.js`, cartella `server/icons`)

**Cosa fa**
- Icone sottili e uniformi, uguali su ogni computer. Il logo dell'app è un quadrato arancione con gli angoli arrotondati, quattro corde scure e i numeri 3, 5, 7 sulle corde come in una tablatura; è anche l'icona della finestra, del collegamento e della barra delle applicazioni. Le icone dei file sono un foglio bianco con l'angolo piegato e la scritta ".PDF" in rosso o ".DOCX" in blu.

**Come è fatta**
- SVG scritti nell'HTML con `icon('nome')` (letti dal disco una volta sola; il commento in cima a ogni file, con fonte e licenza, non finisce nelle pagine), senza pacchetti: `logo`, `plus`, `pencil`, `download`, `trash`, `save`, `x-mark`, `arrow-left`, `magnifying-glass`, `chevron-up`, `chevron-down`, `align-left`, `align-center`, `align-right`, `page-break`, `tab-staff`, `column-select`, `archive-box`, `archive-box-arrow-up`, `highlighter`, `sun`, `moon`, `cog` ("cog-6-tooth" delle Heroicons), `arrow-path`, `information-circle`, `printer`, `file-pdf`, `file-docx`, `music-stand`, `play`, `pause`, `minus`, `skip-back`.
- Fonti: Heroicons v2 outline (MIT, anche `play`, `pause`, `minus`); `save` e `highlighter` da Lucide (ISC), con lo spessore portato a 1.5; `archive-box-arrow-up` è `archive-box-arrow-down` delle Heroicons con la freccia verso l'alto; allineamento, `page-break`, `tab-staff`, `column-select`, `music-stand` (il leggio: piano inclinato con due righe di musica, asta e treppiede) e `skip-back` (barra e triangolo verso sinistra, "torna all'inizio") disegnate sul modello delle Heroicons; `file-pdf` e `file-docx` (viewBox 32 × 32, bordo `gray-400`, rosso `#DC2626`, blu `#2563EB`) disegnate per Tab Manager, con la scritta tracciata come linee.
- Logo: arancione `#F59E0B`, corde `#1F2937`, cifre tracciate (non testo); stessa immagine in `server/icons/logo.svg` (intestazione, 64 px, `size-16`), `public/favicon.svg`, `public/favicon.ico` e `windows/tab-manager.ico` (16–256 px).

### CSS (`resources/css/app.css`)

**Cosa fa**
- Il foglio ha lo stesso aspetto nel form, nell'anteprima e in stampa: Lucida Console 12 pt, interlinea singola, spazi conservati, pagine A4 bianche con l'ombra.
- Una riga di tabulatura non si spezza mai tra due pagine in stampa; colori ed evidenziatori si stampano anche con "Grafica di sfondo" spenta.

**Come è fatta**
- `.tab-sheet` (editor e anteprima): Lucida Console 12 pt, interlinea `normal` (come l'interlinea singola del .docx), testo scuro, `white-space: pre-wrap`, paragrafi senza margini.
- Pagine: `.tab-paper` (largo 21 cm, bianco finché lo script non disegna le pagine), `.tab-paper-pages` e `.tab-page` (pagine bianche con l'ombra e, solo nell'editor, il bordo tratteggiato della zona scrivibile, più scuro mentre si scrive), `.tab-page-spacer` (spazio fino alla pagina successiva), `.tab-page-break` (alta 0 nell'anteprima; nell'editor riga tratteggiata grigia con la scritta "Interruzione di pagina", blu quando è selezionata).
- Selezione a colonna: `.is-column-mode` (puntatore a croce), `.tab-column-selected` e `.tab-column-virtual` (azzurro `#B4D5FE`, anche oltre la fine delle righe corte), `.tab-column-caret` (un cursore lampeggiante per riga).
- Stampa: `@page` A4 con margini **zero** (senza spazio nei margini il browser non stampa intestazione e piè di pagina) e `.tab-print` (21 cm con 2 cm di `padding`, zona utile 17 cm come nel .docx; `box-decoration-break: clone` ripete il padding a ogni pagina; `print-color-adjust: exact`; `break-inside: avoid` sui paragrafi; `break-before: page` dopo un'interruzione di pagina e tra un brano e l'altro, `.tab-print + .tab-print`).
