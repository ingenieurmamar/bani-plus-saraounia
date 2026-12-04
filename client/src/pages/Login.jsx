import { useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { User, Lock, Eye, EyeOff, ArrowRight, ShieldCheck, Activity, FileText } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const container = { hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.15 } } };
const item = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 220, damping: 22 } } };

export default function Login() {
  const { login } = useAuth();
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  async function submit(e) {
    e.preventDefault();
    if (!username.trim() || !password) { toast.error('Saisissez votre identifiant et votre mot de passe'); setShake((s) => s + 1); return; }
    setBusy(true);
    try {
      const u = await login(username.trim(), password);
      toast.success(`Bienvenue, ${u.nom} 👋`);
    } catch (err) {
      toast.error(err.message); setShake((s) => s + 1);
    } finally { setBusy(false); }
  }

  return (
    <div className="login">
      <section className="login-hero">
        <div className="blob a" /><div className="blob b" /><div className="blob c" /><div className="hero-grid" />
        <div style={{ position: 'relative', zIndex: 1 }}><Logo size={46} animated light /></div>
        <motion.div variants={container} initial="hidden" animate="show" style={{ position: 'relative', zIndex: 1 }}>
          <motion.h1 variants={item} style={{ fontSize: 44, lineHeight: 1.1, fontWeight: 800, maxWidth: 520 }}>
            Le cabinet de soins,<br /><span style={{ background: 'linear-gradient(90deg,#5eead4,#a5b4fc)', WebkitBackgroundClip: 'text', color: 'transparent' }}>simplement organisé.</span>
          </motion.h1>
          <motion.p variants={item} style={{ color: '#b6c6dd', maxWidth: 460, margin: '16px 0 28px', fontSize: 16 }}>
            Patients, consultations, caisse, laboratoire, pharmacie et paie : tout votre cabinet dans une interface fluide et sécurisée.
          </motion.p>
          <div className="hero-points">
            {[[Activity, 'Dossiers et consultations en quelques clics'], [FileText, 'Reçus, ordonnances et états prêts à imprimer'], [ShieldCheck, 'Accès par rôle, journal d’activité et sessions protégées']].map(([I, t]) => (
              <motion.div key={t} variants={item}><I />{t}</motion.div>
            ))}
          </div>
        </motion.div>
        <small style={{ position: 'relative', zIndex: 1, color: '#7f93b2' }}>© {new Date().getFullYear()} BANI+ · Tous droits réservés</small>
      </section>

      <section className="login-form-wrap">
        <motion.form key={shake} onSubmit={submit} className={`login-card card ${shake ? 'shake' : ''}`} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 22 }} style={{ padding: 32 }} noValidate>
          <div style={{ marginBottom: 22 }}>
            <div className="show-mobile" style={{ marginBottom: 18 }}><Logo size={36} /></div>
            <h2>Connexion</h2>
            <p className="muted" style={{ margin: 0 }}>Accédez à votre espace de travail</p>
          </div>
          <div className="grid" style={{ gap: 16 }}>
            <div className="field"><label htmlFor="u">Identifiant</label>
              <div className="input-icon"><User size={16} /><input id="u" className="input" autoFocus autoComplete="username" value={username} onChange={(e) => setU(e.target.value)} placeholder="Votre identifiant" /></div></div>
            <div className="field"><label htmlFor="p">Mot de passe</label>
              <div className="input-icon" style={{ position: 'relative' }}><Lock size={16} />
                <input id="p" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setP(e.target.value)} placeholder="••••••••" />
                <button type="button" className="pwd-toggle" onClick={() => setShow(!show)} aria-label={show ? 'Masquer' : 'Afficher'}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
            <motion.button whileTap={{ scale: 0.97 }} className="btn primary" style={{ padding: '12px 16px', fontSize: 15 }} disabled={busy}>
              {busy ? <span className="spinner" /> : <>Se connecter<ArrowRight size={17} /></>}
            </motion.button>
          </div>
          <p className="muted" style={{ fontSize: 12, textAlign: 'center', margin: '20px 0 0' }}><Lock size={11} style={{ verticalAlign: -1 }} /> Connexion chiffrée · le compte est verrouillé après plusieurs échecs</p>
        </motion.form>
      </section>
    </div>
  );
}
