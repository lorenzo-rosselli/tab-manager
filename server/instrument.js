/*
|--------------------------------------------------------------------------
| Strumenti
|--------------------------------------------------------------------------
| L'unico punto in cui sono elencati gli strumenti e le loro corde: menu del form, validazione,
| ricerca ed elenco li leggono da qui. Nell'archivio lo strumento è salvato con il suo valore
| ("bass", "guitar", "voice", "chords": la colonna è lunga al massimo 10 caratteri).
|
| tunings: i numeri di corde che si possono scegliere, ognuno con l'accordatura standard dalla corda
| più acuta alla più grave (l'ordine delle righe di una tabulatura). Il pulsante "Inserisci
| tabulatura vuota" dell'editor scrive una riga per corda. La voce (anche con gli accordi) non ha corde.
*/

export const INSTRUMENTS = [
    { value: 'bass', label: 'Basso', tunings: { 4: ['G', 'D', 'A', 'E'], 5: ['G', 'D', 'A', 'E', 'B'] } },
    { value: 'guitar', label: 'Chitarra', tunings: { 6: ['e', 'B', 'G', 'D', 'A', 'E'] } }, // "e" minuscola: il Mi acuto
    { value: 'voice', label: 'Voce', tunings: {} },
    { value: 'chords', label: 'Voce + Accordi', tunings: {} },
];

export function findInstrument(value) {
    return INSTRUMENTS.find((instrument) => instrument.value === value) ?? null;
}

// Nome in italiano ("Basso"); il valore così com'è se lo strumento non si conosce.
export function instrumentLabel(value) {
    return findInstrument(value)?.label ?? String(value ?? '');
}

// Numeri di corde ammessi per lo strumento (es. [4, 5] per il basso).
export function instrumentStrings(value) {
    return Object.keys(findInstrument(value)?.tunings ?? {}).map(Number);
}

// Numero di corde proposto: il primo ammesso (basso 4, chitarra 6); null per la voce e per voce + accordi.
export function defaultStrings(value) {
    return instrumentStrings(value)[0] ?? null;
}
