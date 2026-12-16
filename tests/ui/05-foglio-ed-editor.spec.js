/*
| Specifiche: docs/05-foglio-ed-editor.md (form del brano e foglio).
*/

import { test, expect } from '@playwright/test';
import {
    createSong, uniqueTitle, doc, p, text, headerLine, infoLine,
    sheet, sheetDoc, sheetLines, sheetNodes, cursorAtLine, paste, isOpen,
} from './helpers.js';

const STAFF = (name) => `${name}|${'-'.repeat(38)}`;

// Il pulsante Indietro del browser (come Alt+Freccia sinistra): con la guardia del form la pagina non cambia,
// quindi non si aspetta una navigazione.
const goBack = (page) => page.goBack({ timeout: 2000, waitUntil: 'commit' }).catch(() => null);

// Centro del carattere n (da 0) della riga line del foglio, in coordinate della pagina.
async function charPoint(page, line, n) {
    return page.locator('.ProseMirror > *').nth(line).evaluate((element, index) => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let left = index;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (left < node.length) {
                const range = document.createRange();
                range.setStart(node, left);
                range.setEnd(node, left + 1);
                const rect = range.getBoundingClientRect();
                return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            }
            left -= node.length;
        }
        return null;
    }, n);
}

test.describe('05 §2 Campi del form', () => {
    test('05 §2 Accordatura: solo quelle dello strumento, sotto "4 corde" / "5 corde" non selezionabili; proposta la standard; voce solo "—" e menu disattivato', async ({ page }) => {
        await page.goto('/songs/create');
        const visible = () => page.locator('#tuning option:not([hidden])').allTextContents().then((items) => items.map((item) => item.trim()));
        // Il menu come si vede: gruppi visibili (intestazione) e voci visibili, nell'ordine.
        const menu = () => page.locator('#tuning').evaluate((select) => [...select.children]
            .filter((child) => !child.hidden)
            .flatMap((child) => child.tagName === 'OPTGROUP'
                ? [`[${child.label}]`, ...[...child.children].filter((option) => !option.hidden).map((option) => option.textContent.trim())]
                : [child.textContent.trim()]));
        await expect(page.locator('#instrument')).toHaveValue('bass');
        expect(await menu()).toEqual([
            '[4 corde]', 'Standard (G D A E)', 'Drop D (G D A D)', 'Mezzo tono sotto (F# C# G# D#)',
            'Un tono sotto (F C G D)', 'Drop C (F C G C)',
            '[5 corde]', 'Standard (G D A E B)', 'Mezzo tono sotto (F# C# G# D# A#)', 'Drop A (G D A E A)',
            'Con il Do acuto (C G D A E)',
            '[6 corde]', 'Standard (C G D A E B)',
        ]);
        await expect(page.locator('#tuning')).toHaveValue('4-standard');
        await page.selectOption('#tuning', '5-drop-a');
        await page.selectOption('#instrument', 'guitar');
        expect((await visible()).length).toBe(11);
        expect((await menu()).slice(0, 2)).toEqual(['[6 corde]', 'Standard (e B G D A E)']);
        await expect(page.locator('#tuning')).toHaveValue('6-standard');
        await page.selectOption('#instrument', 'voice');
        expect(await visible()).toEqual(['—']);
        await expect(page.locator('#tuning')).toBeDisabled();
    });

    test('05 §2 l\'accordatura scelta si salva con il brano e si ritrova riaprendolo', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', uniqueTitle('Accordatura'));
        await page.selectOption('#tuning', '4-drop-d');
        await sheet(page).click();
        await page.keyboard.type('testo');
        await page.getByRole('button', { name: 'Salva brano' }).click();
        await expect(page.locator('main')).toContainText('Brano salvato.');
        await page.goto(`${new URL(page.url()).pathname}/edit`);
        await expect(page.locator('#tuning')).toHaveValue('4-drop-d');
    });

    test('05 §2 "Inserisci tabulatura vuota" è attivo solo con un\'accordatura (il tooltip dice quale)', async ({ page }) => {
        await page.goto('/songs/create');
        await expect(page.locator('#tab-staff')).toBeEnabled();
        await expect(page.locator('#tab-staff')).toHaveAttribute('title', 'Inserisci tabulatura vuota (4 corde, Standard: G D A E)');
        await page.selectOption('#tuning', '5-drop-a');
        await expect(page.locator('#tab-staff')).toHaveAttribute('title', 'Inserisci tabulatura vuota (5 corde, Drop A: G D A E A)');
        await page.selectOption('#instrument', 'voice');
        await expect(page.locator('#tab-staff')).toBeDisabled();
    });
});

