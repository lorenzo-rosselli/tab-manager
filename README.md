# Tab Manager

Tab Manager è una piccola applicazione per scrivere, archiviare, stampare ed esportare in file .pdf e .docx tabulature per basso e chitarra e parti per voce.

L'app non cerca e non genera le tabulature da sola. È l'utente che le scrive o le incolla su un foglio che è già il documento .docx finale, e l'app le salva in un archivio, le stampa (pulsante con la stampante, nell'elenco e nell'anteprima del brano) e le esporta (pulsante con la freccia in giù: si sceglie .pdf, pronto da stampare o da condividere, oppure .docx, da modificare).

## Installazione (Windows 10/11)

1. In questa pagina di GitHub: **Code → Download ZIP**.
2. **Prima di estrarre**: tasto destro sullo ZIP → **Proprietà** → spunta **Sblocca** → **OK**.
   Windows segna i file scaricati da Internet e, con Smart App Control attivo, impedirebbe di avviare l'installazione.
3. Tasto destro sullo ZIP → **Estrai tutto**, nella cartella in cui vuoi tenere l'app.
   Meglio una cartella **fuori da OneDrive**, per esempio `C:\TabManager`: se la Scrivania o i Documenti sono sincronizzati con OneDrive, evita di estrarla lì.
4. Nella cartella estratta, doppio clic su **`Installa Tab Manager.cmd`**.
   Una finestra mostra i passi; ci vogliono pochi minuti. L'installazione:
   - installa **Node.js** (con `winget`), se manca o è troppo vecchio: Windows chiede una conferma;
   - scarica le librerie, compila l'interfaccia e prepara l'archivio dei brani (vuoto, la prima volta);
   - crea il collegamento **Tab Manager** sul desktop e nella cartella dell'app, e apre l'app.

   Se tutto va bene la finestra si chiude da sola; se qualcosa non va resta aperta con il messaggio di errore.
5. Da qui in poi si usa solo il collegamento **Tab Manager**: si apre in una finestra dedicata, davanti alle altre. Mentre parte compare per un attimo la finestrella **"Tab Manager"**, che mostra il passaggio in corso (avvio del server, apertura della finestra): basta un clic, cliccare di nuovo non serve.

## I tuoi brani: dove sono e come non perderli

I brani stanno in **`Documenti\Tab Manager\database.sqlite`**, fuori dalla cartella dell'app. Puoi cancellare, riscaricare, aggiornare o disinstallare l'app: i brani restano lì. Se la cartella Documenti è sincronizzata con OneDrive, finiscono anche nel cloud.

**Copie automatiche**, in `Documenti\Tab Manager\Backup`:
- una prima di ogni aggiornamento;
- una prima della disinstallazione.

Si tengono le ultime 30.

