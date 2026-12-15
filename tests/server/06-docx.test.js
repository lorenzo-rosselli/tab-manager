/*
| Specifiche: docs/06-export-e-backup.md, §1 "Generazione dei file .docx e .pdf" (server/docx.js, nomi dei file).
| Il file .docx si apre come ZIP e si controlla il suo word/document.xml (e word/styles.xml).
*/

import { app, songData, doc, p, pageBreak, text } from './helpers.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
const { generateDocx, docxFilename, songFilename } = await app('server/docx.js');
const { pdfFilename } = await app('server/pdf.js');

// XML del documento e degli stili di un brano con il foglio indicato.
async function docxXml(sheet) {
    const files = unzipSync(new Uint8Array(await generateDocx(songData({ tab: sheet }))));
    return {
        body: strFromU8(files['word/document.xml']),
        styles: strFromU8(files['word/styles.xml'] ?? new Uint8Array()),
    };
}
// Paragrafi del documento (<w:p>...</w:p>), nell'ordine.
const paragraphsOf = (xml) => xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [];

describe('06 §1 Nomi dei file', () => {
    test('06 §1 docxFilename e pdfFilename: "Artista - Titolo" + estensione', () => {
        const song = songData();
        assert.equal(docxFilename(song), 'Queen - Another One Bites the Dust.docx');
        assert.equal(pdfFilename(song), 'Queen - Another One Bites the Dust.pdf');
    });

    test('06 §1 songFilename toglie i caratteri non validi per Windows e gli spazi doppi', () => {
        const name = songFilename(songData({ artist: 'AC/DC', title: 'What?  "Live" <1> | a:b * c\\d' }));
        assert.doesNotMatch(name, /[\\/:*?"<>|]/);
        assert.doesNotMatch(name, / {2}/);
        assert.ok(name.startsWith('AC'));
    });

    test('06 §1 songFilename: al massimo 150 caratteri contati come Windows (un\'emoji vale 2)', () => {
        assert.ok(songFilename(songData({ artist: 'A', title: 'x'.repeat(300) })).length <= 150);
        const emoji = songFilename(songData({ artist: 'A', title: '🎸'.repeat(200) }));
        assert.ok(emoji.length <= 150, `lunghezza UTF-16: ${emoji.length}`);
        assert.ok(!/[\uD800-\uDBFF]$/.test(emoji), 'un\'emoji non resta tagliata a metà');
    });

    test('06 §1 songFilename: niente punti e spazi in fondo', () => {
        assert.doesNotMatch(songFilename(songData({ artist: 'A', title: 'Fine...  ' })), /[. ]$/);
    });

    test('06 §1 songFilename: "tabulatura" se non resta nessuna lettera o cifra (artista e titolo vuoti o fatti solo di caratteri non validi)', () => {
        assert.equal(songFilename(songData({ artist: '', title: '' })), 'tabulatura');
        assert.equal(songFilename(songData({ artist: '???', title: '***' })), 'tabulatura');
    });
});

describe('06 §1 Contenuto del file .docx', () => {
    test('06 §1 pagina A4 (11906 × 16838 twip) con margini di 2 cm (1134 twip)', async () => {
        const { body } = await docxXml(doc(p('x')));
        assert.match(body, /<w:pgSz[^>]*w:w="11906"[^>]*w:h="16838"/);
        for (const side of ['top', 'right', 'bottom', 'left']) {
            assert.match(body, new RegExp(`<w:pgMar[^>]*w:${side}="1134"`), side);
        }
    });

    test('06 §1 formattazione predefinita: Lucida Console 12 pt (24 mezzi punti)', async () => {
        const { styles } = await docxXml(doc(p('x')));
        const defaults = styles.match(/<w:docDefaults>[\s\S]*?<\/w:docDefaults>/)?.[0] ?? styles;
        assert.match(defaults, /w:ascii="Lucida Console"/);
        assert.match(defaults, /<w:sz w:val="24"\/>/);
    });

    test('06 §1 un paragrafo per paragrafo, con interlinea singola e spaziatura 0; le righe vuote restano', async () => {
        const { body } = await docxXml(doc(p('uno'), p(), p('tre')));
        const paras = paragraphsOf(body);
        assert.equal(paras.length, 3);
        for (const para of paras) {
            assert.match(para, /<w:spacing[^>]*w:line="240"/);
            assert.match(para, /<w:spacing[^>]*w:lineRule="auto"/);
            assert.match(para, /<w:spacing[^>]*w:before="0"/);
            assert.match(para, /<w:spacing[^>]*w:after="0"/);
        }
    });

    test('06 §1 allineamento left / center / right', async () => {
        const { body } = await docxXml(doc(p('a', { textAlign: 'left' }), p('b', { textAlign: 'center' }), p('c', { textAlign: 'right' })));
        const paras = paragraphsOf(body);
        assert.match(paras[1], /<w:jc w:val="center"\/>/);
        assert.match(paras[2], /<w:jc w:val="right"\/>/);
        assert.doesNotMatch(body, /w:val="(start|end|both)"/);
    });

    test('06 §1 il paragrafo dopo un\'interruzione di pagina ha pageBreakBefore, senza riga vuota in cima', async () => {
        const { body } = await docxXml(doc(p('uno'), pageBreak(), p('due')));
        const paras = paragraphsOf(body);
        assert.equal(paras.length, 2);
        assert.match(paras[1], /<w:pageBreakBefore\/>/);
        assert.doesNotMatch(paras[0], /pageBreakBefore/);
    });

    test('06 §1 testo con font, dimensione, grassetto, corsivo, sottolineato, colore ed evidenziatore', async () => {
        const { body } = await docxXml(doc(p([text('G|-5-', { bold: true, italic: true, underline: true, font: 'Courier New', size: '14pt', color: '#C00000', highlight: '#FFFF00' })])));
        const run = body.match(/<w:r>[\s\S]*?G\|-5-[\s\S]*?<\/w:r>/)?.[0] ?? '';
        assert.match(run, /<w:b\/>/);
        assert.match(run, /<w:i\/>/);
        assert.match(run, /<w:u w:val="single"\/>/);
        assert.match(run, /<w:color w:val="C00000"\/>/);
        assert.match(run, /<w:highlight w:val="yellow"\/>/);
        assert.match(run, /w:ascii="Courier New"/);
        assert.match(run, /<w:sz w:val="28"\/>/);
    });

    test('06 §1 senza colore il testo è automatico (nessun w:color)', async () => {
        const { body } = await docxXml(doc(p('nero')));
        assert.doesNotMatch(body, /<w:color /);
    });

    test('06 §1 gli spazi restano (xml:space="preserve")', async () => {
        const { body } = await docxXml(doc(p('  G|-5-  -7-')));
        assert.match(body, /<w:t xml:space="preserve">  G\|-5-  -7-<\/w:t>/);
    });

    test('06 §1 & e < > vengono protetti e il file resta leggibile', async () => {
        const { body } = await docxXml(doc(p('A & B <7>')));
        assert.ok(body.includes('A &amp; B &lt;7&gt;'));
    });

    test('06 §1 una riga vuota con font o dimensione contiene uno spazio con quel formato', async () => {
        const { body } = await docxXml(doc(p('x'), p(null, { fontFamily: 'Courier New', fontSize: '16pt' })));
        const empty = paragraphsOf(body)[1];
        assert.match(empty, /<w:t xml:space="preserve"> <\/w:t>/);
        assert.match(empty, /w:ascii="Courier New"/);
        assert.match(empty, /<w:sz w:val="32"\/>/);
    });

    test('06 §1 un a capo dentro un paragrafo (brani salvati prima) diventa un\'interruzione di riga', async () => {
        const { body } = await docxXml(doc({ type: 'paragraph', content: [text('uno'), { type: 'hardBreak' }, text('due')] }));
        assert.equal(paragraphsOf(body).length, 1);
        assert.match(body, /<w:br\/>/);
    });

    test('06 §1 nel file .docx non c\'è nessuna intestazione aggiunta dall\'app', async () => {
        const { body } = await docxXml(doc(p('solo questo')));
        assert.ok(!body.includes('Queen'));
        assert.ok(!body.includes('Another One Bites the Dust'));
    });
});
