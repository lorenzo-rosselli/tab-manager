<#
|--------------------------------------------------------------------------
| Tab Manager – installazione e aggiornamento (lo avvia "Installa Tab Manager.cmd")
|--------------------------------------------------------------------------
| Prepara tutto ciò che serve per usare l'app su questo computer:
|  1. Node.js (versione LTS, con winget, già presente in Windows 11), se manca o è più vecchio della
|     22.13: è il motore dell'app (server, archivio SQLite incluso) e serve a compilare l'interfaccia;
|  2. la configurazione (.env, solo la prima volta);
|  3. l'archivio dei brani in Documenti\Tab Manager\database.sqlite, fuori dalla cartella dell'app
|     (scritto nel .env come DB_DATABASE): l'app si può cancellare, riscaricare e aggiornare senza
|     perdere i brani;
|  4. le librerie (npm install) e l'interfaccia compilata (npm run build);
|  5. l'archivio: prima di aggiornarlo ne fa una copia in Documenti\Tab Manager\Backup, poi esegue
|     le migrazioni nuove; la prima volta lo crea vuoto;
|  6. il collegamento "Tab Manager" sul desktop e nella cartella dell'app;
|  7. la pulizia dei file che le versioni precedenti dell'app (basate su PHP) lasciavano sul computer:
|     le loro librerie e i loro file nella cartella dell'app, e il PHP che avevano installato
|     (%USERPROFILE%\.config\herd-lite, con la sua voce nel PATH). Si fa solo alla fine, quando tutto
|     il resto è riuscito: se l'installazione si ferma prima, la versione precedente funziona ancora;
|  8. avvia l'app.
|
| Si può rilanciare quando si vuole: è anche il modo per aggiornare l'app a mano. L'aggiornamento
| automatico (update.ps1) lo esegue con -NoLaunch: alla fine non apre l'app, ci pensa lui.
#>

param(
    [switch] $NoLaunch
)

$ErrorActionPreference = 'Stop'

# Disattiva la "Modifica rapida" di questa finestra del terminale. Con la modifica rapida accesa, un
# clic nella finestra inizia una selezione di testo e Windows mette in pausa lo script finché non si
# preme un tasto: sembra bloccato. Vale solo per questa finestra; se non riesce, si va avanti lo stesso.
try {
    Add-Type -Namespace TabManager -Name ConsoleMode -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int nStdHandle);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr hConsole, out uint mode);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr hConsole, uint mode);
'@
    $consoleInput = [TabManager.ConsoleMode]::GetStdHandle(-10)   # STD_INPUT_HANDLE
    $consoleMode = [uint32] 0
    if ([TabManager.ConsoleMode]::GetConsoleMode($consoleInput, [ref] $consoleMode)) {
        # toglie ENABLE_QUICK_EDIT_MODE (0x40); ENABLE_EXTENDED_FLAGS (0x80) serve perché la modifica valga
        [void] [TabManager.ConsoleMode]::SetConsoleMode($consoleInput, ($consoleMode -band -bnot 0x40) -bor 0x80)
    }
} catch {
}

$root = Split-Path -Parent $PSScriptRoot   # cartella dell'app
$dataDir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Tab Manager'   # anche con Documenti su OneDrive
$database = Join-Path $dataDir 'database.sqlite'
$backupDir = Join-Path $dataDir 'Backup'
$minimumNode = [Version] '22.13.0'   # la prima versione con il modulo SQLite (node:sqlite) senza opzioni
Set-Location $root

function Write-Step([string] $text) {
    Write-Host ''
    Write-Host "==> $text" -ForegroundColor Cyan
}

# Avviso in giallo per qualcosa che non è riuscito ma non ferma l'installazione. Se ce n'è almeno
# uno, alla fine la finestra resta aperta finché non si preme Invio, così l'avviso si legge.
$script:warnings = 0
function Write-Notice([string] $text) {
    Write-Host $text -ForegroundColor Yellow
    $script:warnings++
}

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

# Comandi dell'archivio dei brani (server\cli.js): migrate, backup.
function Invoke-Cli([string[]] $arguments) {
    Invoke-Checked 'node.exe' (@('--disable-warning=ExperimentalWarning', 'server\cli.js') + $arguments)
}

# Valore di una variabile nel file .env (null se manca o è commentata).
function Get-EnvValue([string] $name) {
    $line = Get-Content '.env' | Where-Object { $_ -match "^\s*$name\s*=" } | Select-Object -First 1
    if (-not $line) {
        return $null
    }
    return ($line -replace "^\s*$name\s*=\s*", '').Trim().Trim('"', "'")
}

# Scrive DB_DATABASE nel .env (toglie le righe DB_DATABASE vecchie, anche commentate). Il percorso va
# tra apici (contiene spazi) e con le barre "/", che Node accetta anche su Windows.
function Set-DatabasePath([string] $path) {
    $value = $path -replace '\\', '/'
    $lines = @(Get-Content '.env' | Where-Object { $_ -notmatch '^\s*#?\s*DB_DATABASE\s*=' })
    $lines += "DB_DATABASE='$value'"
    [System.IO.File]::WriteAllLines((Join-Path $root '.env'), [string[]] $lines)   # UTF-8 senza BOM
}

