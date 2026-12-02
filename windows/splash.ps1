<#
|--------------------------------------------------------------------------
| Tab Manager – finestrella di avanzamento (la usano tab-manager.ps1 e update.ps1)
|--------------------------------------------------------------------------
| Una piccola finestra scura, sempre in primo piano al centro dello schermo, con un messaggio
| principale (es. "Avvio di Tab Manager…" o "Aggiornamento di Tab Manager in corso…"), sotto un
| messaggio più piccolo con il passaggio in corso e una barra di avanzamento arancione.
| Si usa con dot-sourcing (. "$PSScriptRoot\splash.ps1"):
|   $splash = Start-Splash 'Messaggio' 'Dettaglio'   # la mostra (null se non si riesce)
|   Set-Splash 'Messaggio' 'Dettaglio'                # cambia i messaggi
|   Stop-Splash                                       # la chiude
| La finestra gira in un thread a parte (runspace STA, come vogliono le finestre WPF), così resta
| viva mentre lo script aspetta. Lo script le parla attraverso una tabella condivisa ($state): un
| timer della finestra, ogni 200 ms, ricopia i messaggi e controlla il segnale Close. Si chiude da
| sola dopo $minutes minuti, per sicurezza, e comunque quando lo script finisce.
#>

Add-Type -AssemblyName PresentationFramework

function Start-Splash([string] $text, [string] $detail = '', [int] $minutes = 2) {
    try {
        $state = [hashtable]::Synchronized(@{
            Close   = $false
            Text    = $text
            Detail  = $detail
            Minutes = $minutes
            Icon    = Join-Path $PSScriptRoot 'tab-manager.ico'
        })
        $runspace = [runspacefactory]::CreateRunspace()
        $runspace.ApartmentState = 'STA'   # le finestre WPF lo richiedono
        $runspace.Open()
        $runspace.SessionStateProxy.SetVariable('state', $state)

        $shell = [powershell]::Create()
        $shell.Runspace = $runspace
        [void] $shell.AddScript({
            Add-Type -AssemblyName PresentationFramework
            [xml] $xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        Title="Tab Manager" Width="440" Height="150" WindowStyle="None" ResizeMode="NoResize"
        WindowStartupLocation="CenterScreen" Topmost="True" AllowsTransparency="True" Background="Transparent">
    <Border Background="#111827" BorderBrush="#374151" BorderThickness="1" CornerRadius="10" Padding="28,22">
        <StackPanel VerticalAlignment="Center">
            <TextBlock Name="Message" Foreground="White" FontFamily="Segoe UI" FontSize="18"
                       HorizontalAlignment="Center" TextAlignment="Center" TextWrapping="Wrap"/>
            <TextBlock Name="Detail" Foreground="#9CA3AF" FontFamily="Segoe UI" FontSize="13" Margin="0,6,0,0"
                       HorizontalAlignment="Center" TextAlignment="Center" TextWrapping="Wrap"/>
            <ProgressBar IsIndeterminate="True" Height="4" Margin="0,16,0,0" Foreground="#F59E0B" Background="#374151" BorderThickness="0"/>
        </StackPanel>
    </Border>
</Window>
'@
            # Tutto ciò che serve al timer sta in $state (variabile condivisa), non in variabili locali.
            $state.Window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
            $state.MessageBlock = $state.Window.FindName('Message')
            $state.DetailBlock = $state.Window.FindName('Detail')
            $state.Started = Get-Date
            # L'icona si legge tutta in memoria: caricata dal percorso, WPF terrebbe aperto il file finché
            # lo script è in esecuzione, e update.ps1 non potrebbe sostituire tab-manager.ico.
            try {
                $stream = New-Object System.IO.MemoryStream(, [System.IO.File]::ReadAllBytes($state.Icon))
                $state.Window.Icon = [System.Windows.Media.Imaging.BitmapFrame]::Create(
                    $stream, [System.Windows.Media.Imaging.BitmapCreateOptions]::None,
                    [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
            } catch {
            }

            # Ricopia i messaggi nella finestra (il dettaglio sparisce se è vuoto).
            $state.Refresh = {
                $state.MessageBlock.Text = $state.Text
                $state.DetailBlock.Text = $state.Detail
                $state.DetailBlock.Visibility = if ($state.Detail) { 'Visible' } else { 'Collapsed' }
            }
            & $state.Refresh

            $state.Timer = New-Object System.Windows.Threading.DispatcherTimer
            $state.Timer.Interval = [TimeSpan]::FromMilliseconds(200)
            $state.Timer.Add_Tick({
                if ($state.Close -or ((Get-Date) - $state.Started).TotalMinutes -ge $state.Minutes) {
                    $state.Timer.Stop()
                    $state.Window.Close()
                    return
                }
                & $state.Refresh
            })
            $state.Timer.Start()
            [void] $state.Window.ShowDialog()
        })
        [void] $shell.BeginInvoke()

        return $state
    } catch {
        return $null   # senza finestrella lo script va avanti lo stesso
    }
}

function Set-Splash([string] $text, [string] $detail = '') {
    if ($script:splash) {
        $script:splash.Text = $text
        $script:splash.Detail = $detail
    }
}

function Stop-Splash {
    if ($script:splash) {
        $script:splash.Close = $true
        $script:splash = $null
    }
}
