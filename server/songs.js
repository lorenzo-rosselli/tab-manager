/*
|--------------------------------------------------------------------------
| Brani: costanti del foglio e accesso all'archivio
|--------------------------------------------------------------------------
| Le costanti sono usate dal form (barra di formattazione), dalla lettura del foglio
| (tab-document.js) e dal file .docx (docx.js).
| Un brano letto dall'archivio è un oggetto con: id, artist, title, band, instrument, strings (numero di corde),
| tuning (chiave dell'accordatura, vedi instrument.js),
| show_instrument e show_band (vero/falso), tab (il foglio, già decodificato dal JSON),
| created_at e updated_at.
*/

import { db, timestamp } from './db.js';
import { INSTRUMENTS } from './instrument.js';

// Font della barra: tutti monospaziati, così le colonne della tabulatura restano allineate.
export const FONTS = ['Lucida Console', 'Courier New', 'Consolas'];

// Dimensioni della barra, in punti.
export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20];

export const ALIGNMENTS = { left: 'Allinea a sinistra', center: 'Centra', right: 'Allinea a destra' };

// Tavolozza del colore del testo (colori standard). Senza colore il testo è "Automatico"
// (nero). Il testo incollato può avere anche altri colori: il foglio ammette qualsiasi #RRGGBB.
export const TEXT_COLORS = {
    '#C00000': 'Rosso scuro',
    '#FF0000': 'Rosso',
    '#FFC000': 'Arancione',
    '#00B050': 'Verde',
    '#00B0F0': 'Azzurro',
    '#0070C0': 'Blu',
    '#002060': 'Blu scuro',
    '#7030A0': 'Viola',
    '#7F7F7F': 'Grigio',
};

// Colori dell'evidenziatore: valore => [nome mostrato, nome dell'evidenziatore nel formato .docx].
// Il formato .docx ammette solo una tavolozza fissa di evidenziatori, quindi si usano quelli.
export const HIGHLIGHTS = {
    '#FFFF00': ['Giallo', 'yellow'],
    '#00FF00': ['Verde', 'green'],
    '#00FFFF': ['Turchese', 'cyan'],
    '#FF00FF': ['Rosa', 'magenta'],
    '#FF0000': ['Rosso', 'red'],
    '#C0C0C0': ['Grigio chiaro', 'lightGray'],
};

// Formattazione del testo che non ne ha una propria.
export const DEFAULT_FONT = 'Lucida Console';
export const DEFAULT_FONT_SIZE = 12;

// Colonne ordinabili dell'elenco: chiave usata nell'indirizzo => [colonna dell'archivio, etichetta].
export const SORTABLE = {
    artist: ['artist', 'Artista originale'],
    title: ['title', 'Titolo'],
    band: ['band', 'Il mio gruppo'],
    instrument: ['instrument', 'Strumento'],
    date: ['updated_at', 'Data ultimo aggiornamento'],
};

// Riga dell'archivio → brano.
function toSong(row) {
    if (!row) {
        return null;
    }
    let tab = null;
    try {
        tab = JSON.parse(row.tab);
    } catch {
        // foglio illeggibile: resta null (pagina vuota)
    }
    return {
        ...row,
        strings: row.strings === null ? null : Number(row.strings),
        show_instrument: Boolean(row.show_instrument),
        show_band: Boolean(row.show_band),
        tab,
    };
}

export function findSong(id) {
    if (!/^\d+$/.test(String(id))) {
        return null;
    }
    return toSong(db().prepare('SELECT * FROM "songs" WHERE "id" = ?').get(Number(id)));
}

