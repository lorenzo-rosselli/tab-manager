/*
|--------------------------------------------------------------------------
| Editor del foglio della tabulatura (pagine "Nuovo brano" e "Modifica brano")
|--------------------------------------------------------------------------
| Usa Tiptap (https://tiptap.dev, licenza MIT), un editor di testo ricco.
| Qui si crea l'editor e si collegano i pezzi, che stanno nella cartella resources/js/tab-editor/:
| - auto-lines.js     righe automatiche in cima al foglio ("Artista - Titolo", "Strumento: … - Gruppo"),
|                     con il testo bloccato, che seguono i campi del form;
| - lines.js          una riga = un paragrafo, font e dimensione delle righe vuote;
| - keys.js           scorciatoie di formattazione disattivate, Home/Fine, tasto Tab;
| - overwrite.js      sovrascrittura (pulsante "INS" o tasto Ins);
| - column-select.js  selezione a colonna (Alt + trascinamento, rotella o pulsante nella barra);
| - page-break.js     interruzione di pagina e pagine A4 (calcolo in resources/js/tab-pages.js);
| - paste.js          testo incollato: righe, colori, evidenziatori, font e dimensioni;
| - toolbar.js        barra di formattazione e finestra "Info pulsanti";
| - staff.js          numero di corde e tabulatura vuota;
| - leave-guard.js    uscita con modifiche non salvate (Annulla, Indietro, Ricarica, chiusura), Ctrl+S e un
|                     solo invio del form.
| Il documento (in JSON) viene copiato a ogni modifica nel campo nascosto "tab", che parte col form.
*/

import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import { AUTO_META, AutoLine, setupAutoLines } from './tab-editor/auto-lines.js';
import { EmptyLineFont, OneLinePerParagraph, splitHardBreaks } from './tab-editor/lines.js';
import { LineKeys, NoFormatKeys, TabKey } from './tab-editor/keys.js';
import { Overwrite } from './tab-editor/overwrite.js';
import { ColumnSelect } from './tab-editor/column-select.js';
import { PageBreak, createPagination } from './tab-editor/page-break.js';
import { createPaste } from './tab-editor/paste.js';
import { setupToolbar } from './tab-editor/toolbar.js';
import { setupStaff } from './tab-editor/staff.js';
import { setupLeaveGuard, setupSaveKey } from './tab-editor/leave-guard.js';

const element = document.getElementById('tab-editor');

if (element) {
    const form = element.closest('form');
    const input = document.getElementById('tab');
    const toolbar = document.getElementById('tab-toolbar');
    const paste = createPaste(toolbar);
    // La barra si collega dopo aver creato l'editor: fino ad allora le transazioni non la aggiornano.
    let refreshToolbar = () => {};

    const fields = {
        title: form.elements.title,
        artist: form.elements.artist,
        band: form.elements.band,
        instrument: form.elements.instrument,
        tuning: form.elements.tuning,
        showInstrument: document.getElementById('show_instrument'),
        showBand: document.getElementById('show_band'),
    };

    const editor = new Editor({
        element,
        extensions: [
            // Solo ciò che serve: paragrafi, a capo (letti e trasformati in righe), grassetto, corsivo, sottolineato, annulla/ripeti.
            StarterKit.configure({
                blockquote: false,
                bulletList: false,
                code: false,
                codeBlock: false,
                heading: false,
                horizontalRule: false,
                link: false,
                listItem: false,
                listKeymap: false,
                orderedList: false,
                strike: false,
                trailingNode: false,
            }),
            TextStyleKit.configure({ backgroundColor: false, lineHeight: false }), // font, dimensione, colore
            paste.PastedHighlight.configure({ multicolor: true }),                  // evidenziatore a più colori
            // Senza le scorciatoie Ctrl+Maiuscolo+L / E / R (vedi NoFormatKeys).
            TextAlign.extend({ addKeyboardShortcuts: () => ({}) }).configure({ types: ['paragraph'], alignments: ['left', 'center', 'right'] }),
            AutoLine,
            NoFormatKeys,
            OneLinePerParagraph,
            PageBreak,
            Overwrite,
            ColumnSelect,
            TabKey,
            LineKeys,
            EmptyLineFont,
            createPagination(element),
        ],
        content: JSON.parse(input.value),
        // Niente scorciatoie "markdown" (es. *testo* → corsivo): in una tabulatura * e _ sono testo.
        enableInputRules: false,
        enablePasteRules: false,
        editorProps: {
            attributes: { spellcheck: 'false', 'aria-label': 'Tabulatura', 'aria-multiline': 'true' },
            // Testo incollato: righe, colori, evidenziatori, font e dimensioni (vedi tab-editor/paste.js).
            clipboardTextParser: paste.clipboardTextParser,
            transformPasted: paste.transformPasted,
        },
        onUpdate: ({ editor }) => {
            input.value = JSON.stringify(editor.getJSON());
        },
        onTransaction: () => refreshToolbar(),
    });

    refreshToolbar = setupToolbar(editor, toolbar);
    setupStaff(editor, form, fields);
    setupAutoLines(editor, fields);

    /* ---------------- Brani salvati con degli a capo ---------------- */

    // Si sistemano qui (vedi OneLinePerParagraph), fuori dalla cronologia di Annulla: dopo la preparazione
    // della barra (che si aggiorna a ogni transazione) e prima della "fotografia" del form (setupLeaveGuard, qui sotto), così
    // non contano come una modifica. Non in onCreate: Tiptap lo chiama più tardi, a fotografia già presa.
    const openingTr = editor.state.tr;
    if (splitHardBreaks(openingTr)) {
        editor.view.dispatch(openingTr.setMeta('addToHistory', false).setMeta(AUTO_META, true));
    }

    // Uscita con modifiche non salvate: dopo la preparazione del form (es. corde proposte), così la
    // "fotografia" del form è quella pronta.
    setupLeaveGuard(editor, form);

    refreshToolbar();
}

setupSaveKey();
