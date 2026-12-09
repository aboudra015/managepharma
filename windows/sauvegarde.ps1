<#
  PharmaSahel - copie les sauvegardes de la nuit vers un autre support.
  Lancé chaque soir à 23 h 30 par le Planificateur de tâches (voir installer.ps1).
  Conserve les 30 copies les plus récentes dans le dossier de destination.
#>
param(
  [Parameter(Mandatory = $true)][string]$Destination,
  [string]$Dossier = "C:\PharmaSahel",
  [int]$Garder = 30
)
$journal = "$Dossier\journaux\sauvegarde.log"
function Log($t) { Add-Content -Path $journal -Value ("{0:yyyy-MM-dd HH:mm} {1}" -f (Get-Date), $t) }
try {
  if (-not (Test-Path $Destination)) { New-Item -ItemType Directory -Force -Path $Destination | Out-Null }
  $sources = Get-ChildItem "$Dossier\pb_data\backups\*.zip" -ErrorAction Stop | Sort-Object LastWriteTime -Descending
  if (-not $sources) { Log "Aucune sauvegarde à copier."; exit 0 }
  $n = 0
  foreach ($z in $sources) {
    $cible = Join-Path $Destination $z.Name
    if (-not (Test-Path $cible)) { Copy-Item $z.FullName $cible; $n++ }
  }
  Get-ChildItem "$Destination\*.zip" | Sort-Object LastWriteTime -Descending | Select-Object -Skip $Garder | Remove-Item -Force
  Log "$n sauvegarde(s) copiée(s) vers $Destination"
} catch {
  Log "ECHEC : $($_.Exception.Message) (le support est-il branché ?)"
  exit 1
}
