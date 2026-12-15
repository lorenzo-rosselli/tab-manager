/*
|--------------------------------------------------------------------------
| Foglio: tasti
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
| - NoFormatKeys: scorciatoie di formattazione disattivate. Ctrl+B/I/U, Ctrl+Maiuscolo+H, Ctrl+Maiuscolo+L/E
|   e Maiuscolo+Invio non fanno niente; la formattazione si sceglie dalla barra.
| - LineKeys: Home e Fine (anche con Maiuscolo e con Ctrl) li gestisce l'editor.
| - TabKey: nel foglio Tab non passa al campo successivo ma sposta il testo in orizzontale fino alla
|   colonna successiva multipla di 4, aggiungendo spazi (con la sovrascrittura accesa sposta solo il
|   cursore). Maiuscolo+Tab fa come sempre: esce dal foglio verso il campo precedente.
*/

import { Extension } from '@tiptap/core';
import { Selection, TextSelection } from '@tiptap/pm/state';

const TAB_SIZE = 4; // il tasto Tab porta alla colonna successiva multipla di 4

/* ---------------- Scorciatoie di formattazione disattivate ---------------- */

// Ctrl+B / Ctrl+I / Ctrl+U (anche con Maiuscolo), Ctrl+Maiuscolo+H / L / E e Maiuscolo+Invio non fanno niente:
// la formattazione si sceglie solo dalla barra. I tasti vengono "consumati" (return true), così non agiscono
// né l'editor né il browser (per esempio Ctrl+U, che aprirebbe il sorgente della pagina). Ctrl+Maiuscolo+R
// non è qui: resta il tasto Ricarica del browser (le scorciatoie dell'allineamento sono tolte da TextAlign).
export const NoFormatKeys = Extension.create({
    name: 'noFormatKeys',
    priority: 1000, // prima delle scorciatoie di grassetto, corsivo, sottolineato, evidenziatore e a capo

    addKeyboardShortcuts() {
        const keys = ['Mod-b', 'Mod-B', 'Mod-i', 'Mod-I', 'Mod-u', 'Mod-U', 'Mod-Shift-h', 'Mod-Shift-l', 'Mod-Shift-e', 'Shift-Enter'];
        return Object.fromEntries(keys.map((key) => [key, () => true]));
    },
});

// Home e Fine (anche con Maiuscolo per selezionare, e con Ctrl per l'inizio e la fine del foglio).
// Li gestisce l'editor invece del browser: il browser sposta il cursore nella pagina e l'editor lo legge
// solo un attimo dopo, quindi un tasto premuto subito dopo aver scritto andava perso (il cursore
// restava dov'era). Come nel browser, Home e Fine vanno all'inizio e alla fine della riga che si vede
// (in una riga lunga che va a capo da sola, del pezzo in cui si trova il cursore).
function lineEdge(view, dir) {
    const { $head } = view.state.selection;
    if (!$head.parent.isTextblock) {
        return null;
    }
    const start = $head.start();
    const end = $head.end();
    const dom = view.nodeDOM($head.before());
    if (!(dom instanceof HTMLElement)) {
        return dir < 0 ? start : end;
    }

    const caret = view.coordsAtPos($head.pos, $head.pos === end ? -1 : 1);
    const box = dom.getBoundingClientRect();
    const found = view.posAtCoords({ left: dir < 0 ? box.left + 1 : box.right - 1, top: (caret.top + caret.bottom) / 2 });
    const pos = found ? found.pos : (dir < 0 ? start : end);

    return Math.min(end, Math.max(start, pos));
}

export const LineKeys = Extension.create({
    name: 'lineKeys',

    addKeyboardShortcuts() {
        const move = (pos, extend) => {
            const { state, view } = this.editor;
            if (pos === null) {
                return false;
            }
            const anchor = extend ? state.selection.anchor : pos;
            view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, anchor, pos)).scrollIntoView());

            return true;
        };
        const edge = (dir) => lineEdge(this.editor.view, dir);
        const docEdge = (dir) => (dir < 0 ? Selection.atStart(this.editor.state.doc) : Selection.atEnd(this.editor.state.doc)).head;

        return {
            Home: () => move(edge(-1), false),
            End: () => move(edge(1), false),
            'Shift-Home': () => move(edge(-1), true),
            'Shift-End': () => move(edge(1), true),
            'Mod-Home': () => move(docEdge(-1), false),
            'Mod-End': () => move(docEdge(1), false),
            'Shift-Mod-Home': () => move(docEdge(-1), true),
            'Shift-Mod-End': () => move(docEdge(1), true),
        };
    },
});

// Tasto Tab nel foglio. Invece di passare al campo successivo del form, porta il cursore alla
// "fermata" successiva: la prima colonna multipla di TAB_SIZE (contando i caratteri dall'inizio della
// riga). Si usano spazi e non il carattere di tabulazione: con un font a larghezza fissa gli spazi
// restano allineati uguali sullo schermo e nel file .docx, mentre le tabulazioni del .docx cadono altrove.
// - Scrittura normale: inserisce gli spazi che servono (con del testo selezionato, lo sostituisce).
// - Sovrascrittura accesa: non cambia il testo, sposta solo il cursore a destra; se la riga finisce
//   prima, la allunga con spazi.
export const TabKey = Extension.create({
    name: 'tabKey',

    addKeyboardShortcuts() {
        return {
            Tab: () => {
                const { state, view } = this.editor;
                const { from, to, empty, $from } = state.selection;
                const line = $from.parent;

                // Colonna del cursore: caratteri dall'inizio della riga (o dall'ultimo a capo).
                const before = line.textBetween(0, $from.parentOffset, '\n', '\n');
                const column = before.length - (before.lastIndexOf('\n') + 1);
                const spaces = TAB_SIZE - (column % TAB_SIZE);

                let tr;

                if (this.editor.storage.overwrite.enabled && empty) {
                    // Quanti caratteri ci sono ancora a destra prima della fine della riga.
                    const after = line.textBetween($from.parentOffset, line.content.size, '\n', '\n');
                    const end = after.indexOf('\n');
                    const available = end === -1 ? after.length : end;
                    const move = Math.min(spaces, available);

                    tr = state.tr;
                    if (move < spaces) {
                        tr.insertText(' '.repeat(spaces - move), from + move);
                    }
                    tr.setSelection(TextSelection.create(tr.doc, from + spaces));
                } else {
                    tr = state.tr.insertText(' '.repeat(spaces), from, to);
                }

                view.dispatch(tr.scrollIntoView());

                return true; // il browser non sposta il focus su un altro campo
            },
        };
    },
});
