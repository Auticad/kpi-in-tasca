<#
  aggiorna-dati.ps1 - aggiorna i dati pubblicati con un comando solo.

  Uso (dalla cartella C:\dev\kpi-in-tasca):
    powershell -ExecutionPolicy Bypass -File .\aggiorna-dati.ps1
    powershell -ExecutionPolicy Bypass -File .\aggiorna-dati.ps1 -SenzaPush   (si ferma prima di commit e push)

  Passi:
    1. esporta gli aggregati da MySQL (export\esporta.ps1: chiede la password a video)
    2. genera public\data\snapshot.json (pipeline\genera_snapshot.py)
    3. se i dati sono cambiati: commit del solo snapshot e push
  Dopo il push GitHub Pages pubblica il sito in uno o due minuti; nell'app tocca "Aggiorna dati".

  Prerequisiti: Docker Desktop avviato, container mysql_9 in funzione, uv e git installati.
#>
param(
    [int]$Giorni = 90,
    [switch]$SenzaPush
)

$ErrorActionPreference = "Stop"
$radice = $PSScriptRoot
$snapshot = "public/data/snapshot.json"

function Esegui([string]$Descrizione, [scriptblock]$Comando) {
    & $Comando
    if ($LASTEXITCODE -ne 0) { throw "$Descrizione non riuscito (codice $LASTEXITCODE)." }
}

# Giorno e totali di uno snapshot, per capire se i dati sono davvero cambiati
# (la data di esportazione cambia a ogni esecuzione, quindi il file da solo non basta).
function Impronta([string]$Json) {
    $s = $Json | ConvertFrom-Json
    return "{0}|{1}|{2}|{3}|{4}" -f $s.primoGiorno, $s.ultimoGiorno, $s.totali.righe, $s.totali.scontrini, $s.totali.venditeCent
}

Push-Location $radice
try {
    Write-Host "== 1/3 Esportazione dal database =="
    & (Join-Path $radice "export\esporta.ps1") -Giorni $Giorni

    Write-Host ""
    Write-Host "== 2/3 Generazione dello snapshot =="
    Push-Location (Join-Path $radice "pipeline")
    try { Esegui "La generazione dello snapshot" { uv run genera_snapshot.py } }
    finally { Pop-Location }

    Write-Host ""
    Write-Host "== 3/3 Pubblicazione =="
    $nuovo = [IO.File]::ReadAllText((Join-Path $radice $snapshot))
    $improntaNuova = Impronta $nuovo
    $ultimoGiorno = ($nuovo | ConvertFrom-Json).ultimoGiorno

    $improntaVecchia = ""
    $pubblicato = (& git show "HEAD:$snapshot" 2>$null) -join "`n"
    if ($LASTEXITCODE -eq 0 -and $pubblicato) { $improntaVecchia = Impronta $pubblicato }

    if ($improntaNuova -eq $improntaVecchia) {
        Esegui "Il ripristino dello snapshot" { git checkout -- $snapshot }
        Write-Host "Nessun dato nuovo: lo snapshot pubblicato arriva gia' al $ultimoGiorno. Niente da pubblicare."
        return
    }

    if ($SenzaPush) {
        Write-Host "Snapshot aggiornato al $ultimoGiorno. Commit e push non eseguiti (-SenzaPush)."
        return
    }

    Esegui "git add" { git add -- $snapshot }
    Esegui "git commit" { git commit -m "Dati aggiornati al $ultimoGiorno" -- $snapshot }
    Esegui "git push" { git push }
    Write-Host ""
    Write-Host "Pubblicato: dati fino al $ultimoGiorno. Tra uno o due minuti tocca 'Aggiorna dati' nell'app."
}
finally {
    Pop-Location
}
