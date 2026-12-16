/*
|--------------------------------------------------------------------------
| Pagine dei brani: Libreria, anteprima e conferma dell'eliminazione
|--------------------------------------------------------------------------
| Il form (nuovo brano / modifica) è in form.js.
| Ogni funzione restituisce il contenuto della pagina; la struttura comune la aggiunge layout.js.
*/

import { html, raw } from '../html.js';
import { instrumentLabel } from '../instrument.js';
import { toHtml } from '../tab-document.js';
import { vite } from '../vite.js';
import { icon } from './icons.js';

// Indirizzo della Libreria con i parametri non vuoti, es. /songs?q=queen&sort=artist%2C-title
export function indexUrl(params = {}) {
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
    const text = query.toString();
    return text ? `/songs?${text}` : '/songs';
}

// "2026-11-25 17:05:12" (UTC, come nell'archivio) → "25/11/2026" (ora locale).
function day(value) {
    const date = new Date(String(value ?? '').replace(' ', 'T') + 'Z');
    if (Number.isNaN(date.getTime())) {
        return '';
    }
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

const iconLink = 'rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white';

/*
| Pulsante "Elimina" + finestra di conferma (modale), senza JavaScript.
| Usa l'API Popover di HTML:
| - il pulsante con popovertarget="..." apre il pannello con quell'id;
| - il browser lo mostra in primo piano sopra uno sfondo scuro (::backdrop);
| - "m-auto h-fit" lo centra: il reset CSS di Tailwind azzera i margini, quindi va rimesso margin: auto;
| - si chiude con "Annulla", con il tasto Esc o cliccando fuori.
*/
export function deleteButton(song) {
    const id = `delete-song-${song.id}`;
    return html`
<button type="button" popovertarget="${id}" title="Elimina" aria-label="Elimina"
        class="cursor-pointer rounded-md p-2 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300">
    ${icon('trash')}
</button>

<div id="${id}" popover role="alertdialog" aria-labelledby="${id}-title"
     class="m-auto h-fit w-full max-w-md rounded-lg border panel p-6 text-left shadow-xl backdrop:bg-black/40 dark:backdrop:bg-black/60">
    <h2 id="${id}-title" class="mb-2 text-lg font-semibold">Eliminare il brano?</h2>
    <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
        "${song.artist} - ${song.title}" verrà eliminato definitivamente.
    </p>

    <div class="flex justify-end gap-2">
        <button type="button" popovertarget="${id}" popovertargetaction="hide"
                title="Annulla" aria-label="Annulla"
                class="cursor-pointer rounded-md p-2 text-gray-600 hover:bg-panel-hover hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
            ${icon('x-mark')}
        </button>

        <form method="POST" action="/songs/${song.id}">
            <input type="hidden" name="_method" value="DELETE">
            <button type="submit" title="Conferma eliminazione" aria-label="Conferma eliminazione"
                    class="cursor-pointer rounded-md bg-red-700 p-2 text-white hover:bg-red-800">
                ${icon('trash')}
            </button>
        </form>
    </div>
</div>`;
}

/*
| Pulsante "Stampa": resources/js/app.js carica la pagina di stampa del brano (printPage) in un
| riquadro invisibile e apre la finestra di stampa del browser, senza lasciare la pagina in cui si è.
*/
export function printButton(song, classes = iconLink) {
    return html`
<button type="button" data-print="/songs/${song.id}/print" title="Stampa" aria-label="Stampa"
        class="cursor-pointer ${classes}">
    ${icon('printer')}
</button>`;
}

/*
| Pulsante "Scarica / esporta" (freccia in giù) con il suo menu: due voci una sopra l'altra, le icone
| dei formati (.PDF rossa, .DOCX blu), con il nome come tooltip e aria-label.
| Il menu è un popover di HTML aperto dal pulsante (popovertarget), senza JavaScript: si chiude
| cliccando fuori o con Esc, e sta sopra a tutto (anche fuori dal riquadro della tabella, che
| scorre). Si posiziona sotto il pulsante, centrato, con l'"anchor positioning" del CSS
| (anchor-name / position-anchor, position-area: bottom); se sotto non c'è spazio (ultime righe
| dell'elenco) si apre sopra (position-try-fallbacks: flip-block). Scelto un formato, resources/js/app.js lo chiude.
| buttonClasses: l'aspetto del pulsante (nell'elenco lo sfondo al passaggio del mouse è più chiaro, come le altre icone della riga).
*/
export function downloadMenu(song, buttonClasses = iconLink) {
    const id = `download-song-${song.id}`;
    const anchor = `--download-song-${song.id}`;
    const item = 'flex rounded-md p-1 hover:bg-panel-hover *:size-12';
    return html`
<button type="button" popovertarget="${id}" title="Scarica / esporta" aria-label="Scarica / esporta"
        style="anchor-name: ${anchor}" class="cursor-pointer ${buttonClasses}">
    ${icon('download')}
</button>

<div id="${id}" popover data-download-menu aria-label="Scarica / esporta"
     style="position-anchor: ${anchor}; inset: auto; position-area: bottom; margin: 4px 0; position-try-fallbacks: flip-block"
     class="flex-col gap-1 rounded-lg border panel p-1 shadow-lg open:flex">
    <a href="/songs/${song.id}/pdf" title="Scarica .pdf" aria-label="Scarica .pdf" class="${item}">${icon('file-pdf')}</a>
    <a href="/songs/${song.id}/docx" title="Scarica .docx" aria-label="Scarica .docx" class="${item}">${icon('file-docx')}</a>
</div>`;
}

const chevron = (direction) => icon(direction === 'asc' ? 'chevron-up' : 'chevron-down');

/*
| Barra dei brani selezionati con le spunte, sopra la tabella: compare con due o più brani spuntati
| (resources/js/library.js), al posto delle icone delle righe. Contiene il numero dei brani e i comandi
| per tutti: "Scarica / esporta" (un solo .pdf o uno ZIP di .docx), "Stampa" (una sola stampa), "Elimina"
| (conferma con l'elenco dei brani, come quella di un brano) e "Deseleziona tutti".
| Gli indirizzi (?ids=…, nell'ordine di selezione) e il testo della conferma li scrive library.js.
| allIds: gli id di tutti i brani dell'archivio, per togliere dalla selezione quelli eliminati.
*/
function selectionBar(allIds) {
    const anchor = '--download-selection';
    const item = 'flex rounded-md p-1 hover:bg-panel-hover *:size-12';
    const button = 'cursor-pointer rounded-md p-2 text-gray-600 hover:bg-panel-hover hover:text-gray-900 dark:text-gray-300 dark:hover:text-white';
    return html`
<div id="selection-bar" hidden data-all-ids="${allIds.join(',')}"
     class="mb-3 flex flex-wrap items-center gap-2 rounded-md border panel py-1 pr-1 pl-4 text-sm">
    <span data-selection-count class="font-medium"></span>
    <span data-selection-hidden class="text-gray-500 dark:text-gray-400"></span>

    <div class="ml-auto flex items-center gap-1">
        <button type="button" popovertarget="download-selection" title="Scarica / esporta" aria-label="Scarica / esporta"
                style="anchor-name: ${anchor}" class="${button}">
            ${icon('download')}
        </button>
        <div id="download-selection" popover data-download-menu aria-label="Scarica / esporta"
             style="position-anchor: ${anchor}; inset: auto; position-area: bottom; margin: 4px 0; position-try-fallbacks: flip-block"
             class="flex-col gap-1 rounded-lg border panel p-1 shadow-lg open:flex">
            <a data-selection-file="pdf" title="Scarica .pdf" aria-label="Scarica .pdf" class="${item}">${icon('file-pdf')}</a>
            <a data-selection-file="docx" title="Scarica .docx" aria-label="Scarica .docx" class="${item}">${icon('file-docx')}</a>
        </div>

        <button type="button" data-print="" data-selection-print title="Stampa" aria-label="Stampa" class="${button}">
            ${icon('printer')}
        </button>

        <button type="button" popovertarget="delete-selection" title="Elimina" aria-label="Elimina"
                class="cursor-pointer rounded-md p-2 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300">
            ${icon('trash')}
        </button>

        <button type="button" data-selection-clear title="Deseleziona tutti" aria-label="Deseleziona tutti" class="${button}">
            ${icon('x-mark')}
        </button>
    </div>
</div>

<div id="delete-selection" popover role="alertdialog" aria-labelledby="delete-selection-title"
     class="m-auto h-fit w-full max-w-md rounded-lg border panel p-6 text-left shadow-xl backdrop:bg-black/40 dark:backdrop:bg-black/60">
    <h2 id="delete-selection-title" class="mb-2 text-lg font-semibold">Eliminare i brani?</h2>
    <p data-delete-text class="mb-2 text-sm text-gray-600 dark:text-gray-300"></p>
    <ul data-delete-list class="mb-6 max-h-60 list-disc overflow-y-auto pl-5 text-sm text-gray-600 dark:text-gray-300"></ul>

    <div class="flex justify-end gap-2">
        <button type="button" popovertarget="delete-selection" popovertargetaction="hide"
                title="Annulla" aria-label="Annulla"
                class="cursor-pointer rounded-md p-2 text-gray-600 hover:bg-panel-hover hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
            ${icon('x-mark')}
        </button>

        <form method="POST" action="/selection">
            <input type="hidden" name="_method" value="DELETE">
            <input type="hidden" name="ids" value="" data-delete-ids>
            <input type="hidden" name="back" value="" data-delete-back>
            <button type="submit" title="Conferma eliminazione" aria-label="Conferma eliminazione"
                    class="cursor-pointer rounded-md bg-red-700 p-2 text-white hover:bg-red-800">
                ${icon('trash')}
            </button>
        </form>
    </div>
</div>`;
}

const checkbox = 'size-4 cursor-pointer accent-amber-500';

/*
| Libreria: l'elenco dei brani, con ricerca e ordinamento (il backup è nel menu Opzioni, server/views/layout.js).
| data: { songs, allIds, search, sortParam, columns } (vedi routes.js).
| La prima colonna ha le spunte per selezionare più brani (resources/js/library.js); quella
| dell'intestazione seleziona o deseleziona tutti i brani dell'elenco.
*/
export function indexPage({ songs, allIds, search, sortParam, columns }) {
    const sorted = columns.filter((column) => column.direction).sort((a, b) => a.position - b.position);

    let body;
    if (songs.length === 0 && search !== '') {
        body = html`<p class="text-gray-500 dark:text-gray-400">Nessun brano trovato per «${search}».</p>`;
    } else if (songs.length === 0) {
        body = html`
        <p class="text-gray-500 dark:text-gray-400">
            Nessun brano in archivio.
            <a href="/songs/create" class="text-gray-900 underline dark:text-white">Aggiungi il primo</a>.
        </p>`;
    } else {
        body = html`
        ${sortParam !== '' && html`
            <div class="mb-3 flex flex-wrap items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                <span>Ordinato per:</span>
                ${sorted.map((column) => html`
                    <span class="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2 py-0.5 text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
                        ${column.label}
                        <span class="inline-flex *:size-3.5" aria-hidden="true">${chevron(column.direction)}</span>
                        <span class="sr-only">${column.direction === 'asc' ? '(crescente)' : '(decrescente)'}</span>
                    </span>`)}
                <a href="${indexUrl({ q: search })}"
                   title="Azzera ordinamento" aria-label="Azzera ordinamento"
                   class="rounded-md p-1.5 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white">
                    ${icon('x-mark')}
                </a>
            </div>`}

        <div class="overflow-x-auto rounded-md border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
            <table class="w-full text-left text-sm">
                <thead class="bg-gray-50 text-gray-600 dark:bg-gray-950 dark:text-gray-300">
                    <tr>
                        <th class="w-px py-3 pr-1 pl-4">
                            <input type="checkbox" data-select-all autocomplete="off" title="Seleziona tutti i brani dell'elenco"
                                   aria-label="Seleziona tutti i brani dell'elenco" class="${checkbox} align-middle">
                        </th>
                        ${columns.map((column) => html`
                            <th class="px-4 py-3 font-medium"
                                ${column.direction && raw(`aria-sort="${column.direction === 'asc' ? 'ascending' : 'descending'}"`)}>
                                <a href="${column.url}" title="${column.hint}"
                                   class="inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white ${column.direction ? 'text-gray-900 dark:text-white' : ''}">
                                    ${column.label}
                                    ${column.direction && html`
                                        <span class="inline-flex *:size-4">${chevron(column.direction)}</span>
                                        ${sorted.length > 1 && html`<span class="text-xs">${column.position}</span>`}`}
                                </a>
                            </th>`)}
                        <th class="px-4 py-3 font-medium text-right"><span data-row-actions>Azioni</span></th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
                    ${songs.map((song) => html`
                        <tr class="relative hover:bg-gray-100 data-selected:bg-amber-50 dark:hover:bg-gray-700/60 dark:data-selected:bg-amber-950/40">
                            <td class="relative z-10 w-px p-0">
                                <label class="flex cursor-pointer py-3 pr-1 pl-4">
                                    <input type="checkbox" data-select-song="${song.id}" data-song-name="${song.artist} - ${song.title}" autocomplete="off"
                                           aria-label="Seleziona ${song.artist} - ${song.title}" class="${checkbox}">
                                </label>
                            </td>
                            <td class="px-4 py-3">${song.artist}</td>
                            <td class="px-4 py-3 font-medium text-gray-900 dark:text-white">
                                <a href="/songs/${song.id}" class="after:absolute after:inset-0">${song.title}</a>
                            </td>
                            <td class="px-4 py-3">${song.band ?? '—'}</td>
                            <td class="px-4 py-3">${instrumentLabel(song.instrument)}</td>
                            <td class="px-4 py-3">${day(song.updated_at)}</td>
                            <td class="relative z-10 px-4 py-3">
                                <div data-row-actions class="flex items-center justify-end gap-1">
                                    <a href="/songs/${song.id}/edit" title="Modifica" aria-label="Modifica"
                                       class="rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-600 dark:hover:text-white">
                                        ${icon('pencil')}
                                    </a>
                                    ${downloadMenu(song, 'rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-600 dark:hover:text-white')}
                                    ${printButton(song, 'rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-600 dark:hover:text-white')}
                                    ${deleteButton(song)}
                                </div>
                            </td>
                        </tr>`)}
                </tbody>
            </table>
        </div>`;
    }

    return html`
    <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 class="text-2xl font-semibold text-gray-900 dark:text-white">Libreria</h1>

        <form method="GET" action="/songs" class="flex items-center gap-1">
            ${sortParam !== '' && html`<input type="hidden" name="sort" value="${sortParam}">`}
            <input type="search" name="q" value="${search}" placeholder="Cerca per artista, titolo, gruppo o strumento"
                   aria-label="Cerca per artista originale, titolo, il mio gruppo o strumento"
                   class="w-128 rounded-md border border-gray-300 bg-white dark:border-gray-600 px-3 py-2 text-sm text-gray-900 scheme-light">
            <button type="submit" title="Cerca" aria-label="Cerca"
                    class="cursor-pointer ${iconLink}">
                ${icon('magnifying-glass')}
            </button>
            ${search !== '' && html`
                <a href="${indexUrl({ sort: sortParam })}"
                   title="Annulla ricerca" aria-label="Annulla ricerca"
                   class="${iconLink}">
                    ${icon('x-mark')}
                </a>`}
        </form>
    </div>

    ${allIds.length > 0 && selectionBar(allIds)}

    ${body}

    ${vite('resources/js/library.js')}`;
}

/*
| Anteprima di un brano. Il foglio, come nel file .docx: pagine A4 (21 × 29,7 cm) con margini di 2 cm,
| disegnate da resources/js/tab-pages.js (data-paginate) dietro al testo. toHtml() fa l'escaping di
| tutto il testo, quindi il risultato si inserisce così com'è.
| data-escape-to: il tasto Esc porta alla Libreria (resources/js/app.js).
| L'icona del leggio, nell'angolo in alto a destra del foglio, apre la modalità leggio (standPage(), /songs/:id/stand).
*/
export function showPage(song) {
    return html`
    <div class="mb-6 flex flex-wrap items-start justify-between gap-4" data-escape-to="/songs">
        <div>
            <h1 class="text-2xl font-semibold text-gray-900 dark:text-white">${song.title}</h1>
            <p class="text-lg italic text-gray-600 dark:text-gray-300">${song.artist}</p>
            <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">
                Strumento: ${instrumentLabel(song.instrument)}
                ${song.band && html`– Il mio gruppo: ${song.band}`}
            </p>
        </div>

        <div class="flex items-center gap-1">
            <a href="/songs" title="Torna all'elenco" aria-label="Torna all'elenco" class="${iconLink}">
                ${icon('arrow-left')}
            </a>
            <a href="/songs/${song.id}/edit" title="Modifica" aria-label="Modifica" class="${iconLink}">
                ${icon('pencil')}
            </a>
            ${downloadMenu(song)}
            ${printButton(song)}
            ${deleteButton(song)}
        </div>
    </div>

    <div class="relative overflow-x-auto rounded-md bg-gray-200 p-6 dark:bg-gray-800 sm:p-10">
        <a href="/songs/${song.id}/stand" id="music-stand-open" title="Modalità leggio" aria-label="Modalità leggio"
           class="absolute top-2 right-2 rounded-md p-2 text-gray-600 hover:bg-gray-300 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white [&_svg]:size-7">
            ${icon('music-stand')}
        </a>
        <div class="tab-paper" data-paginate>
            <div class="tab-paper-pages" aria-hidden="true"></div>
            <div class="tab-sheet">${raw(toHtml(song.tab))}</div>
        </div>
    </div>

    ${vite('resources/js/tab-pages.js')}`;
}

/*
| Modalità leggio (/songs/:id/stand): una pagina a sé, senza intestazione, in cui il foglio riempie la finestra
| dell'app, ingrandito in modo che se ne veda mezza pagina, e scorre da solo mentre si suona. Le pagine A4 le
| fa resources/js/tab-pages.js come nell'anteprima; zoom, scorrimento e comandi resources/js/music-stand.js.
| In alto a destra ✕ (torna all'anteprima); in basso tre blocchi: più lento, velocità (1–5), più veloce;
| torna all'inizio e avvia / pausa, con sopra il conto alla rovescia; zoom meno, zoom (10–100%), zoom più. Mentre scorre i comandi si
| nascondono e ricompaiono muovendo il mouse.
*/
// Tre blocchi in basso (velocità, torna all'inizio e play, zoom), ognuno al centro di un terzo della finestra:
// il blocco di play è al centro, gli altri due alla stessa distanza a sinistra e a destra.
const standBlock = 'pointer-events-auto flex items-center gap-1 justify-self-center rounded-full bg-gray-800/90 px-3 py-2 shadow-lg ring-1 ring-white/10';
const standButton = 'rounded-full p-2 text-gray-200 hover:bg-gray-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';

export function standPage(song, title) {
    return html`<!DOCTYPE html>
<html lang="it" class="dark scheme-dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="/favicon.ico" sizes="16x16 24x24 32x32 48x48 64x64 128x128 256x256">
    ${vite('resources/css/app.css')}
</head>
<body class="min-h-screen bg-gray-900" data-stand data-back="/songs/${song.id}">
    <main class="px-4 py-6" aria-label="Modalità leggio">
        <div data-stand-view>
            <div class="tab-paper" data-paginate>
                <div class="tab-paper-pages" aria-hidden="true"></div>
                <div class="tab-sheet">${raw(toHtml(song.tab))}</div>
            </div>
        </div>
    </main>

    <a href="/songs/${song.id}" data-stand-close title="Esci (Esc)" aria-label="Esci dalla modalità leggio"
       class="fixed top-4 right-6 rounded-full bg-gray-800/90 p-2 text-gray-200 shadow-lg ring-1 ring-white/10 transition-opacity duration-300 hover:bg-gray-700 hover:text-white">
        ${icon('x-mark')}
    </a>

    <div data-stand-controls class="pointer-events-none fixed inset-x-0 bottom-6 grid grid-cols-3 items-center transition-opacity duration-300">
        <div data-stand-block="speed" class="${standBlock}">
            <button type="button" data-stand-slower title="Più lento (−)" aria-label="Più lento" class="${standButton}">
                ${icon('minus')}
            </button>
            <span data-stand-speed class="w-24 text-center text-sm text-gray-100 tabular-nums">Velocità 1</span>
            <button type="button" data-stand-faster title="Più veloce (+)" aria-label="Più veloce" class="${standButton}">
                ${icon('plus')}
            </button>
        </div>
        <div data-stand-block="play" class="${standBlock} relative">
            <span data-stand-countdown hidden class="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gray-800/90 px-3 py-1 text-sm text-amber-400 tabular-nums shadow-lg ring-1 ring-white/10">45 s allo scorrimento</span>
            <button type="button" data-stand-start title="Torna all'inizio (Home)" aria-label="Torna all'inizio" class="${standButton}">
                ${icon('skip-back')}
            </button>
            <button type="button" data-stand-play title="Avvia scorrimento (spazio)" aria-label="Avvia scorrimento" class="${standButton}">
                <span data-stand-icon="play">${icon('play')}</span>
                <span data-stand-icon="pause" hidden>${icon('pause')}</span>
            </button>
        </div>
        <div data-stand-block="zoom" class="${standBlock}">
            <button type="button" data-stand-zoom-out title="Rimpicciolisci (Ctrl −)" aria-label="Rimpicciolisci" class="${standButton}">
                ${icon('minus')}
            </button>
            <span data-stand-zoom class="w-24 text-center text-sm text-gray-100 tabular-nums">Zoom 100%</span>
            <button type="button" data-stand-zoom-in title="Ingrandisci (Ctrl +)" aria-label="Ingrandisci" class="${standButton}">
                ${icon('plus')}
            </button>
        </div>
    </div>

    ${vite('resources/js/tab-pages.js')}
    ${vite('resources/js/music-stand.js')}
</body>
</html>
`;
}

/*
| Pagina di stampa di uno o più brani: solo i fogli, senza l'intestazione e la struttura comune.
| Non si apre da sola: il pulsante "Stampa" la carica in un riquadro invisibile e la stampa
| (resources/js/app.js). Le pagine le fa il browser con le regole di stampa di app.css (.tab-print):
| A4 con margini di 2 cm, come il file .docx; ogni brano parte su una pagina nuova. Il titolo
| ("Artista - Titolo" per un brano) è anche il nome proposto salvando in PDF.
*/
export function printPage(songs, title) {
    return html`<!DOCTYPE html>
<html lang="it" class="scheme-light">
<head>
    <meta charset="utf-8">
    <title>${title}</title>
    ${vite('resources/css/app.css')}
</head>
<body class="bg-white">
    ${songs.map((song) => html`<div class="tab-sheet tab-print">${raw(toHtml(song.tab))}</div>`)}
</body>
</html>
`;
}

// Pagina "non trovata" (brano inesistente o indirizzo sbagliato) e pagina di errore.
export function messagePage(title, text) {
    return html`
    <div class="py-16 text-center">
        <h1 class="mb-2 text-2xl font-semibold text-gray-900 dark:text-white">${title}</h1>
        <p class="mb-6 text-gray-600 dark:text-gray-300">${text}</p>
        <a href="/songs" class="rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">Torna alla Libreria</a>
    </div>`;
}
