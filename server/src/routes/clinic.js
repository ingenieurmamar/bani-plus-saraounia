import express from 'express';
import { z } from 'zod';
import { q, tx, nextCode } from '../db.js';
import { audit } from '../audit.js';
import { need, adminOnly, wrap, httpError } from '../middleware.js';

const router = express.Router();
const today = () => new Date().toISOString().slice(0, 10);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}/);

/* ------------------------------------------------------------------ Consultations (dossiers) */
router.get('/consultations', need('consultations'), wrap(async (req, res) => {
  const { debut = today(), fin = today(), q: term = '' } = req.query;
  const rows = await q(
    `SELECT t.id_dossier, t.id_cli, c.nom, c.profil, MIN(t.id_date) AS date_dossier, MAX(e.nom) AS medecin,
            SUM(t.montant) AS montant, SUM(t.part_cli) AS part_cli, SUM(t.part_assurance) AS part_assurance,
            SUM(t.remise) AS remise, COALESCE(r.regle, 0) AS regle
       FROM traitements t
       JOIN clients c ON c.id = t.id_cli
       LEFT JOIN employes e ON e.id = t.id_medecin
       LEFT JOIN (SELECT id_dossier, SUM(montant) AS regle FROM reglements GROUP BY id_dossier) r ON r.id_dossier = t.id_dossier
      WHERE t.id_date BETWEEN ? AND ? AND (c.nom LIKE ? OR t.id_dossier LIKE ? OR t.id_cli LIKE ?)
      GROUP BY t.id_dossier, t.id_cli, c.nom, c.profil, r.regle
      ORDER BY date_dossier DESC, t.id_dossier DESC LIMIT 500`,
    [debut, fin, `%${term}%`, `%${term}%`, `%${term}%`]
  );
  res.json({ rows });
}));

router.get('/consultations/detail', need('consultations'), wrap(async (req, res) => {
  const id = String(req.query.id || '');
  const lignes = await q(
    `SELECT t.*, p.categorie FROM traitements t LEFT JOIN prestations p ON p.designation = t.id_prestation
      WHERE t.id_dossier = ? ORDER BY t.id_prestation`, [id]);
  if (!lignes.length) throw httpError(404, 'Dossier introuvable');
  const [client] = await q(
    `SELECT c.*, a.assurance AS assureur, a.taux_cli AS taux_assurance_cli FROM clients c
       LEFT JOIN assurances a ON a.nom = c.profil WHERE c.id = ? LIMIT 1`, [lignes[0].id_cli]);
  const [medecin] = await q('SELECT id, nom, fonction FROM employes WHERE id = ?', [lignes[0].id_medecin]);
  const reglements = await q('SELECT * FROM reglements WHERE id_dossier = ? ORDER BY date_reglement, id', [id]);
  const totals = lignes.reduce((a, l) => ({
    montant: a.montant + l.montant, part_cli: a.part_cli + (l.part_cli || 0),
    part_assurance: a.part_assurance + (l.part_assurance || 0), remise: a.remise + l.remise,
  }), { montant: 0, part_cli: 0, part_assurance: 0, remise: 0 });
  const regle = reglements.reduce((s, r) => s + r.montant, 0);
  res.json({ id, client, medecin, lignes, reglements, totals: { ...totals, regle, reste: totals.part_cli - regle } });
}));

const consultationSchema = z.object({
  id_cli: z.string().min(1),
  id_medecin: z.coerce.number().int(),
  date: dateStr.optional(),
  lignes: z.array(z.object({
    id_prestation: z.string().min(1),
    unite: z.coerce.number().int().min(1).max(999).default(1),
    taux_remise: z.coerce.number().min(0).max(100).default(0),
  })).min(1, 'Ajoutez au moins une prestation'),
});

