/*
|--------------------------------------------------------------------------
| Il "foglio" della tabulatura (formato JSON di Tiptap)
|--------------------------------------------------------------------------
|   { type: 'doc', content: [
|       { type: 'paragraph', attrs: { textAlign: 'center', auto: 'header', autoText: '...' },
|         content: [{ type: 'text', text: '...', marks: [{ type: 'bold' }, ...] }] },
|       ...
|   ] }
|
| Questo file sa costruirlo (dati di prova), leggerlo in modo sicuro (solo ciò che l'app conosce)
| e trasformarlo in HTML per l'anteprima. docx.js lo usa per il Word.
*/

import { escapeHtml } from './html.js';
import { ALIGNMENTS, FONTS, FONT_SIZES, HIGHLIGHTS } from './songs.js';

// Documento vuoto: un solo paragrafo senza testo.
export function emptyDocument() {
    return { type: 'doc', content: [{ type: 'paragraph' }] };
}

const filled = (value) => typeof value === 'string' && value.trim() !== '';

// Seconda riga automatica: "Strumento: Basso - Nome del gruppo", oppure solo una delle due parti.
// Stessa regola di resources/js/tab-editor.js.
export function infoLine(instrument, band) {
    return [filled(instrument) ? `Strumento: ${instrument.trim()}` : null, filled(band) ? band.trim() : null]
        .filter(Boolean)
        .join(' - ');
}

// Paragrafo "automatico" ("Artista - Titolo" oppure la riga di strumento e gruppo): centrato, con un
// segno (grassetto o corsivo) e una dimensione. "auto" dice di che riga si tratta, "autoText" il testo
// scritto in automatico: finché il testo non cambia, l'editor lo aggiorna quando cambiano i campi.
function autoParagraph(kind, text, mark, size) {
    return {
        type: 'paragraph',
        attrs: { textAlign: 'center', auto: kind, autoText: text },
        content: [{ type: 'text', text, marks: [{ type: mark }, { type: 'textStyle', attrs: { fontSize: size } }] }],
    };
}

// Costruisce un foglio con le righe automatiche e il testo dato (una riga = un paragrafo).
// Usato dai dati di prova; nel form lo stesso lavoro lo fa resources/js/tab-editor.js.
export function makeDocument(artist, title, instrument, band, text) {
    const content = [];
    const header = [artist.trim(), title.trim()].filter(Boolean).join(' - ');
    if (header !== '') {
        content.push(autoParagraph('header', header, 'bold', '16pt'));
    }
    const info = infoLine(instrument, band);
    if (info !== '') {
        content.push(autoParagraph('info', info, 'italic', '8pt'));
    }
    for (const line of text.split(/\r\n|\r|\n/)) {
        content.push(line === '' ? { type: 'paragraph' } : { type: 'paragraph', content: [{ type: 'text', text: line }] });
    }
    return { type: 'doc', content };
}

/*
| Colore nella forma "#RRGGBB" (maiuscolo), oppure null se il valore non è un colore valido.
| Accetta "#RGB", "#RRGGBB" e "rgb(r, g, b)" (il formato con cui il browser legge i colori incollati);
| un colore trasparente ("rgba(..., 0)") vale come nessun colore.
*/
export function hexColor(value) {
    const color = (typeof value === 'string' ? value : '').trim().toLowerCase();
    let match;

    if ((match = color.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/))) {
        return `#${match[1]}${match[1]}${match[2]}${match[2]}${match[3]}${match[3]}`.toUpperCase();
    }
    if (/^#[0-9a-f]{6}$/.test(color)) {
        return color.toUpperCase();
    }
    if ((match = color.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/))) {
        const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
        if (Math.max(r, g, b) > 255 || (match[4] !== undefined && Number(match[4]) === 0)) {
            return null;
        }
        return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();
    }
    return null;
}

// "14pt" → 14 (come (int) in PHP: il numero iniziale, altrimenti 0).
const points = (value) => Number.parseInt(String(value ?? ''), 10) || 0;
const allowedFont = (font) => (FONTS.includes(font) ? font : null);
const allowedSize = (size) => (FONT_SIZES.includes(size) ? size : null);

