/*
|--------------------------------------------------------------------------
| Rotte dell'app (Express)
|--------------------------------------------------------------------------
|   GET    /                     → /songs
|   GET    /songs                Libreria (?q= ricerca, ?sort= ordinamento)
|   GET    /songs/create         form nuovo brano
|   POST   /songs                salva un brano nuovo
|   GET    /songs/:id            anteprima del foglio
|   GET    /songs/:id/edit       form di modifica
|   PUT    /songs/:id            salva le modifiche
|   DELETE /songs/:id            elimina il brano
|   GET    /songs/:id/docx       scarica il .docx
|   GET    /songs/:id/pdf        scarica il .pdf (lo crea Edge senza finestra, vedi pdf.js)
|   GET    /songs/:id/print      pagina di stampa del foglio (aperta dal pulsante "Stampa")
|   GET    /songs/:id/stand      modalità leggio (il foglio grande, che scorre da solo)
|   GET    /selection/print      pagina di stampa dei brani selezionati nella Libreria (?ids=3,1,2, in quell'ordine)
|   GET    /selection/pdf        un solo .pdf con i brani selezionati (con un solo brano: il suo .pdf)
|   GET    /selection/docx       ZIP con i .docx dei brani selezionati (con un solo brano: il suo .docx)
|   DELETE /selection            elimina i brani selezionati (campi ids e back)
|   GET    /backup               scarica lo ZIP di backup (tutti i brani in .docx + database)
|   POST   /backup/restore       ripristina un backup (ZIP o .sqlite nel corpo della richiesta; JSON)
|   GET    /theme/sync           ricopia il tema del cookie nel file della finestrella di avvio (204)
|   GET    /updates/check        cerca su GitHub una Release più nuova (JSON)
|   POST   /updates/install      chiede di installare l'ultima Release (JSON)
|   GET    /updates/refresh      controllo in background per il pulsante "Aggiornamento disponibile" (JSON)
|   GET    /updates/notes        tutte le Release con le note, per "Info aggiornamenti" (JSON)
|
| I form HTML inviano solo GET e POST: PUT e DELETE arrivano come POST con il campo nascosto
| _method (vedi methodOverride in app.js).
*/

import express, { Router } from 'express';
import { syncTheme } from './app-theme.js';
import { windowTitle } from './app-version.js';
import { backupZip, zipName } from './backup.js';
import { RestoreError, restoreBackup } from './restore.js';
import { docxFilename, generateDocx } from './docx.js';
import { selectionFilename, selectionZip } from './selection.js';
import { flash, pullFlash } from './flash.js';
import { generatePdf, pdfFilename } from './pdf.js';
import { createSong, deleteSong, deleteSongs, findSong, findSongs, listSongs, songIds, SORTABLE, updateSong } from './songs.js';
import * as updates from './update-checker.js';
import { pullNotes } from './update-notes.js';
import { cleanInput, validateSong } from './validation.js';
import { formPage } from './views/form.js';
import { layout } from './views/layout.js';
import { indexPage, indexUrl, messagePage, printPage, showPage, standPage } from './views/songs.js';

/*
| Pagina completa: contenuto + struttura comune. A ogni pagina: note dell'ultimo aggiornamento
| (una volta sola), titolo della finestra, stato del pulsante "Aggiornamento disponibile" (solo dal
| file salvato, senza chiamare GitHub) e copia del tema per la finestrella di avvio.
*/
export function sendPage(req, res, content, { formPage: isForm = false, status = null, code = 200 } = {}) {
    const theme = req.cookies.theme;
    syncTheme(theme);
    res.status(code).type('html').send(String(layout({
        title: windowTitle(),
        dark: theme !== 'light',
        formPage: isForm,
        updateStatus: updates.status(),
        updateNotes: pullNotes(),
        status,
    }, content)));
}

export function notFound(req, res) {
    sendPage(req, res, messagePage('Pagina non trovata', 'Il brano o la pagina che cerchi non esiste.'), { code: 404 });
}

/*
| Ordinamento dell'elenco: "artist,-title" diventa { artist: 'asc', title: 'desc' } (il "-" vuol dire
| decrescente). Le chiavi sconosciute o ripetute vengono ignorate.
*/
function parseSorts(param) {
    const sorts = {};
    for (let item of String(param).split(',')) {
        item = item.trim();
        const key = item.replace(/^-+/, '');
        if (Object.hasOwn(SORTABLE, key) && !Object.hasOwn(sorts, key)) {
            sorts[key] = item.startsWith('-') ? 'desc' : 'asc';
        }
    }
    return sorts;
}

// L'inverso: { artist: 'asc', title: 'desc' } diventa "artist,-title".
const sortParam = (sorts) => Object.entries(sorts).map(([key, direction]) => (direction === 'desc' ? '-' : '') + key).join(',');

