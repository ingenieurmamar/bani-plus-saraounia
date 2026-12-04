import express from 'express';
import { z } from 'zod';
import { q, tx } from '../db.js';
import { audit } from '../audit.js';
import { need, wrap, httpError } from '../middleware.js';
import { computePayroll } from '../payroll.js';

const router = express.Router();
const today = () => new Date().toISOString().slice(0, 10);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}/);

/* ------------------------------------------------------------------ Stock pharmacie */
router.get('/stock', need('pharmacie'), wrap(async (req, res) => {
  const rows = await q(
    `SELECT p.nom AS produit, p.prix, s.date_stock, s.initial, s.ajout, s.sortie, s.expire, s.vente, s.reste
       FROM produit p
       LEFT JOIN (SELECT s1.* FROM stock s1 JOIN (SELECT produit, MAX(date_stock) d FROM stock GROUP BY produit) m
                    ON m.produit = s1.produit AND m.d = s1.date_stock) s ON s.produit = p.nom
      ORDER BY p.nom`);
  res.json({ rows });
}));

router.post('/stock/mouvement', need('pharmacie', 'w'), wrap(async (req, res) => {
  const d = z.object({
    produit: z.string().min(1), type: z.enum(['ajout', 'sortie', 'expire', 'vente']),
    quantite: z.coerce.number().int().positive(), lieu: z.string().max(100).default('Pharmacie'),
  }).parse(req.body);
  await tx(async (c) => {
    const [[prod]] = await c.query('SELECT nom FROM produit WHERE nom = ?', [d.produit]);
    if (!prod) throw httpError(404, 'Produit introuvable');
    let [[row]] = await c.query('SELECT * FROM stock WHERE produit = ? AND date_stock = ? FOR UPDATE', [d.produit, today()]);
    if (!row) {
      const [[last]] = await c.query('SELECT reste FROM stock WHERE produit = ? ORDER BY date_stock DESC LIMIT 1', [d.produit]);
      const initial = last ? last.reste : 0;
      await c.query('INSERT INTO stock (produit, date_stock, initial, reste, users) VALUES (?,?,?,?,?)', [d.produit, today(), initial, initial, req.user.username]);
      [[row]] = await c.query('SELECT * FROM stock WHERE produit = ? AND date_stock = ? FOR UPDATE', [d.produit, today()]);
    }
    const next = { ...row, [d.type]: (row[d.type] || 0) + d.quantite };
    const reste = next.initial + next.ajout - next.sortie - next.expire - next.vente;
    if (reste < 0) throw httpError(400, `Stock insuffisant (disponible : ${row.reste})`);
    await c.query(`UPDATE stock SET ${d.type} = ?, reste = ?, users = ? WHERE produit = ? AND date_stock = ?`, [next[d.type], reste, req.user.username, d.produit, today()]);
    if (d.type === 'ajout') await c.query('INSERT INTO ajouts (produit, quantite, date_ajout, users) VALUES (?,?,?,?)', [d.produit, d.quantite, today(), req.user.username]);
    if (d.type === 'sortie') await c.query('INSERT INTO sorties (produit, date_sortie, quantite, lieu, users) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE quantite = quantite + VALUES(quantite)', [d.produit, today(), d.quantite, d.lieu, req.user.username]);
  });
  await audit(req, 'STOCK', `${d.type} de ${d.quantite} × ${d.produit}`);
  res.status(201).json({ ok: true });
}));

/* ------------------------------------------------------------------ Caisse (pièces recettes / dépenses) */
router.get('/finance/pieces', need('finance'), wrap(async (req, res) => {
  const mois = Number(req.query.mois) || new Date().getMonth() + 1;
  const annee = Number(req.query.annee) || new Date().getFullYear();
  res.json({ rows: await q('SELECT * FROM decharge_c WHERE mois = ? AND annee = ? ORDER BY date_piece DESC, id_piece DESC', [mois, annee]) });
}));

