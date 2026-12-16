/*
|--------------------------------------------------------------------------
| Foglio: righe automatiche in cima
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
|   "Artista - Titolo"                       centrata, grassetto, 16 pt
|   "Strumento: Basso (4 corde, Standard: G D A E) - Nome del gruppo"   centrata, corsivo, 8 pt
|      (solo le parti spuntate con "Mostra nel foglio"; senza spunte la riga non c'è)
| - AutoLine (estensione): attributi auto / autoText dei paragrafi e blocco del testo. Il testo delle righe
|   lo scrive solo l'app: non si può modificare (si può solo formattare dalla barra) e sopra di loro non si
|   può scrivere, il foglio inizia sempre da lì.
| - setupAutoLines: le righe seguono i campi del form (artista, titolo, strumento, gruppo, spunte).
|   Ogni riga ricorda il testo scritto in automatico (autoText): nei brani salvati quando le righe si
|   potevano ancora modificare a mano, una riga con un testo diverso resta com'è e non viene più toccata.
*/

import { Extension } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';

// Attributi in più sui paragrafi per riconoscere le righe automatiche.
// keepOnSplit: false → andando a capo alla fine di una riga automatica, il nuovo paragrafo è normale.
//
// Righe automatiche bloccate: il loro testo lo scrive solo l'app (transazioni con il segno AUTO_META,
// vedi syncAutoLines). Ogni altra modifica che cambierebbe il testo di una riga automatica, la toglierebbe,
// o metterebbe qualcosa sopra di lei viene scartata (filterTransaction). La formattazione (segni e
// allineamento) invece si può cambiare: non tocca il testo.
// Perché "seleziona tutto" e poi scrivi / cancella / incolla / taglia funzioni ancora, prima di questi
// comandi una selezione che parte dalle righe automatiche e va oltre viene accorciata: inizia sotto di loro.
// Le righe automatiche incollate (copiate dal foglio) diventano righe normali.
export const AUTO_META = 'autoLines';

// Firma delle righe automatiche: tipo e testo di ognuna, più quanti blocchi normali ci sono sopra la prima.
function autoSignature(doc) {
    const lines = [];
    let above = 0;

    doc.forEach((node) => {
        if (node.attrs.auto) {
            lines.push(`${node.attrs.auto}\u0000${node.textContent}`);
        } else if (lines.length === 0) {
            above += 1;
        }
    });

    return { lines: lines.join('\u0001'), above: lines.length ? above : 0, count: lines.length };
}

// Fine delle righe automatiche in cima al foglio (0 se il foglio non inizia con una riga automatica).
function autoEnd(doc) {
    let end = 0;
    let open = true;

    doc.forEach((node, offset) => {
        if (open && node.attrs.auto) {
            end = offset + node.nodeSize;
        } else {
            open = false;
        }
    });

    return end;
}

// Se la selezione parte dalle righe automatiche e va oltre, la fa iniziare subito sotto di loro.
function clampToEditable(view) {
    const { state } = view;
    const { from, to, empty } = state.selection;
    const end = autoEnd(state.doc);

    if (empty || end === 0 || from >= end || to <= end) {
        return;
    }

    view.dispatch(state.tr.setSelection(TextSelection.between(state.doc.resolve(end), state.doc.resolve(to))));
}

export const AutoLine = Extension.create({
    name: 'autoLine',
    priority: 1100, // i suoi controlli vengono prima di quelli della selezione a colonna e della sovrascrittura

    addProseMirrorPlugins() {
        return [new Plugin({
            key: new PluginKey('autoLineLock'),

            filterTransaction(tr, state) {
                if (!tr.docChanged || tr.getMeta(AUTO_META)) {
                    return true;
                }

                const before = autoSignature(state.doc);
                const after = autoSignature(tr.doc);

                return before.lines === after.lines && after.above <= before.above;
            },

            props: {
                handleKeyDown(view, event) {
                    if (['Backspace', 'Delete', 'Enter'].includes(event.key)) {
                        clampToEditable(view);
                    }

                    return false;
                },

                handleTextInput(view, from, to, text) {
                    const end = autoEnd(view.state.doc);

                    if (end === 0 || from >= end || to <= end) {
                        return false;
                    }

                    clampToEditable(view);
                    const { selection } = view.state;
                    view.dispatch(view.state.tr.insertText(text, selection.from, selection.to));

                    return true;
                },

                handlePaste(view) {
                    clampToEditable(view);

                    return false;
                },

                handleDOMEvents: {
                    cut(view) {
                        clampToEditable(view);

                        return false;
                    },
                },

                // Le righe automatiche copiate dal foglio e incollate diventano righe normali.
                transformPasted(slice) {
                    const strip = (fragment) => {
                        const nodes = [];
                        fragment.forEach((node) => {
                            const attrs = node.attrs?.auto ? { ...node.attrs, auto: null, autoText: null } : node.attrs;
                            nodes.push(node.isText ? node : node.type.create(attrs, strip(node.content), node.marks));
                        });

                        return Fragment.from(nodes);
                    };

                    return new Slice(strip(slice.content), slice.openStart, slice.openEnd);
                },
            },
        })];
    },

    addGlobalAttributes() {
        return [{
            types: ['paragraph'],
            attributes: {
                auto: {
                    default: null,
                    keepOnSplit: false,
                    parseHTML: (element) => element.getAttribute('data-auto'),
                    renderHTML: (attributes) => (attributes.auto ? { 'data-auto': attributes.auto } : {}),
                },
                autoText: {
                    default: null,
                    keepOnSplit: false,
                    parseHTML: (element) => element.getAttribute('data-auto-text'),
                    renderHTML: (attributes) => (attributes.autoText ? { 'data-auto-text': attributes.autoText } : {}),
                },
            },
        }];
    },
});

