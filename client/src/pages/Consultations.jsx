import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Trash2, Search, Printer, Banknote, FlaskConical, Pill, Eye, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { api, qs, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { money, dateFr, todayIso } from '../lib/format.js';
import { PageHead, Modal, Field, Badge, Empty, Skeleton, Confirm, useFetch, useDebounced } from '../components/ui.jsx';

export default function Consultations() {
  const { can, user } = useAuth();
  const [debut, setDebut] = useState(todayIso());
  const [fin, setFin] = useState(todayIso());
  const [term, setTerm] = useState('');
  const q = useDebounced(term);
  const list = useFetch(() => api.get(`/consultations${qs({ debut, fin, q })}`), [debut, fin, q]);
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState(null);

  return (
    <>
      <PageHead title="Consultations" subtitle="Dossiers de soins, prestations et règlements.">
        {can('consultations', 'w') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} />Nouvelle consultation</button>}
      </PageHead>
      <div className="row" style={{ marginBottom: 14 }}>
        <div className="input-icon" style={{ flex: '1 1 240px', maxWidth: 360 }}><Search size={16} /><input className="input" placeholder="Patient, n° de dossier…" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
        <Field label="Du"><input className="input" type="date" value={debut} onChange={(e) => setDebut(e.target.value)} /></Field>
        <Field label="Au"><input className="input" type="date" value={fin} onChange={(e) => setFin(e.target.value)} /></Field>
      </div>
      {list.loading && !list.data ? <Skeleton /> : !list.data?.rows.length ? <div className="card"><Empty text="Aucune consultation sur cette période" /></div> : (
        <div className="table-wrap"><table className="table stack">
          <thead><tr><th>Dossier</th><th>Date</th><th>Patient</th><th>Médecin</th><th className="right">Montant</th><th className="right">Part patient</th><th>Règlement</th><th /></tr></thead>
          <tbody>
            {list.data.rows.map((r, i) => {
              const reste = r.part_cli - r.regle;
              return (
                <motion.tr key={r.id_dossier} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i * 0.025, 0.3) }}>
                  <td data-label="Dossier"><b>{r.id_dossier}</b></td>
                  <td data-label="Date">{dateFr(r.date_dossier)}</td>
                  <td data-label="Patient">{r.nom}<br /><small className="muted">{r.profil}</small></td>
                  <td data-label="Médecin">{r.medecin}</td>
                  <td data-label="Montant" className="right mono">{money(r.montant)}</td>
                  <td data-label="Part patient" className="right mono">{money(r.part_cli)}</td>
                  <td data-label="Règlement">{reste <= 0 ? <Badge tone="green">Soldé</Badge> : <Badge tone="amber">Reste {money(reste)}</Badge>}</td>
                  <td className="actions-cell"><div className="actions"><button className="btn sm" onClick={() => setDetail(r.id_dossier)}><Eye size={14} />Ouvrir</button></div></td>
                </motion.tr>
              );
            })}
          </tbody>
        </table></div>
      )}
      <NewConsultation open={creating} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); list.reload(); setDetail(id); }} />
      <Dossier id={detail} onClose={() => { setDetail(null); list.reload(); }} />
    </>
  );
}

