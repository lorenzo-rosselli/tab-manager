{{--
    Finestra "Info aggiornamenti" (menu Opzioni): tutte le Release pubblicate su GitHub, dalla più
    recente, ognuna con versione, data e note, separate da una linea orizzontale. È un <dialog> aperto
    con showModal(), come la finestra della ricerca degli aggiornamenti: al centro, con lo sfondo sfocato.
    L'elenco lo chiede resources/js/app.js alla rotta in data-url solo quando la finestra si apre
    (App\Services\UpdateChecker::releases(), con una copia salvata per 5 minuti) e lo scrive in
    data-list. Si chiude con l'icona ✕, con Esc o cliccando fuori.
--}}
<dialog id="release-notes-dialog" aria-labelledby="release-notes-title" data-url="{{ route('updates.notes') }}"
        class="m-auto w-full max-w-2xl rounded-lg border border-gray-200 bg-white p-0 text-gray-900 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:backdrop:bg-black/60">
    <div class="flex max-h-[80vh] flex-col p-6">
        <div class="mb-4 flex items-center justify-between gap-4">
            <h2 id="release-notes-title" class="text-lg font-semibold">Info aggiornamenti</h2>
            <button type="button" data-close title="Chiudi" aria-label="Chiudi"
                    class="cursor-pointer rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white">
                @include('icons.x-mark')
            </button>
        </div>

        <div data-state="loading">
            <p class="mb-5 text-sm text-gray-600 dark:text-gray-300">Caricamento delle note degli aggiornamenti…</p>
            <div class="progress-bar bg-gray-200 dark:bg-gray-700"></div>
        </div>

        <p data-state="error" hidden class="text-sm text-gray-600 dark:text-gray-300">
            Impossibile scaricare le note degli aggiornamenti. Controlla la connessione a Internet e riprova.
        </p>

        <div data-state="list" hidden class="-mr-2 min-h-0 overflow-y-auto pr-2">
            <p data-offline hidden class="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                Elenco non aggiornato: nessuna connessione a Internet.
            </p>
            <p data-empty hidden class="text-sm text-gray-600 dark:text-gray-300">Non ci sono ancora versioni pubblicate.</p>
            <div data-list></div>
        </div>
    </div>
</dialog>
