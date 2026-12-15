/*
|--------------------------------------------------------------------------
| Foglio: sovrascrittura (pulsante "INS" nella barra o tasto Ins)
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
| Scrivendo, ogni carattere sostituisce quello a destra del cursore invece di spingerlo avanti, così le
| righe della tabulatura restano allineate; Backspace rimette un trattino al posto del carattere cancellato
| e la barra spaziatrice scrive un trattino invece dello spazio.
| Ogni volta che si apre il form parte spenta (come il pulsante della selezione a colonna).
*/

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';

// Sovrascrittura (tasto Ins): con la modalità accesa, ogni carattere scritto
// sostituisce quello a destra del cursore (per esempio un "5" prende il posto di un "-" e la riga
// della tabulatura non si allunga). Vale solo scrivendo senza selezione e dentro lo stesso paragrafo:
// in fondo alla riga, o con del testo selezionato, si scrive come sempre.
// Backspace, con la modalità accesa, non accorcia la riga: il carattere prima del cursore diventa "-"
// e il cursore torna indietro di uno (all'inizio del paragrafo o con una selezione fa come sempre).
// La barra spaziatrice, con la modalità accesa e senza selezione, scrive un "-" invece dello spazio
// (sostituisce il carattere a destra, o lo aggiunge in fondo alla riga) e il cursore va avanti di uno.
export const Overwrite = Extension.create({
    name: 'overwrite',

    addStorage() {
        return { enabled: false }; // ogni volta che si apre il form la sovrascrittura parte spenta
    },

    onCreate() {
        // Classe sul foglio: con la sovrascrittura il cursore diventa un blocco (vedi app.css).
        this.editor.view.dom.classList.toggle('is-overwrite', this.storage.enabled);
    },

    addCommands() {
        return {
            toggleOverwrite: () => ({ editor, tr, dispatch }) => {
                if (dispatch) {
                    const storage = editor.storage.overwrite;
                    storage.enabled = !storage.enabled;
                    editor.view.dom.classList.toggle('is-overwrite', storage.enabled);
                    tr.setMeta('overwrite', storage.enabled); // la transazione aggiorna la barra
                }

                return true;
            },
        };
    },

    addKeyboardShortcuts() {
        return {
            Insert: () => this.editor.commands.toggleOverwrite(), // tasto Ins
            Backspace: () => {
                if (!this.storage.enabled) {
                    return false;
                }

                const { state, view } = this.editor;
                const { empty, from, $from } = state.selection;
                const before = $from.nodeBefore; // cosa c'è a sinistra del cursore

                if (!empty || !before?.isText) {
                    return false; // Backspace normale
                }

                // Il trattino tiene solo font e dimensione del carattere cancellato (così resta largo
                // uguale e la riga allineata), non grassetto, colori o evidenziatore.
                const style = before.marks.find((mark) => mark.type.name === 'textStyle');
                const { fontFamily = null, fontSize = null } = style?.attrs ?? {};
                const marks = fontFamily || fontSize
                    ? [state.schema.marks.textStyle.create({ fontFamily, fontSize })]
                    : [];

                const tr = state.tr.replaceWith(from - 1, from, state.schema.text('-', marks));
                tr.setSelection(TextSelection.create(tr.doc, from - 1));
                view.dispatch(tr.scrollIntoView());

                return true;
            },
        };
    },

    addProseMirrorPlugins() {
        const storage = this.storage;

        return [new Plugin({
            key: new PluginKey('overwrite'),
            props: {
                handleTextInput(view, from, to, text) {
                    if (!storage.enabled || from !== to) {
                        return false; // scrittura normale
                    }

                    // La barra spaziatrice scrive un trattino: si va avanti lungo la riga della
                    // tabulatura senza lasciare buchi (come Backspace, che rimette un "-").
                    if (text === ' ') {
                        text = '-';
                    }

                    const after = view.state.doc.resolve(from).nodeAfter; // cosa c'è a destra del cursore
                    if (!after?.isText) {
                        if (text !== '-') {
                            return false; // fine del paragrafo (o un a capo): si aggiunge come sempre
                        }
                        // Spazio in fondo alla riga: si aggiunge il trattino al posto dello spazio.
                        view.dispatch(view.state.tr.insertText('-', from).scrollIntoView());

                        return true;
                    }

                    const length = Math.min(text.length, after.text.length);
                    const tr = view.state.tr.insertText(text, from, from + length);
                    // Il cursore va dopo il carattere scritto (da solo resterebbe davanti).
                    tr.setSelection(TextSelection.create(tr.doc, from + text.length));
                    view.dispatch(tr.scrollIntoView());

                    return true;
                },
            },
        })];
    },
});
