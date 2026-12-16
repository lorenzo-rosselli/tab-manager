# Tab Manager – Specifiche: foglio ed editor

> Il formato del foglio (`tab`), il form del brano e l'editor del foglio.
> Fa parte delle specifiche tecniche: l'indice e lo stile sono in `01-panoramica.md`.

---

## 1. Il foglio (`tab`)

### Cosa fa
- Il foglio è **esattamente il documento** che verrà scaricato, stampato ed esportato: una lista di righe (paragrafi), ognuna con il suo allineamento e i suoi pezzi di testo formattati (font, dimensione, grassetto, corsivo, sottolineato, colore, evidenziatore), più le interruzioni di pagina.
- Il testo senza formattazione propria è **Lucida Console 12 pt**, colore automatico (nero), senza evidenziatore.
- Una riga vuota ricorda il suo font e la sua dimensione, come il segno di paragrafo di Word, così ha la stessa altezza nel foglio e nel file.
- In cima ci sono le **righe automatiche** ("Artista - Titolo" e "Strumento: … (accordatura) - Gruppo"), scritte dall'app e con il testo non modificabile (vedi §2).

### Come è fatta
Un documento JSON di Tiptap:

```json
{"type": "doc", "content": [
  {"type": "paragraph", "attrs": {"textAlign": "center", "auto": "header", "autoText": "Queen - Another One Bites the Dust"},
   "content": [{"type": "text", "text": "Queen - Another One Bites the Dust",
                "marks": [{"type": "bold"}, {"type": "textStyle", "attrs": {"fontSize": "16pt"}}]}]},
  {"type": "paragraph"},
  {"type": "paragraph", "content": [{"type": "text", "text": "G|-----------------|"}]}
]}
```

- `paragraph`: attributi `textAlign` (`left` / `center` / `right`), `fontSize` (es. `"12pt"`) e `fontFamily` (es. `"Courier New"`), che contano solo quando la riga è vuota; le righe automatiche hanno `auto` (`header` / `info`) e `autoText` (il testo scritto in automatico).
- `pageBreak`: blocco senza contenuto; il paragrafo che segue inizia su una pagina nuova.
- `hardBreak` (a capo dentro un paragrafo): l'editor non lo lascia mai nel foglio; si legge ancora, come interruzione di riga, solo nei brani salvati prima e non più riaperti.
- `text` con i segni `bold`, `italic`, `underline`, `textStyle` (`fontFamily`, `fontSize` es. `"14pt"`, `color` in qualsiasi `#RRGGBB`) e `highlight` (`color`, uno dei colori di `HIGHLIGHTS`).

---

## 2. Form (`server/views/form.js`)

### Campi e salvataggio

**Cosa fa**
- In cima il titolo ("Nuovo brano" / "Modifica brano") e, sulla stessa riga a destra, le icone floppy "Salva brano" / "Salva modifiche" e "Annulla" (in alto, non in fondo al form).
- Campi su due colonne, in quest'ordine: **Artista originale**, **Titolo** / **Strumento**, **Accordatura** / **Il mio gruppo**. "Artista originale" è chi ha fatto il brano, "Il mio gruppo" la band con cui lo suona l'utente: le stesse etichette valgono nell'elenco, nell'anteprima e nei messaggi di errore.
- **Strumento** (Basso / Chitarra / Voce / Voce + Accordi) e **Il mio gruppo** ("Il mio gruppo (facoltativo)", suggerimento "La band con cui suoni il brano") hanno accanto la spunta **"Mostra nel foglio"**.
- **Accordatura** mostra solo le accordature dello strumento scelto (vedi `03-server-e-dati.md`, §1), raggruppate per numero di corde: un'intestazione non selezionabile ("4 corde", "5 corde") seguita dalle sue accordature, per esempio "Drop D (G D A D)"; con voce e voce + accordi resta solo "—" ed è disattivato. Propone la standard (basso 4 corde, chitarra 6 corde) per un brano nuovo, per un brano senza accordatura e cambiando strumento. Si salva con il brano; la usano "Inserisci tabulatura vuota" e la riga automatica dello strumento.
- Valori iniziali: i campi appena inviati se la validazione non è riuscita, altrimenti quelli del brano (o, per un brano nuovo, foglio vuoto, Basso e 4 corde standard). Gli errori compaiono sotto ogni campo.
- **Ctrl+S** (Cmd+S su Mac) salva come il floppy, senza aprire la finestra di salvataggio del browser; fuori dal form Ctrl+S non fa nulla. **Un solo invio**: dopo il primo invio gli altri si ignorano (Ctrl+S due volte o tenuto premuto, Salva e poi Ctrl+S), così non si creano due brani uguali; tornando alla pagina con Indietro si può salvare di nuovo.

