/*
| Guasti e richieste anomale: l'app non deve cadere e deve rispondere come dicono le specifiche.
| Specifiche: docs/03-server-e-dati.md §1-§3 (brani con foglio illeggibile, errori 404/500, server che resta acceso,
| _method, campi ripuliti), docs/04-pagine.md (finestra dopo un aggiornamento, tema), docs/06-export-e-backup.md §2
| (backup con tutti i brani, ripristino fino a 500 MB).
| I file di stato (storage/app/private, registro degli errori) sono quelli della copia dell'app dei test
| (vedi helpers.js): la cartella del progetto non viene toccata.
*/

import { app, startServer, formBody, formFields, cookieFrom, songData, statePath, logPath, expectErrors } from './helpers.js';
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'fflate';
const { db } = await app('server/db.js');
const { createSong, findSong, allSongs } = await app('server/songs.js');

const themeFile = statePath('theme.txt');
const notesFile = statePath('update-notes.json');
const releasesFile = statePath('release-notes.json');

let server;
const realFetch = globalThis.fetch;
before(async () => {
    // GitHub non risponde (nessuna chiamata a Internet): il controllo in background deve reggere lo stesso.
    globalThis.fetch = (url, options) => (String(url).startsWith('https://api.github.com/')
        ? Promise.reject(new TypeError('fetch failed'))
        : realFetch(url, options));
    server = await startServer();
});
after(() => {
    globalThis.fetch = realFetch;
    return server.close();
});

const page = async (url, options) => {
    const response = await server.request(url, options);
    return { response, body: await response.text() };
};
const clear = () => db().exec('DELETE FROM songs');
const logSize = () => (existsSync(logPath) ? statSync(logPath).size : 0);
const writeState = (file, content) => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
};

describe('Brano con il foglio illeggibile (03 §1: tab = null)', () => {
    let id;
    beforeEach(() => {
        clear();
        createSong(songData({ title: 'Sano' }));
        id = createSong(songData({ title: 'Rovinato' }));
        db().prepare("UPDATE songs SET tab = '{non è json' WHERE id = ?").run(id);
        assert.equal(findSong(id).tab, null);
    });

    test('03 §2 Libreria, anteprima, modifica e stampa rispondono senza errore', async () => {
        for (const url of ['/songs', `/songs/${id}`, `/songs/${id}/edit`, `/songs/${id}/print`]) {
            const { response } = await page(url);
            assert.ok(response.status < 500, `${url}: ${response.status}`);
        }
    });

    test('06 §1 il .docx si scarica lo stesso', async () => {
        const response = await server.request(`/songs/${id}/docx`);
        assert.equal(response.status, 200);
    });

    test('06 §2 "Scarica backup" contiene tutti i brani, anche quello rovinato', async () => {
        const response = await server.request('/backup');
        assert.equal(response.status, 200);
        const names = Object.keys(unzipSync(new Uint8Array(await response.arrayBuffer())));
        assert.ok(names.includes('Brani/Queen - Sano.docx'), names.join(', '));
        assert.ok(names.includes('Brani/Queen - Rovinato.docx'), names.join(', '));
    });

    test('03 §2 salvare il brano dal form lo sistema', async () => {
        const response = await server.request(`/songs/${id}`, formBody(formFields({ _method: 'PUT', title: 'Rovinato' })));
        assert.equal(response.status, 302);
        assert.notEqual(findSong(id).tab, null);
    });
});

describe('File di stato rovinati (storage/app/private)', () => {
    for (const [label, content] of [['vuoto', ''], ['JSON non valido', '{non è json'], ['forma sbagliata', '{"releases": 5}'], ['null', 'null']]) {
        test(`02 release-notes.json ${label}: le pagine e il controllo in background rispondono`, async () => {
            writeState(releasesFile, content);
            assert.equal((await page('/songs')).response.status, 200);
            const status = await page('/updates/refresh', { headers: {} });
            assert.equal(status.response.status, 200);
        });
    }

    test('04 §2 note dell\'ultimo aggiornamento: la finestra compare una volta sola e il file si cancella', async () => {
        writeState(notesFile, JSON.stringify({ version: 'v1.2.3', notes: '**Novità**' }));
        const first = await page('/songs');
        assert.ok(first.body.includes('Tab-Manager aggiornato alla versione 1.2.3!'));
        assert.ok(first.body.includes('<strong>Novità</strong>'));
        assert.equal(existsSync(notesFile), false);
        const second = await page('/songs');
        assert.ok(!second.body.includes('Tab-Manager aggiornato alla versione'));
    });

    test('04 §2 note dell\'ultimo aggiornamento con il BOM di Windows (UTF-8 con BOM): lette lo stesso', async () => {
        writeState(notesFile, '﻿' + JSON.stringify({ version: 'v1.2.4', notes: '' }));
        assert.ok((await page('/songs')).body.includes('Tab-Manager aggiornato alla versione 1.2.4!'));
    });

    for (const [label, content] of [['vuoto', ''], ['JSON non valido', '{non è json'], ['senza versione', '{"notes":"x"}']]) {
        test(`04 §2 update-notes.json ${label}: la pagina risponde, niente finestra, il file si cancella`, async () => {
            writeState(notesFile, content);
            const { response, body } = await page('/songs');
            assert.equal(response.status, 200);
            assert.ok(!body.includes('Tab-Manager aggiornato alla versione'));
            assert.equal(existsSync(notesFile), false);
        });
    }
});

