import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { q } from '../db.js';
import { audit } from '../audit.js';
import { authenticate, wrap, httpError } from '../middleware.js';
import { permissionsFor, normalizeRole } from '../permissions.js';
import { hashPassword, isHashed, verifyPassword, DUMMY_HASH, passwordSchema, signToken, cookieOptions } from '../security.js';
import bcrypt from 'bcryptjs';

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez dans quelques minutes.' },
});

const publicUser = (u) => {
  const role = normalizeRole(u.type);
  return {
    username: u.username, nom: u.nom, fonction: u.fonction, service: u.service, tel: u.tel,
    role, permissions: permissionsFor(role), mustChangePassword: !!(u.must_change_password ?? u.mustChangePassword),
  };
};

router.post('/login', loginLimiter, wrap(async (req, res) => {
  const { username, password } = z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(1).max(100) }).parse(req.body);
  const [u] = await q('SELECT * FROM users WHERE username = ?', [username]);
  const generic = 'Identifiant ou mot de passe incorrect';

  if (!u) {
    await bcrypt.compare(password, DUMMY_HASH); // égalise le temps de réponse
    await audit(req, 'CONNEXION', `Compte inconnu : ${username}`, 'Echec', username);
    throw httpError(401, generic);
  }
  if (u.statut !== 'Actif') {
    await audit(req, 'CONNEXION', 'Compte désactivé', 'Echec', u.username);
    throw httpError(403, 'Ce compte est désactivé. Contactez un administrateur.');
  }
  if (u.locked_until && new Date(u.locked_until.replace(' ', 'T')) > new Date()) {
    await audit(req, 'CONNEXION', 'Compte verrouillé', 'Echec', u.username);
    throw httpError(423, `Compte temporairement verrouillé. Réessayez dans ${config.lockMinutes} minutes.`);
  }

  const ok = await verifyPassword(password, u.password);
  if (!ok) {
    const attempts = (u.failed_attempts || 0) + 1;
    const lock = attempts >= config.maxFailedLogins;
    await q(
      `UPDATE users SET failed_attempts = ?, locked_until = ${lock ? 'DATE_ADD(NOW(), INTERVAL ? MINUTE)' : 'NULL'} WHERE username = ?`,
      lock ? [lock ? 0 : attempts, config.lockMinutes, u.username] : [attempts, u.username]
    );
    await audit(req, 'CONNEXION', lock ? 'Verrouillage après échecs répétés' : 'Mot de passe erroné', 'Echec', u.username);
    throw httpError(401, generic);
  }

  // Succès : migration éventuelle du mot de passe en clair → bcrypt
  let mustChange = !!u.must_change_password;
  if (!isHashed(u.password)) {
    await q('UPDATE users SET password = ? WHERE username = ?', [await hashPassword(password), u.username]);
    mustChange = true;
    await q('UPDATE users SET must_change_password = 1 WHERE username = ?', [u.username]);
  }
  await q('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login = NOW() WHERE username = ?', [u.username]);
  await audit(req, 'CONNEXION', `Connexion de ${u.username}`, 'Reussite', u.username);

  const token = signToken(u);
  res.cookie(config.cookieName, token, cookieOptions());
  res.json({ user: publicUser({ ...u, must_change_password: mustChange }), token });
}));

router.post('/logout', authenticate, wrap(async (req, res) => {
  await audit(req, 'CONNEXION', `Déconnexion de ${req.user.username}`);
  res.clearCookie(config.cookieName, { ...cookieOptions(), maxAge: undefined });
  res.json({ ok: true });
}));

router.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));

router.post('/change-password', authenticate, wrap(async (req, res) => {
  const { current, next } = z.object({ current: z.string().min(1), next: passwordSchema }).parse(req.body);
  const [u] = await q('SELECT * FROM users WHERE username = ?', [req.user.username]);
  if (!(await verifyPassword(current, u.password))) {
    await audit(req, 'SECURITE', 'Changement de mot de passe : ancien mot de passe erroné', 'Echec');
    throw httpError(400, 'Mot de passe actuel incorrect');
  }
  if (current === next) throw httpError(400, 'Le nouveau mot de passe doit être différent');
  const tv = (u.token_version || 0) + 1; // invalide toutes les autres sessions
  await q('UPDATE users SET password = ?, must_change_password = 0, token_version = ? WHERE username = ?', [await hashPassword(next), tv, u.username]);
  await audit(req, 'SECURITE', 'Mot de passe modifié');
  const token = signToken({ ...u, token_version: tv });
  res.cookie(config.cookieName, token, cookieOptions());
  res.json({ ok: true, token });
}));

export default router;
