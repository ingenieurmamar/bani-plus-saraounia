# Déploiement : GitHub → base en ligne → API (Vercel) → interface (Vercel)

## URLs de production configurées
- **Client (Interface)** : `https://bani-plus-saraounia.vercel.app`
- **Serveur (API)** : `https://bani-plus-saraounia-api.vercel.app`

## 0. Avant tout
- Dépôt GitHub **privé**. Ne jamais envoyer `server/.env` (déjà ignoré). Retirer `database/bani_plus.sql` du dépôt si possible.

## 1. Base de données (filess.io)
Importer l'export SQL complet de la base locale (déjà migrée) avec DBeaver ou HeidiSQL.
Vérifier que `users` contient `failed_attempts` et `must_change_password`.

## 2. Projet Vercel « API » — Root Directory : `server`  (Preset : Express ou Other)
URL : `https://bani-plus-saraounia-api.vercel.app`

Variables d'environnement à configurer sur Vercel (puis **Redeploy** après chaque modification) :
- `NODE_ENV=production`
- `JWT_SECRET` (32+ caractères aléatoires)
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `DB_SSL=true` (si exigé par filess.io / hébergeur MySQL)
- `CLIENT_ORIGIN=https://bani-plus-saraounia.vercel.app` (sans `/` final)

Test : `https://bani-plus-saraounia-api.vercel.app/api/health` → `{"ok":true}`.
Si `{"ok":false}` : voir Vercel → Logs, ligne `[health] DB:` (`ENOTFOUND` = hôte/port, `ER_ACCESS_DENIED` = identifiants,
`ER_BAD_DB_ERROR` = nom de base, erreur SSL = ajouter `DB_SSL=true`).

## 3. Projet Vercel « Interface » — Root Directory : `client`  (Preset : Vite)
URL : `https://bani-plus-saraounia.vercel.app`

- `client/.env.production` et `client/src/lib/api.js` pointent par défaut vers `https://bani-plus-saraounia-api.vercel.app/api`.
- `client/vercel.json` redirige également `/api/*` vers `https://bani-plus-saraounia-api.vercel.app/api/*`.
- Variable d'environnement optionnelle sur Vercel (projet Interface) :
  `VITE_API_URL=https://bani-plus-saraounia-api.vercel.app`

Test : `https://bani-plus-saraounia.vercel.app/api/health` doit aussi répondre `{"ok":true}`.

## 4. Connexion
`Admin / 123` → changement de mot de passe obligatoire.
