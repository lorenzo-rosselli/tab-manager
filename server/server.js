/*
|--------------------------------------------------------------------------
| Avvio del server di Tab Manager
|--------------------------------------------------------------------------
|   node server/server.js --port 8765     (lo fa windows\tab-manager.ps1, il collegamento dell'app)
|   npm run dev                           (sviluppo: porta 8000, si riavvia da solo a ogni modifica)
|
| Risponde solo a questo computer (127.0.0.1). All'avvio esegue le migrazioni non ancora eseguite
| (di solito nessuna: le fa già l'installazione), poi resta in ascolto finché non viene spento.
| Un errore imprevisto viene scritto nel registro storage/logs/tab-manager.log e il server resta
| acceso: una pagina sbagliata non spegne l'app.
*/

import { logError, createApp } from './app.js';
import { databasePath, port } from './config.js';
import { migrate } from './db.js';

process.on('uncaughtException', logError);
process.on('unhandledRejection', logError);

migrate();

const server = createApp().listen(port, '127.0.0.1', () => {
    console.log(`Tab Manager: http://127.0.0.1:${port}  (archivio: ${databasePath})`);
});

server.on('error', (error) => {
    logError(error);
    process.exit(1); // per esempio la porta è già occupata
});
