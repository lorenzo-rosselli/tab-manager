<?php

namespace App\Http\Controllers;

use App\Services\UpdateChecker;
use Illuminate\Http\JsonResponse;
use Throwable;

/**
 * Menu Opzioni → "Cerca aggiornamenti" e "Info aggiornamenti" (resources/js/app.js chiama queste
 * rotte e mostra le finestre con l'esito).
 */
class UpdateController extends Controller
{
    /**
     * GET /updates/check: c'è una Release più nuova di quella installata?
     */
    public function check(UpdateChecker $checker): JsonResponse
    {
        try {
            return response()->json($checker->check());
        } catch (Throwable) {
            return response()->json(['error' => 'GitHub non risponde.'], 502); // niente Internet o GitHub irraggiungibile
        }
    }

    /**
     * GET /updates/notes: tutte le Release con le note, per la finestra "Info aggiornamenti".
     */
    public function notes(UpdateChecker $checker): JsonResponse
    {
        try {
            return response()->json($checker->releases());
        } catch (Throwable) {
            return response()->json(['error' => 'GitHub non risponde.'], 502); // niente Internet e nessuna copia salvata
        }
    }

    /**
     * POST /updates/install: l'utente ha risposto "Sì". Si ricontrolla l'ultima Release (il browser
     * non sceglie il tag) e si lascia la richiesta a windows\tab-manager.ps1, che chiude l'app e
     * avvia l'aggiornamento.
     */
    public function install(UpdateChecker $checker): JsonResponse
    {
        try {
            $result = $checker->check();
        } catch (Throwable) {
            return response()->json(['error' => 'GitHub non risponde.'], 502);
        }

        if ($result['development']) {
            return response()->json(['error' => 'Sul computer di sviluppo si aggiorna con git.'], 403);
        }
        if (! $result['available']) {
            return response()->json(['error' => 'Nessun aggiornamento disponibile.'], 409);
        }

        $checker->requestInstall($result['tag']);

        return response()->json(['version' => $result['latest']]);
    }
}
