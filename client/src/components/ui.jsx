import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion } from 'framer-motion';
import { AlertTriangle, X, Inbox } from 'lucide-react';

export function Modal({ open, title, onClose, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
          <motion.div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}
            initial={{ opacity: 0, y: 40, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
            <div className="modal-head">
              <h3>{title}</h3>
              {onClose && <button className="btn icon ghost" onClick={onClose} aria-label="Fermer"><X size={18} /></button>}
            </div>
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-foot">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Confirm({ open, title = 'Confirmer', message, confirmLabel = 'Supprimer', onConfirm, onClose, danger = true }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} title={title} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>
          {busy && <span className="spinner" />}{confirmLabel}
        </button>
      </>}>
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        <AlertTriangle color="var(--warn)" size={26} style={{ flex: 'none' }} /><div>{message}</div>
      </div>
    </Modal>
  );
}

export function PageHead({ title, subtitle, children }) {
  return (
    <motion.div className="page-head" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
      <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      <div className="spacer" />
      <div className="row">{children}</div>
    </motion.div>
  );
}

export function Tabs({ tabs, value, onChange, id = 'tabs' }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} className={`tab ${value === t.key ? 'active' : ''}`} onClick={() => onChange(t.key)}>
          {value === t.key && <motion.i className="pill" layoutId={`${id}-pill`} transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Field({ label, error, children, className = '' }) {
  return <div className={`field ${className}`}><label>{label}</label>{children}{error && <span className="err">{error}</span>}</div>;
}

export function Counter({ value, format = (n) => Math.round(n).toLocaleString('fr-FR') }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = animate(0, Number(value) || 0, { duration: 1.1, ease: 'easeOut', onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v); } });
    return () => c.stop();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref} className="mono">0</span>;
}

export function StatCard({ icon: Icon, label, value, format, delay = 0 }) {
  return (
    <motion.div className="card stat" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, type: 'spring', stiffness: 200, damping: 22 }} whileHover={{ y: -4 }}>
      <div className="ico"><Icon size={20} /></div>
      <div className="val"><Counter value={value} format={format} /></div>
      <div className="lbl">{label}</div>
    </motion.div>
  );
}

export const Empty = ({ text = 'Aucune donnée à afficher' }) => <div className="empty"><Inbox size={36} /><div>{text}</div></div>;

export const Skeleton = ({ rows = 5 }) => (
  <div className="card" style={{ display: 'grid', gap: 14 }}>{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" style={{ width: `${95 - i * 7}%` }} />)}</div>
);

export const Badge = ({ children, tone = '' }) => <span className={`badge ${tone}`}>{children}</span>;

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Hook de chargement : useFetch(() => api.get(..), [deps]) */
export function useFetch(fn, deps = []) {
  const [state, set] = useState({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    set((s) => ({ ...s, loading: true }));
    fn().then((data) => alive && set({ data, loading: false, error: null })).catch((error) => alive && set({ data: null, loading: false, error }));
    return () => { alive = false; };
  }, [...deps, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: () => setTick((t) => t + 1) };
}
