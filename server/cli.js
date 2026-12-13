/*
|--------------------------------------------------------------------------
| Comandi per l'archivio dei brani (li usano gli script di Windows)
|--------------------------------------------------------------------------
|   node server/cli.js migrate                  esegue le migrazioni nuove (i brani restano)
|   node server/cli.js seed                     inserisce i tre brani di prova (archivio nuovo)
|   node server/cli.js backup [--label=testo]   copia di sicurezza in Documenti\Tab Manager\Backup
|                                               (senza --label: "manuale"); si tengono le ultime 30
|
| - windows\setup.ps1: migrate (+ seed per un archivio nuovo), e prima di aggiornare un archivio
|   esistente backup --label="prima dell'aggiornamento";
| - windows\uninstall.ps1: backup --label="prima della disinstallazione".
| Il codice di uscita è 0 se tutto è andato bene, 1 in caso di errore.
*/

import { existsSync } from 'node:fs';
import { databasePath, snapshot } from './backup.js';
import { migrate } from './db.js';
import { seed } from './seed.js';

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
        case 'seed':
            console.log(`Brani di prova inseriti: ${seed()}`);
            break;
        case 'backup':
            if (!existsSync(databasePath)) {
                console.log('Nessun database da copiare.');
                break;
            }
            console.log(`Copia salvata: ${snapshot(option('label', 'manuale'))}`);
            break;
        default:
            console.log('Comandi: migrate | seed | backup [--label=testo]');
            process.exitCode = 1;
    }
} catch (error) {
    console.error(error?.message ?? error);
    process.exitCode = 1;
}
