<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

/**
 * Ricerca e avvio degli aggiornamenti, dal menu Opzioni → "Cerca aggiornamenti".
 *
 * - check(): chiede a GitHub l'ultima Release pubblicata e la confronta con la versione installata
 *   (windows/version.txt, vedi AppVersion).
 * - requestInstall(): scrive il tag scelto in storage/app/private/update-request.txt. Lo script che
 *   ha aperto l'app (windows\tab-manager.ps1) controlla quel file ogni due secondi: quando lo trova
 *   chiude la finestra, spegne il server e avvia windows\update.ps1. Il server PHP non avvia
 *   programmi di Windows: si limita a lasciare la richiesta.
 */
class UpdateChecker
{
    public const REPOSITORY = 'lorenzo-rosselli/tab-manager';

    /**
     * Forma ammessa per un tag, es. "v1.0.5": il tag finisce nella riga di comando di update.ps1.
     */
    private const TAG = '/^v?\d+(\.\d+)*$/';

    public function __construct(private AppVersion $version)
    {
    }

    /**
     * File con la richiesta di aggiornamento (lo legge e lo cancella windows\tab-manager.ps1).
     */
    public static function requestPath(): string
    {
        return storage_path('app/private/update-request.txt');
    }

    /**
     * Tag dell'ultima Release (es. "v1.0.5"), oppure null se non ce n'è nessuna.
     * Se GitHub non risponde (niente Internet) lancia un'eccezione.
     */
    public function latestTag(): ?string
    {
        $response = Http::withHeaders([
            'User-Agent' => 'TabManager',
            'Accept' => 'application/vnd.github+json',
        ])->timeout(10)->get('https://api.github.com/repos/'.self::REPOSITORY.'/releases/latest');

        if ($response->status() === 404) {
            return null; // nessuna Release pubblicata
        }
        $response->throw();

        $tag = trim((string) $response->json('tag_name'));

        return preg_match(self::TAG, $tag) ? $tag : null;
    }

    /**
     * Esito della ricerca: versione installata e ultima (senza la "v"), tag dell'ultima, se c'è un
     * aggiornamento e se è il computer di sviluppo (dove si aggiorna con git, non da qui).
     *
     * @return array{current: ?string, latest: ?string, tag: ?string, available: bool, development: bool}
     */
    public function check(): array
    {
        $tag = $this->latestTag();
        $latest = $tag === null ? null : ltrim($tag, 'vV');
        $current = $this->version->number();

        return [
            'current' => $current,
            'latest' => $latest,
            'tag' => $tag,
            // Senza version.txt (installazione mai aggiornata) la versione è sconosciuta: si propone l'ultima.
            'available' => $latest !== null && $latest !== $current,
            'development' => $this->version->isDevelopment(),
        ];
    }

    /**
     * Lascia la richiesta di installare $tag a windows\tab-manager.ps1.
     */
    public function requestInstall(string $tag): void
    {
        if (! preg_match(self::TAG, $tag)) {
            throw new \InvalidArgumentException('Tag non valido: '.$tag);
        }

        $path = self::requestPath();
        if (! is_dir(dirname($path))) {
            mkdir(dirname($path), 0777, true);
        }
        file_put_contents($path, $tag);
    }
}
