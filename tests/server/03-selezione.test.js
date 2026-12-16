/*
| Brani selezionati con le spunte della Libreria: rotte /selection/… e funzioni dell'archivio.
| Specifiche: docs/03-server-e-dati.md §1 (findSongs, deleteSongs, songIds) e §2 (rotte),
| docs/04-pagine.md §2 (Libreria: spunte e barra della selezione), docs/06-export-e-backup.md §1
| (un solo .pdf, ZIP di .docx).
| Il server di prova usa un archivio temporaneo (vedi helpers.js) e non chiama GitHub.
*/

import { app, startServer, formBody, songData, cookieFrom, doc, p } from './helpers.js';
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
const { createSong, findSong, findSongs, deleteSongs, songIds } = await app('server/songs.js');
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
const filename = (response) => decodeURIComponent(response.headers.get('content-disposition') ?? '');

// Tre brani; il foglio dice di chi è.
const song = (artist, title) => songData({ artist, title, tab: doc(p(`Foglio di ${artist}`)) });
let ids;
beforeEach(() => {
    clear();
    ids = { a: createSong(song('Beta', 'Uno')), b: createSong(song('Alfa', 'Due')), c: createSong(song('Gamma', 'Tre')) };
});

describe('03 §1 Brani selezionati (server/songs.js)', () => {
    test('03 §1 findSongs(): i brani nell\'ordine di selezione (l\'ordine degli id)', () => {
        assert.deepEqual(findSongs([ids.c, ids.a, ids.b]).map((item) => item.artist), ['Gamma', 'Beta', 'Alfa']);
        assert.deepEqual(findSongs([String(ids.b), String(ids.c)]).map((item) => item.artist), ['Alfa', 'Gamma']);
    });

    test('03 §1 findSongs(): id doppi, non numerici o che non esistono si ignorano; nessun id valido = nessun brano', () => {
        assert.deepEqual(findSongs([String(ids.a), 'x', String(ids.a), '999999', '-1', '1.5']).map((item) => item.id), [ids.a]);
        assert.deepEqual(findSongs([]), []);
        assert.deepEqual(findSongs(['', 'abc']), []);
    });

    test('03 §1 deleteSongs(): elimina tutti i brani scelti e dice quanti; gli altri restano', () => {
        assert.equal(deleteSongs([String(ids.a), String(ids.c), '999999', 'x']), 2);
        assert.equal(findSong(ids.a), null);
        assert.equal(findSong(ids.c), null);
        assert.ok(findSong(ids.b));
        assert.equal(deleteSongs([]), 0);
    });

    test('03 §1 songIds(): gli id di tutti i brani', () => {
        assert.deepEqual(songIds(), [ids.a, ids.b, ids.c].sort((x, y) => x - y));
    });
});

describe('04 §2 Libreria: spunte e barra della selezione', () => {
    test('04 §2 una spunta per riga (con "Artista - Titolo"), la spunta "Seleziona tutti" e la barra nascosta', async () => {
        const { body } = await page('/songs');
        assert.ok(body.includes(`data-select-song="${ids.a}" data-song-name="Beta - Uno"`));
        assert.ok(body.includes(`data-select-song="${ids.b}"`));
        assert.ok(body.includes('data-select-all'));
        assert.match(body, /<div id="selection-bar" hidden/);
        assert.match(body, /<script type="module" src="[^"]*library[^"]*\.js"/, 'lo script della selezione');
    });

    test('04 §2 "Artista - Titolo" nella spunta è protetto: caratteri speciali come testo, non HTML', async () => {
        const id = createSong(song('Tom "&" Jerry', '<img src=x onerror=alert(1)>'));
        const { body } = await page('/songs');
        assert.ok(body.includes(`data-select-song="${id}" data-song-name="Tom &quot;&amp;&quot; Jerry - &lt;img src=x onerror=alert(1)&gt;"`));
        assert.ok(!body.includes('<img src=x'));
    });

    test('04 §2 la barra conosce gli id di tutti i brani, anche di quelli che la ricerca nasconde', async () => {
        const { body } = await page('/songs?q=gamma');
        const allIds = body.match(/data-all-ids="([^"]*)"/)[1].split(',').map(Number);
        assert.deepEqual(allIds, [ids.a, ids.b, ids.c].sort((x, y) => x - y));
        assert.ok(!body.includes(`data-select-song="${ids.a}"`), 'la riga di un brano nascosto non c\'è');
    });

    test('04 §2 le icone delle righe e "Azioni" si possono nascondere con due o più brani (data-row-actions)', async () => {
        const { body } = await page('/songs');
        assert.equal(body.match(/data-row-actions/g).length, 1 + 3, 'intestazione + una cella per riga');
    });

    test('04 §2 archivio vuoto: niente barra della selezione', async () => {
        clear();
        const { body } = await page('/songs');
        assert.ok(!body.includes('id="selection-bar"'));
    });
});