router.post('/consultations', need('consultations', 'w'), wrap(async (req, res) => {
  const d = consultationSchema.parse(req.body);
  const date = d.date || today();
  const out = await tx(async (conn) => {
    const [[client]] = await conn.query('SELECT id, profil FROM clients WHERE id = ?', [d.id_cli]);
    if (!client) throw httpError(404, 'Patient introuvable');
    const [[assur]] = await conn.query('SELECT taux_cli FROM assurances WHERE nom = ? LIMIT 1', [client.profil]);
    const tauxCli = assur ? assur.taux_cli : 100;
    const [[med]] = await conn.query('SELECT id, categorie FROM employes WHERE id = ?', [d.id_medecin]);
    if (!med) throw httpError(404, 'Médecin introuvable');
    const vacataire = /vac/i.test(med.categorie || '');

    // Fusionne les doublons (clé primaire : cli+dossier+prestation+date)
    const merged = new Map();
    for (const l of d.lignes) {
      const m = merged.get(l.id_prestation);
      if (m) m.unite += l.unite; else merged.set(l.id_prestation, { ...l });
    }
    const dossier = await nextCode(conn, 'traitements', 'id_dossier', new Date(date));
    for (const l of merged.values()) {
      const [[p]] = await conn.query('SELECT tarif FROM prestations WHERE designation = ?', [l.id_prestation]);
      if (!p) throw httpError(400, `Prestation inconnue : ${l.id_prestation}`);
      const montant = p.tarif * l.unite;
      const part_assurance = Math.round((montant * (100 - tauxCli)) / 100);
      const brutCli = montant - part_assurance;
      const remise = Math.round((brutCli * l.taux_remise) / 100);
      const part_cli = brutCli - remise;
      const part_bic = vacataire ? Math.round(montant * 0.05) : 0;
      const part_vacataire = vacataire ? Math.round(montant / 2) - part_bic : 0;
      await conn.query(
        `INSERT INTO traitements (id_cli, id_dossier, id_prestation, id_date, tarif, unite, montant, part_cli, part_assurance,
           part_vacataire, part_bic, taux_cli, taux_remise, id_medecin, remise, users)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [d.id_cli, dossier, l.id_prestation, date, p.tarif, l.unite, montant, part_cli, part_assurance, part_vacataire, part_bic,
         tauxCli, l.taux_remise, d.id_medecin, remise, req.user.username]
      );
    }
    return dossier;
  });
  await audit(req, 'CONSULTATION', `Dossier ${out} créé pour le patient ${d.id_cli}`);
  res.status(201).json({ ok: true, id_dossier: out });
}));

router.delete('/consultations', need('consultations', 'w'), adminOnly, wrap(async (req, res) => {
  const id = String(req.query.id || '');
  const [{ n }] = await q('SELECT COUNT(*) n FROM reglements WHERE id_dossier = ?', [id]);
  if (n > 0) throw httpError(409, 'Suppression impossible : des règlements sont enregistrés sur ce dossier');
  await tx(async (c) => {
    await c.query('DELETE FROM traitements WHERE id_dossier = ?', [id]);
    await c.query('DELETE FROM analyse WHERE id_cli = ?', [id]);
    await c.query('DELETE FROM prescription WHERE id_cli = ?', [id]);
  });
  await audit(req, 'CONSULTATION', `Dossier ${id} supprimé`);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ Règlements */
router.post('/reglements', need('reglements', 'w'), wrap(async (req, res) => {
  const d = z.object({ id_dossier: z.string().min(1), montant: z.coerce.number().int().positive(), date: dateStr.optional() }).parse(req.body);
  const rid = await tx(async (conn) => {
    const [[t]] = await conn.query('SELECT MAX(id_cli) AS id_cli, COALESCE(SUM(part_cli),0) AS du FROM traitements WHERE id_dossier = ? FOR UPDATE', [d.id_dossier]);
    if (!t.id_cli) throw httpError(404, 'Dossier introuvable');
    const [[r]] = await conn.query('SELECT COALESCE(SUM(montant),0) AS regle FROM reglements WHERE id_dossier = ?', [d.id_dossier]);
    const reste = Number(t.du) - Number(r.regle);
    if (d.montant > reste) throw httpError(400, `Montant supérieur au reste à payer (${reste} FCFA)`);
    const [ins] = await conn.query(
      'INSERT INTO reglements (montant, id_dossier, id_cli, date_reglement, users) VALUES (?,?,?,?,?)',
      [d.montant, d.id_dossier, t.id_cli, d.date || today(), req.user.username]);
    return ins.insertId;
  });
  await audit(req, 'REGLEMENT', `Règlement ${d.montant} FCFA sur le dossier ${d.id_dossier}`);
  res.status(201).json({ ok: true, id: rid });
}));

router.delete('/reglements/:id', need('reglements', 'w'), wrap(async (req, res) => {
  if (!['Administrateur', 'Comptable'].includes(req.user.role)) throw httpError(403, 'Seuls un administrateur ou le comptable peuvent annuler un règlement');
  const r = await q('DELETE FROM reglements WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) throw httpError(404, 'Règlement introuvable');
  await audit(req, 'REGLEMENT', `Règlement ${req.params.id} annulé`);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ Laboratoire (résultats) */
router.get('/analyses', need('labo'), wrap(async (req, res) => {
  res.json({ rows: await q('SELECT * FROM analyse WHERE id_cli = ? ORDER BY libelle', [String(req.query.dossier || '')]) });
}));

router.put('/analyses', need('labo', 'w'), wrap(async (req, res) => {
  const d = z.object({
    dossier: z.string().min(1),
    medecin: z.string().max(50).default(''),
    laborantin: z.string().max(50).default(''),
    date: dateStr.optional(),
    items: z.array(z.object({ libelle: z.string().min(1).max(50), valeur: z.string().max(100).default(''), resultat: z.string().max(100).default('') })).min(1),
  }).parse(req.body);
  await tx(async (c) => {
    for (const it of d.items) {
      await c.query(
        `INSERT INTO analyse (id_cli, libelle, valeur, date_analyse, resultat, medecin, laborantin, users) VALUES (?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE valeur = VALUES(valeur), resultat = VALUES(resultat), date_analyse = VALUES(date_analyse),
           medecin = VALUES(medecin), laborantin = VALUES(laborantin), users = VALUES(users)`,
        [d.dossier, it.libelle, it.valeur, d.date || today(), it.resultat, d.medecin, d.laborantin, req.user.username]);
    }
  });
  await audit(req, 'LABORATOIRE', `Résultats saisis pour le dossier ${d.dossier}`);
  res.json({ ok: true });
}));

router.delete('/analyses', need('labo', 'w'), wrap(async (req, res) => {
  await q('DELETE FROM analyse WHERE id_cli = ? AND libelle = ?', [String(req.query.dossier), String(req.query.libelle)]);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ Prescriptions */
router.get('/prescriptions', need('consultations'), wrap(async (req, res) => {
  res.json({ rows: await q('SELECT * FROM prescription WHERE id_cli = ? ORDER BY id', [String(req.query.dossier || '')]) });
}));

router.post('/prescriptions', need('consultations', 'w'), wrap(async (req, res) => {
  if (!['Administrateur', 'Medecin'].includes(req.user.role)) throw httpError(403, 'Seul un médecin peut prescrire');
  const d = z.object({
    dossier: z.string().min(1), id_produit: z.string().min(1).max(50), dose: z.string().max(50).nullish(),
    unite: z.string().max(50).nullish(), remarque: z.string().max(100).nullish(),
  }).parse(req.body);
  await q('INSERT INTO prescription (id_cli, id_produit, remarque, date_prescrit, dose, unite, users) VALUES (?,?,?,?,?,?,?)',
    [d.dossier, d.id_produit, d.remarque || 'N/A', today(), d.dose ?? null, d.unite ?? null, req.user.username]);
  await audit(req, 'PRESCRIPTION', `${d.id_produit} prescrit sur le dossier ${d.dossier}`);
  res.status(201).json({ ok: true });
}));

router.delete('/prescriptions/:id', need('consultations', 'w'), wrap(async (req, res) => {
  await q('DELETE FROM prescription WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ Factures assurances */
router.get('/factures', need('assurances'), wrap(async (req, res) => {
  res.json({ rows: await q('SELECT * FROM facture ORDER BY id DESC LIMIT 200') });
}));

router.post('/factures', need('assurances', 'w'), wrap(async (req, res) => {
  const d = z.object({ profil: z.string().min(1), debut: dateStr, fin: dateStr }).parse(req.body);
  if (d.fin < d.debut) throw httpError(400, 'La date de fin précède la date de début');
  const r = await q('INSERT INTO facture (profil, debut, fin, date_facture, users) VALUES (?,?,?,?,?)', [d.profil, d.debut, d.fin, today(), req.user.username]);
  await audit(req, 'FACTURE', `Facture ${r.insertId} pour ${d.profil}`);
  res.status(201).json({ ok: true, id: r.insertId });
}));

export default router;
