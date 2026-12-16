/*
| Specifiche: docs/02-installazione-e-aggiornamenti.md, §4 "Aggiornamento automatico" (server/update-checker.js)
| e docs/03-server-e-dati.md, §2 "Il server e le rotte" (rotte /updates/...).
| GitHub è simulato: fetch viene sostituito durante i test, nessuna chiamata a Internet.
| I file di stato (release-notes.json, update-request.txt, windows/version.txt) sono quelli della copia dell'app
| dei test (vedi helpers.js): la cartella del progetto non viene toccata. La copia è come un'installazione;
| il computer di sviluppo si simula creando la cartella .git nella copia.
*/

import { app, appFile, startServer, statePath, versionPath } from './helpers.js';
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const {
    RELEASES_TTL, RETRY_AFTER, CHECKING_FOR, REPOSITORY, status, background, check, requestInstall,
} = await app('server/update-checker.js');
const { isDevelopment } = await app('server/app-version.js');

const releasesFile = statePath('release-notes.json');
const requestFile = statePath('update-request.txt');
const realFetch = globalThis.fetch;

// Release come le restituisce GitHub.
const release = (tag, published, extra = {}) => ({ tag_name: tag, published_at: published, draft: false, prerelease: false, body: `Note di ${tag}`, ...extra });
const GITHUB_LIST = [
    release('v1.0.5', '2026-12-01T10:00:00Z'),
    release('v1.1.0', '2026-12-10T10:00:00Z'),
    release('v1.0.9', '2026-12-12T10:00:00Z'),
    release('v2.0.0', '2026-12-14T10:00:00Z', { draft: true }),
    release('v1.9.0', '2026-12-13T10:00:00Z', { prerelease: true }),
    release('v1.2-beta', '2026-12-13T11:00:00Z'),
    release('latest', '2026-12-13T12:00:00Z'),
];

// GitHub simulato: risponde con l'elenco, con un errore o non risponde; conta le chiamate.
let calls = [];
function github(mode = 'ok', list = GITHUB_LIST) {
    calls = [];
    globalThis.fetch = (url, options = {}) => {
        if (!String(url).startsWith('https://api.github.com/')) return realFetch(url, options); // il server di prova
        calls.push({ url: String(url), options });
        if (mode === 'down') return Promise.reject(new TypeError('fetch failed'));
        if (mode === 'error') return Promise.resolve(new Response('{}', { status: 500 }));
        if (mode === 'hang') {
            return new Promise((resolve, reject) => {
                options.signal?.addEventListener('abort', () => reject(options.signal.reason));
            });
        }
        return Promise.resolve(Response.json(list));
    };
}
const now = () => Math.floor(Date.now() / 1000);
const writeReleases = (data) => writeFileSync(releasesFile, JSON.stringify(data));
const readReleases = () => JSON.parse(readFileSync(releasesFile, 'utf8'));
const cached = (extra = {}) => ({ fetched_at: now(), releases: [{ tag: 'v1.0.5', version: '1.0.5', date: '2026-12-01T10:00:00Z', notes: 'Vecchie note' }], ...extra });

after(() => {
    globalThis.fetch = realFetch;
});
const gitFolder = appFile('.git');
const developmentMachine = (on) => (on ? mkdirSync(gitFolder, { recursive: true }) : rmSync(gitFolder, { recursive: true, force: true }));
beforeEach(() => {
    rmSync(releasesFile, { force: true });
    rmSync(requestFile, { force: true });
    rmSync(versionPath, { force: true });
    developmentMachine(false);
    github('ok');
});

