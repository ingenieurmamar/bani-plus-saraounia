import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { q } from './db.js';
import { authenticate, csrfGuard, blockIfMustChange, errorHandler, notFound } from './middleware.js';
import { crud } from './crud.js';
import { nextCode } from './db.js';
import { pool } from './db.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import clinic from './routes/clinic.js';
import management from './routes/management.js';
import misc from './routes/misc.js';
import reports from './routes/reports.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: { 'upgrade-insecure-requests': null, 'img-src': ["'self'", 'data:'], 'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], 'font-src': ["'self'", 'https://fonts.gstatic.com'] },
  },
  crossOriginEmbedderPolicy: false,
}));

const corsOptions = {
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    const clean = origin.replace(/\/+$/, '');
    if (config.clientOrigins.includes(clean)) return cb(null, true);
    return cb(new Error(`Origine CORS non autorisée : ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(express.json({ limit: '3mb' }));
app.use(cookieParser());
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 400, standardHeaders: true, legacyHeaders: false }));
app.use('/api', csrfGuard);

app.get('/', (req, res) => {
  res.json({ service: 'BANI+ API', ok: true, client: config.clientOrigin });
});

app.get('/api/health', async (req, res) => {
  try { await q('SELECT 1'); res.json({ ok: true }); }
  catch (e) { console.error('[health] DB:', e.code, e.message); res.status(503).json({ ok: false }); }
});

app.use('/api/auth', authRoutes);

// Tout le reste exige une session valide dont le mot de passe n'est pas à renouveler
app.use('/api', authenticate, (req, res, next) => (req.path === '/entete' && req.method === 'GET' ? next() : blockIfMustChange(req, res, next)));

/* CRUD simples (liste blanche de champs, droits par module) */
const cruds = [
  crud({ path: '/patients', table: 'clients', pk: 'id', label: 'PATIENT', module: 'patients',
    fields: { nom: 's!', sexe: 's', tel: 's', age: 'n', profil: 's!', entreprise: 's', autres: 's' },
    search: ['nom', 'id', 'tel'], order: 'date_enreg DESC, id', orderDir: 'DESC',
    autoId: (conn) => nextCode(conn, 'clients', 'id') }),
  crud({ path: '/prestations', table: 'prestations', label: 'PRESTATION', module: 'catalogue',
    fields: { designation: 's!', tarif: 'n!', categorie: 's!', autres: 's' }, search: ['designation', 'categorie'], order: 'designation' }),
  crud({ path: '/assurances', table: 'assurances', label: 'ASSURANCE', module: 'assurances',
    fields: { nom: 's!', assurance: 's!', taux_cli: 'n!', taux_assure: 'n!' }, search: ['nom', 'assurance'], order: 'assurance, nom' }),
  crud({ path: '/employes', table: 'employes', label: 'EMPLOYE', module: 'rh',
    fields: { nom: 's!', fonction: 's', sexe: 's', categorie: 's!', salaire: 'n!', tel: 's!', charge_famille: 'n!', specialite: 's', bic: 's', autres: 's' },
    search: ['nom', 'fonction', 'categorie'], order: 'nom' }),
  crud({ path: '/produits', table: 'produit', pk: 'nom', label: 'PRODUIT', module: 'pharmacie',
    fields: { nom: 's!', prix: 'n!' }, search: ['nom'], order: 'nom' }),
  crud({ path: '/medicaments', table: 'medical', pk: 'nom', label: 'MEDICAMENT', module: 'catalogue',
    fields: { nom: 's!', posologie: 's!', observation: 's' }, search: ['nom'], order: 'nom' }),
  crud({ path: '/labo-referentiel', table: 'labo', pk: 'libelle', label: 'ANALYSE', module: 'labo',
    fields: { libelle: 's!', valeur_usuelle: 's' }, search: ['libelle'], order: 'libelle' }),
  crud({ path: '/materiel', table: 'materiel', label: 'MATERIEL', module: 'inventaire',
    fields: { designation: 's!', categorie: 's!', nbre: 'n!', cout: 'n!', total: 'n!', service: 's!', date_acquis: 'd!', statut: 's!', etat: 's!', ordre: 'n' },
    search: ['designation', 'categorie', 'service'], order: 'ordre, id' }),
  crud({ path: '/finance/comptes', table: 'compte_c', label: 'COMPTE', module: 'finance',
    fields: { intitule: 's!', type: 's!' }, search: ['intitule'], order: 'type, intitule' }),
  crud({ path: '/finance/banques', table: 'banque', label: 'BANQUE', module: 'finance',
    fields: { num: 's!', banque: 's!', autre: 's' }, search: ['banque', 'num'], order: 'banque' }),
];
for (const c of cruds) app.use('/api' + c.path, c.router);

app.use('/api/utilisateurs', userRoutes);
app.use('/api/reports', reports);
app.use('/api', clinic);
app.use('/api', management);
app.use('/api', misc);

// En production hors Vercel, le serveur sert aussi l'application React compilée
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (!process.env.VERCEL && fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '7d', index: false }));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use('/api', notFound);
app.use(errorHandler);

if (!process.env.VERCEL) {
  const server = app.listen(config.port, () => console.log(`✔ BANI+ API prête sur http://localhost:${config.port}`));
  const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

export default app;
