/*
|--------------------------------------------------------------------------
| Test dell'interfaccia (Playwright): configurazione
|--------------------------------------------------------------------------
| - Browser: Microsoft Edge già installato su Windows (channel "msedge"): Playwright non scarica i suoi
|   browser. Per usarne un altro (per esempio Chrome su Linux) si indica il programma nella variabile
|   d'ambiente TAB_MANAGER_BROWSER.
| - Server: Playwright avvia il server dell'app (server/server.js) su una porta tutta sua (8799) con un
|   archivio temporaneo, nuovo a ogni esecuzione e cancellato alla fine: l'archivio vero non viene toccato.
|   Le pagine usano i file compilati: prima serve "npm run build" nella cartella principale.
| - Un test alla volta (workers: 1): tutti usano lo stesso server e lo stesso archivio.
*/

import { defineConfig } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = 8799;
const tempDir = mkdtempSync(path.join(tmpdir(), 'tab-manager-ui-test-'));
process.on('exit', () => rmSync(tempDir, { recursive: true, force: true }));

const browser = process.env.TAB_MANAGER_BROWSER;

export default defineConfig({
    testDir: '.',
    testMatch: '*.spec.js',
    workers: 1,
    fullyParallel: false,
    retries: 0,
    timeout: 30_000,
    reporter: [['list']],
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        viewport: { width: 1280, height: 900 },
        ...(browser ? { launchOptions: { executablePath: browser } } : { channel: 'msedge' }),
    },
    webServer: {
        command: `node --disable-warning=ExperimentalWarning ../../server/server.js --port ${PORT}`,
        url: `http://127.0.0.1:${PORT}/songs`,
        reuseExistingServer: false,
        timeout: 30_000,
        env: { DB_DATABASE: path.join(tempDir, 'database.sqlite') },
    },
});
