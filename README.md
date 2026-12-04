# BANI+ v2 — Gestion de cabinet de soins

Application web responsive : **React 18 + Vite** (interface), **Express** (API) et **MySQL/MariaDB** (base `bani_plus`).

## Prérequis
- Node.js ≥ 18
- **MariaDB ≥ 10.4** (XAMPP convient) — la migration utilise `ADD COLUMN IF NOT EXISTS`, propre à MariaDB

## Installation
```bash
npm run install:all          # installe racine + server + client
cp server/.env.example server/.env   # puis renseigner DB_PASSWORD et un JWT_SECRET aléatoire
npm run db:init              # crée la base, importe bani_plus.sql, applique la migration, hache les mots de passe
npm run dev                  # API : http://localhost:4000   |   Interface : http://localhost:5173
```
Production : `npm run build` puis `NODE_ENV=production npm start` (l'API sert aussi le dossier `client/dist`).

## Première connexion
Comptes du dump : `Admin / 123` et `Concepteur / ingenieur@14`. Leurs mots de passe sont **re-hachés (bcrypt)** et un
**changement est exigé** à la première connexion. Pensez à supprimer ou renommer le compte « Concepteur » si inutile.

## Sécurité ajoutée
- Mots de passe **bcrypt** (migration automatique des anciens mots de passe en clair), politique : 8 car. + maj + min + chiffre
- Session par **cookie httpOnly / SameSite=Strict** (JWT 8 h), protection CSRF par en-tête, **Helmet**, CORS restreint
- **Verrouillage** après 5 échecs (15 min), limitation de débit, message d'erreur identique (pas d'énumération de comptes)
- **7 rôles** (Administrateur, Médecin, Caissier, Laborantin, Pharmacien, Comptable, Secrétaire) avec matrice de droits
  par module appliquée **côté serveur** (`server/src/permissions.js`) et reflétée dans le menu
- Gestion des utilisateurs : création, rôle, désactivation, mot de passe temporaire, déblocage, révocation immédiate des sessions
- Garde-fous : impossible de supprimer/désactiver le dernier administrateur ou son propre compte
- **Journal d'activité** (table `logs`) : connexions, créations, modifications, suppressions, impressions
- Requêtes SQL toutes paramétrées, champs en liste blanche, transactions pour dossiers, règlements et stock

## Correspondance avec le dossier REPORT (états Jasper → pages d'impression)
Les `.jrxml` ont été analysés (requêtes, champs, formats A4/A5) et reproduits en pages HTML imprimables (`/print/:type`,
aperçu puis impression navigateur, format de papier automatique) : reçu, fiche médicale, ordonnances (vierge / prescrite),
bulletin d'examen, certificat médical, résultats labo, facture assurance, bordereau journalier, audits (recettes,
assurances, vacations), impayés, bulletin de salaire, état des salaires, décharge d'avance, pièce de caisse, bilan mensuel,
liste du personnel, inventaire, stock, produits, entrées/sorties, journal. Les originaux sont conservés dans `docs/`.

## Changements de schéma (database/migration.sql)
Le dump était incomplet par rapport aux états : ajout de `reglements.id_cli`, `salaire.fssp`, table `facture`,
clé primaire sur `users`, colonnes de sécurité (`failed_attempts`, `locked_until`, `token_version`…),
`traitements.id_cli` passé en texte (les codes patients sont du type `13/24`) et index de performance.

## ⚠ À vérifier avant mise en service
- **Paie** : taux CNSS 5,25 %, FSSP 1 % (libellés du bulletin) et **barème ITS = exemple à remplacer** dans `server/src/payroll.js`.
  Les données du dump (CNSS ≈ 5 %) ne concordent pas avec le libellé 5,25 %.
- La part vacataire reprend la formule de l'état Jasper (50 % − BIC 5 %).
- Le code a été écrit et vérifié syntaxiquement, mais **n'a pas pu être exécuté ici** (pas d'accès réseau/MySQL) :
  faites un premier test complet (connexion, consultation, règlement, impression) et signalez-moi toute erreur.
