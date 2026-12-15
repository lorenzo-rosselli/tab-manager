/*
|--------------------------------------------------------------------------
| Form del brano: uscita con modifiche non salvate e salvataggio
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
| - setupLeaveGuard: Annulla con modifiche non salvate chiede conferma (finestra #discard-changes); dopo un
|   errore di validazione il form conta sempre come modificato. Indietro apre la stessa finestra, Ricarica
|   (F5, Ctrl+R) la finestra #reload-page; chiudendo la finestra dell'app chiede conferma il browser
|   (beforeunload). Un file trascinato sulla pagina non viene aperto.
| - setupSaveKey: Ctrl+S salva; un solo invio del form (Ctrl+S due volte di fila non crea due brani).
*/

// Uscita dal form con modifiche non salvate. Va chiamata a form pronto: la "fotografia" del form
// presa qui è quella con cui si confronta lo stato attuale.
export function setupLeaveGuard(editor, form) {
    // "Fotografia" del form: tutti i campi (tranne _method e il campo nascosto del foglio) e il documento dell'editor.
    // Il foglio si confronta con getJSON() e non con il campo nascosto, così scrivere e poi annullare
    // con Ctrl+Z non conta come modifica.
    const formState = () => JSON.stringify([
        [...new FormData(form)].filter(([name]) => !['_method', 'tab'].includes(name)),
        editor.getJSON(),
    ]);
    const initialState = formState(); // presa qui, dopo la preparazione del form (es. corde proposte)
    // Pagina tornata per un errore di validazione (data-unsaved): quello che contiene non è ancora
    // salvato, quindi vale come modificata anche se non si tocca niente.
    const unsavedOnOpen = form.hasAttribute('data-unsaved');
    const isChanged = () => unsavedOnOpen || formState() !== initialState;
    const cancelLink = document.getElementById('form-cancel');
    const discardDialog = document.getElementById('discard-changes');
    let leaving = false; // si esce apposta: salvando o con "Esci senza salvare"

    // Annulla: se qualcosa è cambiato, invece di uscire apre la finestra di conferma.
    cancelLink?.addEventListener('click', (event) => {
        if (discardDialog && isChanged()) {
            event.preventDefault();
            discardDialog.showPopover();
        }
    });
    discardDialog?.querySelector('a')?.addEventListener('click', () => {
        leaving = true;
    });
    form.addEventListener('submit', () => {
        leaving = true;
    });

    // Indietro (Alt+Freccia sinistra, tasto "indietro" del mouse): il browser non lascia intercettarlo
    // direttamente, quindi appena aperta la pagina si aggiunge alla cronologia un passo "di guardia" con lo
    // stesso indirizzo. Indietro torna dalla guardia al form senza lasciare la pagina (evento popstate): senza
    // modifiche si va alla pagina di prima del form; con modifiche si rimette la guardia e si apre la finestra
    // di Annulla (#discard-changes), dove "Esci senza salvare" torna indietro nella cronologia invece di
    // aprire l'indirizzo di Annulla.
    // Ricaricando la pagina (F5) si riparte dalla guardia, e dietro resta il passo del form di prima:
    // "depth" conta questi passi in più, così Indietro arriva sempre alla pagina di prima con un solo clic.
    const depth = history.state?.tabGuard ? (history.state.depth ?? 0) + 1 : 0;
    const guard = () => history.pushState({ tabGuard: true, depth }, '');
    history.replaceState({ tabForm: true, depth }, '');
    guard();

    // Le finestre aperte da Indietro o Ricarica prendono il focus (la finestra, non un pulsante, così non
    // compare il contorno): con il foglio attivo, Esc lo userebbe il foglio e la finestra non si chiuderebbe.
    // Chiusa la finestra senza uscire, il cursore torna nel foglio se era lì.
    const openDialog = (dialog) => {
        if (dialog.matches(':popover-open')) {
            return;
        }
        const backToSheet = editor.view.hasFocus();
        dialog.showPopover();
        dialog.focus({ preventScroll: true });
        const onToggle = (event) => {
            if (event.newState !== 'closed') {
                return;
            }
            dialog.removeEventListener('toggle', onToggle);
            if (backToSheet && !leaving) {
                editor.view.focus();
            }
        };
        dialog.addEventListener('toggle', onToggle);
    };
    let backPending = false; // la finestra di Annulla è stata aperta da Indietro
    window.addEventListener('popstate', () => {
        if (leaving) {
            return;
        }
        if (isChanged()) {
            guard();
            backPending = true;
            openDialog(discardDialog);
        } else {
            leaving = true;
            history.go(-(depth + 1));
        }
    });
    discardDialog.addEventListener('toggle', (event) => {
        if (event.newState === 'closed') {
            backPending = false;
        }
    });
    discardDialog.querySelector('a').addEventListener('click', (event) => {
        if (backPending) {
            event.preventDefault();
            history.go(-(depth + 2)); // la guardia, il form (e i suoi passi rimasti da un F5) e si arriva prima
        }
    });

    // Ricarica (F5, Ctrl+R, anche con Maiuscolo o Ctrl+F5): con modifiche, invece di ricaricare si apre la
    // finestra #reload-page.
    const reloadDialog = document.getElementById('reload-page');
    window.addEventListener('keydown', (event) => {
        const reload = event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r' && !event.altKey);
        if (!reload || leaving || !isChanged()) {
            return;
        }
        event.preventDefault();
        openDialog(reloadDialog);
    }, true);
    reloadDialog.querySelector('[data-reload]').addEventListener('click', () => {
        leaving = true;
        window.location.reload();
    });

    // Un file trascinato sulla pagina non viene aperto (il browser lascerebbe il form per mostrarlo).
    // Il testo trascinato nel foglio funziona come sempre.
    const hasFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');
    ['dragover', 'drop'].forEach((type) => window.addEventListener(type, (event) => {
        if (hasFiles(event)) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'none';
        }
    }, true));

    // Chiudendo la finestra dell'app (X, Alt+F4, Ctrl+W) con modifiche non salvate chiede conferma il
    // browser, con la sua finestra: le pagine non possono sostituirla. La mostra solo se nella pagina si
    // è già cliccato o scritto qualcosa.
    window.addEventListener('beforeunload', (event) => {
        if (!leaving && isChanged()) {
            event.preventDefault();
            event.returnValue = ''; // per i browser che non guardano preventDefault
        }
    });
    // Tornando alla pagina con Indietro (dalla cache del browser) si può uscire di nuovo normalmente.
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            leaving = false;
        }
    });
}

// Ctrl+S (Cmd+S su Mac) nel form: invia il form come il pulsante Salva. L'ascoltatore è sulla finestra in fase
// di cattura, così arriva per primo anche con il cursore nel foglio, e preventDefault impedisce al browser di
// aprire la finestra di salvataggio della pagina.
export function setupSaveKey() {
    const saveButton = document.getElementById('form-save');

    if (saveButton) {
        // Un solo invio: Ctrl+S premuto due volte di fila (o tenuto premuto), oppure Salva e poi Ctrl+S,
        // creerebbero due brani uguali. Dopo il primo invio gli altri si ignorano finché la pagina non cambia;
        // tornando alla pagina con Indietro (dalla cache del browser) si può salvare di nuovo.
        let submitted = false;
        saveButton.form.addEventListener('submit', (event) => {
            if (submitted) {
                event.preventDefault();
                return;
            }
            submitted = true;
        });
        window.addEventListener('pageshow', (event) => {
            if (event.persisted) {
                submitted = false;
            }
        });

        window.addEventListener('keydown', (event) => {
            if (event.key.toLowerCase() !== 's' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
                return;
            }
            event.preventDefault();
            saveButton.form.requestSubmit(saveButton);
        }, true);
    }
}
