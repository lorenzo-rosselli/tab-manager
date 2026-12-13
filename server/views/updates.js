/*
|--------------------------------------------------------------------------
| Finestre degli aggiornamenti (in fondo a ogni pagina, gestite da resources/js/app.js)
|--------------------------------------------------------------------------
| - updateNotesDialog: "Tab-Manager aggiornato alla versione ...!" (modale con l'API Popover, come
|   quella dell'eliminazione). C'è solo nella prima pagina aperta dopo un aggiornamento automatico e
|   si apre da sola. Si chiude con l'icona, con Esc o cliccando fuori. Le note sono quelle della
|   Release di GitHub, già convertite da Markdown in HTML sicuro (update-notes.js).
| - updateCheckDialog: la ricerca degli aggiornamenti (pulsante "Aggiornamento disponibile" e menu
|   Opzioni → "Cerca aggiornamenti"). È un <dialog> aperto con showModal(): sta al centro, lo sfondo
|   è sfocato e il resto dell'app non si può usare finché è aperta. Si vede una sola delle sezioni
|   data-state alla volta:
|     searching    ricerca in corso (barra di avanzamento, non si chiude);
|     found        "È stato trovato l'aggiornamento X. Si desidera scaricare?" con Sì e No;
|     latest       nessun aggiornamento;
|     development  computer di sviluppo (si aggiorna con git): mostra solo l'ultima versione;
|     error        ricerca non riuscita (niente Internet o GitHub non risponde);
|     starting     "Sì" premuto: Tab Manager si chiude e parte l'aggiornamento (non si chiude);
|     not-started  l'aggiornamento non è partito (app aperta senza il collegamento).
| - releaseNotesDialog: "Info aggiornamenti" (menu Opzioni), tutte le Release dalla più recente.
|   L'elenco lo chiede la pagina alla rotta in data-url solo quando la finestra si apre.
| Nel form le ultime due non ci sono (come il menu Opzioni).
*/

import { html, raw } from '../html.js';
import { icon } from './icons.js';

const okButton = html`<div class="flex justify-end">
            <button type="button" data-close autofocus
                    class="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                OK
            </button>
        </div>`;

export function updateNotesDialog(notes) {
    return html`
    <div id="update-notes" popover role="dialog" aria-labelledby="update-notes-title"
         class="m-auto h-fit max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-lg border border-gray-200 bg-white p-6 text-left text-gray-900 shadow-xl backdrop:bg-black/40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:backdrop:bg-black/60">
        <div class="mb-4 flex items-center justify-between gap-4">
            <h2 id="update-notes-title" class="text-lg font-semibold">
                Tab-Manager aggiornato alla versione ${notes.version}!
            </h2>
            <button type="button" popovertarget="update-notes" popovertargetaction="hide"
                    title="Chiudi" aria-label="Chiudi"
                    class="cursor-pointer rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white">
                ${icon('x-mark')}
            </button>
        </div>
        ${notes.notes !== '' && html`
        <div class="release-notes text-sm text-gray-700 dark:text-gray-300">
            ${raw(notes.notes)}
        </div>`}
    </div>`;
}

export function updateCheckDialog() {
    return html`
<dialog id="update-dialog" aria-labelledby="update-dialog-title"
        data-check-url="/updates/check" data-install-url="/updates/install"
        class="m-auto w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 text-gray-900 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:backdrop:bg-black/60">
    <h2 id="update-dialog-title" class="mb-4 text-lg font-semibold">Aggiornamenti</h2>

    <div data-state="searching">
        <p class="mb-5 text-sm text-gray-600 dark:text-gray-300">Ricerca degli aggiornamenti in corso…</p>
        <div class="progress-bar bg-gray-200 dark:bg-gray-700"></div>
    </div>

    <div data-state="found" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
            È stato trovato l'aggiornamento <strong class="text-gray-900 dark:text-white" data-version></strong>. Si desidera scaricare?
        </p>
        <div class="flex justify-end gap-2">
            <button type="button" data-close
                    class="cursor-pointer rounded-md px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:text-gray-200 dark:hover:bg-gray-700">
                No
            </button>
            <button type="button" data-install autofocus
                    class="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                Sì
            </button>
        </div>
    </div>

    <div data-state="latest" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300" data-message></p>
        ${okButton}
    </div>

    <div data-state="development" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
            <span data-message></span><br>
            In ambiente di sviluppo gli aggiornamenti sono allineati al git.
        </p>
        ${okButton}
    </div>

    <div data-state="error" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
            Impossibile cercare gli aggiornamenti. Controlla la connessione a Internet e riprova.
        </p>
        ${okButton}
    </div>

    <div data-state="starting" hidden>
        <p class="mb-5 text-sm text-gray-600 dark:text-gray-300">
            Avvio dell'aggiornamento: Tab Manager si chiuderà e si riaprirà al termine dell'installazione.
        </p>
        <div class="progress-bar bg-gray-200 dark:bg-gray-700"></div>
    </div>

    <div data-state="not-started" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
            L'aggiornamento non è andato a buon fine. Chiudere e riaprire Tab Manager e riprovare.
        </p>
        ${okButton}
    </div>
</dialog>`;
}

export function releaseNotesDialog() {
    return html`
<dialog id="release-notes-dialog" aria-labelledby="release-notes-title" data-url="/updates/notes"
        class="m-auto w-full max-w-2xl rounded-lg border border-gray-200 bg-white p-0 text-gray-900 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:backdrop:bg-black/60">
    <div class="flex max-h-[80vh] flex-col p-6">
        <div class="mb-4 flex items-center justify-between gap-4">
            <h2 id="release-notes-title" class="text-lg font-semibold">Info aggiornamenti</h2>
            <button type="button" data-close title="Chiudi" aria-label="Chiudi"
                    class="cursor-pointer rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white">
                ${icon('x-mark')}
            </button>
        </div>

        <div data-state="loading">
            <p class="mb-5 text-sm text-gray-600 dark:text-gray-300">Caricamento delle note degli aggiornamenti…</p>
            <div class="progress-bar bg-gray-200 dark:bg-gray-700"></div>
        </div>

        <p data-state="error" hidden class="text-sm text-gray-600 dark:text-gray-300">
            Impossibile scaricare le note degli aggiornamenti. Controlla la connessione a Internet e riprova.
        </p>

        <div data-state="list" hidden class="-mr-2 min-h-0 overflow-y-auto pr-2">
            <p data-offline hidden class="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                Elenco non aggiornato: nessuna connessione a Internet.
            </p>
            <p data-empty hidden class="text-sm text-gray-600 dark:text-gray-300">Non ci sono ancora versioni pubblicate.</p>
            <div data-list></div>
        </div>
    </div>
</dialog>`;
}
