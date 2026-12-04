import express from 'express';
import { q } from '../db.js';
import { audit } from '../audit.js';
import { need, wrap, httpError } from '../middleware.js';
import { bilanData } from './management.js';

/** Données des états imprimables (équivalents des requêtes des fichiers .jrxml du dossier REPORT). */
const router = express.Router();
router.use(need('impressions'));

const D = (v, d) => (/^\d{4}-\d{2}-\d{2}/.test(v || '') ? String(v).slice(0, 10) : d);
const today = () => new Date().toISOString().slice(0, 10);

function report(name, domaineLog, fn) {
  router.get('/' + name, wrap(async (req, res) => {
    const data = await fn(req.query, req);
    await audit(req, 'IMPRESSION', `${domaineLog} imprimé`);
    res.json({ data });
  }));
}

// Dossier complet : reçu, fiche médicale, certificat, examen, ordonnances, résultats labo
report('dossier', 'Dossier patient', async ({ id }) => {
  const lignes = await q(
    `SELECT t.*, p.categorie FROM traitements t LEFT JOIN prestations p ON p.designation = t.id_prestation
      WHERE t.id_dossier = ? ORDER BY t.id_prestation`, [id]);
  if (!lignes.length) throw httpError(404, 'Dossier introuvable');
  const [client] = await q(
    `SELECT c.*, a.assurance AS assureur FROM clients c LEFT JOIN assurances a ON a.nom = c.profil WHERE c.id = ? LIMIT 1`, [lignes[0].id_cli]);
  const [medecin] = await q('SELECT nom, fonction FROM employes WHERE id = ?', [lignes[0].id_medecin]);
  const reglements = await q('SELECT * FROM reglements WHERE id_dossier = ? ORDER BY date_reglement, id', [id]);
  const prescriptions = await q('SELECT * FROM prescription WHERE id_cli = ? ORDER BY id', [id]);
  const analyses = await q('SELECT * FROM analyse WHERE id_cli = ? ORDER BY libelle', [id]);
  return { id, client, medecin, lignes, reglements, prescriptions, analyses };
});

report('facture', 'Facture assurance', async ({ id }) => {
  const [f] = await q('SELECT * FROM facture WHERE id = ?', [id]);
  if (!f) throw httpError(404, 'Facture introuvable');
  const lignes = await q(
    `SELECT c.nom, c.profil AS entreprise, a.taux_assure, t.id_dossier, t.id_prestation, t.id_date, t.unite, t.tarif, t.montant, t.part_cli, t.part_assurance
       FROM traitements t JOIN clients c ON c.id = t.id_cli JOIN assurances a ON a.nom = c.profil
      WHERE a.assurance = ? AND t.id_date BETWEEN ? AND ? ORDER BY c.profil, t.id_date, t.id_dossier`, [f.profil, f.debut, f.fin]);
  return { facture: f, lignes };
});

report('audit-assurances', 'Audit assurances', async (p) => {
  const debut = D(p.debut, today()); const fin = D(p.fin, today());
  return { debut, fin, lignes: await q(
    `SELECT t.id_date, t.id_dossier, t.id_prestation, t.tarif, SUM(t.unite) AS quantite, SUM(t.part_assurance) AS part_assurance, t.taux_cli,
            a.nom AS entreprise, a.assurance, a.taux_assure, c.nom AS nom_cli
       FROM traitements t JOIN clients c ON c.id = t.id_cli JOIN assurances a ON a.nom = c.profil
      WHERE a.nom <> 'Personnel' AND t.id_date BETWEEN ? AND ?
      GROUP BY t.id_prestation, t.id_date, t.id_dossier, t.tarif, t.taux_cli, a.nom, a.assurance, a.taux_assure, c.nom
      ORDER BY a.assurance, a.nom, t.id_date`, [debut, fin]) };
});

report('audit-recettes', 'Audit recettes', async (p) => {
  const debut = D(p.debut, today()); const fin = D(p.fin, today());
  return { debut, fin, lignes: await q(
    `SELECT t.id_date, p.categorie, t.id_prestation, t.tarif, SUM(t.unite) AS quantite, SUM(t.montant) AS total,
            SUM(t.part_assurance) AS part_assurance, SUM(t.part_cli) AS part_cli, SUM(t.remise) AS remise
       FROM traitements t JOIN prestations p ON p.designation = t.id_prestation
      WHERE t.id_date BETWEEN ? AND ?
      GROUP BY t.id_date, p.categorie, t.id_prestation, t.tarif ORDER BY t.id_date, p.categorie`, [debut, fin]) };
});

report('audit-vacataires', 'Audit vacations', async (p) => {
  const debut = D(p.debut, today()); const fin = D(p.fin, today());
  return { debut, fin, lignes: await q(
    `SELECT t.id_date, t.id_dossier, t.id_prestation, t.tarif, SUM(t.unite) AS quantite, SUM(t.montant) AS brut,
            SUM(t.part_vacataire) AS part_vacataire, SUM(t.part_bic) AS part_bic, e.nom AS nom_employe, c.nom AS nom_cli
       FROM traitements t JOIN employes e ON e.id = t.id_medecin JOIN clients c ON c.id = t.id_cli
      WHERE e.categorie LIKE '%ac%' AND t.id_date BETWEEN ? AND ?
      GROUP BY t.id_date, t.id_medecin, t.id_prestation, t.id_dossier, t.tarif, e.nom, c.nom
      ORDER BY e.nom, t.id_date`, [debut, fin]) };
});

