import express from 'express';
import { z } from 'zod';
import { q } from '../db.js';
import { audit } from '../audit.js';
import { need, wrap, httpError } from '../middleware.js';

const router = express.Router();

/* ------------------------------------------------------------------ Tableau de bord */
router.get('/dashboard', need('dashboard'), wrap(async (req, res) => {
  const [[p]] = [await q('SELECT COUNT(*) n FROM clients')];
  const [c] = await q('SELECT COUNT(DISTINCT id_dossier) n FROM traitements WHERE id_date = CURDATE()');
  const [r] = await q('SELECT COALESCE(SUM(montant),0) s FROM reglements WHERE date_reglement = CURDATE()');
  const [m] = await q('SELECT COALESCE(SUM(montant),0) s FROM reglements WHERE YEAR(date_reglement)=YEAR(CURDATE()) AND MONTH(date_reglement)=MONTH(CURDATE())');
  const [du] = await q(`SELECT COALESCE(SUM(t.du),0) - COALESCE(SUM(r.regle),0) AS impaye FROM
      (SELECT id_dossier, SUM(part_cli) du FROM traitements GROUP BY id_dossier) t
      LEFT JOIN (SELECT id_dossier, SUM(montant) regle FROM reglements GROUP BY id_dossier) r ON r.id_dossier = t.id_dossier`);
  const low = await q(`SELECT p.nom produit, s.reste FROM produit p JOIN (SELECT s1.* FROM stock s1 JOIN (SELECT produit, MAX(date_stock) d FROM stock GROUP BY produit) m
      ON m.produit = s1.produit AND m.d = s1.date_stock) s ON s.produit = p.nom WHERE s.reste <= 10 ORDER BY s.reste LIMIT 6`);
  const serie = await q(`SELECT d.jour, COALESCE(x.total,0) total FROM
      (SELECT CURDATE() - INTERVAL n DAY AS jour FROM (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6) z) d
      LEFT JOIN (SELECT date_reglement, SUM(montant) total FROM reglements GROUP BY date_reglement) x ON x.date_reglement = d.jour ORDER BY d.jour`);
  const categories = await q(`SELECT COALESCE(p.categorie,'Autres') categorie, SUM(t.montant) total FROM traitements t
      LEFT JOIN prestations p ON p.designation = t.id_prestation WHERE t.id_date >= CURDATE() - INTERVAL 30 DAY
      GROUP BY COALESCE(p.categorie,'Autres') ORDER BY total DESC LIMIT 6`);
  res.json({
    patients: p.n, consultationsJour: c.n, recettesJour: Number(r.s), recettesMois: Number(m.s), impayes: Math.max(Number(du.impaye), 0),
    stockBas: low, serie: serie.map((x) => ({ jour: String(x.jour).slice(5), total: Number(x.total) })),
    categories: categories.map((x) => ({ name: x.categorie, value: Number(x.total) })),
  });
}));

/* ------------------------------------------------------------------ Entête (identité du cabinet) */
const mime = (b) => (b[0] === 0x89 ? 'image/png' : b[0] === 0xff ? 'image/jpeg' : 'image/svg+xml');
const toUrl = (b) => (b && b.length ? `data:${mime(b)};base64,${b.toString('base64')}` : null);

router.get('/entete', wrap(async (req, res) => {
  const [e] = await q('SELECT * FROM entete WHERE id = ?', ['Admin']);
  if (!e) return res.json({});
  res.json({ ...e, logo: toUrl(e.logo), cachet: toUrl(e.cachet), filigrane: toUrl(e.filigrane) });
}));

const img = z.string().regex(/^data:image\/(png|jpeg|svg\+xml);base64,/).max(1_500_000).nullish();
router.put('/entete', need('parametres', 'w'), wrap(async (req, res) => {
  const d = z.object({
    ministere_pays: z.string().max(100).nullish(), nom_ecole: z.string().max(50).nullish(), devise_ecole: z.string().max(255).nullish(),
    tel_ecole: z.string().max(50).nullish(), adresse_ecole: z.string().max(100).nullish(), email_ecole: z.string().max(50).nullish(),
    ville: z.string().max(50).nullish(), fonction: z.string().max(50).nullish(), logo: img, cachet: img,
  }).parse(req.body);
  const sets = []; const params = [];
  for (const [k, v] of Object.entries(d)) {
    if (v === undefined) continue;
    sets.push(`${k} = ?`);
    params.push(['logo', 'cachet'].includes(k) ? (v ? Buffer.from(v.split(',')[1], 'base64') : null) : v);
  }
  if (!sets.length) throw httpError(400, 'Aucune modification');
  const exists = await q('SELECT id FROM entete WHERE id = ?', ['Admin']);
  if (!exists.length) await q("INSERT INTO entete (id) VALUES ('Admin')");
  await q(`UPDATE entete SET ${sets.join(', ')} WHERE id = 'Admin'`, params);
  await audit(req, 'PARAMETRES', "Mise à jour de l'entête du cabinet");
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ Journal d'activité */
router.get('/logs', need('journal'), wrap(async (req, res) => {
  const { user = '', domaine = '', statut = '', debut = '1970-01-01', fin = '2999-12-31', q: term = '' } = req.query;
  const limit = Math.min(Number(req.query.limit) || 50, 500);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const where = 'WHERE (? = "" OR users = ?) AND (? = "" OR domaine = ?) AND (? = "" OR statut = ?) AND date_heure BETWEEN ? AND ? AND action LIKE ?';
  const params = [user, user, domaine, domaine, statut, statut, `${debut} 00:00:00`, `${fin} 23:59:59`, `%${term}%`];
  const rows = await q(`SELECT * FROM logs ${where} ORDER BY date_heure DESC, id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  const [{ total }] = await q(`SELECT COUNT(*) total FROM logs ${where}`, params);
  const domaines = await q('SELECT DISTINCT domaine FROM logs ORDER BY domaine');
  res.json({ rows, total, domaines: domaines.map((d) => d.domaine) });
}));

export default router;
