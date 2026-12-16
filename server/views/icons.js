/*
|--------------------------------------------------------------------------
| Icone SVG (cartella server/icons), scritte direttamente nell'HTML
|--------------------------------------------------------------------------
| icon('plus') restituisce il codice SVG dell'icona, già sicuro. Le icone si leggono dal disco una
| volta sola, la prima volta che servono. Il commento in cima a ogni file (fonte e licenza) non
| finisce nelle pagine.
| Fonti: Heroicons v2 outline (licenza MIT); il floppy "save" e l'evidenziatore "highlighter" da
| Lucide (licenza ISC); allineamenti, "page-break", "tab-staff", "column-select", "music-stand", "skip-back" e il logo
| disegnati per Tab Manager.
*/

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { root } from '../config.js';
import { raw } from '../html.js';

const cache = new Map();

export function icon(name) {
    if (!cache.has(name)) {
        const svg = readFileSync(path.join(root, 'server', 'icons', `${name}.svg`), 'utf8')
            .replace(/<!--[\s\S]*?-->\s*/g, '')
            .trim();
        cache.set(name, raw(svg));
    }
    return cache.get(name);
}
