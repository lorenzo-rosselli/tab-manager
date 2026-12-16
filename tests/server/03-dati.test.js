/*
| Specifiche: docs/03-server-e-dati.md, §1 "Modello dati" (tabella songs, migrazioni, brani,
| foglio lato server, strumenti).
*/

import { app, tempDir, doc, p, pageBreak, text, songData, appFile } from './helpers.js';
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const { db, migrate, timestamp, transaction } = await app('server/db.js');
const {
    FONTS, FONT_SIZES, ALIGNMENTS, TEXT_COLORS, HIGHLIGHTS, DEFAULT_FONT, DEFAULT_FONT_SIZE, SORTABLE,
    findSong, listSongs, allSongs, createSong, updateSong, deleteSong,
} = await app('server/songs.js');
const { emptyDocument, paragraphs, hexColor, hasText, toHtml } = await app('server/tab-document.js');
const { INSTRUMENTS, findInstrument, instrumentLabel, findTuning, defaultTuning, tuningLabel, tuningDescription, tuningGroups } = await app('server/instrument.js');

const MIGRATIONS = [
    '2026_11_24_182440_create_songs_table',
    '2026_11_25_150000_add_strings_to_songs_table',
    '2026_11_26_150000_keep_existing_songs_at_10pt',
    '2026_12_13_000000_drop_unused_tables',
    '2026_12_16_000000_add_tuning_to_songs_table',
];

before(() => migrate());

const clear = () => db().exec('DELETE FROM songs');

