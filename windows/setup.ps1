<#
|--------------------------------------------------------------------------
| Tab Manager – installazione e aggiornamento (lo avvia "Installa Tab Manager.cmd")
|--------------------------------------------------------------------------
| Prepara tutto ciò che serve per usare l'app su questo computer:
|  1. Node.js (versione LTS, con winget, già presente in Windows 11), se manca o è più vecchio della
|     22.13: è il motore dell'app (server, archivio SQLite incluso) e serve a compilare l'interfaccia;
|  2. la configurazione (.env, solo la prima volta);
|  3. le cartelle dell'archivio dei brani, Documenti\Tab Manager e la sua cartella Backup;
|  4. le librerie (npm install) e l'interfaccia compilata (npm run build);
|  5. l'archivio in Documenti\Tab Manager\database.sqlite, fuori dalla cartella dell'app: il percorso
|     va nel .env come DB_DATABASE (node server\cli.js set-database), così l'app si può cancellare,
|     riscaricare e aggiornare senza perdere i brani; prima di aggiornarlo ne fa una copia nella
|     cartella Backup, poi esegue le migrazioni nuove; la prima volta lo crea vuoto;
|  6. il collegamento "Tab Manager" sul desktop e nella cartella dell'app;
|  7. avvia l'app.
|
| Si può rilanciare quando si vuole: è anche il modo per aggiornare l'app a mano. L'aggiornamento
| automatico (update.ps1) lo esegue con -NoLaunch: alla fine non apre l'app, ci pensa lui.
#>

param(
    [switch] $NoLaunch
)

$ErrorActionPreference = 'Stop'

# Costanti e funzioni comuni agli script ($AppRoot, Write-Step, Disable-QuickEdit...): vedi common.ps1.
. (Join-Path $PSScriptRoot 'common.ps1')

# Un clic nella finestra del terminale non deve mettere in pausa lo script (vedi common.ps1).
Disable-QuickEdit

$root = $AppRoot   # cartella dell'app
$dataDir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Tab Manager'   # anche con Documenti su OneDrive
$database = Join-Path $dataDir 'database.sqlite'
$backupDir = Join-Path $dataDir 'Backup'
$minimumNode = [Version] '22.13.0'   # la prima versione con il modulo SQLite (node:sqlite) senza opzioni
Set-Location $root