**Come è fatta**
- `formPage`: `<form>` POST su `/songs` (nuovo) o su `/songs/:id` con `_method` = `PUT`. La riga in cima (`header`) sta dentro il form, così il floppy lo invia.
- Select costruite da `INSTRUMENTS` e da `tuningGroups()` (`server/instrument.js`): le accordature stanno in un `<optgroup>` per numero di corde (`label` "4 corde", `data-instrument`); ogni voce dell'accordatura (campo `tuning`, valore la chiave) ha `data-instrument`, `data-notes` (es. `"G D A D"`) e `data-description` (`tuningDescription()`); le mostra e le nasconde `resources/js/tab-editor/staff.js`. Le spunte sono caselle precedute da un campo nascosto `0`.
- Ctrl+S: `setupSaveKey` (`resources/js/tab-editor/leave-guard.js`), ascoltatore in fase di cattura sulla finestra, `requestSubmit` su `#form-save`; nelle altre pagine `resources/js/app.js` blocca la finestra di salvataggio del browser.
- A ogni modifica il documento JSON viene copiato nel campo nascosto `tab`.

### Uscire senza perdere le modifiche

**Cosa fa**
- **Annulla** porta a un indirizzo fisso: l'elenco per un brano nuovo, l'anteprima per una modifica (non "la pagina precedente", che dopo un errore di validazione sarebbe il form stesso).
- Con **modifiche non salvate**, Annulla apre la finestra "Uscire senza salvare? Le modifiche non salvate andranno perse." con le icone "Continua a modificare" (matita, chiude la finestra) ed "Esci senza salvare" (✕ su fondo rosso). Scrivere e poi annullare con Ctrl+Z non conta come modifica; dopo un errore di validazione il form vale sempre come modificato.
- **Indietro** (Alt+Freccia sinistra, tasto "indietro" del mouse) con modifiche apre la stessa finestra; "Esci senza salvare" torna alla pagina di prima del form, con un solo clic anche dopo aver ricaricato la pagina.
- **Ricarica** (F5, Ctrl+R, anche con Maiuscolo o Ctrl+F5) con modifiche apre la finestra "**Ricaricare la pagina?**" / "Le modifiche apportate potrebbero andare perse." con "Continua a modificare" e "Ricarica" (frecce su fondo rosso).
- Chiudendo queste finestre senza uscire (matita, Esc o clic fuori) il cursore torna nel foglio, se era lì. Senza modifiche Annulla, Indietro e Ricarica fanno come sempre; senza JavaScript Annulla esce senza chiedere.
- Un **file trascinato** sulla pagina non viene aperto (il browser lascerebbe il form); il testo trascinato nel foglio funziona come sempre.
- **Chiudendo la finestra dell'app** (X, Alt+F4, Ctrl+W) con modifiche compare la conferma del browser ("Abbandonare l'app? Le modifiche apportate potrebbero andare perse"), l'unica che le pagine non possono sostituire; non compare salvando, dopo "Esci senza salvare" o "Ricarica", né senza modifiche. Il browser la mostra solo se nella pagina si è già cliccato o scritto qualcosa.

