const nf = new Intl.NumberFormat('fr-FR');
export const money = (n) => `${nf.format(Math.round(Number(n) || 0))} FCFA`;
export const num = (n) => nf.format(Number(n) || 0);
export const dateFr = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '');
export const dateTimeFr = (s) => (s ? `${dateFr(s)} ${String(s).slice(11, 16)}` : '');
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
export const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

export function passwordScore(p = '') {
  let s = 0;
  if (p.length >= 8) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 12) s++;
  return s;
}
