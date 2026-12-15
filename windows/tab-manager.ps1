<#
|--------------------------------------------------------------------------
| Tab Manager – avvio come finestra dedicata (lo lancia il collegamento sul desktop)
|--------------------------------------------------------------------------
| 1. Avvia di nascosto il server dell'app (Node.js, server\server.js) sulla porta 8765, se non è già
|    acceso (la porta è diversa dalla 8000 di "npm run dev", così sviluppo e app non si scontrano).
| 2. Apre l'app in una finestra di Microsoft Edge in "modalità app": niente barra degli indirizzi,
|    schede o menu; titolo e icona sono quelli di Tab Manager. Edge usa un profilo tutto suo
|    (cartella %LOCALAPPDATA%\TabManager\Edge), separato dal browser di tutti i giorni.
| 3. Quando la finestra viene chiusa, spegne il server.
| La ricerca degli aggiornamenti non rallenta l'avvio: la fa la pagina, in background, dopo l'apertura
| della finestra (pulsante "Aggiornamento disponibile"). Se l'utente sceglie di installare un aggiornamento, il server scrive il tag in
| storage\app\private\update-request.txt: questo script, che resta acceso finché la finestra è
| aperta, controlla quel file ogni due secondi; quando lo trova chiude la finestra, spegne il server
| e avvia l'aggiornamento (update.ps1), che alla fine riapre l'app.
|
| Node.js: quello installato sul computer (node.exe nel PATH, oppure nella sua cartella predefinita
| C:\Program Files\nodejs). È un programma firmato: Smart App Control non lo blocca.
|
| Un solo avvio alla volta: un "lucchetto" di Windows (mutex) fa sì che cliccare più volte il
| collegamento mentre l'app si sta avviando non apra altre finestre. Una sola finestra: se l'app è già
| aperta, il collegamento non ne apre un'altra ma porta davanti quella che c'è. Mentre si avvia compare subito
| una piccola finestra (splash.ps1) che dice cosa sta succedendo: "Tab Manager" con il
| passaggio in corso. Si chiude quando si apre l'app.
|
| Le pagine usano i file compilati con "npm run build" (cartella public\build): dopo ogni modifica
| al codice va rifatto "npm run build". Se invece "npm run dev" è acceso, usa quello.
| Gli errori compaiono in una finestra di messaggio (lo script gira senza console).
#>

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot   # cartella del progetto (questo file è in "windows")
$port = 8765
$url = "http://127.0.0.1:$port"
$edgeProfile = Join-Path $env:LOCALAPPDATA 'TabManager\Edge'
$updateRequest = Join-Path $root 'storage\app\private\update-request.txt'   # lo scrive server\update-checker.js
$serverLog = Join-Path $root 'storage\logs\tab-manager.log'                   # errori del server
$server = $null
$splash = $null
$locked = $false

# "Lucchetto" con nome: lo tiene chi sta avviando l'app (o aggiornandola, vedi update.ps1). Un secondo
# clic sul collegamento lo trova occupato e non fa niente. Si libera appena la finestra dell'app è
# aperta: da lì un altro clic apre un'altra finestra, come sempre.
$lock = New-Object System.Threading.Mutex($false, 'Local\TabManager-Avvio')

# Secondo lucchetto, per lo spegnimento: lo tiene lo script che ha acceso il server mentre lo spegne,
# dopo la chiusura della finestra. Un avvio che arriva in quel momento (app chiusa e riaperta subito)
# aspetta che il server sia spento e poi ne accende uno nuovo, invece di aprire la finestra su un
# server che sta per spegnersi ("127.0.0.1 ha rifiutato la connessione").
$stopLock = New-Object System.Threading.Mutex($false, 'Local\TabManager-Arresto')
$stopLocked = $false

Add-Type -AssemblyName PresentationFramework
. (Join-Path $PSScriptRoot 'splash.ps1')   # Start-Splash, Set-Splash, Stop-Splash