# Stesso percorso? (maiuscole, barre e percorsi relativi non contano)
function Test-SamePath([string] $a, [string] $b) {
    return [System.IO.Path]::GetFullPath($a).TrimEnd('\') -ieq [System.IO.Path]::GetFullPath($b).TrimEnd('\')
}

# Cancella una cartella o un file della cartella dell'app, se c'è (riprova per qualche secondo se è in uso).
function Remove-AppPath([string] $relative) {
    $path = Join-Path $root $relative
    if (-not (Test-Path -LiteralPath $path)) {
        return
    }
    for ($i = 0; $i -lt 10; $i++) {
        try {
            Remove-Item -LiteralPath $path -Recurse -Force
            Write-Host "Tolto: $relative"
            return
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    Write-Notice "Non sono riuscito a togliere $relative (non serve più: si può cancellare a mano)."
}

# Pulizia dei resti delle versioni precedenti dell'app, basate su PHP (Laravel): librerie (vendor),
# file di servizio e codice che questa versione non usa più. Non tocca mai i file .sqlite (in una
# vecchia installazione l'archivio poteva essere in database\database.sqlite).
function Remove-PhpLeftovers {
    foreach ($relative in @('vendor', 'bootstrap', 'app', 'config', 'lang', 'routes', 'resources\views',
            'storage\framework', 'storage\app\public', 'database\migrations', 'database\seeders', 'database\factories',
            'composer.json', 'composer.lock', 'public\index.php', 'public\.htaccess', 'public\robots.txt',
            'storage\logs\laravel.log', 'storage\logs\browser.log', 'database\database.sqlite.spostato')) {
        Remove-AppPath $relative
    }
}

# Il PHP che le versioni precedenti dell'app installavano con php.new: cartella
# %USERPROFILE%\.config\herd-lite e la sua voce nel PATH dell'utente.
function Remove-PhpNew {
    $herd = Join-Path $env:USERPROFILE '.config\herd-lite'
    $herdBin = Join-Path $herd 'bin'
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    if ($userPath) {
        $entries = $userPath -split ';' | Where-Object { $_ }
        $kept = $entries | Where-Object { $_.TrimEnd('\') -ine $herdBin }
        if (@($kept).Count -ne @($entries).Count) {
            [Environment]::SetEnvironmentVariable('Path', ($kept -join ';'), 'User')
            Write-Host "Tolto dal PATH dell'utente: $herdBin"
        }
    }
    if (Test-Path -LiteralPath $herd) {
        try {
            Remove-Item -LiteralPath $herd -Recurse -Force
            Write-Host "Tolto il PHP di php.new: $herd"
            $config = Split-Path -Parent $herd
            if ((Test-Path -LiteralPath $config) -and -not (Get-ChildItem -LiteralPath $config -Force)) {
                Remove-Item -LiteralPath $config -Force
            }
        } catch {
            Write-Notice "Non sono riuscito a togliere $herd (si può cancellare a mano)."
        }
    }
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
        Where-Object { $_.FullName -notmatch '\\(node_modules|vendor)\\' } |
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

    # 3. Archivio dei brani in Documenti\Tab Manager, fuori dalla cartella dell'app.
    New-Item -ItemType Directory -Force -Path $dataDir, $backupDir | Out-Null
    if (-not ((Get-EnvValue 'DB_DATABASE') -and (Test-SamePath (Get-EnvValue 'DB_DATABASE') $database))) {
        Set-DatabasePath $database
    }
    Write-Host "Archivio dei brani: $database"

    # 4. Librerie e interfaccia
    Write-Step "Scarico le librerie e compilo l'interfaccia (npm)..."
    Invoke-Checked 'npm.cmd' @('install', '--no-fund', '--no-audit')
    Invoke-Checked 'npm.cmd' @('run', 'build')

    # 5. Archivio (prima di aggiornarlo, una copia nella cartella Backup)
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

    # 7. Resti delle versioni precedenti (solo ora che tutto il resto è riuscito)
    if ((Test-Path (Join-Path $root 'vendor')) -or (Test-Path (Join-Path $root 'composer.json')) -or
        (Test-Path (Join-Path $env:USERPROFILE '.config\herd-lite'))) {
        Write-Step 'Tolgo i file delle versioni precedenti che non servono più...'
        Remove-PhpLeftovers
        Remove-PhpNew
    }

    Write-Host ''
    if ($NoLaunch) {
        Write-Host 'Installazione completata.' -ForegroundColor Green
        exit 0
    }
    Write-Host 'Installazione completata. Apro Tab Manager...' -ForegroundColor Green
    Start-Process -FilePath (Join-Path $root 'Tab Manager.lnk')
    if ($script:warnings -gt 0) {
        Write-Host ''
        [void] (Read-Host 'Ci sono avvisi in giallo qui sopra. Premi Invio per chiudere questa finestra')
    }
    exit 0
} catch {
    Write-Host ''
    Write-Host 'Installazione non riuscita:' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
