/*
|--------------------------------------------------------------------------
| Selezione a colonna nel foglio (pagine "Nuovo brano" e "Modifica brano")
|--------------------------------------------------------------------------
| Con il mouse si seleziona un rettangolo di caratteri invece di righe intere: per esempio una
| battuta su tutte le corde di una tabulatura. Le colonne si contano in caratteri dall'inizio della
| riga (il foglio usa font a larghezza fissa). Una "riga" è un paragrafo del foglio; le interruzioni
| di pagina non contano.
|
| Si attiva:
| - tenendo premuto Alt mentre si trascina;
| - trascinando con la rotella premuta;
| - con il pulsante "Selezione a colonna" nella barra acceso: ogni trascinamento seleziona a colonna
|   (un clic senza trascinare mette il cursore, come sempre). La scelta resta salvata nel browser.
| - Maiuscolo+Alt+frecce allargano la selezione a colonna dalla tastiera.
|
| Con un blocco selezionato:
| - scrivendo, il testo compare su tutte le righe del blocco (un cursore per riga). Con la
|   sovrascrittura (INS) accesa i caratteri sostituiscono quelli a destra e il resto del blocco
|   diventa "-"; spenta, il blocco viene sostituito dal testo;
| - Backspace e Canc cancellano il blocco (con INS acceso diventa "-", così le righe non si
|   accorciano); con i soli cursori Backspace cancella il carattere a sinistra su ogni riga
|   (con INS acceso lo sostituisce con "-") e Canc quello a destra;
| - copia e taglia mettono negli appunti le righe del blocco; incollando un blocco copiato dal foglio
|   (anche in un altro brano) le righe vanno una sotto l'altra alla stessa colonna, con la loro
|   formattazione: con INS acceso sostituiscono i caratteri che trovano, spento li spostano a destra.
|   Incollando altro testo mentre è selezionato un blocco, succede lo stesso con le sue righe;
| - la barra di formattazione (font, dimensione, G/C/S, colori) vale solo per il blocco;
| - le righe più corte della colonna scelta vengono allungate quando si scrive o si incolla: con INS
|   acceso con "-" (la tabulatura resta allineata), spento con spazi;
| - Esc, Invio, Tab, le frecce e un clic normale tornano al cursore normale.
*/