**Come è fatta**
- `setupLeaveGuard` (`resources/js/tab-editor/leave-guard.js`): confronta lo stato del form all'apertura (tutti i campi tranne `_method` e `tab`, più il documento dell'editor con `getJSON()`) con quello attuale. Il form tornato dal server dopo un errore ha l'attributo `data-unsaved`.
- Finestre con l'API Popover: `discard-changes` (Annulla e Indietro) e `reload-page` (Ricarica). Aperte da Indietro o Ricarica prendono il focus su sé stesse e non su un pulsante: con il foglio attivo Esc lo userebbe l'editor e la finestra non si chiuderebbe.
- **Indietro** non si può intercettare direttamente: appena aperta la pagina si aggiunge alla cronologia un passo "di guardia" con lo stesso indirizzo (`history.pushState`, stato `{ tabGuard, depth }`; il passo del form ha `{ tabForm, depth }`). Indietro torna dalla guardia al form senza lasciare la pagina (`popstate`): con modifiche si rimette la guardia e si apre la finestra; senza, si va alla pagina di prima. "Esci senza salvare" salta guardia e form con `history.go`; `depth` conta i passi in più lasciati dalle ricariche.
- **Ricarica**: ascoltatore in fase di cattura che blocca il tasto; "Ricarica" chiama `location.reload()`. **File trascinati**: `dragover` e `drop` con dei file bloccati in tutta la pagina. **Chiusura**: ascoltatore `beforeunload`.

### Finestra "Info pulsanti"

**Cosa fa**
- L'icona "i" accanto all'etichetta **"Tabulatura"** apre la finestra **"Info pulsanti"**; si chiude con la X, con Esc o cliccando fuori.
- In cima le **scorciatoie da tastiera** della pagina e del foglio (Ctrl+S, Ctrl+Z, Ctrl+Y, Tab, Maiuscolo+Tab, Ctrl+Invio, Ins, Alt+trascina, Maiuscolo+Alt+frecce, Esc); poi, nell'ordine della barra, i pulsanti creati per le tabulature (**Interruzione di pagina**, **Inserisci tabulatura vuota**, **Sovrascrittura (INS)**, **Selezione a colonna**), ognuno con l'icona, il nome e una spiegazione essenziale. Righe e sezioni separate da una linea sottile.

**Come è fatta**
- `<dialog>` come "Info aggiornamenti", aperto con `showModal()` da `resources/js/tab-editor/toolbar.js`; icona `information-circle` grande come il testo dell'etichetta.
- Testi in `toolbarHelpDialog()` e `SHORTCUTS` di `server/views/form.js`: vanno tenuti allineati al comportamento descritto in questo capitolo.

### Barra di formattazione

