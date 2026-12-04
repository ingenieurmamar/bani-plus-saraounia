import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calculator, Printer, Trash2, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, qs, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { money, dateFr, MONTHS, todayIso } from '../lib/format.js';
import { PageHead, Tabs, Modal, Field, Badge, Skeleton, Empty, useFetch } from '../components/ui.jsx';
import CrudPage from '../components/CrudPage.jsx';

export default function RH() {
  const [tab, setTab] = useState('employes');
  return (
    <>
      <PageHead title="Personnel & paie" subtitle="Employés, avances sur salaire et bulletins de paie." />
      <Tabs id="rh" value={tab} onChange={setTab} tabs={[{ key: 'employes', label: 'Employés' }, { key: 'avances', label: 'Avances' }, { key: 'salaires', label: 'Salaires' }]} />
      {tab === 'employes' && <CrudPage endpoint="/employes" module="rh" noun="employé" defaults={{ sexe: 'H', categorie: 'Employé', salaire: 0, charge_famille: 0 }}
        columns={[{ key: 'id', label: 'Matricule' }, { key: 'nom', label: 'Nom' }, { key: 'fonction', label: 'Fonction' }, { key: 'categorie', label: 'Catégorie', render: (r) => <Badge>{r.categorie}</Badge> }, { key: 'salaire', label: 'Salaire', align: 'right', render: (r) => money(r.salaire) }, { key: 'tel', label: 'Tél.' }]}
        fields={[{ key: 'nom', label: 'Nom complet', required: true, span2: true }, { key: 'fonction', label: 'Fonction' }, { key: 'specialite', label: 'Spécialité' },
          { key: 'sexe', label: 'Sexe', options: [{ value: 'H', label: 'Homme' }, { value: 'F', label: 'Femme' }] }, { key: 'categorie', label: 'Catégorie', required: true, options: ['Employé', 'Vacataire', 'Médecin', 'Stagiaire'] },
          { key: 'salaire', label: 'Salaire de base (FCFA)', type: 'number', required: true }, { key: 'charge_famille', label: 'Charges de famille', type: 'number' }, { key: 'tel', label: 'Téléphone', required: true }, { key: 'bic', label: 'Soumis au BIC', options: ['Non', 'Oui'] }]} />}
      {tab === 'avances' && <Avances />}
      {tab === 'salaires' && <Salaires />}
    </>
  );
}

function Period({ mois, annee, setMois, setAnnee }) {
  return <div className="row"><select className="input" style={{ width: 150 }} value={mois} onChange={(e) => setMois(+e.target.value)}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select><input className="input" style={{ width: 100 }} type="number" value={annee} onChange={(e) => setAnnee(+e.target.value)} /></div>;
}

function useEmployes() { return useFetch(() => api.get('/employes?limit=500')); }

function Avances() {
  const { can } = useAuth(); const nav = useNavigate(); const now = new Date();
  const [mois, setMois] = useState(now.getMonth() + 1); const [annee, setAnnee] = useState(now.getFullYear());
  const { data, loading, reload } = useFetch(() => api.get(`/rh/avances${qs({ mois, annee })}`), [mois, annee]);
  const emps = useEmployes(); const [f, setF] = useState(null); const w = can('rh', 'w');
  async function save() {
    if (!f.matricule || !Number(f.montant)) return toast.error('Choisissez un employé et un montant');
    try { await run(api.post('/rh/avances', { ...f, montant: Number(f.montant), mois, annee }), { success: 'Avance enregistrée' }); setF(null); reload(); } catch { /* toast */ }
  }
  return (<>
    <div className="row" style={{ marginBottom: 14 }}><Period {...{ mois, annee, setMois, setAnnee }} /><div className="spacer" />{w && <button className="btn primary" onClick={() => setF({ matricule: '', montant: '', date_avance: todayIso() })}><Plus size={16} />Nouvelle avance</button>}</div>
    {loading && !data ? <Skeleton /> : !data?.rows.length ? <div className="card"><Empty text="Aucune avance ce mois" /></div> : (
      <div className="table-wrap"><table className="table stack"><thead><tr><th>Date</th><th>Employé</th><th className="right">Montant</th><th /></tr></thead>
        <tbody>{data.rows.map((a) => <tr key={a.id}><td data-label="Date">{dateFr(a.date_avance)}</td><td data-label="Employé">{a.nom}</td><td data-label="Montant" className="right mono">{money(a.montant)}</td>
          <td className="actions-cell"><div className="actions"><button className="btn icon sm" onClick={() => nav(`/print/avance?id=${a.id}`)}><Printer size={15} /></button>{w && <button className="btn icon sm" style={{ color: 'var(--danger)' }} onClick={async () => { await run(api.del(`/rh/avances/${a.id}`), { success: 'Avance supprimée' }).catch(() => {}); reload(); }}><Trash2 size={15} /></button>}</div></td></tr>)}</tbody></table></div>)}
    <Modal open={!!f} onClose={() => setF(null)} title={`Avance — ${MONTHS[mois - 1]} ${annee}`} footer={<><button className="btn" onClick={() => setF(null)}>Annuler</button><button className="btn primary" onClick={save}>Enregistrer</button></>}>
      {f && <div className="grid"><Field label="Employé *"><select className="input" value={f.matricule} onChange={(e) => setF({ ...f, matricule: e.target.value })}><option value="">— Choisir —</option>{emps.data?.rows.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}</select></Field>
        <Field label="Montant (FCFA) *"><input className="input" type="number" min="1" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
        <Field label="Date"><input className="input" type="date" value={f.date_avance} onChange={(e) => setF({ ...f, date_avance: e.target.value })} /></Field></div>}
    </Modal></>);
}

