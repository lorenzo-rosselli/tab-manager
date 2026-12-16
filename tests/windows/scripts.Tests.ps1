<#
| Controlli su tutti gli script di Windows (cartella windows e file .cmd nella cartella principale), con Pester (5 o successivo).
| Specifiche: docs/01-panoramica.md, §4 (script .ps1 in UTF-8 con BOM e a capo CRLF), e
| docs/02-installazione-e-aggiornamenti.md, §6 "Parti comuni degli script" e §7 (a capo CRLF anche negli ZIP).
| Non esegue gli script: li legge e basta.
#>

BeforeDiscovery {
    $root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
    $scripts = @(Get-ChildItem (Join-Path $root 'windows') -Filter '*.ps1' | ForEach-Object { @{ Name = $_.Name; Path = $_.FullName } })
    $commands = @(Get-ChildItem $root -Filter '*.cmd' | ForEach-Object { @{ Name = $_.Name; Path = $_.FullName } })
    $users = @('tab-manager.ps1', 'update.ps1', 'setup.ps1', 'uninstall.ps1') |
        ForEach-Object { @{ Name = $_; Path = Join-Path $root "windows\$_" } }
}

Describe '01 §4 Script di Windows: sintassi e formato dei file' {
    It '01 §4 windows\<Name> si legge senza errori di sintassi' -ForEach $scripts {
        $tokens = $null
        $errors = $null
        [void] [System.Management.Automation.Language.Parser]::ParseFile($Path, [ref] $tokens, [ref] $errors)
        ($errors | ForEach-Object { "riga $($_.Extent.StartLineNumber): $($_.Message)" }) -join "`n" | Should -BeNullOrEmpty
    }
    It '01 §4 windows\<Name> è in UTF-8 con BOM' -ForEach $scripts {
        $bytes = [System.IO.File]::ReadAllBytes($Path)
        ($bytes[0], $bytes[1], $bytes[2]) -join ',' | Should -Be '239,187,191'
    }
    It '01 §4 windows\<Name> ha solo a capo CRLF' -ForEach $scripts {
        $text = [System.IO.File]::ReadAllText($Path)
        ([regex]::Matches($text, "(?<!`r)`n")).Count | Should -Be 0
    }
    It '02 §7 <Name> ha solo a capo CRLF' -ForEach $commands {
        $text = [System.IO.File]::ReadAllText($Path)
        ([regex]::Matches($text, "(?<!`r)`n")).Count | Should -Be 0
    }
}

Describe '02 §6 Parti comuni: gli script caricano common.ps1' {
    It '02 §6 windows\<Name> carica common.ps1 con il dot-sourcing' -ForEach $users {
        Get-Content $Path -Raw | Should -Match ([regex]::Escape(". (Join-Path `$PSScriptRoot 'common.ps1')"))
    }
}
