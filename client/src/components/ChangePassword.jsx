import { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { api, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { passwordScore } from '../lib/format.js';
import { Modal, Field } from './ui.jsx';

const COLORS = ['#e11d48', '#f59e0b', '#84cc16', '#16a34a'];
const LABELS = ['Trop faible', 'Faible', 'Correct', 'Solide'];

export function PasswordStrength({ value }) {
  const s = passwordScore(value);
  return (
    <div>
      <div className="strength">{[0, 1, 2, 3].map((i) => <i key={i} style={{ background: value && i < s ? COLORS[Math.max(s - 1, 0)] : undefined }} />)}</div>
      {value && <small className="muted">{LABELS[Math.max(s - 1, 0)]} — 8 caractères min., majuscule, minuscule, chiffre</small>}
    </div>
  );
}

export default function ChangePassword({ open, onClose, forced = false }) {
  const { setUser, user } = useAuth();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e) {
    e?.preventDefault();
    if (f.next !== f.confirm) return setErr('Les deux mots de passe ne correspondent pas');
    if (passwordScore(f.next) < 3) return setErr('Le mot de passe est trop faible');
    setErr(''); setBusy(true);
    try {
      await run(api.post('/auth/change-password', { current: f.current, next: f.next }), { loading: 'Mise à jour…', success: 'Mot de passe modifié 🔐' });
      setUser({ ...user, mustChangePassword: false });
      setF({ current: '', next: '', confirm: '' });
      onClose?.();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={forced ? undefined : onClose} title={forced ? 'Choisissez un nouveau mot de passe' : 'Changer mon mot de passe'}
      footer={<>{!forced && <button className="btn" onClick={onClose}>Annuler</button>}<button className="btn primary" disabled={busy} onClick={submit}>{busy && <span className="spinner" />}Valider</button></>}>
      {forced && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="row" style={{ marginBottom: 16, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        <ShieldAlert color="var(--warn)" /><span>Pour votre sécurité, vous devez remplacer votre mot de passe temporaire avant de continuer.</span></motion.div>}
      <form onSubmit={submit} className="grid">
        <Field label="Mot de passe actuel"><input className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
        <Field label="Nouveau mot de passe">
          <div className="input-icon" style={{ position: 'relative' }}>
            <input className="input" style={{ paddingLeft: 12 }} type={show ? 'text' : 'password'} autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
            <button type="button" className="pwd-toggle" onClick={() => setShow(!show)} aria-label="Afficher">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </div>
          <PasswordStrength value={f.next} />
        </Field>
        <Field label="Confirmer"><input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
        {err && <div className="err">{err}</div>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
