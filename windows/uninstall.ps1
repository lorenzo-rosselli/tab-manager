<#
|--------------------------------------------------------------------------
| Tab Manager – disinstallazione (lo avvia "Disinstalla Tab Manager.cmd")
|--------------------------------------------------------------------------
| Toglie da questo computer ciò che l'installazione ha creato fuori dalla cartella dell'app:
|  1. chiude l'app, se è aperta (finestra di Edge e server PHP sulla porta 8765, anche in WSL), e fa
|     una copia di sicurezza dell'archivio dei brani in Documenti\Tab Manager\Backup
|     (php artisan tab:backup --label="prima della disinstallazione");
|  2. cancella il collegamento "Tab Manager" sul desktop e quello nella cartella dell'app;
|  3. cancella il profilo di Edge della finestra dell'app (%LOCALAPPDATA%\TabManager\Edge) e la copia
|     della versione precedente lasciata dall'aggiornamento automatico (...\versione-precedente);
|
| Non tocca mai:
|  - l'archivio dei brani e le sue copie (Documenti\Tab Manager): reinstallando Tab Manager si
|    ritrova tutto com'era; chi vuole davvero cancellarlo lo fa a mano;
|  - la cartella dell'app: si cancella a mano alla fine (uno script non può cancellare la
|    cartella da cui è in esecuzione). Su un computer di sviluppo è il progetto con git: va tenuta;
|  - PHP, Composer (php.new) e Node.js, che possono servire ad altri programmi.
#>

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
$appDataDir = Join-Path $env:LOCALAPPDATA 'TabManager'   # solo il profilo di Edge
$edgeProfile = Join-Path $appDataDir 'Edge'
$port = 8765
$wsl = Join-Path $env:WINDIR 'System32\wsl.exe'
Set-Location $root

function Write-Step([string] $text) {
    Write-Host ''
    Write-Host "==> $text" -ForegroundColor Cyan
}

# Valore di una variabile nel file .env (null se manca, è commentata o non c'è il .env).
function Get-EnvValue([string] $name) {
    if (-not (Test-Path '.env')) {
        return $null
    }
    $line = Get-Content '.env' | Where-Object { $_ -match "^\s*$name\s*=" } | Select-Object -First 1
    if (-not $line) {
        return $null
    }
    return ($line -replace "^\s*$name\s*=\s*", '').Trim().Trim('"', "'")
}

# Un percorso di Windows visto da WSL: C:\Users\... → /mnt/c/Users/...
function ConvertTo-WslPath([string] $path) {
    $full = [System.IO.Path]::GetFullPath($path)
    if ($full -notmatch '^([A-Za-z]):\\(.*)$') {
        throw "WSL non può raggiungere questo percorso: $path"
    }
    return '/mnt/' + $Matches[1].ToLower() + '/' + ($Matches[2] -replace '\\', '/')
}

# Copia di sicurezza dell'archivio dei brani prima di disinstallare, con lo stesso PHP dell'app:
# quello di WSL se c'è (PHP 8.4.1 o più recente), altrimenti quello di php.new o quello nel PATH.
# Vero se la copia è riuscita. Non ferma mai la disinstallazione, che comunque non tocca l'archivio.
function Invoke-Backup([string] $database) {
    if (-not (Test-Path $database) -or -not (Test-Path (Join-Path $root 'vendor\autoload.php'))) {
        return $false
    }
    $ErrorActionPreference = 'Continue'   # un messaggio di errore di PHP o wsl.exe non deve fermare lo script
    $label = '--label=prima della disinstallazione'
    try {
        $useWsl = $false
        if (Test-Path $wsl) {
            $null | & $wsl --exec php -r 'exit(PHP_VERSION_ID >= 80401 ? 0 : 1);' 2>$null | Out-Null
            $useWsl = $LASTEXITCODE -eq 0
        }
        if ($useWsl) {
            $null | & $wsl --cd $root --exec env "DB_DATABASE=$(ConvertTo-WslPath $database)" php artisan tab:backup $label 2>&1 | Out-Host
        } else {
            $php = Join-Path $env:USERPROFILE '.config\herd-lite\bin\php.exe'
            if (-not (Test-Path $php)) {
                $php = Get-Command php -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
            }
            if (-not $php) {
                return $false
            }
            $null | & $php artisan tab:backup $label 2>&1 | Out-Host
        }
        return $LASTEXITCODE -eq 0
    } catch {
        return $false
    }
}

