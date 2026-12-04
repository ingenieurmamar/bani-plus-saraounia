# Créer l'installeur Windows (BANI+Setup.exe)

À faire **sur un PC Windows** avec Node.js 20 ou 22 et accès internet.

```powershell
cd desktop
npm install
npm run dist
```
L'installeur est créé dans `desktop/dist/` (`BANI+ Setup 2.0.0.exe`). Il installe l'application, crée les raccourcis
Bureau et menu Démarrer, et propose le choix du dossier d'installation.

Tester sans installer : `npm install` puis `npm start` (après `npm run prepare:app`).

## Ce que l'installeur contient / ne contient pas
- Contient : l'interface, l'API et son moteur (Electron embarque Node, rien à installer).
- Ne contient **pas** la base de données : MariaDB (ou XAMPP) doit être installé sur le PC et la base `bani_plus` importée
  (`npm run db:init` depuis la racine du projet, ou import de l'export SQL).
- Configuration de la base : fichier `%APPDATA%\BANI+\.env` (créé au premier lancement). Modifiez `DB_PASSWORD` si besoin.

## Remarques
- Windows SmartScreen peut avertir « éditeur inconnu » : l'installeur n'est pas signé (la signature demande un certificat payant).
- Pour un cabinet à plusieurs postes, préférez un serveur central (PC ou hébergement) et un simple navigateur sur chaque poste.
