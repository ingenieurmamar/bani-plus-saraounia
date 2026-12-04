import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Trash2, Save, Printer, Search } from 'lucide-react';
import { api, qs, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHead, Tabs, Field } from '../components/ui.jsx';
import CrudPage from '../components/CrudPage.jsx';

export default function Laboratoire() {
  const [tab, setTab] = useState('saisie');
  return (
    <>
      <PageHead title="Laboratoire" subtitle="Saisie des résultats d’analyses et référentiel des examens." />
      <Tabs id="labo" value={tab} onChange={setTab} tabs={[{ key: 'saisie', label: 'Résultats d’analyses' }, { key: 'ref', label: 'Référentiel des examens' }]} />
      {tab === 'saisie' ? <Saisie /> : (
        <CrudPage endpoint="/labo-referentiel" module="labo" pk="libelle" noun="examen"
          columns={[{ key: 'libelle', label: 'Examen' }, { key: 'valeur_usuelle', label: 'Valeurs usuelles' }]}
          fields={[{ key: 'libelle', label: 'Examen', required: true, readOnlyOnEdit: true, span2: true }, { key: 'valeur_usuelle', label: 'Valeurs usuelles', span2: true }]} />
      )}
    </>
  );
}

function Saisie() {
  const { can, user } = useAuth();
  const nav = useNavigate();
  const [dossier, setDossier] = useState('');
  const [loaded, setLoaded] = useState(null);
  const [items, setItems] = useState([]);
  const [ref, setRef] = useState([]);
  const [pick, setPick] = useState('');
  const [meta, setMeta] = useState({ medecin: '', laborantin: user.nom });
  const [busy, setBusy] = useState(false);
  const w = can('labo', 'w');

  useEffect(() => { api.get('/labo-referentiel?limit=500').then((r) => setRef(r.rows)).catch(() => {}); }, []);

  async function load() {
    const id = dossier.trim();
    if (!id) return toast.error('Saisissez un numéro de dossier (ex. 12/26)');
    try {
      await api.get(`/consultations/detail${qs({ id })}`);
      const r = await api.get(`/analyses${qs({ dossier: id })}`);
      setItems(r.rows.map((x) => ({ libelle: x.libelle, valeur: x.valeur, resultat: x.resultat })));
      if (r.rows[0]) setMeta({ medecin: r.rows[0].medecin, laborantin: r.rows[0].laborantin });
      setLoaded(id);
    } catch (e) { toast.error(e.message); setLoaded(null); }
  }
  const add = () => {
    const x = ref.find((r) => r.libelle === pick);
    if (!x || items.some((i) => i.libelle === x.libelle)) return setPick('');
    setItems([...items, { libelle: x.libelle, valeur: x.valeur_usuelle || '', resultat: '' }]); setPick('');
  };
  async function save() {
    if (!items.length) return toast.error('Aucune analyse à enregistrer');
    setBusy(true);
    try { await run(api.put('/analyses', { dossier: loaded, ...meta, items }), { success: 'Résultats enregistrés 🧪' }); } catch { /* toast */ } finally { setBusy(false); }
  }

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="card row">
        <div className="input-icon" style={{ flex: '1 1 220px', maxWidth: 300 }}><Search size={16} /><input className="input" placeholder="N° de dossier (ex. 12/26)" value={dossier} onChange={(e) => setDossier(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} /></div>
        <button className="btn primary" onClick={load}>Charger le dossier</button>
      </div>
      {loaded && (
        <div className="card">
          <h3>Dossier {loaded}</h3>
          <div className="form-grid" style={{ marginBottom: 14 }}>
            <Field label="Médecin prescripteur"><input className="input" value={meta.medecin} disabled={!w} onChange={(e) => setMeta({ ...meta, medecin: e.target.value })} /></Field>
            <Field label="Laborantin"><input className="input" value={meta.laborantin} disabled={!w} onChange={(e) => setMeta({ ...meta, laborantin: e.target.value })} /></Field>
          </div>
          {w && <div className="row" style={{ marginBottom: 12 }}>
            <select className="input" style={{ flex: 1 }} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Ajouter une analyse…</option>{ref.map((r) => <option key={r.libelle}>{r.libelle}</option>)}</select>
            <button className="btn" disabled={!pick} onClick={add}><Plus size={16} />Ajouter</button></div>}
          <div className="table-wrap"><table className="table"><thead><tr><th>Analyse</th><th>Résultat</th><th>Valeurs usuelles</th>{w && <th />}</tr></thead>
            <tbody>{items.map((it, i) => (
              <tr key={it.libelle}><td><b>{it.libelle}</b></td>
                <td><input className="input" value={it.resultat} disabled={!w} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, resultat: e.target.value } : x))} /></td>
                <td className="muted">{it.valeur}</td>
                {w && <td><button className="btn icon sm" onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 size={14} /></button></td>}</tr>))}</tbody></table></div>
          <div className="row" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => nav(`/print/labo?id=${encodeURIComponent(loaded)}`)}><Printer size={16} />Imprimer</button>
            {w && <button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : <Save size={16} />}Enregistrer</button>}
          </div>
        </div>
      )}
    </div>
  );
}
