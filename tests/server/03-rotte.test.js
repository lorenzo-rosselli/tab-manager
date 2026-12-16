/*
| Specifiche: docs/03-server-e-dati.md, §2 "Il server e le rotte" (tabella delle rotte, server/app.js,
| messaggi per la pagina successiva, Libreria e download).
| Il server di prova usa un archivio temporaneo (vedi helpers.js) e non chiama GitHub.
*/

import { app, startServer, formBody, formFields, cookieFrom, songData } from './helpers.js';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
const { createSong, findSong, allSongs } = await app('server/songs.js');
const { db } = await app('server/db.js');

let server;
before(async () => {
    server = await startServer();
});
after(() => server.close());

const page = async (url, options) => {
    const response = await server.request(url, options);
    return { response, body: await response.text() };
};
const clear = () => db().exec('DELETE FROM songs');

describe('03 §2 Rotte e pagine', () => {
    test('03 §2 GET / porta a /songs', async () => {
        const response = await server.request('/');
        assert.ok([301, 302].includes(response.status));
        assert.equal(response.headers.get('location'), '/songs');
    });

    test('03 §2 GET /songs e GET /songs/create rispondono con una pagina', async () => {
        for (const url of ['/songs', '/songs/create']) {
            const { response, body } = await page(url);
            assert.equal(response.status, 200, url);
            assert.match(response.headers.get('content-type'), /text\/html/);
            assert.match(body, /<html/i);
        }
    });

    test('03 §2 brano inesistente, id non numerico e indirizzo sconosciuto: "Pagina non trovata" (404) con "Torna alla Libreria"', async () => {
        for (const url of ['/songs/999999', '/songs/abc', '/songs/abc/edit', '/songs/999999/docx', '/songs/999999/stand', '/indirizzo-sconosciuto']) {
            const { response, body } = await page(url);
            assert.equal(response.status, 404, url);
            assert.ok(body.includes('Pagina non trovata'), url);
            assert.ok(body.includes('Torna alla Libreria'), url);
        }
    });

    test('03 §2 x-powered-by ed ETag spenti', async () => {
        const response = await server.request('/songs');
        assert.equal(response.headers.get('x-powered-by'), null);
        assert.equal(response.headers.get('etag'), null);
    });

    test('03 §2 GET /songs/:id/edit e GET /songs/:id rispondono per un brano esistente', async () => {
        clear();
        const id = createSong(songData());
        for (const url of [`/songs/${id}`, `/songs/${id}/edit`]) {
            const { response, body } = await page(url);
            assert.equal(response.status, 200, url);
            assert.ok(body.includes('Another One Bites the Dust'), url);
        }
    });
});

