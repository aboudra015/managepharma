# Serveur de la pharmacie (plusieurs postes)

Un seul poste ? Ce serveur est inutile : l'application fonctionne seule.
Avec plusieurs caisses, un petit serveur **PocketBase** dans la pharmacie partage les données.
Chaque poste continue de vendre si le serveur ou le réseau tombe, et rattrape son retard ensuite.

## 1. Installer (15 minutes, une seule fois)
Sur le PC qui reste allumé (ou un mini-PC), branché sur l'onduleur :

1. Télécharger PocketBase **v0.40.6 ou plus récent** : https://github.com/pocketbase/pocketbase/releases
   (Windows : `pocketbase_X_windows_amd64.zip` ; Linux : `linux_amd64`). Décompresser dans `C:\pharma-serveur` (ou `/opt/pharma`).
2. Copier dans ce dossier :
   - `serveur/pb_migrations/` → `pb_migrations/` (crée les tables au premier lancement) ;
   - l'application (`index.html`, `css/`, `js/`, `manifest.json`, `icon.svg`, `sw.js`) → `pb_public/`.
3. Créer le compte administrateur : `pocketbase superuser upsert admin@pharmacie.local MOT_DE_PASSE`
4. Lancer : `pocketbase serve --http=0.0.0.0:8090`
   (à mettre au démarrage de Windows : Planificateur de tâches, ou un service avec NSSM).
5. Ouvrir `http://localhost:8090/_/`, se connecter, collection **postes** → *New record* :
   un compte par caisse (ex. `caisse-1@pharmacie.local`, `caisse-2@…`) avec un mot de passe.
6. Donner au PC serveur une adresse IP fixe dans la box (ex. `192.168.1.10`).

## 2. Raccorder les postes
- **Premier poste** (celui qui a les données) : Réglages → Serveur de la pharmacie → adresse
  `http://192.168.1.10:8090`, identifiant et mot de passe du poste, code du poste vide → Enregistrer.
  Tout son contenu part sur le serveur.
- **Postes suivants** : ouvrir `http://192.168.1.10:8090`, Réglages → mêmes informations,
  un code différent (B, C…), cocher « Ce poste rejoint une pharmacie… » → Enregistrer.

La synchronisation tourne toutes les 30 secondes et au retour du réseau.

## 3. Hors ligne sur les postes
Le navigateur n'active le mode hors ligne (service worker) qu'en `https` ou sur `localhost`.
Sur une adresse locale `http://192.168.1.10`, deux solutions :
- Chrome/Edge : `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, ajouter `http://192.168.1.10:8090`, relancer.
- ou servir l'application en `https` (certificat local, par exemple avec Caddy devant PocketBase).
Sans cela, la caisse reste utilisable tant que la page est ouverte, même serveur éteint,
mais ne peut pas être rouverte pendant une panne du serveur.

## 4. Sauvegardes
Tableau de bord `/_/` → Settings → **Backups** : activer la sauvegarde automatique quotidienne
(et S3 si un stockage en ligne est disponible). Toute la base tient dans le dossier `pb_data/`.

## Comment ça marche
- Collection `enregistrements` : une ligne par objet (vente, lot, produit…), contenu complet en JSON.
- Envoi groupé (100 objets par requête), réception de ce qui a changé depuis le dernier passage.
- Modification concurrente : la plus récente l'emporte, sauf les quantités de stock,
  recalculées depuis le journal des mouvements (deux ventes hors ligne du même lot sont toutes comptées).
- Numéros de vente, d'ordonnancier et de commande : une série par poste (`B-12`), jamais de doublon.
