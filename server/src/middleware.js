import { ZodError } from 'zod';
import { config } from './config.js';
import { q } from './db.js';
import { verifyToken } from './security.js';
import { can, normalizeRole } from './permissions.js';

/** Protection CSRF : en-tête personnalisé exigé sur les écritures. */
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'XMLHttpRequest') {
    return res.status(403).json({ error: 'Requête refusée (en-tête de sécurité manquant)' });
  }
  next();
}

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.get('Authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const token = req.cookies?.[config.cookieName] || bearer;
    if (!token) return res.status(401).json({ error: 'Authentification requise' });
    const payload = verifyToken(token);
    const [u] = await q(
      'SELECT username, nom, fonction, type, service, statut, tel, token_version, must_change_password FROM users WHERE username = ?',
      [payload.sub]
    );
    if (!u || u.statut !== 'Actif' || (u.token_version || 0) !== (payload.tv || 0)) {
      return res.status(401).json({ error: 'Session expirée' });
    }
    req.user = { ...u, role: normalizeRole(u.type), mustChangePassword: !!u.must_change_password };
    next();
  } catch {
    res.status(401).json({ error: 'Session invalide ou expirée' });
  }
}

export const need = (module, level = 'r') => (req, res, next) => {
  if (!can(req.user.role, module, level)) {
    return res.status(403).json({ error: "Vous n'avez pas les droits nécessaires pour cette action" });
  }
  next();
};

export const adminOnly = (req, res, next) =>
  req.user.role === 'Administrateur' ? next() : res.status(403).json({ error: 'Réservé aux administrateurs' });

export function blockIfMustChange(req, res, next) {
  if (req.user?.mustChangePassword) {
    return res.status(403).json({ error: 'Vous devez changer votre mot de passe', code: 'MUST_CHANGE_PASSWORD' });
  }
  next();
}

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function notFound(req, res) {
  res.status(404).json({ error: 'Ressource introuvable' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const msg = err.issues.map((i) => `${i.path.join('.') || 'champ'} : ${i.message}`).join(' ; ');
    return res.status(400).json({ error: msg });
  }
  if (err.status && err.expose) return res.status(err.status).json({ error: err.message });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Cet enregistrement existe déjà' });
  if (err.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'Suppression impossible : élément utilisé ailleurs' });
  console.error('[erreur]', err);
  res.status(500).json({ error: config.isProd ? 'Erreur interne du serveur' : err.message });
}

export const httpError = (status, message) => Object.assign(new Error(message), { status, expose: true });
