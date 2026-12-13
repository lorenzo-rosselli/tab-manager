/*
|--------------------------------------------------------------------------
| Versione installata dell'app e titolo della finestra
|--------------------------------------------------------------------------
| La versione è il tag della Release di GitHub che l'aggiornamento automatico ha installato:
| windows\update.ps1 lo scrive in windows/version.txt (es. "v1.0.1"). Il titolo della finestra è
| sempre lo stesso in tutte le pagine: "Tab-Manager v.1.0.1".
| Senza version.txt: sul computer di sviluppo (cartella con .git, dove non ci sono aggiornamenti
| automatici) "Tab-Manager (sviluppo)", altrimenti solo "Tab-Manager" (per esempio prima del
| primo aggiornamento di un'installazione nuova).
*/

import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { root } from './config.js';

export const APP_NAME = 'Tab-Manager';

// Numero di versione senza la "v" iniziale (es. "1.0.1"), oppure null se non si conosce.
export function versionNumber() {
    const file = path.join(root, 'windows', 'version.txt');
    if (!existsSync(file)) {
        return null;
    }
    const version = readFileSync(file, 'utf8').trim().replace(/^[vV]+/, '');
    // Solo numeri e punti (es. "1.0.1", "1.2"): qualsiasi altra cosa non si mostra.
    return /^\d+(\.\d+)*$/.test(version) ? version : null;
}

// Vero sul computer di sviluppo (cartella con .git): lì l'app si aggiorna con git, non dalle Release.
export function isDevelopment() {
    const git = path.join(root, '.git');
    return existsSync(git) && statSync(git).isDirectory();
}

// Titolo della finestra, uguale in tutte le pagine.
export function windowTitle() {
    const version = versionNumber();
    if (version !== null) {
        return `${APP_NAME} v.${version}`;
    }
    return isDevelopment() ? `${APP_NAME} (sviluppo)` : APP_NAME;
}