**Cosa fa**
- Sopra il foglio, simile a quella dei programmi di videoscrittura: menu **font** e **dimensione**, **G** / *C* / <u>S</u> (grassetto, corsivo, sottolineato, con le iniziali italiane), **colore carattere** ("A" con una barretta del colore attuale), **evidenziatore** (icona con una barretta del colore attuale), tre pulsanti di **allineamento**, **Interruzione di pagina**, **Inserisci tabulatura vuota**, **INS** e **Selezione a colonna**.
- Colore ed evidenziatore aprono una tavolozza (i colori della barra più "Automatico"; gli evidenziatori più "Nessuno"); si chiude scegliendo, cliccando altrove (aprendo l'altra si chiude la prima) o con Esc.
- Font, dimensione, G/C/S, colore ed evidenziatore valgono per il **testo selezionato**; l'allineamento per le **righe selezionate**. La barra mostra la formattazione del punto in cui si trova il cursore.

**Come è fatta**
- `role="toolbar"`, grigio chiaro o quasi nera secondo il tema; menu da `FONTS` e `FONT_SIZES`, tavolozze `<details>` da `TEXT_COLORS` e `HIGHLIGHTS`; pulsanti attivi con `aria-pressed` (stile Tailwind `aria-pressed:`). La collega `setupToolbar` (`resources/js/tab-editor/toolbar.js`).

### Pagine e impaginazione

**Cosa fa**
- Il foglio è fatto di **pagine A4** bianche (21 × 29,7 cm), centrate, una sotto l'altra a 1 cm di distanza, con margini di 2 cm. La zona scrivibile (17 × 25,7 cm, la stessa del .docx) è segnata da un bordo tratteggiato, senza righello.
- Il testo va a capo al margine come nel file .docx; quando una pagina è piena la riga successiva passa alla pagina dopo: **una riga non viene mai spezzata** tra due pagine. Dopo un'interruzione si va sempre a pagina nuova; una riga più alta di una pagina resta dov'è.
- I salti pagina sono molto vicini a quelli del .docx, ma non garantiti al millimetro (browser e programmi di videoscrittura misurano le righe in modo leggermente diverso).

**Come è fatta**
- `resources/js/tab-pages.js`, condiviso con l'anteprima; nell'editor `createPagination` (`resources/js/tab-editor/page-break.js`). Dopo ogni modifica si misura ogni blocco e `paginate()` calcola davanti a quali paragrafi serve uno spazio fino alla pagina successiva. Nell'editor gli spazi sono **decorazioni** di Tiptap (si vedono ma non finiscono né nel JSON né nel .docx); `drawPages()` disegna le pagine dietro al testo. Il calcolo si ripete quando arrivano i font e quando cambia la finestra.

### Tabulatura vuota

**Cosa fa**
- Il pulsante **Inserisci tabulatura vuota** aggiunge in fondo al foglio una riga per corda con la nota dell'accordatura scelta, dalla più acuta alla più grave, nella forma `G|` seguito da 38 trattini: per esempio basso Standard G, D, A, E; Drop D G, D, A, D; chitarra Standard e, B, G, D, A, E. Con le note in diesis i nomi più corti si completano con uno spazio, così le barre restano tutte sulla stessa colonna (`F#|`, `G |`). In Lucida Console, a sinistra, con la **dimensione scelta in quel momento nella barra**.
- Tra il testo sopra e la tabulatura resta una riga vuota (se il foglio finisce già con una riga vuota si usa quella); su un foglio vuoto o subito dopo un'interruzione parte dalla prima riga. Il cursore va in fondo all'ultima riga inserita. Si può premere più volte.
- È attivo solo con un'accordatura scelta; il tooltip la dice ("Inserisci tabulatura vuota (4 corde, Drop D: G D A D)"), oppure di sceglierla prima.

**Come è fatta**
- `setupStaff` (`resources/js/tab-editor/staff.js`), con il menu delle accordature; `staffLines(notes)` scrive le righe (nomi completati con spazi fino al più lungo, poi `|` e `STAFF_DASHES = 38` trattini). Se la dimensione è diversa dalla predefinita le righe hanno il segno `textStyle` con quella dimensione e la riga vuota di distacco l'attributo `fontSize`. Icona `tab-staff`.

### Sovrascrittura (INS)

**Cosa fa**
- Con la sovrascrittura accesa ogni carattere scritto **sostituisce** quello a destra del cursore invece di spingerlo avanti: scrivendo "5" su `G|-----` la riga non si allunga. Vale solo senza selezione e dentro la stessa riga: in fondo alla riga si aggiunge come sempre; con del testo selezionato la selezione viene sostituita; Canc e l'incolla non cambiano.
- **Backspace** non accorcia la riga: il carattere a sinistra diventa `-` (con solo il font e la dimensione del carattere cancellato) e il cursore torna indietro di uno; all'inizio della riga o con una selezione fa come sempre.
- La **barra spaziatrice** senza selezione scrive `-` invece dello spazio (sostituendo il carattere a destra, o aggiungendolo in fondo alla riga).
- Si accende e spegne con il pulsante "INS" (premuto quando è acceso) o con il tasto Ins; **ogni volta che si apre il form parte spenta**. Quando è accesa il cursore diventa un blocco, dove il browser lo permette.

**Come è fatta**
- Estensione `Overwrite` (`resources/js/tab-editor/overwrite.js`); da accesa il foglio ha la classe `is-overwrite` e `caret-shape: block` (`app.css`).

### Selezione a colonna

**Cosa fa**
- Il mouse seleziona un **rettangolo di caratteri** su più righe invece di righe intere, per esempio una battuta su tutte le corde. Le colonne si contano in caratteri dall'inizio della riga; le interruzioni di pagina non contano.
- **Come si attiva**: trascinando con **Alt** premuto, trascinando con la **rotella** premuta (nel foglio la rotella non fa partire lo scorrimento automatico) oppure con il pulsante **Selezione a colonna** acceso (puntatore a croce; un clic senza trascinare mette il cursore, il doppio clic seleziona la parola come sempre). Dalla tastiera, **Maiuscolo+Alt+frecce** allargano la selezione a colonna dal cursore. Rilasciando Alt il browser non apre il suo menu. Il pulsante **parte spento** ogni volta che si apre il form.
- Oltre la fine di una riga corta il blocco continua (riquadro azzurro). Con un blocco largo zero c'è un cursore per riga, e lampeggiano tutti insieme.
- **Formattazione**: font, dimensione, G/C/S, colore, evidenziatore e allineamento valgono solo per il blocco (la barra mostra la formattazione della prima riga).
- **Scrivere**: il testo compare su tutte le righe del blocco (un cursore per riga, che poi resta). Con la sovrascrittura spenta il blocco viene sostituito; accesa, i caratteri prendono il posto di quelli a destra e il resto del blocco diventa `-` (la barra spaziatrice scrive `-`). Il testo prende la formattazione del carattere che sostituisce, o quella scelta dalla barra.
- **Backspace e Canc**: con un blocco largo almeno un carattere lo cancellano (con la sovrascrittura accesa i caratteri diventano `-`) e resta un cursore per riga all'inizio del blocco. Con i soli cursori Backspace cancella il carattere a sinistra su ogni riga (con la sovrascrittura accesa lo sostituisce con `-`) e Canc quello a destra; le righe più corte della colonna non cambiano.
- **Copia, taglia e incolla**: copiando vanno negli appunti le righe del blocco (una per riga) con la formattazione; tagliando, il blocco poi si cancella come con Canc. Incollando un blocco copiato così (anche in un altro brano) le righe vanno **una sotto l'altra alla stessa colonna**, dal cursore o dall'angolo in alto a sinistra del blocco selezionato (che prima si svuota): con la sovrascrittura accesa sostituiscono i caratteri che trovano, spenta li spostano a destra; se il foglio finisce prima si aggiungono righe in fondo. Incollando altro testo con un blocco selezionato succede lo stesso con le sue righe; con il cursore normale l'incolla è quello di sempre.
- **Righe corte**: scrivendo o incollando oltre la fine di una riga, la riga si allunga fino alla colonna (con il font e la dimensione del suo ultimo carattere): con "-" se la sovrascrittura è accesa, con spazi se è spenta. La formattazione non allunga le righe.
- **Tornare al cursore normale**: Esc, un clic normale, Invio, Tab, le frecce, Home/Fine (che poi fanno come sempre), oppure Ctrl+Z. Dopo una modifica il blocco si sposta con il testo.

**Come è fatta**
- Estensione `ColumnSelect` (`resources/js/tab-editor/column-select.js`): una selezione di ProseMirror (`ColumnSelection`) con le righe e le colonne degli angoli e un intervallo per riga; i comandi della barra usano già tutti gli intervalli.
- La selezione del browser è nascosta (`visible = false`) e il blocco è disegnato con decorazioni: sfondo azzurro sui caratteri, riquadro oltre la fine delle righe corte e cursori per riga, fatti di testo "finto" nel font e nella dimensione della riga (spazi non separabili, o uno spazio largo zero con il bordo a sinistra), così sono alti come la riga e l'impaginazione resta ferma. Dopo ogni aggiornamento `syncBlink()` fa ripartire tutti i lampeggi dallo stesso istante (`startTime = 0`).
- Colonne oltre la fine delle righe: larghezza di un carattere del font della riga (`measureText` di un `<canvas>`). Gli appunti hanno il testo semplice e l'HTML dentro un `<div data-tab-column>` che segna il blocco; l'HTML incollato si legge con `DOMParser`, che non esegue niente. Il pulsante usa l'icona `column-select`; acceso, il foglio ha la classe `is-column-mode`.

### Righe vuote

**Cosa fa**
- Una riga vuota ha il suo font e la sua dimensione, come il segno di paragrafo di Word: cambiando da 10 a 12 pt più righe, anche quelle vuote in mezzo diventano alte 12 pt.
- Il formato di una riga vuota: scegliendo font o dimensione con una selezione lo prendono anche le righe vuote selezionate; con il cursore in una riga vuota la riga prende il formato scelto lì dalla barra o portato da Invio dalla riga di sopra (Invio a fine di una riga a 12 pt crea una riga vuota a 12 pt) e, se è appena stata svuotata, quello dell'ultimo testo che aveva; scrivendo in una riga vuota il testo prende il suo formato.

**Come è fatta**
- Estensione `EmptyLineFont` (`resources/js/tab-editor/lines.js`): attributi di paragrafo `fontSize` e `fontFamily` con `keepOnSplit: false` (con Invio il formato arriva dai segni "in attesa", non dal paragrafo di sopra); comando `setEmptyLinesFormat`, chiamato dalla barra insieme a `setFontFamily` / `setFontSize`. In `app.css`: `p[data-line-size]` / `p[data-line-font]` con un solo `<br>`, variabili `--line-size` e `--line-font`.

### Interruzione di pagina

**Cosa fa**
- Il pulsante (o **Ctrl+Invio**) manda sulla pagina nuova il testo dopo il cursore, insieme al cursore; a fine riga crea una riga vuota sulla pagina nuova, che tiene l'allineamento ma non è mai una riga automatica. Vale anche nella stampa e nei file.
- Nel foglio è una riga tratteggiata grigia con la scritta "Interruzione di pagina" (blu quando è selezionata); si seleziona e si cancella come un carattere.

**Come è fatta**
- Nodo `PageBreak` (`resources/js/tab-editor/page-break.js`), icona `page-break`.

### Una riga = un paragrafo e testo incollato

**Cosa fa**
- Ogni riga del foglio è un paragrafo: un a capo che entra nel foglio (testo incollato da una pagina web, trascinamento…) diventa una riga separata, con lo stesso allineamento. Così la selezione a colonna funziona su qualsiasi testo. I brani salvati con degli a capo vengono sistemati appena si aprono, senza che conti come una modifica.
- Il testo incollato **senza formattazione** diventa una riga per riga, **comprese le righe vuote**. Le scorciatoie "markdown" sono spente: in una tabulatura `*` e `_` sono testo.
- Il testo incollato **con formattazione** (dal foglio, da un altro brano, da un .docx o da una pagina web) la conserva, adattata al foglio:
  - colore riconosciuto in qualsiasi forma (`#C00000`, `rgb(...)`, nomi come `red`); quasi nero diventa "Automatico"; quasi bianco viene ignorato (sul foglio bianco sarebbe invisibile);
  - evidenziatore riconosciuto da `<mark>` e dagli sfondi del testo (anche quelli copiati da un .docx): diventa il colore più vicino tra quelli ammessi; sfondi bianchi o lontani da ogni colore vengono ignorati;
  - font e dimensione solo tra quelli della barra, così il foglio resta uguale ai file: il font è il primo ammesso della lista incollata, scritto come nel menu (`"courier new", monospace` → `Courier New`), altrimenti quello predefinito; la dimensione diventa la più vicina tra quelle ammesse (`10.0pt` → `10pt`, `16px` → `12pt`, `13pt` → `12pt`, `72pt` → `20pt`; a metà strada vince la più piccola).

**Come è fatta**
- Estensione `OneLinePerParagraph` e funzione `splitHardBreaks` (`resources/js/tab-editor/lines.js`): ogni `hardBreak` diventa un paragrafo nuovo (una riga vuota prende font e dimensione dell'a capo). I brani salvati vengono sistemati prima della "fotografia" del form usata da Annulla e fuori dalla cronologia di Annulla.
- Testo incollato: `createPaste` (`resources/js/tab-editor/paste.js`); colori salvati come `#RRGGBB`; sfondi da `background-color` e, dal .docx, `background` e `mso-highlight`; font e dimensioni ammessi letti dai menu della barra (`FONTS`, `FONT_SIZES`).

### Righe automatiche

**Cosa fa**
- In cima al foglio, appena i campi sono compilati, l'editor scrive:
  1. "**Artista - Titolo**": centrata, grassetto, 16 pt (nei brani creati prima resta com'era, 14 pt);
  2. "**Strumento: Basso (4 corde, Standard: G D A E) - Nome del gruppo**": centrata, corsivo, 8 pt, con solo le parti spuntate con "Mostra nel foglio" ("Strumento: Basso (4 corde, Drop D: G D A D)", oppure solo il gruppo); accanto allo strumento c'è sempre l'accordatura scelta, tranne per voce e voce + accordi ("Strumento: Voce"); senza spunte (o con il gruppo vuoto e solo la sua spunta) la riga non c'è.
- Le righe seguono i campi: cambiando titolo, artista, strumento, accordatura, gruppo o spunte si aggiornano, tenendo la formattazione scelta dalla barra. All'apertura del form le righe che ci sono già si allineano ai campi (per esempio "Strumento: Basso" di un brano salvato prima diventa "Strumento: Basso (4 corde, Standard: G D A E)"), senza contare come modifica; ai brani salvati senza righe automatiche non se ne aggiungono. Ctrl+Z annulla solo le modifiche fatte nel foglio.
- **Il loro testo non si può modificare**: dentro di loro scrivere, Backspace, Canc, Invio, la sovrascrittura, la selezione a colonna e l'incolla non fanno niente; non si possono togliere e sopra la prima non si può mettere niente (nemmeno un'interruzione di pagina); Backspace all'inizio della prima riga normale non la unisce a loro. La **formattazione** invece si cambia dalla barra. Invio alla fine di una riga automatica crea sotto una riga normale.
- Con una selezione che parte dalle righe automatiche e va oltre (per esempio Ctrl+A), scrivere, Backspace, Canc, Invio, incollare e tagliare agiscono solo sulla parte sotto. Le righe automatiche copiate e incollate diventano righe normali.
- Nei brani salvati quando le righe si potevano ancora modificare a mano, una riga con un testo diverso da quello automatico resta com'è: non si modifica e non segue più i campi.

**Come è fatta**
- Estensione `AutoLine` e `setupAutoLines` (`resources/js/tab-editor/auto-lines.js`). Le righe le scrive solo l'app, con transazioni che hanno il segno `autoLines` (fuori dalla cronologia di Annulla); un plugin di ProseMirror (`filterTransaction`) scarta ogni altra modifica che cambierebbe il loro testo, le toglierebbe o metterebbe qualcosa sopra la prima. Una selezione che parte da loro viene prima accorciata. `autoText` ricorda il testo scritto in automatico; l'aggiornamento tiene l'allineamento e il formato del primo carattere. All'apertura `syncAutoLines({ opening: true })` aggiorna solo il testo delle righe che ci sono già (né aggiunge né toglie).

### Tasti nel foglio

**Cosa fa**
- **Home e Fine** portano all'inizio e alla fine della riga che si vede (in una riga lunga che va a capo da sola, del pezzo in cui si trova il cursore), anche subito dopo aver scritto; con Maiuscolo selezionano; **Ctrl+Home** e **Ctrl+Fine** vanno all'inizio e alla fine del foglio.
- **Tab** porta il cursore alla colonna successiva multipla di 4, contando dall'inizio della riga, usando **spazi**: scrivendo normalmente inserisce gli spazi che servono (con una selezione la sostituisce); con la sovrascrittura accesa sposta solo il cursore, allungando la riga con spazi se finisce prima. **Maiuscolo+Tab** esce dal foglio verso il campo precedente.
- **Esc** chiude la tavolozza aperta e, con una selezione a colonna, torna al cursore normale; nel form non fa uscire dalla pagina.
- **Scorciatoie di formattazione disattivate**: Ctrl+B / Ctrl+I / Ctrl+U (anche con Maiuscolo), Ctrl+Maiuscolo+H, Ctrl+Maiuscolo+L / E e Maiuscolo+Invio non fanno niente, né nell'editor né nel browser (Ctrl+U non apre il sorgente della pagina): grassetto, corsivo, sottolineato, evidenziatore e allineamento si scelgono solo dalla barra. **Ctrl+Maiuscolo+R** resta il tasto Ricarica.

**Come è fatta**
- `resources/js/tab-editor/keys.js`: `LineKeys` (Home/Fine gestiti dall'editor, perché il browser sposta il cursore e l'editor lo leggerebbe un attimo dopo, perdendo un tasto premuto subito dopo aver scritto; la riga che si vede si trova con `posAtCoords` al bordo sinistro o destro del paragrafo, all'altezza del cursore), `TabKey` (`TAB_SIZE` = 4; spazi e non tabulazioni, perché nel .docx le tabulazioni cadono in altre posizioni) e `NoFormatKeys` (i tasti vengono "consumati"). Le scorciatoie di allineamento sono tolte da `TextAlign` (non bloccate), così Ctrl+Maiuscolo+R arriva al browser; l'evidenziatore non ha scorciatoie.

---

## 3. Codice dell'editor (`resources/js/tab-editor.js` e `resources/js/tab-editor/`)

### Cosa fa
- L'editor si carica solo nelle pagine del form. La preparazione all'apertura (barra, accordatura, righe automatiche, sistemazione degli a capo dei brani salvati) non conta mai come una modifica.

### Come è fatta
`resources/js/tab-editor.js` crea l'editor Tiptap con le sue estensioni, copia il documento nel campo nascosto `tab` e collega i pezzi della cartella `resources/js/tab-editor/` (un file per funzione, ognuno con in cima il commento che lo spiega). Vite li unisce nel file compilato dell'editor.

| File | Contenuto |
|---|---|
| `auto-lines.js` | Righe automatiche: `AutoLine` (attributi `auto` / `autoText`, blocco del testo) e `setupAutoLines` (aggiornamento dai campi) |
| `lines.js` | Una riga = un paragrafo (`OneLinePerParagraph`, `splitHardBreaks`) e righe vuote (`EmptyLineFont`) |
| `keys.js` | Scorciatoie disattivate (`NoFormatKeys`), Home/Fine (`LineKeys`), Tab (`TabKey`) |
| `overwrite.js` | Sovrascrittura (`Overwrite`) |
| `column-select.js` | Selezione a colonna (`ColumnSelect`) |
| `page-break.js` | Interruzione di pagina (`PageBreak`) e impaginazione nell'editor (`createPagination`, con `resources/js/tab-pages.js`) |
| `paste.js` | Testo incollato (`createPaste`) |
| `toolbar.js` | Barra di formattazione e finestra "Info pulsanti" (`setupToolbar`) |
| `staff.js` | Menu delle accordature e tabulatura vuota (`setupStaff`, `staffLines`) |
| `leave-guard.js` | Uscita con modifiche non salvate (`setupLeaveGuard`); Ctrl+S e un solo invio (`setupSaveKey`) |

L'ordine in `tab-editor.js` conta: prima si crea l'editor, poi si collegano barra, accordatura e righe automatiche, poi si sistemano gli a capo dei brani salvati e solo alla fine `setupLeaveGuard` prende la "fotografia" del form.
