import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHead, Field } from '../components/ui.jsx';

const FIELDS = [['nom_ecole', 'Nom du cabinet / de la clinique', true], ['ministere_pays', 'Ministère / pays (en-tête officiel)', true], ['devise_ecole', 'Mentions légales (agrément, NIF, RCCM…)', true], ['adresse_ecole', 'Adresse'], ['ville', 'Ville'], ['tel_ecole', 'Téléphone'], ['email_ecole', 'E-mail'], ['fonction', 'Fonction du signataire']];

function ImagePicker({ label, value, onChange }) {
  const ref = useRef();
  const pick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) return toast.error('Format accepté : PNG ou JPEG');
    if (file.size > 900_000) return toast.error('Image trop lourde (900 Ko maximum)');
    const r = new FileReader(); r.onload = () => onChange(r.result); r.readAsDataURL(file);
  };
  return (
    <Field label={label}>
      <div className="row">
        <div style={{ width: 96, height: 96, borderRadius: 16, border: '1px dashed var(--border)', display: 'grid', placeItems: 'center', background: 'var(--surface-2)', overflow: 'hidden' }}>
          {value ? <img src={value} alt="" style={{ maxWidth: '100%', maxHeight: '100%' }} /> : <ImagePlus className="muted" />}
        </div>
        <button className="btn sm" onClick={() => ref.current.click()}>Choisir…</button>
        {value && <button className="btn sm" onClick={() => onChange(null)}><Trash2 size={14} /></button>}
        <input ref={ref} type="file" accept="image/png,image/jpeg" hidden onChange={pick} />
      </div>
    </Field>
  );
}

export default function Parametres() {
  const { entete, loadEntete } = useAuth();
  const [v, setV] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (entete) setV({ ...entete }); }, [entete]);
  async function save() {
    setBusy(true);
    try {
      const body = Object.fromEntries([...FIELDS.map(([k]) => k), 'logo', 'cachet'].map((k) => [k, v[k] ?? null]));
      await run(api.put('/entete', body), { success: 'Paramètres enregistrés ✔' });
      loadEntete();
    } catch { /* toast */ } finally { setBusy(false); }
  }
  return (<>
    <PageHead title="Paramètres du cabinet" subtitle="Identité utilisée dans l’en-tête de tous les documents imprimés.">
      <button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : <Save size={16} />}Enregistrer</button>
    </PageHead>
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="card"><h3>Informations</h3><div className="form-grid">
        {FIELDS.map(([k, l, wide]) => <Field key={k} label={l} className={wide ? 'span2' : ''}><input className="input" value={v[k] || ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>)}</div></div>
      <div className="card"><h3>Images</h3><div className="grid">
        <ImagePicker label="Logo (PNG / JPEG)" value={v.logo} onChange={(x) => setV({ ...v, logo: x })} />
        <ImagePicker label="Cachet / signature" value={v.cachet} onChange={(x) => setV({ ...v, cachet: x })} /></div></div>
    </div>
  </>);
}