describe('03 §2 Rotte dei brani selezionati', () => {
    test('03 §2 GET /selection/print: una sola pagina di stampa con un foglio per brano, nell\'ordine di selezione', async () => {
        const { response, body } = await page(`/selection/print?ids=${ids.c},${ids.a},${ids.b}`);
        assert.equal(response.status, 200);
        assert.equal(body.match(/class="tab-sheet tab-print"/g).length, 3);
        assert.match(body, /<title>Tab Manager brani \d{4}-\d{2}-\d{2} \d{2}-\d{2}<\/title>/);
        const order = ['Gamma', 'Beta', 'Alfa'].map((artist) => body.indexOf(`Foglio di ${artist}`));
        assert.ok(order.every((position) => position > 0), 'ogni foglio è nella pagina');
        assert.deepEqual([...order].sort((x, y) => x - y), order);
    });

    test('03 §2 GET /selection/print con un solo brano: titolo "Artista - Titolo", come la stampa del brano', async () => {
        const { body } = await page(`/selection/print?ids=${ids.a}`);
        assert.match(body, /<title>Beta - Uno<\/title>/);
        assert.equal(body.match(/class="tab-sheet tab-print"/g).length, 1);
    });

    test('03 §2 GET /selection/docx: ZIP "Tab Manager brani AAAA-MM-GG HH-MM.zip" con un .docx per brano', async () => {
        const response = await server.request(`/selection/docx?ids=${ids.a},${ids.c}`);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), 'application/zip');
        assert.match(filename(response), /^attachment.*Tab Manager brani \d{4}-\d{2}-\d{2} \d{2}-\d{2}\.zip/);
        const files = Object.keys(unzipSync(new Uint8Array(await response.arrayBuffer())));
        assert.deepEqual(files.sort(), ['Beta - Uno.docx', 'Gamma - Tre.docx']);
    });

    test('06 §1 ZIP dei brani selezionati: due brani con lo stesso nome diventano "… (2).docx"', async () => {
        const twin = createSong(song('beta', 'uno'));
        const response = await server.request(`/selection/docx?ids=${ids.a},${twin}`);
        const files = Object.keys(unzipSync(new Uint8Array(await response.arrayBuffer())));
        assert.equal(files.length, 2);
        assert.ok(files.some((file) => / \(2\)\.docx$/.test(file)), files.join(', '));
    });

    test('03 §2 GET /selection/docx con un solo brano: il suo .docx, con il suo nome', async () => {
        const response = await server.request(`/selection/docx?ids=${ids.c}`);
        assert.equal(response.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        assert.ok(filename(response).includes('Gamma - Tre.docx'));
    });

    test('03 §2 GET /selection/pdf: un solo .pdf "Tab Manager brani AAAA-MM-GG HH-MM.pdf" (solo su Windows, serve Edge)', { skip: process.platform !== 'win32' && 'serve Microsoft Edge (Windows)' }, async () => {
        const response = await server.request(`/selection/pdf?ids=${ids.a},${ids.b}`);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), 'application/pdf');
        assert.match(filename(response), /Tab Manager brani \d{4}-\d{2}-\d{2} \d{2}-\d{2}\.pdf/);
        assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    });

    test('03 §2 /selection/… senza brani validi: "Pagina non trovata" (404)', async () => {
        for (const url of ['/selection/print', '/selection/docx?ids=', '/selection/pdf?ids=999999', '/selection/print?ids=abc']) {
            const { response, body } = await page(url);
            assert.equal(response.status, 404, url);
            assert.ok(body.includes('Pagina non trovata'), url);
        }
    });

    test('03 §2 DELETE /selection: elimina i brani, "2 brani eliminati." e torna alla Libreria com\'era (ricerca e ordinamento)', async () => {
        const response = await server.request('/selection', formBody({
            _method: 'DELETE', ids: `${ids.a},${ids.c}`, back: '/songs?q=a&sort=-artist',
        }));
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), '/songs?q=a&sort=-artist');
        assert.equal(findSong(ids.a), null);
        assert.equal(findSong(ids.c), null);
        assert.ok(findSong(ids.b));
        const { body } = await page('/songs', { headers: { cookie: cookieFrom(response) } });
        assert.ok(body.includes('2 brani eliminati.'));
    });

    test('03 §2 DELETE /selection: un indirizzo di ritorno che non è la Libreria non si segue (si va a /songs)', async () => {
        for (const back of ['https://esempio.invalid/', '//esempio.invalid', '/songs/3/edit', '/backup', '']) {
            const response = await server.request('/selection', formBody({ _method: 'DELETE', ids: '999999', back }));
            assert.equal(response.headers.get('location'), '/songs', back);
        }
    });

    test('03 §2 DELETE /selection con un solo brano: "Brano eliminato."', async () => {
        const response = await server.request('/selection', formBody({ _method: 'DELETE', ids: String(ids.b) }));
        const { body } = await page('/songs', { headers: { cookie: cookieFrom(response) } });
        assert.ok(body.includes('Brano eliminato.'));
    });

    test('03 §2 DELETE /selection senza brani validi: niente eliminato, nessun messaggio', async () => {
        const response = await server.request('/selection', formBody({ _method: 'DELETE', ids: '999999,x' }));
        assert.equal(response.status, 302);
        assert.equal(cookieFrom(response), '');
        assert.equal(songIds().length, 3);
    });

    test('03 §2 DELETE /selection da un\'altra origine: rifiutato (403), niente eliminato', async () => {
        const request = formBody({ _method: 'DELETE', ids: `${ids.a},${ids.b},${ids.c}` });
        request.headers.Origin = 'http://esempio.invalid';
        const response = await server.request('/selection', request);
        assert.equal(response.status, 403);
        assert.equal(songIds().length, 3);
    });
});
