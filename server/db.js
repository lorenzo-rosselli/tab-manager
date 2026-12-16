/*
|--------------------------------------------------------------------------
| Archivio dei brani (SQLite) e sue migrazioni
|--------------------------------------------------------------------------
| SQLite è già incluso in Node (modulo node:sqlite): nessuna libreria in più. Il file è quello di
| config.databasePath (Documenti\Tab Manager\database.sqlite).
|
| Migrazioni: ogni modifica alla struttura dell'archivio è una "migrazione" con un nome, eseguita
| una volta sola. La tabella "migrations" ricorda quelle già eseguite (nome e "batch", il numero del
| giro in cui sono state eseguite). "node server/cli.js migrate" (lanciato dall'installazione e da
| ogni aggiornamento) esegue solo quelle nuove: i brani già salvati restano.
| Le modifiche all'archivio si fanno sempre aggiungendo una migrazione nuova in fondo all'elenco,
| mai cambiando quelle esistenti.
|
| Date: created_at e updated_at sono salvate in UTC nella forma "AAAA-MM-GG HH:MM:SS".
*/

import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { databasePath } from './config.js';

let connection = null;

// La connessione all'archivio (aperta la prima volta che serve, poi sempre la stessa).
export function db() {
    if (!connection) {
        mkdirSync(path.dirname(databasePath), { recursive: true });
        connection = new DatabaseSync(databasePath);
        connection.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    }
    return connection;
}

// Chiude la connessione (la prossima chiamata a db() la riapre). Serve al ripristino di un backup,
// che sostituisce il file del database (server/restore.js).
export function closeDb() {
    if (connection) {
        connection.close();
        connection = null;
    }
}

// Ora attuale in UTC, nel formato delle colonne created_at e updated_at.
export function timestamp(date = new Date()) {
    return date.toISOString().slice(0, 19).replace('T', ' ');
}

// Esegue fn dentro una transazione: o va tutto a buon fine, o non cambia niente.
export function transaction(fn) {
    const database = db();
    database.exec('BEGIN');
    try {
        const result = fn(database);
        database.exec('COMMIT');
        return result;
    } catch (error) {
        database.exec('ROLLBACK');
        throw error;
    }
}

const OLD_SIZE = '10pt';

