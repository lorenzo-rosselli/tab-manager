/*
|--------------------------------------------------------------------------
| JavaScript comune a tutte le pagine: interruttore del tema e tasto Esc
|--------------------------------------------------------------------------
|
| Interruttore del tema (chiaro / scuro)
|--------------------------------------------------------------------------
| Cambia subito il tema mettendo o togliendo la classe "dark" su <html> (senza ricaricare la pagina,
| così nel form non si perde quello che si sta scrivendo) e salva la scelta nel cookie "theme":
| alla pagina successiva è il server (server/views/layout.js) a scrivere già la classe giusta.
| Subito dopo chiede al server di ricopiare il cookie nel file letto dalla finestrella di avvio di
| Windows (GET /theme/sync), così anche quella ha il tema scelto.
|
| Menu Opzioni (ingranaggio nell'intestazione, non nel form): contiene l'interruttore del tema,
| "Scarica backup", "Ripristina backup", "Info aggiornamenti" e "Cerca aggiornamenti"; si chiude cliccando fuori o con Esc.
|
| Aggiornamento disponibile (icona con le frecce nell'intestazione, prima di "Nuovo brano"): c'è solo
| quando su GitHub è uscita una versione più nuova. Il server la mostra già nella pagina; da qui la
| si aggiorna in background (GET /updates/refresh) quando l'elenco salvato ha più di 3 minuti (anche
| appena aperta la finestra: all'avvio non si cerca), e poi ogni 3 minuti finché la pagina resta aperta. Un errore non cambia niente.
|
| Cerca aggiornamenti (l'icona "Aggiornamento disponibile" o la voce del menu Opzioni): apre la finestra della ricerca (server/views/updates.js), chiede al server se su
| GitHub c'è una Release più nuova (GET /updates/check) e mostra l'esito. Con "Sì" chiede al server
| di avviare l'aggiornamento (POST /updates/install): il server lascia la richiesta a
| windows\tab-manager.ps1, che chiude questa finestra dell'app e avvia l'aggiornamento.
|
| Ripristina backup (menu Opzioni): sceglie il file (ZIP di "Scarica backup" o .sqlite), chiede conferma
| nella sua finestra (server/views/restore.js) e lo invia al server (POST /backup/restore), che sostituisce
| l'archivio dopo averne fatto una copia; poi si va alla Libreria.
|
| Info aggiornamenti: apre la sua finestra (server/views/updates.js) e solo allora chiede al
| server tutte le Release con le note (GET /updates/notes); le scrive dalla più recente, separate
| da una linea orizzontale. Dopo la prima volta l'elenco resta in memoria finché la pagina è aperta.
|
| Tasto Esc: nelle pagine con un elemento data-escape-to (l'anteprima del brano) porta a quell'indirizzo.
| Se è aperta la finestra di conferma dell'eliminazione, Esc chiude solo quella.
| Nel form Esc non fa uscire (si perderebbero le modifiche): chiude solo le tavolozze (resources/js/tab-editor/toolbar.js).
|
| Menu "Scarica / esporta": si apre e si chiude da solo (popover di HTML); qui si chiude dopo aver scelto
| il formato.
|
| Stampa (pulsanti data-print, nella Libreria e nell'anteprima): carica la pagina di stampa del brano
| in un riquadro invisibile e, quando è pronta, apre la finestra di stampa del browser per quella
| pagina. Si resta sulla pagina in cui si è.
|
| Finestra "Tab-Manager aggiornato...": la pagina la contiene solo dopo un aggiornamento automatico
| (server/views/updates.js) e qui si apre da sola. I link delle note si aprono in un'altra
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
        fetch(toggle.dataset.syncUrl).catch(() => {}); // se non riesce, lo ricopia comunque la prossima pagina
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
    // "Scarica backup": il file arriva e la pagina resta, quindi il menu si chiude da solo.
    document.getElementById('download-backup')?.addEventListener('click', () => {
        optionsMenu.open = false;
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

// Tornando dalla modalità leggio (con Indietro o con Esc / ✕ del leggio) il browser rimette il focus
// sull'icona del leggio e, dopo un tasto, la mostra con il contorno del focus: lo si toglie.
window.addEventListener('pageshow', () => {
    if (document.activeElement?.id === 'music-stand-open') {
        document.activeElement.blur();
    }
});

// Pulsante "Aggiornamento disponibile": stato aggiornato in background. data-refresh-in dice fra quanti
// secondi l'elenco delle Release va riscaricato (0 = subito); la risposta dice se mostrare il pulsante
// e quando ricontrollare. Se la richiesta non riesce si riprova fra 15 minuti, senza cambiare niente.
const updateButton = document.getElementById('update-available');

if (updateButton) {
    let refreshTimer = null;

    const scheduleRefresh = (seconds) => {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(refreshUpdate, Math.max(Number(seconds) || 0, 60) * 1000); // al massimo una volta al minuto
    };

    const refreshUpdate = async () => {
        try {
            const response = await fetch(updateButton.dataset.refreshUrl, { headers: { Accept: 'application/json' } });
            if (!response.ok) {
                throw new Error(response.statusText);
            }
            const status = await response.json();
            updateButton.hidden = !status.show;
            scheduleRefresh(status.refreshIn);
        } catch {
            scheduleRefresh(15 * 60);
        }
    };

    if (Number(updateButton.dataset.refreshIn) <= 0) {
        refreshUpdate();
    } else {
        scheduleRefresh(updateButton.dataset.refreshIn);
    }
}

// Finestra della ricerca degli aggiornamenti (server/views/updates.js), aperta dal pulsante
// "Aggiornamento disponibile" o dalla voce "Cerca aggiornamenti" del menu Opzioni (data-check-updates).
const updateDialog = document.getElementById('update-dialog');
const checkButtons = document.querySelectorAll('[data-check-updates]');

if (updateDialog && checkButtons.length) {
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
        button.addEventListener('click', () => updateDialog.close()); // No / OK: si torna all'app
    });

    const searchUpdates = async () => {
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

            // La ricerca a mano aggiorna anche il pulsante dell'intestazione.
            if (updateButton) {
                updateButton.hidden = !(result.available || result.development);
            }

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
    };
    checkButtons.forEach((button) => button.addEventListener('click', searchUpdates));

    updateDialog.querySelector('[data-install]').addEventListener('click', async () => {
        show('starting');
        try {
            const response = await fetch(updateDialog.dataset.installUrl, {
                method: 'POST',
                headers: { Accept: 'application/json' },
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

// Finestra "Info aggiornamenti" (server/views/updates.js).
const notesDialog = document.getElementById('release-notes-dialog');
const notesButton = document.getElementById('release-notes');

if (notesDialog && notesButton) {
    const list = notesDialog.querySelector('[data-list]');
    let loaded = false;

    const show = (name) => {
        notesDialog.querySelectorAll('[data-state]').forEach((section) => {
            section.hidden = section.dataset.state !== name;
        });
    };

    // Una Release: "Versione 1.0.5", l'etichetta "installata" se è quella di questo computer, la data
    // e le note (HTML già reso sicuro dal server), oppure "Nessuna nota".
    const releaseElement = (release) => {
        const section = document.createElement('section');

        const title = document.createElement('h3');
        title.className = 'flex flex-wrap items-center gap-2 text-base font-semibold';
        title.textContent = `Versione ${release.version}`;
        if (release.installed) {
            const badge = document.createElement('span');
            badge.className = 'rounded-full bg-amber-500 px-2 py-0.5 text-xs font-medium text-black';
            badge.textContent = 'installata';
            title.append(badge);
        }
        section.append(title);

        if (release.date) {
            const date = document.createElement('p');
            date.className = 'mb-3 text-xs text-gray-500 dark:text-gray-400';
            date.textContent = `Pubblicata il giorno ${release.date}`;
            section.append(date);
        }

        const notes = document.createElement('div');
        notes.className = 'release-notes text-sm text-gray-700 dark:text-gray-300';
        if (release.notes) {
            notes.innerHTML = release.notes;
            notes.querySelectorAll('a[href]').forEach((link) => {
                link.target = '_blank';
                link.rel = 'noopener';
            });
        } else {
            notes.innerHTML = '<p class="italic">Nessuna nota.</p>';
        }
        section.append(notes);

        return section;
    };

    const load = async () => {
        show('loading');
        try {
            const response = await fetch(notesDialog.dataset.url, { headers: { Accept: 'application/json' } });
            if (!response.ok) {
                throw new Error(response.statusText);
            }
            const result = await response.json();

            list.replaceChildren();
            result.releases.forEach((release, index) => {
                if (index > 0) {
                    const separator = document.createElement('hr');
                    separator.className = 'my-6 border-panel-line';
                    list.append(separator);
                }
                list.append(releaseElement(release));
            });
            notesDialog.querySelector('[data-offline]').hidden = !result.offline;
            notesDialog.querySelector('[data-empty]').hidden = result.releases.length > 0;
            loaded = !result.offline; // senza Internet si riprova alla prossima apertura
            show('list');
        } catch {
            show('error');
        }
    };

    notesButton.addEventListener('click', () => {
        notesDialog.showModal();
        if (!loaded) {
            load();
        }
    });
    notesDialog.querySelector('[data-close]').addEventListener('click', () => notesDialog.close());
    // Clic fuori dalla finestra (sullo sfondo sfocato): il <dialog> non ha margini interni, quindi un
    // clic che arriva proprio a lui è fuori dal riquadro.
    notesDialog.addEventListener('click', (event) => {
        if (event.target === notesDialog) {
            notesDialog.close();
        }
    });
}

// Ripristina backup (menu Opzioni): la voce apre la scelta del file; scelto il file si apre la finestra di
// conferma (server/views/restore.js). "Ripristina" invia il file così com'è (POST /backup/restore); se
// riesce si va alla Libreria, che mostra il messaggio; altrimenti la finestra dice perché.
const restoreDialog = document.getElementById('restore-dialog');
const restoreButton = document.getElementById('restore-backup');

if (restoreDialog && restoreButton) {
    const fileInput = restoreDialog.querySelector('[data-file-input]');
    let busy = false; // ripristino in corso: la finestra non si chiude
    let file = null;

    const show = (name, texts = {}) => {
        restoreDialog.querySelectorAll('[data-state]').forEach((section) => {
            section.hidden = section.dataset.state !== name;
        });
        const section = restoreDialog.querySelector(`[data-state="${name}"]`);
        Object.entries(texts).forEach(([key, text]) => {
            section.querySelectorAll(`[data-${key}]`).forEach((element) => { element.textContent = text; });
        });
        if (!restoreDialog.open) {
            restoreDialog.showModal();
        }
        section.querySelector('[autofocus]')?.focus();
    };

    restoreButton.addEventListener('click', () => {
        fileInput.value = ''; // così si può scegliere di nuovo lo stesso file
        fileInput.click();
    });
    fileInput.addEventListener('change', () => {
        file = fileInput.files[0] ?? null;
        if (file) {
            show('confirm', { file: file.name });
        }
    });

    restoreDialog.addEventListener('cancel', (event) => {
        if (busy) {
            event.preventDefault(); // Esc non chiude durante il ripristino
        }
    });
    restoreDialog.querySelectorAll('[data-close]').forEach((button) => {
        button.addEventListener('click', () => restoreDialog.close());
    });
    // Clic sullo sfondo (il <dialog> stesso): chiude, tranne durante il ripristino.
    restoreDialog.addEventListener('click', (event) => {
        if (event.target === restoreDialog && !busy) {
            restoreDialog.close();
        }
    });

    restoreDialog.querySelector('[data-restore]').addEventListener('click', async () => {
        if (!file || busy) {
            return;
        }
        busy = true;
        show('restoring');
        try {
            const response = await fetch(restoreDialog.dataset.url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream', Accept: 'application/json' },
                body: file,
            });
            const result = await response.json().catch(() => ({}));
            if (response.ok && result.redirect) {
                window.location.href = result.redirect; // la finestra resta "in corso" fino al cambio di pagina
                return;
            }
            busy = false;
            show('error', { message: result.error ?? 'Il ripristino non è riuscito.' });
        } catch {
            busy = false;
            show('error', { message: 'Il ripristino non è riuscito: Tab Manager non risponde.' });
        }
    });
}

// Stampa di un brano: la pagina di stampa (/songs/:id/print) si carica in un <iframe> largo zero, fuori
// dalla vista; quando è caricata (con i font) si apre la finestra di stampa per quel riquadro. Il
// riquadro resta fino alla stampa successiva, che lo sostituisce.
document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-print]');
    if (!button) {
        return;
    }

    document.getElementById('print-frame')?.remove();

    const frame = document.createElement('iframe');
    frame.id = 'print-frame';
    frame.title = 'Stampa';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0;';
    frame.addEventListener('load', async () => {
        const page = frame.contentWindow;
        await page.document.fonts?.ready;
        page.focus();
        page.print();
    }, { once: true });
    frame.src = button.dataset.print;
    document.body.append(frame);
});

// Menu "Scarica / esporta" (server/views/songs.js): scelto un formato, il download parte e il menu si chiude.
document.addEventListener('click', (event) => {
    if (event.target.closest('[data-download-menu] a')) {
        event.target.closest('[data-download-menu]').hidePopover();
    }
});

// Ctrl+S (Cmd+S su Mac) non deve mai aprire la finestra "Salva con nome" del browser, in nessuna pagina.
// Nelle pagine del form il tasto salva il brano (vedi resources/js/tab-editor/leave-guard.js).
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