function Show-Error([string] $message) {
    [System.Windows.MessageBox]::Show($message, 'Tab Manager', 'OK', 'Error') | Out-Null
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

# La finestra di Edge dell'app, se mostra già una pagina di Tab Manager (il titolo inizia con
# "Tab-Manager", vedi App\Services\AppVersion); altrimenti [IntPtr]::Zero. Di solito la finestra è del
# processo appena avviato; se Edge l'ha passata a un altro processo con lo stesso profilo, si cercano
# anche quelli.
function Get-AppWindow($process) {
    $ids = @()
    if ($process -and -not $process.HasExited) {
        $ids += $process.Id
    }
    $ids += @(Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*$edgeProfile*" -and $_.CommandLine -notlike '*--type=*' } |
        ForEach-Object { $_.ProcessId })
    foreach ($id in ($ids | Select-Object -Unique)) {
        $window = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($window -and $window.MainWindowTitle -like 'Tab-Manager*') {
            return $window.MainWindowHandle
        }
    }
    return [IntPtr]::Zero
}

# Funzioni di Windows per portare in primo piano la finestra dell'app (vedi Show-AppWindow).
# Add-Type compila un po' di C#: si chiama mentre Edge carica la pagina, così non si aspetta.
function Initialize-WindowApi {
    if ('TabManager.Window' -as [type]) {
        return $true
    }
    try {
        Add-Type -Namespace TabManager -Name Window -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);
[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
'@
        return $true
    } catch {
        return $false
    }
}

# Porta la finestra dell'app davanti alle altre e le dà il focus. Windows non lascia passare in primo
# piano la finestra di un programma avviato da uno script senza finestra (Edge resterebbe sotto le
# altre): si chiama mentre la finestrella, che è di questo script, è ancora aperta.
# 1. se è ridotta a icona la ripristina;
# 2. la mette sopra tutte (HWND_TOPMOST) e subito dopo la toglie da "sempre in primo piano"
#    (HWND_NOTOPMOST): resta davanti alle altre, ma si comporta come una finestra normale;
# 3. le dà il focus (SetForegroundWindow). Se Windows lo rifiuta, si simula la pressione del tasto
#    Alt, che sblocca il cambio di finestra, e si riprova.
# Se qualcosa non riesce, l'app si apre lo stesso.
function Show-AppWindow([IntPtr] $handle) {
    if ($handle -eq [IntPtr]::Zero -or -not (Initialize-WindowApi)) {
        return
    }
    try {
        if ([TabManager.Window]::IsIconic($handle)) {
            [void] [TabManager.Window]::ShowWindow($handle, 9)   # SW_RESTORE
        }
        $flags = 0x0001 -bor 0x0002 -bor 0x0040                  # SWP_NOSIZE | SWP_NOMOVE | SWP_SHOWWINDOW
        [void] [TabManager.Window]::SetWindowPos($handle, [IntPtr](-1), 0, 0, 0, 0, $flags)   # HWND_TOPMOST
        [void] [TabManager.Window]::SetWindowPos($handle, [IntPtr](-2), 0, 0, 0, 0, $flags)   # HWND_NOTOPMOST
        [void] [TabManager.Window]::SetForegroundWindow($handle)
        if ([TabManager.Window]::GetForegroundWindow() -ne $handle) {
            [TabManager.Window]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)   # Alt premuto…
            [TabManager.Window]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)   # …e rilasciato
            [void] [TabManager.Window]::SetForegroundWindow($handle)
        }
    } catch {
    }
}