/*
| Elenco dei brani, con ricerca e ordinamento:
| - search: il testo deve comparire nel titolo, nell'artista, nel gruppo o nel nome dello strumento.
|   Lo strumento è salvato come "bass"/"guitar"/...: si cercano gli strumenti il cui nome italiano
|   contiene il testo e si filtra sui loro valori ("basso", "chit", "accordi"; "voce" trova sia la
|   voce sia voce + accordi);
|   "%", "_" e "\" sono caratteri come gli altri: in LIKE si fanno precedere da "\" (ESCAPE '\');
| - sorts: { colonna: 'asc' | 'desc' } nell'ordine di priorità. Senza ordinamenti: dal brano
|   aggiornato più di recente.
*/
export function listSongs({ search = '', sorts = {} } = {}) {
    const where = [];
    const params = [];

    if (search !== '') {
        const like = `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
        const conditions = ['"title" LIKE ? ESCAPE \'\\\'', '"artist" LIKE ? ESCAPE \'\\\'', '"band" LIKE ? ESCAPE \'\\\''];
        params.push(like, like, like);
        const needle = search.toLocaleLowerCase('it');
        const instruments = INSTRUMENTS
            .filter((instrument) => instrument.label.toLocaleLowerCase('it').includes(needle))
            .map((instrument) => instrument.value);
        if (instruments.length) {
            conditions.push(`"instrument" IN (${instruments.map(() => '?').join(', ')})`);
            params.push(...instruments);
        }
        where.push(`(${conditions.join(' OR ')})`);
    }

    const order = Object.entries(sorts).map(([key, direction]) => `"${SORTABLE[key][0]}" ${direction === 'desc' ? 'DESC' : 'ASC'}`);
    if (order.length === 0) {
        order.push('"updated_at" DESC');
    }

    const sql = `SELECT * FROM "songs"${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order.join(', ')}`;
    return db().prepare(sql).all(...params).map(toSong);
}

// Tutti i brani per artista e titolo (backup).
export function allSongs() {
    return db().prepare('SELECT * FROM "songs" ORDER BY "artist" ASC, "title" ASC').all().map(toSong);
}

const COLUMNS = ['title', 'artist', 'band', 'instrument', 'strings', 'tuning', 'show_instrument', 'show_band', 'tab'];

function values(data) {
    return COLUMNS.map((column) => {
        const value = data[column];
        if (column === 'tab') {
            return JSON.stringify(value);
        }
        if (column === 'show_instrument' || column === 'show_band') {
            return value ? 1 : 0;
        }
        return value ?? null;
    });
}

export function createSong(data) {
    const now = timestamp();
    const result = db()
        .prepare(`INSERT INTO "songs" (${COLUMNS.map((c) => `"${c}"`).join(', ')}, "created_at", "updated_at") VALUES (${COLUMNS.map(() => '?').join(', ')}, ?, ?)`)
        .run(...values(data), now, now);
    return Number(result.lastInsertRowid);
}

/*
| Aggiorna un brano. La data dell'ultimo aggiornamento cambia solo se è cambiato qualcosa,
| così un salvataggio senza modifiche non sposta il brano in cima all'elenco.
*/
export function updateSong(song, data) {
    const before = values(song);
    const after = values(data);
    if (before.every((value, index) => value === after[index])) {
        return;
    }
    db()
        .prepare(`UPDATE "songs" SET ${COLUMNS.map((c) => `"${c}" = ?`).join(', ')}, "updated_at" = ? WHERE "id" = ?`)
        .run(...after, timestamp(), song.id);
}

export function deleteSong(id) {
    db().prepare('DELETE FROM "songs" WHERE "id" = ?').run(id);
}

// Id validi e senza doppioni, nell'ordine dato (le spunte della Libreria arrivano come testo): ["3", "x", "3", "7"] → [3, 7].
function cleanIds(ids) {
    return [...new Set([].concat(ids).map(String).filter((id) => /^\d+$/.test(id)).map(Number))];
}

/*
| Brani selezionati con le spunte della Libreria, nell'ordine di selezione (l'ordine degli id).
| Gli id che non esistono si ignorano. Gli id passano come un solo parametro JSON (json_each), così non
| c'è un limite al loro numero.
*/
export function findSongs(ids) {
    const list = cleanIds(ids);
    if (list.length === 0) {
        return [];
    }
    const rows = db().prepare('SELECT * FROM "songs" WHERE "id" IN (SELECT "value" FROM json_each(?))').all(JSON.stringify(list));
    const byId = new Map(rows.map((row) => [Number(row.id), row]));
    return list.filter((id) => byId.has(id)).map((id) => toSong(byId.get(id)));
}

// Elimina i brani selezionati, tutti insieme (una sola istruzione: o tutti o nessuno). Restituisce quanti.
export function deleteSongs(ids) {
    const list = cleanIds(ids);
    if (list.length === 0) {
        return 0;
    }
    return Number(db().prepare('DELETE FROM "songs" WHERE "id" IN (SELECT "value" FROM json_each(?))').run(JSON.stringify(list)).changes);
}

// Id di tutti i brani dell'archivio: la Libreria li usa per togliere dalla selezione i brani eliminati.
export function songIds() {
    return db().prepare('SELECT "id" FROM "songs" ORDER BY "id"').all().map((row) => Number(row.id));
}
