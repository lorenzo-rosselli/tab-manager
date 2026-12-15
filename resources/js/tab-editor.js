/*
|--------------------------------------------------------------------------
| Editor del foglio della tabulatura (pagine "Nuovo brano" e "Modifica brano")
|--------------------------------------------------------------------------
| Usa Tiptap (https://tiptap.dev, licenza MIT), un editor di testo ricco.
| - La barra di formattazione applica font, dimensione, grassetto, corsivo, sottolineato,
|   colore ed evidenziatore alla parte di testo selezionata, e l'allineamento ai paragrafi selezionati.
| - Il documento (in JSON) viene copiato a ogni modifica nel campo nascosto "tab", che parte col form.
| - Righe automatiche in cima al foglio:
|     "Artista - Titolo"                       centrata, grassetto, 14 pt
|     "Strumento: Basso - Nome del gruppo"     centrata, corsivo, 8 pt
|        (solo le parti spuntate con "Mostra nel foglio"; senza spunte la riga non c'è)
|   Seguono i campi del form. Il loro testo nel foglio non si può modificare (si può solo formattare
|   dalla barra) e sopra di loro non si può scrivere: il foglio inizia sempre da lì (estensione AutoLine).
|   Ogni riga ricorda il testo scritto in automatico (attributo autoText): nei brani salvati quando le
|   righe si potevano ancora modificare a mano, una riga con un testo diverso resta com'è e non viene più toccata.
| - Testo incollato (dal foglio stesso, da un documento .docx o da una pagina web): colori ed evidenziatori
|   vengono riconosciuti e convertiti nella forma #RRGGBB; l'evidenziatore diventa il più vicino tra quelli
|   ammessi dal formato .docx.
|   Anche font e dimensione vengono puliti ("10.0pt" → "10pt", virgolette tolte).
| - Le tavolozze dei colori si chiudono cliccando fuori o con Esc. Esc non fa uscire dal form,
|   così non si perdono le modifiche per sbaglio.
| - Annulla con modifiche non salvate: prima di uscire chiede conferma (finestra #discard-changes); dopo un
|   errore di validazione il form conta sempre come modificato. Indietro apre la stessa finestra, Ricarica
|   (F5, Ctrl+R) la finestra #reload-page; chiudendo la finestra dell'app chiede conferma il browser (beforeunload). Un file
|   trascinato sulla pagina non viene aperto.
| - Salvataggio: un solo invio del form (Ctrl+S due volte di fila non crea due brani).
| - Home e Fine (anche con Maiuscolo e con Ctrl) li gestisce l'editor (estensione LineKeys).
| - Scorciatoie di formattazione disattivate (estensione NoFormatKeys): Ctrl+B/I/U, Ctrl+Maiuscolo+H,
|   Ctrl+Maiuscolo+L/E/R e Maiuscolo+Invio non fanno niente; la formattazione si sceglie dalla barra.
|   Testo incollato: solo i font e le dimensioni della barra.
| - Pagine: il foglio è mostrato su pagine A4 separate come nel file .docx (calcolo in resources/js/tab-pages.js).
|   L'interruzione di pagina (pulsante nella barra o Ctrl+Invio) fa iniziare su una pagina nuova
|   il paragrafo che la segue, anche nel file .docx.
| - Numero di corde (campo accanto allo strumento): il menu mostra solo le scelte dello strumento e
|   propone la prima (basso 4, chitarra 6); per la voce resta "—" ed è disattivato. Con un numero di corde
|   scelto, il pulsante "Inserisci tabulatura vuota" aggiunge
|   in fondo al foglio una riga per corda, per esempio "G|" seguito da 68 trattini.
| - Sovrascrittura (pulsante "INS" nella barra o tasto Ins): scrivendo, ogni carattere
|   sostituisce quello a destra del cursore invece di spingerlo avanti, così le righe della tabulatura
|   restano allineate; Backspace rimette un trattino al posto del carattere cancellato e la barra
|   spaziatrice scrive un trattino invece dello spazio.
|   Ogni volta che si apre il form parte spenta (come il pulsante della selezione a colonna).
| - Una riga = un paragrafo: gli "a capo" del testo incollato (per esempio da una pagina web) o dei brani
|   salvati prima diventano righe separate (estensione
|   OneLinePerParagraph). Così la selezione a colonna funziona su qualsiasi testo.
| - Righe vuote: hanno anche loro un font e una dimensione (come il segno di paragrafo nel formato .docx), così
|   cambiando la dimensione di più righe cambia anche l'altezza di quelle vuote (estensione EmptyLineFont).
| - Selezione a colonna (Alt + trascinamento, trascinamento con la rotella o pulsante nella barra):
|   seleziona un rettangolo di caratteri su più righe, per scrivere, cancellare, copiare, incollare e
|   formattare a colonna (vedi resources/js/column-select.js).
| - Icona "i" accanto all'etichetta "Tabulatura": apre la finestra "Info pulsanti del foglio", con le
|   scorciatoie da tastiera e la spiegazione di interruzione di pagina, tabulatura vuota, sovrascrittura e
|   selezione a colonna.
| - Tasto Tab: nel foglio non passa al campo successivo ma sposta il testo in orizzontale fino alla
|   colonna successiva multipla di 4, aggiungendo spazi (con la sovrascrittura accesa sposta solo il
|   cursore). Maiuscolo+Tab fa come sempre: esce dal foglio verso il campo precedente.
*/

