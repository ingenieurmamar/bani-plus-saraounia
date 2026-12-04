import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Printer, Receipt, FileBarChart, Users2, Wallet, Package, ScrollText, ShieldCheck, HandCoins, Boxes } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { MONTHS, todayIso } from '../lib/format.js';
import { PageHead, Modal, Field, useFetch } from '../components/ui.jsx';

const first = () => todayIso().slice(0, 8) + '01';
const now = new Date();

/** Catalogue des états : type, titre, icône, paramètres demandés. */
const REPORTS = [
  { group: 'Activité & recettes', items: [
    { type: 'bordereau', title: 'Bordereau journalier', icon: Receipt, params: [['date', 'date', todayIso()], ['user', 'user']] },
    { type: 'audit-recettes', title: 'Audit des recettes', icon: FileBarChart, params: [['debut', 'date', first()], ['fin', 'date', todayIso()]] },
    { type: 'audit-assurances', title: 'Audit des assurances', icon: ShieldCheck, params: [['debut', 'date', first()], ['fin', 'date', todayIso()]] },
    { type: 'audit-vacataires', title: 'Audit des vacations', icon: HandCoins, params: [['debut', 'date', first()], ['fin', 'date', todayIso()]] },
    { type: 'impayes', title: 'Situation des impayés', icon: Wallet, params: [['debut', 'date', '2020-01-01'], ['fin', 'date', todayIso()]] },
  ] },
  { group: 'Caisse & personnel', items: [
    { type: 'bilan', title: 'Bilan de caisse mensuel', icon: Wallet, params: [['mois', 'mois', now.getMonth() + 1], ['annee', 'annee', now.getFullYear()]] },
    { type: 'etat-salaires', title: 'État des salaires', icon: Users2, params: [['mois', 'mois', now.getMonth() + 1], ['annee', 'annee', now.getFullYear()]] },
    { type: 'employes', title: 'Liste du personnel', icon: Users2, params: [['categorie', 'text']] },
  ] },
  { group: 'Pharmacie & matériel', items: [
    { type: 'stock', title: 'État du stock', icon: Package, params: [] },
    { type: 'produits', title: 'Liste des produits', icon: Package, params: [] },
    { type: 'ajouts', title: 'Entrées du jour', icon: Package, params: [['date', 'date', todayIso()]] },
    { type: 'sorties', title: 'Sorties du jour', icon: Package, params: [['date', 'date', todayIso()]] },
    { type: 'inventaire', title: 'Inventaire du matériel', icon: Boxes, params: [] },
  ] },
  { group: 'Sécurité', items: [
    { type: 'logs', title: 'Journal d’activité', icon: ScrollText, params: [['user', 'user'], ['debut', 'date', first()], ['fin', 'date', todayIso()]], admin: true },
  ] },
];
const LABELS = { date: 'Date', debut: 'Du', fin: 'Au', mois: 'Mois', annee: 'Année', user: 'Utilisateur', categorie: 'Catégorie (optionnel)' };

export default function Impressions() {
  const nav = useNavigate();
  const { user } = useAuth();
  const [sel, setSel] = useState(null);
  const [vals, setVals] = useState({});
  const users = useFetch(() => (user.role === 'Administrateur' ? api.get('/utilisateurs') : Promise.resolve({ rows: [{ username: user.username, nom: user.nom }] })));

  const open = (r) => { setSel(r); setVals(Object.fromEntries(r.params.map(([k, t, d]) => [k, t === 'user' ? user.username : d ?? '']))); };
  const go = () => { nav(`/print/${sel.type}?${new URLSearchParams(Object.entries(vals).filter(([, v]) => v !== '')).toString()}`); };

  return (<>
    <PageHead title="Impressions" subtitle="États et documents prêts à imprimer (reçus et ordonnances : depuis le dossier de consultation)." />
    <div className="grid" style={{ gap: 22 }}>
      {REPORTS.map((g, gi) => {
        const items = g.items.filter((i) => !i.admin || user.role === 'Administrateur');
        if (!items.length) return null;
        return (
          <div key={g.group}>
            <h3 className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 10 }}>{g.group}</h3>
            <div className="grid g4">
              {items.map((r, i) => (
                <motion.button key={r.type} className="card" style={{ textAlign: 'left', cursor: 'pointer', display: 'flex', gap: 12, alignItems: 'center' }}
                  initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: gi * 0.05 + i * 0.04 }} whileHover={{ y: -4, boxShadow: 'var(--shadow-lg)' }} whileTap={{ scale: 0.98 }}
                  onClick={() => (r.params.length ? open(r) : nav(`/print/${r.type}`))}>
                  <span className="avatar"><r.icon size={18} /></span><b style={{ flex: 1 }}>{r.title}</b><Printer size={16} className="muted" />
                </motion.button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
    <Modal open={!!sel} onClose={() => setSel(null)} title={sel?.title} footer={<><button className="btn" onClick={() => setSel(null)}>Annuler</button><button className="btn primary" onClick={go}><Printer size={16} />Aperçu & impression</button></>}>
      {sel && <div className="form-grid">{sel.params.map(([k, t]) => (
        <Field key={k} label={LABELS[k]}>
          {t === 'mois' ? <select className="input" value={vals[k]} onChange={(e) => setVals({ ...vals, [k]: e.target.value })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
            : t === 'user' ? <select className="input" value={vals[k]} onChange={(e) => setVals({ ...vals, [k]: e.target.value })}>{user.role === 'Administrateur' && sel.type === 'logs' && <option value="">Tous</option>}{users.data?.rows.map((u) => <option key={u.username} value={u.username}>{u.nom} ({u.username})</option>)}</select>
            : <input className="input" type={t === 'date' ? 'date' : t === 'annee' ? 'number' : 'text'} value={vals[k]} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} />}
        </Field>))}</div>}
    </Modal>
  </>);
}