describe('02 §4 Aggiornamento automatico: l\'elenco delle Release', () => {
    test('02 §4 una sola chiamata a /repos/<repository>/releases?per_page=100 con User-Agent, Accept e un limite di tempo', async () => {
        await check();
        assert.equal(calls.length, 1);
        assert.equal(calls[0].url, `https://api.github.com/repos/${REPOSITORY}/releases?per_page=100`);
        assert.equal(REPOSITORY, 'lorenzo-rosselli/tab-manager');
        const headers = new Headers(calls[0].options.headers);
        assert.ok(headers.get('user-agent'));
        assert.ok(headers.get('accept'));
        assert.ok(calls[0].options.signal instanceof AbortSignal, 'limite di tempo (AbortSignal.timeout)');
    });

    test('02 §4 solo Release pubblicate (né bozze né pre-release) con tag di numeri e punti, dalla più recente per data', async () => {
        await check();
        const saved = readReleases();
        assert.deepEqual(saved.releases.map((item) => item.tag), ['v1.0.9', 'v1.1.0', 'v1.0.5']);
        assert.ok(Math.abs(saved.fetched_at - now()) <= 2, 'fetched_at in secondi (Unix)');
    });

    test('02 §4 l\'ultima versione è la prima dell\'elenco per data, non la più alta', async () => {
        const result = await check();
        assert.equal(result.latest, '1.0.9');
        assert.equal(result.tag, 'v1.0.9');
    });

    test('02 §4 c\'è un aggiornamento se l\'ultima versione è diversa da version.txt, anche senza version.txt', async () => {
        assert.equal((await check()).available, true, 'senza version.txt');
        writeFileSync(versionPath, 'v1.0.9');
        const same = await check();
        assert.equal(same.current, '1.0.9');
        assert.equal(same.available, false);
        writeFileSync(versionPath, 'v1.0.5');
        assert.equal((await check()).available, true);
    });

    test('02 §4 check() dice se è il computer di sviluppo (cartella con .git)', async () => {
        assert.equal((await check()).development, false);
        developmentMachine(true);
        assert.equal((await check()).development, true);
    });

    test('02 §4 check() riscarica sempre l\'elenco; se GitHub non risponde dà errore', async () => {
        writeReleases(cached());
        await check();
        assert.equal(calls.length, 1, 'anche con un elenco appena salvato');
        github('down');
        await assert.rejects(check());
        github('error');
        await assert.rejects(check());
    });
});

