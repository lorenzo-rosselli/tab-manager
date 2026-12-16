<#
| Test delle funzioni comuni degli script di Windows (windows\common.ps1), con Pester (5 o successivo).
| Specifiche: docs/02-installazione-e-aggiornamenti.md, §6 "Parti comuni degli script".
| Si lanciano dalla cartella principale del progetto: Invoke-Pester tests\windows (vedi tests\README.md).
| Le cartelle e i file di prova stanno in TestDrive: (una cartella temporanea di Pester, cancellata alla
| fine). Nessun test avvia l'app, Edge o il server, né tocca l'archivio dei brani.
#>

BeforeAll {
    $projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
    . (Join-Path $projectRoot 'windows\common.ps1')
}

Describe '02 §6 Costanti comuni' {
    It '02 §6 cartella dell''app, porta 8765, profilo di Edge e lucchetto di avvio' {
        $AppRoot | Should -Be $projectRoot
        $AppPort | Should -Be 8765
        $EdgeProfile | Should -Be (Join-Path $env:LOCALAPPDATA 'TabManager\Edge')
        $StartLockName | Should -Be 'Local\TabManager-Avvio'
        $UpdateRequestFile | Should -Be (Join-Path $projectRoot 'storage\app\private\update-request.txt')
    }
}

Describe '02 §6 Test-ReleaseTag: forma ammessa per il tag di una Release' {
    It '02 §6 "<Tag>" è ammesso' -ForEach @(
        @{ Tag = 'v1.0.5' }, @{ Tag = '1.2' }, @{ Tag = 'v10' }, @{ Tag = 'v1.10.0.3' }
    ) {
        Test-ReleaseTag $Tag | Should -BeTrue
    }
    It '02 §6 "<Tag>" non è ammesso' -ForEach @(
        @{ Tag = '' }, @{ Tag = 'latest' }, @{ Tag = 'v1.2-beta' }, @{ Tag = 'v1.2 ; calc' }, @{ Tag = 'V1.2' },
        @{ Tag = 'v1..2' }, @{ Tag = 'v1.2.' }
    ) {
        Test-ReleaseTag $Tag | Should -BeFalse
    }
}

Describe '02 §6 Test-Port: c''è qualcosa in ascolto sulla porta?' {
    It '02 §6 vero con un server in ascolto, falso a porta chiusa, sempre in poco tempo' {
        $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
        $listener.Start()
        $port = $listener.LocalEndpoint.Port
        try {
            Test-Port '127.0.0.1' $port | Should -BeTrue
        } finally {
            $listener.Stop()
        }
        $time = Measure-Command { $open = Test-Port '127.0.0.1' $port }
        $open | Should -BeFalse
        $time.TotalMilliseconds | Should -BeLessThan 1500
    }
}

Describe '02 §4 Get-UpdateRequest: richiesta di aggiornamento lasciata dal server' {
    BeforeEach {
        $AppRoot = Join-Path $TestDrive "app-$([guid]::NewGuid())"
        New-Item -ItemType Directory -Force -Path (Join-Path $AppRoot 'storage\app\private') | Out-Null
        $UpdateRequestFile = Join-Path $AppRoot 'storage\app\private\update-request.txt'
    }

    It '02 §4 senza file: nessuna richiesta' {
        Get-UpdateRequest | Should -BeNullOrEmpty
    }
    It '02 §4 con un tag valido lo restituisce (senza spazi) e cancella il file' {
        Set-Content -Path $UpdateRequestFile -Value " v1.2.0`r`n" -NoNewline
        Get-UpdateRequest | Should -Be 'v1.2.0'
        $UpdateRequestFile | Should -Not -Exist
    }
    It '02 §4 un tag non valido non vale, e il file si cancella lo stesso' {
        Set-Content -Path $UpdateRequestFile -Value 'v1.2 & calc' -NoNewline
        Get-UpdateRequest | Should -BeNullOrEmpty
        $UpdateRequestFile | Should -Not -Exist
    }
    It '02 §4 sul computer di sviluppo (cartella con .git) la richiesta non vale mai' {
        New-Item -ItemType Directory -Path (Join-Path $AppRoot '.git') | Out-Null
        Set-Content -Path $UpdateRequestFile -Value 'v1.2.0' -NoNewline
        Get-UpdateRequest | Should -BeNullOrEmpty
        $UpdateRequestFile | Should -Not -Exist
    }
}

