<# PharmaSahel - arrête et retire le démarrage automatique. Les données (C:\PharmaSahel\pb_data) sont conservées. #>
param([string]$Dossier = "C:\PharmaSahel", [int]$Port = 8090)
Stop-ScheduledTask -TaskName "PharmaSahel Serveur" -ErrorAction SilentlyContinue
foreach ($t in "PharmaSahel Serveur","PharmaSahel Sauvegarde") { Unregister-ScheduledTask -TaskName $t -Confirm:$false -ErrorAction SilentlyContinue }
Get-Process pocketbase -ErrorAction SilentlyContinue | Stop-Process -Force
Get-NetFirewallRule -DisplayName "PharmaSahel $Port" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Write-Host "PharmaSahel est arrêté. Les données restent dans $Dossier\pb_data."
Read-Host "Appuyez sur Entrée pour fermer"
