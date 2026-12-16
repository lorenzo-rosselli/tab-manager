/*
|--------------------------------------------------------------------------
| Aggiornamenti di Tab Manager, dalle Release pubblicate su GitHub
|--------------------------------------------------------------------------
| Tutto parte da un solo elenco: le Release pubblicate (né bozze né pre-release), scaricate da
| GitHub con una sola chiamata e salvate in storage/app/private/release-notes.json. La più recente
| (per data di pubblicazione) è l'ultima versione. Lo stesso elenco serve a:
| - status() / background(): il pulsante "Aggiornamento disponibile" nell'intestazione. status()
|   legge solo il file (niente rete), così il layout lo mostra già nella pagina; background()
|   aggiorna l'elenco quando ha più di 3 minuti (lo chiama la pagina, in background: appena aperta e
|   poi ogni 3 minuti), con un limite di tempo breve; se GitHub non risponde riprova solo dopo
|   15 minuti. Mentre una ricerca è in corso, le altre richieste non ne fanno partire una seconda.
| - check(): la ricerca a mano (pulsante dell'intestazione o menu Opzioni → "Cerca aggiornamenti"),
|   che scarica sempre l'elenco aggiornato.
| - releases(): la finestra "Info aggiornamenti".
| - saveUpdateNotes(): a fine aggiornamento salva le note della Release installata (le chiede
|   windows\update.ps1 con server/cli.js).
| - requestInstall(): scrive il tag scelto in storage/app/private/update-request.txt. Lo script che
|   ha aperto l'app (windows\tab-manager.ps1) controlla quel file ogni due secondi: quando lo trova
|   chiude la finestra, spegne il server e avvia windows\update.ps1. Il server non avvia programmi
|   di Windows: si limita a lasciare la richiesta.
|
| Le chiamate a GitHub hanno un limite di tempo che vale per tutta la richiesta, compresa la ricerca
| dell'indirizzo di GitHub: senza Internet si arrendono davvero dopo quei secondi. Non bloccano mai
| il server: mentre aspettano, le pagine rispondono normalmente.
*/

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isDevelopment, versionNumber } from './app-version.js';
import { privatePath } from './config.js';
import { notesToHtml } from './update-notes.js';

export const REPOSITORY = 'lorenzo-rosselli/tab-manager';

// Per quanti secondi l'elenco salvato vale senza richiederlo a GitHub (3 minuti).
export const RELEASES_TTL = 180;

// Dopo un tentativo fallito in background, quanti secondi aspettare prima di riprovare (15 minuti).
export const RETRY_AFTER = 900;

// Per quanti secondi vale il segno "ricerca in corso" di background() (30 secondi, più di qualsiasi
// tentativo): se la ricerca si interrompe senza finire, dopo questo tempo se ne può fare un'altra.
export const CHECKING_FOR = 30;

// Limite di tempo delle chiamate a GitHub: breve in background, più lungo quando l'utente aspetta.
const BACKGROUND_TIMEOUT = 3;
const TIMEOUT = 10;

// Forma ammessa per un tag, es. "v1.0.5": il tag finisce nella riga di comando di update.ps1.
const TAG = /^v?\d+(\.\d+)*$/;

export const requestPath = () => privatePath('update-request.txt');
export const releasesPath = () => privatePath('release-notes.json');

const now = () => Math.floor(Date.now() / 1000);

// L'elenco salvato ({ fetched_at?, failed_at?, checking_at?, releases }), oppure null.
function saved() {
    try {
        const data = JSON.parse(readFileSync(releasesPath(), 'utf8'));
        return data && Array.isArray(data.releases) ? data : null;
    } catch {
        return null;
    }
}

function save(data) {
    try {
        mkdirSync(path.dirname(releasesPath()), { recursive: true });
        writeFileSync(releasesPath(), JSON.stringify(data));
    } catch {
        // al prossimo giro si riprova
    }
}

/*
| Fra quanti secondi l'elenco va riscaricato: 3 minuti dopo il download, oppure 15 minuti dopo un
| tentativo fallito più recente del download; mai mentre un'altra ricerca è in corso (al massimo
| 30 secondi). 0 = subito.
*/
function refreshIn(data) {
    let due = Number(data?.fetched_at ?? 0) + RELEASES_TTL;
    if (data?.failed_at !== undefined && data.failed_at > (data.fetched_at ?? 0)) {
        due = Number(data.failed_at) + RETRY_AFTER;
    }
    if (data?.checking_at !== undefined) {
        due = Math.max(due, Number(data.checking_at) + CHECKING_FOR);
    }
    return Math.max(0, due - now());
}

// La Release più recente dell'elenco (è già ordinato), oppure null.
const latest = (releases) => releases?.[0] ?? null;

/*
| Scarica da GitHub le Release pubblicate (fino a 100: né bozze né pre-release, con tag fatto di
| numeri e punti), le ordina dalla più recente e le salva. Se GitHub non risponde lancia un errore.
*/
async function download(timeout) {
    const response = await fetch(`https://api.github.com/repos/${REPOSITORY}/releases?per_page=100`, {
        headers: { 'User-Agent': 'TabManager', Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(timeout * 1000),
    });
    if (!response.ok) {
        throw new Error(`GitHub: ${response.status}`);
    }
    const list = await response.json();

    const releases = [];
    for (const release of Array.isArray(list) ? list : []) {
        const tag = String(release?.tag_name ?? '').trim();
        if (release?.draft || release?.prerelease || !TAG.test(tag)) {
            continue;
        }
        releases.push({
            tag,
            version: tag.replace(/^[vV]+/, ''),
            date: typeof release.published_at === 'string' ? release.published_at : null,
            notes: String(release.body ?? ''),
        });
    }

    // Dalla più recente: la prima è l'ultima versione.
    releases.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));

    const data = { fetched_at: now(), releases };
    save(data);
    return data;
}