describe('02 §4 Pulsante "Aggiornamento disponibile": controllo in background', () => {
    test('02 §4 status() legge solo il file (nessuna chiamata a GitHub): pulsante se l\'ultima versione è diversa da quella installata', () => {
        writeReleases(cached());
        assert.equal(status().show, true, 'senza version.txt');
        writeFileSync(versionPath, 'v1.0.5');
        const same = status();
        assert.equal(same.show, false, 'versione installata = ultima');
        assert.equal(same.version, '1.0.5');
        writeFileSync(versionPath, 'v1.0.4');
        assert.equal(status().show, true);
        assert.equal(calls.length, 0);
    });

    test('02 §4 sul computer di sviluppo (cartella con .git) il pulsante c\'è sempre', () => {
        writeReleases(cached());
        writeFileSync(versionPath, 'v1.0.5');
        developmentMachine(true);
        assert.equal(isDevelopment(), true);
        assert.equal(status().show, true);
    });

    test(`02 elenco con meno di ${RELEASES_TTL} secondi: background() non chiama GitHub`, async () => {
        assert.equal(RELEASES_TTL, 180);
        writeReleases(cached({ fetched_at: now() - 60 }));
        const result = await background();
        assert.equal(calls.length, 0);
        assert.ok(result.refreshIn > 0 && result.refreshIn <= 120);
    });

    test('02 §4 elenco scaduto o assente: background() lo riscarica e risponde con show, version e refreshIn', async () => {
        const result = await background();
        assert.equal(calls.length, 1);
        assert.equal(result.version, '1.0.9');
        assert.equal(typeof result.show, 'boolean');
        assert.ok(result.refreshIn > 170);
        github('ok');
        writeReleases(cached({ fetched_at: now() - RELEASES_TTL - 5 }));
        await background();
        assert.equal(calls.length, 1, 'elenco scaduto: una chiamata');
    });

    test(`02 se GitHub non risponde: failed_at, nessun errore, e nuovo tentativo solo dopo ${RETRY_AFTER} secondi`, async () => {
        assert.equal(RETRY_AFTER, 900);
        writeReleases(cached({ fetched_at: now() - 1000 }));
        github('down');
        const result = await background();
        assert.equal(result.version, '1.0.5', 'il pulsante resta com\'era');
        const saved = readReleases();
        assert.ok(Math.abs(saved.failed_at - now()) <= 2);
        assert.equal(saved.checking_at, undefined);
        assert.equal(saved.releases.length, 1, 'l\'elenco di prima resta');

        github('ok');
        await background();
        assert.equal(calls.length, 0, 'prima di 15 minuti non riprova');
        writeReleases({ ...readReleases(), failed_at: now() - RETRY_AFTER - 5 });
        await background();
        assert.equal(calls.length, 1, 'dopo 15 minuti riprova');
        assert.equal(readReleases().failed_at, undefined, 'il download riuscito riscrive il file senza failed_at');
    });

    test(`02 una ricerca alla volta: con checking_at recente (meno di ${CHECKING_FOR} secondi) non ne parte una seconda`, async () => {
        assert.equal(CHECKING_FOR, 30);
        writeReleases(cached({ fetched_at: now() - 1000, checking_at: now() - 5 }));
        await background();
        assert.equal(calls.length, 0);
        writeReleases(cached({ fetched_at: now() - 1000, checking_at: now() - CHECKING_FOR - 5 }));
        await background();
        assert.equal(calls.length, 1, 'un segno vecchio non blocca più');
    });

    test('02 §4 durante la ricerca il file ha checking_at', async () => {
        let during = null;
        globalThis.fetch = (url, options) => {
            if (!String(url).startsWith('https://api.github.com/')) return realFetch(url, options);
            during = readReleases();
            return Promise.resolve(Response.json(GITHUB_LIST));
        };
        await background();
        assert.ok(during && Math.abs(during.checking_at - now()) <= 2);
        assert.equal(readReleases().checking_at, undefined);
    });

    test('02 §4 in background il limite di tempo verso GitHub è di 3 secondi', { timeout: 10_000 }, async () => {
        github('hang');
        // Nell'app il server acceso tiene sveglio Node; qui lo fa questo timer, finché si aspetta.
        const awake = setInterval(() => {}, 1000);
        const start = Date.now();
        const result = await background().finally(() => clearInterval(awake));
        const seconds = (Date.now() - start) / 1000;
        assert.ok(seconds >= 2.5 && seconds < 5, `${seconds} secondi`);
        assert.equal(typeof result.show, 'boolean', 'nessun errore');
        assert.ok(readReleases().failed_at);
    });
});

describe('02 §4 Richiesta di installazione', () => {
    test('02 §4 requestInstall() scrive il tag in update-request.txt; un tag che non è fatto di numeri e punti è rifiutato', () => {
        requestInstall('v1.2.3');
        assert.equal(readFileSync(requestFile, 'utf8'), 'v1.2.3');
        rmSync(requestFile);
        assert.throws(() => requestInstall('v1; Remove-Item C:\\'));
        assert.throws(() => requestInstall('latest'));
        assert.equal(existsSync(requestFile), false);
    });
});

