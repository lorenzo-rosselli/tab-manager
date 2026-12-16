/*
|--------------------------------------------------------------------------
| Form "Nuovo brano" / "Modifica brano"
|--------------------------------------------------------------------------
| formPage({ song, old, errors }):
| - song: il brano da modificare, oppure null per un brano nuovo;
| - old: i campi inviati, se la validazione non è riuscita (si mostrano di nuovo quelli, non i valori
|   salvati); null altrimenti;
| - errors: un messaggio per ogni campo sbagliato, mostrato sotto il campo.
|   Con degli errori il form ha l'attributo data-unsaved: quello che contiene non è ancora salvato, e
|   resources/js/tab-editor/leave-guard.js lo tratta come modificato (conferma di Annulla e del browser).
|
| In cima c'è la riga con il titolo della pagina e, a destra, i pulsanti Salva e Annulla. Annulla
| porta a un indirizzo fisso: la Libreria per un brano nuovo, l'anteprima per un brano in modifica
| ("la pagina precedente", dopo un errore di validazione, sarebbe il form stesso). Se ci sono
| modifiche non salvate, Annulla non esce subito: resources/js/tab-editor/leave-guard.js apre la finestra di
| conferma "discard-changes" (API Popover di HTML, come la conferma dell'eliminazione).
| Con modifiche non salvate, anche Indietro (Alt+Freccia sinistra, tasto "indietro" del mouse) apre
| "discard-changes", e Ricarica (F5, Ctrl+R) apre la finestra "reload-page" (vedi resources/js/tab-editor/leave-guard.js).
|
| Il foglio è esattamente il file .docx che verrà scaricato:
| - in alto la barra di formattazione: agisce sul testo selezionato (font, dimensione,
|   G/C/S, colori) o sui paragrafi selezionati (allineamento);
| - sotto, le pagine A4 (21 × 29,7 cm) con margini di 2 cm, disegnate da resources/js/tab-pages.js;
| - gli ultimi pulsanti della barra inseriscono un'interruzione di pagina (anche con Ctrl+Invio) e,
|   se è scelto il numero di corde, una tabulatura vuota in fondo al foglio; "INS" accende e spegne
|   la sovrascrittura (anche con il tasto Ins); l'ultimo accende e spegne la selezione a colonna.
| Accanto all'etichetta "Tabulatura" l'icona "i" apre la finestra che spiega questi ultimi quattro pulsanti.
| L'editor (Tiptap) è in resources/js/tab-editor.js (con i suoi pezzi in resources/js/tab-editor/) e scrive
| il documento nel campo nascosto "tab".
*/

import { html } from '../html.js';
import { defaultTuning, INSTRUMENTS, tuningDescription, tuningGroups, tuningLabel } from '../instrument.js';
import { ALIGNMENTS, FONTS, FONT_SIZES, HIGHLIGHTS, TEXT_COLORS } from '../songs.js';
import { emptyDocument } from '../tab-document.js';
import { vite } from '../vite.js';
import { icon } from './icons.js';

const FIELD = 'w-full rounded-md border border-gray-300 bg-white dark:border-gray-600 px-3 py-2 text-gray-900 scheme-light';
const CHECK = 'size-4 rounded border-gray-400 accent-gray-700 dark:accent-gray-200';
const BUTTON = 'flex size-8 cursor-pointer items-center justify-center rounded text-gray-700 hover:bg-gray-200 '
    + 'aria-pressed:bg-gray-300 aria-pressed:text-gray-900 aria-pressed:ring-1 aria-pressed:ring-gray-400 '
    + 'dark:text-gray-200 dark:hover:bg-gray-700 dark:aria-pressed:bg-gray-600 dark:aria-pressed:text-white';
const SEPARATOR = html`<span class="mx-2 h-6 w-px bg-gray-300 dark:bg-gray-600" aria-hidden="true"></span>`;

const error = (errors, field) => errors[field] && html`<p class="mt-1 text-sm text-red-600 dark:text-red-400">${errors[field]}</p>`;
const truthy = (value) => ['1', 'true'].includes(String(value)) || value === true;

