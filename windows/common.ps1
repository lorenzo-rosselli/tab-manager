<#
|--------------------------------------------------------------------------
| Tab Manager – costanti e funzioni comuni degli script di Windows
|--------------------------------------------------------------------------
| Si carica con il dot-sourcing all'inizio degli script (. common.ps1), come splash.ps1:
| tab-manager.ps1, update.ps1, setup.ps1 e uninstall.ps1. Non fa niente da solo.
| Qui stanno le cose che più script usano allo stesso modo, così si cambiano in un punto solo:
|  - percorsi e costanti: cartella dell'app, porta del server, profilo di Edge, lucchetto di avvio;
|  - ricerca di Node.js e di Edge, controllo della porta, processi di Edge dell'app;
|  - forma ammessa per il tag di una Release e richiesta di aggiornamento lasciata dal server;
|  - copia "a specchio" delle cartelle (robocopy), usata dall'aggiornamento;
|  - comandi di server\cli.js, messaggi dei passaggi, "Modifica rapida" della console.
| Le funzioni che non dipendono da Windows stanno in Node (server\cli.js), dove hanno i loro test;
| quelle di questo file sono provate dai test di tests\windows (Pester).
#>

$AppRoot = Split-Path -Parent $PSScriptRoot                    # cartella dell'app (questo file è in "windows")
$AppPort = 8765                                                # porta del server dell'app (8000 è quella dello sviluppo)
$AppDataDir = Join-Path $env:LOCALAPPDATA 'TabManager'         # profilo di Edge, versione precedente, registro dell'aggiornamento
$EdgeProfile = Join-Path $AppDataDir 'Edge'                    # profilo di Edge della finestra dell'app
$StartLockName = 'Local\TabManager-Avvio'                      # lucchetto di avvio (tab-manager.ps1 e update.ps1)
$UpdateRequestFile = Join-Path $AppRoot 'storage\app\private\update-request.txt'   # lo scrive server\update-checker.js

# Messaggio di un passaggio, nella finestra del terminale o nel registro dell'aggiornamento.
function Write-Step([string] $text) {
    Write-Host ''
    Write-Host "==> $text" -ForegroundColor Cyan
}

# Disattiva la "Modifica rapida" della finestra del terminale (setup.ps1, uninstall.ps1). Con la
# modifica rapida accesa, un clic nella finestra inizia una selezione di testo e Windows mette in pausa
# lo script finché non si preme un tasto: sembra bloccato. Vale solo per questa finestra; se non
# riesce, si va avanti lo stesso.
function Disable-QuickEdit {
    try {
        if (-not ('TabManager.ConsoleMode' -as [type])) {
            Add-Type -Namespace TabManager -Name ConsoleMode -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int nStdHandle);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr hConsole, out uint mode);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr hConsole, uint mode);
'@
        }
        $consoleInput = [TabManager.ConsoleMode]::GetStdHandle(-10)   # STD_INPUT_HANDLE
        $consoleMode = [uint32] 0
        if ([TabManager.ConsoleMode]::GetConsoleMode($consoleInput, [ref] $consoleMode)) {
            # toglie ENABLE_QUICK_EDIT_MODE (0x40); ENABLE_EXTENDED_FLAGS (0x80) serve perché la modifica valga
            [void] [TabManager.ConsoleMode]::SetConsoleMode($consoleInput, ($consoleMode -band -bnot 0x40) -bor 0x80)
        }
    } catch {
    }
}

# Node.js: quello nel PATH, altrimenti quello della cartella predefinita dell'installazione. Null se manca.
function Get-Node {
    $node = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
    if (-not $node) {
        $node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
    }
    if (Test-Path $node) {
        return $node
    }
    return $null
}

# Microsoft Edge (gli stessi percorsi di server\pdf.js). Null se manca.
function Find-Edge {
    return @(
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
}

# Vero se qualcosa risponde su host:porta. Si aspetta al massimo 250 ms: su una porta chiusa Windows
# riprova la connessione per circa 2 secondi prima di arrendersi, mentre un server acceso risponde subito.
function Test-Port([string] $hostName, [int] $number, [int] $timeoutMs = 250) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        return ($client.ConnectAsync($hostName, $number).Wait($timeoutMs) -and $client.Connected)
    } catch {
        return $false   # connessione rifiutata subito
    } finally {
        $client.Dispose()
    }
}