// Le righe automatiche seguono i campi del form: si aggiornano a ogni modifica di artista, titolo, gruppo,
// strumento e spunte "Mostra nel foglio".
export function setupAutoLines(editor, fields) {
    const ORDER = ['header', 'info'];

    // Testo che ogni riga automatica dovrebbe avere ora ('' = la riga non deve esserci).
    function expectedTexts() {
        const instrumentLabel = fields.instrument.options[fields.instrument.selectedIndex]?.text.trim() ?? '';
        // Accordatura scelta, accanto allo strumento: "Basso (4 corde, Drop D: G D A D)"; la voce non ne ha.
        const tuning = fields.tuning && !fields.tuning.disabled ? fields.tuning.selectedOptions[0]?.dataset.description : '';
        const instrument = tuning ? `${instrumentLabel} (${tuning})` : instrumentLabel;

        return {
            header: [fields.artist.value.trim(), fields.title.value.trim()].filter(Boolean).join(' - '),
            // "Strumento: Basso (4 corde, Standard: G D A E) - Nome del gruppo", oppure solo una delle due parti
            info: [
                fields.showInstrument.checked ? `Strumento: ${instrument}` : '',
                fields.showBand.checked ? fields.band.value.trim() : '',
            ].filter(Boolean).join(' - '),
        };
    }

    // Cerca una riga automatica tra i paragrafi del documento: restituisce nodo e posizione.
    function findAuto(doc, kind) {
        let found = null;

        doc.forEach((node, offset) => {
            if (!found && node.attrs.auto === kind) {
                found = { node, pos: offset };
            }
        });

        return found;
    }

    // Riga automatica nuova, oppure con il testo aggiornato: se la riga c'era già, tiene la formattazione
    // scelta dalla barra (allineamento e segni del primo carattere).
    function autoParagraph(kind, text, previous = null) {
        const { schema } = editor.state;
        const header = kind === 'header';
        const marks = previous?.firstChild?.marks ?? [
            header ? schema.marks.bold.create() : schema.marks.italic.create(),
            schema.marks.textStyle.create({ fontSize: header ? '16pt' : '8pt' }),
        ];
        const attrs = previous ? { ...previous.attrs, autoText: text } : { textAlign: 'center', auto: kind, autoText: text };

        return schema.nodes.paragraph.create(attrs, schema.text(text, marks));
    }

    // opening = true (apertura del form): si aggiorna solo il testo delle righe che ci sono già, senza
    // aggiungerne o toglierne (i brani salvati senza righe automatiche restano come sono).
    function syncAutoLines({ opening = false } = {}) {
        const expected = expectedTexts();
        const tr = editor.state.tr;

        ORDER.forEach((kind, index) => {
            const text = expected[kind];
            const existing = findAuto(tr.doc, kind);

            if (existing) {
                const untouched = existing.node.textContent === existing.node.attrs.autoText;

                if (!untouched) {
                    return; // modificata a mano: resta com'è
                }
                if (text === '') {
                    if (opening) return;
                    tr.delete(existing.pos, existing.pos + existing.node.nodeSize);
                } else if (text !== existing.node.attrs.autoText) {
                    tr.replaceWith(existing.pos, existing.pos + existing.node.nodeSize, autoParagraph(kind, text, existing.node));
                }

                return;
            }

            if (text === '' || opening) {
                return;
            }

            // Posizione: subito dopo la riga automatica che la precede (titolo → strumento/gruppo).
            let pos = 0;
            ORDER.slice(0, index).forEach((previous) => {
                tr.doc.forEach((node, offset) => {
                    if (node.attrs.auto === previous) pos = offset + node.nodeSize;
                });
            });

            tr.insert(pos, autoParagraph(kind, text));
        });

        if (tr.docChanged) {
            // Scritta dall'app (passa il blocco delle righe automatiche) e fuori dalla cronologia di Annulla:
            // Ctrl+Z annulla solo le modifiche fatte nel foglio, le righe seguono sempre i campi.
            editor.view.dispatch(tr.setMeta(AUTO_META, true).setMeta('addToHistory', false));
        }
    }

    ['title', 'artist', 'band'].forEach((name) => fields[name].addEventListener('input', () => syncAutoLines()));
    [fields.instrument, fields.tuning, fields.showInstrument, fields.showBand].forEach((field) => field?.addEventListener('change', () => syncAutoLines()));

    // All'apertura le righe che ci sono già si allineano ai campi (per esempio l'accordatura accanto allo
    // strumento nei brani salvati prima): è una preparazione, non conta come modifica (tab-editor.js prende
    // la "fotografia" del form dopo).
    syncAutoLines({ opening: true });
}