function header(title, submitLabel, cancelUrl) {
    return html`
<div class="mb-6 flex flex-wrap items-center justify-between gap-4">
    <h1 class="text-2xl font-semibold">${title}</h1>

    <div class="flex items-center gap-1">
        <button type="submit" id="form-save" title="${submitLabel} (Ctrl+S)" aria-label="${submitLabel}"
                class="cursor-pointer rounded-md bg-amber-500 p-2 text-black hover:bg-amber-400">
            ${icon('save')}
        </button>
        <a href="${cancelUrl}" id="form-cancel" title="Annulla" aria-label="Annulla"
           class="rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white">
            ${icon('x-mark')}
        </a>
    </div>
</div>

<div id="discard-changes" popover role="alertdialog" aria-labelledby="discard-changes-title" tabindex="-1"
     class="outline-none m-auto h-fit w-full max-w-md rounded-lg border panel p-6 text-left shadow-xl backdrop:bg-black/40 dark:backdrop:bg-black/60">
    <h2 id="discard-changes-title" class="mb-2 text-lg font-semibold">Uscire senza salvare?</h2>
    <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
        Le modifiche non salvate andranno perse.
    </p>

    <div class="flex justify-end gap-2">
        <button type="button" popovertarget="discard-changes" popovertargetaction="hide"
                title="Continua a modificare" aria-label="Continua a modificare"
                class="cursor-pointer rounded-md p-2 text-gray-600 hover:text-gray-900 dark:text-gray-300 hover:bg-panel-hover dark:hover:text-white">
            ${icon('pencil')}
        </button>
        <a href="${cancelUrl}" title="Esci senza salvare" aria-label="Esci senza salvare"
           class="rounded-md bg-red-700 p-2 text-white hover:bg-red-800">
            ${icon('x-mark')}
        </a>
    </div>
</div>

<div id="reload-page" popover role="alertdialog" aria-labelledby="reload-page-title" tabindex="-1"
     class="outline-none m-auto h-fit w-full max-w-md rounded-lg border panel p-6 text-left shadow-xl backdrop:bg-black/40 dark:backdrop:bg-black/60">
    <h2 id="reload-page-title" class="mb-2 text-lg font-semibold">Ricaricare la pagina?</h2>
    <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
        Le modifiche apportate potrebbero andare perse.
    </p>

    <div class="flex justify-end gap-2">
        <button type="button" popovertarget="reload-page" popovertargetaction="hide"
                title="Continua a modificare" aria-label="Continua a modificare"
                class="cursor-pointer rounded-md p-2 text-gray-600 hover:text-gray-900 dark:text-gray-300 hover:bg-panel-hover dark:hover:text-white">
            ${icon('pencil')}
        </button>
        <button type="button" data-reload title="Ricarica" aria-label="Ricarica"
                class="cursor-pointer rounded-md bg-red-700 p-2 text-white hover:bg-red-800">
            ${icon('arrow-path')}
        </button>
    </div>
</div>`;
}

// Tavolozza del colore del testo o dell'evidenziatore: menu a tendina (<details>).
// La barretta colorata sotto l'icona mostra il colore attuale.
function palette(name, label, none, colors, barId) {
    return html`
                    <details class="relative">
                        <summary title="${label}" aria-label="${label}"
                                 class="flex h-8 w-10 cursor-pointer list-none flex-col items-center justify-center gap-0.5 rounded text-gray-700 hover:bg-gray-200 dark:text-gray-200 dark:hover:bg-gray-700 [&::-webkit-details-marker]:hidden">
                            ${name === 'color'
                                ? html`<span class="text-base font-bold leading-none" aria-hidden="true">A</span>`
                                : html`<span class="*:size-4" aria-hidden="true">${icon('highlighter')}</span>`}
                            <span id="${barId}" class="h-1 w-5 rounded-sm border border-gray-600" aria-hidden="true"></span>
                        </summary>
                        <div class="absolute left-0 top-full z-20 mt-1 w-44 rounded-md border panel p-2 shadow-xl">
                            <button type="button" data-palette="${name}" data-value=""
                                    class="mb-2 flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-panel-hover">
                                <span class="size-4 rounded-sm border border-gray-500 ${name === 'color' ? 'bg-black' : 'bg-white'}"></span>
                                ${none}
                            </button>
                            <div class="grid grid-cols-5 gap-1">
                                ${Object.entries(colors).map(([hex, colorName]) => html`
                                    <button type="button" data-palette="${name}" data-value="${hex}"
                                            title="${colorName}" aria-label="${colorName}"
                                            class="size-7 cursor-pointer rounded-sm border border-gray-300 hover:ring-2 hover:ring-gray-900 dark:border-gray-600 dark:hover:ring-white"
                                            style="background-color: ${hex}"></button>`)}
                            </div>
                        </div>
                    </details>`;
}