# I processi di Edge con il profilo della finestra dell'app (finestra e processi di servizio).
function Get-AppEdgeProcess {
    return @(Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*$EdgeProfile*" })
}

# Vero se il tag di una Release ha la forma ammessa: numeri e punti, con la "v" davanti o senza
# (es. "v1.0.5"). Il tag finisce nella riga di comando di update.ps1: nient'altro è ammesso.
# È la stessa regola di server\update-checker.js: -cmatch distingue maiuscole e minuscole ("V1.2" no),
# mentre -match non le distinguerebbe.
function Test-ReleaseTag([string] $tag) {
    return [bool]($tag -cmatch '^v?\d+(\.\d+)*$')
}

# Tag dell'aggiornamento chiesto dall'app (menu Opzioni → "Cerca aggiornamenti" → Sì), oppure null.
# Il file si cancella appena letto. Il tag deve avere la forma ammessa (Test-ReleaseTag); sul computer
# di sviluppo (cartella con .git) la richiesta non vale mai.
function Get-UpdateRequest {
    if (-not (Test-Path $UpdateRequestFile)) {
        return $null
    }
    $tag = (Get-Content $UpdateRequestFile -Raw -ErrorAction SilentlyContinue)
    Remove-Item $UpdateRequestFile -Force -ErrorAction SilentlyContinue
    $tag = if ($tag) { $tag.Trim() } else { '' }
    if (-not (Test-ReleaseTag $tag) -or (Test-Path (Join-Path $AppRoot '.git'))) {
        return $null
    }
    return $tag
}

# Copia "a specchio" da $from a $to (i file che in $from non ci sono vengono tolti da $to).
# Le cartelle da escludere si passano sia con il percorso di origine sia con quello di arrivo,
# così robocopy non le copia e non le cancella.
# Un file appena scritto può restare bloccato per qualche secondo (antivirus, OneDrive, indicizzazione
# di Windows): robocopy riprova fino a 10 volte, aspettando 3 secondi. Non elenca i file copiati
# (/NFL /NDL), ma scrive sempre quelli che non riesce a copiare, con il motivo: passano da Out-Host,
# così finiscono nel registro dell'aggiornamento.
function Invoke-Mirror([string] $from, [string] $to, [string[]] $skipDirs, [string[]] $skipFiles) {
    $options = @('/MIR', '/R:10', '/W:3', '/NFL', '/NDL', '/NJH', '/NJS', '/NP')
    if ($skipDirs) {
        $options += '/XD'
        foreach ($dir in $skipDirs) {
            $options += @("$from\$dir", "$to\$dir")
        }
    }
    if ($skipFiles) {
        $options += @('/XF') + $skipFiles
    }
    & robocopy.exe $from $to @options | Out-Host
    if ($LASTEXITCODE -ge 8) {   # da 0 a 7 vuol dire riuscito
        throw "Copia dei file non riuscita (robocopy, codice $LASTEXITCODE): alcuni file erano bloccati o non scrivibili."
    }
}

# Esegue un comando di server\cli.js con il Node.js indicato e restituisce le righe che ha scritto
# (anche quelle di errore). Non ferma mai lo script: com'è andata lo dice $LASTEXITCODE (0 = riuscito).
# Il programma parte con l'input vuoto, così non resta mai in attesa della tastiera.
function Invoke-NodeCli([string] $node, [string[]] $arguments) {
    $ErrorActionPreference = 'Continue'   # Windows PowerShell trasforma in errori le righe scritte su stderr
    try {
        $output = $null | & $node --disable-warning=ExperimentalWarning (Join-Path $AppRoot 'server\cli.js') @arguments 2>&1
        return @($output | ForEach-Object { "$_" })
    } catch {
        $global:LASTEXITCODE = 1
        return @()
    }
}
