<?php

use App\Http\Controllers\BackupController;
use App\Http\Controllers\SongController;
use App\Http\Controllers\UpdateController;
use App\Services\AppTheme;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// La home porta direttamente all'elenco dei brani.
Route::redirect('/', '/songs');

// Le 7 rotte standard: index, create, store, show, edit, update, destroy.
Route::resource('songs', SongController::class);

// Download della tabulatura in formato Word.
Route::get('songs/{song}/docx', [SongController::class, 'download'])->name('songs.download');

// Backup completo: ZIP con tutti i brani in .docx e il database (pulsante nell'elenco).
Route::get('backup', BackupController::class)->name('backup');

// Dopo un cambio di tema: ricopia il cookie "theme" nel file letto dalla finestrella di avvio (App\Services\AppTheme).
Route::get('theme/sync', function (Request $request, AppTheme $theme) {
    $theme->sync($request->cookie('theme'));

    return response()->noContent();
})->name('theme.sync');

// "Cerca aggiornamenti" (pulsante dell'intestazione e menu Opzioni): ricerca e richiesta di installazione.
Route::get('updates/check', [UpdateController::class, 'check'])->name('updates.check');
Route::post('updates/install', [UpdateController::class, 'install'])->name('updates.install');
// Controllo in background per il pulsante "Aggiornamento disponibile" (appena aperta la pagina e poi ogni 3 minuti).
Route::get('updates/refresh', [UpdateController::class, 'refresh'])->name('updates.refresh');
// Menu Opzioni → "Info aggiornamenti": tutte le Release con le loro note.
Route::get('updates/notes', [UpdateController::class, 'notes'])->name('updates.notes');
