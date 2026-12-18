<#
  imposta-password.ps1 - salva la password del database nella variabile d'ambiente utente
  KPI_DB_PASSWORD, cosi' aggiorna-dati.ps1 non la chiede piu'.

  Uso:      powershell -ExecutionPolicy Bypass -File .\export\imposta-password.ps1
  Rimuovere: powershell -ExecutionPolicy Bypass -File .\export\imposta-password.ps1 -Rimuovi

  Attenzione: la variabile e' salvata in chiaro nel profilo del tuo utente Windows.
  Qualsiasi programma avviato con il tuo utente puo' leggerla. Non finisce nel repository.
#>
param([switch]$Rimuovi)

$nome = "KPI_DB_PASSWORD"
if ($Rimuovi) {
    [Environment]::SetEnvironmentVariable($nome, $null, "User")
    Write-Host "Variabile $nome rimossa. Da ora la password viene chiesta a video."
    return
}

$sicura = Read-Host "Password dell'utente del database (non viene mostrata)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sicura)
try { $valore = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
if (-not $valore) { Write-Host "Nessuna password inserita: niente da salvare."; return }

[Environment]::SetEnvironmentVariable($nome, $valore, "User")
$valore = $null
Write-Host "Variabile $nome salvata per il tuo utente Windows."
Write-Host "Prova ora: doppio clic su Aggiorna-dati-KPI.bat (non deve piu' chiedere la password)."
