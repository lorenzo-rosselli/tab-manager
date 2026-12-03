<?php

use App\Http\Controllers\BackupController;
use App\Http\Controllers\SongController;
use App\Http\Controllers\UpdateController;
use Illuminate\Support\Facades\Route;

// La home porta direttamente all'elenco dei brani.
Route::redirect('/', '/songs');

// Le 7 rotte standard: index, create, store, show, edit, update, destroy.
Route::resource('songs', SongController::class);

// Download della tabulatura in formato Word.
Route::get('songs/{song}/docx', [SongController::class, 'download'])->name('songs.download');

// Backup completo: ZIP con tutti i brani in .docx e il database (pulsante nell'elenco).
Route::get('backup', BackupController::class)->name('backup');

// Menu Opzioni → "Cerca aggiornamenti": ricerca della Release più nuova e richiesta di installarla.
Route::get('updates/check', [UpdateController::class, 'check'])->name('updates.check');
Route::post('updates/install', [UpdateController::class, 'install'])->name('updates.install');
// Menu Opzioni → "Info aggiornamenti": tutte le Release con le loro note.
Route::get('updates/notes', [UpdateController::class, 'notes'])->name('updates.notes');
