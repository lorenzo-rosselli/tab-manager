@echo off
rem ----------------------------------------------------------------------------
rem  Tab Manager - disinstallazione (doppio clic su questo file)
rem  Avvia windows\uninstall.ps1: chiude l'app, fa una copia di sicurezza dei
rem  brani e cancella i collegamenti e il profilo di Edge. I brani restano
rem  sempre in Documenti\Tab Manager.
rem  La cartella dell'app va cancellata a mano alla fine.
rem ----------------------------------------------------------------------------
title Disinstallazione di Tab Manager
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\uninstall.ps1"
rem Si chiude da sola se tutto e' andato bene; in caso di errore resta aperta per leggerlo.
if errorlevel 1 (
    echo.
    pause
)
