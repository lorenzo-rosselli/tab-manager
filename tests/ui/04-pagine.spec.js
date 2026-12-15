/*
| Specifiche: docs/04-pagine.md (aspetto generale, menu Opzioni, Libreria, anteprima, finestre).
| Le finestre degli aggiornamenti non sono qui: chiamano GitHub.
*/

import { test, expect } from '@playwright/test';
import { createSong, uniqueTitle } from './helpers.js';

test.describe('04 §1 Aspetto generale', () => {
    test('04 §1 senza cookie il tema è scuro (classe dark e scheme-dark su <html>)', async ({ page }) => {
        await page.goto('/songs');
        await expect(page.locator('html')).toHaveClass(/(^|\s)dark(\s|$)/);
        await expect(page.locator('html')).toHaveClass(/scheme-dark/);
    });

    test('04 §1 l\'interruttore del tema cambia subito tema, salva il cookie theme e la scelta resta', async ({ page, context }) => {
        await page.goto('/songs');
        await page.locator('#options-menu summary').click();
        await page.locator('#theme-toggle').click();
        await expect(page.locator('html')).not.toHaveClass(/(^|\s)dark(\s|$)/);
        await expect(page.locator('html')).toHaveClass(/scheme-light/);
        await expect(page.locator('#options-menu')).toHaveAttribute('open', '', { timeout: 1000 });
        const cookie = (await context.cookies()).find((item) => item.name === 'theme');
        expect(cookie?.value).toBe('light');
        await page.reload();
        await expect(page.locator('html')).not.toHaveClass(/(^|\s)dark(\s|$)/);
        await context.clearCookies();
    });

    test('04 §1 titolo della finestra "Tab-Manager…" uguale in tutte le pagine', async ({ page }) => {
        const id = await createSong(page.request);
        const titles = [];
        for (const url of ['/songs', '/songs/create', `/songs/${id}`, `/songs/${id}/edit`]) {
            await page.goto(url);
            titles.push(await page.title());
        }
        expect(titles[0]).toMatch(/^Tab-Manager/);
        expect(new Set(titles).size).toBe(1);
    });

    test('04 §1 logo e nome dell\'app nell\'intestazione non sono un link', async ({ page }) => {
        await page.goto('/songs');
        await expect(page.locator('header a', { hasText: 'Tab Manager' })).toHaveCount(0);
    });

    test('04 §1 menu Opzioni: Tema, Scarica backup, Ripristina backup, Info aggiornamenti, Cerca aggiornamenti, in quest\'ordine', async ({ page }) => {
        await page.goto('/songs');
        await page.locator('#options-menu summary').click();
        const menu = page.locator('#options-menu');
        const text = (await menu.innerText()).replace(/\s+/g, ' ');
        const order = ['Tema:', 'Scarica backup', 'Ripristina backup', 'Info aggiornamenti', 'Cerca aggiornamenti'].map((label) => text.indexOf(label));
        expect(order.every((index) => index >= 0)).toBe(true);
        expect([...order].sort((a, b) => a - b)).toEqual(order);
        await expect(page.locator('#download-backup')).toHaveAttribute('href', '/backup');
    });

    test('04 §1 il menu Opzioni si chiude con Esc e cliccando fuori', async ({ page }) => {
        await page.goto('/songs');
        const menu = page.locator('#options-menu');
        await page.locator('#options-menu summary').click();
        await expect(menu).toHaveAttribute('open', '');
        await page.keyboard.press('Escape');
        await expect(menu).not.toHaveAttribute('open', '');
        await expect(page).toHaveURL('/songs');
        await page.locator('#options-menu summary').click();
        await page.locator('h1').click();
        await expect(menu).not.toHaveAttribute('open', '');
    });

    test('04 §1 nel form non ci sono l\'icona "Nuovo brano", il pulsante dell\'aggiornamento e il menu Opzioni', async ({ page }) => {
        await page.goto('/songs/create');
        await expect(page.locator('header a[aria-label="Nuovo brano"]')).toHaveCount(0);
        await expect(page.locator('#options-menu')).toHaveCount(0);
        await expect(page.locator('#update-available')).toHaveCount(0);
        await page.goto('/songs');
        await expect(page.locator('header a[aria-label="Nuovo brano"]')).toHaveCount(1);
    });

    test('04 §1 menu a tendina, finestre e modali hanno la classe "panel" (sfondo diverso dalla pagina)', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto('/songs');
        await expect(page.locator('#options-menu > div.panel')).toHaveCount(1);
        await page.goto(`/songs/${id}`);
        await expect(page.locator('[data-download-menu]')).toHaveClass(/(^|\s)panel(\s|$)/);
        await expect(page.locator('[id^="delete-song-"][popover]')).toHaveClass(/(^|\s)panel(\s|$)/);
        await page.goto(`/songs/${id}/edit`);
        for (const selector of ['#discard-changes', '#reload-page', '#tab-help-dialog']) {
            await expect(page.locator(selector)).toHaveClass(/(^|\s)panel(\s|$)/);
        }
        const backgrounds = await page.evaluate(() => {
            document.getElementById('discard-changes').showPopover();
            const panel = getComputedStyle(document.getElementById('discard-changes')).backgroundColor;
            const body = getComputedStyle(document.body).backgroundColor;
            document.getElementById('discard-changes').hidePopover();
            return { panel, body };
        });
        expect(backgrounds.panel).not.toBe(backgrounds.body);
    });
});

