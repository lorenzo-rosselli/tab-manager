# Prove a mano prima di ogni release

Cartella **solo per lo sviluppo** (esclusa dagli ZIP di GitHub, come tutta la cartella `tests`).

Queste prove coprono quello che i test automatici non possono provare: gli script di Windows usati davvero
(collegamento, finestra di Edge, lucchetti, aggiornamento, disinstallazione) e le funzioni che chiamano GitHub.
Si fanno prima di pubblicare una Release. Se una prova non va, la Release aspetta.

## Prima di tutto: i test automatici

- [ ] Test del server: dalla cartella `tests`, `npm test` (vedi `tests/README.md`).
- [ ] Test dell'interfaccia: `npm run build` nella cartella principale, poi dalla cartella `tests/ui`, `npm test`.
- [ ] Test degli script di Windows: in PowerShell, dalla cartella principale, `Invoke-Pester tests\windows`.

## Dove fare le prove

Le prove 1–9 si fanno su una **installazione da ZIP**, non sulla cartella del progetto: sul computer di
sviluppo (cartella con `.git`) l'aggiornamento automatico non parte mai.

- Scarica da GitHub lo ZIP della Release **precedente** (Releases → Assets → "Source code (zip)"),
  sbloccalo (tasto destro → Proprietà → Sblocca) ed estrailo in una cartella di prova, per esempio
  `C:\TabManager-prova`.
- L'installazione di prova usa lo stesso archivio dei brani del progetto (`Documenti\Tab Manager`): prima di
  iniziare scarica un backup dal menu Opzioni, così puoi tornare indietro.

## 1. Installazione

- [ ] Doppio clic su `Installa Tab Manager.cmd`: la finestra nera si chiude da sola e l'app si apre.
- [ ] Sul desktop c'è il collegamento "Tab Manager" con l'icona dell'app.
- [ ] Nella cartella `Documenti\Tab Manager\Backup` c'è una copia "prima dell'aggiornamento" (solo se
      l'archivio esisteva già).

## 2. Avvio

- [ ] Doppio clic sul collegamento: compare subito la finestrella "Tab Manager" con i passaggi ("Avvio del
      server", "Apertura della finestra"), poi la finestra dell'app, **davanti alle altre** e al centro dello
      schermo.
- [ ] La finestra non ha barra degli indirizzi; il titolo è "Tab-Manager v.…" con la versione.
- [ ] Nessuna finestra nera del terminale, in nessun momento.

## 3. Una sola finestra

- [ ] Con l'app chiusa, clic sul collegamento tre volte di fila: si apre **una** finestra.
- [ ] Con l'app aperta, clic sul collegamento: non si apre una seconda finestra, quella esistente viene davanti.
- [ ] Riduci l'app a icona, poi clic sul collegamento: la finestra torna su e viene davanti.

## 4. Chiudere e riaprire subito

- [ ] Chiudi l'app con la X e riaprila subito dal collegamento (entro un secondo): si apre normalmente, senza la
      pagina di errore "127.0.0.1 ha rifiutato la connessione".
- [ ] Chiudi l'app: dopo qualche secondo in Gestione attività non resta nessun `node.exe` dell'app.

## 5. Senza Internet

- [ ] Stacca Internet e apri l'app: si apre in pochi secondi come sempre.
- [ ] Opzioni → "Cerca aggiornamenti": messaggio "Impossibile cercare gli aggiornamenti…", con OK.
- [ ] Opzioni → "Info aggiornamenti": l'elenco salvato con l'avviso "Elenco non aggiornato…" (oppure il
      messaggio di errore, se non c'è mai stato un elenco).

## 6. Aggiornamento automatico

Serve una Release più nuova di quella installata nella cartella di prova (di solito quella che stai per
pubblicare: pubblicala e fai la prova subito; se qualcosa non va, la correggi con una patch).

- [ ] Il pulsante "Aggiornamento disponibile" compare entro qualche istante dall'apertura.
- [ ] Cliccalo, poi "Sì": l'app si chiude, compare la finestrella "Aggiornamento di Tab Manager in corso" con
      la versione e i passaggi, nessuna finestra nera.
- [ ] Alla fine "Tab Manager aggiornato!", poi l'app si riapre da sola con la finestra "Tab-Manager aggiornato
      alla versione …!" e le note della Release.
- [ ] Il titolo della finestra mostra la nuova versione; i brani ci sono tutti.
- [ ] In `Documenti\Tab Manager\Backup` c'è la copia "prima dell'aggiornamento".
- [ ] Riaprendo l'app, la finestra delle note non compare più.

## 7. Aggiornamento non riuscito

- [ ] Ripeti la prova 6 da una cartella di prova nuova e, durante "installazione della nuova versione (qualche
      minuto)", stacca Internet. La finestrella diventa "Aggiornamento non riuscito – ripristino della versione
      precedente", poi un messaggio spiega l'errore e dice dov'è il registro; premendo OK si apre l'app alla
      versione precedente, con i brani. (Se npm riesce lo stesso perché usa i file già scaricati, la prova non
      vale: riprova cancellando prima la cartella `node_modules` della copia di prova.)
- [ ] Il pulsante "Aggiornamento disponibile" c'è ancora: si può riprovare.

## 8. Backup e ripristino

- [ ] Opzioni → "Scarica backup": lo ZIP contiene `Brani`, `database.sqlite` e `LEGGIMI.txt`, che si legge bene
      nel Blocco note.
- [ ] Opzioni → "Ripristina backup" con quello ZIP: conferma, poi la Libreria con "Backup ripristinato: N brani.".
- [ ] Ripristina un file che non è un backup (per esempio un .docx rinominato in .zip): messaggio di errore e
      brani invariati.

## 9. Disinstallazione

- [ ] Doppio clic su `Disinstalla Tab Manager.cmd`, rispondi N: non cambia niente e la finestra si chiude.
- [ ] Rilancialo con l'app aperta e rispondi S: l'app si chiude, il collegamento sul desktop sparisce, compare il
      riepilogo con il percorso dei brani e della cartella da cancellare.
- [ ] In `Documenti\Tab Manager\Backup` c'è la copia "prima della disinstallazione"; l'archivio dei brani c'è ancora.
- [ ] `%LOCALAPPDATA%\TabManager` non c'è più (o contiene solo file non dell'app).

## 10. File e stampa (sulla cartella del progetto o sull'installazione)

- [ ] "Scarica .pdf" e "Scarica .docx" di un brano con colori, evidenziatori e un'interruzione di pagina: i file
      si aprono e assomigliano al foglio.
- [ ] "Stampa": si apre la finestra di stampa del browser, senza intestazione e piè di pagina.

## 11. Modalità leggio (sulla cartella del progetto o sull'installazione)

- [ ] Nell'anteprima di un brano lungo, l'icona del leggio: il foglio riempie la finestra, se ne vede mezza pagina.
- [ ] Avvia con la barra spaziatrice: il conto alla rovescia parte da 45 secondi; poi lascia scorrere qualche minuto
      senza toccare niente: lo scorrimento è fluido e lo schermo non si spegne né si blocca (anche con un tempo di spegnimento dello schermo breve).
- [ ] Le cinque velocità (− e +) e lo zoom (Ctrl − e Ctrl +) sono adatti a suonare; c'è una sola barra di scorrimento; i comandi spariscono mentre scorre e tornano muovendo il mouse.
