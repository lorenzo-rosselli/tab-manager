/*
|--------------------------------------------------------------------------
| Copia del tema per la finestrella di avvio e di aggiornamento (windows\splash.ps1)
|--------------------------------------------------------------------------
| Il tema lo decide sempre il cookie "theme" (scritto dall'interruttore in resources/js/app.js e
| letto dal layout). La finestrella però è un programma di Windows e non vede i cookie di Edge: per
| lei il server ricopia il valore del cookie nel file storage/app/private/theme.txt ("light" o
| "dark"), a ogni pagina e subito dopo ogni cambio di tema (rotta GET /theme/sync).
| Il file è solo una copia: le pagine non lo leggono mai. La cartella storage resta al suo posto
| durante gli aggiornamenti.
*/

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { privatePath } from './config.js';

export const THEMES = ['light', 'dark'];

// Scrive nel file il tema del cookie, se è valido e diverso da quello già scritto.
export function syncTheme(theme) {
    if (!THEMES.includes(theme)) {
        return;
    }
    const file = privatePath('theme.txt');
    try {
        if (existsSync(file) && readFileSync(file, 'utf8').trim() === theme) {
            return; // già uguale: nessuna scrittura
        }
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, theme);
    } catch {
        // la finestrella userà il tema predefinito (scuro)
    }
}