/*
| Finestra "Info pulsanti" (icona "i" accanto all'etichetta "Tabulatura"): in cima l'elenco
| delle scorciatoie da tastiera della pagina e del foglio, poi i pulsanti aggiunti apposta per le
| tabulature, nell'ordine della barra, dall'interruzione di pagina alla selezione a colonna. È un
| <dialog> come "Info aggiornamenti" (server/views/updates.js): si apre con showModal()
| (resources/js/tab-editor/toolbar.js) e si chiude con la X, con Esc o cliccando fuori.
*/
const HELP_ICON = 'flex size-8 shrink-0 items-center justify-center rounded bg-panel-hover text-gray-700 dark:text-gray-200';

function helpItem(iconHtml, name, items) {
    return html`
        <section class="py-5 first:pt-0 last:pb-0">
            <h3 class="mb-2 flex items-center gap-3 font-semibold">
                <span class="${HELP_ICON}" aria-hidden="true">${iconHtml}</span>
                ${name}
            </h3>
            <ul class="ml-11 space-y-1 text-sm text-gray-700 dark:text-gray-300">
                ${items.map((item) => html`<li>${item}</li>`)}
            </ul>
        </section>`;
}

// Scorciatoie da tastiera della pagina e del foglio, in cima alla finestra: tasti (uno o più, separati
// da "/") e cosa fanno.
const SHORTCUTS = [
    [['Ctrl+S'], 'Salva il brano'],
    [['Ctrl+Z'], 'Annulla l\'ultima modifica al foglio'],
    [['Ctrl+Y', 'Ctrl+Maiuscolo+Z'], 'Ripeti la modifica annullata'],
    [['Tab'], 'Sposta il testo alla colonna successiva multipla di 4 (con INS acceso sposta solo il cursore)'],
    [['Maiuscolo+Tab'], 'Esce dal foglio e torna al campo precedente'],
    [['Ctrl+Invio'], 'Interruzione di pagina'],
    [['Ins'], 'Accende e spegne la sovrascrittura'],
    [['Alt+trascina', 'Rotella+trascina'], 'Selezione a colonna (anche con il pulsante spento)'],
    [['Maiuscolo+Alt+frecce'], 'Selezione a colonna dalla tastiera'],
    [['Esc'], 'Chiude tavolozze e finestre e riporta al cursore normale; non esce dal form'],
];
// Riga dell'elenco delle scorciatoie: separata da quella sopra da una linea (la prima no).
const ROW = 'border-t border-panel-line py-1.5 [&:nth-child(-n+2)]:border-t-0 [&:nth-child(-n+2)]:pt-0';
const KEY = 'rounded border border-gray-300 bg-panel-hover px-1.5 py-0.5 font-mono text-xs text-gray-800 dark:border-gray-500 dark:text-gray-100';

function shortcutsSection() {
    return html`
        <section class="py-5 first:pt-0 last:pb-0">
            <h3 class="mb-2 font-semibold">Scorciatoie da tastiera</h3>
            <dl class="grid grid-cols-[auto_1fr] text-sm text-gray-700 dark:text-gray-300">
                ${SHORTCUTS.map(([keys, text]) => html`
                <dt class="${ROW} whitespace-nowrap pr-4">${keys.map((key, index) => html`${index > 0 ? ' / ' : ''}<kbd class="${KEY}">${key}</kbd>`)}</dt>
                <dd class="${ROW}">${text}</dd>`)}
            </dl>
        </section>`;
}

