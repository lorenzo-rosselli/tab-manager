/*
|--------------------------------------------------------------------------
| Copie di sicurezza dell'archivio dei brani
|--------------------------------------------------------------------------
| - Copie automatiche del database nella cartella "Backup", accanto al database
|   (Documenti\Tab Manager\Backup): prima di ogni aggiornamento e prima della disinstallazione.
|   Si tengono le ultime KEEP copie. Le fa il comando "node server/cli.js backup" (server/cli.js).
| - Backup completo da scaricare (menu Opzioni → "Scarica backup"): uno ZIP con tutti i brani in .docx,
|   il database e le istruzioni per il ripristino.
|
| Le copie del database si fanno con "VACUUM INTO" di SQLite: una copia coerente anche se l'app è
| aperta e sta scrivendo, a differenza di una semplice copia del file.
| Lo ZIP si crea con la libreria fflate (la stessa che la libreria "docx" usa per i file .docx).
*/

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { databasePath } from './config.js';
import { db } from './db.js';
import { docxFilename, generateDocx } from './docx.js';
import { allSongs } from './songs.js';

// Quante copie automatiche tenere nella cartella Backup (le più vecchie vengono cancellate).
export const KEEP = 30;

export { databasePath };

// Cartella delle copie automatiche: "Backup", accanto al database.
export function backupFolder() {
    return path.join(path.dirname(databasePath), 'Backup');
}

const pad = (n) => String(n).padStart(2, '0');

// Data e ora locali: "2026-11-25 17-05-12" (seconds = false: "2026-11-25 17-05").
function stamp(date, seconds = true) {
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const time = `${pad(date.getHours())}-${pad(date.getMinutes())}` + (seconds ? `-${pad(date.getSeconds())}` : '');
    return `${day} ${time}`;
}

// Copia coerente del database in target (sovrascrive un file già esistente).
function copyDatabase(target) {
    rmSync(target, { force: true });
    db().prepare('VACUUM INTO ?').run(target);
}

// Tiene solo le ultime KEEP copie automatiche (i nomi iniziano con data e ora: in ordine
// alfabetico sono anche in ordine di tempo).
function prune() {
    const files = readdirSync(backupFolder()).filter((name) => name.endsWith('.sqlite')).sort().reverse();
    for (const old of files.slice(KEEP)) {
        rmSync(path.join(backupFolder(), old), { force: true });
    }
}

/*
| Copia datata del database nella cartella Backup, per esempio
| "2026-11-25 17-05-12 prima dell'aggiornamento.sqlite", e pulizia delle copie più vecchie.
| Restituisce il percorso della copia.
*/
export function snapshot(label) {
    mkdirSync(backupFolder(), { recursive: true });
    const target = path.join(backupFolder(), `${stamp(new Date())} ${label}.sqlite`);
    copyDatabase(target);
    prune();
    return target;
}

// Nome del file ZIP da scaricare, per esempio "Tab Manager backup 2026-11-25 17-05.zip".
export function zipName(date = new Date()) {
    return `Tab Manager backup ${stamp(date, false)}.zip`;
}

// Testo del file LEGGIMI.txt dentro lo ZIP (righe con a capo di Windows, per il Blocco note).
function readme(songs, date) {
    const lines = [
        `Tab Manager - backup del ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} alle ${pad(date.getHours())}:${pad(date.getMinutes())}`,
        '',
        'Contenuto:',
        `- cartella Brani: i ${songs} brani dell'archivio in formato docx, da aprire o stampare anche senza Tab Manager;`,
        "- database.sqlite: l'archivio completo di Tab Manager, con tutta la formattazione.",
        '',
        'Per ripristinare i brani in Tab Manager: menu Opzioni (ingranaggio) > Ripristina backup, e scegli questo ZIP.',
        '',
        'Oppure, a mano (anche su un altro computer):',
        '1. chiudi Tab Manager;',
        "2. apri la cartella Documenti\\Tab Manager (se non c'è, installa prima Tab Manager e aprilo una volta);",
        "3. copia qui il file database.sqlite di questo backup, al posto di quello che c'è già;",
        '4. riapri Tab Manager.',
        '',
        'I .docx servono per leggere e stampare: Tab Manager non li sa rileggere. Per ripristinare serve database.sqlite.',
    ];
    return lines.join('\r\n') + '\r\n';
}

/*
| Backup completo da scaricare (contenuto del file ZIP):
|   Brani/Artista - Titolo.docx   tutti i brani, leggibili e stampabili anche senza l'app
|   database.sqlite               l'archivio completo, da rimettere al suo posto per ripristinare
|   LEGGIMI.txt                   cosa contiene e come si ripristina
*/
export async function backupZip(date = new Date()) {
    const { strToU8, zipSync } = await import('fflate');
    const files = {};

    // I brani in .docx, con nomi diversi anche se due brani hanno lo stesso artista e titolo.
    const used = new Set();
    for (const song of allSongs()) {
        const name = docxFilename(song).replace(/\.docx$/, '');
        let file = name;
        for (let n = 2; used.has(file.toLocaleLowerCase('it')); n++) {
            file = `${name} (${n})`;
        }
        used.add(file.toLocaleLowerCase('it'));
        files[`Brani/${file}.docx`] = new Uint8Array(await generateDocx(song));
    }

    const copy = path.join(tmpdir(), `tab-db-${process.pid}-${Date.now()}.sqlite`);
    try {
        copyDatabase(copy);
        files['database.sqlite'] = new Uint8Array(readFileSync(copy));
    } finally {
        if (existsSync(copy)) {
            rmSync(copy, { force: true });
        }
    }

    files['LEGGIMI.txt'] = strToU8(readme(used.size, date));

    return Buffer.from(zipSync(files, { level: 6, mtime: date }));
}