import { Extension } from '@tiptap/core';
import { DOMParser as SchemaParser, DOMSerializer, Fragment } from '@tiptap/pm/model';
import { Plugin, PluginKey, Selection, SelectionRange, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const MODE_KEY = 'tab-manager-column'; // dove il browser ricorda se il pulsante è acceso
const CLIPBOARD_MARK = 'data-tab-column'; // segna negli appunti un blocco copiato dal foglio
const DEFAULT_FONT = 'Lucida Console';
const DEFAULT_SIZE = '12pt';

const isLine = (node) => node?.type.name === 'paragraph';

// Le righe (paragrafi) tra due posizioni di inizio riga, comprese.
function linesBetween(doc, top, bottom) {
    const lines = [];

    doc.forEach((node, offset) => {
        if (offset >= top && offset <= bottom && isLine(node)) {
            lines.push({ pos: offset, node });
        }
    });

    return lines;
}

// Riga precedente (dir = -1) o successiva (dir = 1), saltando le interruzioni di pagina; null se non c'è.
function neighbourLine(doc, line, dir) {
    let found = null;

    doc.forEach((node, offset) => {
        if (!isLine(node)) return;
        if (dir < 0 && offset < line) found = offset;
        if (dir > 0 && offset > line && found === null) found = offset;
    });

    return found;
}

// Riga e colonna di una posizione del documento (null se non è dentro un paragrafo).
function cellOf($pos) {
    if ($pos.depth < 1 || !isLine($pos.node(1))) {
        return null;
    }
    const line = $pos.before(1);

    return { line, col: $pos.pos - line - 1 };
}

/*
| La selezione a colonna: da (riga, colonna) a (riga, colonna). Una riga è indicata dalla posizione
| che precede il suo paragrafo. Le colonne possono andare oltre la fine di una riga corta: lì il
| blocco è "virtuale" (si vede, ma non ci sono caratteri). Per ProseMirror è una selezione con un
| intervallo per riga, così i comandi della barra (grassetto, colori, font...) la usano già.
*/
export class ColumnSelection extends Selection {
    constructor(doc, anchorLine, anchorCol, headLine, headCol) {
        const left = Math.min(anchorCol, headCol);
        const right = Math.max(anchorCol, headCol);
        const lines = linesBetween(doc, Math.min(anchorLine, headLine), Math.max(anchorLine, headLine));
        const at = (line, col) => doc.resolve(line + 1 + Math.min(col, doc.nodeAt(line).content.size));
        const ranges = lines.map(({ pos, node }) => {
            const size = node.content.size;

            return new SelectionRange(doc.resolve(pos + 1 + Math.min(left, size)), doc.resolve(pos + 1 + Math.min(right, size)));
        });

        super(at(anchorLine, anchorCol), at(headLine, headCol), ranges);
        this.anchorLine = anchorLine;
        this.anchorCol = anchorCol;
        this.headLine = headLine;
        this.headCol = headCol;
        this.left = left;
        this.right = right;
        this.lines = lines;
    }

    // null se una delle due righe non è un paragrafo.
    static create(doc, anchorLine, anchorCol, headLine, headCol) {
        if (!isLine(doc.nodeAt(anchorLine)) || !isLine(doc.nodeAt(headLine))) {
            return null;
        }

        return new ColumnSelection(doc, anchorLine, Math.max(0, anchorCol), headLine, Math.max(0, headCol));
    }

    map(doc, mapping) {
        const anchorLine = mapping.map(this.anchorLine, 1);
        const headLine = mapping.map(this.headLine, 1);

        return ColumnSelection.create(doc, anchorLine, this.anchorCol, headLine, this.headCol)
            ?? Selection.near(doc.resolve(mapping.map(this.head)));
    }

    eq(other) {
        return other instanceof ColumnSelection
            && other.anchorLine === this.anchorLine && other.anchorCol === this.anchorCol
            && other.headLine === this.headLine && other.headCol === this.headCol;
    }

    toJSON() {
        return { type: 'column', anchorLine: this.anchorLine, anchorCol: this.anchorCol, headLine: this.headLine, headCol: this.headCol };
    }

    static fromJSON(doc, json) {
        return ColumnSelection.create(doc, json.anchorLine, json.anchorCol, json.headLine, json.headCol)
            ?? Selection.atStart(doc);
    }
}

ColumnSelection.prototype.visible = false; // la selezione del browser si nasconde: la disegnano le decorazioni
Selection.jsonID('column', ColumnSelection);

/* ---------------- Formato dei trattini e misura dei caratteri ---------------- */

// Solo font e dimensione di un insieme di segni (per i trattini aggiunti: larghi come il testo
// vicino, ma senza grassetto, colori o evidenziatore).
function fontOnly(schema, marks) {
    const style = marks?.find((mark) => mark.type.name === 'textStyle');
    const { fontFamily = null, fontSize = null } = style?.attrs ?? {};

    return fontFamily || fontSize ? [schema.marks.textStyle.create({ fontFamily, fontSize })] : [];
}

// Segni dell'ultimo pezzo di testo della riga (o, per una riga vuota, il suo formato).
function lineEndMarks(schema, node) {
    let last = null;
    node.forEach((child) => {
        if (child.isText) last = child;
    });
    if (last) {
        return fontOnly(schema, last.marks);
    }
    const { fontFamily = null, fontSize = null } = node.attrs;

    return fontFamily || fontSize ? [schema.marks.textStyle.create({ fontFamily, fontSize })] : [];
}

// Font e dimensione con cui misurare le colonne oltre la fine della riga.
function lineFont(node) {
    const style = lineEndMarks(node.type.schema, node)[0]?.attrs ?? {};

    return { family: style.fontFamily || DEFAULT_FONT, size: style.fontSize || DEFAULT_SIZE };
}

const canvas = document.createElement('canvas').getContext('2d');

// Larghezza di un carattere (in pixel) con quel font: i font del foglio sono a larghezza fissa.
function charWidth(node) {
    const { family, size } = lineFont(node);
    canvas.font = `${size} '${family}', monospace`;

    return canvas.measureText('-').width || 9.6;
}

// Allunga la riga fino alla colonna indicata (se è più corta): con la sovrascrittura (INS) accesa
// con trattini, così la tabulatura resta allineata; spenta con spazi.
function padTo(tr, line, col, overwrite) {
    const node = tr.doc.nodeAt(line);
    const size = node.content.size;

    if (size < col) {
        const schema = tr.doc.type.schema;
        tr.insert(line + 1 + size, schema.text((overwrite ? '-' : ' ').repeat(col - size), lineEndMarks(schema, node)));
    }
}

// Segni del testo che si scrive in un punto: quelli del carattere che si sostituisce, altrimenti
// quelli del carattere a sinistra (come scrivendo normalmente).
function marksAt(doc, from, to) {
    const $from = doc.resolve(from);
    const after = $from.nodeAfter;

    return to > from && after?.isText ? after.marks : $from.marks();
}

/* ---------------- Operazioni sul blocco ---------------- */

// Esegue fn per ogni riga del blocco, con la sua posizione nel documento della transazione
// (ricalcolata riga per riga: le modifiche alle righe sopra spostano quelle sotto).
const eachLine = (tr, selection, fn) => selection.lines.forEach(({ pos }) => fn(tr.mapping.map(pos, 1)));

// Cursori (blocco largo 0) alla colonna indicata, sulle stesse righe della selezione.
function cursorsAt(tr, selection, col) {
    const anchorLine = tr.mapping.map(selection.anchorLine, 1);
    const headLine = tr.mapping.map(selection.headLine, 1);

    return ColumnSelection.create(tr.doc, anchorLine, col, headLine, col) ?? Selection.near(tr.doc.resolve(tr.mapping.map(selection.head)));
}

// Svuota il blocco: con la sovrascrittura i caratteri diventano trattini, senza si cancellano.
function clearBlock(tr, selection, overwrite) {
    const schema = tr.doc.type.schema;

    eachLine(tr, selection, (line) => {
        const start = line + 1;
        const size = tr.doc.nodeAt(line).content.size;
        const from = start + Math.min(selection.left, size);
        const to = start + Math.min(selection.right, size);

        if (to > from) {
            if (overwrite) {
                tr.replaceWith(from, to, schema.text('-'.repeat(to - from), fontOnly(schema, marksAt(tr.doc, from, to))));
            } else {
                tr.delete(from, to);
            }
        }
    });
}

// Scrive lo stesso testo su ogni riga del blocco.
function writeText(view, text, overwrite) {
    const { state } = view;
    const selection = state.selection;
    const { schema } = state;
    const tr = state.tr;
    const width = selection.right - selection.left;

    if (overwrite && text === ' ') {
        text = '-'; // come la sovrascrittura normale: la barra spaziatrice non lascia buchi
    }

    eachLine(tr, selection, (line) => {
        padTo(tr, line, selection.left, overwrite);
        const start = line + 1;
        const size = tr.doc.nodeAt(line).content.size;
        const from = start + selection.left;
        const span = overwrite ? Math.max(width, text.length) : width;
        const to = Math.min(start + size, from + span);
        const marks = state.storedMarks ?? marksAt(tr.doc, from, to);
        const nodes = [schema.text(text, marks)];

        if (overwrite && width > text.length) {
            nodes.push(schema.text('-'.repeat(width - text.length), fontOnly(schema, marks)));
        }
        tr.replaceWith(from, to, nodes);
    });

    tr.setSelection(cursorsAt(tr, selection, selection.left + text.length));
    view.dispatch(tr.scrollIntoView());
}

// Backspace (direction = -1) o Canc (direction = 1).
function deleteText(view, direction, overwrite) {
    const { state } = view;
    const selection = state.selection;
    const { schema } = state;
    const tr = state.tr;
    let col = selection.left;

    if (selection.right > selection.left) {
        clearBlock(tr, selection, overwrite);
    } else if (direction < 0) {
        if (col === 0) {
            return; // inizio delle righe: niente da cancellare
        }
        eachLine(tr, selection, (line) => {
            const start = line + 1;
            if (tr.doc.nodeAt(line).content.size < col) {
                return; // riga più corta: non c'è un carattere da cancellare in quella colonna
            }
            const before = tr.doc.resolve(start + col).nodeBefore;
            if (overwrite && before.isText) {
                tr.replaceWith(start + col - 1, start + col, schema.text('-', fontOnly(schema, before.marks)));
            } else {
                tr.delete(start + col - 1, start + col);
            }
        });
        col -= 1;
    } else {
        eachLine(tr, selection, (line) => {
            const start = line + 1;
            if (tr.doc.nodeAt(line).content.size > col) {
                tr.delete(start + col, start + col + 1);
            }
        });
    }

    tr.setSelection(cursorsAt(tr, selection, col));
    view.dispatch(tr.scrollIntoView());
}

// Le righe del blocco, ognuna come paragrafo con la sua formattazione.
function blockLines(state) {
    const { doc, schema, selection } = state;

    return selection.ranges.map((range) => schema.nodes.paragraph.create(null, doc.slice(range.$from.pos, range.$to.pos).content));
}

// Copia: testo semplice (una riga per riga del blocco) e HTML con la formattazione, segnato come
// blocco a colonna così che incollandolo nel foglio torni a colonna.
function copyBlock(view, event) {
    const lines = blockLines(view.state);
    const box = document.createElement('div');
    box.setAttribute(CLIPBOARD_MARK, '');
    box.appendChild(DOMSerializer.fromSchema(view.state.schema).serializeFragment(Fragment.from(lines)));

    event.clipboardData.clearData();
    event.clipboardData.setData('text/html', box.outerHTML);
    event.clipboardData.setData('text/plain', lines.map((line) => line.textContent).join('\n'));
}

// Righe da incollare a colonna (contenuto di ogni riga), oppure null per un incolla normale.
function pastedLines(view, event) {
    const { schema, selection } = view.state;
    const html = event.clipboardData?.getData('text/html') ?? '';

    if (html.includes(CLIPBOARD_MARK)) {
        // DOMParser del browser: il testo degli appunti non esegue niente.
        const page = new window.DOMParser().parseFromString(html, 'text/html');
        const box = page.body.querySelector(`[${CLIPBOARD_MARK}]`);

        if (box) {
            const lines = [];
            SchemaParser.fromSchema(schema).parse(box).forEach((node) => {
                if (node.isTextblock) lines.push(node.content);
            });

            return lines.length ? lines : null;
        }
    }

    if (selection instanceof ColumnSelection) {
        const text = event.clipboardData?.getData('text/plain') ?? '';
        const lines = text.split(/\r\n?|\n/);
        if (lines.length > 1 && lines[lines.length - 1] === '') {
            lines.pop(); // l'a capo finale non è una riga
        }

        return lines.map((line) => (line ? Fragment.from(schema.text(line)) : Fragment.empty));
    }

    return null;
}

// Incolla le righe una sotto l'altra, alla colonna del blocco o del cursore. Se il foglio finisce
// prima, si aggiungono righe in fondo.
function pasteLines(view, lines, overwrite) {
    const { state } = view;
    const { schema } = state;
    const selection = state.selection;
    const tr = state.tr;
    let left;
    let line;

    if (selection instanceof ColumnSelection) {
        clearBlock(tr, selection, overwrite);
        left = selection.left;
        line = tr.mapping.map(Math.min(selection.anchorLine, selection.headLine), 1);
    } else {
        if (!selection.empty) {
            tr.deleteSelection();
        }
        const cell = cellOf(tr.selection.$head);
        if (!cell) {
            return false;
        }
        left = cell.col;
        line = cell.line;
    }

    let end = null;

    lines.forEach((content, index) => {
        if (index > 0) {
            const next = neighbourLine(tr.doc, line, 1);
            if (next === null) {
                line = tr.doc.content.size;
                tr.insert(line, schema.nodes.paragraph.create());
            } else {
                line = next;
            }
        }

        padTo(tr, line, left, overwrite);
        const start = line + 1;
        const size = tr.doc.nodeAt(line).content.size;
        const from = start + left;
        const to = overwrite ? Math.min(start + size, from + content.size) : from;

        tr.replaceWith(from, to, content);
        end = from + content.size;
    });

    tr.setSelection(TextSelection.create(tr.doc, end));
    view.dispatch(tr.scrollIntoView());

    return true;
}

/* ---------------- Mouse ---------------- */

// Riga e colonna sotto il puntatore. Oltre la fine di una riga corta la colonna continua,
// contando i caratteri che ci starebbero.
function cellAtPoint(view, x, y) {
    const found = view.posAtCoords({ left: x, top: y });
    if (!found) {
        return null;
    }

    const cell = cellOf(view.state.doc.resolve(found.pos));
    if (!cell) {
        return null;
    }

    const node = view.state.doc.nodeAt(cell.line);
    const size = node.content.size;

    if (cell.col === size) {
        let endX;
        if (size > 0) {
            endX = view.coordsAtPos(cell.line + 1 + size, -1).left; // subito dopo l'ultimo carattere
        } else {
            const dom = view.nodeDOM(cell.line);
            endX = dom instanceof HTMLElement ? dom.getBoundingClientRect().left : x;
        }
        if (x > endX) {
            cell.col = size + Math.round((x - endX) / charWidth(node));
        }
    }

    return cell;
}

/* ---------------- Disegno della selezione ---------------- */

// Riquadro oltre la fine di una riga corta (width caratteri) o cursore (width = 0). È testo
// "finto" nello stesso font e dimensione della riga (spazi non separabili, o uno spazio largo zero
// per il cursore): così è alto esattamente come la riga e non la allarga, e l'impaginazione resta ferma.
function widget(className, gap, width, font) {
    return () => {
        const span = document.createElement('span');
        span.className = className;
        span.style.fontFamily = `'${font.family}', monospace`;
        span.style.fontSize = font.size;
        span.style.marginLeft = `${gap}ch`;
        span.textContent = width ? '\u00a0'.repeat(width) : '\u200b';

        return span;
    };
}

// Il lampeggio di un cursore parte quando viene disegnato, quindi in momenti diversi per ogni riga.
// Dopo ogni aggiornamento tutti i lampeggi ripartono dallo stesso istante (l'inizio dell'orologio
// della pagina): così i cursori lampeggiano insieme.
function syncBlink(root) {
    root.querySelectorAll('.tab-column-caret').forEach((caret) => {
        caret.getAnimations().forEach((animation) => {
            animation.startTime = 0;
        });
    });
}

function decorations(state) {
    const selection = state.selection;
    if (!(selection instanceof ColumnSelection)) {
        return null;
    }

    const { left, right } = selection;
    const items = [];

    selection.lines.forEach(({ pos, node }) => {
        const start = pos + 1;
        const size = node.content.size;
        const font = lineFont(node);

        if (right > left) {
            if (size > left) {
                items.push(Decoration.inline(start + left, start + Math.min(right, size), { class: 'tab-column-selected' }));
            }
            if (right > size) {
                const gap = Math.max(0, left - size);
                const width = right - Math.max(left, size);
                items.push(Decoration.widget(start + size, widget('tab-column-virtual', gap, width, font), {
                    side: 1, ignoreSelection: true, key: `column-virtual-${gap}-${width}-${font.size}`,
                }));
            }
        } else {
            const gap = Math.max(0, left - size);
            items.push(Decoration.widget(start + Math.min(left, size), widget('tab-column-caret', gap, 0, font), {
                side: 1, ignoreSelection: true, key: `column-caret-${gap}-${font.size}`,
            }));
        }
    });

    return DecorationSet.create(state.doc, items);
}

/* ---------------- Estensione ---------------- */

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

export const ColumnSelect = Extension.create({
    name: 'columnSelect',
    priority: 1000, // prima delle altre scorciatoie (sovrascrittura, Tab...)

    addStorage() {
        let mode = false;

        try {
            mode = window.localStorage.getItem(MODE_KEY) === '1';
        } catch {
            // browser senza localStorage: si parte spenti
        }

        return { mode };
    },

    onCreate() {
        // Classe sul foglio: con il pulsante acceso il puntatore diventa una croce (vedi app.css).
        this.editor.view.dom.classList.toggle('is-column-mode', this.storage.mode);
    },

    addCommands() {
        return {
            toggleColumnMode: () => ({ editor, tr, dispatch }) => {
                if (dispatch) {
                    const storage = editor.storage.columnSelect;
                    storage.mode = !storage.mode;
                    editor.view.dom.classList.toggle('is-column-mode', storage.mode);
                    tr.setMeta('columnMode', storage.mode); // la transazione aggiorna la barra

                    try {
                        window.localStorage.setItem(MODE_KEY, storage.mode ? '1' : '0');
                    } catch {
                        // non si può ricordare la scelta: vale solo per questa pagina
                    }
                }

                return true;
            },
        };
    },

    addProseMirrorPlugins() {
        const storage = this.storage;
        const editor = this.editor;
        const overwrite = () => Boolean(editor.storage.overwrite?.enabled);
        let altDrag = false; // trascinamento con Alt: al rilascio di Alt il browser non apre il suo menu

        // Torna al cursore normale, nel punto in cui finisce la selezione.
        const collapse = (view) => {
            const selection = view.state.selection;
            view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, selection.head)));
        };

        return [new Plugin({
            key: new PluginKey('columnSelect'),

            view: (view) => {
                syncBlink(view.dom);

                return { update: (updated) => syncBlink(updated.dom) };
            },

            props: {
                decorations,

                handleDOMEvents: {
                    mousedown(view, event) {
                        const middle = event.button === 1;
                        const column = middle
                            || (event.button === 0 && event.detail === 1 && !event.shiftKey && !event.ctrlKey && (event.altKey || storage.mode));

                        if (!column) {
                            return false;
                        }

                        // Anche fuori dal testo: la rotella premuta non deve far partire lo scorrimento automatico.
                        event.preventDefault();
                        const start = cellAtPoint(view, event.clientX, event.clientY);
                        if (!start) {
                            return true;
                        }

                        altDrag = event.altKey;
                        view.focus();
                        // Un clic senza trascinare mette il cursore lì (in fondo alla riga, se oltre).
                        const startSize = view.state.doc.nodeAt(start.line).content.size;
                        view.dispatch(view.state.tr.setSelection(
                            TextSelection.create(view.state.doc, start.line + 1 + Math.min(start.col, startSize)),
                        ));

                        let moved = false;
                        const move = (moveEvent) => {
                            const cell = cellAtPoint(view, moveEvent.clientX, moveEvent.clientY);
                            if (!cell || (!moved && cell.line === start.line && cell.col === start.col)) {
                                return;
                            }
                            moved = true;
                            const selection = ColumnSelection.create(view.state.doc, start.line, start.col, cell.line, cell.col);
                            if (selection && !selection.eq(view.state.selection)) {
                                view.dispatch(view.state.tr.setSelection(selection));
                            }
                        };
                        const up = () => {
                            window.removeEventListener('mousemove', move);
                            window.removeEventListener('mouseup', up);
                        };

                        window.addEventListener('mousemove', move);
                        window.addEventListener('mouseup', up);

                        return true;
                    },

                    keyup(view, event) {
                        if (event.key === 'Alt' && altDrag) {
                            altDrag = false;
                            event.preventDefault();

                            return true;
                        }

                        return false;
                    },

                    copy(view, event) {
                        if (!(view.state.selection instanceof ColumnSelection) || !event.clipboardData) {
                            return false;
                        }
                        event.preventDefault();
                        copyBlock(view, event);

                        return true;
                    },

                    cut(view, event) {
                        if (!(view.state.selection instanceof ColumnSelection) || !event.clipboardData) {
                            return false;
                        }
                        event.preventDefault();
                        copyBlock(view, event);
                        deleteText(view, 1, overwrite());

                        return true;
                    },
                },

                handlePaste(view, event) {
                    const lines = pastedLines(view, event);

                    return lines ? pasteLines(view, lines, overwrite()) : false;
                },

                handleTextInput(view, from, to, text) {
                    if (!(view.state.selection instanceof ColumnSelection)) {
                        return false;
                    }
                    writeText(view, text, overwrite());

                    return true;
                },

                handleKeyDown(view, event) {
                    const selection = view.state.selection;
                    const arrow = ARROWS[event.key];

                    // Maiuscolo+Alt+frecce: allarga (o crea) la selezione a colonna.
                    if (arrow && event.shiftKey && event.altKey && !event.ctrlKey && !event.metaKey) {
                        const start = selection instanceof ColumnSelection
                            ? selection
                            : (() => {
                                const cell = cellOf(selection.$head);
                                return cell && { anchorLine: cell.line, anchorCol: cell.col, headLine: cell.line, headCol: cell.col };
                            })();
                        if (!start) {
                            return false;
                        }
                        const headLine = arrow[0] ? (neighbourLine(view.state.doc, start.headLine, arrow[0]) ?? start.headLine) : start.headLine;
                        const headCol = Math.max(0, start.headCol + arrow[1]);
                        const next = ColumnSelection.create(view.state.doc, start.anchorLine, start.anchorCol, headLine, headCol);
                        if (next) {
                            view.dispatch(view.state.tr.setSelection(next).scrollIntoView());
                        }

                        return true;
                    }

                    if (!(selection instanceof ColumnSelection)) {
                        return false;
                    }

                    if (event.key === 'Escape') {
                        collapse(view);

                        return true;
                    }
                    if (event.key === 'Backspace' || event.key === 'Delete') {
                        deleteText(view, event.key === 'Backspace' ? -1 : 1, overwrite());

                        return true;
                    }
                    // Un carattere (anche con AltGr, che arriva come Ctrl+Alt).
                    if (event.key.length === 1 && !event.metaKey && event.ctrlKey === event.altKey) {
                        writeText(view, event.key, overwrite());

                        return true;
                    }
                    // Invio, Tab, frecce, Inizio/Fine...: cursore normale, poi il tasto fa come sempre.
                    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length > 1
                        && !['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Insert'].includes(event.key)) {
                        collapse(view);
                    }

                    return false;
                },
            },
        })];
    },
});