# Cancella un file o una cartella; riprova per qualche secondo se è ancora in uso
# (Edge appena chiuso può tenere aperti i suoi file per un attimo).
function Remove-Path([string] $path) {
    for ($i = 0; $i -lt 20; $i++) {
        try {
            Remove-Item -LiteralPath $path -Recurse -Force
            return
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    throw "Non riesco a cancellare $path (forse è ancora in uso). Chiudi Tab Manager e riprova."
}

try {
    Write-Host 'Disinstallazione di Tab Manager' -ForegroundColor White
    Write-Host "Cartella dell'app: $root"
    Write-Host ''
    $answer = Read-Host 'Vuoi disinstallare Tab Manager da questo computer? (S/N)'
    if ($answer.Trim() -notmatch '^(s|si|sì)$') {
        Write-Host 'Disinstallazione annullata: non è stato toccato niente.'
        exit 0
    }

    # 1. Chiude l'app: le finestre di Edge con il profilo di Tab Manager e il server PHP.
    Write-Step "Chiudo Tab Manager, se è aperto..."
    $processes = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        ($_.Name -eq 'msedge.exe' -and $_.CommandLine -like "*$edgeProfile*") -or
        ($_.Name -in @('php.exe', 'wsl.exe') -and $_.CommandLine -like "*127.0.0.1:$port*")
    }
    foreach ($process in $processes) {
        Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
    }
    # Se l'app usa il PHP di WSL, il server gira dentro Linux: lo si spegne da lì.
    if (Test-Path $wsl) {
        $ErrorActionPreference = 'Continue'
        $null | & $wsl --exec pkill -f "php .*-S 127.0.0.1:$port" 2>$null | Out-Null
        $ErrorActionPreference = 'Stop'
    }

    # Archivio dei brani (dal .env, come in setup.ps1): non si tocca, ma prima se ne fa una copia.
    $database = Get-EnvValue 'DB_DATABASE'
    if (-not $database) {
        $database = Join-Path $root 'database\database.sqlite'   # predefinito di Laravel
    }
    $database = [System.IO.Path]::GetFullPath($database)
    if (Test-Path $database) {
        Write-Step "Copia di sicurezza dell'archivio dei brani..."
        if (-not (Invoke-Backup $database)) {
            Write-Host 'Non sono riuscito a fare la copia di sicurezza. L''archivio dei brani non viene comunque toccato.' -ForegroundColor Yellow
        }
    }

    # 2. Collegamenti: sul desktop solo se è davvero quello di Tab Manager.
    Write-Step 'Cancello i collegamenti...'
    $shell = New-Object -ComObject WScript.Shell
    $desktop = [Environment]::GetFolderPath('Desktop')   # funziona anche con il desktop su OneDrive
    foreach ($folder in @($desktop, $root)) {
        $path = Join-Path $folder 'Tab Manager.lnk'
        if ((Test-Path $path) -and ($shell.CreateShortcut($path).Arguments -like '*tab-manager.ps1*')) {
            Remove-Item -LiteralPath $path -Force
            Write-Host "Collegamento cancellato: $path"
        }
    }

    # 3. Profilo di Edge della finestra dell'app.
    if (Test-Path $edgeProfile) {
        Write-Step "Cancello il profilo di Edge dell'app..."
        Remove-Path $edgeProfile
        Write-Host "Cancellato: $edgeProfile"
    }

    # Copia di riserva lasciata dall'aggiornamento automatico (update.ps1).
    $previous = Join-Path $appDataDir 'versione-precedente'
    if (Test-Path $previous) {
        Write-Step "Cancello la copia della versione precedente dell'app..."
        Remove-Path $previous
        Write-Host "Cancellato: $previous"
    }

    # Registro dell'ultimo aggiornamento automatico (update.ps1).
    $updateLog = Join-Path $appDataDir 'aggiornamento.log'
    if (Test-Path $updateLog) {
        Remove-Item -LiteralPath $updateLog -Force -ErrorAction SilentlyContinue
    }

    # 4. Archivio dei brani: non si tocca. Alla fine si dice solo dov'è.
    $insideApp = $database.StartsWith($root.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)

    # La cartella dell'app in AppData, se è rimasta vuota.
    if ((Test-Path $appDataDir) -and -not (Get-ChildItem -LiteralPath $appDataDir -Force)) {
        Remove-Item -LiteralPath $appDataDir -Force
    }

    Write-Host ''
    Write-Host 'Disinstallazione completata.' -ForegroundColor Green
    if (Test-Path $database) {
        Write-Host "L'archivio dei brani NON è stato toccato: $database"
        Write-Host "Le copie di sicurezza sono nella cartella Backup accanto."
        if ($insideApp) {
            Write-Host 'ATTENZIONE: questo archivio è dentro la cartella dell''app. Prima di cancellarla,' -ForegroundColor Yellow
            Write-Host 'rilancia "Installa Tab Manager.cmd" (lo sposta in Documenti\Tab Manager) oppure copialo altrove.' -ForegroundColor Yellow
        }
    }
    Write-Host ''
    Write-Host "Ultimo passo, a mano: chiudi questa finestra e cancella la cartella dell'app"
    Write-Host "  $root"
    Write-Host ''
    Write-Host 'PHP, Composer e Node.js restano installati, perché possono servire ad altri programmi.'
    Write-Host 'Se vuoi toglierli, le istruzioni sono nel README, alla voce "Disinstallare".'
    exit 0
} catch {
    Write-Host ''
    Write-Host 'Disinstallazione non riuscita:' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
