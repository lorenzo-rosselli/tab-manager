/*
|--------------------------------------------------------------------------
| Ripristino di un backup (menu Opzioni → "Ripristina backup")
|--------------------------------------------------------------------------
| Si sceglie lo ZIP di "Scarica backup" oppure un file .sqlite (per esempio una copia automatica della
| cartella Backup). Dello ZIP si usa solo database.sqlite: i .docx servono a leggere e stampare.
| Prima di toccare l'archivio si controlla che il database sia davvero di Tab Manager e non sia
| danneggiato; poi:
|   1. copia dell'archivio attuale in Backup: "... Backup prima del ripristino.sqlite";
|   2. il file del backup prende il posto di database.sqlite (con la connessione chiusa);
|   3. migrazioni, se il backup viene da una versione precedente dell'app;
|   4. copia dell'archivio ripristinato in Backup: "... Backup di ripristino.sqlite".
| Se il passo 2 o 3 non riesce, si rimette la copia del passo 1: l'archivio resta com'era.
| I passi 1-4 non aspettano niente (tutto sincrono): nel frattempo il server non risponde ad altre
| richieste, quindi nessuno usa il database mentre il file cambia.
*/

import { copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { snapshot } from './backup.js';
import { databasePath } from './config.js';
import { closeDb, migrate, migrationNames } from './db.js';

// Errore da mostrare così com'è all'utente (file sbagliato, danneggiato...).
export class RestoreError extends Error {}

const SQLITE_HEADER = Buffer.from('SQLite format 3\0', 'latin1');
const ZIP_HEADER = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const NOT_A_BACKUP = 'Il file scelto non è un backup di Tab Manager: scegli lo ZIP scaricato con "Scarica backup" oppure un file .sqlite.';
const DAMAGED = 'Il database del backup è danneggiato: non si può ripristinare.';

const startsWith = (buffer, header) => buffer.length >= header.length && buffer.subarray(0, header.length).equals(header);

// Il database contenuto nel file inviato (lo ZIP del backup o direttamente un .sqlite).
async function databaseFrom(buffer) {
    if (startsWith(buffer, SQLITE_HEADER)) {
        return buffer;
    }
    if (!startsWith(buffer, ZIP_HEADER)) {
        throw new RestoreError(NOT_A_BACKUP);
    }

    const { unzipSync } = await import('fflate');
    let files;
    try {
        files = unzipSync(new Uint8Array(buffer), {
            filter: (file) => path.posix.basename(file.name).toLowerCase() === 'database.sqlite',
        });
    } catch {
        throw new RestoreError('Il file ZIP è danneggiato: non si può aprire.');
    }

    // Quello più in alto nelle cartelle dello ZIP (nel backup è in cima).
    const [name] = Object.keys(files).sort((a, b) => a.split('/').length - b.split('/').length);
    if (!name) {
        throw new RestoreError('Lo ZIP non contiene il file database.sqlite: non è un backup di Tab Manager.');
    }
    const data = Buffer.from(files[name]);
    if (!startsWith(data, SQLITE_HEADER)) {
        throw new RestoreError(DAMAGED);
    }
    return data;
}

// Controlla il database del backup (aperto in sola lettura) e restituisce quanti brani contiene.
function check(file) {
    let candidate;
    try {
        candidate = new DatabaseSync(file, { readOnly: true });
    } catch {
        throw new RestoreError(DAMAGED);
    }

    try {
        let integrity;
        try {
            integrity = Object.values(candidate.prepare('PRAGMA integrity_check').get() ?? {})[0];
        } catch {
            throw new RestoreError(DAMAGED);
        }
        if (integrity !== 'ok') {
            throw new RestoreError(DAMAGED);
        }

        const tables = new Set(candidate.prepare('SELECT "name" FROM "sqlite_master" WHERE "type" = \'table\'').all().map((row) => row.name));
        const columns = tables.has('songs')
            ? new Set(candidate.prepare('PRAGMA table_info("songs")').all().map((column) => column.name))
            : new Set();
        if (!['id', 'title', 'artist', 'instrument', 'tab'].every((column) => columns.has(column))) {
            throw new RestoreError('Il database scelto non contiene i brani di Tab Manager.');
        }

        // Migrazioni che questa versione non conosce: il backup viene da una versione più recente.
        // (Quelle "0001_01_01_..." sono della vecchia versione in PHP: le toglie una migrazione.)
        if (tables.has('migrations')) {
            const known = new Set(migrationNames());
            const unknown = candidate.prepare('SELECT "migration" FROM "migrations"').all()
                .map((row) => row.migration)
                .filter((name) => !known.has(name) && !String(name).startsWith('0001_01_01_'));
            if (unknown.length) {
                throw new RestoreError('Il backup è stato fatto con una versione più recente di Tab Manager: aggiorna l\'app e riprova.');
            }
        }

        return candidate.prepare('SELECT COUNT(*) AS "count" FROM "songs"').get().count;
    } finally {
        candidate.close();
    }
}

// Mette il file al posto del database (la connessione dev'essere chiusa), senza i file di appoggio di SQLite.
function replaceDatabase(source) {
    copyFileSync(source, databasePath);
    for (const suffix of ['-journal', '-wal', '-shm']) {
        rmSync(databasePath + suffix, { force: true });
    }
}

/*
| Ripristina il backup contenuto in buffer (il file scelto dall'utente). Restituisce { songs }, il numero
| di brani ripristinati; con un file non valido lancia RestoreError e l'archivio non cambia.
*/
export async function restoreBackup(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new RestoreError('Nessun file ricevuto.');
    }

    const data = await databaseFrom(buffer);
    const temp = path.join(tmpdir(), `tab-restore-${process.pid}-${Date.now()}.sqlite`);
    writeFileSync(temp, data);

    try {
        const songs = check(temp);

        const before = snapshot('Backup prima del ripristino');
        closeDb();
        try {
            replaceDatabase(temp);
            migrate();
        } catch (error) {
            closeDb();
            replaceDatabase(before);
            throw error;
        }
        snapshot('Backup di ripristino');

        return { songs };
    } finally {
        rmSync(temp, { force: true });
    }
}
