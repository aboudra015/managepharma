# PharmaSahel

Logiciel de gestion d'officine pensé pour le Mali : caisse en FCFA (espèces, Orange Money, Moov Money, crédit),
tiers payant AMO / RAMED / mutuelles, stock par lots et péremptions (sortie FEFO), ordonnancier et registre des
produits classés, commandes fournisseurs, rapports, rôles d'équipe. Fonctionne entièrement hors ligne.

## Lancer
Aucun outil à installer : servir le dossier avec n'importe quel serveur web statique, par exemple
`python3 -m http.server 8080`, puis ouvrir http://localhost:8080. Installable comme application (PWA).

## Organisation du code
- `js/store.js` : stockage local (IndexedDB), sauvegarde/restauration, journal de synchronisation.
- `js/metier.js` : règles métier (prix, lots, FEFO, tiers payant, ventes, rôles). Aucun écran.
- `js/views/*.js` : un fichier par écran. Ajouter un écran = un fichier + une ligne dans `PAGES` (`js/app.js`).
- `js/seed.js` : données de démonstration.
- `css/app.css` : tout le style.

## Plusieurs postes
Un serveur PocketBase dans la pharmacie synchronise les caisses : voir [serveur/README.md](serveur/README.md).
`js/sync.js` contient toute la logique de synchronisation.

## Déploiement
- **En ligne (démo, tests, plusieurs officines)** : `Dockerfile` à la racine (PocketBase + application). Sur Render :
  service Docker, disque persistant monté sur `/pb/pb_data`, variables `PB_ADMIN_EMAIL` et `PB_ADMIN_PASSWORD`.
- **Serveur local Windows** : voir [windows/LISEZMOI.md](windows/LISEZMOI.md) (installateur, démarrage automatique, sauvegarde nocturne).
