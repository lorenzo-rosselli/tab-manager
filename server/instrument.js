/*
|--------------------------------------------------------------------------
| Strumenti e accordature
|--------------------------------------------------------------------------
| L'unico punto in cui sono elencati gli strumenti e le loro accordature: menu del form, validazione,
| ricerca ed elenco li leggono da qui. Nell'archivio lo strumento è salvato con il suo valore
| ("bass", "guitar", "voice", "chords": la colonna è lunga al massimo 10 caratteri) e l'accordatura con
| la sua chiave ("4-standard", "6-drop-d"…, colonna "tuning").
|
| tunings: le accordature più diffuse, raggruppate per numero di corde; per ogni numero di corde la prima
| è la standard, che è anche quella proposta. Le note vanno dalla corda più acuta alla più grave (l'ordine
| delle righe di una tabulatura), con i diesis; sulla chitarra la corda più acuta è in minuscolo ("e" =
| Mi acuto), come si usa nelle tabulature. Il pulsante "Inserisci tabulatura vuota" dell'editor scrive
| una riga per corda. La voce (anche con gli accordi) non ha accordature.
*/

const tuning = (strings, key, name, notes) => ({ key: `${strings}-${key}`, strings, name, notes: notes.split(' ') });

export const INSTRUMENTS = [
    {
        value: 'bass',
        label: 'Basso',
        tunings: [
            tuning(4, 'standard', 'Standard', 'G D A E'),
            tuning(4, 'drop-d', 'Drop D', 'G D A D'),
            tuning(4, 'half-down', 'Mezzo tono sotto', 'F# C# G# D#'),
            tuning(4, 'whole-down', 'Un tono sotto', 'F C G D'),
            tuning(4, 'drop-c', 'Drop C', 'F C G C'),
            tuning(5, 'standard', 'Standard', 'G D A E B'),
            tuning(5, 'half-down', 'Mezzo tono sotto', 'F# C# G# D# A#'),
            tuning(5, 'drop-a', 'Drop A', 'G D A E A'),
            tuning(5, 'high-c', 'Con il Do acuto', 'C G D A E'),
            tuning(6, 'standard', 'Standard', 'C G D A E B'),
        ],
    },
    {
        value: 'guitar',
        label: 'Chitarra',
        tunings: [
            tuning(6, 'standard', 'Standard', 'e B G D A E'),
            tuning(6, 'drop-d', 'Drop D', 'e B G D A D'),
            tuning(6, 'half-down', 'Mezzo tono sotto', 'd# A# F# C# G# D#'),
            tuning(6, 'whole-down', 'Un tono sotto', 'd A F C G D'),
            tuning(6, 'drop-c', 'Drop C', 'd A F C G C'),
            tuning(6, 'drop-c-sharp', 'Drop C#', 'd# A# F# C# G# C#'),
            tuning(6, 'dadgad', 'DADGAD', 'd A G D A D'),
            tuning(6, 'open-g', 'Open G', 'd B G D G D'),
            tuning(6, 'open-d', 'Open D', 'd A F# D A D'),
            tuning(7, 'standard', 'Standard', 'e B G D A E B'),
            tuning(7, 'drop-a', 'Drop A', 'e B G D A E A'),
        ],
    },
    { value: 'voice', label: 'Voce', tunings: [] },
    { value: 'chords', label: 'Voce + Accordi', tunings: [] },
];

export function findInstrument(value) {
    return INSTRUMENTS.find((instrument) => instrument.value === value) ?? null;
}

// Nome in italiano ("Basso"); il valore così com'è se lo strumento non si conosce.
export function instrumentLabel(value) {
    return findInstrument(value)?.label ?? String(value ?? '');
}

// L'accordatura dello strumento con quella chiave ("4-drop-d"), oppure null.
export function findTuning(instrument, key) {
    return findInstrument(instrument)?.tunings.find((item) => item.key === key) ?? null;
}

// Accordatura proposta: la prima dello strumento (basso 4 corde standard, chitarra 6 corde standard); null per la voce.
export function defaultTuning(instrument) {
    return findInstrument(instrument)?.tunings[0] ?? null;
}

// Voce del menu, sotto il gruppo del suo numero di corde: "Drop D (G D A D)".
export function tuningLabel(item) {
    return `${item.name} (${item.notes.join(' ')})`;
}

// Accordature dello strumento raggruppate per numero di corde, nell'ordine del menu:
// [{ strings: 4, label: '4 corde', tunings: [...] }, { strings: 5, ... }]; [] per la voce.
export function tuningGroups(instrument) {
    const groups = [];
    for (const item of findInstrument(instrument)?.tunings ?? []) {
        let group = groups.find((each) => each.strings === item.strings);
        if (!group) {
            group = { strings: item.strings, label: `${item.strings} corde`, tunings: [] };
            groups.push(group);
        }
        group.tunings.push(item);
    }
    return groups;
}

// Come la scrive la riga automatica del foglio accanto allo strumento: "4 corde, Drop D: G D A D"
// (la riga diventa "Strumento: Basso (4 corde, Drop D: G D A D)").
export function tuningDescription(item) {
    return `${item.strings} corde, ${item.name}: ${item.notes.join(' ')}`;
}
