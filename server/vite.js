/*
|--------------------------------------------------------------------------
| CSS e JavaScript delle pagine (compilati da Vite)
|--------------------------------------------------------------------------
| - Normalmente le pagine usano i file compilati da "npm run build" (cartella public/build):
|   public/build/manifest.json dice come si chiama il file compilato di ogni sorgente
|   (es. resources/js/app.js → /build/assets/app-DLLlCmCV.js).
| - Durante lo sviluppo "npm run dev" accende anche il server di Vite e scrive il suo indirizzo
|   nel file public/hot (vedi vite.config.js): finché c'è, le pagine caricano i file da lì, sempre
|   aggiornati.
*/

import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { root } from './config.js';
import { escapeHtml, raw } from './html.js';

const hotFile = path.join(root, 'public', 'hot');
const manifestFile = path.join(root, 'public', 'build', 'manifest.json');

let manifest = null;
let manifestTime = 0;

// Il manifest, riletto solo se il file è cambiato (dopo un "npm run build").
function readManifest() {
    const time = statSync(manifestFile).mtimeMs;
    if (!manifest || time !== manifestTime) {
        manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
        manifestTime = time;
    }
    return manifest;
}

// Tag <link> e <script> per i sorgenti indicati (es. ['resources/css/app.css', 'resources/js/app.js']).
export function vite(entries) {
    const list = Array.isArray(entries) ? entries : [entries];

    if (existsSync(hotFile)) {
        const server = readFileSync(hotFile, 'utf8').trim();
        const tags = [`<script type="module" src="${escapeHtml(server)}/@vite/client"></script>`];
        for (const entry of list) {
            const url = `${escapeHtml(server)}/${entry}`;
            tags.push(entry.endsWith('.css') ? `<link rel="stylesheet" href="${url}">` : `<script type="module" src="${url}"></script>`);
        }
        return raw(tags.join('\n'));
    }

    const files = readManifest();
    const css = new Set();
    const preload = new Set();
    const scripts = [];

    // I CSS e i moduli importati da un sorgente, anche indirettamente.
    const collect = (key, seen = new Set()) => {
        if (seen.has(key) || !files[key]) {
            return;
        }
        seen.add(key);
        for (const file of files[key].css ?? []) {
            css.add(file);
        }
        for (const imported of files[key].imports ?? []) {
            preload.add(files[imported].file);
            collect(imported, seen);
        }
    };

    for (const entry of list) {
        const chunk = files[entry];
        if (!chunk) {
            throw new Error(`Vite: ${entry} non è nel manifest. Esegui "npm run build".`);
        }
        collect(entry);
        if (entry.endsWith('.css')) {
            css.add(chunk.file);
        } else {
            scripts.push(chunk.file);
        }
    }

    return raw([
        ...[...css].map((file) => `<link rel="stylesheet" href="/build/${file}">`),
        ...[...preload].map((file) => `<link rel="modulepreload" href="/build/${file}">`),
        ...scripts.map((file) => `<script type="module" src="/build/${file}"></script>`),
    ].join('\n'));
}
