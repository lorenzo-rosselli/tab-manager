/*
|--------------------------------------------------------------------------
| JavaScript comune a tutte le pagine: interruttore del tema e tasto Esc
|--------------------------------------------------------------------------
|
| Interruttore del tema (chiaro / scuro)
|--------------------------------------------------------------------------
| Cambia subito il tema mettendo o togliendo la classe "dark" su <html> (senza ricaricare la pagina,
| così nel form non si perde quello che si sta scrivendo) e salva la scelta nel cookie "theme":
| alla pagina successiva è il server (layouts/app.blade.php) a scrivere già la classe giusta.
|
| Menu Opzioni (ingranaggio nell'intestazione, non nel form): contiene l'interruttore del tema e
| "Cerca aggiornamenti"; si chiude cliccando fuori o con Esc.
|
| Cerca aggiornamenti: apre la finestra layouts/_update-check.blade.php, chiede al server se su
| GitHub c'è una Release più nuova (GET /updates/check) e mostra l'esito. Con "Sì" chiede al server
| di avviare l'aggiornamento (POST /updates/install): il server lascia la richiesta a
| windows\tab-manager.ps1, che chiude questa finestra dell'app e avvia l'aggiornamento.
|
| Tasto Esc: nelle pagine con un elemento data-escape-to (l'anteprima del brano) porta a quell'indirizzo.
| Se è aperta la finestra di conferma dell'eliminazione, Esc chiude solo quella.
| Nel form Esc non fa uscire (si perderebbero le modifiche): chiude solo le tavolozze (resources/js/tab-editor.js).
|
| Finestra "Tab-Manager aggiornato...": la pagina la contiene solo dopo un aggiornamento automatico
| (layouts/_update-notes.blade.php) e qui si apre da sola. I link delle note si aprono in un'altra
| finestra, così quella dell'app resta su Tab Manager.
*/

const toggle = document.getElementById('theme-toggle');

if (toggle) {
    toggle.addEventListener('click', () => {
        const root = document.documentElement;
        const dark = !root.classList.contains('dark');

        root.classList.toggle('dark', dark);
        root.classList.toggle('scheme-dark', dark);   // barre di scorrimento e controlli del browser
        root.classList.toggle('scheme-light', !dark);
        toggle.setAttribute('aria-checked', dark ? 'true' : 'false');

        document.cookie = `theme=${dark ? 'dark' : 'light'}; path=/; max-age=31536000; SameSite=Lax`; // 1 anno
    });
}

// Menu Opzioni (ingranaggio nell'intestazione, <details>): si chiude cliccando fuori o con Esc.
// Esc chiude solo il menu: nell'anteprima non torna all'elenco, nel form non chiude le tavolozze.
const optionsMenu = document.getElementById('options-menu');

if (optionsMenu) {
    document.addEventListener('click', (event) => {
        // I clic nella finestra degli aggiornamenti non chiudono il menu: con "No" o "OK" si torna lì.
        if (optionsMenu.open && !optionsMenu.contains(event.target) && !event.target.closest('dialog')) {
            optionsMenu.open = false;
        }
    });
    document.addEventListener('keydown', (event) => {
        if (document.querySelector('dialog[open]')) {
            return; // Esc va alla finestra aperta
        }
        if (event.key === 'Escape' && optionsMenu.open && !event.isComposing) {
            event.preventDefault();
            optionsMenu.open = false;
            optionsMenu.querySelector('summary').focus();
        }
    });
}

const escapeTarget = document.querySelector('[data-escape-to]');

if (escapeTarget) {
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) {
            return;
        }
        if (document.querySelector('[popover]:popover-open, dialog[open]')) {
            return; // la modale aperta la chiude il browser
        }

        window.location.href = escapeTarget.dataset.escapeTo;
    });
}

// Finestra "Cerca aggiornamenti" (layouts/_update-check.blade.php).
const updateDialog = document.getElementById('update-dialog');
const checkUpdates = document.getElementById('check-updates');

if (updateDialog && checkUpdates) {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content ?? '';
    const busy = ['searching', 'starting']; // stati in cui la finestra non si può chiudere
    let state = null;
    let notStarted = null;

    // Mostra solo la sezione dello stato scelto, con i suoi testi, e apre la finestra.
    const show = (name, texts = {}) => {
        state = name;
        updateDialog.querySelectorAll('[data-state]').forEach((section) => {
            section.hidden = section.dataset.state !== name;
        });
        const section = updateDialog.querySelector(`[data-state="${name}"]`);
        Object.entries(texts).forEach(([key, text]) => {
            section.querySelectorAll(`[data-${key}]`).forEach((element) => { element.textContent = text; });
        });
        if (!updateDialog.open) {
            updateDialog.showModal();
        }
        section.querySelector('[autofocus]')?.focus();
    };

    // La ricerca dura almeno un attimo, così la finestra non lampeggia.
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    updateDialog.addEventListener('cancel', (event) => {
        if (busy.includes(state)) {
            event.preventDefault(); // Esc non chiude durante la ricerca o l'avvio dell'aggiornamento
        }
    });
    updateDialog.querySelectorAll('[data-close]').forEach((button) => {
        button.addEventListener('click', () => updateDialog.close()); // No / OK: si torna al menu Opzioni
    });

    checkUpdates.addEventListener('click', async () => {
        show('searching');
        try {
            const [response] = await Promise.all([
                fetch(updateDialog.dataset.checkUrl, { headers: { Accept: 'application/json' } }),
                pause(800),
            ]);
            if (!response.ok) {
                throw new Error(response.statusText);
            }
            const result = await response.json();

            if (result.development) {
                show('development', {
                    message: result.latest ? `L'ultima versione pubblicata è la ${result.latest}.` : 'Non ci sono versioni pubblicate.',
                });
            } else if (result.available) {
                show('found', { version: result.latest });
            } else {
                show('latest', {
                    message: result.current ? `Tab Manager è aggiornato: la versione ${result.current} è l'ultima.` : 'Non ci sono aggiornamenti disponibili.',
                });
            }
        } catch {
            show('error');
        }
    });

    updateDialog.querySelector('[data-install]').addEventListener('click', async () => {
        show('starting');
        try {
            const response = await fetch(updateDialog.dataset.installUrl, {
                method: 'POST',
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrf },
            });
            if (!response.ok) {
                throw new Error(response.statusText);
            }
            // windows\tab-manager.ps1 trova la richiesta entro un paio di secondi e chiude la finestra.
            // Se dopo 20 secondi è ancora aperta, l'app non è stata aperta dal collegamento.
            clearTimeout(notStarted);
            notStarted = setTimeout(() => show('not-started'), 20000);
        } catch {
            show('error');
        }
    });
}

// Ctrl+S (Cmd+S su Mac) non deve mai aprire la finestra "Salva con nome" del browser, in nessuna pagina.
// Nelle pagine del form il tasto salva il brano (vedi resources/js/tab-editor.js).
window.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 's' && (event.ctrlKey || event.metaKey) && !event.altKey) {
        event.preventDefault();
    }
}, true);

const updateNotes = document.getElementById('update-notes');

if (updateNotes) {
    updateNotes.querySelectorAll('a[href]').forEach((link) => {
        link.target = '_blank';
        link.rel = 'noopener';
    });
    updateNotes.showPopover();
}
