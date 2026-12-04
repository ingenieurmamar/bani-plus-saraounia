import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { dateFr, todayIso } from '../lib/format.js';
import { PageHead, Tabs, Modal, Field, Badge, Skeleton, Empty, useFetch } from '../components/ui.jsx';
import CrudPage from '../components/CrudPage.jsx';

export default function Assurances() {
  const [tab, setTab] = useState('conv');
  return (<>
    <PageHead title="Assurances & entreprises" subtitle="Conventions, taux de prise en charge et facturation." />
    <Tabs id="ass" value={tab} onChange={setTab} tabs={[{ key: 'conv', label: 'Conventions' }, { key: 'fact', label: 'Factures' }]} />
    {tab === 'conv' ? (
      <CrudPage endpoint="/assurances" module="assurances" noun="convention" defaults={{ taux_cli: 20, taux_assure: 80 }}
        columns={[{ key: 'nom', label: 'Entreprise / profil' }, { key: 'assurance', label: 'Assureur' }, { key: 'taux_cli', label: 'Part patient', render: (r) => <Badge tone="amber">{r.taux_cli}%</Badge> }, { key: 'taux_assure', label: 'Part assureur', render: (r) => <Badge tone="green">{r.taux_assure}%</Badge> }]}
        fields={[{ key: 'nom', label: 'Entreprise / profil', required: true }, { key: 'assurance', label: 'Assureur', required: true }, { key: 'taux_cli', label: 'Part patient (%)', type: 'number', required: true }, { key: 'taux_assure', label: 'Part assureur (%)', type: 'number', required: true }]}
        beforeSave={(b) => ({ ...b, taux_assure: 100 - Number(b.taux_cli) })} />
    ) : <Factures />}
  </>);
}

function Factures() {
  const { can } = useAuth(); const nav = useNavigate();
  const { data, loading, reload } = useFetch(() => api.get('/factures'));
  const ass = useFetch(() => api.get('/assurances?limit=500'));
  const [f, setF] = useState(null);
  const assureurs = [...new Set((ass.data?.rows || []).map((a) => a.assurance))].filter((a) => a && a !== 'Aucun');
  async function save() {
    if (!f.profil) return toast.error('Choisissez un assureur');
    try { const r = await run(api.post('/factures', f), { success: 'Facture générée 🧾' }); setF(null); reload(); nav(`/print/facture?id=${r.id}`); } catch { /* toast */ }
  }
  return (<>
    <div className="row" style={{ marginBottom: 14 }}><div className="spacer" />{can('assurances', 'w') && <button className="btn primary" onClick={() => setF({ profil: '', debut: todayIso().slice(0, 8) + '01', fin: todayIso() })}><FilePlus2 size={16} />Nouvelle facture</button>}</div>
    {loading && !data ? <Skeleton /> : !data?.rows.length ? <div className="card"><Empty text="Aucune facture émise" /></div> : (
      <div className="table-wrap"><table className="table stack"><thead><tr><th>N°</th><th>Assureur</th><th>Période</th><th>Émise le</th><th /></tr></thead>
        <tbody>{data.rows.map((r) => <tr key={r.id}><td data-label="N°"><b>00{r.id}</b></td><td data-label="Assureur">{r.profil}</td><td data-label="Période">{dateFr(r.debut)} → {dateFr(r.fin)}</td><td data-label="Émise le">{dateFr(r.date_facture)}</td>
          <td className="actions-cell"><div className="actions"><button className="btn sm" onClick={() => nav(`/print/facture?id=${r.id}`)}><Printer size={14} />Imprimer</button></div></td></tr>)}</tbody></table></div>)}
    <Modal open={!!f} onClose={() => setF(null)} title="Nouvelle facture d’assurance" footer={<><button className="btn" onClick={() => setF(null)}>Annuler</button><button className="btn primary" onClick={save}>Générer</button></>}>
      {f && <div className="form-grid"><Field label="Assureur *" className="span2"><select className="input" value={f.profil} onChange={(e) => setF({ ...f, profil: e.target.value })}><option value="">— Choisir —</option>{assureurs.map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Du"><input className="input" type="date" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} /></Field>
        <Field label="Au"><input className="input" type="date" value={f.fin} onChange={(e) => setF({ ...f, fin: e.target.value })} /></Field></div>}
    </Modal></>);
}