test.describe('04 §2 Libreria', () => {
    test('04 §2 colonne della tabella e casella di ricerca', async ({ page }) => {
        await createSong(page.request);
        await page.goto('/songs');
        const headers = (await page.locator('thead th').allInnerTexts()).map((item) => item.trim());
        for (const label of ['Artista originale', 'Titolo', 'Il mio gruppo', 'Strumento', 'Data ultimo aggiornamento', 'Azioni']) {
            expect(headers.some((header) => header.startsWith(label)), label).toBe(true);
        }
        await expect(page.locator('input[name="q"]')).toHaveAttribute('placeholder', 'Cerca per artista, titolo, gruppo o strumento');
    });

    test('04 §2 ricerca senza risultati: "Nessun brano trovato per «…»."', async ({ page }) => {
        await page.goto('/songs?q=zzz-nessun-brano-zzz');
        await expect(page.locator('main')).toContainText('Nessun brano trovato per «zzz-nessun-brano-zzz».');
    });

    test('04 §2 intestazioni ordinabili: crescente → decrescente → tolta, con la riga "Ordinato per:" e "Azzera ordinamento"', async ({ page }) => {
        await createSong(page.request);
        await page.goto('/songs');
        await expect(page.locator('main')).not.toContainText('Ordinato per:');
        await page.locator('thead a', { hasText: 'Titolo' }).click();
        await expect(page).toHaveURL(/sort=title/);
        await expect(page.locator('main')).toContainText('Ordinato per:');
        await page.locator('thead a', { hasText: 'Titolo' }).click();
        await expect(page).toHaveURL(/sort=-title/);
        await page.locator('thead a', { hasText: 'Titolo' }).click();
        await expect(page).not.toHaveURL(/sort=/);
        await page.goto('/songs?sort=artist,-title&q=Queen');
        await page.locator('[aria-label="Azzera ordinamento"]').click();
        await expect(page).not.toHaveURL(/sort=/);
        await expect(page).toHaveURL(/q=Queen/);
    });

    test('04 §2 cliccando su una riga si apre l\'anteprima del brano', async ({ page }) => {
        const title = uniqueTitle('Riga');
        const id = await createSong(page.request, { title });
        await page.goto(`/songs?q=${encodeURIComponent(title)}`);
        // Clic con il mouse sulla cella "Strumento", lontano dal link del titolo (il link copre tutta la riga).
        const cell = await page.locator('tbody tr').first().locator('td').nth(3).boundingBox();
        await page.mouse.click(cell.x + cell.width / 2, cell.y + cell.height / 2);
        await expect(page).toHaveURL(`/songs/${id}`);
    });

    test('04 §2 conferma di eliminazione: "\\"Artista - Titolo\\" verrà eliminato definitivamente."', async ({ page }) => {
        const title = uniqueTitle('Da eliminare');
        const id = await createSong(page.request, { title });
        await page.goto(`/songs/${id}`);
        await page.locator('button[aria-label="Elimina"]').click();
        const dialog = page.locator(`#delete-song-${id}`);
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(`"Queen - ${title}" verrà eliminato definitivamente.`);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(`/songs/${id}`, { timeout: 1000 });
        await page.locator('button[aria-label="Elimina"]').click();
        await dialog.locator('button[aria-label="Conferma eliminazione"]').click();
        await expect(page).toHaveURL('/songs');
        await expect(page.locator('body')).toContainText('Brano eliminato.');
    });

    test('04 §2 menu "Scarica / esporta": due icone di 48 px, "Scarica .pdf" e "Scarica .docx"; si chiude con Esc', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}`);
        await page.locator('button[aria-label="Scarica / esporta"]').click();
        const menu = page.locator('[data-download-menu]');
        await expect(menu).toBeVisible();
        await expect(menu.locator(`a[href="/songs/${id}/pdf"]`)).toHaveAttribute('title', 'Scarica .pdf');
        await expect(menu.locator(`a[href="/songs/${id}/docx"]`)).toHaveAttribute('title', 'Scarica .docx');
        const size = await menu.locator('svg').first().boundingBox();
        expect(Math.round(size.width)).toBe(48);
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(page).toHaveURL(`/songs/${id}`, { timeout: 1000 });
    });

    test('04 §2 il .docx si scarica dal menu e il menu si chiude', async ({ page }) => {
        const id = await createSong(page.request, { artist: 'Queen', title: 'Scaricami' });
        await page.goto(`/songs/${id}`);
        await page.locator('button[aria-label="Scarica / esporta"]').click();
        const download = page.waitForEvent('download');
        await page.locator(`[data-download-menu] a[href="/songs/${id}/docx"]`).click();
        expect((await download).suggestedFilename()).toBe('Queen - Scaricami.docx');
        await expect(page.locator('[data-download-menu]')).toBeHidden();
    });
});

test.describe('04 §2 Anteprima', () => {
    test('04 §2 icone nell\'ordine: Torna all\'elenco, Modifica, Scarica / esporta, Stampa, Elimina', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}`);
        const labels = await page.locator('main [aria-label]').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
        const wanted = ['Torna all\'elenco', 'Modifica', 'Scarica / esporta', 'Stampa', 'Elimina'];
        const positions = wanted.map((label) => labels.indexOf(label));
        expect(positions.every((index) => index >= 0)).toBe(true);
        expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    });

    test('04 §2 Esc nell\'anteprima torna all\'elenco; con la conferma di eliminazione aperta chiude solo quella', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}`);
        await page.locator('button[aria-label="Elimina"]').click();
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(`/songs/${id}`, { timeout: 1000 });
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL('/songs');
    });

    test('04 §2 il foglio è mostrato su pagine A4 (una pagina per un brano corto)', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}`);
        await expect(page.locator('.tab-page')).toHaveCount(1);
        await expect(page.locator('.tab-sheet')).toContainText('G|-----5-----|');
    });
});