/*
| Legge il documento e restituisce solo ciò che l'app conosce, già controllato: una lista di
| paragrafi, ognuno con l'allineamento, i suoi pezzi di testo ("runs") e pageBreakBefore (vero se
| prima del paragrafo c'è un'interruzione di pagina: il paragrafo inizia su una pagina nuova).
| Due interruzioni di fila danno una pagina vuota (un paragrafo vuoto su una pagina a sé);
| un'interruzione in fondo al foglio, senza niente dopo, viene ignorata.
| Font, dimensioni e colori non ammessi vengono ignorati (resta il predefinito).
| "font" e "size" del paragrafo (attributi fontFamily e fontSize, come il segno di paragrafo di Word)
| contano solo per una riga vuota: danno la sua altezza.
*/
export function paragraphs(doc) {
    const result = [];
    let pageBreak = false; // c'è un'interruzione di pagina in attesa del paragrafo successivo

    for (const node of Array.isArray(doc?.content) ? doc.content : []) {
        if (node?.type === 'pageBreak') {
            if (pageBreak) {
                result.push({ align: 'left', pageBreakBefore: true, font: null, size: null, runs: [] });
            }
            pageBreak = true;
            continue;
        }
        if (node?.type !== 'paragraph') {
            continue;
        }

        const align = node.attrs?.textAlign ?? 'left';
        const runs = [];

        for (const child of Array.isArray(node.content) ? node.content : []) {
            if (child?.type === 'hardBreak') {
                runs.push({ break: true });
                continue;
            }
            if (child?.type !== 'text' || typeof child.text !== 'string') {
                continue;
            }

            const run = {
                text: child.text,
                bold: false,
                italic: false,
                underline: false,
                font: null,
                size: null,
                color: null, // es. "#C00000"; null = automatico (nero)
                highlight: null, // es. "#FFFF00"; null = nessuna evidenziazione
            };

            for (const mark of Array.isArray(child.marks) ? child.marks : []) {
                switch (mark?.type) {
                    case 'bold':
                    case 'italic':
                    case 'underline':
                        run[mark.type] = true;
                        break;
                    case 'textStyle': {
                        const color = hexColor(mark.attrs?.color);
                        run.font = allowedFont(mark.attrs?.fontFamily);
                        run.size = allowedSize(points(mark.attrs?.fontSize));
                        // Qualsiasi colore (anche incollato); il nero è "automatico".
                        run.color = color !== '#000000' ? color : null;
                        break;
                    }
                    case 'highlight': {
                        // Solo gli evidenziatori di Word (l'editor converte nel più vicino quelli incollati).
                        const highlight = hexColor(mark.attrs?.color);
                        run.highlight = highlight && HIGHLIGHTS[highlight] ? highlight : null;
                        break;
                    }
                }
            }

            runs.push(run);
        }

        result.push({
            align: Object.hasOwn(ALIGNMENTS, String(align)) ? align : 'left',
            pageBreakBefore: pageBreak,
            font: allowedFont(node.attrs?.fontFamily),
            size: allowedSize(points(node.attrs?.fontSize)),
            runs,
        });
        pageBreak = false;
    }

    return result;
}

// Vero se nel documento c'è almeno un carattere che non sia uno spazio.
export function hasText(doc) {
    return paragraphs(doc).some((paragraph) => paragraph.runs.some((run) => (run.text ?? '').trim() !== ''));
}

/*
| HTML del foglio per l'anteprima. Tutto il testo passa da escapeHtml(), e negli stili finiscono
| solo font, dimensioni e colori ammessi: il risultato è sicuro da inserire nella pagina.
*/
export function toHtml(doc) {
    let out = '';

    for (const paragraph of paragraphs(doc)) {
        let inner = '';

        for (const run of paragraph.runs) {
            if (run.break) {
                inner += '<br>';
                continue;
            }

            let text = escapeHtml(run.text);
            const styles = [
                run.font ? `font-family: '${run.font}', monospace` : null,
                run.size ? `font-size: ${run.size}pt` : null,
                run.color ? `color: ${run.color}` : null,
            ].filter(Boolean);

            if (styles.length) {
                text = `<span style="${styles.join('; ')}">${text}</span>`;
            }
            if (run.underline) {
                text = `<u>${text}</u>`;
            }
            if (run.italic) {
                text = `<em>${text}</em>`;
            }
            if (run.bold) {
                text = `<strong>${text}</strong>`;
            }
            if (run.highlight) {
                text = `<mark style="background-color: ${run.highlight}">${text}</mark>`;
            }
            inner += text;
        }

        // L'interruzione di pagina è un <div> invisibile: resources/js/tab-pages.js lo usa per andare a pagina nuova.
        if (paragraph.pageBreakBefore) {
            out += '<div class="tab-page-break" data-page-break></div>';
        }

        // Un paragrafo vuoto resta una riga vuota, con il suo font e la sua dimensione (la sua altezza).
        let styles = [`text-align: ${paragraph.align}`];
        if (inner === '') {
            styles = styles.concat([
                paragraph.font ? `font-family: '${paragraph.font}', monospace` : null,
                paragraph.size ? `font-size: ${paragraph.size}pt` : null,
            ].filter(Boolean));
        }
        out += `<p style="${styles.join('; ')}">${inner === '' ? '<br>' : inner}</p>`;
    }

    return out;
}
