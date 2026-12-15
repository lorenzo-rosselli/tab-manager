/*
| Specifiche: docs/05-foglio-ed-editor.md (form del brano e foglio).
*/

import { test, expect } from '@playwright/test';
import {
    createSong, uniqueTitle, doc, p, text, headerLine,
    sheet, sheetDoc, sheetLines, sheetNodes, cursorAtLine, paste, isOpen,
} from './helpers.js';

const STAFF = (name) => `${name}|${'-'.repeat(38)}`;

test.describe('05 §2 Campi del form', () => {
    test('05 §2 Corde: basso "4 corde" e "5 corde" (proposto 4), chitarra "6 corde", voce solo "—" e menu disattivato', async ({ page }) => {
        await page.goto('/songs/create');
        const visible = () => page.locator('#strings option:not([hidden])').allTextContents().then((items) => items.map((item) => item.trim()));
        await expect(page.locator('#instrument')).toHaveValue('bass');
        expect(await visible()).toEqual(['4 corde', '5 corde']);
        await expect(page.locator('#strings')).toHaveValue('4');
        await page.selectOption('#instrument', 'guitar');
        expect(await visible()).toEqual(['6 corde']);
        await expect(page.locator('#strings')).toHaveValue('6');
        await page.selectOption('#instrument', 'voice');
        expect(await visible()).toEqual(['—']);
        await expect(page.locator('#strings')).toBeDisabled();
    });

    test('05 §2 "Inserisci tabulatura vuota" è attivo solo con il numero di corde (il tooltip dice quante)', async ({ page }) => {
        await page.goto('/songs/create');
        await expect(page.locator('#tab-staff')).toBeEnabled();
        await expect(page.locator('#tab-staff')).toHaveAttribute('title', /4 corde/);
        await page.selectOption('#instrument', 'voice');
        await expect(page.locator('#tab-staff')).toBeDisabled();
    });
});

test.describe('05 §2 Righe automatiche', () => {
    test('05 §2 "Artista - Titolo" centrata, grassetto, 16 pt; "Strumento: Basso - gruppo" centrata, corsivo, 8 pt, solo con le spunte', async ({ page }) => {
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
        expect(info.content[0].text).toBe('Strumento: Basso - I Rossi');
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
        await page.selectOption('#strings', '5');
        await page.locator('#tab-staff').click();
        expect((await sheetLines(page)).slice(-5)).toEqual(['G', 'D', 'A', 'E', 'B'].map(STAFF));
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

    test('05 §2 "Info pulsanti del foglio": si apre dall\'icona "i", elenca le scorciatoie e si chiude con Esc', async ({ page }) => {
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
        await page.evaluate(() => history.back());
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
        await page.evaluate(() => history.back());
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
