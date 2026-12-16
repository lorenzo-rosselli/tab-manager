/*
|--------------------------------------------------------------------------
| File .docx di un brano: è esattamente il contenuto del suo foglio
|--------------------------------------------------------------------------
| - pagina A4 con margini di 2 cm; testo predefinito Lucida Console 12 pt;
| - ogni paragrafo del foglio diventa un paragrafo del .docx (interlinea singola, nessuno spazio
|   prima/dopo), con il suo allineamento; ogni pezzo di testo mantiene la sua formattazione;
| - il paragrafo che segue un'interruzione di pagina ha pageBreakBefore: inizia su una pagina nuova senza lasciare una riga vuota in cima;
| - gli spazi restano (la libreria scrive il testo con xml:space="preserve") e i caratteri speciali
|   come & o < (es. armonici <7>) vengono protetti: il file resta sempre leggibile.
| La libreria "docx" si carica solo la prima volta che serve un documento (avvio più rapido).
*/

import { paragraphs } from './tab-document.js';
import { DEFAULT_FONT, DEFAULT_FONT_SIZE, HIGHLIGHTS } from './songs.js';

const TWIPS_PER_CM = 567; // le misure del formato .docx sono in "twip": 1 cm = 567 twip
const MARGIN = 2 * TWIPS_PER_CM;

let docxModule = null;
async function docxLibrary() {
    docxModule ??= await import('docx');
    return docxModule;
}

// Crea il documento e restituisce il contenuto del file .docx (Buffer).
export async function generateDocx(song) {
    const { AlignmentType, Document, LineRuleType, Packer, Paragraph, TextRun, UnderlineType } = await docxLibrary();

    const alignment = { center: AlignmentType.CENTER, right: AlignmentType.RIGHT, left: AlignmentType.LEFT };

    const children = paragraphs(song.tab).map((paragraph) => {
        const runs = [];

        // Riga vuota con un font o una dimensione: uno spazio con quel formato, così nel .docx ha la
        // stessa altezza che ha nel foglio (senza testo sarebbe alta come il testo predefinito).
        if (paragraph.runs.length === 0 && (paragraph.font || paragraph.size)) {
            runs.push(new TextRun({
                text: ' ',
                font: paragraph.font ?? DEFAULT_FONT,
                size: (paragraph.size ?? DEFAULT_FONT_SIZE) * 2, // la libreria misura in mezzi punti
            }));
        }

        for (const run of paragraph.runs) {
            if (run.break) {
                runs.push(new TextRun({ break: 1 }));
                continue;
            }
            runs.push(new TextRun({
                text: run.text,
                font: run.font ?? DEFAULT_FONT,
                size: (run.size ?? DEFAULT_FONT_SIZE) * 2,
                bold: run.bold,
                italics: run.italic,
                underline: run.underline ? { type: UnderlineType.SINGLE } : undefined,
                color: run.color ? run.color.slice(1) : undefined, // senza colore = automatico (nero)
                highlight: run.highlight ? HIGHLIGHTS[run.highlight][1] : undefined, // nome dell'evidenziatore nel formato .docx
            }));
        }

        return new Paragraph({
            alignment: alignment[paragraph.align] ?? AlignmentType.LEFT,
            spacing: { before: 0, after: 0, line: 240, lineRule: LineRuleType.AUTO }, // interlinea singola
            pageBreakBefore: paragraph.pageBreakBefore,
            children: runs,
        });
    });

    const document = new Document({
        creator: 'Tab Manager',
        styles: {
            default: {
                document: { run: { font: DEFAULT_FONT, size: DEFAULT_FONT_SIZE * 2 } },
            },
        },
        sections: [{
            properties: {
                page: {
                    size: { width: 11906, height: 16838 }, // A4 (21 × 29,7 cm)
                    margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
                },
            },
            children,
        }],
    });

    return Packer.toBuffer(document);
}

// Nome del file da scaricare: "Artista - Titolo.docx", senza i caratteri che Windows non accetta.
export function docxFilename(song) {
    return `${songFilename(song)}.docx`;
}

/*
| I file .docx di più brani, per uno ZIP (backup e brani selezionati nella Libreria):
| { "Artista - Titolo.docx": contenuto }. Due brani con lo stesso nome (maiuscole e minuscole non contano)
| diventano "Artista - Titolo (2).docx", "(3)"…
*/
export async function docxFiles(songs) {
    const files = {};
    const used = new Set();
    for (const song of songs) {
        const name = songFilename(song);
        let file = name;
        for (let n = 2; used.has(file.toLocaleLowerCase('it')); n++) {
            file = `${name} (${n})`;
        }
        used.add(file.toLocaleLowerCase('it'));
        files[`${file}.docx`] = new Uint8Array(await generateDocx(song));
    }
    return files;
}

// Nome dei file del brano senza estensione ("Artista - Titolo"), ripulito dai caratteri non validi per
// Windows e dagli spazi doppi; "tabulatura" se non resta nessuna lettera o cifra (per esempio "-" con artista e
// titolo fatti solo di caratteri non validi). Lo usano il file .docx, il file .pdf e il backup.
// Al massimo FILENAME_MAX caratteri (Windows non accetta nomi oltre 255, e il backup aggiunge " (2)" e
// l'estensione); dopo il taglio si tolgono anche punti e spazi finali, che Windows non accetta.
const FILENAME_MAX = 150;

export function songFilename(song) {
    const clean = `${song.artist} - ${song.title}`
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    // Il taglio conta come Windows (un'emoji vale 2) e non spezza mai un carattere a metà.
    let name = '';
    for (const char of clean) {
        if (name.length + char.length > FILENAME_MAX) break;
        name += char;
    }
    name = name.replace(/[\s.]+$/, '');
    return /[\p{L}\p{N}]/u.test(name) ? name : 'tabulatura';
}