**Backup da tenere al sicuro**: menu **Opzioni** (l'ingranaggio in alto a destra) → **Scarica backup**. Scarica uno ZIP con:
- tutti i brani in file `.docx`, da aprire e stampare anche senza Tab Manager;
- il file `database.sqlite`, che serve per il ripristino;
- un `LEGGIMI.txt` con le istruzioni.

Conserva lo ZIP su una chiavetta, nel cloud o mandalo per email a te stesso.

**Ripristinare i brani**: menu **Opzioni** (l'ingranaggio) → **Ripristina backup**, e scegli lo ZIP del backup oppure una copia automatica (`.sqlite`) della cartella `Backup`. Dopo la conferma, l'app sostituisce i brani con quelli del backup. Prima fa una copia dell'archivio attuale in `Backup` ("Backup prima del ripristino"), dopo una copia di quello ripristinato ("Backup di ripristino"). Un file sbagliato o danneggiato viene rifiutato e i brani restano come sono.

**Ripristinare a mano** (per esempio se l'app non si apre):
1. chiudi Tab Manager;
2. apri `Documenti\Tab Manager` (su un computer nuovo: prima installa Tab Manager e aprilo una volta);
3. copia lì il `database.sqlite` del backup, al posto di quello che c'è. Se usi una copia automatica della cartella `Backup`, rinominala in `database.sqlite`;
4. riapri Tab Manager.

**Passare a un altro computer**: installa Tab Manager sul computer nuovo, poi ripristina l'ultimo backup come sopra (oppure copia tutta la cartella `Documenti\Tab Manager`).

## Aggiornamento

Quando su GitHub è stata pubblicata una nuova versione (una **Release**), in alto a destra, prima del pulsante +, compare l'icona con le **frecce che girano** e un pallino giallo (**Aggiornamento disponibile**). Tab Manager controlla appena si apre la finestra, mentre lo stai già usando, e poi ogni 3 minuti. Puoi anche cercare a mano in qualsiasi momento: ingranaggio → **Cerca aggiornamenti**. In entrambi i casi Tab Manager cerca la versione più nuova:
- se c'è, chiede se vuoi scaricarla. Con **Sì** l'app si chiude e compare la finestrella "Aggiornamento di Tab Manager in corso", che mostra il passaggio in corso. Dopo un paio di minuti Tab Manager si riapre da solo, con una finestra che dice a quale versione è arrivato e cosa c'è di nuovo. Non spegnere il computer finché l'aggiornamento non è finito;
- se non c'è, te lo dice. Con **No** o **OK** torni all'app.

Altre cose da sapere:
- I brani non vengono toccati: prima di aggiornare ne fa comunque una copia in `Documenti\Tab Manager\Backup`.
- Senza Internet la ricerca non riesce: te lo dice e puoi riprovare più tardi.
- Se l'aggiornamento non riesce, rimette la versione di prima e mostra un messaggio con l'errore. I dettagli sono nel file `%LOCALAPPDATA%\TabManager\aggiornamento.log`.

Per aggiornare a mano: scarica il nuovo ZIP, sbloccalo, estrailo al posto della cartella vecchia e fai doppio clic su **`Installa Tab Manager.cmd`**. Non serve disinstallare.

## Disinstallare

1. Nella cartella dell'app, doppio clic su **`Disinstalla Tab Manager.cmd`** e conferma con **S**.
   Chiude l'app, fa una copia di sicurezza dei brani in `Documenti\Tab Manager\Backup` e cancella i collegamenti **Tab Manager**.
2. **I brani non vengono mai cancellati**: restano in `Documenti\Tab Manager`, con le copie di sicurezza. Se reinstalli, li ritrovi com'erano. Se vuoi davvero eliminarli, cancella tu quella cartella.
3. Alla fine un messaggio riepiloga dove sono i brani e dov'è la cartella dell'app: premi OK (la finestra nera si chiude da sola) e **cancella la cartella** da Esplora file.

Node.js resta installato, perché può servire ad altri programmi. Se vuoi toglierlo: Impostazioni → App → App installate → **Node.js** → Disinstalla.

## Se qualcosa non va

- **Non si apre niente cliccando `Installa Tab Manager.cmd`, oppure Windows dice che è stato bloccato**: lo ZIP non era stato sbloccato. Cancella la cartella estratta e ripeti dal punto 2.
- **L'installazione dà errori e la cartella dell'app è dentro OneDrive** (per esempio sulla Scrivania sincronizzata): sposta la cartella fuori da OneDrive, per esempio in `C:\TabManager`, e rilancia `Installa Tab Manager.cmd`. I brani non si perdono: sono in `Documenti\Tab Manager`.
- **L'installazione si ferma con un errore**: la finestra resta aperta con il messaggio. Fai una foto e mandala a chi ti ha dato l'app.
- **Il collegamento non apre la finestra**: rilancia `Installa Tab Manager.cmd`.
- **Compare "Il server dell'app non si è avviato"**: i dettagli dell'errore sono nel file `storage\logs\tab-manager.log`, nella cartella dell'app. Chiudi tutte le finestre di Tab Manager e riprova; se succede ancora, rilancia `Installa Tab Manager.cmd`.