function toolbarHelpDialog() {
    return html`
<dialog id="tab-help-dialog" aria-labelledby="tab-help-title"
        class="m-auto w-full max-w-2xl rounded-lg border panel p-0 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm dark:backdrop:bg-black/60">
    <div class="flex max-h-[80vh] flex-col p-6">
        <div class="mb-4 flex items-center justify-between gap-4">
            <h2 id="tab-help-title" class="text-lg font-semibold">Info pulsanti</h2>
            <button type="button" data-close title="Chiudi" aria-label="Chiudi"
                    class="cursor-pointer rounded-md p-2 text-gray-600 hover:text-gray-900 dark:text-gray-300 hover:bg-panel-hover dark:hover:text-white">
                ${icon('x-mark')}
            </button>
        </div>

        <div class="-mr-2 min-h-0 divide-y divide-panel-line overflow-y-auto pr-2">
            ${helpItem(icon('page-break'), 'Interruzione di pagina', [
                'Fa iniziare su una pagina nuova il testo che segue il cursore: vale anche nella stampa e nei file .pdf e .docx. Nel foglio è una riga tratteggiata grigia: si seleziona e si cancella come un carattere.',
                'Scorciatoia: Ctrl+Invio.',
            ])}
            ${helpItem(icon('tab-staff'), 'Inserisci tabulatura vuota', [
                'Aggiunge in fondo al foglio una riga per corda, dalla più acuta alla più grave, con il nome della nota di ogni corda, lasciando una riga vuota dal testo sopra. Corde e note seguono il campo "Accordatura"; le barre restano in colonna anche con le note in diesis ("G |", "F#|").',
                'Se lo strumento non ha accordature (per esempio la voce) il pulsante è spento.',
            ])}
            ${helpItem(html`<span class="text-xs font-semibold leading-none">INS</span>`, 'Sovrascrittura', [
                'Quando è acceso: ogni carattere scritto sostituisce quello a destra del cursore invece di spingerlo avanti, la riga non si allunga e la tabulatura resta allineata.',
                'Comportamenti speciali: Backspace mette un "-" al posto del carattere cancellato e la barra spaziatrice scrive "-".',
                'Scorciatoia: tasto Ins.',
            ])}
            ${helpItem(icon('column-select'), 'Selezione a colonna', [
                'Quando è acceso: trascinando con il mouse si seleziona un rettangolo di caratteri su più righe, per esempio una battuta su tutte le corde. Genera un cursore su tutte le righe del blocco (un cursore per riga). Backspace e Canc cancellano il blocco; copia, taglia e incolla lavorano a colonna. Esc, un clic, Invio, Tab o le frecce riportano al cursore normale.',
                'Comportamenti speciali: usato in combinazione con il tasto INS, Backspace e la barra spaziatrice eseguono i loro comportamenti speciali su tutte le righe del blocco.',
                'Scorciatoie sempre funzionanti: trascina tenendo premuto Alt+clic sinistro, trascina con la rotella premuta oppure usa Maiuscolo+Alt+frecce.',
            ])}
            ${shortcutsSection()}
        </div>
    </div>
</dialog>`;
}

