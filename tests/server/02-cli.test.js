/*
| Specifiche: docs/02-installazione-e-aggiornamenti.md, §3 "Installazione", §4 "Aggiornamento automatico",
| §5 "Disinstallazione" e §6 "Parti comuni degli script": i comandi di server/cli.js che gli script di Windows
| usano per le parti che non dipendono da Windows (percorso dell'archivio nel .env, note della Release).
| GitHub è simulato: fetch viene sostituito durante i test, nessuna chiamata a Internet.
| I file (.env, update-notes.json) sono quelli della copia dell'app dei test o di una cartella temporanea
| (vedi helpers.js): la cartella del progetto non viene toccata.
*/

import { app, appFile, statePath, tempDir } from './helpers.js';
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

const { readEnvValue, setDatabasePath } = await app('server/env-file.js');
const { saveUpdateNotes, REPOSITORY } = await app('server/update-checker.js');
const { pullNotes } = await app('server/update-notes.js');

// Esegue node server/cli.js (della copia dell'app) e restituisce codice di uscita e testo scritto.
function cli(...args) {
    const result = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', appFile('server', 'cli.js'), ...args], {
        encoding: 'utf8',
        env: process.env,
    });
    return { code: result.status, out: result.stdout.trim(), err: result.stderr.trim() };
}

let counter = 0;
const envFile = () => {
    const folder = path.join(tempDir, `env-${++counter}`);
    mkdirSync(folder, { recursive: true });
    return path.join(folder, '.env');
};
const slash = (value) => value.replaceAll('\\', '/');

describe('02 §3 Installazione: percorso dell\'archivio nel .env (set-database)', () => {
    test('02 §3 senza .env: il file si crea con DB_DATABASE tra apici e barre "/"', () => {
        const file = envFile();
        const target = path.join(tempDir, 'Documenti', 'Tab Manager', 'database.sqlite');
        assert.equal(setDatabasePath(file, target), true);
        const content = readFileSync(file, 'utf8');
        assert.equal(content.trim(), `DB_DATABASE='${slash(path.resolve(target))}'`);
        assert.equal(parseEnv(content).DB_DATABASE, slash(path.resolve(target)), 'Node legge il valore senza apici');
    });

    test('02 §3 le righe DB_DATABASE vecchie (anche commentate) si tolgono, le altre restano; la nuova va in fondo', () => {
        const file = envFile();
        writeFileSync(file, '# commento\nDB_DATABASE=vecchio.sqlite\nPORT=9000\n# DB_DATABASE=commentato.sqlite\n');
        const target = path.join(tempDir, 'nuovo.sqlite');
        setDatabasePath(file, target);
        const lines = readFileSync(file, 'utf8').trim().split('\n');
        assert.deepEqual(lines, ['# commento', 'PORT=9000', `DB_DATABASE='${slash(path.resolve(target))}'`]);
    });

    test('02 §3 se DB_DATABASE indica già quel file (anche relativo o con le barre "\\\\") il .env non cambia', () => {
        const file = envFile();
        const target = path.join(path.dirname(file), 'dati', 'database.sqlite');
        const original = '# mio commento\r\nDB_DATABASE="dati/database.sqlite"\r\n';
        writeFileSync(file, original);
        assert.equal(setDatabasePath(file, target), false);
        assert.equal(readFileSync(file, 'utf8'), original);
    });

    test('02 §3 un percorso con un apice va tra virgolette doppie; gli a capo del file restano quelli che erano', () => {
        const file = envFile();
        writeFileSync(file, 'PORT=9000\r\n');
        const target = path.join(tempDir, "D'Amico", 'database.sqlite');
        setDatabasePath(file, target);
        const content = readFileSync(file, 'utf8');
        assert.ok(content.includes(`DB_DATABASE="${slash(path.resolve(target))}"\r\n`), content);
        assert.equal(parseEnv(content).DB_DATABASE, slash(path.resolve(target)));
        assert.equal(readEnvValue(file, 'DB_DATABASE'), slash(path.resolve(target)));
    });

    test('02 §3 node server/cli.js set-database <percorso> scrive il .env dell\'app; senza percorso esce con 1', () => {
        const file = appFile('.env');
        rmSync(file, { force: true });
        try {
            const target = path.join(tempDir, 'Documenti', 'database.sqlite');
            const result = cli('set-database', target);
            assert.equal(result.code, 0, result.err);
            assert.equal(readEnvValue(file, 'DB_DATABASE'), slash(path.resolve(target)));
            assert.equal(cli('set-database', target).out, 'Percorso dell\'archivio già impostato.');
            assert.equal(cli('set-database').code, 1);
        } finally {
            rmSync(file, { force: true });
        }
    });
});

describe('02 §5 Disinstallazione: percorso dell\'archivio (database-path)', () => {
    test('02 §5 node server/cli.js database-path scrive il percorso dell\'archivio che l\'app usa', () => {
        const result = cli('database-path');
        assert.equal(result.code, 0, result.err);
        assert.equal(result.out, path.resolve(process.env.DB_DATABASE));
    });

    test('02 §6 un comando sconosciuto esce con il codice 1 ed elenca i comandi', () => {
        const result = cli('sconosciuto');
        assert.equal(result.code, 1);
        assert.match(result.out, /database-path/);
    });
});

describe('02 §4 Aggiornamento automatico: note della Release installata (save-update-notes)', () => {
    const realFetch = globalThis.fetch;
    const notesFile = statePath('update-notes.json');
    let calls = [];
    function github(mode) {
        calls = [];
        globalThis.fetch = (url, options = {}) => {
            calls.push({ url: String(url), options });
            if (mode === 'down') return Promise.reject(new TypeError('fetch failed'));
            if (mode === 'error') return Promise.resolve(new Response('{}', { status: 404 }));
            return Promise.resolve(new Response(JSON.stringify({ tag_name: 'v1.2.0', body: '### Novità\n- **Prova**' }), { status: 200 }));
        };
    }
    afterEach(() => {
        globalThis.fetch = realFetch;
        rmSync(notesFile, { force: true });
    });

    test('02 §4 scarica le note della Release del tag e le scrive con il tag in update-notes.json', async () => {
        github('ok');
        assert.equal(await saveUpdateNotes('v1.2.0'), true);
        assert.equal(calls.length, 1);
        assert.equal(calls[0].url, `https://api.github.com/repos/${REPOSITORY}/releases/tags/v1.2.0`);
        assert.ok(calls[0].options.signal, 'con un limite di tempo');
        assert.deepEqual(JSON.parse(readFileSync(notesFile, 'utf8')), { version: 'v1.2.0', notes: '### Novità\n- **Prova**' });
        const pulled = pullNotes();
        assert.equal(pulled.version, '1.2.0');
        assert.match(pulled.notes, /<strong>Prova<\/strong>/);
    });

    test('02 §4 se GitHub non risponde (o risponde con un errore) il file si scrive lo stesso, con le note vuote', async () => {
        for (const mode of ['down', 'error']) {
            github(mode);
            assert.equal(await saveUpdateNotes('v1.2.0'), false);
            assert.deepEqual(JSON.parse(readFileSync(notesFile, 'utf8')), { version: 'v1.2.0', notes: '' });
        }
    });

    test('02 §4 un tag che non è fatto di numeri e punti viene rifiutato e il file non si scrive', async () => {
        github('ok');
        await assert.rejects(saveUpdateNotes('v1.2; rm'), /Tag non valido/);
        assert.equal(calls.length, 0);
        assert.equal(existsSync(notesFile), false);
    });
});
