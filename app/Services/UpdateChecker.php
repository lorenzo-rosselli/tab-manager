<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Ricerca e avvio degli aggiornamenti, dal menu Opzioni → "Cerca aggiornamenti".
 *
 * - check(): chiede a GitHub l'ultima Release pubblicata e la confronta con la versione installata
 *   (windows/version.txt, vedi AppVersion).
 * - releases(): l'elenco di tutte le Release con le loro note, per la finestra "Info aggiornamenti".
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

    /**
     * Per quanti secondi l'elenco delle Release salvato sul disco vale senza richiederlo a GitHub.
     */
    public const RELEASES_TTL = 3600;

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
     * Copia dell'elenco delle Release con le note (l'ultima scaricata da GitHub).
     */
    public static function releasesPath(): string
    {
        return storage_path('app/private/release-notes.json');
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
     * Tutte le Release pubblicate, dalla più recente, per la finestra "Info aggiornamenti": versione,
     * data, note già in HTML sicuro e se è quella installata. L'elenco si scarica da GitHub con una
     * sola chiamata e si salva in storage/app/private/release-notes.json: per un'ora si usa quella
     * copia, senza chiamare GitHub. Senza Internet si usa l'ultima copia salvata (offline = vero);
     * se non c'è nessuna copia lancia un'eccezione.
     *
     * @return array{offline: bool, releases: list<array{version: string, date: ?string, notes: string, installed: bool}>}
     */
    public function releases(): array
    {
        $path = self::releasesPath();
        $saved = is_file($path) ? json_decode((string) file_get_contents($path), true) : null;
        if (! is_array($saved) || ! is_array($saved['releases'] ?? null)) {
            $saved = null;
        }

        $offline = false;
        if ($saved === null || (int) ($saved['fetched_at'] ?? 0) < time() - self::RELEASES_TTL) {
            try {
                $saved = ['fetched_at' => time(), 'releases' => $this->fetchReleases()];
                if (! is_dir(dirname($path))) {
                    mkdir(dirname($path), 0777, true);
                }
                file_put_contents($path, json_encode($saved));
            } catch (Throwable $exception) {
                if ($saved === null) {
                    throw $exception;
                }
                $offline = true;
            }
        }

        $current = $this->version->number();

        return [
            'offline' => $offline,
            'releases' => array_map(fn (array $release) => [
                'version' => $release['version'],
                'date' => $release['date'] ? Carbon::parse($release['date'])->setTimezone(config('app.timezone'))->format('d/m/Y') : null,
                'notes' => UpdateNotes::toHtml($release['notes']),
                'installed' => $release['version'] === $current,
            ], $saved['releases']),
        ];
    }

    /**
     * Le Release pubblicate su GitHub (fino a 100), dalla più recente: versione senza la "v", data di
     * pubblicazione e note in Markdown. Si tengono solo i tag fatti di numeri e punti.
     *
     * @return list<array{version: string, date: ?string, notes: string}>
     */
    private function fetchReleases(): array
    {
        $response = Http::withHeaders([
            'User-Agent' => 'TabManager',
            'Accept' => 'application/vnd.github+json',
        ])->timeout(10)->get('https://api.github.com/repos/'.self::REPOSITORY.'/releases', ['per_page' => 100]);
        $response->throw();

        $releases = [];
        foreach ((array) $response->json() as $release) {
            $tag = trim((string) ($release['tag_name'] ?? ''));
            if (! empty($release['draft']) || ! preg_match(self::TAG, $tag)) {
                continue;
            }
            $releases[] = [
                'version' => ltrim($tag, 'vV'),
                'date' => is_string($release['published_at'] ?? null) ? $release['published_at'] : null,
                'notes' => (string) ($release['body'] ?? ''),
            ];
        }

        // Dalla più recente (GitHub le dà già così, ma l'ordine non è garantito).
        usort($releases, fn (array $a, array $b) => strcmp((string) $b['date'], (string) $a['date']));

        return $releases;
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
