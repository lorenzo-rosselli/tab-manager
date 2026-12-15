/*
| Specifiche: docs/03-server-e-dati.md, §3 "Validazione" (server/validation.js).
*/

import { app, formFields, doc, p } from './helpers.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
const { cleanInput, validateSong } = await app('server/validation.js');

const validate = (overrides) => validateSong(cleanInput(formFields(overrides)));
// Primo errore di un campo (il messaggio mostrato sotto il campo).
const error = (overrides, field) => {
    const value = validate(overrides).errors[field];
    return Array.isArray(value) ? value[0] : value;
};

describe('03 §3 Pulizia dei campi (cleanInput)', () => {
    test('03 §3 con un nome ripetuto vale l\'ultimo (campo nascosto 0 + spunta 1)', () => {
        assert.equal(String(cleanInput({ show_band: ['0', '1'] }).show_band), '1');
        assert.equal(String(cleanInput({ show_band: ['0'] }).show_band), '0');
    });

    test('03 §3 i testi perdono gli spazi all\'inizio e alla fine; un testo vuoto diventa null', () => {
        const input = cleanInput({ artist: '  Queen  ', band: '   ', title: '' });
        assert.equal(input.artist, 'Queen');
        assert.equal(input.band, null);
        assert.equal(input.title, null);
    });
});

describe('03 §3 Regole (validateSong)', () => {
    test('03 §3 un brano valido non ha errori', () => {
        assert.deepEqual(Object.keys(validate({}).errors), []);
    });

    test('03 §3 artista e titolo obbligatori: "Il campo artista originale è obbligatorio."', () => {
        assert.equal(error({ artist: '' }, 'artist'), 'Il campo artista originale è obbligatorio.');
        assert.equal(error({ title: '  ' }, 'title'), 'Il campo titolo è obbligatorio.');
    });

    test('03 §3 artista, titolo e gruppo al massimo 255 caratteri, contati come lettere (anche accentate)', () => {
        assert.equal(error({ artist: 'à'.repeat(255) }, 'artist'), undefined, '255 lettere accentate vanno bene');
        assert.equal(error({ artist: 'a'.repeat(256) }, 'artist'), 'Il campo artista originale non può superare 255 caratteri.');
        assert.equal(error({ title: 'é'.repeat(256) }, 'title'), 'Il campo titolo non può superare 255 caratteri.');
        assert.equal(error({ band: 'x'.repeat(256) }, 'band'), 'Il campo il mio gruppo non può superare 255 caratteri.');
    });

    test('03 §3 il gruppo è facoltativo', () => {
        assert.equal(error({ band: '' }, 'band'), undefined);
    });

    test('03 §3 strumento obbligatorio e solo tra bass, guitar, voice, chords', () => {
        assert.equal(error({ instrument: '' }, 'instrument'), 'Il campo strumento è obbligatorio.');
        assert.equal(error({ instrument: 'piano' }, 'instrument'), 'Il valore scelto per strumento non è valido.');
        for (const value of ['bass', 'guitar', 'voice', 'chords']) {
            const strings = { bass: '4', guitar: '6' }[value] ?? '';
            assert.equal(error({ instrument: value, strings }, 'instrument'), undefined, value);
        }
    });

    test('03 §3 numero di corde: solo quelli dello strumento (basso 4 o 5, chitarra 6)', () => {
        assert.equal(error({ instrument: 'bass', strings: '5' }, 'strings'), undefined);
        assert.equal(error({ instrument: 'bass', strings: '6' }, 'strings'), 'Il valore scelto per numero di corde non è valido.');
        assert.equal(error({ instrument: 'guitar', strings: '4' }, 'strings'), 'Il valore scelto per numero di corde non è valido.');
        assert.equal(error({ instrument: 'voice', strings: '4' }, 'strings'), 'Il valore scelto per numero di corde non è valido.');
        assert.equal(error({ instrument: 'piano', strings: '4' }, 'strings'), 'Il valore scelto per numero di corde non è valido.');
    });

    test('03 §3 senza numero di corde si usa quello proposto (basso 4, chitarra 6, voce nessuno)', () => {
        assert.equal(validate({ instrument: 'bass', strings: '' }).data.strings, 4);
        assert.equal(validate({ instrument: 'guitar', strings: '' }).data.strings, 6);
        assert.equal(validate({ instrument: 'voice', strings: '' }).data.strings, null);
        assert.equal(validate({ instrument: 'chords', strings: undefined }).data.strings, null);
    });

    test('03 §3 le spunte sono obbligatorie e valgono sì o no (0, 1, true, false)', () => {
        assert.equal(error({ show_band: '' }, 'show_band'), 'Il campo mostra gruppo è obbligatorio.');
        assert.equal(error({ show_instrument: 'forse' }, 'show_instrument'), 'Il campo mostra strumento deve essere sì o no.');
        assert.equal(validate({ show_band: 'true', show_instrument: '1' }).data.show_band, true);
        assert.equal(validate({ show_band: 'false', show_instrument: '0' }).data.show_instrument, false);
    });

    test('03 §3 il foglio è obbligatorio, JSON valido e con almeno un carattere', () => {
        assert.equal(error({ tab: '' }, 'tab'), 'Il campo tabulatura è obbligatorio.');
        assert.equal(error({ tab: '{non è json' }, 'tab'), 'Il contenuto di tabulatura non è valido.');
        assert.equal(error({ tab: JSON.stringify(doc(p('   '), p())) }, 'tab'), 'Il campo tabulatura è obbligatorio.');
    });

    test('03 §3 dati pronti per l\'archivio: foglio decodificato e spunte vero/falso; nessun dato se ci sono errori', () => {
        const { data } = validate({ band: ' I Rossi ' });
        assert.equal(typeof data.tab, 'object');
        assert.equal(data.band, 'I Rossi');
        assert.equal(data.show_band, false);
        assert.equal(validate({ artist: '' }).data, null);
    });

    test('03 §3 per ogni campo un solo errore, il primo che non va', () => {
        const errors = validate({ artist: '', tab: '', show_band: 'forse', instrument: 'piano', strings: '4' }).errors;
        for (const [field, value] of Object.entries(errors)) {
            assert.equal(typeof value, 'string', `${field}: un solo messaggio`);
        }
        assert.equal(errors.artist, 'Il campo artista originale è obbligatorio.');
        assert.equal(errors.tab, 'Il campo tabulatura è obbligatorio.', 'vuoto: "obbligatorio", non "non valido"');
        assert.equal(errors.show_band, 'Il campo mostra gruppo deve essere sì o no.');
        assert.equal(errors.instrument, 'Il valore scelto per strumento non è valido.');
    });

    test('03 §3 gli errori del foglio, delle spunte e del gruppo si riferiscono ai campi giusti', () => {
        const errors = validate({ artist: 'x', title: 'y', band: 'z'.repeat(300), tab: '{', show_instrument: '' }).errors;
        assert.deepEqual(Object.keys(errors).sort(), ['band', 'show_instrument', 'tab']);
    });
});