test.describe('05 §2 Righe automatiche', () => {
    test('05 §2 "Artista - Titolo" centrata, grassetto, 16 pt; "Strumento: Basso (accordatura) - gruppo" centrata, corsivo, 8 pt, solo con le spunte', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Bites');
        let nodes = await sheetNodes(page);
        expect(nodes[0].attrs.auto).toBe('header');
        expect(nodes[0].attrs.textAlign).toBe('center');
        expect(nodes[0].content[0].text).toBe('Queen - Bites');
        const marks = nodes[0].content[0].marks;
        expect(marks.some((mark) => mark.type === 'bold')).toBe(true);
        expect(marks.find((mark) => mark.type === 'textStyle').attrs.fontSize).toBe('16pt');
        expect(nodes.some((node) => node.attrs?.auto === 'info')).toBe(false);

        await page.check('#show_instrument');
        await page.fill('#band', 'I Rossi');
        await page.check('#show_band');
        nodes = await sheetNodes(page);
        const info = nodes.find((node) => node.attrs?.auto === 'info');
        expect(info.content[0].text).toBe('Strumento: Basso (4 corde, Standard: G D A E) - I Rossi');
        expect(info.attrs.textAlign).toBe('center');
        expect(info.content[0].marks.some((mark) => mark.type === 'italic')).toBe(true);
        expect(info.content[0].marks.find((mark) => mark.type === 'textStyle').attrs.fontSize).toBe('8pt');

        await page.uncheck('#show_instrument');
        await page.uncheck('#show_band');
        expect((await sheetNodes(page)).some((node) => node.attrs?.auto === 'info')).toBe(false);
    });

    test('05 §2 il testo delle righe automatiche non si modifica: scrivere, Backspace, Canc e Invio a metà riga non fanno niente', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Bites');
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.type('XX');
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Delete');
        await page.keyboard.press('Enter');
        const lines = await sheetLines(page);
        expect(lines[0]).toBe('Queen - Bites');
        expect(lines.filter((line) => line.includes('X'))).toEqual([]);
    });

    test('05 §2 non si scrive sopra la prima riga automatica (nemmeno con un\'interruzione di pagina)', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Bites');
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('Enter');
        await page.keyboard.press('Control+Enter');
        const nodes = await sheetNodes(page);
        expect(nodes[0].attrs?.auto).toBe('header');
    });

    test('05 §2 Backspace all\'inizio della prima riga normale non la unisce alla riga automatica', async ({ page }) => {
        const id = await createSong(page.request, { artist: 'Queen', title: 'Unione', tab: doc(headerLine('Queen - Unione'), p('riga normale')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 1, 'Home');
        await page.keyboard.press('Backspace');
        expect(await sheetLines(page)).toEqual(['Queen - Unione', 'riga normale']);
    });

    test('05 §2 con Ctrl+A, scrivere cambia solo la parte sotto le righe automatiche', async ({ page }) => {
        const id = await createSong(page.request, { artist: 'Queen', title: 'Tutto', tab: doc(headerLine('Queen - Tutto'), p('uno'), p('due')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 2, 'End');
        await page.keyboard.press('Control+a');
        await page.keyboard.type('Z');
        const lines = await sheetLines(page);
        expect(lines[0]).toBe('Queen - Tutto');
        expect(lines.slice(1).join('')).toBe('Z');
    });

    test('05 §2 la formattazione delle righe automatiche si cambia dalla barra e resta quando si aggiornano', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Bites');
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('Shift+End');
        await page.locator('[data-command="align"][data-value="left"]').click();
        await page.fill('#title', 'Bites Dust');
        const [header] = await sheetNodes(page);
        expect(header.content[0].text).toBe('Queen - Bites Dust');
        expect(header.attrs.textAlign).toBe('left');
    });

    test('05 §2 accanto allo strumento l\'accordatura scelta, che segue il menu; la voce non ne ha', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Bites');
        await page.check('#show_instrument');
        const info = async () => (await sheetNodes(page)).find((node) => node.attrs?.auto === 'info')?.content[0].text;
        expect(await info()).toBe('Strumento: Basso (4 corde, Standard: G D A E)');
        await page.selectOption('#tuning', '4-half-down');
        expect(await info()).toBe('Strumento: Basso (4 corde, Mezzo tono sotto: F# C# G# D#)');
        await page.selectOption('#instrument', 'guitar');
        expect(await info()).toBe('Strumento: Chitarra (6 corde, Standard: e B G D A E)');
        await page.selectOption('#instrument', 'voice');
        expect(await info()).toBe('Strumento: Voce');
    });

    test('05 §2 brano salvato con la riga "Strumento: Basso": all\'apertura diventa "Strumento: Basso (4 corde, Standard: G D A E)", senza contare come modifica', async ({ page }) => {
        const id = await createSong(page.request, {
            title: 'Vecchio', show_instrument: '1',
            tab: doc(headerLine('Queen - Vecchio'), infoLine('Strumento: Basso'), p('G|-----|')),
        });
        await page.goto(`/songs/${id}/edit`);
        const info = (await sheetNodes(page)).find((node) => node.attrs?.auto === 'info');
        expect(info.content[0].text).toBe('Strumento: Basso (4 corde, Standard: G D A E)');
        // Uscire subito non chiede conferma: la riga aggiornata non è una modifica dell'utente.
        await page.locator('#form-cancel').click();
        await expect(page).toHaveURL(new RegExp(`/songs/${id}$`));
    });

    test('05 §2 all\'apertura non si aggiungono righe automatiche ai brani salvati senza', async ({ page }) => {
        const id = await createSong(page.request, { title: 'Senza righe', show_instrument: '1', tab: doc(p('G|-----|')) });
        await page.goto(`/songs/${id}/edit`);
        expect(await sheetLines(page)).toEqual(['G|-----|']);
    });
});