/*
| Stato del pulsante "Aggiornamento disponibile", solo dal file salvato (nessuna chiamata a GitHub):
| show = mostrarlo (sempre sul computer di sviluppo, così si può provare), version = ultima versione,
| refreshIn = fra quanti secondi la pagina deve chiedere di aggiornare l'elenco (0 = subito).
*/
export function status() {
    const data = saved();
    const last = latest(data?.releases);
    return {
        show: isDevelopment() || (last !== null && last.version !== versionNumber()),
        version: last?.version ?? null,
        refreshIn: refreshIn(data),
    };
}

/*
| Controllo in background: se l'elenco ha più di 3 minuti (e non c'è stato un errore negli ultimi
| 15 minuti né c'è un'altra ricerca in corso) lo riscarica, con il limite di tempo breve. Non dà mai
| errore: un errore si annota nel file e il pulsante resta com'era. Restituisce lo stato aggiornato.
*/
export async function background() {
    const data = saved();
    if (refreshIn(data) === 0) {
        // Segno "ricerca in corso" prima di chiamare GitHub: una richiesta che arriva nel frattempo
        // (un'altra finestra, una pagina appena aperta) non ne fa partire una seconda.
        // Il download riuscito riscrive il file senza il segno; un errore lo sostituisce con failed_at.
        save({ ...(data ?? { releases: [] }), checking_at: now() });
        try {
            await download(BACKGROUND_TIMEOUT);
        } catch {
            const { checking_at: _ignored, ...previous } = data ?? { releases: [] };
            save({ ...previous, failed_at: now() });
        }
    }
    return status();
}

/*
| Ricerca a mano: riscarica sempre l'elenco (se GitHub non risponde lancia un errore) e dice versione
| installata e ultima (senza la "v"), tag dell'ultima, se c'è un aggiornamento e se è il computer di
| sviluppo (dove si aggiorna con git, non da qui).
*/
export async function check() {
    const last = latest((await download(TIMEOUT)).releases);
    const current = versionNumber();
    return {
        current,
        latest: last?.version ?? null,
        tag: last?.tag ?? null,
        // Senza version.txt (installazione mai aggiornata) la versione è sconosciuta: si propone l'ultima.
        available: last !== null && last.version !== current,
        development: isDevelopment(),
    };
}

const pad = (n) => String(n).padStart(2, '0');

/*
| Tutte le Release, dalla più recente, per la finestra "Info aggiornamenti": versione, data, note già
| in HTML sicuro e se è quella installata. Usa l'elenco salvato se ha meno di 3 minuti, altrimenti lo
| riscarica; senza Internet usa l'ultimo salvato (offline = vero). Se non c'è nessun elenco lancia
| un errore.
*/
export async function releases() {
    let data = saved();
    let offline = false;

    if (!data || data.fetched_at === undefined || data.fetched_at < now() - RELEASES_TTL) {
        try {
            data = await download(TIMEOUT);
        } catch (error) {
            if (!data || data.fetched_at === undefined) {
                throw error;
            }
            offline = true;
        }
    }

    const current = versionNumber();
    return {
        offline,
        releases: data.releases.map((release) => {
            const date = release.date ? new Date(release.date) : null;
            return {
                version: release.version,
                date: date && !Number.isNaN(date.getTime())
                    ? `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
                    : null,
                notes: notesToHtml(release.notes),
                installed: release.version === current,
            };
        }),
    };
}

/*
| Note della Release appena installata, per la finestra "Tab-Manager aggiornato alla versione …!": le
| scarica da GitHub (al massimo 10 secondi) e le scrive con il tag in storage/app/private/update-notes.json,
| che pullNotes() (update-notes.js) legge alla prima pagina. Se GitHub non risponde il file si scrive lo
| stesso, con le note vuote (la finestra compare con il solo titolo). La chiama windows\update.ps1 alla fine
| dell'aggiornamento, con "node server/cli.js save-update-notes --tag=<tag>". Vero se ha trovato le note.
*/
export async function saveUpdateNotes(tag) {
    if (!TAG.test(tag)) {
        throw new Error(`Tag non valido: ${tag}`);
    }
    let notes = '';
    try {
        const response = await fetch(`https://api.github.com/repos/${REPOSITORY}/releases/tags/${tag}`, {
            headers: { 'User-Agent': 'TabManager', Accept: 'application/vnd.github+json' },
            signal: AbortSignal.timeout(TIMEOUT * 1000),
        });
        if (response.ok) {
            notes = String((await response.json())?.body ?? '');
        }
    } catch {
        // senza note: la finestra mostra solo il titolo
    }
    const file = privatePath('update-notes.json');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ version: tag, notes }));
    return notes.trim() !== '';
}

// Lascia la richiesta di installare tag a windows\tab-manager.ps1.
export function requestInstall(tag) {
    if (!TAG.test(tag)) {
        throw new Error(`Tag non valido: ${tag}`);
    }
    mkdirSync(path.dirname(requestPath()), { recursive: true });
    writeFileSync(requestPath(), tag);
}