# Rilegge il PATH di sistema e dell'utente: i programmi appena installati lo modificano.
function Update-Path {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
        [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Test-Command([string] $name) {
    return [bool](Get-Command $name -ErrorAction SilentlyContinue)
}

# Versione di Node.js installata, oppure null se manca.
function Get-NodeVersion {
    if (-not (Test-Command 'node.exe') -or -not (Test-Command 'npm.cmd')) {
        return $null
    }
    try {
        return [Version] ((& node.exe --version).Trim().TrimStart('v'))
    } catch {
        return $null
    }
}

# Esegue un programma e si ferma se non riesce.
function Invoke-Checked([string] $file, [string[]] $arguments) {
    $null | & $file @arguments   # niente input dalla tastiera: il programma non resta mai in attesa
    if ($LASTEXITCODE -ne 0) {
        throw "Il comando '$file $($arguments -join ' ')' non è riuscito (codice $LASTEXITCODE)."
    }
}

# Comandi di server\cli.js: set-database, migrate, backup. Si ferma se non riescono.
function Invoke-Cli([string[]] $arguments) {
    Invoke-Checked 'node.exe' (@('--disable-warning=ExperimentalWarning', 'server\cli.js') + $arguments)
}

try {
    Write-Host 'Installazione di Tab Manager' -ForegroundColor White
    Write-Host "Cartella dell'app: $root"

    # Cartella dentro OneDrive (per esempio la Scrivania sincronizzata): l'installazione prova a
    # funzionare lo stesso, ma è meglio tenere l'app fuori, dove OneDrive non tocca i suoi file.
    $oneDrives = @($env:OneDrive, $env:OneDriveConsumer, $env:OneDriveCommercial) | Where-Object { $_ }
    if ($oneDrives | Where-Object { $root.StartsWith($_.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) }) {
        Write-Host ''
        Write-Host 'Attenzione: la cartella dell''app è dentro OneDrive.' -ForegroundColor Yellow
        Write-Host 'Se l''installazione dà errori, sposta la cartella fuori da OneDrive (per esempio in C:\TabManager)' -ForegroundColor Yellow
        Write-Host 'e rilancia "Installa Tab Manager.cmd". I brani non si perdono: sono in Documenti\Tab Manager.' -ForegroundColor Yellow
    }

    # File scaricati da Internet (ZIP non sbloccato): si toglie il segno, così gli script
    # e il collegamento partono senza blocchi. Su file già sbloccati non fa niente.
    Get-ChildItem -Path $root -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -notmatch '\\node_modules\\' } |
        Unblock-File -ErrorAction SilentlyContinue

    Update-Path

    # 1. Node.js
    $nodeVersion = Get-NodeVersion
    if (-not $nodeVersion -or $nodeVersion -lt $minimumNode) {
        if (-not (Test-Command 'winget')) {
            throw "Serve Node.js $minimumNode o più recente e winget non è disponibile.`nInstalla Node.js (versione LTS) da https://nodejs.org e rilancia l'installazione."
        }
        if ($nodeVersion) {
            Write-Step "Aggiorno Node.js ($nodeVersion → ultima LTS, con winget): Windows potrebbe chiedere una conferma..."
            & winget upgrade --id OpenJS.NodeJS.LTS --exact --silent --accept-source-agreements --accept-package-agreements
        }
        Update-Path
        if (-not (Get-NodeVersion) -or (Get-NodeVersion) -lt $minimumNode) {
            Write-Step 'Installo Node.js (versione LTS, con winget): Windows potrebbe chiedere una conferma...'
            & winget install --id OpenJS.NodeJS.LTS --exact --silent --accept-source-agreements --accept-package-agreements
            Update-Path
        }
        $nodeVersion = Get-NodeVersion
        if (-not $nodeVersion -or $nodeVersion -lt $minimumNode) {
            throw "Serve Node.js $minimumNode o più recente (trovato: $(if ($nodeVersion) { $nodeVersion } else { 'nessuno' })).`nInstalla Node.js (versione LTS) da https://nodejs.org e rilancia l'installazione."
        }
    }
    Write-Host "Node.js $nodeVersion"

    # 2. Configurazione (.env), solo se non c'è ancora
    if (-not (Test-Path '.env')) {
        Write-Step 'Preparo la configurazione (.env)...'
        Copy-Item '.env.example' '.env'
    }

    # 3. Cartelle dell'archivio dei brani in Documenti\Tab Manager, fuori dalla cartella dell'app.
    New-Item -ItemType Directory -Force -Path $dataDir, $backupDir | Out-Null

    # 4. Librerie e interfaccia
    Write-Step "Scarico le librerie e compilo l'interfaccia (npm)..."
    Invoke-Checked 'npm.cmd' @('install', '--no-fund', '--no-audit')
    Invoke-Checked 'npm.cmd' @('run', 'build')

    # 5. Archivio: il percorso nel .env (DB_DATABASE, solo se cambia), poi, prima di aggiornarlo, una
    #    copia nella cartella Backup e le migrazioni nuove.
    Invoke-Cli @('set-database', $database)
    Write-Host "Archivio dei brani: $database"
    if (-not (Test-Path $database)) {
        Write-Step "Creo l'archivio dei brani: $database"
        Invoke-Cli @('migrate')
    } else {
        Write-Step "Copia di sicurezza dell'archivio, poi lo aggiorno (i brani restano)..."
        Invoke-Cli @('backup', "--label=prima dell'aggiornamento")
        Invoke-Cli @('migrate')
    }

    # 6. Collegamenti
    Write-Step 'Creo i collegamenti...'
    & (Join-Path $PSScriptRoot 'install-shortcut.ps1')

    Write-Host ''
    if ($NoLaunch) {
        Write-Host 'Installazione completata.' -ForegroundColor Green
        exit 0
    }
    Write-Host 'Installazione completata. Apro Tab Manager...' -ForegroundColor Green
    Start-Process -FilePath (Join-Path $root 'Tab Manager.lnk')
    exit 0
} catch {
    Write-Host ''
    Write-Host 'Installazione non riuscita:' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