test.describe('05 §2 Tabulatura vuota', () => {
    test('05 §2 basso a 4 corde: righe G, D, A, E con 38 trattini, dopo una riga vuota; il cursore in fondo', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Staff');
        await sheet(page).click();
        await page.locator('#tab-staff').click();
        const lines = await sheetLines(page);
        expect(lines.slice(-4)).toEqual(['G', 'D', 'A', 'E'].map(STAFF));
        expect(lines.at(-5)).toBe('');
        await page.keyboard.type('|');
        expect((await sheetLines(page)).at(-1)).toBe(`${STAFF('E')}|`);
    });

    test('05 §2 chitarra: e, B, G, D, A, E; basso a 5 corde: G, D, A, E, B', async ({ page }) => {
        await page.goto('/songs/create');
        await page.selectOption('#instrument', 'guitar');
        await page.locator('#tab-staff').click();
        expect((await sheetLines(page)).slice(-6)).toEqual(['e', 'B', 'G', 'D', 'A', 'E'].map(STAFF));
        await page.selectOption('#instrument', 'bass');
        await page.selectOption('#tuning', '5-standard');
        await page.locator('#tab-staff').click();
        expect((await sheetLines(page)).slice(-5)).toEqual(['G', 'D', 'A', 'E', 'B'].map(STAFF));
    });

    test('05 §2 le note dell\'accordatura scelta; con i diesis le barre restano sulla stessa colonna ("G |", "F#|")', async ({ page }) => {
        await page.goto('/songs/create');
        await page.selectOption('#tuning', '4-drop-d');
        await page.locator('#tab-staff').click();
        expect(await sheetLines(page)).toEqual(['G', 'D', 'A', 'D'].map(STAFF));

        await page.selectOption('#instrument', 'guitar');
        await page.selectOption('#tuning', '6-open-d');
        await page.locator('#tab-staff').click();
        const lines = (await sheetLines(page)).slice(-6);
        expect(lines).toEqual(['d ', 'A ', 'F#', 'D ', 'A ', 'D '].map(STAFF));
        expect(new Set(lines.map((line) => line.indexOf('|')))).toEqual(new Set([2]));
        expect(new Set(lines.map((line) => line.length)).size).toBe(1);

        await page.selectOption('#tuning', '6-half-down');
        await page.locator('#tab-staff').click();
        expect((await sheetLines(page)).slice(-6)).toEqual(['d#', 'A#', 'F#', 'C#', 'G#', 'D#'].map(STAFF));
    });

    test('05 §2 su un foglio vuoto la tabulatura parte dalla prima riga', async ({ page }) => {
        await page.goto('/songs/create');
        await page.locator('#tab-staff').click();
        expect(await sheetLines(page)).toEqual(['G', 'D', 'A', 'E'].map(STAFF));
    });
});