describe('03 §1 Tabella songs e migrazioni', () => {
    test('03 §1 la tabella songs ha tutte le colonne del modello dati', () => {
        const columns = db().prepare('PRAGMA table_info(songs)').all().map((column) => column.name);
        for (const name of ['id', 'title', 'artist', 'band', 'instrument', 'show_instrument', 'show_band', 'tab', 'created_at', 'updated_at', 'strings', 'tuning']) {
            assert.ok(columns.includes(name), `manca la colonna ${name}`);
        }
        assert.deepEqual(columns.slice(-2), ['strings', 'tuning'], '"strings" e "tuning" sono aggiunte in fondo dalla seconda e dalla quinta migrazione');
    });

    test('03 §1 show_instrument e show_band valgono 0 se non indicati', () => {
        clear();
        db().prepare("INSERT INTO songs (title, artist, instrument, tab) VALUES ('t', 'a', 'bass', '{}')").run();
        const row = db().prepare('SELECT show_instrument, show_band FROM songs').get();
        assert.equal(row.show_instrument, 0);
        assert.equal(row.show_band, 0);
    });

    test('03 §1 la tabella migrations ricorda le cinque migrazioni, nell\'ordine dell\'elenco', () => {
        const names = db().prepare('SELECT migration FROM migrations ORDER BY id').all().map((row) => row.migration);
        assert.deepEqual(names, MIGRATIONS);
    });

    test('03 §1 le migrazioni già eseguite non si ripetono (i brani restano)', () => {
        clear();
        createSong(songData());
        migrate();
        migrate();
        assert.equal(db().prepare('SELECT COUNT(*) AS n FROM migrations').get().n, MIGRATIONS.length);
        assert.equal(allSongs().length, 1);
    });

    test('03 §1 la connessione ha foreign_keys attivo e busy_timeout = 5000', () => {
        assert.equal(db().prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
        assert.equal(Object.values(db().prepare('PRAGMA busy_timeout').get())[0], 5000);
    });

    test('03 §1 timestamp() dà l\'ora in UTC nella forma AAAA-MM-GG HH:MM:SS', () => {
        assert.equal(timestamp(new Date(Date.UTC(2026, 0, 2, 3, 4, 5))), '2026-01-02 03:04:05');
    });

    test('03 §1 transaction(): o tutte le operazioni o nessuna', () => {
        clear();
        assert.throws(() => transaction(() => {
            createSong(songData());
            throw new Error('a metà');
        }));
        assert.equal(allSongs().length, 0);
    });
});

describe('03 §1 Migrazioni 3, 4 e 5 su un archivio vecchio', () => {
    // Archivio come prima delle migrazioni 3 e 4: songs con strings, solo le prime due migrazioni registrate,
    // e alcune tabelle di servizio che l'app non usa.
    function oldArchive(file) {
        const old = new DatabaseSync(file);
        old.exec(`
            CREATE TABLE migrations (id integer primary key autoincrement, migration varchar not null, batch integer not null);
            INSERT INTO migrations (migration, batch) VALUES ('${MIGRATIONS[0]}', 1), ('${MIGRATIONS[1]}', 1);
            CREATE TABLE songs (id integer primary key autoincrement, title varchar not null, artist varchar not null,
                band varchar, instrument varchar not null, show_instrument tinyint(1) not null default 0,
                show_band tinyint(1) not null default 0, tab text not null, created_at datetime, updated_at datetime, strings integer);
            CREATE TABLE users (id integer primary key);
            CREATE TABLE cache (key varchar primary key);
            CREATE TABLE jobs (id integer primary key);
            INSERT INTO migrations (migration, batch) VALUES ('0001_01_01_000000_create_users_table', 1);
        `);
        return old;
    }

    test('03 §1 migrazione 4 e migrazione 3, eseguite con migrate() su un archivio vecchio', async () => {
        // config.js legge DB_DATABASE una volta sola: per un archivio diverso serve un processo a parte.
        const { execFileSync } = await import('node:child_process');
        const file = path.join(tempDir, 'vecchio2.sqlite');
        const old = oldArchive(file);
        const sheet = doc(p('senza dimensione'), p([text('con 14', { size: '14pt' })]), p());
        old.prepare("INSERT INTO songs (title, artist, instrument, tab, created_at, updated_at) VALUES ('t', 'a', 'bass', ?, '2026-01-01 10:00:00', '2026-01-01 10:00:00')")
            .run(JSON.stringify(sheet));
        old.close();

        execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', appFile('server', 'cli.js'), 'migrate'],
            { env: { ...process.env, DB_DATABASE: file }, stdio: 'pipe' });

        const after = new DatabaseSync(file, { readOnly: true });
        const tables = after.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name);
        for (const name of ['users', 'cache', 'jobs']) {
            assert.ok(!tables.includes(name), `la tabella ${name} doveva essere tolta`);
        }
        const migrations = after.prepare('SELECT migration FROM migrations ORDER BY id').all().map((row) => row.migration);
        assert.ok(!migrations.some((name) => name.startsWith('0001_01_01_000000_create_users_table')), 'le righe delle tabelle tolte spariscono da migrations');
        assert.deepEqual(migrations, MIGRATIONS);

        const row = after.prepare('SELECT tab, updated_at FROM songs').get();
        after.close();
        const [first, second, empty] = JSON.parse(row.tab).content;
        const size = (node) => node.content[0].marks?.find((mark) => mark.type === 'textStyle')?.attrs.fontSize;
        assert.equal(size(first), '10pt');
        assert.equal(size(second), '14pt', 'la dimensione propria resta');
        assert.equal(empty.attrs?.fontSize, '10pt');
        assert.equal(row.updated_at, '2026-01-01 10:00:00');
    });

    test('03 §1 migrazione 5: i brani con il numero di corde prendono l\'accordatura standard; la voce nessuna; updated_at non cambia', async () => {
        const { execFileSync } = await import('node:child_process');
        const file = path.join(tempDir, 'vecchio5.sqlite');
        const old = oldArchive(file);
        const insert = old.prepare("INSERT INTO songs (title, artist, instrument, strings, tab, updated_at) VALUES (?, 'a', ?, ?, '{}', '2026-01-01 10:00:00')");
        insert.run('basso4', 'bass', 4);
        insert.run('basso5', 'bass', 5);
        insert.run('chitarra', 'guitar', 6);
        insert.run('voce', 'voice', null);
        insert.run('senza corde', 'bass', null);
        old.close();

        execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', appFile('server', 'cli.js'), 'migrate'],
            { env: { ...process.env, DB_DATABASE: file }, stdio: 'pipe' });

        const after = new DatabaseSync(file, { readOnly: true });
        const rows = Object.fromEntries(after.prepare('SELECT title, tuning, updated_at FROM songs').all().map((row) => [row.title, row]));
        after.close();
        assert.equal(rows.basso4.tuning, '4-standard');
        assert.equal(rows.basso5.tuning, '5-standard');
        assert.equal(rows.chitarra.tuning, '6-standard');
        assert.equal(rows.voce.tuning, null);
        assert.equal(rows['senza corde'].tuning, null, 'senza numero di corde il form propone la standard');
        assert.equal(rows.basso4.updated_at, '2026-01-01 10:00:00');
    });
});

