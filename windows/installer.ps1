<#
  PharmaSahel - installation du serveur local sur Windows 10/11.
  A lancer via INSTALLER.bat (clic droit > Exécuter en tant qu'administrateur).
  - télécharge PocketBase, y copie l'application et le schéma de données ;
  - crée le compte administrateur ;
  - démarre le serveur automatiquement avec Windows (et le relance s'il s'arrête) ;
  - ouvre le port 8090 sur le réseau local ;
  - programme la copie des sauvegardes de la nuit vers un disque externe ou un dossier.
#>
param(
  [string]$Dossier = "C:\PharmaSahel",
  [string]$Version = "0.40.6",
  [int]$Port = 8090
)
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Source = Split-Path -Parent $PSScriptRoot   # racine du dépôt PharmaSahel

function Etape($t) { Write-Host ""; Write-Host "==> $t" -ForegroundColor Green }

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw "Lancez INSTALLER.bat avec un clic droit > Exécuter en tant qu'administrateur."
}

Etape "Dossier d'installation : $Dossier"
New-Item -ItemType Directory -Force -Path $Dossier, "$Dossier\pb_public", "$Dossier\journaux" | Out-Null

Etape "Téléchargement de PocketBase $Version"
$zip = "$env:TEMP\pocketbase.zip"
Invoke-WebRequest "https://github.com/pocketbase/pocketbase/releases/download/v$Version/pocketbase_${Version}_windows_amd64.zip" -OutFile $zip -UseBasicParsing
Get-ScheduledTask -TaskName "PharmaSahel Serveur" -ErrorAction SilentlyContinue | Stop-ScheduledTask -ErrorAction SilentlyContinue
Get-Process pocketbase -ErrorAction SilentlyContinue | Stop-Process -Force
Expand-Archive $zip -DestinationPath $Dossier -Force
Remove-Item $zip

Etape "Copie de l'application et du schéma"
Copy-Item "$Source\serveur\pb_migrations" "$Dossier\" -Recurse -Force
foreach ($f in "index.html","manifest.json","icon.svg","sw.js") { Copy-Item "$Source\$f" "$Dossier\pb_public\" -Force }
foreach ($d in "css","js") { Copy-Item "$Source\$d" "$Dossier\pb_public\" -Recurse -Force }
Copy-Item "$PSScriptRoot\sauvegarde.ps1" "$Dossier\" -Force

Etape "Compte administrateur"
$email = Read-Host "E-mail de l'administrateur (ex. admin@pharmacie.local)"
do {
  $mdp1 = Read-Host "Mot de passe (10 caractères minimum)" -AsSecureString
  $mdp2 = Read-Host "Confirmez le mot de passe" -AsSecureString
  $p1 = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($mdp1))
  $p2 = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($mdp2))
  if ($p1 -ne $p2 -or $p1.Length -lt 10) { Write-Host "Mots de passe différents ou trop courts, recommencez." -ForegroundColor Yellow }
} while ($p1 -ne $p2 -or $p1.Length -lt 10)
& "$Dossier\pocketbase.exe" superuser upsert $email $p1 --dir "$Dossier\pb_data" --migrationsDir "$Dossier\pb_migrations"
if ($LASTEXITCODE -ne 0) { throw "Création de l'administrateur impossible." }
$p1 = $null; $p2 = $null

Etape "Démarrage automatique avec Windows"
$action = New-ScheduledTaskAction -Execute "$Dossier\pocketbase.exe" -WorkingDirectory $Dossier `
  -Argument "serve --http=0.0.0.0:$Port --dir `"$Dossier\pb_data`" --publicDir `"$Dossier\pb_public`" --migrationsDir `"$Dossier\pb_migrations`""
$reglages = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName "PharmaSahel Serveur" -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) `
  -Settings $reglages -User "SYSTEM" -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName "PharmaSahel Serveur"

Etape "Ouverture du port $Port sur le réseau local"
Get-NetFirewallRule -DisplayName "PharmaSahel $Port" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName "PharmaSahel $Port" -Direction Inbound -Protocol TCP -LocalPort $Port -Profile Private,Domain -Action Allow | Out-Null

Etape "Sauvegarde nocturne"
Write-Host "Le serveur crée une sauvegarde chaque nuit à 23 h dans $Dossier\pb_data\backups (14 conservées)."
$dest = Read-Host "Dossier où copier ces sauvegardes à 23 h 30 (clé USB, disque externe, dossier OneDrive...). Ex. E:\Sauvegardes-PharmaSahel"
if ($dest) {
  $a = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$Dossier\sauvegarde.ps1`" -Destination `"$dest`" -Dossier `"$Dossier`""
  Register-ScheduledTask -TaskName "PharmaSahel Sauvegarde" -Action $a -Trigger (New-ScheduledTaskTrigger -Daily -At "23:30") `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -User "SYSTEM" -RunLevel Highest -Force | Out-Null
  Write-Host "Copie programmée chaque soir à 23 h 30 vers $dest (et rattrapée au démarrage si le PC était éteint)."
}

Start-Sleep -Seconds 3
try { Invoke-RestMethod "http://localhost:$Port/api/health" | Out-Null; $ok = $true } catch { $ok = $false }
$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254*" } | Select-Object -First 1).IPAddress
Write-Host ""
if ($ok) { Write-Host "PharmaSahel est installé et démarré." -ForegroundColor Green } else { Write-Host "Le serveur ne répond pas encore : consultez $Dossier\journaux" -ForegroundColor Yellow }
Write-Host "  Sur ce PC          : http://localhost:$Port"
Write-Host "  Sur les autres PC  : http://${ip}:$Port   (fixez cette adresse IP dans la box)"
Write-Host "  Administration     : http://localhost:$Port/_/  -> collection 'postes' : un compte par caisse"
Write-Host ""
Read-Host "Appuyez sur Entrée pour fermer"
