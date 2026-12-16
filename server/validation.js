/*
|--------------------------------------------------------------------------
| Validazione del form "Nuovo brano" / "Modifica brano"
|--------------------------------------------------------------------------
| Regole (le stesse per creare e per modificare un brano):
|   artist, title     obbligatori, testo, al massimo 255 caratteri
|   band              facoltativo, testo, al massimo 255 caratteri
|   instrument        obbligatorio, uno dei valori di instrument.js (bass, guitar, voice, chords)
|   tuning            facoltativo, solo le accordature dello strumento scelto (instrument.js); senza, quella
|                     proposta (la standard del primo numero di corde); con la voce, con voce + accordi o con
|                     uno strumento non valido nessuna. Il numero di corde (strings) viene dall'accordatura.
|   show_instrument,
|   show_band         obbligatori, sì o no (la spunta, preceduta da un campo nascosto con 0)
|   tab               obbligatorio, JSON valido, con almeno un carattere nel foglio
|
| Prima di controllare, i testi vengono ripuliti dagli spazi all'inizio e alla fine e un campo
| vuoto vale come non compilato. Per ogni campo si mostra il primo errore, sotto il campo.
| I messaggi sono in italiano, con il nome del campo come lo vede l'utente.
*/

import { defaultTuning, findInstrument, findTuning } from './instrument.js';
import { hasText } from './tab-document.js';

const FIELDS = ['artist', 'title', 'band', 'instrument', 'tuning', 'show_instrument', 'show_band', 'tab'];

// Nomi dei campi nei messaggi.
const ATTRIBUTES = {
    title: 'titolo',
    artist: 'artista originale',
    band: 'il mio gruppo',
    instrument: 'strumento',
    tuning: 'accordatura',
    show_instrument: 'mostra strumento',
    show_band: 'mostra gruppo',
    tab: 'tabulatura',
};

const MESSAGES = {
    required: 'Il campo :attribute è obbligatorio.',
    string: 'Il campo :attribute deve essere un testo.',
    in: 'Il valore scelto per :attribute non è valido.',
    boolean: 'Il campo :attribute deve essere sì o no.',
    json: 'Il contenuto di :attribute non è valido.',
    max: 'Il campo :attribute non può superare :max caratteri.',
};

const message = (rule, field, max) => MESSAGES[rule].replace(':attribute', ATTRIBUTES[field]).replace(':max', max);

/*
| I campi inviati dal form, ripuliti: con un nome ripetuto (campo nascosto "0" + spunta "1") vale
| l'ultimo; i testi senza spazi all'inizio e alla fine; un testo vuoto diventa null.
| È anche ciò che il form mostra di nuovo se la validazione non riesce.
*/
export function cleanInput(body) {
    const input = {};
    for (const field of FIELDS) {
        let value = body?.[field];
        if (Array.isArray(value)) {
            value = value.at(-1);
        }
        if (typeof value === 'string') {
            value = value.trim();
            if (value === '') {
                value = null;
            }
        }
        input[field] = value ?? null;
    }
    return input;
}

const length = (text) => Array.from(text).length;
const BOOLEANS = ['0', '1', 'true', 'false'];

/*
| Controlla i campi. Restituisce { errors, data }: errors ha un messaggio per ogni campo sbagliato
| (vuoto se va tutto bene); data sono i dati pronti per l'archivio (solo se non ci sono errori).
*/
export function validateSong(input) {
    const errors = {};
    const fail = (field, rule, max) => {
        errors[field] ??= message(rule, field, max);
    };

    for (const field of ['title', 'artist', 'band']) {
        const value = input[field];
        if (value === null) {
            if (field !== 'band') {
                fail(field, 'required');
            }
        } else if (typeof value !== 'string') {
            fail(field, 'string');
        } else if (length(value) > 255) {
            fail(field, 'max', 255);
        }
    }

    if (input.instrument === null) {
        fail('instrument', 'required');
    } else if (!findInstrument(input.instrument)) {
        fail('instrument', 'in');
    }

    if (input.tuning !== null && !findTuning(input.instrument, String(input.tuning))) {
        fail('tuning', 'in');
    }

    for (const field of ['show_instrument', 'show_band']) {
        if (input[field] === null) {
            fail(field, 'required');
        } else if (!BOOLEANS.includes(String(input[field]))) {
            fail(field, 'boolean');
        }
    }

    let doc = null;
    if (input.tab === null) {
        fail('tab', 'required');
    } else {
        try {
            doc = JSON.parse(input.tab);
        } catch {
            fail('tab', 'json');
        }
        // Il foglio deve contenere almeno un carattere (altrimenti è come non compilato).
        if (!errors.tab && (!doc || typeof doc !== 'object' || !hasText(doc))) {
            fail('tab', 'required');
        }
    }

    if (Object.keys(errors).length) {
        return { errors, data: null };
    }

    // Senza accordatura (con la voce il menu è disattivato e il browser non la invia) si usa quella proposta
    // per lo strumento: basso 4 corde standard, chitarra 6 corde standard, voce nessuna. Così in modifica non
    // resta quella vecchia. Il numero di corde è quello dell'accordatura.
    const tuning = input.tuning !== null ? findTuning(input.instrument, String(input.tuning)) : defaultTuning(input.instrument);

    return {
        errors,
        data: {
            artist: input.artist,
            title: input.title,
            band: input.band,
            instrument: input.instrument,
            strings: tuning?.strings ?? null,
            tuning: tuning?.key ?? null,
            show_instrument: ['1', 'true'].includes(String(input.show_instrument)),
            show_band: ['1', 'true'].includes(String(input.show_band)),
            tab: doc,
        },
    };
}
