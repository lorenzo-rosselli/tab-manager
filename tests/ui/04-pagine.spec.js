/*
| Specifiche: docs/04-pagine.md (aspetto generale, menu Opzioni, Libreria, anteprima, finestre).
| Le finestre degli aggiornamenti non sono qui: chiamano GitHub.
*/

import { test, expect } from '@playwright/test';
import { createSong, doc, headerLine, p, uniqueTitle } from './helpers.js';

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

test.describe('04 §2 Modalità leggio', () => {
    // Brano lungo: titolo automatico e 200 righe uguali, senza formattazione propria.
    const longSong = (request) => createSong(request, {
        title: 'Leggio',
        tab: doc(headerLine('Queen - Leggio'), ...Array.from({ length: 200 }, (_, n) => p(`G|---${n}---|`))),
    });
    const scrollTop = (page) => page.evaluate(() => document.scrollingElement.scrollTop);
    const button = (page, name) => page.getByRole('button', { name, exact: true });
    const ready = (page) => page.waitForSelector('body[data-stand-ready]', { state: 'attached' });
    // Altezza di 10 righe del foglio (già ingrandite), in pixel della finestra.
    const tenLines = (page) => page.evaluate(() => {
        const lines = [...document.querySelectorAll('.tab-sheet p')].filter((line) => line.textContent.startsWith('G|'));
        return lines[10].getBoundingClientRect().top - lines[0].getBoundingClientRect().top;
    });
    // Apre il leggio di un brano con l'orologio finto (fermo: il tempo passa solo con runFor).
    async function openStand(page, id) {
        await page.clock.install({ time: new Date('2026-12-16T10:00:00') });
        await page.goto(`/songs/${id}/stand`);
        await page.clock.pauseAt(new Date('2026-12-16T11:00:00'));
        await page.clock.runFor(100);
        await ready(page);
    }
    // Avvia e salta il conto alla rovescia (secondo play).
    async function playNow(page) {
        await page.keyboard.press(' ');
        await page.keyboard.press(' ');
        await expect(button(page, 'Pausa')).toBeVisible();
    }

    test('04 §2 l\'icona "Modalità leggio" (28 px) è sotto le altre icone, nell\'angolo in alto a destra del foglio', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}`);
        const link = page.locator('#music-stand-open');
        const box = await link.boundingBox();
        const remove = await page.locator('main button[aria-label="Elimina"]').boundingBox();
        const area = await page.locator('main .tab-paper').locator('..').boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(remove.y + remove.height);
        expect(box.y - area.y).toBeLessThan(20);
        expect(area.x + area.width - (box.x + box.width)).toBeLessThan(20);
        await expect(link).toHaveAttribute('title', 'Modalità leggio');
        const icon = await link.locator('svg').boundingBox();
        expect(icon.width).toBe(28);
        expect(icon.height).toBe(28);
    });

    test('04 §2 il leggio è una pagina a sé: una sola barra di scorrimento, finestra piena, mezza pagina, tutto il foglio', async ({ page }) => {
        const id = await longSong(page.request);
        await page.goto(`/songs/${id}`);
        const pages = await page.locator('main .tab-page').count();
        await page.locator('#music-stand-open').click();
        await expect(page).toHaveURL(`/songs/${id}/stand`);
        await ready(page);
        await expect(page.locator('header')).toHaveCount(0); // niente della pagina di prima
        const viewport = page.viewportSize();
        const pageBox = await page.locator('.tab-page').first().boundingBox();
        const expected = Math.min(2 * viewport.height, ((viewport.width - 32) * 29.7) / 21);
        expect(Math.abs(pageBox.height - expected)).toBeLessThan(2);
        await expect(page.locator('.tab-sheet')).toContainText('Queen - Leggio');
        await expect(page.locator('.tab-sheet')).toContainText('G|---199---|');
        await expect(page.locator('.tab-page')).toHaveCount(pages);
        // Un solo elemento che scorre: il documento.
        const scrollers = await page.evaluate(() => [...document.querySelectorAll('body *')]
            .filter((element) => ['auto', 'scroll'].includes(getComputedStyle(element).overflowY) && element.scrollHeight > element.clientHeight).length);
        expect(scrollers).toBe(0);
    });

    test('04 §2 comandi: ✕ in alto a destra; in basso velocità, torna all\'inizio, play, zoom', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}/stand`);
        await ready(page);
        const viewport = page.viewportSize();
        const close = await page.getByRole('link', { name: 'Esci dalla modalità leggio' }).boundingBox();
        expect(close.y).toBeLessThan(40);
        expect(viewport.width - (close.x + close.width)).toBeLessThan(40);
        const order = await page.locator('[data-stand-controls] button').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
        expect(order).toEqual(['Più lento', 'Più veloce', 'Torna all\'inizio', 'Avvia scorrimento', 'Rimpicciolisci', 'Ingrandisci']);
    });

    test('04 §2 tre blocchi in basso: velocità, torna all\'inizio e play al centro della finestra, zoom; alla stessa distanza', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}/stand`);
        await ready(page);
        const width = page.viewportSize().width;
        const block = (name) => page.locator(`[data-stand-block="${name}"]`);
        const center = (box) => box.x + box.width / 2;
        const [speed, play, zoom] = await Promise.all(['speed', 'play', 'zoom'].map((name) => block(name).boundingBox()));
        expect(Math.abs(center(play) - width / 2)).toBeLessThan(2); // play al centro della finestra
        expect(speed.x + speed.width).toBeLessThan(play.x); // stesso ordine, blocchi separati
        expect(play.x + play.width).toBeLessThan(zoom.x);
        expect(Math.abs((center(play) - center(speed)) - (center(zoom) - center(play)))).toBeLessThan(2); // equidistanti
        expect(center(speed)).toBeLessThan(width / 3); // velocità e zoom verso l'esterno
        expect(center(zoom)).toBeGreaterThan((2 * width) / 3);
        await expect(block('speed').getByRole('button')).toHaveCount(2);
        await expect(block('play').getByRole('button')).toHaveCount(2);
        await expect(block('zoom').getByRole('button')).toHaveCount(2);

        // Il conto alla rovescia compare sopra i due tasti, centrato.
        await page.keyboard.press(' ');
        const countdown = await page.locator('[data-stand-countdown]').boundingBox();
        expect(countdown.y + countdown.height).toBeLessThanOrEqual(play.y);
        expect(Math.abs(center(countdown) - center(play))).toBeLessThan(2);
        const playNow = await block('play').boundingBox();
        expect(playNow).toEqual(play); // il blocco non si allarga
    });

    test('04 §2 si parte fermi, dall\'inizio, velocità 1 e zoom 100%; − e + (pulsanti o tasti) vanno da 1 a 5', async ({ page }) => {
        const id = await longSong(page.request);
        await page.goto(`/songs/${id}/stand`);
        await ready(page);
        const speed = page.locator('[data-stand-speed]');
        await expect(button(page, 'Avvia scorrimento')).toBeVisible();
        await expect(button(page, 'Avvia scorrimento')).toHaveAttribute('title', 'Avvia scorrimento (spazio)');
        await expect(speed).toHaveText('Velocità 1');
        await expect(page.locator('[data-stand-zoom]')).toHaveText('Zoom 100%');
        await expect(button(page, 'Più lento')).toBeDisabled();
        expect(await scrollTop(page)).toBe(0);
        for (let n = 0; n < 3; n++) await button(page, 'Più veloce').click();
        await page.keyboard.press('+');
        await expect(speed).toHaveText('Velocità 5');
        await expect(button(page, 'Più veloce')).toBeDisabled();
        await page.keyboard.press('+');
        await expect(speed).toHaveText('Velocità 5');
        await page.keyboard.press('-');
        await expect(speed).toHaveText('Velocità 4');
        // Riaprendo si riparte dalla 1.
        await page.reload();
        await ready(page);
        await expect(speed).toHaveText('Velocità 1');
    });

    test('04 §2 partendo dall\'inizio lo scorrimento aspetta 45 secondi, con il conto alla rovescia; play di nuovo parte subito', async ({ page }) => {
        const id = await longSong(page.request);
        await openStand(page, id);
        const countdown = page.locator('[data-stand-countdown]');
        await expect(countdown).toBeHidden();
        await page.keyboard.press(' ');
        await expect(countdown).toHaveText('45 s allo scorrimento');
        await expect(button(page, 'Parti subito')).toBeVisible();
        await page.clock.runFor(30_500); // il conto alla rovescia si aggiorna a ogni fotogramma
        await expect(countdown).toHaveText('15 s allo scorrimento');
        expect(await scrollTop(page)).toBe(0);
        await page.clock.runFor(15_000);
        await expect(countdown).toBeHidden();
        await expect(button(page, 'Pausa')).toBeVisible();
        await page.clock.runFor(5000);
        expect(await scrollTop(page)).toBeGreaterThan(0);

        // Pausa a metà foglio e di nuovo play: parte subito.
        await page.keyboard.press(' ');
        const paused = await scrollTop(page);
        await page.keyboard.press(' ');
        await expect(countdown).toBeHidden();
        await page.clock.runFor(5000);
        expect(await scrollTop(page)).toBeGreaterThan(paused);

        // Torna all'inizio da fermi, poi play: di nuovo l'attesa; il pulsante play la salta.
        await page.keyboard.press(' ');
        await page.keyboard.press('Home');
        await button(page, 'Avvia scorrimento').click();
        await expect(countdown).toHaveText('45 s allo scorrimento');
        await button(page, 'Parti subito').click();
        await expect(countdown).toBeHidden();
        await page.clock.runFor(5000);
        expect(await scrollTop(page)).toBeGreaterThan(0);
    });

    test('04 §2 velocità 10, 15, 20, 25 e 30 righe al minuto; spazio mette in pausa', async ({ page }) => {
        const id = await longSong(page.request);
        await openStand(page, id);
        const lines = await tenLines(page);
        await playNow(page);
        await page.clock.runFor(60_000); // velocità 1: 10 righe in un minuto
        const first = await scrollTop(page);
        expect(Math.abs(first - lines) / lines).toBeLessThan(0.03);

        await page.keyboard.press(' ');
        await expect(button(page, 'Avvia scorrimento')).toBeVisible();
        await page.clock.runFor(10_000);
        expect(await scrollTop(page)).toBe(first);

        for (const [level, perMinute] of [[3, 20], [5, 30]]) {
            while (Number((await page.locator('[data-stand-speed]').textContent()).at(-1)) < level) await page.keyboard.press('+');
            const before = await scrollTop(page);
            await page.keyboard.press(' ');
            await page.clock.runFor(60_000);
            await page.keyboard.press(' ');
            const moved = (await scrollTop(page)) - before;
            expect(Math.abs(moved - (perMinute / 10) * lines) / ((perMinute / 10) * lines), `velocità ${level}`).toBeLessThan(0.03);
        }
    });

    test('04 §2 zoom da 100% a 10% di 10 in 10 (pulsanti o Ctrl − / Ctrl +), solo sul foglio; la velocità in righe non cambia', async ({ page }) => {
        const id = await longSong(page.request);
        await openStand(page, id);
        const zoom = page.locator('[data-stand-zoom]');
        const height = () => page.locator('.tab-page').first().boundingBox().then((box) => box.height);
        const full = await height();
        await expect(button(page, 'Ingrandisci')).toBeDisabled();
        await page.keyboard.press('Control+-');
        await expect(zoom).toHaveText('Zoom 90%');
        expect(Math.abs((await height()) - full * 0.9)).toBeLessThan(2);
        await button(page, 'Rimpicciolisci').click();
        await expect(zoom).toHaveText('Zoom 80%');
        for (let n = 0; n < 10; n++) await page.keyboard.press('Control+-');
        await expect(zoom).toHaveText('Zoom 10%');
        await expect(button(page, 'Rimpicciolisci')).toBeDisabled();
        expect(Math.abs((await height()) - full * 0.1)).toBeLessThan(2);
        await page.keyboard.press('Control+=');
        await expect(zoom).toHaveText('Zoom 20%');
        expect(await page.evaluate(() => window.devicePixelRatio)).toBe(1); // la finestra non si è ingrandita
        await expect(page.locator('[data-stand-speed]')).toHaveText('Velocità 1'); // Ctrl + non è la velocità

        // A 50% una riga è alta la metà, e in un minuto si scorrono sempre 10 righe.
        for (let n = 0; n < 3; n++) await page.keyboard.press('Control+=');
        await expect(zoom).toHaveText('Zoom 50%');
        const lines = await tenLines(page);
        expect(Math.abs((await height()) - full * 0.5)).toBeLessThan(2);
        await playNow(page);
        await page.clock.runFor(60_000);
        expect(Math.abs((await scrollTop(page)) - lines) / lines).toBeLessThan(0.03);

        // Riaprendo si riparte dal 100%.
        await page.reload();
        await ready(page);
        await expect(zoom).toHaveText('Zoom 100%');
    });

    test('04 §2 a fine foglio si ferma; play riparte dall\'inizio (con l\'attesa)', async ({ page }) => {
        const id = await createSong(page.request); // brano corto: poche righe da scorrere
        await openStand(page, id);
        await playNow(page);
        await page.clock.runFor(30 * 60_000);
        await expect(button(page, 'Avvia scorrimento')).toBeVisible();
        const end = await page.evaluate(() => document.scrollingElement.scrollHeight - document.scrollingElement.clientHeight);
        expect(Math.abs((await scrollTop(page)) - end)).toBeLessThanOrEqual(1);
        await page.keyboard.press(' ');
        expect(await scrollTop(page)).toBe(0);
        await expect(page.locator('[data-stand-countdown]')).toHaveText('45 s allo scorrimento');
    });

    test('04 §2 "Torna all\'inizio" (pulsante o Home) riporta all\'inizio del foglio e non cambia avvia / pausa', async ({ page }) => {
        const id = await longSong(page.request);
        await openStand(page, id);
        const start = button(page, 'Torna all\'inizio');
        await expect(start).toHaveAttribute('title', 'Torna all\'inizio (Home)');
        await playNow(page);
        await page.clock.runFor(20_000);
        expect(await scrollTop(page)).toBeGreaterThan(30);
        await start.click();
        expect(await scrollTop(page)).toBe(0);
        await expect(button(page, 'Pausa')).toBeVisible(); // continua a scorrere, senza attesa
        await page.clock.runFor(5000);
        expect(await scrollTop(page)).toBeGreaterThan(0);

        await page.keyboard.press(' '); // pausa
        await page.evaluate(() => { document.scrollingElement.scrollTop = 1500; });
        await page.keyboard.press('Home');
        expect(await scrollTop(page)).toBe(0);
        await expect(button(page, 'Avvia scorrimento')).toBeVisible(); // resta in pausa
    });

    test('04 §2 scorrendo a mano mentre va, riparte da lì', async ({ page }) => {
        const id = await longSong(page.request);
        await openStand(page, id);
        await playNow(page);
        await page.clock.runFor(1000);
        await page.evaluate(() => { document.scrollingElement.scrollTop = 2000; });
        await page.clock.runFor(1000);
        const now = await scrollTop(page);
        expect(now).toBeGreaterThan(2000);
        expect(now).toBeLessThan(2100);
    });

    test('04 §2 mentre scorre comandi, ✕ e puntatore si nascondono e ricompaiono muovendo il mouse; durante l\'attesa restano', async ({ page }) => {
        const id = await longSong(page.request);
        await openStand(page, id);
        const controls = page.locator('[data-stand-controls]');
        const close = page.locator('[data-stand-close]');
        await page.keyboard.press(' ');
        await page.clock.runFor(5000); // conto alla rovescia: restano
        await expect(controls).not.toHaveClass(/opacity-0/);
        await page.keyboard.press(' '); // parte subito
        await page.clock.runFor(3000);
        await expect(controls).toHaveClass(/opacity-0/);
        await expect(close).toHaveClass(/opacity-0/);
        await expect(page.locator('body')).toHaveClass(/cursor-none/);
        await page.mouse.move(200, 200);
        await page.mouse.move(220, 210);
        await expect(controls).not.toHaveClass(/opacity-0/);
        await expect(close).not.toHaveClass(/opacity-0/);
        await expect(page.locator('body')).not.toHaveClass(/cursor-none/);
    });

    test('04 §2 Esc e ✕ tornano all\'anteprima (com\'era, senza contorno sull\'icona); un altro Esc torna all\'elenco', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}`);
        await page.locator('#music-stand-open').click();
        await ready(page);
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(`/songs/${id}`);
        expect(await page.evaluate(() => document.activeElement?.id)).not.toBe('music-stand-open');
        await page.locator('#music-stand-open').click();
        await ready(page);
        await page.getByRole('link', { name: 'Esci dalla modalità leggio' }).click();
        await expect(page).toHaveURL(`/songs/${id}`);
        expect(await page.evaluate(() => document.activeElement?.id)).not.toBe('music-stand-open');
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL('/songs');
    });

    test('04 §2 aperto direttamente (senza l\'anteprima prima), Esc apre l\'anteprima del brano', async ({ page }) => {
        const id = await createSong(page.request);
        await page.goto(`/songs/${id}/stand`);
        await ready(page);
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(`/songs/${id}`);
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

test.describe('04 §2 Libreria: selezione di più brani', () => {
    // Brani di prova con un gruppo tutto loro: cercando il gruppo si vedono solo loro (l'archivio è condiviso).
    async function songs(page, count) {
        const band = uniqueTitle('Gruppo');
        const list = [];
        for (let i = 0; i < count; i++) {
            const title = uniqueTitle(`Selezione ${i}`);
            list.push({ id: await createSong(page.request, { title, band }), title, name: `Queen - ${title}` });
        }
        return { band, list };
    }
    const box = (page, song) => page.locator(`[data-select-song="${song.id}"]`);
    const bar = (page) => page.locator('#selection-bar');
    const library = (band) => `/songs?q=${encodeURIComponent(band)}`;

    test('04 §2 con un brano spuntato niente barra e le icone delle righe restano; la spunta non apre l\'anteprima', async ({ page }) => {
        const { band, list } = await songs(page, 2);
        await page.goto(library(band));
        await box(page, list[0]).check();
        await expect(page).toHaveURL(/\/songs\?q=/);
        await expect(page.locator('tr', { has: box(page, list[0]) })).toHaveAttribute('data-selected', '');
        await expect(bar(page)).toBeHidden();
        await expect(page.locator('tbody [data-row-actions]').first()).toBeVisible();
        await expect(page.locator('thead [data-row-actions]')).toBeVisible();
    });

    test('04 §2 con due brani: barra "2 brani selezionati", spariscono le icone delle righe e "Azioni"', async ({ page }) => {
        const { band, list } = await songs(page, 3);
        await page.goto(library(band));
        await box(page, list[0]).check();
        await box(page, list[1]).check();
        await expect(bar(page)).toBeVisible();
        await expect(bar(page)).toContainText('2 brani selezionati');
        for (const cell of await page.locator('[data-row-actions]').all()) {
            await expect(cell).toBeHidden();
        }
        await box(page, list[1]).uncheck();
        await expect(bar(page)).toBeHidden();
        await expect(page.locator('tbody [data-row-actions]').first()).toBeVisible();
    });

    test('04 §2 Scarica e Stampa valgono per tutti i brani, nell\'ordine di selezione; la stampa è una sola', async ({ page }) => {
        const { band, list } = await songs(page, 3);
        await page.goto(library(band));
        // Ordine di selezione: il terzo, il primo, il secondo.
        for (const song of [list[2], list[0], list[1]]) await box(page, song).check();
        const ids = [list[2], list[0], list[1]].map((song) => song.id).join(',');

        await expect(bar(page).locator('[data-selection-file="pdf"]')).toHaveAttribute('href', `/selection/pdf?ids=${ids}`);
        await expect(bar(page).locator('[data-selection-file="docx"]')).toHaveAttribute('href', `/selection/docx?ids=${ids}`);

        await bar(page).getByRole('button', { name: 'Stampa' }).click();
        await expect(page.locator('#print-frame')).toHaveAttribute('src', `/selection/print?ids=${ids}`);
        await expect(page.frameLocator('#print-frame').locator('.tab-print')).toHaveCount(3);
    });

    test('04 §2 la spunta dell\'intestazione seleziona tutto l\'elenco; Deseleziona tutti toglie le spunte e la barra', async ({ page }) => {
        const { band, list } = await songs(page, 3);
        await page.goto(library(band));
        const all = page.locator('[data-select-all]');

        await all.check();
        await expect(bar(page)).toContainText('3 brani selezionati');
        for (const song of list) await expect(box(page, song)).toBeChecked();

        await box(page, list[1]).uncheck();
        expect(await all.evaluate((input) => input.indeterminate)).toBe(true);

        await bar(page).getByRole('button', { name: 'Deseleziona tutti' }).click();
        await expect(bar(page)).toBeHidden();
        for (const song of list) await expect(box(page, song)).not.toBeChecked();
    });

    test('04 §2 le spunte restano cambiando ricerca e ricaricando; quelle nascoste dalla ricerca contano', async ({ page }) => {
        const first = await songs(page, 2);
        const second = await songs(page, 1);
        await page.goto(library(first.band));
        await box(page, first.list[0]).check();
        await box(page, first.list[1]).check();

        await page.goto(library(second.band));
        await expect(bar(page)).toContainText('2 brani selezionati');
        await expect(bar(page)).toContainText("(2 non visibili nell'elenco)");
        await box(page, second.list[0]).check();
        await expect(bar(page)).toContainText('3 brani selezionati');
        await expect(bar(page)).toContainText("(2 non visibili nell'elenco)");

        await page.reload();
        await expect(bar(page)).toContainText('3 brani selezionati');
        await expect(box(page, second.list[0])).toBeChecked();
    });

    test('04 §2 Elimina: conferma come quella di un brano, "N brani verranno eliminati" e l\'elenco "Artista - Titolo"', async ({ page }) => {
        const { band, list } = await songs(page, 2);
        await page.goto(library(band));
        await box(page, list[1]).check();
        await box(page, list[0]).check();

        await bar(page).getByRole('button', { name: 'Elimina' }).click();
        const dialog = page.locator('#delete-selection');
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute('role', 'alertdialog');
        await expect(dialog).toContainText('2 brani verranno eliminati definitivamente:');
        await expect(dialog.locator('li')).toHaveText([list[1].name, list[0].name]);

        // Annulla non cambia niente.
        await dialog.getByRole('button', { name: 'Annulla' }).click();
        await expect(dialog).toBeHidden();
        await expect(box(page, list[0])).toBeChecked();

        await bar(page).getByRole('button', { name: 'Elimina' }).click();
        await dialog.getByRole('button', { name: 'Conferma eliminazione' }).click();
        await expect(page.locator('main')).toContainText('2 brani eliminati.');
        expect(new URL(page.url()).searchParams.get('q'), 'resta la ricerca').toBe(band);
        await expect(page.locator('main')).toContainText(`Nessun brano trovato per «${band}».`);
        await expect(bar(page)).toBeHidden();
    });
    test('04 §2 nomi con caratteri speciali: nella conferma sono testo, non HTML (niente codice eseguito)', async ({ page }) => {
        const band = uniqueTitle('Gruppo');
        const title = `<img src=x onerror="window.__xss = 1"> ${uniqueTitle('Brano')}`;
        const strange = { id: await createSong(page.request, { title, band }), name: `Queen - ${title}` };
        const normal = { id: await createSong(page.request, { band }) };
        await page.goto(library(band));
        await box(page, strange).check();
        await box(page, normal).check();
        await bar(page).getByRole('button', { name: 'Elimina' }).click();
        const dialog = page.locator('#delete-selection');
        await expect(dialog.locator('li').first()).toHaveText(strange.name);
        await expect(dialog.locator('img')).toHaveCount(0);
        expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });

    test('04 §2 un brano spuntato ed eliminato (dalla sua anteprima) sparisce dalla selezione', async ({ page }) => {
        const { band, list } = await songs(page, 2);
        await page.goto(library(band));
        await box(page, list[0]).check();
        await box(page, list[1]).check();
        await expect(bar(page)).toContainText('2 brani selezionati');

        await page.goto(`/songs/${list[0].id}`);
        await page.getByRole('button', { name: 'Elimina' }).click();
        await page.getByRole('button', { name: 'Conferma eliminazione' }).click();
        await expect(page.locator('main')).toContainText('Brano eliminato.');

        await page.goto(library(band));
        await expect(box(page, list[1])).toBeChecked();
        await expect(bar(page)).toBeHidden();
        await expect(page.locator('tbody [data-row-actions]').first()).toBeVisible();
    });

    test('04 §2 tornando con Indietro dall\'anteprima le spunte sono quelle attuali', async ({ page }) => {
        const { band, list } = await songs(page, 3);
        await page.goto(library(band));
        await box(page, list[0]).check();
        await box(page, list[1]).check();

        // Si apre un brano cliccando la riga, e da lì si torna indietro.
        await page.locator('tr', { has: box(page, list[2]) }).getByRole('link', { name: list[2].title }).click();
        await expect(page).toHaveURL(new RegExp(`/songs/${list[2].id}$`));
        await page.goBack();
        await expect(bar(page)).toContainText('2 brani selezionati');
        await expect(box(page, list[0])).toBeChecked();
        await expect(box(page, list[2])).not.toBeChecked();

        // Se intanto la selezione cambia (qui: svuotata dall'anteprima), tornando indietro si vede quella nuova.
        await page.locator('tr', { has: box(page, list[2]) }).getByRole('link', { name: list[2].title }).click();
        await expect(page).toHaveURL(new RegExp(`/songs/${list[2].id}$`));
        await page.evaluate(() => sessionStorage.setItem('tab-manager-selection', '[]'));
        await page.goBack();
        await expect(bar(page)).toBeHidden();
        await expect(box(page, list[0])).not.toBeChecked();
    });

    test('04 §2 "Seleziona tutti" aggiunge i brani nell\'ordine dell\'elenco e non tocca quelli nascosti dalla ricerca', async ({ page }) => {
        const hidden = await songs(page, 2);
        const shown = await songs(page, 3);
        await page.goto(library(hidden.band));
        await box(page, hidden.list[1]).check();
        await box(page, hidden.list[0]).check();

        await page.goto(library(shown.band));
        await page.locator('[data-select-all]').check();
        await expect(bar(page)).toContainText('5 brani selezionati');
        const listOrder = await page.locator('[data-select-song]').evaluateAll((boxes) => boxes.map((item) => item.dataset.selectSong));
        const expected = [hidden.list[1].id, hidden.list[0].id, ...listOrder].join(',');
        await expect(bar(page).locator('[data-selection-file="pdf"]')).toHaveAttribute('href', `/selection/pdf?ids=${expected}`);

        await page.locator('[data-select-all]').uncheck();
        await expect(bar(page)).toContainText('2 brani selezionati');
        await expect(bar(page)).toContainText("(2 non visibili nell'elenco)");
        for (const song of shown.list) await expect(box(page, song)).not.toBeChecked();
    });
    test('04 §2 nella stampa di più brani ogni brano parte su una pagina nuova', async ({ page }) => {
        const { band, list } = await songs(page, 3);
        await page.goto(library(band));
        for (const song of list) await box(page, song).check();
        await bar(page).getByRole('button', { name: 'Stampa' }).click();

        const sheets = page.frameLocator('#print-frame').locator('.tab-print');
        await expect(sheets).toHaveCount(3);
        const breaks = await sheets.evaluateAll((items) => items.map((item) => getComputedStyle(item).breakBefore));
        expect(breaks).toEqual(['auto', 'page', 'page']);
    });
});