/*
| Intestazioni della tabella: per ogni colonna l'etichetta, lo stato attuale (direzione e posizione)
| e il link del clic successivo: crescente → decrescente → tolta.
*/
function sortColumns(sorts, search) {
    const keys = Object.keys(sorts);
    return Object.entries(SORTABLE).map(([key, [, label]]) => {
        const next = { ...sorts };
        const current = sorts[key] ?? null;
        let hint;
        if (current === null) {
            next[key] = 'asc';
            hint = `Ordina per ${label} (crescente)`;
        } else if (current === 'asc') {
            next[key] = 'desc';
            hint = `Ordina per ${label} (decrescente)`;
        } else {
            delete next[key];
            hint = `Togli l'ordinamento per ${label}`;
        }
        return {
            label,
            url: indexUrl({ q: search, sort: sortParam(next) }),
            hint,
            direction: current,
            position: keys.includes(key) ? keys.indexOf(key) + 1 : null,
        };
    });
}

// Gestori asincroni: un errore va al gestore degli errori di app.js.
const run = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

/*
| Brani selezionati con le spunte della Libreria (resources/js/library.js): ?ids=3,1,2, nell'ordine di
| selezione. Gli id che non esistono si ignorano; nessun brano: pagina "non trovata".
*/
function withSelection(handler) {
    return run((req, res, next) => {
        const songs = findSongs(String(req.query.ids ?? '').split(','));
        return songs.length ? handler(req, res, songs, next) : notFound(req, res);
    });
}

const songTitle = (song) => `${song.artist} - ${song.title}`;
const selectionPrintPath = (songs) => `/selection/print?ids=${songs.map((song) => song.id).join(',')}`;

// Il brano dell'indirizzo (:id), oppure la pagina "non trovata".
function withSong(handler) {
    return run((req, res, next) => {
        const song = findSong(req.params.id);
        return song ? handler(req, res, song, next) : notFound(req, res);
    });
}

/*
| Salvataggio (nuovo brano o modifica): se i dati non vanno bene si torna al form, che mostra di
| nuovo i campi inviati e gli errori; se vanno bene si va all'anteprima con un messaggio.
*/
function save(req, res, song) {
    const input = cleanInput(req.body);
    const { errors, data } = validateSong(input);

    if (data === null) {
        // Si rimostrano solo i campi davvero inviati (per gli altri valgono i valori del brano).
        const old = Object.fromEntries(Object.entries(input).filter(([field]) => Object.hasOwn(req.body ?? {}, field)));
        flash(res, { old, errors });
        return res.redirect(song ? `/songs/${song.id}/edit` : '/songs/create');
    }

    if (song) {
        updateSong(song, data);
        flash(res, { status: 'Modifiche salvate.' });
        return res.redirect(`/songs/${song.id}`);
    }
    const id = createSong(data);
    flash(res, { status: 'Brano salvato.' });
    return res.redirect(`/songs/${id}`);
}

