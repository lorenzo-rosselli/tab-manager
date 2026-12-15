/*
|--------------------------------------------------------------------------
| Foglio: righe e righe vuote
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
| - Una riga = un paragrafo (OneLinePerParagraph, splitHardBreaks): gli "a capo" del testo incollato (per
|   esempio da una pagina web) o dei brani salvati prima diventano righe separate. Così la selezione a
|   colonna, che conta le colonne dall'inizio del paragrafo, funziona su qualsiasi testo.
| - Righe vuote (EmptyLineFont): hanno anche loro un font e una dimensione (come il segno di paragrafo nel
|   formato .docx), così cambiando la dimensione di più righe cambia anche l'altezza di quelle vuote.
*/

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';

/* ---------------- Una riga = un paragrafo ---------------- */

// Ogni riga del foglio deve essere un paragrafo: la selezione a colonna (e il calcolo di riga e
// colonna) conta i caratteri dall'inizio del paragrafo. Il testo copiato da una pagina web porta
// spesso degli "a capo" (<br>) dentro lo stesso paragrafo: qui ogni a capo diventa una riga nuova,
// con lo stesso allineamento; se la riga nuova è vuota, prende font e dimensione dell'a capo.
// Vale per tutto ciò che entra nel foglio (incolla, trascinamento...) e per i brani già salvati
// con degli a capo, appena si aprono (vedi "Brani salvati con degli a capo" in resources/js/tab-editor.js).
export function splitHardBreaks(tr) {
    const breaks = [];

    tr.doc.descendants((node, pos) => {
        if (node.type.name === 'hardBreak') {
            breaks.push({ node, pos });
        }

        return node.isBlock; // dentro i paragrafi sì, dentro il testo no
    });

    // Dal fondo verso l'inizio: le posizioni degli a capo precedenti non cambiano.
    breaks.reverse().forEach(({ node, pos }) => {
        const paragraph = tr.doc.resolve(pos).parent;
        if (paragraph.type.name !== 'paragraph') {
            return;
        }

        const format = lineFormat(node.marks.find((mark) => mark.type.name === 'textStyle')?.attrs);
        const attrs = { textAlign: paragraph.attrs.textAlign, ...(format ?? lineFormat(paragraph.attrs)) };

        tr.delete(pos, pos + 1).split(pos, 1, [{ type: paragraph.type, attrs }]);
    });

    return breaks.length > 0;
}

export const OneLinePerParagraph = Extension.create({
    name: 'oneLinePerParagraph',

    addProseMirrorPlugins() {
        return [new Plugin({
            key: new PluginKey('oneLinePerParagraph'),

            appendTransaction(transactions, oldState, newState) {
                if (!transactions.some((transaction) => transaction.docChanged)) {
                    return null;
                }
                const tr = newState.tr;

                return splitHardBreaks(tr) ? tr : null;
            },
        })];
    },
});

/* ---------------- Font e dimensione delle righe vuote ---------------- */

// Una riga vuota non ha testo, quindi non ha segni di font o di dimensione: senza questa estensione
// sarebbe sempre alta come il testo predefinito (Lucida Console 12 pt), anche in mezzo a righe a 14 pt.
// Come il segno di paragrafo nel formato .docx, ogni paragrafo può avere un suo font e una sua dimensione
// (attributi fontFamily e fontSize del paragrafo), che contano solo quando il paragrafo è vuoto:
// app.css li applica alle righe vuote, l'anteprima e il file .docx li leggono dal server (server/tab-document.js).
// Il formato di una riga vuota si decide così:
// 1. scegliendo font o dimensione dalla barra con una selezione: anche le righe vuote selezionate
//    (comando setEmptyLinesFormat, usato dalla barra insieme a setFontFamily e setFontSize);
// 2. con il cursore nella riga vuota: i segni "in attesa" (font o dimensione scelti dalla barra lì,
//    oppure portati da Invio dalla riga di sopra) o, se la riga è appena stata svuotata, il formato
//    del testo che aveva;
// 3. scrivendo in una riga vuota, il testo prende il suo formato.
const LINE_SIZE = /^\d{1,2}pt$/;          // es. "12pt"
const LINE_FONT = /^[A-Za-z][A-Za-z ]*$/;  // es. "Courier New"

// Solo font e dimensione, e solo se hanno un valore: null se non c'è niente.
function lineFormat(attrs) {
    const format = {};

    if (LINE_SIZE.test(attrs?.fontSize ?? '')) format.fontSize = attrs.fontSize;
    if (LINE_FONT.test(attrs?.fontFamily ?? '')) format.fontFamily = attrs.fontFamily;

    return Object.keys(format).length ? format : null;
}

const isEmptyLine = (node) => node?.type.name === 'paragraph' && node.content.size === 0;