describe('03 §2 Rotte degli aggiornamenti', () => {
    let server;
    before(async () => {
        server = await startServer();
    });
    after(() => server.close());

    test('03 §2 GET /updates/check: JSON con current, latest, tag, available, development; 502 se GitHub non risponde', async () => {
        const response = await server.request('/updates/check');
        assert.equal(response.status, 200);
        const data = await response.json();
        for (const key of ['current', 'latest', 'tag', 'available', 'development']) assert.ok(key in data, key);
        github('down');
        assert.equal((await server.request('/updates/check')).status, 502);
    });

    test('03 §2 POST /updates/install: rifiutato (403) sul computer di sviluppo, nessuna richiesta scritta', async () => {
        developmentMachine(true);
        const response = await server.request('/updates/install', { method: 'POST' });
        assert.equal(response.status, 403);
        assert.equal(existsSync(requestFile), false);
    });

    test('03 §2 POST /updates/install: con un aggiornamento scrive l\'ultimo tag in update-request.txt e risponde con la versione', async () => {
        writeFileSync(versionPath, 'v1.0.5');
        const response = await server.request('/updates/install', { method: 'POST' });
        assert.equal(response.status, 200);
        assert.ok(JSON.stringify(await response.json()).includes('1.0.9'));
        assert.equal(readFileSync(requestFile, 'utf8'), 'v1.0.9', 'il tag lo sceglie il server, non il browser');
    });

    test('03 §2 POST /updates/install: niente da installare (409) se la versione installata è l\'ultima', async () => {
        writeFileSync(versionPath, 'v1.0.9');
        const response = await server.request('/updates/install', { method: 'POST' });
        assert.equal(response.status, 409);
        assert.equal(existsSync(requestFile), false);
    });

    test('03 §2 POST /updates/install da un\'altra origine: rifiutato', async () => {
        const response = await server.request('/updates/install', { method: 'POST', headers: { Origin: 'http://sito-esterno.example' } });
        assert.equal(response.status, 403);
        assert.equal(existsSync(requestFile), false);
    });

    test('03 §2 GET /updates/refresh: sempre JSON con show, version, refreshIn, anche se GitHub non risponde', async () => {
        github('down');
        const response = await server.request('/updates/refresh');
        assert.equal(response.status, 200);
        const data = await response.json();
        for (const key of ['show', 'version', 'refreshIn']) assert.ok(key in data, key);
    });

    test('03 §2 GET /updates/notes: elenco con version, date gg/mm/aaaa, note in HTML e installed', async () => {
        writeFileSync(versionPath, 'v1.1.0');
        const data = await (await server.request('/updates/notes')).json();
        assert.equal(data.offline, false);
        assert.deepEqual(data.releases.map((item) => item.version), ['1.0.9', '1.1.0', '1.0.5']);
        assert.match(data.releases[0].date, /^\d{2}\/\d{2}\/\d{4}$/);
        assert.match(data.releases[0].notes, /<p>Note di v1\.0\.9<\/p>/);
        assert.deepEqual(data.releases.map((item) => item.installed), [false, true, false]);
    });

    test('03 §2 /updates/notes usa l\'elenco salvato se ha meno di 3 minuti; senza Internet usa l\'ultimo, offline', async () => {
        writeReleases(cached());
        await server.request('/updates/notes');
        assert.equal(calls.length, 0);
        writeReleases(cached({ fetched_at: now() - 1000 }));
        github('down');
        const data = await (await server.request('/updates/notes')).json();
        assert.equal(data.offline, true);
        assert.equal(data.releases[0].version, '1.0.5');
    });

    test('03 §2 /updates/notes: 502 se GitHub non risponde e non c\'è nessuna copia salvata', async () => {
        github('down');
        const response = await server.request('/updates/notes');
        assert.equal(response.status, 502);
    });

    test('04 §2 note delle Release convertite in HTML sicuro (niente HTML scritto a mano, niente link javascript:)', async () => {
        github('ok', [release('v3.0.0', '2026-12-20T10:00:00Z', { body: '<script>alert(1)</script>\n\n[clic](javascript:alert(1)) **grassetto**' })]);
        const data = await (await server.request('/updates/notes')).json();
        const notes = data.releases[0].notes;
        assert.ok(!notes.includes('<script'));
        assert.doesNotMatch(notes, /<a [^>]*href="javascript:/i, 'il link pericoloso non viene creato (resta testo)');
        assert.ok(notes.includes('<strong>grassetto</strong>'));
    });
});