/* ---------------------------------------------------------------- Nouvelle consultation */
function NewConsultation({ open, onClose, onCreated }) {
  const [patients, setPatients] = useState([]);
  const [term, setTerm] = useState('');
  const dq = useDebounced(term);
  const [patient, setPatient] = useState(null);
  const [medecins, setMedecins] = useState([]);
  const [prestations, setPrestations] = useState([]);
  const [medecin, setMedecin] = useState('');
  const [lignes, setLignes] = useState([]);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPatient(null); setLignes([]); setTerm(''); setPick('');
    api.get('/employes?limit=500').then((r) => { const m = r.rows.filter((e) => /m[ée]d|doct|dr|ophtal|gyn|chirurg|vac|inf/i.test(`${e.fonction} ${e.categorie}`)); setMedecins(m.length ? m : r.rows); }).catch(() => {});
    api.get('/prestations?limit=500').then((r) => setPrestations(r.rows)).catch(() => {});
  }, [open]);
  useEffect(() => { if (open && dq.length > 1) api.get(`/patients?limit=6&q=${encodeURIComponent(dq)}`).then((r) => setPatients(r.rows)).catch(() => {}); else setPatients([]); }, [dq, open]);

  const total = useMemo(() => lignes.reduce((s, l) => s + l.tarif * l.unite, 0), [lignes]);
  const addLigne = () => {
    const p = prestations.find((x) => x.designation === pick);
    if (!p) return;
    setLignes((ls) => ls.some((l) => l.designation === p.designation) ? ls.map((l) => l.designation === p.designation ? { ...l, unite: l.unite + 1 } : l) : [...ls, { designation: p.designation, tarif: p.tarif, unite: 1, taux_remise: 0 }]);
    setPick('');
  };
  const upd = (i, k, v) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: Math.max(0, Number(v) || 0) } : l)));

  async function submit() {
    if (!patient) return toast.error('Sélectionnez un patient');
    if (!medecin) return toast.error('Sélectionnez un médecin');
    if (!lignes.length) return toast.error('Ajoutez au moins une prestation');
    setBusy(true);
    try {
      const r = await run(api.post('/consultations', { id_cli: patient.id, id_medecin: Number(medecin), lignes: lignes.map((l) => ({ id_prestation: l.designation, unite: l.unite || 1, taux_remise: l.taux_remise })) }),
        { loading: 'Création du dossier…', success: 'Dossier créé ✔' });
      onCreated(r.id_dossier);
    } catch { /* toast */ } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} wide title="Nouvelle consultation"
      footer={<><span className="muted" style={{ marginRight: 'auto' }}>Total brut : <b className="mono">{money(total)}</b></span><button className="btn" onClick={onClose}>Annuler</button><button className="btn primary" disabled={busy} onClick={submit}>{busy && <span className="spinner" />}Créer le dossier</button></>}>
      <div className="grid" style={{ gap: 18 }}>
        <Field label="Patient *">
          {patient ? (
            <div className="row card" style={{ padding: 10 }}><b>{patient.nom}</b><span className="muted">{patient.id} · {patient.profil}</span><div className="spacer" /><button className="btn icon sm" onClick={() => setPatient(null)}><X size={14} /></button></div>
          ) : (
            <div style={{ position: 'relative' }}>
              <div className="input-icon"><Search size={16} /><input className="input" placeholder="Rechercher par nom, n° ou téléphone…" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus /></div>
              <AnimatePresence>{patients.length > 0 && (
                <motion.div className="menu" style={{ left: 0, right: 0 }} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  {patients.map((p) => <button key={p.id} onClick={() => { setPatient(p); setPatients([]); }}><b>{p.nom}</b><span className="muted">{p.id} · {p.profil}</span></button>)}
                </motion.div>)}</AnimatePresence>
            </div>
          )}
        </Field>
        <Field label="Médecin / intervenant *">
          <select className="input" value={medecin} onChange={(e) => setMedecin(e.target.value)}><option value="">— Choisir —</option>{medecins.map((m) => <option key={m.id} value={m.id}>{m.nom} {m.fonction ? `· ${m.fonction}` : ''}</option>)}</select>
        </Field>
        <div>
          <div className="row" style={{ marginBottom: 10 }}>
            <select className="input" style={{ flex: 1 }} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Ajouter une prestation…</option>{prestations.map((p) => <option key={p.id} value={p.designation}>{p.designation} — {money(p.tarif)}</option>)}</select>
            <button className="btn" onClick={addLigne} disabled={!pick}><Plus size={16} />Ajouter</button>
          </div>
          {lignes.length === 0 ? <Empty text="Aucune prestation ajoutée" /> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Prestation</th><th className="right">Tarif</th><th style={{ width: 80 }}>Qté</th><th style={{ width: 90 }}>Remise %</th><th className="right">Montant</th><th /></tr></thead>
              <tbody>{lignes.map((l, i) => (
                <tr key={l.designation}>
                  <td>{l.designation}</td><td className="right mono">{money(l.tarif)}</td>
                  <td><input className="input" type="number" min="1" value={l.unite} onChange={(e) => upd(i, 'unite', e.target.value)} /></td>
                  <td><input className="input" type="number" min="0" max="100" value={l.taux_remise} onChange={(e) => upd(i, 'taux_remise', Math.min(100, e.target.value))} /></td>
                  <td className="right mono">{money(l.tarif * l.unite)}</td>
                  <td><button className="btn icon sm" onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))}><Trash2 size={14} /></button></td>
                </tr>))}</tbody>
            </table></div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------- Dossier détaillé */
