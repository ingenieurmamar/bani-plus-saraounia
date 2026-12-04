import { q } from './db.js';

/** Journalise une action dans la table `logs` (n'interrompt jamais la requête). */
export async function audit(req, domaine, action, statut = 'Reussite', username) {
  try {
    await q(
      'INSERT INTO logs (users, domaine, action, statut, date_heure, host_name, host_ip) VALUES (?,?,?,?,NOW(),?,?)',
      [
        String(username || req.user?.username || 'Anonyme').slice(0, 50),
        String(domaine).slice(0, 100),
        String(action).slice(0, 255),
        statut,
        String(req.hostname || '').slice(0, 100),
        String(req.ip || '').slice(0, 100),
      ]
    );
  } catch (e) {
    console.error('[audit]', e.message);
  }
}
