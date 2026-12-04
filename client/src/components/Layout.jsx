import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutDashboard, Users, Stethoscope, Pill, Wallet, Briefcase, ShieldCheck, Boxes, Printer, Settings, UserCog, ScrollText, ClipboardList, FlaskConical, Menu, Moon, Sun, LogOut, KeyRound, ChevronDown, Download } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import Logo from './Logo.jsx';
import { initials } from '../lib/format.js';
import ChangePassword from './ChangePassword.jsx';

const NAV = [
  { to: '/', label: 'Tableau de bord', icon: LayoutDashboard, module: 'dashboard', end: true },
  { sep: 'Soins' },
  { to: '/patients', label: 'Patients', icon: Users, module: 'patients' },
  { to: '/consultations', label: 'Consultations', icon: Stethoscope, module: 'consultations' },
  { to: '/laboratoire', label: 'Laboratoire', icon: FlaskConical, module: 'labo' },
  { to: '/pharmacie', label: 'Pharmacie & stock', icon: Pill, module: 'pharmacie' },
  { sep: 'Gestion' },
  { to: '/finance', label: 'Caisse & finances', icon: Wallet, module: 'finance' },
  { to: '/rh', label: 'Personnel & paie', icon: Briefcase, module: 'rh' },
  { to: '/assurances', label: 'Assurances', icon: ShieldCheck, module: 'assurances' },
  { to: '/catalogue', label: 'Catalogue', icon: ClipboardList, module: 'catalogue' },
  { to: '/inventaire', label: 'Inventaire', icon: Boxes, module: 'inventaire' },
  { to: '/impressions', label: 'Impressions', icon: Printer, module: 'impressions' },
  { sep: 'Administration' },
  { to: '/utilisateurs', label: 'Utilisateurs', icon: UserCog, module: 'utilisateurs' },
  { to: '/journal', label: "Journal d'activité", icon: ScrollText, module: 'journal' },
  { to: '/parametres', label: 'Paramètres', icon: Settings, module: 'parametres' },
];

export default function Layout() {
  const { user, logout, can, entete } = useAuth();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [pwd, setPwd] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('bani-theme') || 'light');
  const loc = useLocation();
  const menuRef = useRef(null);
  const [installEvt, setInstallEvt] = useState(null);

  useEffect(() => {
    const on = (e) => { e.preventDefault(); setInstallEvt(e); };
    const done = () => setInstallEvt(null);
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('beforeinstallprompt', on); window.removeEventListener('appinstalled', done); };
  }, []);
  const install = async () => { installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); };

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('bani-theme', theme); }, [theme]);
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    const h = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const items = NAV.filter((n, i) => {
    if (n.sep) { // n'affiche le séparateur que si au moins un item visible le suit
      for (let j = i + 1; j < NAV.length && !NAV[j].sep; j++) if (can(NAV[j].module)) return true;
      return false;
    }
    return can(n.module);
  });

  return (
    <div className="app">
      <div className={`scrim ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand"><Logo size={38} light /></div>
        {items.map((n, i) => n.sep ? <div key={i} className="nav-sep">{n.sep}</div> : (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            {({ isActive }) => (<>
              {isActive && <motion.i className="pill" layoutId="nav-pill" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <n.icon size={18} /><span>{n.label}</span>
            </>)}
          </NavLink>
        ))}
        <div className="spacer" />
        <div style={{ padding: '12px', fontSize: 11.5, color: '#5f6e8c' }}>{entete?.nom_ecole || 'BANI+'} · v2.0</div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="btn icon burger" onClick={() => setOpen(true)} aria-label="Menu"><Menu size={20} /></button>
          <div className="spacer" />
          {installEvt && <button className="btn sm" onClick={install}><Download size={15} />Installer l’application</button>}
          <button className="btn icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Changer de thème">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.18 }} style={{ display: 'flex' }}>
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </motion.span>
            </AnimatePresence>
          </button>
          <div style={{ position: 'relative' }} ref={menuRef}>
            <button className="btn" onClick={() => setMenu(!menu)} style={{ padding: '5px 10px 5px 5px' }}>
              <span className="avatar" style={{ width: 30, height: 30, borderRadius: 9, fontSize: 12 }}>{initials(user.nom)}</span>
              <span style={{ textAlign: 'left', lineHeight: 1.15 }}><b style={{ display: 'block', fontSize: 13 }}>{user.nom}</b><small className="muted">{user.role}</small></span>
              <ChevronDown size={14} />
            </button>
            <AnimatePresence>
              {menu && (
                <motion.div className="menu" initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>
                  <button onClick={() => { setMenu(false); setPwd(true); }}><KeyRound size={16} />Changer mon mot de passe</button>
                  <button onClick={logout} style={{ color: 'var(--danger)' }}><LogOut size={16} />Se déconnecter</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>
        <main className="content">
          <AnimatePresence mode="wait">
            <motion.div key={loc.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <ChangePassword open={pwd} onClose={() => setPwd(false)} />
    </div>
  );
}
