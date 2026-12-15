/*
|--------------------------------------------------------------------------
| L'applicazione web (Express)
|--------------------------------------------------------------------------
| Prepara ogni richiesta e la passa alle rotte (routes.js):
| - file statici della cartella public: icona dell'app e file compilati da Vite (public/build, con
|   nomi che cambiano a ogni compilazione: il browser li tiene in memoria a lungo);
| - cookie (tema chiaro/scuro e messaggi per la pagina successiva);
| - campi dei form (fino a 20 MB: il foglio viaggia come testo JSON);
| - _method: i form HTML inviano solo GET e POST, quindi "Salva modifiche" e "Elimina" inviano un POST
|   con il campo nascosto _method = PUT / DELETE, che qui diventa il metodo della richiesta;
| - protezione dalle pagine esterne: una richiesta che modifica qualcosa (POST, PUT, DELETE) è
|   accettata solo se arriva da una pagina dell'app stessa (intestazioni Origin / Sec-Fetch-Site del
|   browser). Così un sito qualsiasi aperto nel browser non può salvare o cancellare brani;
| - errori: pagina "non trovata", e per un errore imprevisto una pagina di errore e una riga nel
|   registro storage/logs/tab-manager.log.
*/

import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { root, storagePath } from './config.js';
import { notFound, routes, sendPage } from './routes.js';
import { messagePage } from './views/songs.js';

// Scrive un errore nel registro (il server gira senza finestra: altrimenti non si vedrebbe).
export function logError(error) {
    try {
        mkdirSync(storagePath('logs'), { recursive: true });
        appendFileSync(storagePath('logs', 'tab-manager.log'), `[${new Date().toISOString()}] ${error?.stack ?? error}\n`);
    } catch {
        // niente registro: pazienza
    }
    console.error(error);
}

// Cookie della richiesta: { nome: valore }.
function cookies(req, res, next) {
    req.cookies = {};
    for (const part of String(req.headers.cookie ?? '').split(';')) {
        const index = part.indexOf('=');
        if (index > 0) {
            const name = part.slice(0, index).trim();
            try {
                req.cookies[name] = decodeURIComponent(part.slice(index + 1).trim());
            } catch {
                req.cookies[name] = part.slice(index + 1).trim();
            }
        }
    }
    next();
}

function methodOverride(req, res, next) {
    const method = String(req.body?._method ?? '').toUpperCase();
    if (req.method === 'POST' && ['PUT', 'DELETE'].includes(method)) {
        req.method = method;
    }
    next();
}

function sameOrigin(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
    }
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    const allowed = origin
        ? origin === `http://${req.headers.host}`
        : !site || site === 'same-origin' || site === 'none';
    if (allowed) {
        return next();
    }
    return sendPage(req, res, messagePage('Richiesta non permessa', 'La richiesta non arriva da Tab Manager.'), { code: 403 });
}

export function createApp() {
    const app = express();
    app.disable('x-powered-by');
    app.set('etag', false);

    app.use('/build', express.static(path.join(root, 'public', 'build'), { immutable: true, maxAge: '1y', index: false }));
    app.use(express.static(path.join(root, 'public'), { index: false, maxAge: '1d' }));

    app.use(cookies);
    app.use(express.urlencoded({ extended: false, limit: '20mb' }));
    app.use(methodOverride);
    app.use(sameOrigin);

    app.use(routes());

    app.use(notFound);

    // Errore imprevisto: pagina di errore (o JSON per le richieste fatte dal JavaScript della pagina).
    // eslint-disable-next-line no-unused-vars
    app.use((error, req, res, next) => {
        logError(error);
        if (res.headersSent) {
            return res.end();
        }
        if (req.path.startsWith('/updates/')) {
            return res.status(500).json({ error: 'Errore del server.' });
        }
        if (req.path === '/backup/restore') {
            return error.status === 413
                ? res.status(413).json({ error: 'Il file è troppo grande per essere un backup di Tab Manager.' })
                : res.status(500).json({ error: 'Errore imprevisto durante il ripristino.' });
        }
        try {
            return sendPage(req, res, messagePage('Si è verificato un errore', 'Riprova; se succede ancora, chiudi e riapri Tab Manager.'), { code: 500 });
        } catch {
            return res.status(500).type('text').send('Si è verificato un errore.');
        }
    });

    return app;
}
