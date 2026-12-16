/*
|--------------------------------------------------------------------------
| Test dell'interfaccia (Playwright): configurazione
|--------------------------------------------------------------------------
| - Browser: Microsoft Edge già installato su Windows (channel "msedge"): Playwright non scarica i suoi
|   browser. Per usarne un altro (per esempio Chrome su Linux) si indica il programma nella variabile
|   d'ambiente TAB_MANAGER_BROWSER.
| - Server: Playwright avvia il server dell'app da una COPIA dell'app in una cartella temporanea (la cartella
|   server copiata, node_modules e public/build come collegamenti), con un archivio temporaneo e una porta
|   libera scelta a ogni esecuzione. I file di stato (storage) finiscono nella copia: la cartella del
|   progetto e l'archivio vero non vengono mai toccati. Alla fine la copia si cancella.
|   Le pagine usano i file compilati: prima serve "npm run build" nella cartella principale.
| - Un test alla volta (workers: 1): tutti usano lo stesso server e lo stesso archivio.
| Questo file viene letto anche dai processi dei test: la copia e la porta si preparano una volta sola (nel
| processo principale) e passano agli altri con le variabili d'ambiente.
*/

import { defineConfig } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import {
    copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, rmdirSync, rmSync, symlinkSync, unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

if (!process.env.TAB_MANAGER_UI_APP) {
    const temp = mkdtempSync(path.join(tmpdir(), 'tab-manager-ui-test-'));
    const appRoot = path.join(temp, 'app');
    const links = [];
    const link = (target, name) => {
        if (!existsSync(target)) return;
        const where = path.join(appRoot, name);
        mkdirSync(path.dirname(where), { recursive: true });
        symlinkSync(target, where, 'junction'); // "junction" su Windows: non servono permessi da amministratore
        links.push(where);
    };
    mkdirSync(path.join(appRoot, 'windows'), { recursive: true });
    mkdirSync(path.join(appRoot, 'temp'));
    cpSync(path.join(project, 'server'), path.join(appRoot, 'server'), { recursive: true });
    copyFileSync(path.join(project, 'package.json'), path.join(appRoot, 'package.json'));
    link(path.join(project, 'node_modules'), 'node_modules');
    link(path.join(project, 'public', 'build'), path.join('public', 'build'));

    // Una porta libera: la chiede al sistema un piccolo processo Node.
    const port = execFileSync(process.execPath, ['-e',
        "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{process.stdout.write(String(s.address().port));s.close()})",
    ]).toString().trim();

    process.env.TAB_MANAGER_UI_APP = appRoot;
    process.env.TAB_MANAGER_UI_PORT = port;
    process.env.TAB_MANAGER_UI_DATABASE = path.join(temp, 'database.sqlite');

    // Alla fine: si tolgono solo i collegamenti (node_modules e public/build del progetto restano), poi la copia.
    process.on('exit', () => {
        for (const where of links) {
            if (lstatSync(where, { throwIfNoEntry: false })?.isSymbolicLink()) {
                try {
                    unlinkSync(where);
                } catch {
                    rmdirSync(where); // collegamento "junction" di Windows
                }
            }
        }
        rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    });
}

const appRoot = process.env.TAB_MANAGER_UI_APP;
const tempFolder = path.join(appRoot, 'temp');
const PORT = Number(process.env.TAB_MANAGER_UI_PORT);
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
        command: `node --disable-warning=ExperimentalWarning server/server.js --port ${PORT}`,
        cwd: appRoot,
        url: `http://127.0.0.1:${PORT}/songs`,
        reuseExistingServer: false,
        timeout: 30_000,
        // Cartella temporanea dell'app (file .pdf e profilo di Edge) dentro la copia: quella vera non si tocca.
        env: { DB_DATABASE: process.env.TAB_MANAGER_UI_DATABASE, TEMP: tempFolder, TMP: tempFolder, TMPDIR: tempFolder },
    },
});