router.post('/finance/pieces', need('finance', 'w'), wrap(async (req, res) => {
  const d = z.object({
    type_piece: z.enum(['Recette', 'Depense']), intitule_piece: z.string().min(1).max(100),
    montant_piece: z.coerce.number().int().positive(), beneficiaire_piece: z.string().min(1).max(100),
    reference_piece: z.string().max(200).nullish(), date_piece: dateStr.optional(),
  }).parse(req.body);
  const date = d.date_piece || today();
  const dt = new Date(date);
  const id = await tx(async (c) => {
    const prefix = d.type_piece === 'Recette' ? 'PCR' : 'PCD';
    const [[r]] = await c.query(
      `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(SUBSTRING_INDEX(id_piece,'-',-1),'/',1) AS UNSIGNED)),0)+1 n
         FROM decharge_c WHERE type_piece = ? AND annee = ? FOR UPDATE`, [d.type_piece, dt.getFullYear()]);
    const pid = `${prefix}-${String(r.n).padStart(4, '0')}/${String(dt.getFullYear()).slice(-2)}`;
    await c.query(
      `INSERT INTO decharge_c (id_piece, intitule_piece, date_piece, type_piece, montant_piece, beneficiaire_piece, users, reference_piece, mois, annee)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [pid, d.intitule_piece, date, d.type_piece, d.montant_piece, d.beneficiaire_piece, req.user.username, d.reference_piece ?? null, dt.getMonth() + 1, dt.getFullYear()]);
    return pid;
  });
  await audit(req, 'CAISSE', `Pièce ${id} : ${d.montant_piece} FCFA (${d.type_piece})`);
  res.status(201).json({ ok: true, id_piece: id });
}));

router.delete('/finance/pieces', need('finance', 'w'), wrap(async (req, res) => {
  if (!['Administrateur', 'Comptable'].includes(req.user.role)) throw httpError(403, 'Action réservée');
  await q('DELETE FROM decharge_c WHERE id_piece = ? AND type_piece = ?', [String(req.query.id), String(req.query.type)]);
  await audit(req, 'CAISSE', `Pièce ${req.query.id} supprimée`);
  res.json({ ok: true });
}));

export async function bilanData(mois, annee) {
  const start = `${annee}-${String(mois).padStart(2, '0')}-01`;
  const [init] = await q(
    `SELECT COALESCE(SUM(CASE WHEN type_piece='Recette' THEN montant_piece ELSE -montant_piece END),0) AS solde
       FROM decharge_c WHERE date_piece < ?`, [start]);
  const pieces = await q(
    `SELECT * FROM decharge_c WHERE mois = ? AND annee = ? ORDER BY date_piece, type_piece DESC, id_piece`, [mois, annee]);
  const recettes = pieces.filter((p) => p.type_piece === 'Recette').reduce((s, p) => s + p.montant_piece, 0);
  const depenses = pieces.filter((p) => p.type_piece !== 'Recette').reduce((s, p) => s + p.montant_piece, 0);
  const initial = Number(init.solde);
  return { mois, annee, initial, pieces, recettes, depenses, final: initial + recettes - depenses };
}

router.get('/finance/bilan', need('finance'), wrap(async (req, res) => {
  res.json(await bilanData(Number(req.query.mois) || new Date().getMonth() + 1, Number(req.query.annee) || new Date().getFullYear()));
}));

/* ------------------------------------------------------------------ Avances sur salaire */
router.get('/rh/avances', need('rh'), wrap(async (req, res) => {
  const mois = Number(req.query.mois) || new Date().getMonth() + 1;
  const annee = Number(req.query.annee) || new Date().getFullYear();
  res.json({ rows: await q(`SELECT a.*, e.nom FROM avance a JOIN employes e ON e.id = a.matricule WHERE a.mois = ? AND a.annee = ? ORDER BY a.date_avance DESC`, [mois, annee]) });
}));

router.post('/rh/avances', need('rh', 'w'), wrap(async (req, res) => {
  const d = z.object({ matricule: z.string().min(1), montant: z.coerce.number().int().positive(), date_avance: dateStr.optional(), mois: z.coerce.number().int().min(1).max(12), annee: z.coerce.number().int().min(2000).max(2100) }).parse(req.body);
  const [emp] = await q('SELECT salaire FROM employes WHERE id = ?', [d.matricule]);
  if (!emp) throw httpError(404, 'Employé introuvable');
  const [{ total }] = await q('SELECT COALESCE(SUM(montant),0) total FROM avance WHERE matricule = ? AND mois = ? AND annee = ?', [d.matricule, d.mois, d.annee]);
  if (emp.salaire > 0 && Number(total) + d.montant > emp.salaire) throw httpError(400, 'Le cumul des avances dépasse le salaire de base');
  const r = await q('INSERT INTO avance (matricule, date_avance, montant, mois, annee, users) VALUES (?,?,?,?,?,?)', [d.matricule, d.date_avance || today(), d.montant, d.mois, d.annee, req.user.username]);
  await audit(req, 'AVANCE', `Avance de ${d.montant} FCFA à l'employé ${d.matricule}`);
  res.status(201).json({ ok: true, id: r.insertId });
}));

router.delete('/rh/avances/:id', need('rh', 'w'), wrap(async (req, res) => {
  await q('DELETE FROM avance WHERE id = ?', [req.params.id]);
  await audit(req, 'AVANCE', `Avance ${req.params.id} supprimée`);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ Salaires */
router.get('/rh/salaires', need('rh'), wrap(async (req, res) => {
  const mois = Number(req.query.mois) || new Date().getMonth() + 1;
  const annee = Number(req.query.annee) || new Date().getFullYear();
  res.json({ rows: await q(`SELECT s.*, e.nom, e.fonction FROM salaire s JOIN employes e ON e.id = s.matricule WHERE s.mois = ? AND s.annee = ? ORDER BY e.nom`, [mois, annee]) });
}));

router.post('/rh/salaires/calculer', need('rh', 'w'), wrap(async (req, res) => {
  const d = z.object({
    matricule: z.string().min(1), mois: z.coerce.number().int().min(1).max(12), annee: z.coerce.number().int().min(2000).max(2100),
    prime: z.coerce.number().int().min(0).default(0), indemnites: z.coerce.number().int().min(0).default(0),
    indemnite_np: z.coerce.number().int().min(0).default(0), anciennete: z.coerce.number().int().min(0).default(0),
  }).parse(req.body);
  const [emp] = await q('SELECT salaire FROM employes WHERE id = ?', [d.matricule]);
  if (!emp) throw httpError(404, 'Employé introuvable');
  const [{ av }] = await q('SELECT COALESCE(SUM(montant),0) av FROM avance WHERE matricule = ? AND mois = ? AND annee = ?', [d.matricule, d.mois, d.annee]);
  const p = computePayroll({ base: emp.salaire, ...d, avance: Number(av) });
  await q(
    `INSERT INTO salaire (matricule, mois, annee, date_salaire, montant_brut, prime, indemnites, indemnite_np, avance, its, cnss, anciennete, salaire_impo, salaire_net, fssp, users)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE date_salaire=VALUES(date_salaire), montant_brut=VALUES(montant_brut), prime=VALUES(prime), indemnites=VALUES(indemnites),
       indemnite_np=VALUES(indemnite_np), avance=VALUES(avance), its=VALUES(its), cnss=VALUES(cnss), anciennete=VALUES(anciennete),
       salaire_impo=VALUES(salaire_impo), salaire_net=VALUES(salaire_net), fssp=VALUES(fssp), users=VALUES(users)`,
    [d.matricule, d.mois, d.annee, today(), p.montant_brut, p.prime, p.indemnites, p.indemnite_np, p.avance, p.its, p.cnss, p.anciennete, p.salaire_impo, p.salaire_net, p.fssp, req.user.username]);
  await audit(req, 'SALAIRE', `Salaire ${d.mois}/${d.annee} calculé pour l'employé ${d.matricule}`);
  res.status(201).json({ ok: true, salaire: p });
}));

router.delete('/rh/salaires', need('rh', 'w'), wrap(async (req, res) => {
  await q('DELETE FROM salaire WHERE matricule = ? AND mois = ? AND annee = ?', [String(req.query.matricule), Number(req.query.mois), Number(req.query.annee)]);
  await audit(req, 'SALAIRE', `Salaire supprimé (${req.query.matricule} ${req.query.mois}/${req.query.annee})`);
  res.json({ ok: true });
}));

export default router;
