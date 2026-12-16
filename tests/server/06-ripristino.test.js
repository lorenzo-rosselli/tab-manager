/*
| Specifiche: docs/06-export-e-backup.md, §2 "Archivio dei brani e copie di sicurezza", ripristino dall'app (server/restore.js).
*/

import { app, tempDir, songData } from './helpers.js';
import { test, describe, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { zipSync, strToU8 } from 'fflate';
const { db, migrate } = await app('server/db.js');
const { createSong, allSongs } = await app('server/songs.js');
const { backupFolder, backupZip, snapshot } = await app('server/backup.js');
const { restoreBackup, RestoreError } = await app('server/restore.js');

before(() => migrate());

// Archivio con i brani indicati (titoli), restituito come file .sqlite (Buffer), fatto con l'app stessa.
function archiveWith(titles) {
    db().exec('DELETE FROM songs');
    for (const title of titles) createSong(songData({ title }));
    const file = snapshot('per il test');
    const bytes = readFileSync(file);
    rmSync(file);
    return bytes;
}
// Archivio fatto a mano con SQL qualsiasi (per i casi non validi).
function rawArchive(sql) {
    const file = path.join(tempDir, `grezzo-${Math.random().toString(36).slice(2)}.sqlite`);
    const raw = new DatabaseSync(file);
    raw.exec(sql);
    raw.close();
    return readFileSync(file);
}
const titles = () => allSongs().map((song) => song.title).sort();
const backups = () => readdirSync(backupFolder()).filter((name) => name.endsWith('.sqlite'));

const rejects = async (buffer, why) => {
    const before = titles();
    await assert.rejects(restoreBackup(buffer), RestoreError, why);
    assert.deepEqual(titles(), before, `l'archivio non cambia (${why})`);
};

beforeEach(() => {
    rmSync(backupFolder(), { recursive: true, force: true });
});

describe('06 §2 Ripristino: che file è', () => {
    test('06 §2 un file .sqlite di Tab Manager viene ripristinato', async () => {
        const backup = archiveWith(['Uno', 'Due']);
        archiveWith(['Attuale']);
        const result = await restoreBackup(backup);
        assert.deepEqual(titles(), ['Due', 'Uno']);
        assert.equal(result.songs ?? result, 2);
    });

    test('06 §2 lo ZIP di "Scarica backup": si usa solo database.sqlite', async () => {
        archiveWith(['Dallo ZIP']);
        const zip = await backupZip();
        archiveWith(['Attuale']);
        await restoreBackup(Buffer.from(zip));
        assert.deepEqual(titles(), ['Dallo ZIP']);
    });

    test('06 §2 il file si riconosce dai primi byte, non dall\'estensione: un testo qualsiasi è rifiutato', async () => {
        archiveWith(['Attuale']);
        await rejects(Buffer.from('ciao, non sono un backup'), 'testo');
        await rejects(Buffer.alloc(0), 'file vuoto');
    });

    test('06 §2 ZIP senza database.sqlite: rifiutato', async () => {
        archiveWith(['Attuale']);
        await rejects(Buffer.from(zipSync({ 'LEGGIMI.txt': strToU8('niente') })), 'ZIP senza database');
    });

    test('06 §2 ZIP con più database.sqlite: si usa quello meno annidato nelle cartelle', async () => {
        const top = archiveWith(['In cima']);
        const nested = archiveWith(['Annidato']);
        const zip = zipSync({ 'a/b/database.sqlite': new Uint8Array(nested), 'database.sqlite': new Uint8Array(top) });
        archiveWith(['Attuale']);
        await restoreBackup(Buffer.from(zip));
        assert.deepEqual(titles(), ['In cima']);
    });

    test('06 §2 ZIP danneggiato: rifiutato', async () => {
        archiveWith(['Attuale']);
        await rejects(Buffer.concat([Buffer.from('PK\u0003\u0004'), Buffer.alloc(100, 7)]), 'ZIP danneggiato');
    });
});

describe('06 §2 Ripristino: controlli prima di toccare l\'archivio', () => {
    test('06 §2 database danneggiato (non supera integrity_check o non si apre): rifiutato', async () => {
        const good = archiveWith(['Buono']);
        const broken = Buffer.from(good);
        broken.fill(0x55, 100); // intestazione SQLite giusta, contenuto rovinato
        archiveWith(['Attuale']);
        await rejects(broken, 'database danneggiato');
    });

    test('06 §2 database senza la tabella songs (non di Tab Manager): rifiutato', async () => {
        archiveWith(['Attuale']);
        await rejects(rawArchive('CREATE TABLE altro (id integer)'), 'senza songs');
    });

    test('06 §2 tabella songs senza le colonne id, title, artist, instrument, tab: rifiutato', async () => {
        archiveWith(['Attuale']);
        await rejects(rawArchive('CREATE TABLE songs (id integer primary key, title varchar, artist varchar)'), 'colonne mancanti');
    });

    test('06 §2 backup con una migrazione sconosciuta (versione più recente dell\'app): rifiutato', async () => {
        const backup = archiveWith(['Futuro']);
        const file = path.join(tempDir, 'futuro.sqlite');
        const { writeFileSync } = await import('node:fs');
        writeFileSync(file, backup);
        const future = new DatabaseSync(file);
        future.exec("INSERT INTO migrations (migration, batch) VALUES ('2099_01_01_000000_qualcosa_di_nuovo', 9)");
        future.close();
        archiveWith(['Attuale']);
        await rejects(readFileSync(file), 'versione più recente');
    });

    test('06 §2 le migrazioni 0001_01_01_… della vecchia versione in PHP sono ammesse', async () => {
        const backup = archiveWith(['Da PHP']);
        const file = path.join(tempDir, 'php.sqlite');
        const { writeFileSync } = await import('node:fs');
        writeFileSync(file, backup);
        const old = new DatabaseSync(file);
        old.exec("INSERT INTO migrations (migration, batch) VALUES ('0001_01_01_000000_create_users_table', 1)");
        old.close();
        archiveWith(['Attuale']);
        await restoreBackup(readFileSync(file));
        assert.deepEqual(titles(), ['Da PHP']);
    });
});

describe('06 §2 Ripristino: copie e migrazioni', () => {
    test('06 §2 copia "prima del ripristino" (con i brani di prima) e "dopo il ripristino" nella cartella Backup', async () => {
        const backup = archiveWith(['Ripristinato']);
        archiveWith(['Di prima']);
        rmSync(backupFolder(), { recursive: true, force: true });
        await restoreBackup(backup);
        const names = backups();
        const before = names.find((name) => / prima del ripristino\.sqlite$/.test(name));
        const after = names.find((name) => / dopo il ripristino\.sqlite$/.test(name));
        assert.ok(before, names.join(', '));
        assert.ok(after, names.join(', '));
        assert.match(before, /^\d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2} /);
        const read = (name) => {
            const copy = new DatabaseSync(path.join(backupFolder(), name), { readOnly: true });
            const result = copy.prepare('SELECT title FROM songs').all().map((row) => row.title);
            copy.close();
            return result;
        };
        assert.deepEqual(read(before), ['Di prima']);
        assert.deepEqual(read(after), ['Ripristinato']);
    });

    test('06 §2 un backup di una versione precedente viene aggiornato con le migrazioni', async () => {
        const old = rawArchive(`
            CREATE TABLE migrations (id integer primary key autoincrement, migration varchar not null, batch integer not null);
            INSERT INTO migrations (migration, batch) VALUES ('2026_11_24_182440_create_songs_table', 1);
            CREATE TABLE songs (id integer primary key autoincrement, title varchar not null, artist varchar not null,
                band varchar, instrument varchar not null, show_instrument tinyint(1) not null default 0,
                show_band tinyint(1) not null default 0, tab text not null, created_at datetime, updated_at datetime);
            INSERT INTO songs (title, artist, instrument, tab) VALUES ('Vecchio', 'A', 'bass', '{"type":"doc","content":[{"type":"paragraph"}]}');
        `);
        archiveWith(['Attuale']);
        await restoreBackup(old);
        assert.deepEqual(titles(), ['Vecchio']);
        const columns = db().prepare('PRAGMA table_info(songs)').all().map((column) => column.name);
        assert.ok(columns.includes('strings'), 'migrazione 2 eseguita');
        assert.ok(columns.includes('tuning'), 'migrazione 5 eseguita');
        assert.equal(db().prepare('SELECT COUNT(*) AS n FROM migrations').get().n, 5);
    });

    test('06 §2 i file di appoggio di SQLite (-journal, -wal, -shm) dell\'archivio di prima vengono tolti', async () => {
        const backup = archiveWith(['X']);
        archiveWith(['Attuale']);
        for (const suffix of ['-journal', '-wal', '-shm']) writeFileSync(path.join(tempDir, `database.sqlite${suffix}`), 'resto');
        await restoreBackup(backup);
        const leftovers = readdirSync(tempDir).filter((name) => /^database\.sqlite-(journal|wal|shm)$/.test(name));
        assert.deepEqual(leftovers, []);
        assert.deepEqual(titles(), ['X'], 'l\'archivio ripristinato si legge');
    });

    test('06 §2 se le migrazioni non riescono (passo 3) si rimette l\'archivio di prima', async () => {
        // Backup che supera i controlli (tabella songs giusta, migrazioni conosciute) ma su cui le migrazioni
        // non possono andare: alla tabella migrations manca la colonna "batch".
        const broken = rawArchive(`
            CREATE TABLE songs (id integer primary key autoincrement, title varchar not null, artist varchar not null,
                band varchar, instrument varchar not null, show_instrument tinyint(1) not null default 0,
                show_band tinyint(1) not null default 0, tab text not null, created_at datetime, updated_at datetime);
            INSERT INTO songs (title, artist, instrument, tab) VALUES ('Guasto', 'A', 'bass', '{}');
            CREATE TABLE migrations (id integer primary key autoincrement, migration varchar not null);
            INSERT INTO migrations (migration) VALUES ('2026_11_24_182440_create_songs_table');
        `);
        archiveWith(['Da tenere']);
        rmSync(backupFolder(), { recursive: true, force: true });
        await assert.rejects(restoreBackup(broken));
        assert.deepEqual(titles(), ['Da tenere'], 'l\'archivio è quello di prima');
        assert.ok(backups().some((name) => / prima del ripristino\.sqlite$/.test(name)), 'la copia "prima del ripristino" c\'è');
        assert.ok(!backups().some((name) => / dopo il ripristino\.sqlite$/.test(name)), 'nessuna copia "dopo il ripristino"');
        createSong(songData({ title: 'Ancora scrivibile' }));
        assert.ok(titles().includes('Ancora scrivibile'), 'l\'archivio di prima funziona');
    });
});
