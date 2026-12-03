@php
    // Tema scelto con l'interruttore (cookie "theme"); senza scelta: scuro.
    $dark = request()->cookie('theme') !== 'light';
    // Nel form (nuovo brano / modifica) l'intestazione non porta fuori dalla pagina: si perderebbe
    // il lavoro non salvato. Da lì si esce solo con l'icona Annulla, che chiede conferma.
    $formPage = request()->routeIs('songs.create', 'songs.edit');
@endphp
<!DOCTYPE html>
{{-- "dark" attiva le classi dark:...; scheme-dark/scheme-light dicono al browser di che colore fare
     barre di scorrimento e controlli. --}}
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="{{ $dark ? 'dark scheme-dark' : 'scheme-light' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    {{-- Token CSRF per le richieste POST fatte da JavaScript (installazione di un aggiornamento) --}}
    <meta name="csrf-token" content="{{ csrf_token() }}">
    {{-- Titolo della finestra: sempre "Tab-Manager v.1.0.1", in tutte le pagine (App\Services\AppVersion). --}}
    <title>{{ $windowTitle }}</title>
    {{-- Icona dell'app (scheda del browser, finestra dedicata e barra delle applicazioni) --}}
    <link rel="icon" href="{{ asset('favicon.svg') }}" type="image/svg+xml">
    <link rel="icon" href="{{ asset('favicon.ico') }}" sizes="16x16 24x24 32x32 48x48 64x64 128x128 256x256">
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body class="min-h-screen bg-gray-100 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
    <header class="border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950">
        <div class="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            @if ($formPage)
                <span class="flex items-center gap-3 text-xl font-semibold text-gray-900 dark:text-white">
                    @include('icons.logo')
                    {{ config('app.name') }}
                </span>
            @else
                <a href="{{ route('songs.index') }}" class="flex items-center gap-3 text-xl font-semibold text-gray-900 dark:text-white">
                    @include('icons.logo')
                    {{ config('app.name') }}
                </a>
            @endif

            <div class="flex items-center gap-3">
                @unless ($formPage)
                    {{--
                        Aggiornamento disponibile: c'è solo quando su GitHub è uscita una versione più nuova di
                        quella installata (sempre sul computer di sviluppo, per provarla). Lo stato arriva già
                        con la pagina ($updateStatus, App\Services\UpdateChecker::status(), senza chiamare
                        GitHub); resources/js/app.js lo aggiorna in background ogni 5 minuti (data-refresh-*).
                        Al clic cerca l'aggiornamento: finestra layouts/_update-check. Il pallino giallo (come il
                        logo) nell'angolo lo rende più visibile.
                    --}}
                    <button type="button" id="update-available" data-check-updates
                            data-refresh-url="{{ route('updates.refresh') }}" data-refresh-in="{{ $updateStatus['refreshIn'] }}"
                            title="Aggiornamento disponibile" aria-label="Aggiornamento disponibile" @unless ($updateStatus['show']) hidden @endunless
                            class="relative cursor-pointer rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white">
                        @include('icons.arrow-path')
                        <span class="absolute top-1 right-1 size-2 rounded-full bg-amber-500" aria-hidden="true"></span>
                    </button>

                    <a href="{{ route('songs.create') }}" title="Nuovo brano" aria-label="Nuovo brano"
                       class="rounded-md bg-amber-500 p-2 text-black hover:bg-amber-400">
                        @include('icons.plus')
                    </a>
                @endunless

                {{--
                    Opzioni: l'ingranaggio apre un menu a tendina (<details>, come le tavolozze del foglio).
                    Si chiude cliccando di nuovo l'ingranaggio, cliccando fuori o con Esc (resources/js/app.js).
                    Non c'è nel form, come l'icona "Nuovo brano": aggiornare chiude l'app e si perderebbe il
                    lavoro non salvato.
                --}}
                @unless ($formPage)
                <details id="options-menu" class="group relative">
                    <summary title="Opzioni" aria-label="Opzioni"
                             class="flex cursor-pointer list-none rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 group-open:bg-gray-200 group-open:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white dark:group-open:bg-gray-700 dark:group-open:text-white [&::-webkit-details-marker]:hidden">
                        @include('icons.cog')
                    </summary>

                    <div class="absolute right-0 top-full z-20 mt-2 w-64 rounded-lg border border-gray-200 bg-white p-2 text-gray-900 shadow-lg dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
                        <div class="flex items-center justify-between px-2 py-1.5">
                            <span id="theme-label" class="text-sm font-medium">Tema:</span>
                            {{--
                                Interruttore del tema: in chiaro il sole a sinistra e il pomello a destra,
                                in scuro il pomello a sinistra e la luna a destra. L'aspetto dipende solo dalla
                                classe "dark" su <html>; il clic lo gestisce resources/js/app.js.
                            --}}
                            <button type="button" id="theme-toggle" data-sync-url="{{ route('theme.sync') }}" role="switch" aria-checked="{{ $dark ? 'true' : 'false' }}"
                                    title="Tema scuro" aria-label="Tema scuro"
                                    class="relative h-8 w-16 cursor-pointer rounded-full border border-gray-300 bg-gray-200 shadow-inner transition-colors dark:border-gray-600 dark:bg-gray-700">
                                <span class="absolute top-1/2 left-2 -translate-y-1/2 text-amber-500 *:size-4 dark:opacity-0">@include('icons.sun')</span>
                                <span class="absolute top-1/2 right-2 -translate-y-1/2 text-amber-400 opacity-0 *:size-4 *:fill-current dark:opacity-100">@include('icons.moon')</span>
                                <span class="absolute top-0.5 left-0.5 size-6 translate-x-8 rounded-full bg-white shadow-md transition-transform dark:translate-x-0 dark:bg-gray-200"></span>
                            </button>
                        </div>

                        <div class="my-1 border-t border-gray-200 dark:border-gray-700"></div>

                        {{-- Tutte le versioni pubblicate con le loro note: finestra layouts/_release-notes (resources/js/app.js). --}}
                        <button type="button" id="release-notes"
                                class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-700">
                            @include('icons.information-circle')
                            Info aggiornamenti
                        </button>

                        {{-- Cerca su GitHub una versione più nuova: finestra layouts/_update-check (resources/js/app.js). --}}
                        <button type="button" id="check-updates" data-check-updates
                                class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-700">
                            @include('icons.arrow-path')
                            Cerca aggiornamenti
                        </button>
                    </div>
                </details>
                @endunless
            </div>
        </div>
    </header>

    <main class="mx-auto max-w-5xl px-4 py-8">
        {{-- Messaggio flash: impostato dal controller con ->with('status', '...') --}}
        @if (session('status'))
            <div class="mb-6 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200">
                {{ session('status') }}
            </div>
        @endif

        @yield('content')
    </main>

    @include('layouts._update-notes')
    @unless ($formPage)
        @include('layouts._update-check')
        @include('layouts._release-notes')
    @endunless
</body>
</html>
