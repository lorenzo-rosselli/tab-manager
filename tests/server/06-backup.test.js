/*
| Specifiche: docs/06-export-e-backup.md, §2 "Archivio dei brani e copie di sicurezza"
| (copie automatiche, server/cli.js, backup da scaricare).
*/

import { app, tempDir, songData, appFile } from './helpers.js';
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { unzipSync, strFromU8 } from 'fflate';
const { db, migrate } = await app('server/db.js');
const { createSong } = await app('server/songs.js');
const { KEEP, backupFolder, snapshot, zipName, backupZip } = await app('server/backup.js');

const cli = appFile('server', 'cli.js');
const runCli = (args, database) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', cli, ...args],
    { env: { ...process.env, DB_DATABASE: database }, encoding: 'utf8' });

before(() => migrate());
const clear = () => db().exec('DELETE FROM songs');

describe('06 §2 Copie automatiche', () => {
    test('06 §2 la cartella Backup è accanto al database', () => {
        assert.equal(backupFolder(), path.join(tempDir, 'Backup'));
    });

    test('06 §2 nome della copia: data, ora locali ed etichetta', () => {
        clear();
        createSong(songData());
        const pad = (n) => String(n).padStart(2, '0');
        const stamp = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
        const start = new Date();
        const file = snapshot("prima dell'aggiornamento");
        const end = new Date();
        const name = path.basename(file);
        assert.match(name, /^\d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2} prima dell'aggiornamento\.sqlite$/);
        // Data e ora locali del momento della copia (tra l'inizio e la fine: vale anche a mezzanotte).
        const taken = name.slice(0, 19);
        assert.ok(taken >= stamp(start) && taken <= stamp(end), `${taken} tra ${stamp(start)} e ${stamp(end)}`);
    });

    test('06 §2 la copia è un archivio completo e leggibile (VACUUM INTO)', () => {
        clear();
        createSong(songData({ title: 'Nella copia' }));
        const copy = new DatabaseSync(snapshot('manuale'), { readOnly: true });
        assert.equal(copy.prepare('SELECT title FROM songs').get().title, 'Nella copia');
        assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
        copy.close();
    });

    test(`06 §2 si tengono le ultime ${KEEP} copie; le più vecchie vengono cancellate`, () => {
        assert.equal(KEEP, 30);
        mkdirSync(backupFolder(), { recursive: true });
        for (let i = 0; i < 35; i++) {
            writeFileSync(path.join(backupFolder(), `2000-01-01 00-00-${String(i).padStart(2, '0')} manuale.sqlite`), '');
        }
        const newest = path.basename(snapshot('manuale'));
        const files = readdirSync(backupFolder()).filter((name) => name.endsWith('.sqlite')).sort();
        assert.equal(files.length, KEEP);
        assert.ok(files.includes(newest), 'la copia appena fatta resta');
        assert.ok(!files.includes('2000-01-01 00-00-00 manuale.sqlite'), 'la più vecchia è cancellata');
    });
});

describe('06 §2 Comandi per l\'archivio (server/cli.js)', () => {
    test('06 §2 migrate su un archivio che non c\'è lo crea vuoto (codice di uscita 0)', () => {
        const database = path.join(tempDir, 'cli', 'nuovo.sqlite');
        mkdirSync(path.dirname(database), { recursive: true });
        const result = runCli(['migrate'], database);
        assert.equal(result.status, 0, result.stderr);
        const created = new DatabaseSync(database, { readOnly: true });
        assert.equal(created.prepare('SELECT COUNT(*) AS n FROM songs').get().n, 0);
        created.close();
    });

    test('06 §2 backup --label=testo crea la copia con quell\'etichetta; senza opzioni "manuale"', () => {
        const database = path.join(tempDir, 'cli', 'nuovo.sqlite');
        assert.equal(runCli(['backup', '--label=prima della disinstallazione'], database).status, 0);
        assert.equal(runCli(['backup'], database).status, 0);
        const names = readdirSync(path.join(tempDir, 'cli', 'Backup'));
        assert.ok(names.some((name) => name.endsWith(' prima della disinstallazione.sqlite')), names.join(', '));
        assert.ok(names.some((name) => name.endsWith(' manuale.sqlite')), names.join(', '));
    });

    test('06 §2 backup senza database non fa niente', () => {
        const database = path.join(tempDir, 'vuota', 'database.sqlite');
        mkdirSync(path.dirname(database), { recursive: true });
        const result = runCli(['backup'], database);
        assert.equal(result.status, 0, result.stderr);
        assert.ok(!existsSync(path.join(tempDir, 'vuota', 'Backup')) || readdirSync(path.join(tempDir, 'vuota', 'Backup')).length === 0);
        assert.ok(!existsSync(database), 'il database non viene creato');
    });

    test('06 §2 un comando sconosciuto o un errore danno codice di uscita 1', () => {
        const database = path.join(tempDir, 'cli', 'nuovo.sqlite');
        assert.equal(runCli(['comando-che-non-esiste'], database).status, 1);
    });
});

describe('06 §2 Backup da scaricare', () => {
    test('06 §2 nome dello ZIP: "Tab Manager backup AAAA-MM-GG HH-MM.zip" (ora locale)', () => {
        assert.equal(zipName(new Date(2026, 10, 25, 17, 5, 12)), 'Tab Manager backup 2026-11-25 17-05.zip');
    });

    test('06 §2 lo ZIP contiene Brani/Artista - Titolo.docx (con " (2)" per i doppioni), database.sqlite e LEGGIMI.txt', async () => {
        clear();
        createSong(songData({ artist: 'Queen', title: 'Bites' }));
        createSong(songData({ artist: 'Queen', title: 'Bites' }));
        createSong(songData({ artist: 'Città', title: 'Perché' }));
        const zip = await backupZip();
        const files = unzipSync(zip instanceof Uint8Array ? zip : new Uint8Array(zip));
        const names = Object.keys(files);
        for (const expected of ['Brani/Queen - Bites.docx', 'Brani/Queen - Bites (2).docx', 'Brani/Città - Perché.docx', 'database.sqlite', 'LEGGIMI.txt']) {
            assert.ok(names.includes(expected), `manca ${expected} (ci sono: ${names.join(', ')})`);
        }
        assert.ok(strFromU8(files['LEGGIMI.txt']).includes('Ripristina backup'), 'il LEGGIMI spiega il ripristino');
        // database.sqlite è un archivio SQLite completo
        assert.equal(strFromU8(files['database.sqlite'].slice(0, 15)), 'SQLite format 3');
    });
});

