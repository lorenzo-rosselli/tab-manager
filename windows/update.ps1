<#
|--------------------------------------------------------------------------
| Tab Manager – aggiornamento (lo avvia tab-manager.ps1)
|--------------------------------------------------------------------------
| Nell'app, menu Opzioni → "Cerca aggiornamenti": se su GitHub c'è una Release diversa da quella
| installata (scritta in windows\version.txt) e l'utente sceglie "Sì", tab-manager.ps1 chiude la
| finestra dell'app, spegne il server e avvia questo script con il tag della Release, che:
|  1. scarica lo ZIP della Release da GitHub e lo estrae in una cartella temporanea;
|  2. copia la versione attuale dell'app in %LOCALAPPDATA%\TabManager\versione-precedente
|     (senza node_modules), per rimetterla a posto se l'aggiornamento non riesce;
|  3. mette i file nuovi al posto di quelli vecchi (robocopy /MIR: toglie anche i file che nella
|     nuova versione non ci sono più). Non tocca ciò che è solo di questo computer: .env,
|     node_modules, public\build, storage, il collegamento e version.txt.
|     L'archivio dei brani è in Documenti, fuori dalla cartella dell'app: non viene mai toccato;
|  4. esegue setup.ps1 della nuova versione (librerie, interfaccia, copia di sicurezza
|     dell'archivio e migrazioni), scrive la nuova versione in version.txt, fa salvare le note della
|     Release in storage\app\private\update-notes.json (node server\cli.js save-update-notes; l'app le
|     mostra una volta in una finestra) e apre l'app.
| Gira senza finestra del terminale (tab-manager.ps1 lo avvia con conhost.exe --headless, come il
| collegamento avvia l'app): si vede solo la finestrella "Aggiornamento di Tab Manager in corso"
| (splash.ps1) con il passaggio in corso. Tutti i messaggi, anche quelli di setup.ps1, finiscono in
| %LOCALAPPDATA%\TabManager\aggiornamento.log (riscritto a ogni aggiornamento); se l'aggiornamento
| non riesce, una finestra di messaggio mostra l'errore e dice dov'è il file.
| Se qualcosa va storto rimette la versione precedente e apre quella: al prossimo avvio riprova.
| Sul computer di sviluppo (cartella con .git) l'aggiornamento non parte mai: lì si usa git.
#>

param(
    [Parameter(Mandatory = $true)] [string] $Tag
)

$ErrorActionPreference = 'Stop'

$ProgressPreference = 'SilentlyContinue'   # la barra di Invoke-WebRequest rallenterebbe molto il download

# Costanti e funzioni comuni agli script ($AppRoot, $AppDataDir, $StartLockName, Invoke-Mirror,
# Invoke-NodeCli, Write-Step...): vedi common.ps1.
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot 'splash.ps1')   # Start-Splash, Set-Splash, Stop-Splash

# Il tag finisce nell'indirizzo dello ZIP e in version.txt: solo numeri e punti (es. "v1.1.0").
if (-not (Test-ReleaseTag $Tag)) {
    exit 1
}

$repo = 'lorenzo-rosselli/tab-manager'
$root = $AppRoot                                         # cartella dell'app
$versionFile = Join-Path $PSScriptRoot 'version.txt'
$work = Join-Path $env:TEMP 'TabManager-update'
$previous = Join-Path $AppDataDir 'versione-precedente'
$log = Join-Path $AppDataDir 'aggiornamento.log'
$splash = $null
$version = $Tag.TrimStart('v')

# Messaggio della finestrella: sempre "Aggiornamento in corso", sotto la versione e il passaggio.
function Show-Progress([string] $step) {
    Set-Splash 'Aggiornamento di Tab Manager in corso' "Versione $version – $step"
}

# Registro dell'aggiornamento: tutto ciò che lo script scrive (Write-Host) finisce nel file, perché
# non c'è nessuna finestra del terminale in cui leggerlo. Se non si riesce, si va avanti lo stesso.
try {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $log) | Out-Null
    Start-Transcript -Path $log -Force | Out-Null
} catch {
}

# Apre l'app come il collegamento.
function Start-App {
    $script = Join-Path $root 'windows\tab-manager.ps1'
    Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\conhost.exe') `
        -ArgumentList "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$script`""
}

# Lucchetto di avvio (lo stesso di tab-manager.ps1): mentre l'aggiornamento è in corso, cliccare il
# collegamento non fa niente. tab-manager.ps1 lo libera subito dopo aver aperto questa finestra.
$lock = New-Object System.Threading.Mutex($false, $StartLockName)
try {
    $locked = $lock.WaitOne(15000)
} catch [System.Threading.AbandonedMutexException] {
    $locked = $true   # chi lo teneva si è chiuso senza liberarlo: ora è nostro
}
if (-not $locked) {
    exit 0   # c'è già un altro aggiornamento in corso
}

function Exit-Lock {
    if ($script:locked) {
        try {
            $lock.ReleaseMutex()
        } catch {
        }
        $script:locked = $false
    }
}

$localDirs = @('.git', 'node_modules', 'storage', 'public\build')
$localFiles = @('.env', 'Tab Manager.lnk', 'hot', 'version.txt', 'database.sqlite*')
$saved = $false

