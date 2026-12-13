/*
|--------------------------------------------------------------------------
| Configurazione: percorsi dell'app e archivio dei brani
|--------------------------------------------------------------------------
| - root: la cartella dell'app (quella che contiene package.json);
| - storage/app/private: i piccoli file di stato dell'app (tema per la finestrella di avvio,
|   elenco delle Release, note dell'ultimo aggiornamento, richiesta di aggiornamento);
| - database: l'archivio dei brani. Il percorso è DB_DATABASE nel file .env, che l'installazione
|   (windows\setup.ps1) scrive da sola: Documenti\Tab Manager\database.sqlite. Una variabile
|   d'ambiente DB_DATABASE vince sul .env; senza nessuna delle due, database\database.sqlite
|   nella cartella dell'app.
| - port: la porta del server. Il collegamento dell'app usa la 8765 (--port 8765, vedi
|   windows\tab-manager.ps1); senza --port (sviluppo, "npm run dev") la 8000.
*/

import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Variabili del file .env (non sovrascrivono quelle già impostate).
const envFile = path.join(root, '.env');
if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
}

export const storagePath = (...parts) => path.join(root, 'storage', ...parts);
export const privatePath = (...parts) => storagePath('app', 'private', ...parts);

export const databasePath = path.resolve(root, process.env.DB_DATABASE || path.join('database', 'database.sqlite'));

function argument(name) {
    const index = process.argv.indexOf(`--${name}`);
    return index > -1 ? process.argv[index + 1] : undefined;
}

export const port = Number(argument('port') || process.env.PORT || 8000);