describe('Cookie anomali', () => {
    test('04 §1 cookie theme con un valore non ammesso: /theme/sync risponde 204 e non scrive niente', async () => {
        writeState(themeFile, 'dark');
        const response = await server.request('/theme/sync', { headers: { cookie: 'theme=viola%3Cscript%3E' } });
        assert.equal(response.status, 204);
        assert.equal(readFileSync(themeFile, 'utf8').trim(), 'dark');
    });

    test('04 §1 cookie theme valido: la copia per la finestrella di avvio viene scritta', async () => {
        writeState(themeFile, 'dark');
        await server.request('/theme/sync', { headers: { cookie: 'theme=light' } });
        assert.equal(readFileSync(themeFile, 'utf8').trim(), 'light');
    });

    test('04 §1 cookie theme non ammesso in una pagina: tema scuro, pagina normale', async () => {
        const { response, body } = await page('/songs', { headers: { cookie: 'theme=%22%3E%3Cscript%3E' } });
        assert.equal(response.status, 200);
        assert.ok(!body.includes('"><script>'));
        assert.match(body, /<html[^>]*class="[^"]*\bdark\b/);
    });

    test('03 §2 cookie tab_flash inventato o scaduto: la pagina risponde senza messaggio', async () => {
        for (const value of ['inventato', '', '%00%00', 'a'.repeat(5000)]) {
            const { response } = await page('/songs', { headers: { cookie: `tab_flash=${value}` } });
            assert.equal(response.status, 200, value.slice(0, 10));
        }
    });

    test('03 §2 il messaggio di un\'altra pagina non si legge con un altro cookie', async () => {
        const saved = await server.request('/songs', formBody(formFields({ title: 'Messaggio' })));
        const location = saved.headers.get('location');
        const { body } = await page(location, { headers: { cookie: 'tab_flash=altro' } });
        assert.ok(!body.includes('Brano salvato.'));
        const mine = await page(location, { headers: { cookie: cookieFrom(saved) } });
        assert.ok(mine.body.includes('Brano salvato.'));
    });
});

