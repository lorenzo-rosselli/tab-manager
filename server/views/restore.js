/*
|--------------------------------------------------------------------------
| Finestra "Ripristina backup" (menu Opzioni, gestita da resources/js/app.js)
|--------------------------------------------------------------------------
| La voce del menu apre la scelta del file (ZIP di "Scarica backup" o file .sqlite); scelto il file
| si apre questa finestra (<dialog> con showModal(), come la ricerca degli aggiornamenti). Si vede
| una sola delle sezioni data-state alla volta:
|   confirm    "Ripristinare il backup …?" con Annulla e Ripristina;
|   restoring  ripristino in corso (barra di avanzamento, non si chiude);
|   error      il ripristino non è riuscito, con il motivo (l'archivio non è cambiato).
| Riuscito il ripristino, la pagina va alla Libreria con il messaggio "Backup ripristinato".
| Nel form non c'è (come il menu Opzioni).
*/

import { html } from '../html.js';

const TEXT = 'mb-6 text-sm text-gray-600 dark:text-gray-300';
const BUTTON = 'cursor-pointer rounded-md px-4 py-2 text-sm font-medium';

export function restoreDialog() {
    return html`
<dialog id="restore-dialog" aria-labelledby="restore-dialog-title" data-url="/backup/restore"
        class="m-auto w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 text-gray-900 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:backdrop:bg-black/60">
    <h2 id="restore-dialog-title" class="mb-4 text-lg font-semibold">Ripristina backup</h2>
    <input type="file" accept=".zip,.sqlite" hidden data-file-input>

    <div data-state="confirm" hidden>
        <p class="mb-3 text-sm text-gray-600 dark:text-gray-300">
            Ripristinare il backup <strong class="break-all text-gray-900 dark:text-white" data-file></strong>?
        </p>
        <p class="${TEXT}">
            Tutti i brani attuali verranno sostituiti da quelli del backup. Prima del ripristino l'archivio
            attuale viene copiato nella cartella Backup ("Backup prima del ripristino").
        </p>
        <div class="flex justify-end gap-2">
            <button type="button" data-close
                    class="${BUTTON} text-gray-700 hover:bg-gray-200 dark:text-gray-200 dark:hover:bg-gray-700">
                Annulla
            </button>
            <button type="button" data-restore autofocus
                    class="${BUTTON} bg-amber-500 text-black hover:bg-amber-400">
                Ripristina
            </button>
        </div>
    </div>

    <div data-state="restoring" hidden>
        <p class="mb-5 text-sm text-gray-600 dark:text-gray-300">Ripristino del backup in corso…</p>
        <div class="progress-bar bg-gray-200 dark:bg-gray-700"></div>
    </div>

    <div data-state="error" hidden>
        <p class="mb-2 text-sm text-gray-600 dark:text-gray-300" data-message></p>
        <p class="${TEXT}">L'archivio dei brani non è stato modificato.</p>
        <div class="flex justify-end">
            <button type="button" data-close autofocus
                    class="${BUTTON} bg-amber-500 text-black hover:bg-amber-400">
                OK
            </button>
        </div>
    </div>
</dialog>`;
}
