# Installer PharmaSahel sur un PC Windows de la pharmacie

Pour le PC qui sert de serveur (allumé en permanence, sur onduleur). Windows 10 ou 11, connexion Internet
le temps de l'installation seulement.

1. Télécharger le dépôt PharmaSahel (bouton *Code > Download ZIP* sur GitHub) et le décompresser.
2. Ouvrir le dossier `windows`, clic droit sur **INSTALLER.bat** > **Exécuter en tant qu'administrateur**.
3. Répondre aux questions : e-mail et mot de passe de l'administrateur, puis dossier où copier les sauvegardes
   (clé USB ou disque externe toujours branché, ou dossier OneDrive/Google Drive synchronisé).
4. À la fin, l'installateur affiche l'adresse à ouvrir sur les caisses, par exemple `http://192.168.1.10:8090`.
5. Ouvrir `http://localhost:8090/_/`, collection **postes** : créer un compte par caisse.
6. Sur chaque caisse : Réglages > Serveur de la pharmacie (voir `serveur/README.md`).

## Ce qui est installé
| Élément | Où | Rôle |
| --- | --- | --- |
| Serveur PocketBase | `C:\PharmaSahel` | Démarre avec Windows, relancé automatiquement s'il s'arrête |
| Données | `C:\PharmaSahel\pb_data` | Toute la base de la pharmacie |
| Sauvegarde | chaque nuit à 23 h dans `pb_data\backups` (14 gardées) | Créée par le serveur |
| Copie externe | chaque nuit à 23 h 30 vers le dossier choisi (30 gardées) | Rattrapée au démarrage si le PC était éteint |
| Journal | `C:\PharmaSahel\journaux\sauvegarde.log` | Vérifier que la copie s'est bien faite |

## Restaurer une sauvegarde
`http://localhost:8090/_/` > Settings > Backups > téléverser le fichier `.zip` puis *Restore*.

## Mettre à jour
Télécharger la nouvelle version du dépôt et relancer **INSTALLER.bat** : les données sont conservées.

## Désinstaller
**DESINSTALLER.bat** (en administrateur) arrête le serveur et retire le démarrage automatique ; les données restent.