test.describe('05 §2 Sovrascrittura, Tab, Home e Fine', () => {
    test('05 §2 INS parte spenta a ogni apertura del form; con INS acceso un carattere sostituisce quello a destra', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('G|-----|')) });
        await page.goto(`/songs/${id}/edit`);
        await expect(page.locator('[data-command="toggleOverwrite"]')).toHaveAttribute('aria-pressed', 'false');
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('Insert');
        await expect(page.locator('[data-command="toggleOverwrite"]')).toHaveAttribute('aria-pressed', 'true');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.type('5');
        expect((await sheetLines(page))[0]).toBe('G|5----|');
        await page.reload();
        await expect(page.locator('[data-command="toggleOverwrite"]')).toHaveAttribute('aria-pressed', 'false');
    });

    test('05 §2 con INS acceso Backspace mette "-" e la barra spaziatrice scrive "-"', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('G|-5-7-|')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('Insert');
        for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Backspace'); // il "5" diventa "-" e il cursore torna indietro di uno
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space'); // il "7" diventa "-"
        expect((await sheetLines(page))[0]).toBe('G|-----|');
    });

    test('05 §2 Tab porta alla colonna successiva multipla di 4 con spazi; con INS acceso sposta solo il cursore', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('ab'), p('abcdefgh')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 0, 'End');
        await page.keyboard.press('Tab');
        await page.keyboard.type('x');
        expect((await sheetLines(page))[0]).toBe('ab  x');
        await cursorAtLine(page, 1, 'Home');
        await page.keyboard.press('Insert');
        await page.keyboard.press('Tab');
        await page.keyboard.type('Y');
        expect((await sheetLines(page))[1]).toBe('abcdYfgh');
    });

    test('05 §2 Home e Fine portano a inizio e fine riga; con Maiuscolo selezionano', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('inizio fine')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 0, 'End');
        await page.keyboard.type('X');
        await page.keyboard.press('Home');
        await page.keyboard.type('Y');
        await page.keyboard.press('Shift+End');
        await page.keyboard.type('Z');
        expect((await sheetLines(page))[0]).toBe('YZ');
    });
});

