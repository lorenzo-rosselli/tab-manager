/*
|--------------------------------------------------------------------------
| Foglio: testo incollato
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
| Testo incollato (dal foglio stesso, da un documento .docx o da una pagina web):
| - senza formattazione: ogni riga diventa un paragrafo, comprese le righe vuote;
| - con formattazione: colori ed evidenziatori vengono riconosciuti e convertiti nella forma #RRGGBB;
|   l'evidenziatore diventa il più vicino tra quelli ammessi dal formato .docx. Font e dimensione vengono
|   puliti ("10.0pt" → "10pt", virgolette tolte) e restano solo quelli della barra.
*/

import { Fragment, Slice } from '@tiptap/pm/model';
import Highlight from '@tiptap/extension-highlight';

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

// Evidenziatore e funzioni dell'incolla, con i colori, i font e le dimensioni ammessi letti dalla barra (toolbar).
// Restituisce l'estensione dell'evidenziatore e le due funzioni da mettere negli editorProps.
export function createPaste(toolbar) {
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

    return {
        PastedHighlight,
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
    };
}
