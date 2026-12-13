<#
|--------------------------------------------------------------------------
| Tab Manager – disinstallazione (lo avvia "Disinstalla Tab Manager.cmd")
|--------------------------------------------------------------------------
| Toglie da questo computer ciò che l'installazione ha creato fuori dalla cartella dell'app:
|  1. chiude l'app, se è aperta (finestra di Edge e server dell'app sulla porta 8765), e fa
|     una copia di sicurezza dell'archivio dei brani in Documenti\Tab Manager\Backup
|     (node server\cli.js backup --label="prima della disinstallazione");
|  2. cancella il collegamento "Tab Manager" sul desktop e quello nella cartella dell'app;
|  3. cancella il profilo di Edge della finestra dell'app (%LOCALAPPDATA%\TabManager\Edge), la cartella
|     usata da Edge per creare i file .pdf (%TEMP%\TabManager-pdf) e la copia della versione
|     precedente lasciata dall'aggiornamento automatico (...\versione-precedente);
|
| Non tocca mai:
|  - l'archivio dei brani e le sue copie (Documenti\Tab Manager): reinstallando Tab Manager si
|    ritrova tutto com'era; chi vuole davvero cancellarlo lo fa a mano;
|  - la cartella dell'app: si cancella a mano alla fine (uno script non può cancellare la
|    cartella da cui è in esecuzione). Su un computer di sviluppo è il progetto con git: va tenuta;
|  - Node.js, che può servire ad altri programmi.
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

# Copia di sicurezza dell'archivio dei brani prima di disinstallare (node server\cli.js backup).
# Vero se la copia è riuscita. Non ferma mai la disinstallazione, che comunque non tocca l'archivio.
function Invoke-Backup([string] $database) {
    if (-not (Test-Path $database) -or -not (Test-Path (Join-Path $root 'node_modules'))) {
        return $false
    }
    $node = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
    if (-not $node) {
        $node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
    }
    if (-not (Test-Path $node)) {
        return $false
    }
    $ErrorActionPreference = 'Continue'   # un messaggio di errore di Node non deve fermare lo script
    try {
        $null | & $node --disable-warning=ExperimentalWarning server\cli.js backup '--label=prima della disinstallazione' 2>&1 | Out-Host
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

    # 1. Chiude l'app: le finestre di Edge con il profilo di Tab Manager e il server (Node.js).
    Write-Step "Chiudo Tab Manager, se è aperto..."
    $processes = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        ($_.Name -eq 'msedge.exe' -and $_.CommandLine -like "*$edgeProfile*") -or
        ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*server\server.js*' -and $_.CommandLine -like "*--port $port*")
    }
    foreach ($process in $processes) {
        Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
    }

    # Archivio dei brani (dal .env, come in setup.ps1): non si tocca, ma prima se ne fa una copia.
    $backupFailed = $false
    $database = Get-EnvValue 'DB_DATABASE'
    if (-not $database) {
        $database = Join-Path $root 'database\database.sqlite'   # predefinito dell'app senza .env
    }
    $database = [System.IO.Path]::GetFullPath($database)
    if (Test-Path $database) {
        Write-Step "Copia di sicurezza dell'archivio dei brani..."
        if (-not (Invoke-Backup $database)) {
            $backupFailed = $true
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

    # Cartella in cui Edge, senza finestra, crea i file .pdf (server\pdf.js): il suo profilo.
    $pdfFolder = Join-Path ([System.IO.Path]::GetTempPath()) 'TabManager-pdf'
    if (Test-Path $pdfFolder) {
        Write-Step "Cancello la cartella usata per creare i file .pdf..."
        Remove-Path $pdfFolder
        Write-Host "Cancellato: $pdfFolder"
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

    # Riepilogo finale in una finestra di messaggio: la finestra del terminale si chiude da sola
    # ("Disinstalla Tab Manager.cmd" resta aperto solo in caso di errore), quindi le informazioni
    # che servono dopo (dove sono i brani, quale cartella cancellare) stanno qui.
    Write-Host ''
    Write-Host 'Disinstallazione completata.' -ForegroundColor Green
    $summary = "Tab Manager è stato disinstallato.`n`n"
    $icon = 'Information'
    if (Test-Path $database) {
        $summary += "I brani NON sono stati toccati:`n$database`nLe copie di sicurezza sono nella cartella Backup accanto.`n`n"
        if ($backupFailed) {
            $summary += "Attenzione: non sono riuscito a fare la copia di sicurezza prima della disinstallazione.`n`n"
            $icon = 'Warning'
        }
        if ($insideApp) {
            $summary += "ATTENZIONE: questo archivio è dentro la cartella dell'app. Prima di cancellarla, " +
                "rilancia `"Installa Tab Manager.cmd`" (lo sposta in Documenti\Tab Manager) oppure copialo altrove.`n`n"
            $icon = 'Warning'
        }
    }
    $summary += "Ultimo passo, a mano: cancella la cartella dell'app`n$root`n`n" +
        "Node.js resta installato, perché può servire ad altri programmi. " +
        "Se vuoi toglierlo, le istruzioni sono nel README, alla voce `"Disinstallare`"."
    Write-Host $summary
    Add-Type -AssemblyName PresentationFramework
    [void] [System.Windows.MessageBox]::Show($summary, 'Tab Manager', 'OK', $icon)
    exit 0
} catch {
    Write-Host ''
    Write-Host 'Disinstallazione non riuscita:' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
