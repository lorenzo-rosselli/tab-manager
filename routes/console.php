<?php

use App\Services\TabBackup;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
| Copia di sicurezza del database dei brani nella cartella Backup accanto al database
| (Documenti\Tab Manager\Backup). La lanciano gli script di Windows:
| - windows\setup.ps1 prima di ogni aggiornamento:   php artisan tab:backup --label="prima dell'aggiornamento"
| - windows\uninstall.ps1 prima di disinstallare:    php artisan tab:backup --label="prima della disinstallazione"
| Si tengono le ultime 30 copie. A mano: php artisan tab:backup
*/
Artisan::command('tab:backup {--label=manuale : Parola aggiunta al nome della copia}', function (TabBackup $backup) {
    if (! is_file($backup->databasePath())) {
        $this->comment('Nessun database da copiare.');

        return;
    }

    $this->info('Copia salvata: '.$backup->snapshot((string) $this->option('label')));
})->purpose('Copia di sicurezza del database dei brani');