describe('03 §2 Salvataggio, eliminazione e messaggi per la pagina successiva', () => {
    test('03 §2 nuovo brano valido: redirect all\'anteprima con "Brano salvato.", mostrato una volta sola', async () => {
        clear();
        const response = await server.request('/songs', formBody(formFields({ title: 'Nuovo brano di prova' })));
        assert.equal(response.status, 302);
        const location = response.headers.get('location');
        assert.match(location, /^\/songs\/\d+$/);
        const id = Number(location.split('/').at(-1));
        assert.equal(findSong(id).title, 'Nuovo brano di prova');

        const cookie = cookieFrom(response);
        assert.match(response.headers.getSetCookie().join(';'), /tab_flash=[^;]+;.*HttpOnly/i);
        assert.match(response.headers.getSetCookie().join(';'), /SameSite=Lax/i);
        const first = await page(location, { headers: { cookie } });
        assert.ok(first.body.includes('Brano salvato.'));
        const second = await page(location, { headers: { cookie } });
        assert.ok(!second.body.includes('Brano salvato.'), 'il messaggio vale una volta sola');
    });

    test('03 §2 errore di validazione: torna al form con i campi inviati e gli errori', async () => {
        clear();
        const response = await server.request('/songs', formBody(formFields({ artist: '', title: 'Titolo da ricordare' })));
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), '/songs/create');
        assert.equal(allSongs().length, 0, 'niente salvato');
        const { body } = await page('/songs/create', { headers: { cookie: cookieFrom(response) } });
        assert.ok(body.includes('Il campo artista originale è obbligatorio.'));
        assert.ok(body.includes('Titolo da ricordare'));
    });

    test('03 §2 modifica (POST con _method = PUT): "Modifiche salvate."', async () => {
        clear();
        const id = createSong(songData());
        const response = await server.request(`/songs/${id}`, formBody(formFields({ _method: 'PUT', title: 'Titolo cambiato' })));
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), `/songs/${id}`);
        assert.equal(findSong(id).title, 'Titolo cambiato');
        const { body } = await page(`/songs/${id}`, { headers: { cookie: cookieFrom(response) } });
        assert.ok(body.includes('Modifiche salvate.'));
    });

    test('03 §2 modifica non valida: torna a /songs/:id/edit', async () => {
        clear();
        const id = createSong(songData());
        const response = await server.request(`/songs/${id}`, formBody(formFields({ _method: 'PUT', title: '' })));
        assert.equal(response.headers.get('location'), `/songs/${id}/edit`);
        assert.equal(findSong(id).title, 'Another One Bites the Dust');
    });

    test('03 §2 eliminazione (POST con _method = DELETE): torna all\'elenco con "Brano eliminato."', async () => {
        clear();
        const id = createSong(songData());
        const response = await server.request(`/songs/${id}`, formBody({ _method: 'DELETE' }));
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), '/songs');
        assert.equal(findSong(id), null);
        const { body } = await page('/songs', { headers: { cookie: cookieFrom(response) } });
        assert.ok(body.includes('Brano eliminato.'));
    });
});

describe('03 §2 Protezione dalle pagine esterne', () => {
    test('03 §2 POST da un\'altra origine (Origin diverso): "Richiesta non permessa" (403), niente salvato', async () => {
        clear();
        const options = formBody(formFields());
        options.headers.Origin = 'http://sito-esterno.example';
        const { response, body } = await page('/songs', options);
        assert.equal(response.status, 403);
        assert.ok(body.includes('Richiesta non permessa'));
        assert.equal(allSongs().length, 0);
    });

    test('03 §2 senza Origin, Sec-Fetch-Site cross-site è rifiutato; same-origin, none o assente sono accettati', async () => {
        clear();
        const send = (site) => {
            const options = formBody(formFields());
            if (site) options.headers['Sec-Fetch-Site'] = site;
            return server.request('/songs', options);
        };
        assert.equal((await send('cross-site')).status, 403);
        assert.equal((await send('same-site')).status, 403);
        for (const site of ['same-origin', 'none', null]) {
            assert.equal((await send(site)).status, 302, String(site));
        }
    });

    test('03 §2 POST con Origin uguale a http:// + Host è accettato', async () => {
        const options = formBody(formFields());
        options.headers.Origin = server.base;
        assert.equal((await server.request('/songs', options)).status, 302);
    });

    test('03 §2 eliminazione da un\'altra origine rifiutata', async () => {
        clear();
        const id = createSong(songData());
        const options = formBody({ _method: 'DELETE' });
        options.headers.Origin = 'http://sito-esterno.example';
        assert.equal((await server.request(`/songs/${id}`, options)).status, 403);
        assert.notEqual(findSong(id), null);
    });
});

describe('03 §2 Libreria: ricerca e ordinamento dall\'indirizzo', () => {
    before(() => {
        clear();
        createSong(songData({ artist: 'Zeta', title: 'Primo' }));
        createSong(songData({ artist: 'Alfa', title: 'Secondo' }));
    });

    test('03 §2 ?q= senza spazi all\'inizio e alla fine', async () => {
        const { body } = await page('/songs?q=%20%20zeta%20%20');
        assert.ok(body.includes('Primo'));
        assert.ok(!body.includes('Secondo'));
    });

    test('03 §2 ?sort=artist mette Alfa prima di Zeta; ?sort=-artist il contrario', async () => {
        const up = (await page('/songs?sort=artist')).body;
        assert.ok(up.indexOf('Secondo') < up.indexOf('Primo'));
        const down = (await page('/songs?sort=-artist')).body;
        assert.ok(down.indexOf('Primo') < down.indexOf('Secondo'));
    });

    test('03 §2 chiavi di ordinamento sconosciute ignorate (nessun errore)', async () => {
        const { response } = await page('/songs?sort=password,-zzz');
        assert.equal(response.status, 200);
    });
});

