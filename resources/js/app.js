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
| Menu Opzioni (ingranaggio nell'intestazione): contiene l'interruttore del tema e "Controllo
| Aggiornamenti"; si chiude cliccando fuori o con Esc.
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
        if (optionsMenu.open && !optionsMenu.contains(event.target)) {
            optionsMenu.open = false;
        }
    });
    document.addEventListener('keydown', (event) => {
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
        if (document.querySelector('[popover]:popover-open')) {
            return; // la modale aperta la chiude il browser
        }

        window.location.href = escapeTarget.dataset.escapeTo;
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
