/*
|--------------------------------------------------------------------------
| Brani selezionati nella Libreria: nomi dei file e ZIP
|--------------------------------------------------------------------------
| Con le spunte della Libreria si scaricano più brani insieme (vedi routes.js, /selection/…):
| - un solo .pdf con tutti i brani (lo crea Edge dalla pagina di stampa della selezione, server/pdf.js);
| - uno ZIP con un file .docx per brano (nomi come nel backup: "Artista - Titolo.docx", con " (2)" per i doppioni).
| Con un solo brano si scarica il suo file, con il suo nome.
*/

import { stamp } from './backup.js';
import { docxFiles } from './docx.js';

// Nome dei file con più brani, per esempio "Tab Manager brani 2026-12-16 14-40.pdf" (data e ora locali).
export function selectionFilename(extension, date = new Date()) {
    return `Tab Manager brani ${stamp(date, false)}.${extension}`;
}

// ZIP con i file .docx dei brani.
export async function selectionZip(songs, date = new Date()) {
    const { zipSync } = await import('fflate');
    return Buffer.from(zipSync(await docxFiles(songs), { level: 6, mtime: date }));
}
