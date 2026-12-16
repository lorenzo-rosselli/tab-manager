/*
|--------------------------------------------------------------------------
| Generazione del file .pdf (pulsante "Scarica / esporta" → .PDF)
|--------------------------------------------------------------------------
| Il PDF lo crea Microsoft Edge, senza finestra (--headless), partendo dalla pagina di stampa del
| brano (/songs/:id/print, la stessa del pulsante "Stampa") o dei brani selezionati nella Libreria
| (/selection/print?ids=…, tutti in un solo PDF): è lo stesso motore che disegna l'editor e
| l'anteprima, quindi font, a capo, grassetto, colori ed evidenziatori sono quelli del foglio. Le pagine
| (A4, margini 2 cm, senza intestazione e piè di pagina) le decidono le regole di stampa di app.css.
|
| - Edge si cerca negli stessi percorsi di windows\tab-manager.ps1.
| - Usa un profilo tutto suo, in %TEMP%\TabManager-pdf\profilo-<porta>: non quello della finestra
|   dell'app, che è già aperto (Edge passerebbe la richiesta alla finestra aperta senza creare il PDF).
|   Uno per porta: due server accesi insieme (l'app sulla 8765 e "npm run dev" sulla 8000, o i test)
|   non si contendono lo stesso profilo (Edge uscirebbe con il codice 21, "profilo già in uso"). Il
|   profilo resta tra un PDF e l'altro, così Edge parte più in fretta.
| - Un PDF alla volta (con lo stesso profilo due Edge insieme non partono): le richieste aspettano il
|   loro turno. Edge ha al massimo 60 secondi (la prima volta prepara il profilo).
| - Il file creato da Edge si legge e si cancella subito: al browser arriva solo il contenuto.
*/

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { port } from './config.js';
import { songFilename } from './docx.js';

const workFolder = path.join(os.tmpdir(), 'TabManager-pdf');
const profileFolder = path.join(workFolder, `profilo-${port}`);

function edgePath() {
    const candidates = [
        path.join(process.env['ProgramFiles(x86)'] ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(process.env.ProgramFiles ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ];
    const found = candidates.find((candidate) => existsSync(candidate));
    if (!found) {
        throw new Error('Microsoft Edge non trovato: serve per creare il file .pdf.');
    }
    return found;
}

function runEdge(args) {
    return new Promise((resolve, reject) => {
        execFile(edgePath(), args, { timeout: 60_000, windowsHide: true }, (error) => {
            error ? reject(error) : resolve();
        });
    });
}

let queue = Promise.resolve();

// Contenuto del file .pdf (Buffer) della pagina di stampa printPath ("/songs/3/print" o "/selection/print?ids=…").
export function generatePdf(printPath) {
    const job = queue.then(async () => {
        await mkdir(profileFolder, { recursive: true });
        const file = path.join(workFolder, `stampa-${process.pid}-${Date.now()}.pdf`);
        try {
            await runEdge([
                '--headless',
                '--disable-gpu',
                '--no-first-run',
                '--no-default-browser-check',
                '--disable-extensions',
                '--disable-sync',
                '--disable-features=msImplicitSignin,msEdgeStartupBoost',
                `--user-data-dir=${profileFolder}`,
                '--no-pdf-header-footer',
                `--print-to-pdf=${file}`,
                `http://127.0.0.1:${port}${printPath}`,
            ]);
            return await readFile(file);
        } finally {
            await rm(file, { force: true });
        }
    });
    queue = job.catch(() => {}); // un errore non blocca i PDF successivi
    return job;
}

// Nome del file: lo stesso del .docx, con l'estensione .pdf.
export function pdfFilename(song) {
    return `${songFilename(song)}.pdf`;
}