export function routes() {
    const router = Router();

    router.get('/', (req, res) => res.redirect('/songs'));

    router.get('/songs', (req, res) => {
        const search = String(req.query.q ?? '').trim();
        const sorts = parseSorts(req.query.sort ?? '');
        const { status } = pullFlash(req, res);
        sendPage(req, res, indexPage({
            songs: listSongs({ search, sorts }),
            allIds: songIds(),
            search,
            sortParam: sortParam(sorts),
            columns: sortColumns(sorts, search),
        }), { status });
    });

    router.get('/songs/create', (req, res) => {
        const { old = null, errors = {} } = pullFlash(req, res);
        sendPage(req, res, formPage({ song: null, old, errors }), { formPage: true });
    });

    router.post('/songs', (req, res) => save(req, res, null));

    router.get('/songs/:id', withSong((req, res, song) => {
        const { status } = pullFlash(req, res);
        sendPage(req, res, showPage(song), { status });
    }));

    router.get('/songs/:id/edit', withSong((req, res, song) => {
        const { old = null, errors = {} } = pullFlash(req, res);
        sendPage(req, res, formPage({ song, old, errors }), { formPage: true });
    }));

    router.put('/songs/:id', withSong((req, res, song) => save(req, res, song)));

    router.delete('/songs/:id', withSong((req, res, song) => {
        deleteSong(song.id);
        flash(res, { status: 'Brano eliminato.' });
        res.redirect('/songs');
    }));

    router.get('/songs/:id/docx', withSong(async (req, res, song) => {
        const buffer = await generateDocx(song);
        res.attachment(docxFilename(song))
            .type('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
            .send(buffer);
    }));

    router.get('/songs/:id/pdf', withSong(async (req, res, song) => {
        const buffer = await generatePdf(`/songs/${song.id}/print`);
        res.attachment(pdfFilename(song)).type('application/pdf').send(buffer);
    }));

    router.get('/songs/:id/print', withSong((req, res, song) => {
        res.type('html').send(String(printPage([song], songTitle(song))));
    }));

    // Modalità leggio: pagina a sé, senza la struttura comune (niente intestazione né messaggi).
    router.get('/songs/:id/stand', withSong((req, res, song) => {
        res.type('html').send(String(standPage(song, windowTitle())));
    }));

    // Brani selezionati nella Libreria: una sola stampa, un solo .pdf o uno ZIP di .docx, nell'ordine di selezione.
    router.get('/selection/print', withSelection((req, res, songs) => {
        const title = songs.length === 1 ? songTitle(songs[0]) : selectionFilename('pdf').replace(/\.pdf$/, '');
        res.type('html').send(String(printPage(songs, title)));
    }));

    router.get('/selection/pdf', withSelection(async (req, res, songs) => {
        const buffer = await generatePdf(selectionPrintPath(songs));
        res.attachment(songs.length === 1 ? pdfFilename(songs[0]) : selectionFilename('pdf')).type('application/pdf').send(buffer);
    }));

    router.get('/selection/docx', withSelection(async (req, res, songs) => {
        if (songs.length === 1) {
            return res.attachment(docxFilename(songs[0]))
                .type('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
                .send(await generateDocx(songs[0]));
        }
        const date = new Date();
        return res.attachment(selectionFilename('zip', date)).type('application/zip').send(await selectionZip(songs, date));
    }));

    // Elimina i brani selezionati (conferma nella Libreria) e torna alla Libreria com'era (campo back:
    // l'indirizzo della Libreria con ricerca e ordinamento; un altro indirizzo non si segue).
    router.delete('/selection', (req, res) => {
        const deleted = deleteSongs(String(req.body?.ids ?? '').split(','));
        if (deleted > 0) {
            flash(res, { status: deleted === 1 ? 'Brano eliminato.' : `${deleted} brani eliminati.` });
        }
        const back = String(req.body?.back ?? '');
        res.redirect(/^\/songs(\?[^\\]*)?$/.test(back) ? back : '/songs');
    });

    router.get('/backup', run(async (req, res) => {
        const date = new Date();
        const buffer = await backupZip(date);
        res.attachment(zipName(date)).type('application/zip').send(buffer);
    }));

    // Ripristino: il file arriva così com'è nel corpo della richiesta (application/octet-stream), senza
    // librerie per i form con file. Risposta JSON: { songs, redirect } oppure { error } (422).
    router.post('/backup/restore', express.raw({ type: 'application/octet-stream', limit: '500mb' }), run(async (req, res) => {
        try {
            const { songs } = await restoreBackup(req.body);
            flash(res, { status: `Backup ripristinato: ${songs} ${songs === 1 ? 'brano' : 'brani'}.` });
            res.json({ songs, redirect: '/songs' });
        } catch (error) {
            if (error instanceof RestoreError) {
                return res.status(422).json({ error: error.message });
            }
            throw error;
        }
    }));

    router.get('/theme/sync', (req, res) => {
        syncTheme(req.cookies.theme);
        res.status(204).end();
    });

    // "Cerca aggiornamenti" (pulsante dell'intestazione e menu Opzioni).
    router.get('/updates/check', run(async (req, res) => {
        try {
            res.json(await updates.check());
        } catch {
            res.status(502).json({ error: 'GitHub non risponde.' }); // niente Internet o GitHub irraggiungibile
        }
    }));

    // L'utente ha risposto "Sì": si ricontrolla l'ultima Release (il browser non sceglie il tag) e si
    // lascia la richiesta a windows\tab-manager.ps1, che chiude l'app e avvia l'aggiornamento.
    router.post('/updates/install', run(async (req, res) => {
        let result;
        try {
            result = await updates.check();
        } catch {
            return res.status(502).json({ error: 'GitHub non risponde.' });
        }
        if (result.development) {
            return res.status(403).json({ error: 'Sul computer di sviluppo si aggiorna con git.' });
        }
        if (!result.available) {
            return res.status(409).json({ error: 'Nessun aggiornamento disponibile.' });
        }
        updates.requestInstall(result.tag);
        return res.json({ version: result.latest });
    }));

    // Controllo in background (appena aperta la pagina e poi ogni 3 minuti): non dà mai errore.
    router.get('/updates/refresh', run(async (req, res) => {
        res.json(await updates.background());
    }));

    // Menu Opzioni → "Info aggiornamenti": tutte le Release con le loro note.
    router.get('/updates/notes', run(async (req, res) => {
        try {
            res.json(await updates.releases());
        } catch {
            res.status(502).json({ error: 'GitHub non risponde.' }); // niente Internet e nessuna copia salvata
        }
    }));

    return router;
}
