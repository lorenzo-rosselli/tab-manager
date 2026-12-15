/*
|--------------------------------------------------------------------------
| Struttura comune delle pagine
|--------------------------------------------------------------------------
| layout(page, content) restituisce la pagina completa. page contiene:
| - title: titolo della finestra, sempre "Tab-Manager v.1.0.1" (app-version.js);
| - dark: tema scuro (cookie "theme"; senza scelta: scuro);
| - formPage: vero nel form (nuovo brano / modifica). Lì l'intestazione non ha comandi che portano
|   fuori dalla pagina (si perderebbe il lavoro non salvato): da lì si esce solo con l'icona Annulla,
|   che chiede conferma;
| - updateStatus: stato del pulsante "Aggiornamento disponibile" (update-checker.js, status());
| - updateNotes: note dell'ultimo aggiornamento, solo nella prima pagina dopo un aggiornamento;
| - status: messaggio verde della pagina precedente ("Brano salvato.").
*/

import { html } from '../html.js';
import { vite } from '../vite.js';
import { restoreDialog } from './restore.js';
import { icon } from './icons.js';
import { releaseNotesDialog, updateCheckDialog, updateNotesDialog } from './updates.js';

export function layout(page, content) {
    const { title, dark, formPage, updateStatus, updateNotes, status } = page;

    return html`<!DOCTYPE html>
<html lang="it" class="${dark ? 'dark scheme-dark' : 'scheme-light'}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="/favicon.ico" sizes="16x16 24x24 32x32 48x48 64x64 128x128 256x256">
    ${vite(['resources/css/app.css', 'resources/js/app.js'])}
</head>
<body class="min-h-screen bg-gray-100 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
    <header class="border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950">
        <div class="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <span class="flex items-center gap-3 text-xl font-semibold text-gray-900 dark:text-white">
                ${icon('logo')}
                Tab Manager
            </span>

            <div class="flex items-center gap-3">
                ${!formPage && html`
                <button type="button" id="update-available" data-check-updates
                        data-refresh-url="/updates/refresh" data-refresh-in="${updateStatus.refreshIn}"
                        title="Aggiornamento disponibile" aria-label="Aggiornamento disponibile" ${updateStatus.show ? '' : html`hidden`}
                        class="relative cursor-pointer rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white">
                    ${icon('arrow-path')}
                    <span class="absolute top-1 right-1 size-2 rounded-full bg-amber-500" aria-hidden="true"></span>
                </button>

                <a href="/songs/create" title="Nuovo brano" aria-label="Nuovo brano"
                   class="rounded-md bg-amber-500 p-2 text-black hover:bg-amber-400">
                    ${icon('plus')}
                </a>

                <details id="options-menu" class="group relative">
                    <summary title="Opzioni" aria-label="Opzioni"
                             class="flex cursor-pointer list-none rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 group-open:bg-gray-200 group-open:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white dark:group-open:bg-gray-700 dark:group-open:text-white [&::-webkit-details-marker]:hidden">
                        ${icon('cog')}
                    </summary>

                    <div class="absolute right-0 top-full z-20 mt-2 w-64 rounded-lg border border-gray-200 bg-white p-2 text-gray-900 shadow-lg dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
                        <div class="flex items-center justify-between px-2 py-1.5">
                            <span id="theme-label" class="text-sm font-medium">Tema:</span>
                            <button type="button" id="theme-toggle" data-sync-url="/theme/sync" role="switch" aria-checked="${dark ? 'true' : 'false'}"
                                    title="Tema scuro" aria-label="Tema scuro"
                                    class="relative h-8 w-16 cursor-pointer rounded-full border border-gray-300 bg-gray-200 shadow-inner transition-colors dark:border-gray-600 dark:bg-gray-700">
                                <span class="absolute top-1/2 left-2 -translate-y-1/2 text-amber-500 *:size-4 dark:opacity-0">${icon('sun')}</span>
                                <span class="absolute top-1/2 right-2 -translate-y-1/2 text-amber-400 opacity-0 *:size-4 *:fill-current dark:opacity-100">${icon('moon')}</span>
                                <span class="absolute top-0.5 left-0.5 size-6 translate-x-8 rounded-full bg-white shadow-md transition-transform dark:translate-x-0 dark:bg-gray-200"></span>
                            </button>
                        </div>

                        <div class="my-1 border-t border-gray-200 dark:border-gray-700"></div>

                        <a href="/backup" id="download-backup" title="Backup completo della libreria: brani .docx + database"
                           class="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-700">
                            ${icon('archive-box')}
                            Scarica backup
                        </a>

                        <button type="button" id="restore-backup"
                                class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-700">
                            ${icon('archive-box-arrow-up')}
                            Ripristina backup
                        </button>

                        <div class="my-1 border-t border-gray-200 dark:border-gray-700"></div>

                        <button type="button" id="release-notes"
                                class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-700">
                            ${icon('information-circle')}
                            Info aggiornamenti
                        </button>

                        <button type="button" id="check-updates" data-check-updates
                                class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-700">
                            ${icon('arrow-path')}
                            Cerca aggiornamenti
                        </button>
                    </div>
                </details>`}
            </div>
        </div>
    </header>

    <main class="mx-auto max-w-5xl px-4 py-8">
        ${status && html`
        <div class="mb-6 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200">
            ${status}
        </div>`}

        ${content}
    </main>

    ${updateNotes && updateNotesDialog(updateNotes)}
    ${!formPage && [updateCheckDialog(), releaseNotesDialog(), restoreDialog()]}
</body>
</html>
`;
}
