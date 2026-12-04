import { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Trash2, Printer, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, qs, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { money, dateFr, MONTHS, todayIso } from '../lib/format.js';
import { PageHead, Tabs, Modal, Field, Badge, Skeleton, Empty, StatCard, Confirm, useFetch } from '../components/ui.jsx';
import CrudPage from '../components/CrudPage.jsx';

export default function Finance() {
  const [tab, setTab] = useState('caisse');
  return (
    <>
      <PageHead title="Caisse & finances" subtitle="Pièces de caisse, bilan mensuel, comptes et banques." />
      <Tabs id="fin" value={tab} onChange={setTab} tabs={[{ key: 'caisse', label: 'Pièces de caisse' }, { key: 'bilan', label: 'Bilan mensuel' }, { key: 'comptes', label: 'Comptes' }, { key: 'banques', label: 'Banques' }]} />
      {tab === 'caisse' && <Pieces />}
      {tab === 'bilan' && <Bilan />}
      {tab === 'comptes' && <CrudPage endpoint="/finance/comptes" module="finance" noun="compte"
        columns={[{ key: 'intitule', label: 'Intitulé' }, { key: 'type', label: 'Type', render: (r) => <Badge tone={r.type === 'Recette' ? 'green' : 'red'}>{r.type}</Badge> }]}
        fields={[{ key: 'intitule', label: 'Intitulé', required: true, span2: true }, { key: 'type', label: 'Type', required: true, options: ['Recette', 'Depense'] }]} />}
      {tab === 'banques' && <CrudPage endpoint="/finance/banques" module="finance" noun="banque"
        columns={[{ key: 'banque', label: 'Banque' }, { key: 'num', label: 'N° de compte' }, { key: 'autre', label: 'Remarque' }]}
        fields={[{ key: 'banque', label: 'Banque', required: true }, { key: 'num', label: 'N° de compte', required: true }, { key: 'autre', label: 'Remarque', span2: true }]} />}
    </>
  );
}

function PeriodPicker({ mois, annee, setMois, setAnnee }) {
  return (
    <div className="row">
      <select className="input" style={{ width: 150 }} value={mois} onChange={(e) => setMois(Number(e.target.value))}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
      <input className="input" style={{ width: 100 }} type="number" value={annee} onChange={(e) => setAnnee(Number(e.target.value))} />
    </div>
  );
}

function Pieces() {
  const { can, user } = useAuth();
  const nav = useNavigate();
  const now = new Date();
  const [mois, setMois] = useState(now.getMonth() + 1);
  const [annee, setAnnee] = useState(now.getFullYear());
  const { data, loading, reload } = useFetch(() => api.get(`/finance/pieces${qs({ mois, annee })}`), [mois, annee]);
  const comptes = useFetch(() => api.get('/finance/comptes?limit=500'));
  const [f, setF] = useState(null);
  const [del, setDel] = useState(null);
  const w = can('finance', 'w');
  const canDel = ['Administrateur', 'Comptable'].includes(user.role);

  async function save() {
    try {
      await run(api.post('/finance/pieces', { ...f, montant_piece: Number(f.montant_piece) }), { success: 'Pièce enregistrée ✔' });
      setF(null); reload();
    } catch { /* toast */ }
  }
  const list = comptes.data?.rows.filter((c) => c.type === f?.type_piece) || [];

  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}>
        <PeriodPicker {...{ mois, annee, setMois, setAnnee }} /><div className="spacer" />
        {w && <><button className="btn" onClick={() => setF({ type_piece: 'Depense', date_piece: todayIso(), intitule_piece: '', beneficiaire_piece: '', montant_piece: '', reference_piece: '' })}><ArrowUpCircle size={16} color="var(--danger)" />Dépense</button>
          <button className="btn primary" onClick={() => setF({ type_piece: 'Recette', date_piece: todayIso(), intitule_piece: '', beneficiaire_piece: '', montant_piece: '', reference_piece: '' })}><ArrowDownCircle size={16} />Recette</button></>}
      </div>
      {loading && !data ? <Skeleton /> : !data?.rows.length ? <div className="card"><Empty text="Aucune pièce sur ce mois" /></div> : (
        <div className="table-wrap"><table className="table stack">
          <thead><tr><th>N° pièce</th><th>Date</th><th>Libellé</th><th>Tiers</th><th className="right">Montant</th><th /></tr></thead>
          <tbody>{data.rows.map((p, i) => (
            <motion.tr key={p.id_piece + p.type_piece} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.02, 0.3) }}>
              <td data-label="N°"><b>{p.id_piece}</b></td><td data-label="Date">{dateFr(p.date_piece)}</td>
              <td data-label="Libellé">{p.intitule_piece}<br /><small className="muted">{p.reference_piece}</small></td><td data-label="Tiers">{p.beneficiaire_piece}</td>
              <td data-label="Montant" className="right mono"><Badge tone={p.type_piece === 'Recette' ? 'green' : 'red'}>{p.type_piece === 'Recette' ? '+' : '−'} {money(p.montant_piece)}</Badge></td>
              <td className="actions-cell"><div className="actions">
                <button className="btn icon sm" onClick={() => nav(`/print/piece?id=${encodeURIComponent(p.id_piece)}&type=${p.type_piece}`)}><Printer size={15} /></button>
                {w && canDel && <button className="btn icon sm" style={{ color: 'var(--danger)' }} onClick={() => setDel(p)}><Trash2 size={15} /></button>}</div></td>
            </motion.tr>))}</tbody></table></div>
      )}
      <Modal open={!!f} onClose={() => setF(null)} title={f?.type_piece === 'Recette' ? 'Nouvelle recette' : 'Nouvelle dépense'}
        footer={<><button className="btn" onClick={() => setF(null)}>Annuler</button><button className="btn primary" onClick={() => { if (!f.intitule_piece || !f.beneficiaire_piece || !Number(f.montant_piece)) return toast.error('Renseignez le compte, le tiers et le montant'); save(); }}>Enregistrer</button></>}>
        {f && <div className="form-grid">
          <Field label="Compte *" className="span2"><select className="input" value={f.intitule_piece} onChange={(e) => setF({ ...f, intitule_piece: e.target.value })}><option value="">— Choisir —</option>{list.map((c) => <option key={c.id}>{c.intitule}</option>)}</select></Field>
          <Field label={f.type_piece === 'Recette' ? 'Déposant *' : 'Bénéficiaire *'}><input className="input" value={f.beneficiaire_piece} onChange={(e) => setF({ ...f, beneficiaire_piece: e.target.value })} /></Field>
          <Field label="Montant (FCFA) *"><input className="input" type="number" min="1" value={f.montant_piece} onChange={(e) => setF({ ...f, montant_piece: e.target.value })} /></Field>
          <Field label="Date"><input className="input" type="date" value={f.date_piece} onChange={(e) => setF({ ...f, date_piece: e.target.value })} /></Field>
          <Field label="Référence"><input className="input" value={f.reference_piece} onChange={(e) => setF({ ...f, reference_piece: e.target.value })} /></Field>
        </div>}
      </Modal>
      <Confirm open={!!del} message={<>Supprimer la pièce <b>{del?.id_piece}</b> ?</>} onClose={() => setDel(null)}
        onConfirm={async () => { try { await run(api.del(`/finance/pieces${qs({ id: del.id_piece, type: del.type_piece })}`), { success: 'Pièce supprimée' }); setDel(null); reload(); } catch { setDel(null); } }} />
    </>
  );
}

function Bilan() {
  const nav = useNavigate();
  const now = new Date();
  const [mois, setMois] = useState(now.getMonth() + 1);
  const [annee, setAnnee] = useState(now.getFullYear());
  const { data, loading } = useFetch(() => api.get(`/finance/bilan${qs({ mois, annee })}`), [mois, annee]);
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}><PeriodPicker {...{ mois, annee, setMois, setAnnee }} /><div className="spacer" />
        <button className="btn" onClick={() => nav(`/print/bilan?mois=${mois}&annee=${annee}`)}><Printer size={16} />Imprimer le bilan</button></div>
      {loading || !data ? <Skeleton /> : (
        <div className="grid g4">
          <StatCard icon={ArrowDownCircle} label="Solde initial" value={data.initial} format={money} />
          <StatCard icon={ArrowDownCircle} label="Recettes du mois" value={data.recettes} format={money} delay={0.06} />
          <StatCard icon={ArrowUpCircle} label="Dépenses du mois" value={data.depenses} format={money} delay={0.12} />
          <StatCard icon={ArrowDownCircle} label="Solde final" value={data.final} format={money} delay={0.18} />
        </div>
      )}
    </>
  );
}