/*
| Elenco delle migrazioni, nell'ordine in cui vanno eseguite.
*/
const MIGRATIONS = [
    {
        // Tabella dei brani.
        name: '2026_11_24_182440_create_songs_table',
        up(database) {
            database.exec(`CREATE TABLE IF NOT EXISTS "songs" (
                "id" integer primary key autoincrement not null,
                "title" varchar not null,
                "artist" varchar not null,
                "band" varchar,
                "instrument" varchar not null,
                "show_instrument" tinyint(1) not null default '0',
                "show_band" tinyint(1) not null default '0',
                "tab" text not null,
                "created_at" datetime,
                "updated_at" datetime
            )`);
        },
    },
    {
        // Numero di corde dei brani (4, 5, 6 o vuoto).
        name: '2026_11_25_150000_add_strings_to_songs_table',
        up(database) {
            const columns = database.prepare('PRAGMA table_info("songs")').all().map((column) => column.name);
            if (!columns.includes('strings')) {
                database.exec('ALTER TABLE "songs" ADD COLUMN "strings" integer');
            }
        },
    },
    {
        // La dimensione predefinita del testo è 12 pt. Ai brani salvati quando era 10 pt si scrive "10pt"
        // sul testo senza dimensione propria e sulle righe vuote senza formato, così restano identici.
        // Si aggiorna solo la colonna "tab": updated_at non cambia.
        name: '2026_11_26_150000_keep_existing_songs_at_10pt',
        up(database) {
            const update = database.prepare('UPDATE "songs" SET "tab" = ? WHERE "id" = ?');
            for (const song of database.prepare('SELECT "id", "tab" FROM "songs" ORDER BY "id"').all()) {
                let doc;
                try {
                    doc = JSON.parse(song.tab);
                } catch {
                    continue;
                }
                if (!doc || typeof doc !== 'object' || !Array.isArray(doc.content)) {
                    continue;
                }
                let changed = false;
                for (const node of doc.content) {
                    if (node?.type !== 'paragraph') {
                        continue;
                    }
                    const children = Array.isArray(node.content) ? node.content : [];
                    if (children.length === 0 && !node.attrs?.fontSize) {
                        node.attrs = { ...(node.attrs ?? {}), fontSize: OLD_SIZE };
                        changed = true;
                    }
                    for (const child of children) {
                        if (child?.type !== 'text') {
                            continue;
                        }
                        child.marks ??= [];
                        const style = child.marks.findLast((mark) => mark?.type === 'textStyle');
                        if (!style) {
                            child.marks.push({ type: 'textStyle', attrs: { fontSize: OLD_SIZE } });
                            changed = true;
                        } else if (!style.attrs?.fontSize) {
                            style.attrs = { ...(style.attrs ?? {}), fontSize: OLD_SIZE };
                            changed = true;
                        }
                    }
                }
                if (changed) {
                    update.run(JSON.stringify(doc), song.id);
                }
            }
        },
    },
    {
        // Toglie le tabelle di servizio che l'app non usa (utenti, sessioni, cache, code di lavoro):
        // nessuna contiene brani.
        name: '2026_12_13_000000_drop_unused_tables',
        up(database) {
            for (const table of ['users', 'password_reset_tokens', 'sessions', 'cache', 'cache_locks', 'jobs', 'job_batches', 'failed_jobs']) {
                database.exec(`DROP TABLE IF EXISTS "${table}"`);
            }
            database.exec(`DELETE FROM "migrations" WHERE "migration" LIKE '0001_01_01_%'`);
        },
    },
    {
        // Accordatura dei brani ("4-standard", "6-drop-d"…, vedi server/instrument.js). I brani già salvati
        // con il numero di corde prendono l'accordatura standard di quel numero di corde (quella che il
        // pulsante "Inserisci tabulatura vuota" usava): per loro non cambia niente. updated_at non cambia.
        name: '2026_12_16_000000_add_tuning_to_songs_table',
        up(database) {
            const columns = database.prepare('PRAGMA table_info("songs")').all().map((column) => column.name);
            if (!columns.includes('tuning')) {
                database.exec('ALTER TABLE "songs" ADD COLUMN "tuning" varchar');
            }
            database.exec(`UPDATE "songs" SET "tuning" = "strings" || '-standard'
                WHERE "tuning" IS NULL AND "strings" IS NOT NULL AND "instrument" IN ('bass', 'guitar')`);
        },
    },
];

// Nomi delle migrazioni che questa versione dell'app conosce: il ripristino rifiuta un backup che ne ha
// altre (fatto con una versione più recente).
export const migrationNames = () => MIGRATIONS.map((migration) => migration.name);

// Esegue le migrazioni non ancora eseguite. Restituisce i nomi di quelle eseguite ora.
export function migrate() {
    const database = db();
    database.exec(`CREATE TABLE IF NOT EXISTS "migrations" (
        "id" integer primary key autoincrement not null,
        "migration" varchar not null,
        "batch" integer not null
    )`);
    const done = new Set(database.prepare('SELECT "migration" FROM "migrations"').all().map((row) => row.migration));
    const batch = (database.prepare('SELECT MAX("batch") AS "batch" FROM "migrations"').get().batch ?? 0) + 1;
    const ran = [];

    for (const migration of MIGRATIONS) {
        if (done.has(migration.name)) {
            continue;
        }
        transaction((database) => {
            migration.up(database);
            database.prepare('INSERT INTO "migrations" ("migration", "batch") VALUES (?, ?)').run(migration.name, batch);
        });
        ran.push(migration.name);
    }

    return ran;
}
