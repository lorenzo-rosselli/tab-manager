/*
|--------------------------------------------------------------------------
| File .env dell'app: lettura e scrittura di una variabile
|--------------------------------------------------------------------------
| L'installazione (windows\setup.ps1) scrive nel .env il percorso dell'archivio dei brani con
| "node server/cli.js set-database <percorso>", che usa setDatabasePath():
| - se DB_DATABASE indica già quel file (maiuscole, barre e percorsi relativi non contano) il .env
|   non viene toccato;
| - altrimenti si tolgono le righe DB_DATABASE vecchie (anche commentate) e in fondo si aggiunge
|   DB_DATABASE='C:/Users/.../Documents/Tab Manager/database.sqlite': barre "/", che Node accetta anche
|   su Windows, e tra apici, perché il percorso contiene spazi (tra virgolette doppie se contiene un
|   apice). Il file resta in UTF-8 senza BOM, con gli a capo che aveva (un file nuovo o vuoto prende
|   quelli del sistema).
| L'app legge il .env con process.loadEnvFile (server/config.js).
*/

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { EOL } from 'node:os';
import path from 'node:path';

const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : '');

// Valore di una variabile nel file .env (la prima riga non commentata), senza apici; null se manca.
export function readEnvValue(file, name) {
    const pattern = new RegExp(`^\\s*${name}\\s*=\\s*(.*)$`);
    for (const line of read(file).split(/\r?\n/)) {
        const match = line.match(pattern);
        if (match) {
            return match[1].trim().replace(/^(['"])(.*)\1$/, '$2');
        }
    }
    return null;
}

// Scrive name=value in fondo al file, togliendo le righe di name (anche commentate). Crea il file se manca.
export function setEnvValue(file, name, value) {
    const text = read(file);
    // Gli a capo che il file ha già; quelli del sistema solo per un file nuovo o vuoto.
    const eol = text.includes('\r\n') ? '\r\n' : text.includes('\n') ? '\n' : EOL;
    const old = new RegExp(`^\\s*#?\\s*${name}\\s*=`);
    const lines = text.split(/\r?\n/).filter((line) => !old.test(line));
    while (lines.length && lines.at(-1).trim() === '') {
        lines.pop();
    }
    const quote = value.includes("'") ? '"' : "'";
    lines.push(`${name}=${quote}${value}${quote}`);
    writeFileSync(file, lines.join(eol) + eol, 'utf8');
}

// Stesso percorso? Su Windows le maiuscole non contano; la barra finale non conta mai.
function samePath(a, b) {
    const clean = (value) => path.resolve(value).replace(/[\\/]+$/, '');
    return process.platform === 'win32'
        ? clean(a).toLowerCase() === clean(b).toLowerCase()
        : clean(a) === clean(b);
}

// Imposta DB_DATABASE nel .env. I percorsi relativi del .env valgono dalla cartella del .env (quella
// dell'app). Vero se il file è cambiato.
export function setDatabasePath(file, target) {
    const current = readEnvValue(file, 'DB_DATABASE');
    if (current && samePath(path.resolve(path.dirname(file), current), target)) {
        return false;
    }
    setEnvValue(file, 'DB_DATABASE', path.resolve(target).replaceAll('\\', '/'));
    return true;
}