import { Editor, Extension, Node } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey, Selection, TextSelection } from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { MARGIN, drawPages, paginate, paperHeight, spacer } from './tab-pages.js';
import { ColumnSelect } from './column-select.js';

const DEFAULT_FONT = 'Lucida Console';
const DEFAULT_SIZE = 12;
const STAFF_DASHES = 38; // trattini di ogni riga della tabulatura vuota ("G|" + 38 = 40 caratteri)
const TAB_SIZE = 4; // il tasto Tab porta alla colonna successiva multipla di 4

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
const AUTO_META = 'autoLines';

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

const AutoLine = Extension.create({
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

/* ---------------- Una riga = un paragrafo ---------------- */

// Ogni riga del foglio deve essere un paragrafo: la selezione a colonna (e il calcolo di riga e
// colonna) conta i caratteri dall'inizio del paragrafo. Il testo copiato da una pagina web porta
// spesso degli "a capo" (<br>) dentro lo stesso paragrafo: qui ogni a capo diventa una riga nuova,
// con lo stesso allineamento; se la riga nuova è vuota, prende font e dimensione dell'a capo.
// Vale per tutto ciò che entra nel foglio (incolla, trascinamento...) e per i brani già salvati
// con degli a capo, appena si aprono (vedi "Brani salvati con degli a capo" più sotto).
function splitHardBreaks(tr) {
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

/* ---------------- Scorciatoie di formattazione disattivate ---------------- */

// Ctrl+B / Ctrl+I / Ctrl+U (anche con Maiuscolo), Ctrl+Maiuscolo+H / L / E e Maiuscolo+Invio non fanno niente:
// la formattazione si sceglie solo dalla barra. I tasti vengono "consumati" (return true), così non agiscono
// né l'editor né il browser (per esempio Ctrl+U, che aprirebbe il sorgente della pagina). Ctrl+Maiuscolo+R
// non è qui: resta il tasto Ricarica del browser (le scorciatoie dell'allineamento sono tolte da TextAlign).
const NoFormatKeys = Extension.create({
    name: 'noFormatKeys',
    priority: 1000, // prima delle scorciatoie di grassetto, corsivo, sottolineato, evidenziatore e a capo

    addKeyboardShortcuts() {
        const keys = ['Mod-b', 'Mod-B', 'Mod-i', 'Mod-I', 'Mod-u', 'Mod-U', 'Mod-Shift-h', 'Mod-Shift-l', 'Mod-Shift-e', 'Shift-Enter'];
        return Object.fromEntries(keys.map((key) => [key, () => true]));
    },
});

const OneLinePerParagraph = Extension.create({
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

const EmptyLineFont = Extension.create({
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

// Interruzione di pagina: un blocco senza testo; il paragrafo che la segue inizia su una pagina nuova
// (nel file .docx quel paragrafo ha pageBreakBefore). Nel foglio si vede come una riga
// tratteggiata con la scritta "Interruzione di pagina"; nell'anteprima non si vede.
const PageBreak = Node.create({
    name: 'pageBreak',
    group: 'block',
    atom: true,
    selectable: true,

    parseHTML() {
        return [{ tag: 'div[data-page-break]' }];
    },

    renderHTML() {
        return ['div', { 'data-page-break': '', class: 'tab-page-break' }, ['span', 'Interruzione di pagina']];
    },

    addCommands() {
        return {
            // Il testo dopo il cursore va sulla pagina nuova, e il cursore con lui
            // (a fine riga si crea un paragrafo vuoto sulla pagina nuova).
            setPageBreak: () => ({ tr, dispatch }) => {
                if (!dispatch) {
                    return true;
                }

                tr.deleteSelection();
                const { $from } = tr.selection;

                if (!$from.parent.isTextblock) {
                    tr.insert(tr.selection.to, this.type.create());

                    return true;
                }

                if ($from.parentOffset > 0) {
                    // Il nuovo paragrafo tiene l'allineamento ma non è una riga automatica.
                    const attrs = { ...$from.parent.attrs, auto: null, autoText: null };
                    tr.split($from.pos, 1, [{ type: $from.parent.type, attrs }]);
                }

                // Ora il cursore è all'inizio del paragrafo che deve iniziare sulla pagina nuova.
                tr.insert(tr.selection.$from.before(), this.type.create());
                tr.scrollIntoView();

                return true;
            },
        };
    },

    addKeyboardShortcuts() {
        return { 'Mod-Enter': () => this.editor.commands.setPageBreak() }; // Ctrl+Invio
    },
});

// Sovrascrittura (tasto Ins): con la modalità accesa, ogni carattere scritto
// sostituisce quello a destra del cursore (per esempio un "5" prende il posto di un "-" e la riga
// della tabulatura non si allunga). Vale solo scrivendo senza selezione e dentro lo stesso paragrafo:
// in fondo alla riga, o con del testo selezionato, si scrive come sempre.
// Backspace, con la modalità accesa, non accorcia la riga: il carattere prima del cursore diventa "-"
// e il cursore torna indietro di uno (all'inizio del paragrafo o con una selezione fa come sempre).
// La barra spaziatrice, con la modalità accesa e senza selezione, scrive un "-" invece dello spazio
// (sostituisce il carattere a destra, o lo aggiunge in fondo alla riga) e il cursore va avanti di uno.
const Overwrite = Extension.create({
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

const LineKeys = Extension.create({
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
const TabKey = Extension.create({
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

/* ---------------- Colori incollati ---------------- */

// Un colore CSS qualsiasi ("#c00", "rgb(192, 0, 0)", "yellow"...) → [r, g, b], oppure null
// se non è un colore o è trasparente.
function toRgb(value) {
    let text = String(value ?? '').trim().toLowerCase();

    if (text === '' || text === 'transparent' || text === 'inherit' || text === 'initial') {
        return null;
    }

    // Nomi di colore ("yellow", "red"...): li traduce il browser.
    if (!text.startsWith('#') && !text.startsWith('rgb')) {
        try {
            const context = document.createElement('canvas').getContext('2d');
            if (!context) return null;
            context.fillStyle = '#010203';
            context.fillStyle = text;
            if (context.fillStyle === '#010203') return null; // non è un colore
            text = context.fillStyle;
        } catch {
            return null;
        }
    }

    let match = text.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);
    if (match) {
        return match.slice(1).map((digit) => parseInt(digit + digit, 16));
    }
    match = text.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/);
    if (match) {
        return match.slice(1).map((pair) => parseInt(pair, 16));
    }
    match = text.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/);
    if (match) {
        if (match[4] !== undefined && parseFloat(match[4]) === 0) return null; // trasparente
        return match.slice(1, 4).map(Number);
    }

    return null;
}

const toHex = (rgb) => `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Colore del testo: qualsiasi colore, ma quasi nero = "Automatico" e quasi bianco = ignorato
// (su un foglio bianco sarebbe invisibile: succede copiando da pagine con il tema scuro).
function textColor(value) {
    const rgb = toRgb(value);

    if (!rgb || Math.max(...rgb) <= 60 || Math.min(...rgb) >= 230) {
        return null;
    }

    return toHex(rgb);
}

// Evidenziatore: il formato .docx ammette solo una tavolozza fissa, quindi si prende il colore più vicino.
// Sfondi bianchi o troppo lontani da ogni colore (es. lo sfondo di una pagina) vengono ignorati.
function highlightColor(value, palette) {
    const rgb = toRgb(value);

    if (!rgb || Math.min(...rgb) >= 240) {
        return null;
    }

    let best = null;
    palette.forEach((hex) => {
        const gap = distance(rgb, toRgb(hex));
        if (gap <= 150 && (!best || gap < best.gap)) best = { hex, gap };
    });

    return best?.hex ?? null;
}

const element = document.getElementById('tab-editor');

if (element) {
    const form = element.closest('form');
    const input = document.getElementById('tab');
    const toolbar = document.getElementById('tab-toolbar');
    // Colori dell'evidenziatore ammessi: quelli della tavolozza nella barra.
    const highlightPalette = [...toolbar.querySelectorAll('[data-palette="highlight"]')]
        .map((button) => button.dataset.value)
        .filter(Boolean);

    // Evidenziatore che riconosce, oltre a <mark>, anche gli sfondi colorati del testo incollato
    // (il testo copiato da un documento .docx usa "background" e "mso-highlight", le pagine web "background-color").
    const PastedHighlight = Highlight.extend({
        // Nessuna scorciatoia (Ctrl+Maiuscolo+H è disattivata, vedi NoFormatKeys).
        addKeyboardShortcuts() {
            return {};
        },

        parseHTML() {
            const fromStyle = (value) => {
                // "background" può contenere più valori (es. "yellow none repeat"): basta il primo colore.
                const color = value.split(/\s+(?![^(]*\))/).map((part) => highlightColor(part, highlightPalette)).find(Boolean);
                return color ? { color } : false;
            };

            return [
                ...this.parent(),
                { style: 'background-color', getAttrs: fromStyle },
                { style: 'background', getAttrs: fromStyle },
                { style: 'mso-highlight', getAttrs: fromStyle },
            ];
        },
    });

    // Font e dimensioni ammessi: quelli dei menu della barra (FONTS e FONT_SIZES del server). Il testo incollato
    // può averne altri, che i file e l'anteprima ignorerebbero: così il foglio resta uguale al file.
    const allowedFonts = [...document.getElementById('tab-font').options].map((option) => option.value);
    const allowedSizes = [...document.getElementById('tab-size').options].map((option) => Number(option.value));

    // Font incollato: il primo della lista che è tra quelli ammessi, scritto come nel menu
    // ('"courier new", monospace' → 'Courier New'); nessuno (null = Lucida Console, quello predefinito) se non ce n'è.
    function cleanFont(value) {
        const names = String(value ?? '').split(',').map((name) => name.replace(/['"]+/g, '').trim().toLowerCase());

        return names.map((name) => allowedFonts.find((font) => font.toLowerCase() === name)).find(Boolean) ?? null;
    }

    // Dimensione incollata: la più vicina tra quelle ammesse ("10.0pt" → "10pt", "16px" = 12 pt → "12pt",
    // "13pt" → "12pt", "72pt" → "20pt"; a metà strada vince la più piccola).
    function cleanSize(value) {
        const match = String(value ?? '').trim().match(/^([\d.]+)\s*(pt|px)$/i);
        if (!match) return null;
        const points = parseFloat(match[1]) * (match[2].toLowerCase() === 'px' ? 0.75 : 1);
        if (!(points > 0)) return null;
        const size = allowedSizes.reduce((best, item) => (Math.abs(item - points) < Math.abs(best - points) ? item : best));

        return `${size}pt`;
    }

    // Sistema la formattazione dei pezzi di testo incollati: colore del testo in #RRGGBB,
    // evidenziatore nel colore più vicino della tavolozza del formato .docx, font e dimensione puliti.
    function cleanPasted(fragment) {
        const nodes = [];

        fragment.forEach((node) => {
            if (!node.isText) {
                nodes.push(node.copy(cleanPasted(node.content)));

                return;
            }

            const marks = node.marks.flatMap((mark) => {
                if (mark.type.name === 'textStyle') {
                    return [mark.type.create({
                        ...mark.attrs,
                        color: textColor(mark.attrs.color),
                        fontFamily: cleanFont(mark.attrs.fontFamily),
                        fontSize: cleanSize(mark.attrs.fontSize),
                    })];
                }
                if (mark.type.name === 'highlight') {
                    const color = highlightColor(mark.attrs.color, highlightPalette);

                    return color ? [mark.type.create({ color })] : [];
                }

                return [mark];
            });

            nodes.push(node.mark(marks));
        });

        return Fragment.fromArray(nodes);
    }

    /* ---------------- Pagine ---------------- */

    // Dopo ogni modifica si misurano i blocchi del foglio e si inseriscono gli "spazi" che portano
    // alla pagina successiva i paragrafi che non ci stanno più. Gli spazi sono decorazioni:
    // si vedono, ma non fanno parte del documento (né del JSON né del file .docx).
    const paper = element.closest('.tab-paper');
    const pagesLayer = paper.querySelector('.tab-paper-pages');
    const pagesKey = new PluginKey('tabPages');

    function measurePages(view) {
        const positions = [];
        const blocks = [];

        view.state.doc.forEach((node, offset) => {
            const dom = view.nodeDOM(offset);
            positions.push(offset);
            blocks.push({
                height: dom instanceof HTMLElement ? dom.getBoundingClientRect().height : 0,
                pageBreak: node.type.name === 'pageBreak',
            });
        });

        const { breaks, pages } = paginate(blocks);
        const height = paperHeight(pages);

        drawPages(pagesLayer, pages);
        paper.style.height = `${height}px`;
        view.dom.style.minHeight = `${height - 2 * MARGIN}px`; // si può cliccare fino in fondo all'ultima pagina

        // Si aggiornano le decorazioni solo se gli spazi sono cambiati (altrimenti si misurerebbe all'infinito).
        const wanted = breaks.map((item) => ({ pos: positions[item.index], height: Math.round(item.height * 100) / 100 }));
        const current = pagesKey.getState(view.state).find()
            .map((decoration) => ({ pos: decoration.from, height: decoration.spec.height }))
            .sort((a, b) => a.pos - b.pos);

        if (JSON.stringify(wanted) !== JSON.stringify(current)) {
            const decorations = wanted.map(({ pos, height: gap }) => Decoration.widget(pos, () => spacer(gap), {
                side: -1, key: `page-${pos}-${gap}`, height: gap, ignoreSelection: true,
            }));

            view.dispatch(view.state.tr
                .setMeta(pagesKey, DecorationSet.create(view.state.doc, decorations))
                .setMeta('addToHistory', false));
        }
    }

    const Pagination = Extension.create({
        name: 'pagination',

        addProseMirrorPlugins() {
            return [new Plugin({
                key: pagesKey,
                state: {
                    init: () => DecorationSet.empty,
                    // Nuovi spazi dopo una misura, altrimenti quelli vecchi spostati con il testo.
                    apply: (tr, set) => tr.getMeta(pagesKey) ?? set.map(tr.mapping, tr.doc),
                },
                props: {
                    decorations: (state) => pagesKey.getState(state),
                },
                view: (view) => {
                    let frame = 0;
                    const schedule = () => {
                        cancelAnimationFrame(frame);
                        frame = requestAnimationFrame(() => measurePages(view)); // a disegno finito
                    };

                    schedule();
                    document.fonts?.ready.then(schedule); // i font possono arrivare dopo il primo disegno
                    window.addEventListener('resize', schedule);

                    return {
                        update: schedule,
                        destroy: () => {
                            cancelAnimationFrame(frame);
                            window.removeEventListener('resize', schedule);
                        },
                    };
                },
            })];
        },
    });

    const fields = {
        title: form.elements.title,
        artist: form.elements.artist,
        band: form.elements.band,
        instrument: form.elements.instrument,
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
            PastedHighlight.configure({ multicolor: true }),                        // evidenziatore a più colori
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
            Pagination,
        ],
        content: JSON.parse(input.value),
        // Niente scorciatoie "markdown" (es. *testo* → corsivo): in una tabulatura * e _ sono testo.
        enableInputRules: false,
        enablePasteRules: false,
        editorProps: {
            attributes: { spellcheck: 'false', 'aria-label': 'Tabulatura', 'aria-multiline': 'true' },
            // Testo incollato: ogni riga diventa un paragrafo, comprese le righe vuote
            // (il comportamento normale le fonderebbe).
            clipboardTextParser(text, $context, plain, view) {
                const { schema } = view.state;
                const paragraphs = text.split(/\r\n?|\n/).map((line) => (
                    schema.nodes.paragraph.create(null, line ? schema.text(line) : null)
                ));

                return new Slice(Fragment.from(paragraphs), 1, 1);
            },
            // Testo incollato con formattazione: colori, evidenziatori, font e dimensioni riconosciuti e convertiti.
            transformPasted(slice) {
                return new Slice(cleanPasted(slice.content), slice.openStart, slice.openEnd);
            },
        },
        onUpdate: ({ editor }) => {
            input.value = JSON.stringify(editor.getJSON());
        },
        onTransaction: () => refreshToolbar(),
    });

    /* ---------------- Barra di formattazione ---------------- */

    const fontSelect = document.getElementById('tab-font');
    const sizeSelect = document.getElementById('tab-size');

    // Il font e la dimensione valgono anche per le righe vuote selezionate (vedi EmptyLineFont).
    fontSelect.addEventListener('change', () => editor.chain().focus()
        .setFontFamily(fontSelect.value)
        .setEmptyLinesFormat({ fontFamily: fontSelect.value })
        .run());
    sizeSelect.addEventListener('change', () => editor.chain().focus()
        .setFontSize(`${sizeSelect.value}pt`)
        .setEmptyLinesFormat({ fontSize: `${sizeSelect.value}pt` })
        .run());

    // Tavolozze di colore ed evidenziatore: menu a tendina <details>; scelto il colore, il menu si chiude.
    // data-value vuoto = "Automatico" (testo nero) / "Nessuno" (niente evidenziatore).
    toolbar.querySelectorAll('[data-palette]').forEach((button) => {
        button.addEventListener('mousedown', (event) => event.preventDefault());
        button.addEventListener('click', () => {
            const { palette, value } = button.dataset;
            const chain = editor.chain().focus();

            if (palette === 'color') {
                (value ? chain.setColor(value) : chain.unsetColor()).run();
            } else {
                (value ? chain.setHighlight({ color: value }) : chain.unsetHighlight()).run();
            }

            button.closest('details').open = false;
        });
    });

    // Le tavolozze si chiudono cliccando in qualsiasi altro punto della pagina
    // (anche aprendo l'altra tavolozza: così ne resta aperta una sola).
    const palettes = [...toolbar.querySelectorAll('details')];

    document.addEventListener('click', (event) => {
        palettes.forEach((details) => {
            if (details.open && !details.contains(event.target)) details.open = false;
        });
    });

    // Esc: chiude la tavolozza aperta (e basta: non fa uscire dal form).
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) {
            return;
        }

        const open = palettes.find((details) => details.open);

        if (open) {
            open.open = false;
            open.querySelector('summary').focus();
        }
    });

    toolbar.querySelectorAll('[data-command]').forEach((button) => {
        // mousedown: evita che il clic tolga la selezione al foglio prima del comando.
        button.addEventListener('mousedown', (event) => event.preventDefault());
        button.addEventListener('click', () => {
            const chain = editor.chain().focus();
            const { command, value } = button.dataset;

            if (command === 'align') {
                chain.setTextAlign(value).run();
            } else {
                chain[command]().run(); // toggleBold, toggleItalic, toggleUnderline, setPageBreak, toggleOverwrite, toggleColumnMode
            }
        });
    });

    // Mostra nella barra la formattazione del punto in cui si trova il cursore.
    function refreshToolbar() {
        const style = editor.getAttributes('textStyle');

        fontSelect.value = style.fontFamily || DEFAULT_FONT;
        sizeSelect.value = parseInt(style.fontSize, 10) || DEFAULT_SIZE;

        // Le barrette sotto "A" e sotto l'evidenziatore mostrano il colore attuale.
        document.getElementById('tab-color-bar').style.backgroundColor = style.color || '#000000';
        document.getElementById('tab-highlight-bar').style.backgroundColor = editor.getAttributes('highlight').color || 'transparent';

        toolbar.querySelectorAll('[data-command][aria-pressed]').forEach((button) => {
            const { command, value } = button.dataset;
            const active = command === 'align'
                ? (editor.getAttributes('paragraph').textAlign || 'left') === value
                : command === 'toggleOverwrite'
                    ? editor.storage.overwrite.enabled
                    : command === 'toggleColumnMode'
                        ? editor.storage.columnSelect.mode
                        : editor.isActive(button.dataset.mark);

            button.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    }

    /* ---------------- Numero di corde e tabulatura vuota ---------------- */

    const stringsSelect = form.elements.strings;
    const staffButton = document.getElementById('tab-staff');

    // Nel menu delle corde mostra solo le scelte dello strumento (basso: 4 e 5; chitarra: 6).
    // Se la scelta attuale non vale per lo strumento (o non c'è), propone la prima: basso 4, chitarra 6.
    // La voce non ha scelte: resta solo "—" e il menu è disattivato.
    function syncStrings() {
        const options = [...stringsSelect.options];
        const own = options.filter((option) => option.dataset.instrument === fields.instrument.value);
        const empty = options.find((option) => option.value === '');

        options.forEach((option) => {
            const visible = own.length ? own.includes(option) : option === empty;
            option.hidden = !visible;
            option.disabled = !visible;
        });

        if (!own.includes(stringsSelect.selectedOptions[0])) {
            (own[0] ?? empty).selected = true;
        }
        stringsSelect.disabled = own.length === 0;
        refreshStaffButton();
    }

    // Il pulsante della tabulatura vuota è attivo solo con un numero di corde scelto.
    function refreshStaffButton() {
        const strings = stringsSelect.disabled ? '' : stringsSelect.value;

        staffButton.disabled = strings === '';
        staffButton.title = strings === ''
            ? 'Inserisci tabulatura vuota (scegli prima il numero di corde)'
            : `Inserisci tabulatura vuota (${strings} corde)`;
    }

    // Aggiunge in fondo al foglio una tabulatura vuota: un paragrafo per corda, dalla più acuta
    // ("G|-----…" per il basso a 4 corde), in Lucida Console, a sinistra, con la dimensione scelta nella barra.
    // Tra il testo sopra e la tabulatura resta una riga vuota: se il foglio finisce già con una riga
    // vuota si usa quella. In cima al foglio o a una pagina nuova la tabulatura parte dalla prima riga.
    function insertStaff() {
        const tuning = stringsSelect.selectedOptions[0]?.dataset.tuning;

        if (!tuning) {
            return;
        }

        const { schema, doc, tr } = editor.state;
        // Le righe prendono la dimensione scelta in quel momento nella barra (quella del punto in cui
        // si trova il cursore); con la dimensione predefinita restano senza formattazione propria.
        const size = `${sizeSelect.value}pt`;
        const custom = Number(sizeSelect.value) !== DEFAULT_SIZE;
        const marks = custom ? [schema.marks.textStyle.create({ fontSize: size })] : [];
        const attrs = custom ? { fontSize: size } : null; // anche la riga vuota di distacco (EmptyLineFont)
        const lines = tuning.split(' ').map((name) => (
            schema.nodes.paragraph.create(attrs, schema.text(`${name}|${'-'.repeat(STAFF_DASHES)}`, marks))
        ));
        const end = doc.content.size;
        const last = doc.lastChild;
        const lastEmpty = last.type.name === 'paragraph' && last.content.size === 0;
        const before = doc.childCount > 1 ? doc.child(doc.childCount - 2) : null; // blocco prima dell'ultimo

        if (lastEmpty && (!before || before.type.name === 'pageBreak')) {
            tr.replaceWith(end - last.nodeSize, end, lines);          // foglio vuoto o pagina nuova vuota
        } else if (lastEmpty || last.type.name === 'pageBreak') {
            tr.insert(end, lines);                                    // c'è già la riga vuota di distacco
        } else {
            tr.insert(end, [schema.nodes.paragraph.create(attrs), ...lines]);
        }

        tr.setSelection(Selection.atEnd(tr.doc)); // cursore in fondo all'ultima riga inserita
        tr.scrollIntoView();
        editor.view.dispatch(tr);
        editor.view.focus();
    }

    staffButton.addEventListener('mousedown', (event) => event.preventDefault());
    staffButton.addEventListener('click', insertStaff);
    stringsSelect.addEventListener('change', refreshStaffButton);
    fields.instrument.addEventListener('change', syncStrings);
    syncStrings();

    /* ---------------- Righe automatiche ---------------- */

    const ORDER = ['header', 'info'];

    // Testo che ogni riga automatica dovrebbe avere ora ('' = la riga non deve esserci).
    function expectedTexts() {
        const instrumentLabel = fields.instrument.options[fields.instrument.selectedIndex]?.text.trim() ?? '';

        return {
            header: [fields.artist.value.trim(), fields.title.value.trim()].filter(Boolean).join(' - '),
            // "Strumento: Basso - Nome del gruppo", oppure solo una delle due parti
            info: [
                fields.showInstrument.checked ? `Strumento: ${instrumentLabel}` : '',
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

    function syncAutoLines() {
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
                    tr.delete(existing.pos, existing.pos + existing.node.nodeSize);
                } else if (text !== existing.node.attrs.autoText) {
                    tr.replaceWith(existing.pos, existing.pos + existing.node.nodeSize, autoParagraph(kind, text, existing.node));
                }

                return;
            }

            if (text === '') {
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

    ['title', 'artist', 'band'].forEach((name) => fields[name].addEventListener('input', syncAutoLines));
    [fields.instrument, fields.showInstrument, fields.showBand].forEach((field) => field.addEventListener('change', syncAutoLines));

    /* ---------------- Finestra "Info pulsanti del foglio" ---------------- */

    // Come "Info aggiornamenti": si chiude con la X, con Esc (lo fa il <dialog>) o cliccando fuori.
    const helpDialog = document.getElementById('tab-help-dialog');

    document.getElementById('tab-help')?.addEventListener('click', () => helpDialog.showModal());
    helpDialog?.querySelector('[data-close]').addEventListener('click', () => helpDialog.close());
    // Il <dialog> non ha margini interni: un clic che arriva proprio a lui è sullo sfondo, fuori dal riquadro.
    helpDialog?.addEventListener('click', (event) => {
        if (event.target === helpDialog) {
            helpDialog.close();
        }
    });

    /* ---------------- Brani salvati con degli a capo ---------------- */

    // Si sistemano qui (vedi OneLinePerParagraph), fuori dalla cronologia di Annulla: dopo la preparazione
    // della barra (che si aggiorna a ogni transazione) e prima della "fotografia" del form qui sotto, così
    // non contano come una modifica. Non in onCreate: Tiptap lo chiama più tardi, a fotografia già presa.
    const openingTr = editor.state.tr;
    if (splitHardBreaks(openingTr)) {
        editor.view.dispatch(openingTr.setMeta('addToHistory', false).setMeta(AUTO_META, true));
    }

    /* ---------------- Annulla con modifiche non salvate ---------------- */

    // "Fotografia" del form: tutti i campi (tranne _method e il campo nascosto del foglio) e il documento dell'editor.
    // Il foglio si confronta con getJSON() e non con il campo nascosto, così scrivere e poi annullare
    // con Ctrl+Z non conta come modifica.
    const formState = () => JSON.stringify([
        [...new FormData(form)].filter(([name]) => !['_method', 'tab'].includes(name)),
        editor.getJSON(),
    ]);
    const initialState = formState(); // presa qui, dopo la preparazione del form (es. corde proposte)
    // Pagina tornata per un errore di validazione (data-unsaved): quello che contiene non è ancora
    // salvato, quindi vale come modificata anche se non si tocca niente.
    const unsavedOnOpen = form.hasAttribute('data-unsaved');
    const isChanged = () => unsavedOnOpen || formState() !== initialState;
    const cancelLink = document.getElementById('form-cancel');
    const discardDialog = document.getElementById('discard-changes');
    let leaving = false; // si esce apposta: salvando o con "Esci senza salvare"

    // Annulla: se qualcosa è cambiato, invece di uscire apre la finestra di conferma.
    cancelLink?.addEventListener('click', (event) => {
        if (discardDialog && isChanged()) {
            event.preventDefault();
            discardDialog.showPopover();
        }
    });
    discardDialog?.querySelector('a')?.addEventListener('click', () => {
        leaving = true;
    });
    form.addEventListener('submit', () => {
        leaving = true;
    });

    // Indietro (Alt+Freccia sinistra, tasto "indietro" del mouse): il browser non lascia intercettarlo
    // direttamente, quindi appena aperta la pagina si aggiunge alla cronologia un passo "di guardia" con lo
    // stesso indirizzo. Indietro torna dalla guardia al form senza lasciare la pagina (evento popstate): senza
    // modifiche si va alla pagina di prima del form; con modifiche si rimette la guardia e si apre la finestra
    // di Annulla (#discard-changes), dove "Esci senza salvare" torna indietro nella cronologia invece di
    // aprire l'indirizzo di Annulla.
    // Ricaricando la pagina (F5) si riparte dalla guardia, e dietro resta il passo del form di prima:
    // "depth" conta questi passi in più, così Indietro arriva sempre alla pagina di prima con un solo clic.
    const depth = history.state?.tabGuard ? (history.state.depth ?? 0) + 1 : 0;
    const guard = () => history.pushState({ tabGuard: true, depth }, '');
    history.replaceState({ tabForm: true, depth }, '');
    guard();

    // Le finestre aperte da Indietro o Ricarica prendono il focus (la finestra, non un pulsante, così non
    // compare il contorno): con il foglio attivo, Esc lo userebbe il foglio e la finestra non si chiuderebbe.
    // Chiusa la finestra senza uscire, il cursore torna nel foglio se era lì.
    const openDialog = (dialog) => {
        if (dialog.matches(':popover-open')) {
            return;
        }
        const backToSheet = editor.view.hasFocus();
        dialog.showPopover();
        dialog.focus({ preventScroll: true });
        const onToggle = (event) => {
            if (event.newState !== 'closed') {
                return;
            }
            dialog.removeEventListener('toggle', onToggle);
            if (backToSheet && !leaving) {
                editor.view.focus();
            }
        };
        dialog.addEventListener('toggle', onToggle);
    };
    let backPending = false; // la finestra di Annulla è stata aperta da Indietro
    window.addEventListener('popstate', () => {
        if (leaving) {
            return;
        }
        if (isChanged()) {
            guard();
            backPending = true;
            openDialog(discardDialog);
        } else {
            leaving = true;
            history.go(-(depth + 1));
        }
    });
    discardDialog.addEventListener('toggle', (event) => {
        if (event.newState === 'closed') {
            backPending = false;
        }
    });
    discardDialog.querySelector('a').addEventListener('click', (event) => {
        if (backPending) {
            event.preventDefault();
            history.go(-(depth + 2)); // la guardia, il form (e i suoi passi rimasti da un F5) e si arriva prima
        }
    });

    // Ricarica (F5, Ctrl+R, anche con Maiuscolo o Ctrl+F5): con modifiche, invece di ricaricare si apre la
    // finestra #reload-page.
    const reloadDialog = document.getElementById('reload-page');
    window.addEventListener('keydown', (event) => {
        const reload = event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r' && !event.altKey);
        if (!reload || leaving || !isChanged()) {
            return;
        }
        event.preventDefault();
        openDialog(reloadDialog);
    }, true);
    reloadDialog.querySelector('[data-reload]').addEventListener('click', () => {
        leaving = true;
        window.location.reload();
    });

    // Un file trascinato sulla pagina non viene aperto (il browser lascerebbe il form per mostrarlo).
    // Il testo trascinato nel foglio funziona come sempre.
    const hasFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');
    ['dragover', 'drop'].forEach((type) => window.addEventListener(type, (event) => {
        if (hasFiles(event)) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'none';
        }
    }, true));

    // Chiudendo la finestra dell'app (X, Alt+F4, Ctrl+W) con modifiche non salvate chiede conferma il
    // browser, con la sua finestra: le pagine non possono sostituirla. La mostra solo se nella pagina si
    // è già cliccato o scritto qualcosa.
    window.addEventListener('beforeunload', (event) => {
        if (!leaving && isChanged()) {
            event.preventDefault();
            event.returnValue = ''; // per i browser che non guardano preventDefault
        }
    });
    // Tornando alla pagina con Indietro (dalla cache del browser) si può uscire di nuovo normalmente.
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            leaving = false;
        }
    });

    refreshToolbar();
}

// Ctrl+S (Cmd+S su Mac) nel form: invia il form come il pulsante Salva. L'ascoltatore è sulla finestra in fase
// di cattura, così arriva per primo anche con il cursore nel foglio, e preventDefault impedisce al browser di
// aprire la finestra di salvataggio della pagina.
const saveButton = document.getElementById('form-save');

if (saveButton) {
    // Un solo invio: Ctrl+S premuto due volte di fila (o tenuto premuto), oppure Salva e poi Ctrl+S,
    // creerebbero due brani uguali. Dopo il primo invio gli altri si ignorano finché la pagina non cambia;
    // tornando alla pagina con Indietro (dalla cache del browser) si può salvare di nuovo.
    let submitted = false;
    saveButton.form.addEventListener('submit', (event) => {
        if (submitted) {
            event.preventDefault();
            return;
        }
        submitted = true;
    });
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            submitted = false;
        }
    });

    window.addEventListener('keydown', (event) => {
        if (event.key.toLowerCase() !== 's' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
            return;
        }
        event.preventDefault();
        saveButton.form.requestSubmit(saveButton);
    }, true);
}