function Salaires() {
  const { can } = useAuth(); const nav = useNavigate(); const now = new Date();
  const [mois, setMois] = useState(now.getMonth() + 1); const [annee, setAnnee] = useState(now.getFullYear());
  const { data, loading, reload } = useFetch(() => api.get(`/rh/salaires${qs({ mois, annee })}`), [mois, annee]);
  const emps = useEmployes(); const [f, setF] = useState(null); const w = can('rh', 'w');
  const emp = emps.data?.rows.find((e) => String(e.id) === String(f?.matricule));
  async function calc() {
    if (!f.matricule) return toast.error('Choisissez un employé');
    try { await run(api.post('/rh/salaires/calculer', { ...f, mois, annee }), { loading: 'Calcul…', success: 'Salaire calculé 🧮' }); setF(null); reload(); } catch { /* toast */ }
  }
  const tot = (data?.rows || []).reduce((s, r) => s + r.salaire_net, 0);
  return (<>
    <div className="row" style={{ marginBottom: 14 }}><Period {...{ mois, annee, setMois, setAnnee }} /><div className="spacer" />
      {data?.rows.length > 0 && <button className="btn" onClick={() => nav(`/print/etat-salaires?mois=${mois}&annee=${annee}`)}><Printer size={16} />État des salaires</button>}
      {w && <button className="btn primary" onClick={() => setF({ matricule: '', prime: 0, indemnites: 0, indemnite_np: 0, anciennete: 0 })}><Calculator size={16} />Calculer un salaire</button>}</div>
    {loading && !data ? <Skeleton /> : !data?.rows.length ? <div className="card"><Empty text="Aucun salaire calculé ce mois" /></div> : (<>
      <div className="table-wrap"><table className="table stack"><thead><tr><th>Employé</th><th className="right">Base</th><th className="right">CNSS</th><th className="right">ITS</th><th className="right">Avance</th><th className="right">Net</th><th /></tr></thead>
        <tbody>{data.rows.map((s) => <tr key={s.matricule}><td data-label="Employé"><b>{s.nom}</b><br /><small className="muted">{s.fonction}</small></td><td data-label="Base" className="right mono">{money(s.montant_brut)}</td><td data-label="CNSS" className="right mono">{money(s.cnss)}</td><td data-label="ITS" className="right mono">{money(s.its)}</td><td data-label="Avance" className="right mono">{money(s.avance)}</td><td data-label="Net" className="right mono"><b>{money(s.salaire_net)}</b></td>
          <td className="actions-cell"><div className="actions"><button className="btn icon sm" onClick={() => nav(`/print/bulletin?matricule=${s.matricule}&mois=${mois}&annee=${annee}`)}><Printer size={15} /></button>
            {w && <button className="btn icon sm" style={{ color: 'var(--danger)' }} onClick={async () => { await run(api.del(`/rh/salaires${qs({ matricule: s.matricule, mois, annee })}`), { success: 'Salaire supprimé' }).catch(() => {}); reload(); }}><Trash2 size={15} /></button>}</div></td></tr>)}</tbody></table></div>
      <p className="right" style={{ marginTop: 10 }}>Masse salariale nette : <b className="mono">{money(tot)}</b></p></>)}
    <Modal open={!!f} onClose={() => setF(null)} title={`Calcul du salaire — ${MONTHS[mois - 1]} ${annee}`} footer={<><button className="btn" onClick={() => setF(null)}>Annuler</button><button className="btn primary" onClick={calc}>Calculer & enregistrer</button></>}>
      {f && <div className="form-grid"><Field label="Employé *" className="span2"><select className="input" value={f.matricule} onChange={(e) => setF({ ...f, matricule: e.target.value })}><option value="">— Choisir —</option>{emps.data?.rows.map((e) => <option key={e.id} value={e.id}>{e.nom} — {money(e.salaire)}</option>)}</select></Field>
        {[['prime', 'Prime'], ['indemnites', 'Indemnités imposables'], ['indemnite_np', 'Indemnités non imposables'], ['anciennete', 'Prime d’ancienneté']].map(([k, l]) => <Field key={k} label={`${l} (FCFA)`}><input className="input" type="number" min="0" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}
        {emp && <p className="muted span2" style={{ margin: 0 }}>Salaire de base : <b>{money(emp.salaire)}</b>. Les avances du mois sont déduites automatiquement.</p>}</div>}
    </Modal></>);
}
