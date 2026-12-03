<?php

namespace App\Services;

/**
 * Copia del tema scelto nell'app per la finestrella di avvio e di aggiornamento (windows\splash.ps1).
 *
 * Il tema lo decide sempre il cookie "theme" (scritto dall'interruttore in resources/js/app.js e letto
 * da layouts/app.blade.php), come prima. La finestrella però è un programma di Windows e non vede i
 * cookie di Edge: per lei il server ricopia il valore del cookie nel file storage/app/private/theme.txt
 * ("light" o "dark"), a ogni pagina e subito dopo ogni cambio di tema (rotta GET /theme/sync).
 * Il file è solo una copia: le pagine non lo leggono mai. La cartella storage resta al suo posto
 * durante gli aggiornamenti.
 */
class AppTheme
{
    public const THEMES = ['light', 'dark'];

    public static function path(): string
    {
        return storage_path('app/private/theme.txt');
    }

    /**
     * Scrive nel file il tema del cookie, se è valido e diverso da quello già scritto.
     */
    public function sync(mixed $theme): void
    {
        if (! is_string($theme) || ! in_array($theme, self::THEMES, true)) {
            return;
        }

        $path = self::path();
        if (is_file($path) && trim((string) @file_get_contents($path)) === $theme) {
            return; // già uguale: nessuna scrittura
        }

        if (! is_dir(dirname($path))) {
            @mkdir(dirname($path), 0777, true);
        }
        @file_put_contents($path, $theme);
    }
}
