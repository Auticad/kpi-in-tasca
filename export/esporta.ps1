<#
  esporta.ps1 - esporta da retail-analytics gli aggregati negozio/giorno in un file TSV.

  Uso (dalla cartella C:\dev\kpi-in-tasca):
    powershell -ExecutionPolicy Bypass -File .\export\esporta.ps1

  Parametri facoltativi: -Giorni 90  -Container mysql_9  -Db retail_analytics  -Utente retail

  Prerequisiti: Docker Desktop avviato e container mysql_9 in funzione.
  La password si legge dalla variabile d'ambiente KPI_DB_PASSWORD, se impostata
  (export\imposta-password.ps1); altrimenti viene chiesta a video.
  Risultato: data\aggregati_negozio_giorno.tsv (ignorato da Git) e i totali di controllo a video.
  I dati sono sintetici e gli importi sono al netto di IVA.
#>
param(
    [int]$Giorni = 90,
    [string]$Container = "mysql_9",
    [string]$Db = "retail_analytics",
    [string]$Utente = "retail"
)

$ErrorActionPreference = "Stop"
$radice = Split-Path -Parent $PSScriptRoot
$cartellaDati = Join-Path $radice "data"
$uscita = Join-Path $cartellaDati "aggregati_negozio_giorno.tsv"
$sqlDati = Join-Path $PSScriptRoot "aggregati_negozio_giorno.sql"
$sqlControllo = Join-Path $PSScriptRoot "controllo_totali.sql"
$utf8 = New-Object System.Text.UTF8Encoding($false)

New-Item -ItemType Directory -Force -Path $cartellaDati | Out-Null

# 1) Il container deve essere in funzione
$stato = ""
try { $stato = (& docker inspect -f "{{.State.Running}}" $Container 2>$null) } catch { $stato = "" }
if ($stato -ne "true") {
    throw "Il container $Container non e' in funzione. Avvia Docker Desktop e il container, poi riprova."
}

# 2) Password: dalla variabile KPI_DB_PASSWORD se esiste (vedi export\imposta-password.ps1),
#    altrimenti chiesta a video. In entrambi i casi non viene scritta in nessun file del progetto.
$password = $env:KPI_DB_PASSWORD
if (-not $password) { $password = [Environment]::GetEnvironmentVariable("KPI_DB_PASSWORD", "User") }
if ($password) {
    Write-Host "Password letta dalla variabile KPI_DB_PASSWORD."
    $env:MYSQL_PWD = $password
} else {
    $sicura = Read-Host "Password dell'utente $Utente" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sicura)
    try { $env:MYSQL_PWD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
$password = $null

# 3) Esegue una query nel container e restituisce il testo prodotto (UTF-8)
function Invoke-Mysql([string]$FileSql) {
    $testo = "SET @giorni = $Giorni;`n" + [IO.File]::ReadAllText($FileSql)

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "docker"
    $psi.Arguments = "exec -i -e MYSQL_PWD $Container mysql -u $Utente --default-character-set=utf8mb4 -B $Db"
    $psi.UseShellExecute = $false
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = $utf8
    $psi.StandardErrorEncoding = $utf8

    $p = [System.Diagnostics.Process]::Start($psi)
    $erroreAsync = $p.StandardError.ReadToEndAsync()
    $p.StandardInput.Write($testo)
    $p.StandardInput.Close()
    $risultato = $p.StandardOutput.ReadToEnd()
    $p.WaitForExit()

    if ($p.ExitCode -ne 0) {
        throw "Query fallita (codice $($p.ExitCode)): $($erroreAsync.Result)"
    }
    return $risultato
}

try {
    $righe = Invoke-Mysql $sqlDati
    [IO.File]::WriteAllText($uscita, $righe, $utf8)

    $conteggio = ($righe -split "`n" | Where-Object { $_.Trim() -ne "" }).Count - 1
    Write-Host ""
    Write-Host "Esportate $conteggio righe in: $uscita"
    Write-Host ""
    Write-Host "Totali di controllo (stessa finestra di $Giorni giorni):"
    Write-Host (Invoke-Mysql $sqlControllo)
    Write-Host "Copia questi totali nella chat: servono per la riconciliazione della fase 1."
}
finally {
    Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue
}