export const EmptyLineFont = Extension.create({
    name: 'emptyLineFont',

    addGlobalAttributes() {
        return [{
            types: ['paragraph'],
            attributes: {
                // keepOnSplit: false → con Invio la riga nuova prende il formato dai segni (regola 2).
                fontSize: {
                    default: null,
                    keepOnSplit: false,
                    parseHTML: (element) => (LINE_SIZE.test(element.dataset.lineSize ?? '') ? element.dataset.lineSize : null),
                    renderHTML: (attributes) => (LINE_SIZE.test(attributes.fontSize ?? '')
                        ? { 'data-line-size': attributes.fontSize, style: `--line-size: ${attributes.fontSize}` }
                        : {}),
                },
                fontFamily: {
                    default: null,
                    keepOnSplit: false,
                    parseHTML: (element) => (LINE_FONT.test(element.dataset.lineFont ?? '') ? element.dataset.lineFont : null),
                    renderHTML: (attributes) => (LINE_FONT.test(attributes.fontFamily ?? '')
                        ? { 'data-line-font': attributes.fontFamily, style: `--line-font: '${attributes.fontFamily}'` }
                        : {}),
                },
            },
        }];
    },

    addCommands() {
        return {
            // 1. Righe vuote nella selezione: prendono il font e/o la dimensione scelti dalla barra.
            setEmptyLinesFormat: (format) => ({ tr, dispatch }) => {
                if (dispatch) {
                    tr.selection.ranges.forEach(({ $from, $to }) => {
                        tr.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
                            if (isEmptyLine(node)) {
                                tr.setNodeMarkup(pos, null, { ...node.attrs, ...format });
                            }
                        });
                    });
                }

                return true;
            },
        };
    },

    addProseMirrorPlugins() {
        return [new Plugin({
            key: new PluginKey('emptyLineFont'),

            appendTransaction(transactions, oldState, newState) {
                const docChanged = transactions.some((transaction) => transaction.docChanged);
                const marksChanged = transactions.some((transaction) => transaction.storedMarksSet);
                const tr = newState.tr;
                // Segni "in attesa" (font, grassetto... per il prossimo testo scritto). Un passo che
                // cambia il documento li cancella: se ne aggiungiamo uno, vanno rimessi (regola 3).
                const pending = newState.storedMarks;

                // Cambia font e/o dimensione di una riga vuota, se è diverso.
                const setFormat = (pos, format, replace = false) => {
                    const node = tr.doc.nodeAt(pos);
                    const attrs = replace
                        ? { ...node.attrs, fontSize: format?.fontSize ?? null, fontFamily: format?.fontFamily ?? null }
                        : { ...node.attrs, ...format };

                    if (attrs.fontSize !== node.attrs.fontSize || attrs.fontFamily !== node.attrs.fontFamily) {
                        tr.setNodeMarkup(pos, null, attrs);
                    }
                };

                // 2. Riga vuota con il cursore.
                const $cursor = tr.selection.$from;
                if (tr.selection.empty && isEmptyLine($cursor.parent) && (docChanged || marksChanged)) {
                    const pos = $cursor.before();
                    const stored = pending?.find((mark) => mark.type.name === 'textStyle');
                    const format = lineFormat(stored?.attrs);

                    if (format) {
                        setFormat(pos, format);
                    } else if (docChanged) {
                        // Appena svuotata? Allora prende il formato dell'ultimo pezzo di testo che aveva.
                        const mapping = new Mapping();
                        transactions.forEach((transaction) => mapping.appendMapping(transaction.mapping));
                        const old = oldState.doc.nodeAt(mapping.invert().map(pos));

                        if (old?.type.name === 'paragraph' && old.content.size > 0) {
                            let last = null;
                            old.forEach((child) => {
                                if (child.isText) last = child;
                            });
                            const style = last?.marks.find((mark) => mark.type.name === 'textStyle');
                            setFormat(pos, lineFormat(style?.attrs), true);
                        }
                    }
                }

                // 3. Cursore in una riga vuota con un formato: il testo che si scrive lo prende
                //    (segni "in attesa", come quando si sceglie la dimensione dalla barra).
                const line = tr.selection.empty ? tr.doc.resolve(tr.selection.from).parent : null;
                const format = isEmptyLine(line) ? lineFormat(line.attrs) : null;

                if (format) {
                    const stored = pending ?? [];
                    const current = stored.find((mark) => mark.type.name === 'textStyle');
                    const attrs = { ...(current?.attrs ?? {}), ...format };

                    if (tr.docChanged || current?.attrs.fontSize !== attrs.fontSize || current?.attrs.fontFamily !== attrs.fontFamily) {
                        tr.setStoredMarks([
                            ...stored.filter((mark) => mark.type.name !== 'textStyle'),
                            newState.schema.marks.textStyle.create(attrs),
                        ]);
                    }
                } else if (tr.docChanged && pending) {
                    tr.setStoredMarks(pending);
                }

                return tr.docChanged || tr.storedMarksSet ? tr : null;
            },
        })];
    },
});