export function formPage({ song, old, errors }) {
    // Valore di un campo: quello appena inviato (se la validazione non è riuscita), altrimenti
    // quello salvato.
    const value = (field, saved) => (old && Object.hasOwn(old, field) ? old[field] : saved);

    const isNew = !song;
    const title = isNew ? 'Nuovo brano' : 'Modifica brano';
    const submitLabel = isNew ? 'Salva brano' : 'Salva modifiche';
    const action = isNew ? '/songs' : `/songs/${song.id}`;
    const cancelUrl = isNew ? '/songs' : `/songs/${song.id}`;

    // Il foglio viaggia come testo JSON in un campo nascosto.
    const tabJson = value('tab', null) ?? JSON.stringify(song?.tab ?? emptyDocument());

    // Strumento e accordatura scelti. Per un brano nuovo: il primo strumento (Basso) con la sua accordatura
    // proposta (4 corde standard); se il brano non ha l'accordatura, quella proposta per il suo strumento.
    const currentInstrument = value('instrument', song?.instrument ?? INSTRUMENTS[0].value);
    const currentTuning = String(value('tuning', song?.tuning ?? defaultTuning(currentInstrument)?.key) ?? '');

    return html`
    <form method="POST" action="${action}"${Object.keys(errors ?? {}).length ? html` data-unsaved` : ''}>
        ${!isNew && html`<input type="hidden" name="_method" value="PUT">`}
        ${header(title, submitLabel, cancelUrl)}

<div class="space-y-6">
    <div class="grid gap-6 sm:grid-cols-2">
        <div>
            <label for="artist" class="mb-1 block text-sm font-medium">Artista originale</label>
            <input type="text" id="artist" name="artist" value="${value('artist', song?.artist) ?? ''}" class="${FIELD}">
            ${error(errors, 'artist')}
        </div>

        <div>
            <label for="title" class="mb-1 block text-sm font-medium">Titolo</label>
            <input type="text" id="title" name="title" value="${value('title', song?.title) ?? ''}" class="${FIELD}">
            ${error(errors, 'title')}
        </div>

        <div>
            <div class="mb-1 flex items-center justify-between gap-4">
                <label for="instrument" class="text-sm font-medium">Strumento</label>
                <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                    <input type="hidden" name="show_instrument" value="0">
                    <input type="checkbox" id="show_instrument" name="show_instrument" value="1" class="${CHECK}"
                           ${truthy(value('show_instrument', song?.show_instrument ?? false)) && html`checked`}>
                    Mostra nel foglio
                </label>
            </div>
            <select id="instrument" name="instrument" class="${FIELD}">
                ${INSTRUMENTS.map((instrument) => html`
                    <option value="${instrument.value}" ${currentInstrument === instrument.value && html`selected`}>
                        ${instrument.label}
                    </option>`)}
            </select>
            ${error(errors, 'instrument')}
        </div>

        <div>
            <div class="mb-1 flex items-center">
                <label for="tuning" class="text-sm font-medium">Accordatura</label>
            </div>
            <select id="tuning" name="tuning" class="${FIELD} disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500">
                <option value="">—</option>
                ${INSTRUMENTS.map((instrument) => tuningGroups(instrument.value).map((group) => html`
                    <optgroup label="${group.label}" data-instrument="${instrument.value}">
                        ${group.tunings.map((tuning) => html`
                        <option value="${tuning.key}" data-instrument="${instrument.value}" data-notes="${tuning.notes.join(' ')}"
                                data-description="${tuningDescription(tuning)}"
                            ${currentInstrument === instrument.value && currentTuning === tuning.key && html`selected`}>
                            ${tuningLabel(tuning)}
                        </option>`)}
                    </optgroup>`))}
            </select>
            ${error(errors, 'tuning')}
        </div>

        <div>
            <div class="mb-1 flex items-center justify-between gap-4">
                <label for="band" class="text-sm font-medium">Il mio gruppo <span class="text-gray-500 dark:text-gray-400">(facoltativo)</span></label>
                <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                    <input type="hidden" name="show_band" value="0">
                    <input type="checkbox" id="show_band" name="show_band" value="1" class="${CHECK}"
                           ${truthy(value('show_band', song?.show_band ?? false)) && html`checked`}>
                    Mostra nel foglio
                </label>
            </div>
            <input type="text" id="band" name="band" value="${value('band', song?.band) ?? ''}"
                   placeholder="La band con cui suoni il brano" class="${FIELD}">
            ${error(errors, 'band')}
        </div>
    </div>

    <div>
        <div class="mb-1 flex items-center gap-1">
            <span class="block text-sm font-medium" id="tab-label">Tabulatura</span>
            <button type="button" id="tab-help" title="Info pulsanti" aria-label="Info pulsanti"
                    class="cursor-pointer rounded p-0.5 text-gray-500 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white *:size-4">
                ${icon('information-circle')}
            </button>
        </div>
        ${toolbarHelpDialog()}

        <div class="rounded-md border border-gray-300 dark:border-gray-700">
            <div id="tab-toolbar" role="toolbar" aria-labelledby="tab-label"
                 class="flex flex-wrap items-center gap-1 rounded-t-md border-b border-gray-300 bg-gray-100 dark:border-gray-700 dark:bg-gray-950 px-3 py-2">
                <select id="tab-font" title="Font" aria-label="Font"
                        class="w-44 rounded border border-gray-300 bg-white dark:border-gray-600 px-2 py-1 text-sm text-gray-900 scheme-light">
                    ${FONTS.map((font) => html`<option value="${font}" style="font-family: '${font}', monospace">${font}</option>`)}
                </select>

                <select id="tab-size" title="Dimensione carattere" aria-label="Dimensione carattere"
                        class="w-20 rounded border border-gray-300 bg-white dark:border-gray-600 px-2 py-1 text-sm text-gray-900 scheme-light">
                    ${FONT_SIZES.map((size) => html`<option value="${size}">${size} pt</option>`)}
                </select>

                ${SEPARATOR}

                ${[
                    ['bold', 'G', 'Grassetto', 'font-bold', 'toggleBold'],
                    ['italic', 'C', 'Corsivo', 'italic font-serif', 'toggleItalic'],
                    ['underline', 'S', 'Sottolineato', 'underline', 'toggleUnderline'],
                ].map(([mark, letter, label, style, command]) => html`
                    <button type="button" title="${label}" aria-label="${label}" aria-pressed="false"
                            data-command="${command}" data-mark="${mark}" class="${BUTTON}">
                        <span class="text-lg leading-none ${style}" aria-hidden="true">${letter}</span>
                    </button>`)}

                ${SEPARATOR}

                ${palette('color', 'Colore carattere', 'Automatico', TEXT_COLORS, 'tab-color-bar')}
                ${palette('highlight', 'Colore evidenziazione testo', 'Nessuno', Object.fromEntries(Object.entries(HIGHLIGHTS).map(([hex, [name]]) => [hex, name])), 'tab-highlight-bar')}

                ${SEPARATOR}

                ${Object.entries(ALIGNMENTS).map(([alignValue, label]) => html`
                    <button type="button" title="${label}" aria-label="${label}" aria-pressed="false"
                            data-command="align" data-value="${alignValue}" class="${BUTTON}">
                        ${icon(`align-${alignValue}`)}
                    </button>`)}

                ${SEPARATOR}

                <button type="button" title="Interruzione di pagina (Ctrl+Invio)" aria-label="Interruzione di pagina"
                        data-command="setPageBreak" class="${BUTTON}">
                    ${icon('page-break')}
                </button>

                <button type="button" id="tab-staff" title="Inserisci tabulatura vuota (scegli prima il numero di corde)"
                        aria-label="Inserisci tabulatura vuota" disabled
                        class="${BUTTON} disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">
                    ${icon('tab-staff')}
                </button>

                <button type="button" title="Sovrascrittura (Ins): i caratteri scritti sostituiscono quelli a destra del cursore"
                        aria-label="Sovrascrittura" aria-pressed="false"
                        data-command="toggleOverwrite" class="${BUTTON}">
                    <span class="text-xs font-semibold leading-none" aria-hidden="true">INS</span>
                </button>

                <button type="button" title="Selezione a colonna: trascinando, il mouse seleziona un rettangolo di caratteri (anche con Alt o con la rotella premuta)"
                        aria-label="Selezione a colonna" aria-pressed="false"
                        data-command="toggleColumnMode" class="${BUTTON}">
                    ${icon('column-select')}
                </button>
            </div>

            <div class="overflow-x-auto rounded-b-md bg-gray-200 p-6 dark:bg-gray-800 sm:p-10">
                <div class="tab-paper">
                    <div class="tab-paper-pages" aria-hidden="true"></div>
                    <div id="tab-editor" class="tab-sheet"></div>
                </div>
            </div>
        </div>

        <input type="hidden" id="tab" name="tab" value="${tabJson}">

        ${error(errors, 'tab')}
        ${error(errors, 'show_band')}
        ${error(errors, 'show_instrument')}
    </div>

    ${vite('resources/js/tab-editor.js')}
</div>
    </form>`;
}
