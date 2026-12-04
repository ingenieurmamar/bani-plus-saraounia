// Matrice rôles → modules. 'w' = lecture + écriture, 'r' = lecture seule.
export const MODULES = [
  'dashboard', 'patients', 'consultations', 'reglements', 'labo', 'pharmacie',
  'finance', 'rh', 'assurances', 'catalogue', 'inventaire', 'impressions',
  'parametres', 'utilisateurs', 'journal',
];

export const ROLE_NAMES = ['Administrateur', 'Medecin', 'Caissier', 'Laborantin', 'Pharmacien', 'Comptable', 'Secretaire'];

const ALL = Object.fromEntries(MODULES.map((m) => [m, 'w']));

export const ROLES = {
  Administrateur: ALL,
  Medecin:    { dashboard: 'r', patients: 'w', consultations: 'w', labo: 'w', pharmacie: 'r', catalogue: 'r', impressions: 'r' },
  Caissier:   { dashboard: 'r', patients: 'w', consultations: 'w', reglements: 'w', assurances: 'r', catalogue: 'r', impressions: 'r' },
  Laborantin: { dashboard: 'r', patients: 'r', consultations: 'r', labo: 'w', impressions: 'r' },
  Pharmacien: { dashboard: 'r', pharmacie: 'w', catalogue: 'r', impressions: 'r' },
  Comptable:  { dashboard: 'r', reglements: 'r', finance: 'w', rh: 'w', assurances: 'w', inventaire: 'w', impressions: 'r' },
  Secretaire: { dashboard: 'r', patients: 'w', consultations: 'w', catalogue: 'r' },
};

/** Anciennes valeurs libres de users.type → rôle normalisé. */
export function normalizeRole(type = '') {
  const t = String(type).toLowerCase();
  if (t.startsWith('admin')) return 'Administrateur';
  if (t.startsWith('m')) return 'Medecin';
  if (t.startsWith('cais')) return 'Caissier';
  if (t.startsWith('lab')) return 'Laborantin';
  if (t.startsWith('pharm')) return 'Pharmacien';
  if (t.startsWith('compt')) return 'Comptable';
  if (t.startsWith('sec')) return 'Secretaire';
  return 'Secretaire'; // principe du moindre privilège
}

export function permissionsFor(role) {
  return ROLES[role] || {};
}

export function can(role, module, level = 'r') {
  const p = permissionsFor(role)[module];
  if (!p) return false;
  return level === 'r' ? true : p === 'w';
}