function Dossier({ id, onClose }) {
  const { can, user } = useAuth();
  const nav = useNavigate();
  const { data, loading, reload } = useFetch(() => (id ? api.get(`/consultations/detail${qs({ id })}`) : Promise.resolve(null)), [id]);
  const presc = useFetch(() => (id ? api.get(`/prescriptions${qs({ dossier: id })}`) : Promise.resolve(null)), [id]);
  const [montant, setMontant] = useState('');
  const [drug, setDrug] = useState({ id_produit: '', dose: '', remarque: '' });
  const [meds, setMeds] = useState([]);
  const [del, setDel] = useState(false);
  const isDoc = ['Administrateur', 'Medecin'].includes(user.role);

  useEffect(() => { setMontant(''); }, [id]);
  useEffect(() => { if (id && isDoc) api.get('/medicaments?limit=500').then((r) => setMeds(r.rows)).catch(() => {}); }, [id, isDoc]);

  async function payer() {
    const n = Number(montant);
    if (!n || n <= 0) return toast.error('Saisissez un montant valide');
    try { await run(api.post('/reglements', { id_dossier: id, montant: n }), { loading: 'Encaissement…', success: `${money(n)} encaissés 💰` }); setMontant(''); reload(); } catch { /* toast */ }
  }
  async function prescrire() {
    if (!drug.id_produit) return toast.error('Choisissez un médicament');
    try { await run(api.post('/prescriptions', { dossier: id, ...drug }), { success: 'Prescription ajoutée' }); setDrug({ id_produit: '', dose: '', remarque: '' }); presc.reload(); } catch { /* toast */ }
  }
  const printUrl = (t, extra = '') => nav(`/print/${t}?id=${encodeURIComponent(id)}${extra}`);

  return (
    <Modal open={!!id} onClose={onClose} wide title={`Dossier ${id || ''}`}>
      {loading || !data ? <Skeleton rows={4} /> : (
        <div className="grid" style={{ gap: 18 }}>
          <div className="grid g2">
            <div className="card"><h3>Patient</h3><dl className="kv"><dt>Nom</dt><dd>{data.client?.nom}</dd><dt>Âge</dt><dd>{data.client?.age} an(s)</dd><dt>Assurance</dt><dd>{data.client?.profil} {data.client?.assureur ? <small className="muted">({data.client.assureur})</small> : null}</dd><dt>Médecin</dt><dd>{data.medecin?.nom}</dd></dl></div>
            <div className="card"><h3>Situation financière</h3><dl className="kv"><dt>Montant brut</dt><dd className="mono">{money(data.totals.montant)}</dd><dt>Part assurance</dt><dd className="mono">{money(data.totals.part_assurance)}</dd><dt>Remise</dt><dd className="mono">{money(data.totals.remise)}</dd><dt>Part patient</dt><dd className="mono">{money(data.totals.part_cli)}</dd><dt>Déjà réglé</dt><dd className="mono">{money(data.totals.regle)}</dd><dt>Reste à payer</dt><dd className="mono" style={{ color: data.totals.reste > 0 ? 'var(--danger)' : 'var(--ok)' }}>{money(data.totals.reste)}</dd></dl>
              <div className="progress" style={{ marginTop: 12 }}><i style={{ width: `${data.totals.part_cli ? Math.min(100, (data.totals.regle / data.totals.part_cli) * 100) : 100}%` }} /></div></div>
          </div>

          <div className="table-wrap"><table className="table"><thead><tr><th>Prestation</th><th>Catégorie</th><th className="right">Tarif</th><th className="right">Qté</th><th className="right">Montant</th></tr></thead>
            <tbody>{data.lignes.map((l) => <tr key={l.id_prestation}><td>{l.id_prestation}</td><td>{l.categorie}</td><td className="right mono">{money(l.tarif)}</td><td className="right">{l.unite}</td><td className="right mono">{money(l.montant)}</td></tr>)}</tbody></table></div>

          {can('reglements', 'w') && data.totals.reste > 0 && (
            <div className="card"><h3><Banknote size={16} style={{ verticalAlign: -3 }} /> Encaisser un règlement</h3>
              <div className="row"><input className="input" style={{ maxWidth: 220 }} type="number" min="1" max={data.totals.reste} placeholder="Montant (FCFA)" value={montant} onChange={(e) => setMontant(e.target.value)} />
                <button className="btn" onClick={() => setMontant(String(data.totals.reste))}>Solder</button><button className="btn primary" onClick={payer}>Encaisser</button></div></div>
          )}
          {data.reglements.length > 0 && <div className="card"><h3>Règlements</h3>{data.reglements.map((r) => <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--border)' }}><span>{dateFr(r.date_reglement)} · <small className="muted">{r.users}</small></span><b className="mono">{money(r.montant)}</b></div>)}</div>}

          <div className="card"><h3><Pill size={16} style={{ verticalAlign: -3 }} /> Prescriptions</h3>
            {presc.data?.rows.length ? presc.data.rows.map((p) => <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--border)' }}><span><b>{p.id_produit}</b> <small className="muted">{p.dose} {p.remarque && p.remarque !== 'N/A' ? `· ${p.remarque}` : ''}</small></span>{isDoc && <button className="btn icon sm" onClick={async () => { await api.del(`/prescriptions/${p.id}`); presc.reload(); }}><Trash2 size={14} /></button>}</div>) : <p className="muted" style={{ margin: 0 }}>Aucune prescription.</p>}
            {isDoc && (
              <div className="row" style={{ marginTop: 12 }}>
                <input className="input" style={{ flex: '2 1 180px' }} list="meds" placeholder="Médicament" value={drug.id_produit} onChange={(e) => { const m = meds.find((x) => x.nom === e.target.value); setDrug({ ...drug, id_produit: e.target.value, dose: m ? m.posologie : drug.dose }); }} />
                <datalist id="meds">{meds.map((m) => <option key={m.nom} value={m.nom} />)}</datalist>
                <input className="input" style={{ flex: '1 1 120px' }} placeholder="Posologie" value={drug.dose} onChange={(e) => setDrug({ ...drug, dose: e.target.value })} />
                <input className="input" style={{ flex: '1 1 120px' }} placeholder="Observation" value={drug.remarque} onChange={(e) => setDrug({ ...drug, remarque: e.target.value })} />
                <button className="btn" onClick={prescrire}><Plus size={15} />Prescrire</button>
              </div>)}
          </div>

          <div className="card"><h3><Printer size={16} style={{ verticalAlign: -3 }} /> Documents à imprimer</h3>
            <div className="row">
              {[['recu', 'Reçu'], ['fiche-medicale', 'Fiche médicale'], ['ordonnance', 'Ordonnance vierge'], ['ordonnance-prescrite', 'Ordonnance prescrite'], ['examen', 'Bulletin d’examen'], ['certificat', 'Certificat médical'], ['labo', 'Résultats labo']].map(([t, l]) => <button key={t} className="btn sm" onClick={() => printUrl(t, t === 'recu' ? `&regle=${data.totals.regle}` : '')}>{l}</button>)}
            </div></div>
          {user.role === 'Administrateur' && <div className="right"><button className="btn sm" style={{ color: 'var(--danger)' }} onClick={() => setDel(true)}><Trash2 size={14} />Supprimer le dossier</button></div>}
        </div>
      )}
      <Confirm open={del} message="Supprimer ce dossier (prestations, résultats et prescriptions) ?" onClose={() => setDel(false)}
        onConfirm={async () => { try { await run(api.del(`/consultations${qs({ id })}`), { success: 'Dossier supprimé' }); setDel(false); onClose(); } catch { setDel(false); } }} />
    </Modal>
  );
}
