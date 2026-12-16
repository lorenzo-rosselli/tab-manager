/*
|--------------------------------------------------------------------------
| Foglio: accordatura e tabulatura vuota
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
| Accordatura (campo accanto allo strumento): il menu mostra solo le accordature dello strumento, sotto
| un'intestazione non selezionabile per numero di corde ("4 corde", "5 corde"), e propone la
| prima (basso 4 corde standard, chitarra 6 corde standard); per la voce resta "—" ed è disattivato. Con
| un'accordatura scelta, il pulsante "Inserisci tabulatura vuota" aggiunge in fondo al foglio una riga per
| corda con il nome della sua nota, per esempio "G|" seguito da 38 trattini. Con le note in diesis i nomi
| più corti si completano con uno spazio ("G |", "F#|"), così le barre restano sulla stessa colonna.
*/

import { Selection } from '@tiptap/pm/state';
import { DEFAULT_SIZE } from './toolbar.js';

const STAFF_DASHES = 38; // trattini di ogni riga della tabulatura vuota ("G|" + 38 = 40 caratteri)

// Righe della tabulatura vuota per le note date (dalla corda più acuta): i nomi più corti si completano con
// spazi, così le barre "|" stanno tutte sulla stessa colonna. ["F#", "C", "G"] → ["F#|---…", "C |---…", "G |---…"].
export function staffLines(notes) {
    const width = Math.max(...notes.map((note) => note.length));
    return notes.map((note) => `${note.padEnd(width)}|${'-'.repeat(STAFF_DASHES)}`);
}

// Menu delle accordature e pulsante "Inserisci tabulatura vuota" del form.
export function setupStaff(editor, form, fields) {
    const stringsSelect = fields.tuning;
    const sizeSelect = document.getElementById('tab-size');
    const staffButton = document.getElementById('tab-staff');

    // Nel menu mostra solo le accordature dello strumento.
    // Se la scelta attuale non vale per lo strumento (o non c'è), propone la prima: la standard.
    // La voce non ha scelte: resta solo "—" e il menu è disattivato.
    function syncStrings() {
        const options = [...stringsSelect.options];
        const own = options.filter((option) => option.dataset.instrument === fields.instrument.value);
        const empty = options.find((option) => option.value === '');

        options.forEach((option) => {
            const visible = own.length ? own.includes(option) : option === empty;
            option.hidden = !visible;
            option.disabled = !visible;
        });
        // Gruppi per numero di corde ("4 corde", non selezionabili): solo quelli dello strumento.
        stringsSelect.querySelectorAll('optgroup').forEach((group) => {
            group.hidden = group.dataset.instrument !== fields.instrument.value;
        });

        if (!own.includes(stringsSelect.selectedOptions[0])) {
            (own[0] ?? empty).selected = true;
        }
        stringsSelect.disabled = own.length === 0;
        refreshStaffButton();
    }

    // Il pulsante della tabulatura vuota è attivo solo con un'accordatura scelta.
    function refreshStaffButton() {
        const option = stringsSelect.disabled || stringsSelect.value === '' ? null : stringsSelect.selectedOptions[0];

        staffButton.disabled = !option;
        staffButton.title = option
            ? `Inserisci tabulatura vuota (${option.dataset.description})`
            : "Inserisci tabulatura vuota (scegli prima l'accordatura)";
    }

    // Aggiunge in fondo al foglio una tabulatura vuota: un paragrafo per corda, dalla più acuta
    // ("G|-----…" per il basso a 4 corde), in Lucida Console, a sinistra, con la dimensione scelta nella barra.
    // Tra il testo sopra e la tabulatura resta una riga vuota: se il foglio finisce già con una riga
    // vuota si usa quella. In cima al foglio o a una pagina nuova la tabulatura parte dalla prima riga.
    function insertStaff() {
        const notes = stringsSelect.selectedOptions[0]?.dataset.notes;

        if (!notes) {
            return;
        }

        const { schema, doc, tr } = editor.state;
        // Le righe prendono la dimensione scelta in quel momento nella barra (quella del punto in cui
        // si trova il cursore); con la dimensione predefinita restano senza formattazione propria.
        const size = `${sizeSelect.value}pt`;
        const custom = Number(sizeSelect.value) !== DEFAULT_SIZE;
        const marks = custom ? [schema.marks.textStyle.create({ fontSize: size })] : [];
        const attrs = custom ? { fontSize: size } : null; // anche la riga vuota di distacco (EmptyLineFont)
        const lines = staffLines(notes.split(' ')).map((line) => schema.nodes.paragraph.create(attrs, schema.text(line, marks)));
        const end = doc.content.size;
        const last = doc.lastChild;
        const lastEmpty = last.type.name === 'paragraph' && last.content.size === 0;
        const before = doc.childCount > 1 ? doc.child(doc.childCount - 2) : null; // blocco prima dell'ultimo

        if (lastEmpty && (!before || before.type.name === 'pageBreak')) {
            tr.replaceWith(end - last.nodeSize, end, lines);          // foglio vuoto o pagina nuova vuota
        } else if (lastEmpty || last.type.name === 'pageBreak') {
            tr.insert(end, lines);                                    // c'è già la riga vuota di distacco
        } else {
            tr.insert(end, [schema.nodes.paragraph.create(attrs), ...lines]);
        }

        tr.setSelection(Selection.atEnd(tr.doc)); // cursore in fondo all'ultima riga inserita
        tr.scrollIntoView();
        editor.view.dispatch(tr);
        editor.view.focus();
    }

    staffButton.addEventListener('mousedown', (event) => event.preventDefault());
    staffButton.addEventListener('click', insertStaff);
    stringsSelect.addEventListener('change', refreshStaffButton);
    fields.instrument.addEventListener('change', syncStrings);
    syncStrings();
}
