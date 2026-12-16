/*
|--------------------------------------------------------------------------
| Preparazione comune dei test del server
|--------------------------------------------------------------------------
| Va importato PER PRIMO in ogni file di test (node --test esegue ogni file in un processo a sé). Prepara una
| cartella temporanea, nuova per ogni file di test, con:
| - una copia dell'app (vedi appRoot più sotto): i moduli dell'app si importano da lì con app('server/…');
| - l'archivio dei brani (DB_DATABASE): l'archivio vero non viene mai toccato;
| - la cartella temporanea dell'app (TEMP, TMP e TMPDIR → tempDir/temp): il file .pdf usa qui la sua
|   cartella TabManager-pdf e il suo profilo di Edge, non quelli veri, e i file di test che girano
|   insieme non si contendono lo stesso profilo.
| Anche la porta (PORT) è scelta a caso, così i test non disturbano un "npm run dev" acceso: il
| file .pdf la usa per chiedere a Edge la pagina di stampa. Alla fine tutto si cancella.
*/

import { cpSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { after } from 'node:test';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const tempDir = mkdtempSync(path.join(tmpdir(), 'tab-manager-test-'));
process.env.DB_DATABASE = path.join(tempDir, 'database.sqlite');
process.env.PORT = String(20000 + Math.floor(Math.random() * 30000));
const appTemp = path.join(tempDir, 'temp');
mkdirSync(appTemp);
process.env.TEMP = process.env.TMP = process.env.TMPDIR = appTemp; // os.tmpdir() dell'app (e di Edge)

/*
| Copia dell'app per i test, in tempDir/app: la cartella server (copiata) e, come collegamenti, node_modules e
| public/build. I file di stato dell'app (storage/app/private, storage/logs) e windows/version.txt finiscono
| nella copia: i test non toccano mai i file della cartella del progetto, nemmeno se si interrompono a metà.
| La copia è come un'installazione (senza .git); i test che riguardano il computer di sviluppo creano .git.
*/
export const appRoot = path.join(tempDir, 'app');
const links = [];
function link(target, name) {
    if (!existsSync(target)) return;
    const where = path.join(appRoot, name);
    mkdirSync(path.dirname(where), { recursive: true });
    symlinkSync(target, where, 'junction'); // "junction" su Windows: non servono permessi da amministratore
    links.push(where);
}
mkdirSync(path.join(appRoot, 'windows'), { recursive: true });
cpSync(path.join(projectRoot, 'server'), path.join(appRoot, 'server'), { recursive: true });
copyFileSync(path.join(projectRoot, 'package.json'), path.join(appRoot, 'package.json'));
link(path.join(projectRoot, 'node_modules'), 'node_modules');
link(path.join(projectRoot, 'public', 'build'), path.join('public', 'build'));

// Modulo dell'app (dalla copia), per esempio: const { db } = await app('server/db.js').
export const app = (file) => import(pathToFileURL(path.join(appRoot, file)).href);
export const appFile = (...parts) => path.join(appRoot, ...parts);
export const statePath = (name) => appFile('storage', 'app', 'private', name);
export const logPath = appFile('storage', 'logs', 'tab-manager.log');
export const versionPath = appFile('windows', 'version.txt');

/*
| Errori provocati apposta (03 §2: un errore imprevisto si scrive nel registro e il server resta acceso).
| logError() dell'app scrive l'errore nel registro e lo stampa nel terminale (console.error). Nei test che lo
| provocano apposta, expectErrors(t) cattura la stampa per la durata del test (l'errore è vero: nessuna
| simulazione) e restituisce l'elenco degli errori, che il test controlla. Gli altri errori si vedono nel
| terminale come sempre, e il controllo di fine file li trova nel registro.
*/
const expectedLogEntries = [];
export function expectErrors(t) {
    const caught = [];
    t.mock.method(console, 'error', (error) => {
        caught.push(error);
        expectedLogEntries.push(String(error?.stack ?? error));
    });
    return caught;
}

// Righe del registro: ogni errore inizia con "[data ISO] " (vedi logError in server/app.js).
function logEntries() {
    if (!existsSync(logPath)) return [];
    return readFileSync(logPath, 'utf8')
        .split(/^\[\d{4}-\d{2}-\d{2}T[^\]]*\] /m)
        .slice(1)
        .map((entry) => entry.replace(/\n$/, ''));
}

// Controllo di fine file: nel registro devono esserci solo gli errori provocati apposta (expectErrors).
function unexpectedLogEntries() {
    const expected = [...expectedLogEntries];
    return logEntries().filter((entry) => {
        const index = expected.indexOf(entry);
        if (index === -1) return true;
        expected.splice(index, 1);
        return false;
    });
}

// Alla fine di tutti i test del file: prima si chiude l'archivio di prova (Windows non lascia cancellare un
// file aperto), poi si tolgono i collegamenti (solo i collegamenti: node_modules e public/build del progetto
// restano) e si cancella la cartella temporanea. Se non si riesce resta solo un avviso.
after(async () => {
    const unexpected = unexpectedLogEntries();
    const { closeDb } = await app('server/db.js');
    closeDb();
    for (const where of links) {
        if (lstatSync(where, { throwIfNoEntry: false })?.isSymbolicLink()) {
            try {
                unlinkSync(where);
            } catch {
                rmdirSync(where); // collegamento "junction" di Windows
            }
        }
    }
    try {
        rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
        console.warn(`Cartella temporanea dei test non cancellata (${error.code}): ${tempDir}`);
    }
    if (unexpected.length) {
        throw new Error(`Errori inattesi nel registro dell'app (storage/logs/tab-manager.log), ${unexpected.length}:\n\n${unexpected.join('\n\n')}`);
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
        tuning: '4-standard',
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
        tuning: '4-standard',
        show_instrument: false,
        show_band: false,
        tab: doc(p('G|-----5-----|')),
        ...overrides,
    };
}

/* ---------------- Server di prova ---------------- */

// Avvia l'app su 127.0.0.1 e la porta di PORT, come server/server.js (prima le migrazioni).
export async function startServer() {
    const { migrate } = await app('server/db.js');
    const { createApp } = await app('server/app.js');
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
