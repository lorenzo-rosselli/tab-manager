/*
| Funzioni comuni dei test dell'interfaccia.
*/

import { expect } from '@playwright/test';

/* ---------------- Fogli (documenti Tiptap) ---------------- */

export function text(value, { bold, italic, size, font, color } = {}) {
    const marks = [];
    if (bold) marks.push({ type: 'bold' });
    if (italic) marks.push({ type: 'italic' });
    if (size || font || color) marks.push({ type: 'textStyle', attrs: { fontSize: size ?? null, fontFamily: font ?? null, color: color ?? null } });
    return marks.length ? { type: 'text', text: value, marks } : { type: 'text', text: value };
}
export function p(content = null, attrs = null) {
    const node = { type: 'paragraph' };
    if (attrs) node.attrs = attrs;
    if (typeof content === 'string') node.content = [text(content)];
    else if (Array.isArray(content) && content.length) node.content = content;
    return node;
}
export const doc = (...content) => ({ type: 'doc', content });

// Righe automatiche come le scrive l'app (vedi docs/05, "Righe automatiche").
export const headerLine = (value) => p([text(value, { bold: true, size: '16pt' })], { textAlign: 'center', auto: 'header', autoText: value });
export const infoLine = (value) => p([text(value, { italic: true, size: '8pt' })], { textAlign: 'center', auto: 'info', autoText: value });

/* ---------------- Brani ---------------- */

let counter = 0;
// Titolo diverso a ogni chiamata: i test condividono lo stesso archivio.
export const uniqueTitle = (base = 'Brano di prova') => `${base} ${Date.now()}-${++counter}`;

// Crea un brano con una richiesta come quella del form (senza passare dall'interfaccia) e restituisce l'id.
export async function createSong(request, fields = {}) {
    const title = fields.title ?? uniqueTitle();
    const artist = fields.artist ?? 'Queen';
    const tab = fields.tab ?? doc(headerLine(`${artist} - ${title}`), p(), p('G|-----5-----|'));
    const response = await request.post('/songs', {
        form: {
            artist, title, band: fields.band ?? '', instrument: fields.instrument ?? 'bass',
            tuning: fields.tuning ?? '4-standard', show_instrument: fields.show_instrument ?? '0', show_band: fields.show_band ?? '0',
            tab: JSON.stringify(tab),
        },
        maxRedirects: 0,
    });
    expect(response.status(), 'il brano di prova si salva').toBe(302);
    return Number(response.headers().location.split('/').at(-1));
}

/* ---------------- Foglio nel form ---------------- */

export const sheet = (page) => page.locator('.ProseMirror');
// Il documento del foglio, letto dal campo nascosto "tab" (aggiornato a ogni modifica).
export const sheetDoc = (page) => page.locator('input[name="tab"]').inputValue().then((value) => JSON.parse(value));
// Testo di ogni blocco del foglio ("<PB>" per un'interruzione di pagina).
export async function sheetLines(page) {
    return (await sheetDoc(page)).content.map((node) => (node.type === 'pageBreak'
        ? '<PB>'
        : (node.content ?? []).map((child) => child.text ?? '').join('')));
}
// Paragrafi del foglio come nodi JSON.
export const sheetNodes = async (page) => (await sheetDoc(page)).content;

// Mette il cursore all'inizio della riga n (0 = prima riga del foglio).
export async function cursorAtLine(page, n, where = 'Home') {
    await sheet(page).locator(':scope > *').nth(n).click();
    await page.keyboard.press(where);
}

// Incolla nel foglio come farebbe il browser (evento "paste" con gli appunti indicati).
export async function paste(page, { plain = '', html = null } = {}) {
    await page.evaluate(({ plain, html }) => {
        const data = new DataTransfer();
        data.setData('text/plain', plain);
        if (html !== null) data.setData('text/html', html);
        document.querySelector('.ProseMirror').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    }, { plain, html });
}

export const isOpen = (page, selector) => page.locator(selector).evaluate((element) => element.matches(':popover-open'));
