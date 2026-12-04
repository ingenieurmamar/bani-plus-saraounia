import { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Pencil, KeyRound, Trash2, Unlock, Copy, ShieldCheck, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { dateTimeFr, initials } from '../lib/format.js';
import { PageHead, Modal, Field, Badge, Skeleton, Confirm, Tabs, useFetch } from '../components/ui.jsx';

const MODULE_LABELS = { dashboard: 'Tableau de bord', patients: 'Patients', consultations: 'Consultations', reglements: 'Règlements', labo: 'Laboratoire', pharmacie: 'Pharmacie', finance: 'Finances', rh: 'Personnel & paie', assurances: 'Assurances', catalogue: 'Catalogue', inventaire: 'Inventaire', impressions: 'Impressions', parametres: 'Paramètres', utilisateurs: 'Utilisateurs', journal: 'Journal' };
const locked = (u) => u.locked_until && new Date(u.locked_until.replace(' ', 'T')) > new Date();

export default function Utilisateurs() {
  const { user: me } = useAuth();
  const { data, loading, reload } = useFetch(() => api.get('/utilisateurs'));
  const [tab, setTab] = useState('users');
  const [f, setF] = useState(null);
  const [del, setDel] = useState(null);
  const [secret, setSecret] = useState(null);

  async function save() {
    const body = { nom: f.nom, fonction: f.fonction, type: f.type, service: f.service, tel: f.tel, statut: f.statut };
    if (!f.nom || f.nom.length < 2) return toast.error('Le nom est obligatoire');
    try {
      if (f.isNew) {
        const r = await run(api.post('/utilisateurs', { ...body, username: f.username }), { success: 'Compte créé' });
        setSecret({ username: f.username, pwd: r.temporaryPassword });
      } else await run(api.put(`/utilisateurs/${encodeURIComponent(f.username)}`, body), { success: 'Compte mis à jour' });
      setF(null); reload();
    } catch { /* toast */ }
  }
  async function reset(u) {
    try { const r = await run(api.post(`/utilisateurs/${encodeURIComponent(u.username)}/reset-password`), { success: 'Mot de passe réinitialisé' }); setSecret({ username: u.username, pwd: r.temporaryPassword }); reload(); } catch { /* toast */ }
  }

  return (<>
    <PageHead title="Utilisateurs & sécurité" subtitle="Comptes, rôles et droits d’accès.">
      <button className="btn primary" onClick={() => setF({ isNew: true, username: '', nom: '', fonction: '', type: 'Secretaire', service: '', tel: '', statut: 'Actif' })}><Plus size={16} />Nouvel utilisateur</button>
    </PageHead>
    <Tabs id="usr" value={tab} onChange={setTab} tabs={[{ key: 'users', label: 'Comptes' }, { key: 'matrix', label: 'Matrice des droits' }]} />
    {loading || !data ? <Skeleton /> : tab === 'users' ? (
      <div className="grid g3">
        {data.rows.map((u, i) => (
          <motion.div key={u.username} className="card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} whileHover={{ y: -3 }}>
            <div className="row" style={{ flexWrap: 'nowrap', marginBottom: 12 }}>
              <span className="avatar">{initials(u.nom)}</span>
              <div style={{ minWidth: 0, flex: 1 }}><b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.nom}</b><small className="muted">@{u.username}</small></div>
              <Badge tone={u.statut === 'Actif' ? 'green' : 'grey'}>{u.statut}</Badge>
            </div>
            <div className="row" style={{ gap: 6, marginBottom: 10 }}><Badge>{u.type}</Badge>{locked(u) && <Badge tone="red"><Lock size={12} />Verrouillé</Badge>}{!!u.must_change_password && <Badge tone="amber">Mot de passe à changer</Badge>}</div>
            <small className="muted">Dernière connexion : {u.last_login ? dateTimeFr(u.last_login) : 'jamais'}</small>
            <div className="row" style={{ marginTop: 12, gap: 6 }}>
              <button className="btn sm" onClick={() => setF({ ...u, isNew: false })}><Pencil size={14} />Modifier</button>
              <button className="btn sm" onClick={() => reset(u)}><KeyRound size={14} />Mot de passe</button>
              {locked(u) && <button className="btn sm" onClick={async () => { await run(api.post(`/utilisateurs/${encodeURIComponent(u.username)}/unlock`), { success: 'Compte débloqué' }).catch(() => {}); reload(); }}><Unlock size={14} /></button>}
              {u.username !== me.username && <button className="btn sm" style={{ color: 'var(--danger)' }} onClick={() => setDel(u)}><Trash2 size={14} /></button>}
            </div>
          </motion.div>))}
      </div>
    ) : (
      <div className="table-wrap"><table className="table"><thead><tr><th>Module</th>{data.roles.map((r) => <th key={r} className="c" style={{ textAlign: 'center' }}>{r}</th>)}</tr></thead>
        <tbody>{Object.keys(MODULE_LABELS).map((m) => <tr key={m}><td>{MODULE_LABELS[m]}</td>{data.roles.map((r) => { const p = data.matrix[r]?.[m]; return <td key={r} style={{ textAlign: 'center' }}>{p === 'w' ? <Badge tone="green">Écriture</Badge> : p === 'r' ? <Badge>Lecture</Badge> : <span className="muted">—</span>}</td>; })}</tr>)}</tbody></table></div>
    )}

    <Modal open={!!f} onClose={() => setF(null)} title={f?.isNew ? 'Nouvel utilisateur' : `Modifier @${f?.username}`} footer={<><button className="btn" onClick={() => setF(null)}>Annuler</button><button className="btn primary" onClick={save}>Enregistrer</button></>}>
      {f && <div className="form-grid">
        <Field label="Identifiant *"><input className="input" value={f.username} disabled={!f.isNew} onChange={(e) => setF({ ...f, username: e.target.value })} placeholder="ex. m.diallo" /></Field>
        <Field label="Nom complet *"><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></Field>
        <Field label="Rôle *"><select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{data.roles.map((r) => <option key={r}>{r}</option>)}</select></Field>
        <Field label="Statut"><select className="input" value={f.statut} onChange={(e) => setF({ ...f, statut: e.target.value })}><option>Actif</option><option>Inactif</option></select></Field>
        <Field label="Fonction"><input className="input" value={f.fonction || ''} onChange={(e) => setF({ ...f, fonction: e.target.value })} /></Field>
        <Field label="Service"><input className="input" value={f.service || ''} onChange={(e) => setF({ ...f, service: e.target.value })} /></Field>
        <Field label="Téléphone" className="span2"><input className="input" value={f.tel || ''} onChange={(e) => setF({ ...f, tel: e.target.value })} /></Field>
        {f.isNew && <p className="muted span2" style={{ margin: 0 }}><ShieldCheck size={14} style={{ verticalAlign: -2 }} /> Un mot de passe temporaire sera généré ; l’utilisateur devra le changer à sa première connexion.</p>}
      </div>}
    </Modal>
    <Modal open={!!secret} onClose={() => setSecret(null)} title="Mot de passe temporaire" footer={<button className="btn primary" onClick={() => setSecret(null)}>J’ai noté le mot de passe</button>}>
      {secret && <div className="grid"><p style={{ margin: 0 }}>Transmettez ces identifiants de manière sécurisée. <b>Ce mot de passe ne sera plus affiché.</b></p>
        <div className="card row" style={{ background: 'var(--surface-2)' }}><div style={{ flex: 1 }}><small className="muted">@{secret.username}</small><div className="mono bold" style={{ fontSize: 20, letterSpacing: '.05em' }}>{secret.pwd}</div></div>
          <button className="btn" onClick={() => { navigator.clipboard?.writeText(secret.pwd); toast.success('Copié dans le presse-papiers'); }}><Copy size={15} />Copier</button></div></div>}
    </Modal>
    <Confirm open={!!del} message={<>Supprimer le compte <b>@{del?.username}</b> ? Son historique d’actions reste conservé dans le journal.</>} onClose={() => setDel(null)}
      onConfirm={async () => { try { await run(api.del(`/utilisateurs/${encodeURIComponent(del.username)}`), { success: 'Compte supprimé' }); } catch { /* toast */ } setDel(null); reload(); }} />
  </>);
}
