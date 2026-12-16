# Tab Manager

Tab Manager è una piccola applicazione per **scrivere, archiviare, stampare ed esportare tabulature** per basso, chitarra e i testi per voce (anche con gli accordi).

Non cerca e non genera le tabulature da sola: le scrivi o le incolli tu su un **foglio** che è già il documento finale, in formato A4. L'app le tiene in archivio, le stampa e le esporta in **.pdf** (pronto da stampare o condividere) o in **.docx** (da modificare con Word).

È un'app personale: sul tuo computer, senza account e funziona anche senza Internet.

## Requisiti

- Windows 10 o 11.
- Microsoft Edge, già presente in Windows: l'app si apre in una sua finestra di Edge.
- Internet, solo per l'installazione e per gli aggiornamenti.

## Installazione

1. In questa pagina di GitHub: **Code → Download ZIP**.
2. **Prima di estrarre**: tasto destro sullo ZIP → **Proprietà** → spunta **Annulla blocco** → **OK**.
   Senza questo passo Windows può bloccare l'installazione.
3. Tasto destro sullo ZIP → **Estrai tutto**, nella cartella in cui vuoi tenere l'app.
   Meglio una cartella **fuori da OneDrive**, per esempio `C:\TabManager` (evita il Desktop o i Documenti se sono sincronizzati con OneDrive).
4. Nella cartella estratta, doppio clic su **`Installa Tab Manager.cmd`**.
   Ci vogliono pochi minuti: se manca, installa anche **Node.js** (Windows chiede una conferma). Alla fine crea il collegamento **Tab Manager** sul desktop e apre l'app.
   Se tutto va bene la finestra si chiude da sola; se qualcosa non va resta aperta con il messaggio di errore.
5. Da qui in poi apri l'app dal collegamento **Tab Manager** sul desktop.

## Primi passi

1. **Nuovo brano**: premi il pulsante giallo **+** in alto a destra.
2. Compila **Artista originale**, **Titolo**, **Strumento** e, se vuoi, **Il mio gruppo**.
3. **Scrivi o incolla** la tabulatura nel foglio. La barra sopra il foglio ha i comandi di un programma di videoscrittura (font, dimensione, grassetto, colori, allineamento) e alcuni pensati speciali per facilitarti a scrivere le tabulature. 
L'icona **"i"** accanto a "Tabulatura" spiega questi pulsanti e tutte le scorciatoie da tastiera.
4. **Salva** una volta terminato il lavoro.
5. Nell'elenco dei brani (la **Libreria**) puoi cercare, ordinare per colonna e, per ogni brano, aprirlo, modificarlo, stamparlo, scaricarlo o eliminarlo. Con le spunte all'inizio delle righe selezioni più brani: li stampi o li scarichi tutti insieme (un solo PDF, oppure uno ZIP di file .docx) o li elimini.
6. **Mentre suoni**: nella pagina del brano, l'icona del **leggio** (in alto a destra del foglio) lo mostra grande nella finestra e lo fa scorrere da solo, dopo 45 secondi per darti il tempo di prepararti. Barra spaziatrice per avviare e fermare, **−** e **+** per le cinque velocità, **Ctrl −** e **Ctrl +** per rimpicciolire o ingrandire il foglio, **Esc** per uscire.

## I tuoi brani e i backup

I brani sono salvati nella cartella **`Documenti\Tab Manager`**, fuori dalla cartella dell'app: puoi aggiornare, reinstallare o disinstallare l'app senza perderli. Se la cartella Documenti è sincronizzata con OneDrive, finiscono anche nel cloud.

**Copie automatiche**: l'app ne fa una nella cartella `Documenti\Tab Manager\Backup` prima di ogni aggiornamento e prima della disinstallazione (tiene le ultime 30).

**Scaricare un backup**: menu **Opzioni** → **Scarica backup**. Ottieni uno ZIP con tutti i brani in .docx e l'archivio completo per il ripristino.

**Ripristinare un backup**: menu **Opzioni** → **Ripristina backup**, e scegli lo ZIP scaricato oppure una copia automatica (`.sqlite`) della cartella `Documenti\Tab Manager\Backup`. Dopo la conferma i brani attuali vengono sostituiti da quelli del backup; prima l'app fa comunque una copia di quelli attuali.

**Ripristinare a mano** (per esempio se passi a un altro computer):
1. chiudi Tab Manager;
2. apri `Documenti\Tab Manager`
3. copia lì il file `database.sqlite` del backup al posto di quello presente (una copia automatica della cartella `Backup` va rinominata in `database.sqlite`);
4. riavvia Tab Manager.

## Aggiornamento

Quando esce una nuova versione, in alto a destra compare un'icona che ti avvisa che è **presente un nuovo aggiornamento**. Puoi anche controllare a mano: **Opzioni** → **Cerca aggiornamenti**.

Se c'è una versione nuova e scegli **Sì**, l'app si chiude, si aggiorna e si riapre, mostrando le novità. Non spegnere il computer nel frattempo. I brani non vengono toccati ma prima di aggiornare l'app genera una copia di backup in `Documenti\Tab Manager\Backup`. Se l'aggiornamento non riesce, torna alla versione di prima.

Per aggiornare a mano: scarica il nuovo ZIP, sbloccalo, estrailo al posto della cartella vecchia e fai doppio clic su **`Installa Tab Manager.cmd`**. Non serve disinstallare.

## Disinstallazione

1. Nella cartella dell'app, doppio clic su **`Disinstalla Tab Manager.cmd`** e conferma con **S**.
   L'app viene chiusa, i brani vengono copiati in `Documenti\Tab Manager\Backup` e i collegamenti vengono tolti.
2. Alla fine un messaggio dice dove sono i brani e dov'è la cartella dell'app: premi OK e **cancella la cartella dell'app** da Esplora file.

**I brani non vengono mai cancellati**: restano in `Documenti\Tab Manager`. Se reinstalli, li ritrovi com'erano; se vuoi davvero eliminarli, cancella tu quella cartella.

Node.js resta installato, perché può servire ad altri programmi. Se vuoi toglierlo: Impostazioni → App → App installate → **Node.js** → Disinstalla.

## Se qualcosa non va

- **Cliccando `Installa Tab Manager.cmd` non succede niente, o Windows dice che è stato bloccato**: lo ZIP non era stato sbloccato. Cancella la cartella estratta e ripeti dal punto 2 dell'installazione.
- **L'installazione dà errori e la cartella dell'app è dentro OneDrive**: sposta la cartella fuori da OneDrive, per esempio in `C:\TabManager`, e rilancia `Installa Tab Manager.cmd`. I brani non si perdono.
- **L'installazione si ferma con un errore**: la finestra resta aperta con il messaggio. Fai una foto e mandala a chi ti ha dato l'app.
- **Il collegamento non apre l'app**: rilancia `Installa Tab Manager.cmd`.
- **Compare "Il server dell'app non si è avviato"**: chiudi tutte le finestre di Tab Manager e riprova; se succede ancora, rilancia `Installa Tab Manager.cmd`. I dettagli dell'errore sono nel file `storage\logs\tab-manager.log`, nella cartella dell'app.
- **Un aggiornamento non è riuscito**: l'app resta alla versione di prima e si può riprovare. I dettagli sono nel file `%LOCALAPPDATA%\TabManager\aggiornamento.log`.