test.describe('05 §2 Scorciatoie e barra', () => {
    test('05 §2 Ctrl+B / Ctrl+I / Ctrl+U, Ctrl+Maiuscolo+H / L / E e Maiuscolo+Invio non fanno niente', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('testo')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('Shift+End');
        const before = JSON.stringify(await sheetDoc(page));
        for (const key of ['Control+b', 'Control+i', 'Control+u', 'Control+Shift+H', 'Control+Shift+L', 'Control+Shift+E']) {
            await page.keyboard.press(key);
        }
        await page.keyboard.press('End');
        await page.keyboard.press('Shift+Enter');
        expect(JSON.stringify(await sheetDoc(page))).toBe(before);
    });

    test('05 §2 grassetto e allineamento dalla barra funzionano', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('testo')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('Shift+End');
        await page.locator('[data-command][data-mark="bold"]').click();
        await page.locator('[data-command="align"][data-value="right"]').click();
        const [node] = await sheetNodes(page);
        expect(node.content[0].marks.some((mark) => mark.type === 'bold')).toBe(true);
        expect(node.attrs.textAlign).toBe('right');
    });

    test('05 §2 Ctrl+Invio inserisce un\'interruzione di pagina e il testo dopo va sulla pagina nuova', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('primaseconda')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 0, 'Home');
        for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Control+Enter');
        expect(await sheetLines(page)).toEqual(['prima', '<PB>', 'seconda']);
        await expect(page.locator('.tab-page')).toHaveCount(2);
    });

    test('05 §2 scegliendo la dimensione dalla barra anche le righe vuote selezionate la prendono', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('uno'), p(), p('tre')) });
        await page.goto(`/songs/${id}/edit`);
        await cursorAtLine(page, 2, 'End');
        await page.keyboard.press('Control+Shift+Home');
        await page.selectOption('#tab-size', '16');
        const nodes = await sheetNodes(page);
        expect(nodes[1].attrs.fontSize).toBe('16pt');
    });

    test('05 §2 la selezione a colonna parte spenta; Maiuscolo+Alt+frecce scrive su più righe alla stessa colonna', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('G|-----|'), p('D|-----|')) });
        await page.goto(`/songs/${id}/edit`);
        await expect(page.locator('[data-command="toggleColumnMode"]')).toHaveAttribute('aria-pressed', 'false');
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Shift+Alt+ArrowDown');
        await page.keyboard.press('Shift+Alt+ArrowRight');
        await page.keyboard.type('7');
        expect(await sheetLines(page)).toEqual(['G|7----|', 'D|7----|']);
    });

    test('05 §2 "Info pulsanti": si apre dall\'icona "i", elenca le scorciatoie e si chiude con Esc', async ({ page }) => {
        await page.goto('/songs/create');
        await page.locator('#tab-help').click();
        const dialog = page.locator('#tab-help-dialog');
        await expect(dialog).toBeVisible();
        for (const key of ['Ctrl+S', 'Ctrl+Z', 'Ctrl+Invio', 'Ins', 'Maiuscolo+Alt+frecce']) {
            await expect(dialog.locator('kbd', { hasText: key }).first()).toBeVisible();
        }
        for (const removed of ['Ctrl+B', 'Ctrl+Maiuscolo+H', 'Maiuscolo+Invio']) {
            await expect(dialog.locator('kbd', { hasText: removed })).toHaveCount(0);
        }
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
    });
});

test.describe('05 §2 Testo incollato', () => {
    test('05 §2 testo senza formattazione: un paragrafo per riga, comprese le righe vuote', async ({ page }) => {
        await page.goto('/songs/create');
        await sheet(page).click();
        await paste(page, { plain: 'uno\n\ntre' });
        expect(await sheetLines(page)).toEqual(['uno', '', 'tre']);
    });

    test('05 §2 colori in #RRGGBB, evidenziatore della tavolozza, font e dimensioni ammessi', async ({ page }) => {
        await page.goto('/songs/create');
        await sheet(page).click();
        await paste(page, {
            plain: 'rosso',
            html: '<p><span style="color: rgb(192, 0, 0); background-color: yellow; font-family: \'courier new\', monospace; font-size: 13pt">rosso</span></p>',
        });
        const node = (await sheetNodes(page)).find((item) => item.content?.[0]?.text === 'rosso');
        const marks = node.content[0].marks;
        const style = marks.find((mark) => mark.type === 'textStyle').attrs;
        expect(style.color).toBe('#C00000');
        expect(style.fontFamily).toBe('Courier New');
        expect(style.fontSize).toBe('12pt');
        expect(marks.find((mark) => mark.type === 'highlight').attrs.color).toBe('#FFFF00');
    });

    test('05 §2 gli a capo (<br>) del testo incollato diventano righe separate', async ({ page }) => {
        await page.goto('/songs/create');
        await sheet(page).click();
        await paste(page, { plain: 'a\nb', html: '<p>prima<br>seconda</p>' });
        const lines = await sheetLines(page);
        expect(lines).toContain('prima');
        expect(lines).toContain('seconda');
        expect(JSON.stringify(await sheetDoc(page))).not.toContain('hardBreak');
    });

    test('05 §2 una riga automatica copiata e incollata diventa una riga normale', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Copia');
        await cursorAtLine(page, 0, 'Home');
        await page.keyboard.press('Control+End');
        await paste(page, { plain: 'Queen - Copia', html: '<p data-auto="header" data-auto-text="Queen - Copia">Queen - Copia</p>' });
        const autos = (await sheetNodes(page)).filter((node) => node.attrs?.auto);
        expect(autos.length).toBe(1);
    });
});