Describe '02 §4 Invoke-Mirror: copia a specchio dell''aggiornamento' {
    BeforeEach {
        $from = Join-Path $TestDrive "nuova-$([guid]::NewGuid())"
        $to = Join-Path $TestDrive "app-$([guid]::NewGuid())"
        New-Item -ItemType Directory -Force -Path "$from\server", "$from\node_modules", "$to\server", "$to\node_modules", "$to\vecchia" | Out-Null
        Set-Content "$from\server\server.js" 'nuovo'
        Set-Content "$from\node_modules\x.js" 'dalla nuova versione'
        Set-Content "$from\.env" 'DB_DATABASE=nuovo'
        Set-Content "$to\server\server.js" 'vecchio'
        Set-Content "$to\server\tolto.js" 'non c''è più'
        Set-Content "$to\vecchia\file.txt" 'cartella tolta'
        Set-Content "$to\node_modules\y.js" 'di questo computer'
        Set-Content "$to\.env" 'DB_DATABASE=mio'
    }

    It '02 §4 i file nuovi prendono il posto dei vecchi; file e cartelle che la nuova versione non ha più si tolgono' {
        Invoke-Mirror $from $to @('node_modules') @('.env')
        Get-Content "$to\server\server.js" | Should -Be 'nuovo'
        "$to\server\tolto.js" | Should -Not -Exist
        "$to\vecchia" | Should -Not -Exist
    }
    It '02 §4 le cartelle e i file esclusi restano quelli di questo computer (né copiati né cancellati)' {
        Invoke-Mirror $from $to @('node_modules') @('.env')
        "$to\node_modules\y.js" | Should -Exist
        "$to\node_modules\x.js" | Should -Not -Exist
        Get-Content "$to\.env" | Should -Be 'DB_DATABASE=mio'
    }
    It '02 §4 se la copia non riesce (codice di robocopy 8 o più) si ferma con un errore' {
        { Invoke-Mirror (Join-Path $TestDrive 'non-esiste') $to } | Should -Throw '*robocopy*'
    }
}

Describe '02 §6 Programmi e processi' {
    It '02 §6 Get-Node restituisce il percorso di un node.exe che esiste, oppure niente' {
        $node = Get-Node
        if ($node) {
            $node | Should -Exist
            Split-Path -Leaf $node | Should -Be 'node.exe'
        }
    }
    It '02 §6 Find-Edge restituisce il percorso di msedge.exe, oppure niente' {
        $edge = Find-Edge
        if ($edge) {
            $edge | Should -Exist
            Split-Path -Leaf $edge | Should -Be 'msedge.exe'
        }
    }
    It '02 §6 Get-AppEdgeProcess guarda solo i processi di Edge con il profilo dell''app' {
        $EdgeProfile = Join-Path $TestDrive "profilo-che-nessuno-usa-$([guid]::NewGuid())"
        @(Get-AppEdgeProcess).Count | Should -Be 0
    }
}

Describe '02 §6 Invoke-NodeCli: comandi di server\cli.js' {
    BeforeAll {
        $node = Get-Node
    }
    It '02 §6 restituisce quello che il comando scrive; $LASTEXITCODE 0 se è riuscito' {
        if (-not $node) { Set-ItResult -Skipped -Because 'Node.js non trovato'; return }
        $env:DB_DATABASE = Join-Path $TestDrive 'archivio di prova.sqlite'
        try {
            $output = Invoke-NodeCli $node @('database-path')
            $LASTEXITCODE | Should -Be 0
            $output | Select-Object -Last 1 | Should -Be $env:DB_DATABASE
        } finally {
            Remove-Item Env:\DB_DATABASE
        }
    }
    It '02 §6 un comando che non riesce non ferma lo script: $LASTEXITCODE diverso da 0' {
        if (-not $node) { Set-ItResult -Skipped -Because 'Node.js non trovato'; return }
        $ErrorActionPreference = 'Stop'
        { Invoke-NodeCli $node @('sconosciuto') } | Should -Not -Throw
        Invoke-NodeCli $node @('sconosciuto') | Out-Null
        $LASTEXITCODE | Should -Be 1
    }
}