describe('03 §2 Download, stampa, backup e tema', () => {
    test('03 §2 GET /songs/:id/docx: tipo .docx e allegato con il nome del brano (anche accentato)', async () => {
        clear();
        const id = createSong(songData({ artist: 'Città', title: 'Perché' }));
        const response = await server.request(`/songs/${id}/docx`);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        const disposition = response.headers.get('content-disposition');
        assert.match(disposition, /^attachment/);
        assert.ok(decodeURIComponent(disposition).includes('Città - Perché.docx'));
    });

    test('03 §2 GET /songs/:id/print: la pagina di stampa con titolo "Artista - Titolo"', async () => {
        clear();
        const id = createSong(songData());
        const { response, body } = await page(`/songs/${id}/print`);
        assert.equal(response.status, 200);
        assert.match(body, /<title>Queen - Another One Bites the Dust<\/title>/);
        assert.ok(body.includes('tab-print'));
    });

    test('03 §2 GET /songs/:id/stand: la modalità leggio, una pagina a sé con il foglio e senza l\'intestazione dell\'app', async () => {
        clear();
        const id = createSong(songData());
        const { response, body } = await page(`/songs/${id}/stand`);
        assert.equal(response.status, 200);
        assert.match(body, /<title>Tab-Manager[^<]*<\/title>/, 'il titolo della finestra di tutte le pagine');
        assert.ok(body.includes('data-stand'));
        assert.ok(body.includes(`data-back="/songs/${id}"`));
        assert.ok(body.includes('data-paginate'));
        assert.ok(body.includes('G|-----5-----|'), 'il foglio');
        assert.ok(!body.includes('<header'), 'senza intestazione');
        assert.ok(body.includes('Esci dalla modalità leggio'));
    });

    test('03 §2 GET /backup: lo ZIP "Tab Manager backup AAAA-MM-GG HH-MM.zip" con i brani, il database e il LEGGIMI', async () => {
        clear();
        createSong(songData());
        const response = await server.request('/backup');
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), 'application/zip');
        assert.match(decodeURIComponent(response.headers.get('content-disposition')), /attachment.*Tab Manager backup \d{4}-\d{2}-\d{2} \d{2}-\d{2}\.zip/);
        const files = Object.keys(unzipSync(new Uint8Array(await response.arrayBuffer())));
        assert.deepEqual(files.sort(), ['Brani/Queen - Another One Bites the Dust.docx', 'LEGGIMI.txt', 'database.sqlite']);
    });

    test('03 §2 GET /theme/sync risponde 204', async () => {
        const response = await server.request('/theme/sync');
        assert.equal(response.status, 204);
    });

    test('03 §2 POST /backup/restore con un file non valido: JSON { error } e codice 422', async () => {
        const response = await server.request('/backup/restore', {
            method: 'POST', body: 'questo non è un backup', headers: { 'Content-Type': 'application/octet-stream' },
        });
        assert.equal(response.status, 422);
        assert.match(response.headers.get('content-type'), /json/);
        assert.equal(typeof (await response.json()).error, 'string');
    });

    test('03 §2 POST /backup/restore da un\'altra origine: rifiutato', async () => {
        const response = await server.request('/backup/restore', {
            method: 'POST', body: 'x', headers: { 'Content-Type': 'application/octet-stream', Origin: 'http://sito-esterno.example' },
        });
        assert.equal(response.status, 403);
    });

    test('03 §2 GET /songs/:id/pdf: tipo .pdf e allegato (solo su Windows, serve Edge)', { skip: process.platform !== 'win32' && 'serve Microsoft Edge (Windows)' }, async () => {
        clear();
        const id = createSong(songData());
        const response = await server.request(`/songs/${id}/pdf`);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), 'application/pdf');
        assert.match(response.headers.get('content-disposition'), /^attachment/);
        const bytes = new Uint8Array(await response.arrayBuffer());
        assert.equal(strFromU8(bytes.slice(0, 5)), '%PDF-');
    });
});
