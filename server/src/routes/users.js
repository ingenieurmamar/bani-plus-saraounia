import express from 'express';
import { z } from 'zod';
import { q } from '../db.js';
import { audit } from '../audit.js';
import { need, wrap, httpError } from '../middleware.js';
import { ROLE_NAMES, ROLES } from '../permissions.js';
import { hashPassword, passwordSchema, randomPassword } from '../security.js';

const router = express.Router();
router.use(need('utilisateurs', 'w'));

const COLS = 'username, nom, fonction, type, service, statut, tel, horaire, last_login, failed_attempts, locked_until, must_change_password';

const base = {
  nom: z.string().trim().min(2).max(100),
  fonction: z.string().trim().max(200).nullish(),
  type: z.enum(ROLE_NAMES),
  service: z.string().trim().max(100).nullish(),
  tel: z.string().trim().max(20).nullish(),
  horaire: z.string().trim().max(100).nullish(),
  statut: z.enum(['Actif', 'Inactif']).default('Actif'),
};

router.get('/', wrap(async (req, res) => {
  res.json({ rows: await q(`SELECT ${COLS} FROM users ORDER BY nom`), roles: ROLE_NAMES, matrix: ROLES });
}));

router.post('/', wrap(async (req, res) => {
  const d = z.object({ username: z.string().trim().regex(/^[A-Za-z0-9._-]{3,50}$/, '3 à 50 caractères (lettres, chiffres, . _ -)'), password: passwordSchema.optional(), ...base }).parse(req.body);
  const pwd = d.password || randomPassword();
  await q(
    'INSERT INTO users (username, password, nom, fonction, type, service, statut, tel, horaire, must_change_password) VALUES (?,?,?,?,?,?,?,?,?,1)',
    [d.username, await hashPassword(pwd), d.nom, d.fonction ?? null, d.type, d.service ?? null, d.statut, d.tel ?? null, d.horaire ?? null]
  );
  await audit(req, 'UTILISATEURS', `Création du compte ${d.username} (${d.type})`);
  res.status(201).json({ ok: true, temporaryPassword: d.password ? undefined : pwd });
}));

async function activeAdmins(exclude) {
  const [{ n }] = await q("SELECT COUNT(*) n FROM users WHERE type = 'Administrateur' AND statut = 'Actif' AND username <> ?", [exclude]);
  return n;
}

router.put('/:username', wrap(async (req, res) => {
  const d = z.object(base).partial().parse(req.body);
  const { username } = req.params;
  const [target] = await q('SELECT type FROM users WHERE username = ?', [username]);
  if (!target) throw httpError(404, 'Utilisateur introuvable');
  const demoting = (d.type && d.type !== 'Administrateur') || d.statut === 'Inactif';
  if (target.type === 'Administrateur' && demoting && (await activeAdmins(username)) === 0) {
    throw httpError(400, 'Impossible : il doit rester au moins un administrateur actif');
  }
  if (username === req.user.username && d.statut === 'Inactif') throw httpError(400, 'Vous ne pouvez pas désactiver votre propre compte');
  const names = Object.keys(d);
  if (!names.length) throw httpError(400, 'Aucune modification');
  // token_version++ : toute modification de droits/statut coupe les sessions ouvertes
  await q(`UPDATE users SET ${names.map((n) => `${n} = ?`).join(', ')}, token_version = token_version + 1 WHERE username = ?`, [...names.map((n) => d[n] ?? null), username]);
  await audit(req, 'UTILISATEURS', `Modification du compte ${username}`);
  res.json({ ok: true });
}));

router.post('/:username/reset-password', wrap(async (req, res) => {
  const pwd = randomPassword();
  const r = await q(
    'UPDATE users SET password = ?, must_change_password = 1, failed_attempts = 0, locked_until = NULL, token_version = token_version + 1 WHERE username = ?',
    [await hashPassword(pwd), req.params.username]
  );
  if (!r.affectedRows) throw httpError(404, 'Utilisateur introuvable');
  await audit(req, 'UTILISATEURS', `Réinitialisation du mot de passe de ${req.params.username}`);
  res.json({ ok: true, temporaryPassword: pwd });
}));

router.post('/:username/unlock', wrap(async (req, res) => {
  await q('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE username = ?', [req.params.username]);
  await audit(req, 'UTILISATEURS', `Déblocage du compte ${req.params.username}`);
  res.json({ ok: true });
}));

router.delete('/:username', wrap(async (req, res) => {
  const { username } = req.params;
  if (username === req.user.username) throw httpError(400, 'Vous ne pouvez pas supprimer votre propre compte');
  const [target] = await q('SELECT type FROM users WHERE username = ?', [username]);
  if (!target) throw httpError(404, 'Utilisateur introuvable');
  if (target.type === 'Administrateur' && (await activeAdmins(username)) === 0) throw httpError(400, 'Il doit rester au moins un administrateur actif');
  await q('DELETE FROM users WHERE username = ?', [username]);
  await audit(req, 'UTILISATEURS', `Suppression du compte ${username}`);
  res.json({ ok: true });
}));

export default router;
