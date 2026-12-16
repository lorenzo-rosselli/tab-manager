/*
|--------------------------------------------------------------------------
| Note dell'ultimo aggiornamento automatico, da mostrare una sola volta
|--------------------------------------------------------------------------
| Dopo un aggiornamento riuscito, windows\update.ps1 fa scrivere in storage/app/private/update-notes.json
| (con "node server/cli.js save-update-notes", vedi saveUpdateNotes() in update-checker.js) il tag della
| Release di GitHub (es. "v1.1.0") e le sue note (il testo della sezione "Release notes", in Markdown). Alla prima pagina aperta il layout legge il file con pullNotes(),
| che lo cancella subito: la finestra "Tab-Manager aggiornato..." compare una volta sola.
|
| notesToHtml() converte le note da Markdown in HTML con la libreria markdown-it: l'HTML scritto a
| mano nelle note viene tolto e i link pericolosi (javascript:, data:...) non vengono creati,
| quindi il risultato si può inserire nella pagina così com'è. La usa anche la finestra
| "Info aggiornamenti" (update-checker.js).
*/

import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { privatePath } from './config.js';

// La libreria si carica solo la prima volta che ci sono note da convertire (avvio più rapido).
let markdown = null;
function markdownIt() {
    if (!markdown) {
        const MarkdownIt = createRequire(import.meta.url)('markdown-it');
        markdown = new MarkdownIt({ html: true, linkify: false, typographer: false });
        // L'HTML scritto a mano nelle note si toglie (non si mostra né come codice né come testo).
        markdown.renderer.rules.html_block = () => '';
        markdown.renderer.rules.html_inline = () => '';
    }
    return markdown;
}

export function notesToHtml(text) {
    const source = String(text ?? '').trim();
    return source === '' ? '' : markdownIt().render(source);
}

// Legge e cancella le note. Null se non c'è stato un aggiornamento (o il file non è leggibile).
// Restituisce { version: "1.1.0", notes: HTML già sicuro }.
export function pullNotes() {
    const file = privatePath('update-notes.json');
    if (!existsSync(file)) {
        return null;
    }
    let data = null;
    try {
        data = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''));
    } catch {
        // file illeggibile: si cancella e basta
    }
    rmSync(file, { force: true });

    if (!data || typeof data.version !== 'string' || data.version.trim() === '') {
        return null;
    }
    return {
        version: data.version.trim().replace(/^[vV]+/, ''), // "v1.1.0" → "1.1.0"
        notes: notesToHtml(data.notes),
    };
}
