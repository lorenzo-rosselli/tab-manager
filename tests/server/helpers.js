/*
|--------------------------------------------------------------------------
| Preparazione comune dei test del server
|--------------------------------------------------------------------------
| Va importato PER PRIMO in ogni file di test: prima che il codice dell'app legga la configurazione,
| punta l'archivio dei brani (DB_DATABASE) a una cartella temporanea, nuova per ogni file di test
| (node --test esegue ogni file in un processo a sé). L'archivio vero non viene mai toccato; la
| cartella temporanea si cancella alla fine.
| Anche la porta (PORT) è scelta a caso, così i test non disturbano un "npm run dev" acceso: il
| file .pdf la usa per chiedere a Edge la pagina di stampa.
*/

import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after } from 'node:test';

export const tempDir = mkdtempSync(path.join(tmpdir(), 'tab-manager-test-'));
process.env.DB_DATABASE = path.join(tempDir, 'database.sqlite');
process.env.PORT = String(20000 + Math.floor(Math.random() * 30000));

// Alla fine di tutti i test del file: prima si chiude l'archivio di prova (Windows non lascia cancellare un
// file aperto), poi si cancella la cartella temporanea. Se non si riesce (per esempio un antivirus che sta
// leggendo il file) resta solo un avviso: l'esito dei test non cambia.
after(async () => {
    const { closeDb } = await import('../../server/db.js');
    closeDb();
    try {
        rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
        console.warn(`Cartella temporanea dei test non cancellata (${error.code}): ${tempDir}`);
    }
});

/* ---------------- Fogli (documenti Tiptap) ---------------- */

// Pezzo di testo: text('ciao', { bold: true, font: 'Courier New', size: '14pt', color: '#C00000', highlight: '#FFFF00' }).
export function text(value, { bold, italic, underline, font, size, color, highlight } = {}) {
    const marks = [];
    if (bold) marks.push({ type: 'bold' });
    if (italic) marks.push({ type: 'italic' });
    if (underline) marks.push({ type: 'underline' });
    if (font || size || color) {
        marks.push({ type: 'textStyle', attrs: { fontFamily: font ?? null, fontSize: size ?? null, color: color ?? null } });
    }
    if (highlight) marks.push({ type: 'highlight', attrs: { color: highlight } });
    return marks.length ? { type: 'text', text: value, marks } : { type: 'text', text: value };
}

// Paragrafo: p('testo'), p([text(...), text(...)], { textAlign: 'center' }), p() = riga vuota.
export function p(content = null, attrs = null) {
    const node = { type: 'paragraph' };
    if (attrs) node.attrs = attrs;
    if (typeof content === 'string') node.content = [text(content)];
    else if (Array.isArray(content) && content.length) node.content = content;
    return node;
}

export const pageBreak = () => ({ type: 'pageBreak' });
export const doc = (...content) => ({ type: 'doc', content });

/* ---------------- Brani ---------------- */

// Campi di un brano valido, come li invia il form (tutti testo).
export function formFields(overrides = {}) {
    return {
        artist: 'Queen',
        title: 'Another One Bites the Dust',
        band: '',
        instrument: 'bass',
        strings: '4',
        show_instrument: '0',
        show_band: '0',
        tab: JSON.stringify(doc(p('G|-----5-----|'))),
        ...overrides,
    };
}

// Dati di un brano pronti per createSong().
export function songData(overrides = {}) {
    return {
        artist: 'Queen',
        title: 'Another One Bites the Dust',
        band: null,
        instrument: 'bass',
        strings: 4,
        show_instrument: false,
        show_band: false,
        tab: doc(p('G|-----5-----|')),
        ...overrides,
    };
}

/* ---------------- Server di prova ---------------- */

// Avvia l'app su 127.0.0.1 e la porta di PORT, come server/server.js (prima le migrazioni).
export async function startServer() {
    const { migrate } = await import('../../server/db.js');
    const { createApp } = await import('../../server/app.js');
    migrate();
    const server = createApp().listen(Number(process.env.PORT), '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;

    return {
        base,
        // Richiesta che non segue i redirect: si controllano codice e Location.
        request: (url, options = {}) => fetch(base + url, { redirect: 'manual', ...options }),
        close: () => new Promise((resolve) => {
            server.closeAllConnections();
            server.close(resolve);
        }),
    };
}

// Invio di un form (POST con campi urlencoded), come fa il browser da una pagina dell'app.
export function formBody(fields) {
    const body = new URLSearchParams();
    for (const [name, value] of Object.entries(fields)) {
        for (const item of [].concat(value)) body.append(name, item);
    }
    return { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } };
}

// Cookie da rimandare con la richiesta successiva ("nome=valore"), presi da Set-Cookie.
export function cookieFrom(response) {
    return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}
