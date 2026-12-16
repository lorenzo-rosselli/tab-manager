/*
|--------------------------------------------------------------------------
| Comandi per gli script di Windows
|--------------------------------------------------------------------------
|   node server/cli.js migrate                      esegue le migrazioni nuove (i brani restano)
|   node server/cli.js backup [--label=testo]       copia di sicurezza in Documenti\Tab Manager\Backup
|                                                   (senza --label: "manuale"); si tengono le ultime 30
|   node server/cli.js database-path                scrive il percorso dell'archivio dei brani che l'app usa
|   node server/cli.js set-database <percorso>      scrive il percorso dell'archivio nel .env (DB_DATABASE)
|   node server/cli.js save-update-notes --tag=v…   salva le note della Release installata (update-notes.json)
|
| - windows\setup.ps1: set-database (Documenti\Tab Manager\database.sqlite), migrate (crea anche un
|   archivio nuovo, vuoto) e, prima di aggiornare un archivio esistente, backup --label="prima dell'aggiornamento";
| - windows\update.ps1: save-update-notes, alla fine dell'aggiornamento;
| - windows\uninstall.ps1: database-path e backup --label="prima della disinstallazione".
| Qui stanno le parti degli script che non dipendono da Windows, così si provano con i test del server.
| Nessun comando usa le librerie di node_modules: funzionano anche prima di "npm install".
| Il codice di uscita è 0 se tutto è andato bene, 1 in caso di errore.
*/

import { existsSync } from 'node:fs';
import path from 'node:path';
import { databasePath, snapshot } from './backup.js';
import { root } from './config.js';
import { migrate } from './db.js';
import { setDatabasePath } from './env-file.js';

const [command, ...options] = process.argv.slice(2);

function option(name, fallback) {
    const prefix = `--${name}=`;
    const found = options.find((item) => item.startsWith(prefix));
    return found ? found.slice(prefix.length) : fallback;
}

try {
    switch (command) {
        case 'migrate': {
            const ran = migrate();
            console.log(ran.length ? `Migrazioni eseguite: ${ran.join(', ')}` : 'Archivio già aggiornato.');
            break;
        }
        case 'backup':
            if (!existsSync(databasePath)) {
                console.log('Nessun database da copiare.');
                break;
            }
            console.log(`Copia salvata: ${snapshot(option('label', 'manuale'))}`);
            break;
        case 'database-path':
            console.log(databasePath);
            break;
        case 'set-database': {
            const target = options.find((item) => !item.startsWith('--'));
            if (!target) {
                throw new Error("Manca il percorso dell'archivio: set-database <percorso>");
            }
            const changed = setDatabasePath(path.join(root, '.env'), target);
            console.log(changed ? `Percorso dell'archivio scritto nel .env: ${path.resolve(target)}` : "Percorso dell'archivio già impostato.");
            break;
        }
        case 'save-update-notes': {
            const { saveUpdateNotes } = await import('./update-checker.js');
            const found = await saveUpdateNotes(option('tag', ''));
            console.log(found ? 'Note della Release salvate.' : 'Note della Release non disponibili: salvato solo il tag.');
            break;
        }
        default:
            console.log('Comandi: migrate | backup [--label=testo] | database-path | set-database <percorso> | save-update-notes --tag=<tag>');
            process.exitCode = 1;
    }
} catch (error) {
    console.error(error?.message ?? error);
    process.exitCode = 1;
}
