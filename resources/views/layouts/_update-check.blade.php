{{--
    Finestra della ricerca degli aggiornamenti (icona "Ricerca aggiornamento" nell'intestazione). È un <dialog> aperto con showModal(): sta al centro,
    lo sfondo è sfocato e il resto dell'app non si può usare finché è aperta. resources/js/app.js mostra
    una sola delle sezioni data-state alla volta:
    - searching:   ricerca in corso (barra di avanzamento, non si chiude);
    - found:       "È stato trovato l'aggiornamento X. Si desidera scaricare?" con Sì e No;
    - latest:      nessun aggiornamento;
    - development: computer di sviluppo (si aggiorna con git): mostra solo l'ultima versione;
    - error:       ricerca non riuscita (niente Internet o GitHub non risponde);
    - starting:    "Sì" premuto: Tab Manager si chiude e parte l'aggiornamento (non si chiude);
    - not-started: l'aggiornamento non è partito (app aperta senza il collegamento).
    Gli indirizzi delle due rotte sono negli attributi data-check-url e data-install-url.
--}}
<dialog id="update-dialog" aria-labelledby="update-dialog-title"
        data-check-url="{{ route('updates.check') }}" data-install-url="{{ route('updates.install') }}"
        class="m-auto w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 text-gray-900 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:backdrop:bg-black/60">
    <h2 id="update-dialog-title" class="mb-4 text-lg font-semibold">Aggiornamenti</h2>

    <div data-state="searching">
        <p class="mb-5 text-sm text-gray-600 dark:text-gray-300">Ricerca degli aggiornamenti in corso…</p>
        <div class="progress-bar bg-gray-200 dark:bg-gray-700"></div>
    </div>

    <div data-state="found" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
            È stato trovato l'aggiornamento <strong class="text-gray-900 dark:text-white" data-version></strong>. Si desidera scaricare?
        </p>
        <div class="flex justify-end gap-2">
            <button type="button" data-close
                    class="cursor-pointer rounded-md px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:text-gray-200 dark:hover:bg-gray-700">
                No
            </button>
            <button type="button" data-install autofocus
                    class="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                Sì
            </button>
        </div>
    </div>

    <div data-state="latest" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300" data-message></p>
        <div class="flex justify-end">
            <button type="button" data-close autofocus
                    class="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                OK
            </button>
        </div>
    </div>

    <div data-state="development" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
            <span data-message></span><br>
            In ambiente di sviluppo gli aggiornamenti sono allineati al git.
        </p>
        <div class="flex justify-end">
            <button type="button" data-close autofocus
                    class="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                OK
            </button>
        </div>
    </div>

    <div data-state="error" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
            Impossibile cercare gli aggiornamenti. Controlla la connessione a Internet e riprova.
        </p>
        <div class="flex justify-end">
            <button type="button" data-close autofocus
                    class="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                OK
            </button>
        </div>
    </div>

    <div data-state="starting" hidden>
        <p class="mb-5 text-sm text-gray-600 dark:text-gray-300">
            Avvio dell'aggiornamento: Tab Manager si chiuderà e si riaprirà al termine dell'installazione.
        </p>
        <div class="progress-bar bg-gray-200 dark:bg-gray-700"></div>
    </div>

    <div data-state="not-started" hidden>
        <p class="mb-6 text-sm text-gray-600 dark:text-gray-300">
            L'aggiornamento non è andato a buon fine. Chiudere e riaprire Tab Manager e riprovare.
        </p>
        <div class="flex justify-end">
            <button type="button" data-close autofocus
                    class="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                OK
            </button>
        </div>
    </div>
</dialog>