test.describe('05 §2 Uscire dal form', () => {
    test('05 §2 Annulla senza modifiche esce subito; con modifiche chiede "Uscire senza salvare?"', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}/edit`);
        await page.locator('#form-cancel').click();
        await expect(page).toHaveURL(`/songs/${id}`);

        await page.goto(`/songs/${id}/edit`);
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('x');
        await page.locator('#form-cancel').click();
        await expect(page.locator('#discard-changes')).toBeVisible();
        await expect(page.locator('#discard-changes')).toContainText('Uscire senza salvare?');
        await expect(page.locator('#discard-changes')).toContainText('Le modifiche non salvate andranno perse.');
        await page.locator('#discard-changes [popovertargetaction="hide"]').click();
        await expect(page).toHaveURL(`/songs/${id}/edit`);
        await page.locator('#form-cancel').click();
        await page.locator('#discard-changes a').click();
        await expect(page).toHaveURL(`/songs/${id}`);
    });

    test('05 §2 scrivere e annullare con Ctrl+Z non conta come modifica', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}/edit`);
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('x');
        await page.keyboard.press('Control+z');
        await page.locator('#form-cancel').click();
        await expect(page).toHaveURL(`/songs/${id}`);
    });

    test('05 §2 dopo un errore di validazione il form vale come modificato anche senza toccare niente', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}/edit`);
        await page.fill('#title', '');
        await page.locator('#form-save').click();
        await expect(page).toHaveURL(`/songs/${id}/edit`);
        await page.locator('#form-cancel').click();
        await expect(page.locator('#discard-changes')).toBeVisible();
    });

    test('05 §2 Indietro con modifiche apre la finestra di Annulla; "Esci senza salvare" torna alla pagina di prima', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}`);
        await page.goto(`/songs/${id}/edit`);
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('x');
        await goBack(page);
        await expect(page.locator('#discard-changes')).toBeVisible();
        await expect(page).toHaveURL(`/songs/${id}/edit`);
        await page.locator('#discard-changes a').click();
        await expect(page).toHaveURL(`/songs/${id}`);
    });

    test('05 §2 Indietro senza modifiche va alla pagina di prima del form con un solo passo, anche dopo F5', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto('/songs');
        await page.goto(`/songs/${id}/edit`);
        await page.reload();
        await goBack(page);
        await expect(page).toHaveURL('/songs');
    });

    test('05 §2 Ricarica con modifiche: "Ricaricare la pagina?"; Esc la chiude e il testo resta', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}/edit`);
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('resta');
        await page.keyboard.press('F5');
        await expect(page.locator('#reload-page')).toBeVisible();
        await expect(page.locator('#reload-page')).toContainText('Ricaricare la pagina?');
        await expect(page.locator('#reload-page')).toContainText('Le modifiche apportate potrebbero andare perse.');
        await page.keyboard.press('Escape');
        expect(await isOpen(page, '#reload-page')).toBe(false);
        expect((await sheetLines(page)).at(-1)).toContain('resta');
    });

    test('05 §2 Esc nel form non esce dalla pagina', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}/edit`);
        await sheet(page).click();
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(`/songs/${id}/edit`);
    });
});

test.describe('05 §2 Salvataggio', () => {
    test('05 §2 Ctrl+S salva; premuto due volte di fila crea un solo brano', async ({ page }) => {
        const title = uniqueTitle('Ctrl S');
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', title);
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('G|--|');
        await page.keyboard.press('Control+s');
        await page.keyboard.press('Control+s');
        await expect(page).toHaveURL(/\/songs\/\d+$/);
        await expect(page.locator('body')).toContainText('Brano salvato.');
        await page.goto(`/songs?q=${encodeURIComponent(title)}`);
        await expect(page.locator('tbody tr')).toHaveCount(1);
    });

    test('05 §2 il foglio salvato è quello scritto (campo nascosto "tab")', async ({ page }) => {
        const title = uniqueTitle('Salvato');
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', title);
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('G|-5-|');
        await page.locator('#form-save').click();
        await expect(page).toHaveURL(/\/songs\/\d+$/);
        await expect(page.locator('.tab-sheet')).toContainText('G|-5-|');
        await expect(page.locator('.tab-sheet')).toContainText(`Queen - ${title}`);
    });
});