# Vero se è ancora aperta almeno una finestra/processo di Edge con il profilo di Tab Manager.
function Test-Window {
    $processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" -ErrorAction SilentlyContinue
    return [bool]($processes | Where-Object { $_.CommandLine -like "*$edgeProfile*" })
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

# Prende il lucchetto senza aspettare: vero se ci si riesce. Se chi lo teneva si è chiuso senza
# liberarlo, Windows lo segnala con un'eccezione ma il lucchetto passa comunque a noi.
function Enter-Lock {
    try {
        $script:locked = $lock.WaitOne(0)
    } catch [System.Threading.AbandonedMutexException] {
        $script:locked = $true
    }

    return $script:locked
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

# Per spegnere il server dopo la chiusura della finestra: prende il lucchetto dello spegnimento e
# quello dell'avvio, senza aspettare. Se un avvio è in corso (lucchetto dell'avvio occupato) non si
# spegne niente: il nuovo avvio sta per usare questo server e aprire un'altra finestra.
function Enter-StopLock {
    try {
        $script:stopLocked = $stopLock.WaitOne(0)
    } catch [System.Threading.AbandonedMutexException] {
        $script:stopLocked = $true
    }
    if (-not $script:stopLocked) {
        return $false
    }
    if (Enter-Lock) {
        return $true
    }
    Exit-StopLock
    return $false
}

function Exit-StopLock {
    Exit-Lock
    if ($script:stopLocked) {
        try {
            $stopLock.ReleaseMutex()
        } catch {
        }
        $script:stopLocked = $false
    }
}

# All'inizio di un avvio: se un altro script sta spegnendo il server (app appena chiusa), aspetta che
# abbia finito (al massimo 15 secondi), poi prosegue normalmente.
function Wait-Stop {
    try {
        if ($stopLock.WaitOne(15000)) {
            $stopLock.ReleaseMutex()
        }
    } catch [System.Threading.AbandonedMutexException] {
        try {
            $stopLock.ReleaseMutex()
        } catch {
        }
    } catch {
    }
}

# Tag dell'aggiornamento chiesto dall'app (menu Opzioni → "Cerca aggiornamenti" → Sì), oppure null.
# Il file si cancella appena letto. Il tag deve essere fatto solo di numeri e punti (es. "v1.0.5"),
# perché finisce nella riga di comando di update.ps1; sul computer di sviluppo non vale mai.
function Get-UpdateRequest {
    if (-not (Test-Path $updateRequest)) {
        return $null
    }
    $tag = (Get-Content $updateRequest -Raw -ErrorAction SilentlyContinue)
    Remove-Item $updateRequest -Force -ErrorAction SilentlyContinue
    $tag = if ($tag) { $tag.Trim() } else { '' }
    if ($tag -notmatch '^v?\d+(\.\d+)*$' -or (Test-Path (Join-Path $root '.git'))) {
        return $null
    }
    return $tag
}

# Chiude le finestre dell'app (Edge con il profilo di Tab Manager): prima chiedendo a Edge di
# chiudersi, come con la X; dopo 5 secondi chiude per forza quello che resta.
function Close-Window {
    $ids = @(Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*$edgeProfile*" } | ForEach-Object { $_.ProcessId })
    foreach ($id in $ids) {
        $process = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($process -and $process.MainWindowHandle -ne [IntPtr]::Zero) {
            [void] $process.CloseMainWindow()
        }
    }
    for ($i = 0; $i -lt 10 -and (Test-Window); $i++) {
        Start-Sleep -Milliseconds 500
    }
    foreach ($id in $ids) {
        Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
    }
}

function Stop-Server {
    if (-not $server) {
        return
    }
    Stop-Process -Id $server.Id -ErrorAction SilentlyContinue
}

# Se l'app è appena stata chiusa e il server si sta spegnendo, prima si aspetta che sia spento.
Wait-Stop

# Un solo avvio alla volta: se il lucchetto è già preso (l'app si sta avviando o aggiornando),
# questo clic non fa niente.
if (-not (Enter-Lock)) {
    exit 0
}

try {
    # Se l'app non è già aperta, la finestrella "Tab Manager" compare subito. Il risultato serve anche
    # più sotto, per sapere se accendere il server: un altro avvio non può accenderlo nel frattempo,
    # perché questo script tiene il lucchetto.
    $running = Test-Port '127.0.0.1' $port

    # L'app è già aperta: niente seconda finestra. Si porta davanti quella che c'è (ripristinandola se è
    # ridotta a icona) e lo script finisce. Se non si trova (per esempio si sta chiudendo proprio ora),
    # si prosegue e se ne apre una nuova, come al primo avvio con il server già acceso.
    if ($running) {
        $appWindow = Get-AppWindow $null
        if ($appWindow -ne [IntPtr]::Zero) {
            Show-AppWindow $appWindow
            Exit-Lock
            exit 0
        }
    }

    if (-not $running) {
        $splash = Start-Splash 'Tab Manager'
    }

    $node = Get-Node
    if (-not $node) {
        throw "Node.js non trovato.`nRilancia ""Installa Tab Manager.cmd"", che lo installa."
    }

    $edge = @(
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $edge) {
        throw 'Microsoft Edge non trovato.'
    }

    # "public\hot" lo crea "npm run dev" e lo toglie quando si chiude. Se è rimasto da una sessione
    # chiusa male (server di Vite spento), le pagine resterebbero senza stile: lo si toglie.
    $hot = Join-Path $root 'public\hot'
    if (Test-Path $hot) {
        $vite = [Uri]((Get-Content $hot -Raw).Trim())
        if (-not (Test-Port $vite.DnsSafeHost $vite.Port)) {
            Remove-Item $hot
        }
    }
    if (-not (Test-Path $hot) -and -not (Test-Path (Join-Path $root 'public\build\manifest.json'))) {
        throw "Mancano i file dell'interfaccia.`nApri il terminale nella cartella del progetto ed esegui:`nnpm run build"
    }

    # Server dell'app (Node.js), di nascosto, dalla cartella dell'app. --disable-warning nasconde
    # l'avviso di Node sul modulo SQLite ancora "sperimentale" (funziona, ma Node lo segnala).
    if (-not $running) {
        Set-Splash 'Tab Manager' 'Avvio del server'
        # Una richiesta di aggiornamento rimasta da una chiusura non regolare non vale più.
        Remove-Item $updateRequest -Force -ErrorAction SilentlyContinue
        $server = Start-Process -FilePath $node -WindowStyle Hidden -PassThru -WorkingDirectory $root `
            -ArgumentList @('--disable-warning=ExperimentalWarning', 'server\server.js', '--port', "$port")

        # Di solito il server risponde in meno di un secondo; si aspetta al massimo 30 secondi (per
        # esempio la prima volta dopo l'accensione del PC, mentre l'antivirus controlla i file).
        # Se il server si chiude da solo (porta occupata, errore), si smette subito di aspettare.
        $wait = [System.Diagnostics.Stopwatch]::StartNew()
        while (-not ($ready = Test-Port '127.0.0.1' $port) -and -not $server.HasExited -and $wait.Elapsed.TotalSeconds -lt 30) {
            Start-Sleep -Milliseconds 100
        }
        if (-not $ready) {
            throw "Il server dell'app non si è avviato (porta $port).`nI dettagli dell'errore sono nel file:`n$serverLog"
        }
    }

    # Finestra di 1280 × 900 al centro dello schermo principale. L'area di lavoro (lo schermo senza la
    # barra delle applicazioni) è in unità "logiche", come le misure di Edge, così il centro è giusto
    # anche con lo schermo ingrandito (es. 125%). Se lo schermo è più piccolo, la finestra lo riempie.
    Set-Splash 'Tab Manager' 'Apertura della finestra'
    $area = [System.Windows.SystemParameters]::WorkArea
    $width = [int][Math]::Min(1280, $area.Width)
    $height = [int][Math]::Min(900, $area.Height)
    $left = [int]($area.Left + ($area.Width - $width) / 2)
    $top = [int]($area.Top + ($area.Height - $height) / 2)

    $edgeProcess = Start-Process -FilePath $edge -PassThru -ArgumentList @(
        "--app=$url",
        "--user-data-dir=`"$edgeProfile`"",
        "--window-size=$width,$height",
        "--window-position=$left,$top",
        '--no-first-run',
        '--no-default-browser-check',
        '--hide-crash-restore-bubble',   # niente "Ripristina pagine" dopo la chiusura per l'aggiornamento
        # Il profilo dell'app non entra nell'account Microsoft di Windows (msImplicitSignin: niente
        # avviso "È in corso la sincronizzazione..." al primo avvio, né preferiti, password o
        # estensioni dell'utente nella finestra dell'app) e, chiudendo la finestra, Edge non riparte
        # in background con il profilo di tutti i giorni (msEdgeStartupBoost). Sono nomi interni di
        # Edge, non documentati: Edge legge un solo --disable-features, quindi stanno insieme.
        # --disable-sync spegne la sincronizzazione anche nei profili già collegati a un account.
        '--disable-features=msImplicitSignin,msEdgeStartupBoost',
        '--disable-sync'
    )

    # La finestrella resta finché la prima pagina non è caricata, cioè finché la finestra di Edge
    # dell'app non ha il titolo della pagina ("Tab-Manager …"; al massimo 20 secondi), più un attimo
    # perché Edge la disegni. Si guardano solo i processi di Edge con il profilo dell'app, così una
    # scheda con lo stesso titolo nel browser di tutti i giorni (sviluppo) non conta. Poi, con la
    # finestrella ancora aperta, la finestra dell'app passa in primo piano (Show-AppWindow).
    # Poi l'avvio è finito: si libera il lucchetto (un altro clic aprirà un'altra finestra).
    if (-not $running) {
        [void] (Initialize-WindowApi)
        $appWindow = [IntPtr]::Zero
        $wait = [System.Diagnostics.Stopwatch]::StartNew()
        while ($wait.Elapsed.TotalSeconds -lt 20 -and ($appWindow = Get-AppWindow $edgeProcess) -eq [IntPtr]::Zero) {
            Start-Sleep -Milliseconds 150
        }
        Start-Sleep -Milliseconds 300
        Show-AppWindow $appWindow
    }
    Stop-Splash
    Exit-Lock

    # Se il server l'ha acceso questo script, lo spegne quando la finestra viene chiusa.
    # (Se era già acceso, c'è già un'altra finestra aperta: ci pensa lo script che l'ha aperta.)
    # Intanto controlla se dall'app è stato chiesto un aggiornamento (menu Opzioni → "Cerca
    # aggiornamenti" → Sì): in quel caso chiude la finestra, spegne il server e avvia update.ps1.
    if ($server) {
        $updateTag = $null
        for ($i = 0; $i -lt 5 -and -not $updateTag; $i++) {
            Start-Sleep -Seconds 1
            $updateTag = Get-UpdateRequest
        }
        # Finestra chiusa: il server si spegne solo tenendo i due lucchetti (vedi Enter-StopLock), e solo
        # se ricontrollando la finestra è ancora chiusa. Se nel frattempo l'app è stata riaperta, la
        # nuova finestra usa questo server e lo script continua a controllarla.
        while (-not $updateTag) {
            if (-not (Test-Window) -and (Enter-StopLock)) {
                if (-not (Test-Window)) {
                    break
                }
                Exit-StopLock
            }
            Start-Sleep -Seconds 2
            $updateTag = Get-UpdateRequest
        }

        if ($updateTag) {
            # La finestrella compare subito e resta finché compare quella di update.ps1 (stesso posto,
            # stesso messaggio). update.ps1 gira senza finestra del terminale (conhost.exe --headless,
            # come il collegamento avvia questo script) e prende il lucchetto per tutto l'aggiornamento.
            $splash = Start-Splash 'Aggiornamento di Tab Manager in corso' "Versione $($updateTag.TrimStart('vV'))"
            Close-Window
            Stop-Server
            Start-Process -FilePath (Join-Path $env:WINDIR 'System32\conhost.exe') -ArgumentList `
                "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $PSScriptRoot 'update.ps1')`" -Tag `"$updateTag`""
            Start-Sleep -Seconds 3
            Stop-Splash
        } else {
            # Si liberano i lucchetti solo quando la porta è chiusa (al massimo 5 secondi): un avvio in
            # attesa trova la porta libera e accende un server nuovo.
            Stop-Server
            $wait = [System.Diagnostics.Stopwatch]::StartNew()
            while ((Test-Port '127.0.0.1' $port) -and $wait.Elapsed.TotalSeconds -lt 5) {
                Start-Sleep -Milliseconds 100
            }
            Exit-StopLock
        }
    }
} catch {
    Stop-Splash
    Stop-Server
    Show-Error $_.Exception.Message
} finally {
    Exit-StopLock
}