test.describe('04 §2 Ripristina backup', () => {
    test('04 §2 scelto il file si apre la conferma con il nome del file; Annulla chiude senza fare niente', async ({ page }) => {
        await page.goto('/songs');
        await page.locator('#restore-dialog [data-file-input]').setInputFiles({
            name: 'mio-backup.zip', mimeType: 'application/zip', buffer: Buffer.from('PK'),
        });
        const dialog = page.locator('#restore-dialog');
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('[data-state="confirm"]')).toContainText('mio-backup.zip');
        await expect(dialog.locator('[data-state="confirm"]')).toContainText('prima del ripristino');
        await dialog.locator('[data-state="confirm"] [data-close]').click();
        await expect(dialog).toBeHidden();
    });

    test('04 §2 un file non valido mostra il motivo e "L\'archivio dei brani non è stato modificato."', async ({ page }) => {
        await page.goto('/songs');
        await page.locator('#restore-dialog [data-file-input]').setInputFiles({
            name: 'non-valido.sqlite', mimeType: 'application/octet-stream', buffer: Buffer.from('non sono un backup'),
        });
        const dialog = page.locator('#restore-dialog');
        await dialog.locator('[data-restore]').click();
        await expect(dialog.locator('[data-state="error"]')).toBeVisible();
        await expect(dialog.locator('[data-state="error"]')).toContainText("L'archivio dei brani non è stato modificato.");
    });
});