test('05 §1 brani salvati con degli a capo: all\'apertura diventano righe separate, senza contare come modifica', async ({ page }) => {
    const id = await createSong(page.request, { tab: doc({ type: 'paragraph', content: [text('uno'), { type: 'hardBreak' }, text('due')] }) });
    await page.goto(`/songs/${id}/edit`);
    expect(await sheetLines(page)).toEqual(['uno', 'due']);
    await page.locator('#form-cancel').click();
    await expect(page).toHaveURL(`/songs/${id}`);
});

test.describe('05 §2 Uso reale: appunti, chiusura della finestra, mouse', () => {
    test('05 §2 incolla dagli appunti veri del sistema (Ctrl+V)', async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.goto('/songs/create');
        await sheet(page).click();
        await page.evaluate(() => navigator.clipboard.writeText('prima\n\nterza'));
        await page.keyboard.press('Control+v');
        await expect.poll(() => sheetLines(page)).toEqual(['prima', '', 'terza']);
    });

    test('05 §2 chiudendo la finestra con modifiche non salvate chiede conferma il browser; senza modifiche no', async ({ page, context }) => {
        const id = await createSong(page.request);
        const dialogs = [];
        const watch = (target) => target.on('dialog', (dialog) => {
            dialogs.push(dialog.type());
            dialog.dismiss().catch(() => {});
        });

        const clean = await context.newPage();
        watch(clean);
        await clean.goto(`/songs/${id}/edit`);
        await clean.locator('.ProseMirror').click();
        await clean.close({ runBeforeUnload: true });
        await clean.waitForEvent('close');
        expect(dialogs).toEqual([]);

        watch(page);
        await page.goto(`/songs/${id}/edit`);
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('x');
        await page.close({ runBeforeUnload: true });
        await expect.poll(() => dialogs).toEqual(['beforeunload']);
    });

    test('05 §2 "Esci senza salvare" esce senza la conferma del browser', async ({ page }) => {
        const id = await createSong(page.request);
        const dialogs = [];
        page.on('dialog', (dialog) => {
            dialogs.push(dialog.type());
            dialog.accept().catch(() => {});
        });
        await page.goto(`/songs/${id}/edit`);
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('x');
        await page.locator('#form-cancel').click();
        await page.locator('#discard-changes a').click();
        await expect(page).toHaveURL(`/songs/${id}`);
        expect(dialogs).toEqual([]);
    });

    test('05 §2 un file trascinato sulla pagina non viene aperto; il testo trascinato sì', async ({ page }) => {
        await page.goto('/songs/create');
        const prevented = await page.evaluate(() => {
            const result = {};
            for (const kind of ['file', 'text']) {
                const data = new DataTransfer();
                if (kind === 'file') data.items.add(new File(['ciao'], 'brano.txt', { type: 'text/plain' }));
                else data.setData('text/plain', 'testo');
                for (const type of ['dragover', 'drop']) {
                    const event = new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true });
                    document.body.dispatchEvent(event);
                    result[`${kind}-${type}`] = event.defaultPrevented;
                }
            }
            return result;
        });
        expect(prevented['file-dragover']).toBe(true);
        expect(prevented['file-drop']).toBe(true);
        expect(prevented['text-dragover']).toBe(false);
        expect(prevented['text-drop']).toBe(false);
        await expect(page).toHaveURL('/songs/create');
    });

    test('05 §2 selezione a colonna con Alt + trascinamento del mouse', async ({ page }) => {
        const id = await createSong(page.request, { tab: doc(p('G|-----|'), p('D|-----|'), p('A|-----|')) });
        await page.goto(`/songs/${id}/edit`);
        const start = await charPoint(page, 0, 3);
        const end = await charPoint(page, 1, 4);
        await page.keyboard.down('Alt');
        await page.mouse.move(start.x - 3, start.y);
        await page.mouse.down();
        await page.mouse.move(end.x + 3, end.y, { steps: 8 });
        await page.mouse.up();
        await page.keyboard.up('Alt');
        await page.keyboard.type('7');
        expect(await sheetLines(page)).toEqual(['G|-7--|', 'D|-7--|', 'A|-----|']);
    });
});

