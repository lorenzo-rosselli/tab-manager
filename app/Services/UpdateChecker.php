<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Aggiornamenti di Tab Manager, dalle Release pubblicate su GitHub.
 *
 * Tutto parte da un solo elenco: le Release pubblicate (né bozze né pre-release), scaricate da GitHub
 * con una sola chiamata e salvate in storage/app/private/release-notes.json. La più recente (per data
 * di pubblicazione) è l'ultima versione. Lo stesso elenco serve a:
 * - status() / background(): il pulsante "Aggiornamento disponibile" nell'intestazione. status() legge
 *   solo il file (niente rete), così il layout lo mostra già nella pagina; background() aggiorna
 *   l'elenco quando ha più di 3 minuti (lo chiama la pagina, in background: appena aperta e poi ogni
 *   3 minuti), con un timeout breve; se GitHub non risponde riprova solo dopo 15 minuti. Mentre una
 *   ricerca è in corso, le altre richieste non ne fanno partire una seconda.
 * - check(): la ricerca a mano (pulsante dell'intestazione o menu Opzioni → "Cerca aggiornamenti"),
 *   che scarica sempre l'elenco aggiornato.
 * - releases(): la finestra "Info aggiornamenti".
 * - requestInstall(): scrive il tag scelto in storage/app/private/update-request.txt. Lo script che
 *   ha aperto l'app (windows\tab-manager.ps1) controlla quel file ogni due secondi: quando lo trova
 *   chiude la finestra, spegne il server e avvia windows\update.ps1. Il server PHP non avvia
 *   programmi di Windows: si limita a lasciare la richiesta.
 */
class UpdateChecker
{
    public const REPOSITORY = 'lorenzo-rosselli/tab-manager';

    /**
     * Per quanti secondi l'elenco salvato vale senza richiederlo a GitHub (3 minuti).
     */
    public const RELEASES_TTL = 180;

    /**
     * Dopo un tentativo fallito in background, quanti secondi aspettare prima di riprovare (15 minuti).
     */
    public const RETRY_AFTER = 900;

    /**
     * Per quanti secondi vale il segno "ricerca in corso" di background() (30 secondi, più di qualsiasi
     * tentativo): se la ricerca si interrompe senza finire, dopo questo tempo se ne può fare un'altra.
     */
    public const CHECKING_FOR = 30;

    /**
     * Timeout delle chiamate a GitHub: breve in background (il server PHP risponde a poche richieste
     * alla volta e non deve far aspettare le pagine), più lungo quando l'utente aspetta la risposta.
     */
    private const BACKGROUND_TIMEOUT = 3;

    private const TIMEOUT = 10;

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
     * Copia dell'elenco delle Release, con l'ora del download e dell'ultimo tentativo fallito.
     */
    public static function releasesPath(): string
    {
        return storage_path('app/private/release-notes.json');
    }

    /**
     * Stato del pulsante "Aggiornamento disponibile", solo dal file salvato (nessuna chiamata a GitHub):
     * show = mostrarlo (sempre sul computer di sviluppo, così si può provare), version = ultima versione,
     * refreshIn = fra quanti secondi la pagina deve chiedere di aggiornare l'elenco (0 = subito).
     *
     * @return array{show: bool, version: ?string, refreshIn: int}
     */
    public function status(): array
    {
        $saved = $this->saved();
        $latest = $this->latest($saved['releases'] ?? []);
        $current = $this->version->number();

        return [
            'show' => $this->version->isDevelopment() || ($latest !== null && $latest['version'] !== $current),
            'version' => $latest['version'] ?? null,
            'refreshIn' => $this->refreshIn($saved),
        ];
    }

    /**
     * Controllo in background: se l'elenco ha più di 3 minuti (e non c'è stato un errore negli ultimi
     * 15 minuti né c'è un'altra ricerca in corso) lo riscarica, con il timeout breve. Non lancia mai
     * eccezioni: un errore si annota nel file e il pulsante resta com'era. Restituisce lo stato aggiornato.
     *
     * @return array{show: bool, version: ?string, refreshIn: int}
     */
    public function background(): array
    {
        $saved = $this->saved();

        if ($this->refreshIn($saved) === 0) {
            // Segno "ricerca in corso" prima di chiamare GitHub: una richiesta che arriva nel frattempo
            // (un'altra finestra, una pagina appena aperta) non ne fa partire una seconda, che senza
            // Internet occuperebbe anche l'altro processo del server e farebbe aspettare le pagine.
            // Il download riuscito riscrive il file senza il segno; un errore lo sostituisce con failed_at.
            $this->save(['checking_at' => time()] + ($saved ?? ['releases' => []]));
            try {
                $this->download(self::BACKGROUND_TIMEOUT);
            } catch (Throwable) {
                $this->save(['failed_at' => time()] + ($saved ?? ['releases' => []]));
            }
        }

        return $this->status();
    }

    /**
     * Ricerca a mano: riscarica sempre l'elenco (se GitHub non risponde lancia un'eccezione) e dice
     * versione installata e ultima (senza la "v"), tag dell'ultima, se c'è un aggiornamento e se è il
     * computer di sviluppo (dove si aggiorna con git, non da qui).
     *
     * @return array{current: ?string, latest: ?string, tag: ?string, available: bool, development: bool}
     */
    public function check(): array
    {
        $latest = $this->latest($this->download(self::TIMEOUT)['releases']);
        $current = $this->version->number();

        return [
            'current' => $current,
            'latest' => $latest['version'] ?? null,
            'tag' => $latest['tag'] ?? null,
            // Senza version.txt (installazione mai aggiornata) la versione è sconosciuta: si propone l'ultima.
            'available' => $latest !== null && $latest['version'] !== $current,
            'development' => $this->version->isDevelopment(),
        ];
    }

    /**
     * Tutte le Release, dalla più recente, per la finestra "Info aggiornamenti": versione, data, note
     * già in HTML sicuro e se è quella installata. Usa l'elenco salvato se ha meno di 3 minuti, altrimenti
     * lo riscarica; senza Internet usa l'ultimo salvato (offline = vero). Se non c'è nessun elenco
     * lancia un'eccezione.
     *
     * @return array{offline: bool, releases: list<array{version: string, date: ?string, notes: string, installed: bool}>}
     */
    public function releases(): array
    {
        $saved = $this->saved();
        $offline = false;

        if ($saved === null || ! isset($saved['fetched_at']) || $saved['fetched_at'] < time() - self::RELEASES_TTL) {
            try {
                $saved = $this->download(self::TIMEOUT);
            } catch (Throwable $exception) {
                if ($saved === null || ! isset($saved['fetched_at'])) {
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

    /**
     * L'elenco salvato ({fetched_at, failed_at?, checking_at?, releases}), oppure null se non c'è o non si legge.
     *
     * @return array{fetched_at?: int, failed_at?: int, checking_at?: int, releases: list<array{tag: string, version: string, date: ?string, notes: string}>}|null
     */
    private function saved(): ?array
    {
        $path = self::releasesPath();
        $saved = is_file($path) ? json_decode((string) @file_get_contents($path), true) : null;

        return is_array($saved) && is_array($saved['releases'] ?? null) ? $saved : null;
    }

    private function save(array $saved): void
    {
        $path = self::releasesPath();
        if (! is_dir(dirname($path))) {
            @mkdir(dirname($path), 0777, true);
        }
        @file_put_contents($path, json_encode($saved));
    }

    /**
     * Fra quanti secondi l'elenco va riscaricato: 3 minuti dopo il download, oppure 15 minuti dopo un
     * tentativo fallito più recente del download; mai mentre un'altra ricerca è in corso (al massimo
     * 30 secondi). 0 = subito.
     */
    private function refreshIn(?array $saved): int
    {
        $due = (int) ($saved['fetched_at'] ?? 0) + self::RELEASES_TTL;
        if (isset($saved['failed_at']) && $saved['failed_at'] > ($saved['fetched_at'] ?? 0)) {
            $due = (int) $saved['failed_at'] + self::RETRY_AFTER;
        }
        if (isset($saved['checking_at'])) {
            $due = max($due, (int) $saved['checking_at'] + self::CHECKING_FOR);
        }

        return max(0, $due - time());
    }

    /**
     * La Release più recente dell'elenco (è già ordinato), oppure null se non ce ne sono.
     *
     * @return array{tag: string, version: string, date: ?string, notes: string}|null
     */
    private function latest(array $releases): ?array
    {
        return $releases[0] ?? null;
    }

    /**
     * Scarica da GitHub le Release pubblicate (fino a 100: né bozze né pre-release, con tag fatto di
     * numeri e punti), le ordina dalla più recente e le salva. Se GitHub non risponde lancia un'eccezione.
     *
     * @return array{fetched_at: int, releases: list<array{tag: string, version: string, date: ?string, notes: string}>}
     */
    private function download(int $timeout): array
    {
        $response = Http::withHeaders([
            'User-Agent' => 'TabManager',
            'Accept' => 'application/vnd.github+json',
        ])->timeout($timeout)->connectTimeout($timeout)
            ->get('https://api.github.com/repos/'.self::REPOSITORY.'/releases', ['per_page' => 100]);
        $response->throw();

        $releases = [];
        foreach ((array) $response->json() as $release) {
            $tag = trim((string) ($release['tag_name'] ?? ''));
            if (! empty($release['draft']) || ! empty($release['prerelease']) || ! preg_match(self::TAG, $tag)) {
                continue;
            }
            $releases[] = [
                'tag' => $tag,
                'version' => ltrim($tag, 'vV'),
                'date' => is_string($release['published_at'] ?? null) ? $release['published_at'] : null,
                'notes' => (string) ($release['body'] ?? ''),
            ];
        }

        // Dalla più recente: la prima è l'ultima versione.
        usort($releases, fn (array $a, array $b) => strcmp((string) $b['date'], (string) $a['date']));

        $saved = ['fetched_at' => time(), 'releases' => $releases];
        $this->save($saved);

        return $saved;
    }
}