report('bordereau', 'Bordereau journalier', async (p, req) => {
  const date = D(p.date, today()); const user = p.user || req.user.username;
  return { date, user, lignes: await q(
    `SELECT c.id, c.nom, COALESCE(a.taux_cli, 100) AS taux, COALESCE(T.brut,0) AS brut, COALESCE(T.remise,0) AS remise,
            COALESCE(T.assure,0) AS assure, T.part_cli, R.paye AS regle
       FROM clients c
       JOIN (SELECT id_cli, SUM(montant) paye FROM reglements WHERE users = ? AND date_reglement = ? GROUP BY id_cli) R ON R.id_cli = c.id
       LEFT JOIN (SELECT id_cli, SUM(montant) brut, SUM(remise) remise, SUM(part_assurance) assure, SUM(part_cli) part_cli
                    FROM traitements
                   WHERE id_dossier IN (SELECT id_dossier FROM reglements WHERE users = ? AND date_reglement = ?)
                   GROUP BY id_cli) T ON T.id_cli = c.id
       LEFT JOIN (SELECT nom, MAX(taux_cli) AS taux_cli FROM assurances GROUP BY nom) a ON a.nom = c.profil
      ORDER BY c.id`, [user, date, user, date]) };
});

report('impayes', 'Situation des impayés', async (p) => {
  const debut = D(p.debut, '2000-01-01'); const fin = D(p.fin, today());
  return { debut, fin, lignes: await q(
    `SELECT c.id AS id_cli, c.nom, MIN(t.id_date) AS id_date, SUM(t.part_cli) AS total_cli, SUM(t.part_assurance) AS total_assure,
            SUM(COALESCE(r.regle,0)) AS total_regle, SUM(t.part_cli - COALESCE(r.regle,0)) AS reste
       FROM (SELECT id_dossier, id_cli, MIN(id_date) AS id_date, SUM(part_cli) AS part_cli, SUM(part_assurance) AS part_assurance
               FROM traitements WHERE id_date BETWEEN ? AND ? GROUP BY id_dossier, id_cli) t
       JOIN clients c ON c.id = t.id_cli
       LEFT JOIN (SELECT id_dossier, SUM(montant) AS regle FROM reglements GROUP BY id_dossier) r ON r.id_dossier = t.id_dossier
      WHERE t.part_cli > COALESCE(r.regle,0)
      GROUP BY c.id, c.nom ORDER BY id_date`, [debut, fin]) };
});

report('bulletin', 'Bulletin de salaire', async ({ matricule, mois, annee }) => {
  const [r] = await q(`SELECT s.*, e.nom, e.fonction, e.salaire FROM salaire s JOIN employes e ON e.id = s.matricule WHERE s.matricule = ? AND s.mois = ? AND s.annee = ?`, [matricule, mois, annee]);
  if (!r) throw httpError(404, 'Bulletin introuvable');
  return r;
});

report('etat-salaires', 'État des salaires', async ({ mois, annee }) => ({
  mois: Number(mois), annee: Number(annee),
  lignes: await q(`SELECT s.*, e.nom, e.fonction FROM salaire s JOIN employes e ON e.id = s.matricule WHERE s.mois = ? AND s.annee = ? ORDER BY e.nom`, [mois, annee]),
}));

report('avance', 'Décharge avance', async ({ id }) => {
  const [r] = await q('SELECT a.*, e.nom, e.fonction, e.salaire FROM avance a JOIN employes e ON e.id = a.matricule WHERE a.id = ?', [id]);
  if (!r) throw httpError(404, 'Avance introuvable');
  return r;
});

report('piece', 'Pièce de caisse', async ({ id, type }) => {
  const [r] = await q('SELECT * FROM decharge_c WHERE id_piece = ? AND type_piece = ?', [id, type]);
  if (!r) throw httpError(404, 'Pièce introuvable');
  return r;
});

report('bilan', 'Bilan de caisse', async ({ mois, annee }) => bilanData(Number(mois), Number(annee)));

report('employes', 'Liste du personnel', async ({ categorie }) => ({
  categorie, lignes: await q('SELECT id, nom, fonction, sexe, categorie, tel, specialite FROM employes WHERE (? = "" OR categorie = ?) ORDER BY nom', [categorie || '', categorie || '']),
}));

report('inventaire', 'Inventaire matériel', async () => ({ lignes: await q('SELECT * FROM materiel ORDER BY ordre, id') }));
report('stock', 'État du stock', async () => ({ lignes: await q(`SELECT s.* FROM stock s JOIN (SELECT produit, MAX(date_stock) d FROM stock GROUP BY produit) m ON m.produit = s.produit AND m.d = s.date_stock ORDER BY s.reste DESC`) }));
report('produits', 'Liste des produits', async () => ({ lignes: await q('SELECT * FROM produit ORDER BY nom') }));
report('ajouts', 'Liste des entrées stock', async ({ date }) => ({ date: D(date, today()), lignes: await q('SELECT * FROM ajouts WHERE date_ajout = ? ORDER BY produit', [D(date, today())]) }));
report('sorties', 'Liste des sorties stock', async ({ date }) => ({ date: D(date, today()), lignes: await q('SELECT * FROM sorties WHERE date_sortie = ? ORDER BY produit', [D(date, today())]) }));
report('logs', "Journal d'activité", async ({ user, debut, fin }) => ({
  debut: D(debut, today()), fin: D(fin, today()),
  lignes: await q('SELECT * FROM logs WHERE (? = "" OR users = ?) AND date_heure BETWEEN ? AND ? ORDER BY date_heure DESC LIMIT 2000', [user || '', user || '', `${D(debut, today())} 00:00:00`, `${D(fin, today())} 23:59:59`]),
}));

export default router;