test.describe('05 §2 Pagine e casi limite', () => {
    // Ogni paragrafo sta tutto in una pagina, dentro la zona scrivibile (pagina meno 2 cm di margine).
    async function paragraphsInsidePages(page, container) {
        return page.evaluate((selector) => {
            const margin = (2 / 2.54) * 96; // 2 cm in pixel CSS
            const pages = [...document.querySelectorAll('.tab-page')].map((element) => element.getBoundingClientRect());
            const outside = [];
            document.querySelectorAll(`${selector} p`).forEach((paragraph, index) => {
                const box = paragraph.getBoundingClientRect();
                const inside = pages.some((sheet) => box.top >= sheet.top + margin - 2 && box.bottom <= sheet.bottom - margin + 2);
                if (!inside) outside.push(index);
            });
            return { pages: pages.length, outside };
        }, container);
    }

    test('05 §2 un brano lungo va su più pagine A4 e nessuna riga resta a cavallo fra due pagine (form e anteprima)', async ({ page }) => {
        const lines = Array.from({ length: 140 }, (_, index) => p(`G|--${index}--|`));
        const id = await createSong(page.request, { tab: doc(...lines) });
        await page.goto(`/songs/${id}/edit`);
        await expect.poll(async () => (await paragraphsInsidePages(page, '.ProseMirror')).pages).toBeGreaterThanOrEqual(3);
        expect((await paragraphsInsidePages(page, '.ProseMirror')).outside).toEqual([]);
        await page.goto(`/songs/${id}`);
        await expect.poll(async () => (await paragraphsInsidePages(page, '.tab-sheet')).pages).toBeGreaterThanOrEqual(3);
        expect((await paragraphsInsidePages(page, '.tab-sheet')).outside).toEqual([]);
    });

    test('05 §2 incollare un testo molto lungo (3000 righe): un paragrafo per riga, la pagina resta usabile', async ({ page }) => {
        await page.goto('/songs/create');
        await sheet(page).click();
        const text = Array.from({ length: 3000 }, (_, index) => `G|--${index}--|`).join('\n');
        await paste(page, { plain: text });
        const lines = await sheetLines(page);
        expect(lines.length).toBe(3000);
        expect(lines.at(-1)).toBe('G|--2999--|');
        await page.keyboard.type('X');
        expect((await sheetLines(page)).at(-1)).toBe('G|--2999--|X');
    });

    test('05 §2 testo trascinato su una riga automatica: la riga non cambia', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Trascina');
        const point = await charPoint(page, 0, 3);
        await page.evaluate(({ x, y }) => {
            const data = new DataTransfer();
            data.setData('text/plain', 'INTRUSO');
            const target = document.elementFromPoint(x, y);
            target.dispatchEvent(new DragEvent('dragover', { dataTransfer: data, clientX: x, clientY: y, bubbles: true, cancelable: true }));
            target.dispatchEvent(new DragEvent('drop', { dataTransfer: data, clientX: x, clientY: y, bubbles: true, cancelable: true }));
        }, point);
        const lines = await sheetLines(page);
        expect(lines[0]).toBe('Queen - Trascina');
        expect(lines.filter((line) => line.includes('INTRUSO') && line.includes('Queen'))).toEqual([]);
    });

    test('05 §2 Ctrl+Z dopo che una riga automatica si è aggiornata annulla solo le modifiche del foglio', async ({ page }) => {
        await page.goto('/songs/create');
        await page.fill('#artist', 'Queen');
        await page.fill('#title', 'Primo');
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('abc');
        await page.fill('#title', 'Secondo');
        await sheet(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.press('Control+z');
        const lines = await sheetLines(page);
        expect(lines[0]).toBe('Queen - Secondo');
        expect(lines.join('')).not.toContain('abc');
        await page.keyboard.press('Control+y');
        expect((await sheetLines(page)).join('')).toContain('abc');
        expect((await sheetLines(page))[0]).toBe('Queen - Secondo');
    });
});