describe('Richieste malformate (03 §2-§3)', () => {
    test('03 §3 POST /songs senza nessun campo: torna al form con gli errori, niente salvato', async () => {
        clear();
        const response = await server.request('/songs', formBody({}));
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), '/songs/create');
        assert.equal(allSongs().length, 0);
        const { body } = await page('/songs/create', { headers: { cookie: cookieFrom(response) } });
        for (const message of ['Il campo artista originale è obbligatorio.', 'Il campo titolo è obbligatorio.', 'Il campo tabulatura è obbligatorio.']) {
            assert.ok(body.includes(message), message);
        }
    });

    test('03 §3 un campo ripetuto: vale l\'ultimo', async () => {
        clear();
        const response = await server.request('/songs', formBody(formFields({ title: ['Primo', 'Ultimo'] })));
        assert.equal(response.status, 302);
        assert.equal(allSongs()[0].title, 'Ultimo');
    });

    test('03 §2 _method con un valore diverso da PUT e DELETE: nessun errore del server, niente cambiato', async () => {
        clear();
        const id = createSong(songData({ title: 'Intatto' }));
        for (const method of ['PATCH', 'GET', 'qualsiasi', '']) {
            const response = await server.request(`/songs/${id}`, formBody(formFields({ _method: method, title: 'Cambiato' })));
            assert.ok(response.status < 500, `${method}: ${response.status}`);
        }
        assert.equal(findSong(id).title, 'Intatto');
    });

    test('03 §2 id enorme, negativo o con caratteri strani: "Pagina non trovata" (404)', async () => {
        for (const id of ['99999999999999999999999', '-1', '1.5', '1e3', '%27%20OR%201=1']) {
            assert.equal((await server.request(`/songs/${id}`)).status, 404, id);
        }
    });

    test('03 §2 un form oltre i 20 MB è rifiutato (4xx o pagina di errore) e il server resta acceso', async (t) => {
        clear();
        const errors = expectErrors(t);
        const response = await server.request('/songs', formBody(formFields({ tab: 'x'.repeat(21 * 1024 * 1024) })));
        assert.ok(response.status >= 400, String(response.status));
        await response.arrayBuffer();
        assert.deepEqual(errors.map((error) => error?.type), ['entity.too.large'], 'nel registro: "request entity too large"');
        assert.equal(allSongs().length, 0);
        assert.equal((await server.request('/songs')).status, 200);
    });

    test('06 §2 ripristino oltre i 500 MB: 413 con un messaggio JSON', async (t) => {
        const errors = expectErrors(t);
        // Si invia davvero un file di 501 MB (come farebbe il browser): il server lo scarta mentre arriva,
        // senza tenerlo in memoria, e alla fine risponde 413. In locale ci vuole meno di un secondo.
        const size = 501 * 1024 * 1024;
        const chunk = Buffer.alloc(1024 * 1024);
        const { status, body } = await new Promise((resolve, reject) => {
            const request = http.request(new URL('/backup/restore', server.base), {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
            }, (response) => {
                let data = '';
                response.on('data', (part) => { data += part; });
                response.on('end', () => resolve({ status: response.statusCode, body: data }));
            });
            request.on('error', reject);
            let sent = 0;
            const pump = () => {
                while (sent < size) {
                    sent += chunk.length;
                    if (!request.write(chunk)) return request.once('drain', pump);
                }
                request.end();
            };
            pump();
        });
        assert.equal(status, 413);
        assert.equal(typeof JSON.parse(body).error, 'string');
        assert.deepEqual(errors.map((error) => error?.type), ['entity.too.large'], 'nel registro: "request entity too large"');
    });
});

describe('Errore imprevisto (03 §2: pagina "Si è verificato un errore", registro, server acceso)', () => {
    test('03 §2 .pdf senza Microsoft Edge: pagina "Si è verificato un errore" (500), una riga nel registro, il server resta acceso', async (t) => {
        clear();
        const id = createSong(songData());
        const errors = expectErrors(t);
        const saved = { x86: process.env['ProgramFiles(x86)'], programFiles: process.env.ProgramFiles };
        process.env['ProgramFiles(x86)'] = path.join('Z:', 'non-esiste');
        process.env.ProgramFiles = path.join('Z:', 'non-esiste');
        const before = logSize();
        try {
            const { response, body } = await page(`/songs/${id}/pdf`);
            assert.equal(response.status, 500);
            assert.ok(body.includes('Si è verificato un errore'));
        } finally {
            if (saved.x86 === undefined) delete process.env['ProgramFiles(x86)']; else process.env['ProgramFiles(x86)'] = saved.x86;
            if (saved.programFiles === undefined) delete process.env.ProgramFiles; else process.env.ProgramFiles = saved.programFiles;
        }
        assert.ok(logSize() > before, 'una riga nel registro storage/logs/tab-manager.log');
        assert.equal(errors.length, 1, 'un solo errore');
        assert.match(String(errors[0]?.message), /Microsoft Edge non trovato/);
        assert.equal((await server.request('/songs')).status, 200, 'il server risponde ancora');
    });

    test('06 §1 .pdf: un errore non blocca i PDF successivi; due richieste insieme aspettano il loro turno (solo Windows)', { skip: process.platform !== 'win32' && 'serve Microsoft Edge (Windows)' }, async () => {
        clear();
        const id = createSong(songData());
        const [one, two] = await Promise.all([server.request(`/songs/${id}/pdf`), server.request(`/songs/${id}/pdf`)]);
        assert.equal(one.status, 200);
        assert.equal(two.status, 200);
    });

    test('03 §2 /backup/restore con un errore imprevisto: JSON { error } con codice 500, non una pagina', async () => {
        // Corpo che non è un Buffer: il server lo riceve solo se il tipo non è octet-stream; qui si prova
        // il tipo sbagliato, che non deve far cadere il server.
        const response = await server.request('/backup/restore', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } });
        assert.ok([400, 413, 415, 422, 500].includes(response.status), String(response.status));
        assert.match(response.headers.get('content-type') ?? '', /json/);
        assert.equal((await server.request('/songs')).status, 200);
    });
});

