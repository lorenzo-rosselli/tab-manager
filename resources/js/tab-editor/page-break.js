/*
|--------------------------------------------------------------------------
| Foglio: interruzione di pagina e pagine A4
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
| - PageBreak: l'interruzione di pagina (pulsante nella barra o Ctrl+Invio) fa iniziare su una pagina nuova
|   il paragrafo che la segue, anche nel file .docx.
| - createPagination: il foglio è mostrato su pagine A4 separate come nel file .docx; il calcolo è in
|   resources/js/tab-pages.js, condiviso con l'anteprima.
*/

import { Extension, Node } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { MARGIN, drawPages, paginate, paperHeight, spacer } from '../tab-pages.js';

// Interruzione di pagina: un blocco senza testo; il paragrafo che la segue inizia su una pagina nuova
// (nel file .docx quel paragrafo ha pageBreakBefore). Nel foglio si vede come una riga
// tratteggiata con la scritta "Interruzione di pagina"; nell'anteprima non si vede.
export const PageBreak = Node.create({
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

// Impaginazione nell'editor: element è il foglio (#tab-editor), dentro il suo .tab-paper.
export function createPagination(element) {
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

    return Pagination;
}