describe('03 §1 Brani (server/songs.js)', () => {
    test('03 §1 un brano letto ha i campi con i tipi indicati', () => {
        clear();
        const id = createSong(songData({ band: 'I Rossi', show_band: true }));
        const song = findSong(id);
        assert.equal(song.id, id);
        assert.equal(song.artist, 'Queen');
        assert.equal(song.title, 'Another One Bites the Dust');
        assert.equal(song.band, 'I Rossi');
        assert.equal(song.instrument, 'bass');
        assert.equal(song.strings, 4);
        assert.equal(song.tuning, '4-standard');
        assert.equal(song.show_instrument, false);
        assert.equal(song.show_band, true);
        assert.deepEqual(song.tab, songData().tab, 'il foglio è già decodificato dal JSON');
        assert.match(song.created_at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
        assert.match(song.updated_at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    });

    test('03 §1 strings è null se non c\'è; tab è null se il JSON è illeggibile', () => {
        clear();
        const id = createSong(songData({ instrument: 'voice', strings: null, tuning: null }));
        assert.equal(findSong(id).strings, null);
        assert.equal(findSong(id).tuning, null);
        db().prepare("UPDATE songs SET tab = '{non json' WHERE id = ?").run(id);
        assert.equal(findSong(id).tab, null);
    });

    test('03 §1 findSong() restituisce null se l\'id non è un numero o il brano non c\'è', () => {
        assert.equal(findSong('abc'), null);
        assert.equal(findSong('1 OR 1=1'), null);
        assert.equal(findSong(999999), null);
    });

    test('03 §1 updateSong() cambia updated_at solo se è cambiato qualcosa', () => {
        clear();
        const id = createSong(songData());
        db().prepare("UPDATE songs SET updated_at = '2000-01-01 00:00:00' WHERE id = ?").run(id);
        updateSong(findSong(id), songData());
        assert.equal(findSong(id).updated_at, '2000-01-01 00:00:00', 'salvataggio senza modifiche');
        updateSong(findSong(id), songData({ title: 'Nuovo titolo' }));
        assert.notEqual(findSong(id).updated_at, '2000-01-01 00:00:00');
        assert.equal(findSong(id).title, 'Nuovo titolo');
    });

    test('03 §1 deleteSong() elimina il brano', () => {
        clear();
        const id = createSong(songData());
        deleteSong(id);
        assert.equal(findSong(id), null);
    });

    test('03 §1 allSongs() è in ordine di artista e titolo', () => {
        clear();
        createSong(songData({ artist: 'B', title: 'b' }));
        createSong(songData({ artist: 'A', title: 'z' }));
        createSong(songData({ artist: 'A', title: 'c' }));
        assert.deepEqual(allSongs().map((song) => `${song.artist}/${song.title}`), ['A/c', 'A/z', 'B/b']);
    });

    test('03 §1 le costanti hanno i valori delle specifiche', () => {
        assert.deepEqual(FONTS, ['Lucida Console', 'Courier New', 'Consolas']);
        assert.deepEqual(FONT_SIZES, [8, 9, 10, 11, 12, 14, 16, 18, 20]);
        assert.deepEqual(ALIGNMENTS, { left: 'Allinea a sinistra', center: 'Centra', right: 'Allinea a destra' });
        assert.equal(Object.keys(TEXT_COLORS).length, 9, 'nove colori standard');
        for (const hex of Object.keys(TEXT_COLORS)) assert.match(hex, /^#[0-9A-F]{6}$/);
        assert.deepEqual(Object.values(HIGHLIGHTS).map(([, name]) => name), ['yellow', 'green', 'cyan', 'magenta', 'red', 'lightGray']);
        assert.equal(DEFAULT_FONT, 'Lucida Console');
        assert.equal(DEFAULT_FONT_SIZE, 12);
        assert.deepEqual(Object.keys(SORTABLE), ['artist', 'title', 'band', 'instrument', 'date']);
    });
});

describe('03 §2 Libreria: ricerca e ordinamento (listSongs)', () => {
    before(() => {
        clear();
        createSong(songData({ artist: 'Queen', title: 'Bites', instrument: 'bass' }));
        createSong(songData({ artist: 'Muse', title: '100% Hysteria', band: 'I Rossi', instrument: 'guitar', strings: 6 }));
        createSong(songData({ artist: 'Adele', title: 'Hello_World', instrument: 'voice', strings: null }));
        createSong(songData({ artist: 'Back\\slash', title: 'Accordi', instrument: 'chords', strings: null }));
    });
    const titles = (options) => listSongs(options).map((song) => song.title).sort();

    test('03 §2 la ricerca guarda artista, titolo e gruppo, senza distinguere maiuscole e minuscole', () => {
        assert.deepEqual(titles({ search: 'queen' }), ['Bites']);
        assert.deepEqual(titles({ search: 'HYSTERIA' }), ['100% Hysteria']);
        assert.deepEqual(titles({ search: 'rossi' }), ['100% Hysteria']);
    });

    test('03 §2 la ricerca trova lo strumento dal suo nome ("basso", "chit", "accordi"; "voce" trova voce e voce + accordi)', () => {
        assert.deepEqual(titles({ search: 'basso' }), ['Bites']);
        assert.deepEqual(titles({ search: 'chit' }), ['100% Hysteria']);
        assert.deepEqual(titles({ search: 'accordi' }), ['Accordi']);
        assert.deepEqual(titles({ search: 'voce' }), ['Accordi', 'Hello_World']);
    });

    test('03 §2 %, _ e \\ nella ricerca sono caratteri come gli altri', () => {
        assert.deepEqual(titles({ search: '%' }), ['100% Hysteria']);
        assert.deepEqual(titles({ search: '_' }), ['Hello_World']);
        assert.deepEqual(titles({ search: '\\' }), ['Accordi']);
        assert.deepEqual(titles({ search: 'o_w' }), ['Hello_World'], '"_" non vale come "un carattere qualsiasi"');
        assert.deepEqual(titles({ search: 'h%a' }), [], '"%" non vale come "qualsiasi testo"');
    });

    test('03 §2 senza ordinamento l\'elenco va per updated_at decrescente', () => {
        const ids = listSongs().map((song) => song.id);
        db().prepare("UPDATE songs SET updated_at = '2000-01-01 00:00:00'").run();
        db().prepare("UPDATE songs SET updated_at = '2030-01-01 00:00:00' WHERE id = ?").run(ids.at(-1));
        assert.equal(listSongs()[0].id, ids.at(-1));
    });

    test('03 §2 ordinamento multiplo, nell\'ordine di priorità, con "-" per il decrescente', () => {
        clear();
        createSong(songData({ artist: 'A', title: '1' }));
        createSong(songData({ artist: 'A', title: '2' }));
        createSong(songData({ artist: 'B', title: '3' }));
        const order = (sorts) => listSongs({ sorts }).map((song) => song.title);
        assert.deepEqual(order({ artist: 'asc', title: 'desc' }), ['2', '1', '3']);
        assert.deepEqual(order({ artist: 'desc', title: 'asc' }), ['3', '1', '2']);
    });

    test('03 §2 in ordine crescente i gruppi vuoti vengono prima', () => {
        clear();
        createSong(songData({ title: 'con', band: 'Zeta' }));
        createSong(songData({ title: 'senza', band: null }));
        assert.deepEqual(listSongs({ sorts: { band: 'asc' } }).map((song) => song.title), ['senza', 'con']);
    });
});

describe('03 §1 Foglio lato server (server/tab-document.js)', () => {
    test('03 §1 emptyDocument(): un paragrafo senza testo', () => {
        const empty = emptyDocument();
        assert.equal(empty.type, 'doc');
        assert.equal(empty.content.length, 1);
        assert.equal(empty.content[0].type, 'paragraph');
        assert.ok(!empty.content[0].content?.length);
    });

    test('03 §1 hexColor(): #RGB, #RRGGBB e rgb() diventano #RRGGBB maiuscolo; il resto null', () => {
        assert.equal(hexColor('#c00'), '#CC0000');
        assert.equal(hexColor('#c00000'), '#C00000');
        assert.equal(hexColor('rgb(192, 0, 0)'), '#C00000');
        assert.equal(hexColor('red'), null);
        assert.equal(hexColor('transparent'), null);
        assert.equal(hexColor('rgba(0, 0, 0, 0)'), null);
        assert.equal(hexColor(''), null);
    });

    test('03 §1 hasText(): vero solo con almeno un carattere che non sia uno spazio', () => {
        assert.equal(hasText(doc(p('   '), p())), false);
        assert.equal(hasText(doc(p(), p(' x '))), true);
        assert.equal(hasText(emptyDocument()), false);
    });

    test('03 §1 paragraphs(): allineamento e pezzi di testo con la loro formattazione', () => {
        const [para] = paragraphs(doc(p([text('G|-5-', { bold: true, italic: true, underline: true, font: 'Courier New', size: '14pt', color: '#C00000', highlight: '#FFFF00' })], { textAlign: 'center' })));
        assert.equal(para.align, 'center');
        assert.equal(para.pageBreakBefore, false);
        assert.equal(para.runs.length, 1);
        assert.deepEqual(para.runs[0], {
            text: 'G|-5-', bold: true, italic: true, underline: true, font: 'Courier New', size: 14, color: '#C00000', highlight: '#FFFF00',
        });
    });

    test('03 §1 paragraphs(): senza allineamento il paragrafo è a sinistra; testo senza formattazione senza font, dimensione e colori', () => {
        const [para] = paragraphs(doc(p('semplice')));
        assert.equal(para.align, 'left');
        const [run] = para.runs;
        assert.equal(run.text, 'semplice');
        assert.ok(!run.bold && !run.italic && !run.underline);
        assert.equal(run.font ?? null, null);
        assert.equal(run.size ?? null, null);
        assert.equal(run.color ?? null, null);
        assert.equal(run.highlight ?? null, null);
    });

    test('03 §1 paragraphs(): font, dimensioni e colori non ammessi vengono ignorati; il nero vale come automatico', () => {
        const [para] = paragraphs(doc(p([text('x', { font: 'Comic Sans MS', size: '13pt', color: '#000000', highlight: '#123456' })], { textAlign: 'justify' })));
        const [run] = para.runs;
        assert.equal(run.text, 'x', 'il testo resta');
        assert.equal(run.font ?? null, null, 'font non ammesso');
        assert.equal(run.size ?? null, null, 'dimensione non ammessa');
        assert.equal(run.color ?? null, null, 'il nero vale come automatico');
        assert.equal(run.highlight ?? null, null, 'evidenziatore non della tavolozza');
        assert.equal(para.align, 'left', 'allineamento non ammesso');
    });

    test('03 §1 paragraphs(): elementi sconosciuti ignorati', () => {
        const result = paragraphs(doc(p('a'), { type: 'image', attrs: { src: 'x' } }, p([text('b'), { type: 'emoji', attrs: { name: 'x' } }])));
        assert.deepEqual(result.map((para) => para.runs.map((run) => run.text).join('')), ['a', 'b']);
    });

    test('03 §1 paragraphs(): pageBreakBefore sul paragrafo dopo un\'interruzione; due di fila = pagina vuota; in fondo ignorata', () => {
        const result = paragraphs(doc(p('uno'), pageBreak(), p('due'), pageBreak(), pageBreak(), p('tre'), pageBreak()));
        const breaks = result.map((para) => para.pageBreakBefore);
        const texts = result.map((para) => para.runs.map((run) => run.text).join(''));
        assert.deepEqual(texts, ['uno', 'due', '', 'tre'], 'la pagina vuota è un paragrafo vuoto; l\'interruzione in fondo non aggiunge niente');
        assert.deepEqual(breaks, [false, true, true, true]);
    });

    test('03 §1 paragraphs(): una riga vuota ha font e size dai suoi attributi', () => {
        const [para] = paragraphs(doc(p(null, { fontFamily: 'Courier New', fontSize: '16pt' })));
        assert.equal(para.font, 'Courier New');
        assert.equal(para.size, 16);
        const [plain] = paragraphs(doc(p(null, { fontFamily: 'Comic Sans MS', fontSize: '13pt' })));
        assert.equal(plain.font ?? null, null, 'font della riga non ammesso');
        assert.equal(plain.size ?? null, null, 'dimensione della riga non ammessa');
    });

    test('03 §1 toHtml(): escaping del testo e stili solo con valori ammessi', () => {
        const html = toHtml(doc(p([text('<script>alert(1)</script> & <7>', { color: 'red;background:url(x)' })])));
        assert.ok(!html.includes('<script>'));
        assert.ok(html.includes('&lt;7&gt;'));
        assert.ok(!html.includes('url(x)'));
    });

    test('03 §1 toHtml(): un\'interruzione di pagina scrive il div tab-page-break prima del paragrafo', () => {
        const html = toHtml(doc(p('uno'), pageBreak(), p('due')));
        assert.match(html, /<div class="tab-page-break" data-page-break[^>]*><\/div>\s*<p[^>]*>due/);
    });

    test('03 §1 toHtml(): un paragrafo vuoto diventa <p><br></p>, con font e dimensione se li ha', () => {
        assert.match(toHtml(doc(p())), /<p[^>]*><br><\/p>/);
        const html = toHtml(doc(p(null, { fontFamily: 'Courier New', fontSize: '16pt' })));
        assert.match(html, /<p[^>]*style="[^"]*font-family:[^"]*Courier New[^"]*"[^>]*><br><\/p>/);
        assert.match(html, /font-size:\s*16pt/);
    });
});

describe('03 §1 Strumenti (server/instrument.js)', () => {
    test('03 §1 INSTRUMENTS: Basso, Chitarra, Voce, Voce + Accordi', () => {
        assert.deepEqual(INSTRUMENTS.map((item) => [item.value, item.label]), [
            ['bass', 'Basso'], ['guitar', 'Chitarra'], ['voice', 'Voce'], ['chords', 'Voce + Accordi'],
        ]);
        for (const item of INSTRUMENTS) assert.ok(item.value.length <= 10);
    });

    // Le accordature dello strumento come [corde, nome, note], nell'ordine del menu.
    const tunings = (value) => findInstrument(value).tunings.map((item) => [item.strings, item.name, item.notes.join(' ')]);

    test('03 §1 basso: 4 corde Standard, Drop D, Mezzo tono sotto, Un tono sotto, Drop C; 5 corde Standard, Mezzo tono sotto, Drop A, Con il Do acuto; 6 corde Standard', () => {
        assert.deepEqual(tunings('bass'), [
            [4, 'Standard', 'G D A E'],
            [4, 'Drop D', 'G D A D'],
            [4, 'Mezzo tono sotto', 'F# C# G# D#'],
            [4, 'Un tono sotto', 'F C G D'],
            [4, 'Drop C', 'F C G C'],
            [5, 'Standard', 'G D A E B'],
            [5, 'Mezzo tono sotto', 'F# C# G# D# A#'],
            [5, 'Drop A', 'G D A E A'],
            [5, 'Con il Do acuto', 'C G D A E'],
            [6, 'Standard', 'C G D A E B'],
        ]);
    });

    test('03 §1 chitarra a 6 corde: Standard, Drop D, Mezzo tono sotto, Un tono sotto, Drop C, Drop C#, DADGAD, Open G, Open D; a 7 corde: Standard, Drop A (corda più acuta in minuscolo)', () => {
        assert.deepEqual(tunings('guitar'), [
            [6, 'Standard', 'e B G D A E'],
            [6, 'Drop D', 'e B G D A D'],
            [6, 'Mezzo tono sotto', 'd# A# F# C# G# D#'],
            [6, 'Un tono sotto', 'd A F C G D'],
            [6, 'Drop C', 'd A F C G C'],
            [6, 'Drop C#', 'd# A# F# C# G# C#'],
            [6, 'DADGAD', 'd A G D A D'],
            [6, 'Open G', 'd B G D G D'],
            [6, 'Open D', 'd A F# D A D'],
            [7, 'Standard', 'e B G D A E B'],
            [7, 'Drop A', 'e B G D A E A'],
        ]);
    });

    test('03 §1 note dalla corda più acuta alla più grave, solo diesis (niente bemolle); voce senza accordature', () => {
        for (const item of [...findInstrument('bass').tunings, ...findInstrument('guitar').tunings]) {
            assert.equal(item.notes.length, item.strings, item.key);
            for (const note of item.notes) assert.match(note, /^[A-Ga-g]#?$/, `${item.key}: ${note}`);
        }
        assert.deepEqual(findInstrument('voice').tunings, []);
        assert.deepEqual(findInstrument('chords').tunings, []);
    });

    test('03 §1 chiavi uniche per strumento; findTuning, defaultTuning (la standard), tuningLabel, tuningGroups e tuningDescription', () => {
        for (const value of ['bass', 'guitar']) {
            const keys = findInstrument(value).tunings.map((item) => item.key);
            assert.equal(new Set(keys).size, keys.length, value);
        }
        assert.equal(instrumentLabel('chords'), 'Voce + Accordi');
        assert.equal(findTuning('bass', '4-drop-d').notes.join(' '), 'G D A D');
        assert.equal(findTuning('guitar', '4-drop-d'), null, 'una chiave del basso non vale per la chitarra');
        assert.equal(findTuning('voice', '4-standard'), null);
        assert.equal(defaultTuning('bass').key, '4-standard');
        assert.equal(defaultTuning('guitar').key, '6-standard');
        assert.equal(defaultTuning('voice'), null);
        assert.equal(defaultTuning('chords'), null);
        assert.equal(tuningLabel(findTuning('bass', '4-drop-d')), 'Drop D (G D A D)');
        assert.deepEqual(tuningGroups('bass').map((group) => [group.label, group.tunings.length]), [['4 corde', 5], ['5 corde', 4], ['6 corde', 1]]);
        assert.deepEqual(tuningGroups('guitar').map((group) => [group.label, group.tunings.length]), [['6 corde', 9], ['7 corde', 2]]);
        assert.deepEqual(tuningGroups('voice'), []);
        assert.equal(tuningDescription(findTuning('bass', '4-drop-d')), '4 corde, Drop D: G D A D');
    });
});