try {
    # Fino a 30 minuti: con una connessione lenta scaricare le librerie richiede tempo.
    $splash = Start-Splash 'Aggiornamento di Tab Manager in corso' "Versione $version" 30

    Write-Host "Aggiornamento di Tab Manager alla versione $Tag" -ForegroundColor White
    Write-Host 'Ci vuole qualche minuto: alla fine Tab Manager si apre da solo.'
    Write-Host 'I brani non vengono toccati.'

    # 1. Download ed estrazione
    Write-Step 'Scarico la nuova versione da GitHub...'
    Show-Progress 'download della nuova versione'
    if (Test-Path $work) {
        Remove-Item $work -Recurse -Force
    }
    New-Item -ItemType Directory -Path $work | Out-Null
    $zip = Join-Path $work 'tab-manager.zip'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri "https://github.com/$repo/archive/refs/tags/$Tag.zip" -OutFile $zip `
        -UseBasicParsing -Headers @{ 'User-Agent' = 'TabManager' }
    Expand-Archive -Path $zip -DestinationPath (Join-Path $work 'files')
    # Lo ZIP di GitHub contiene una sola cartella, per esempio "tab-manager-1.1".
    $source = Get-ChildItem (Join-Path $work 'files') -Directory | Select-Object -First 1 -ExpandProperty FullName
    if (-not $source -or -not (Test-Path (Join-Path $source 'package.json')) -or -not (Test-Path (Join-Path $source 'server\server.js'))) {
        throw 'Lo ZIP scaricato non contiene Tab Manager.'
    }

    # 2. Copia della versione attuale, per rimetterla a posto se qualcosa va storto
    Write-Step 'Metto da parte la versione attuale...'
    Show-Progress 'copia di sicurezza della versione attuale'
    Invoke-Mirror $root $previous @('node_modules')
    $saved = $true

    # 3. File nuovi al posto di quelli vecchi
    Write-Step 'Sostituisco i file...'
    Show-Progress 'sostituzione dei file'
    Invoke-Mirror $source $root $localDirs $localFiles

    # 4. Librerie, interfaccia e database, con lo setup.ps1 della nuova versione
    Show-Progress 'installazione della nuova versione (qualche minuto)'
    # I messaggi di setup.ps1 (e di npm) passano da Out-Host, così finiscono nel registro.
    # Con 2>&1 Windows PowerShell trasforma in errori le righe che i programmi scrivono su stderr
    # (npm ci scrive anche i messaggi normali): qui non devono fermare lo script, conta solo
    # il codice di uscita.
    & {
        $ErrorActionPreference = 'Continue'
        & (Join-Path $PSHOME 'powershell.exe') -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'windows\setup.ps1') -NoLaunch 2>&1 | Out-Host
    }
    if ($LASTEXITCODE -ne 0) {
        throw 'La preparazione della nuova versione non è riuscita.'
    }

    [System.IO.File]::WriteAllText($versionFile, $Tag)

    # 5. Note della Release (il testo scritto su GitHub), che l'app mostra una volta nella finestra
    #    "Tab-Manager aggiornato alla versione ...!": le scarica e le salva server\cli.js
    #    (save-update-notes, vedi server\update-checker.js). Se non si riesce a leggerle, la finestra
    #    compare lo stesso, con il solo titolo; se il comando non riesce, l'aggiornamento resta valido
    #    e la finestra non compare.
    $node = Get-Node
    if ($node) {
        Invoke-NodeCli $node @('save-update-notes', "--tag=$Tag") | Out-Host
    }
    Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue

    Write-Host ''
    Write-Host "Tab Manager è aggiornato alla versione $Tag. Lo apro..." -ForegroundColor Green
    Set-Splash 'Tab Manager aggiornato!' "Versione $version – apertura dell'app"
    Start-Sleep -Seconds 2
    Exit-Lock   # tab-manager.ps1 deve poterlo prendere
    Start-App
    # La finestrella resta finché compare quella di tab-manager.ps1 ("Tab Manager").
    Start-Sleep -Seconds 3
    Stop-Splash
    try { Stop-Transcript | Out-Null } catch { }
    exit 0
} catch {
    $message = $_.Exception.Message
    Write-Host ''
    Write-Host 'Aggiornamento non riuscito:' -ForegroundColor Red
    Write-Host $message -ForegroundColor Red

    # Si rimette la versione precedente con la finestrella ancora aperta, poi si spiega cosa è successo.
    $restored = 'Tab Manager resta alla versione precedente.'
    if ($saved) {
        Set-Splash 'Aggiornamento non riuscito' 'ripristino della versione precedente'
        try {
            Invoke-Mirror $previous $root @('node_modules')
            Write-Host 'Ho rimesso la versione precedente: Tab Manager funziona come prima.' -ForegroundColor Yellow
        } catch {
            Write-Host "Non sono riuscito a rimettere la versione precedente: è in $previous" -ForegroundColor Red
            $restored = "Errore nel ripristino della versione precedente.`n" +
                'Rilancia "Installa Tab Manager.cmd" oppure scarica di nuovo l''app da GitHub.'
        }
    }
    try { Stop-Transcript | Out-Null } catch { }
    Stop-Splash

    [System.Windows.MessageBox]::Show(
        "L'aggiornamento alla versione $version non è riuscito:`n$message`n`n$restored`n`n" +
        "I dettagli sono nel file:`n$log`n`nPremi OK per aprire Tab Manager.",
        'Tab Manager', 'OK', 'Warning') | Out-Null
    Exit-Lock   # tab-manager.ps1 deve poterlo prendere
    Start-App
    exit 1
}
