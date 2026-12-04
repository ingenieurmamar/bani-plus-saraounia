import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { api, setStoredToken } from '../lib/api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [entete, setEntete] = useState(null);

  const loadEntete = useCallback(() => api.get('/entete').then(setEntete).catch(() => {}), []);

  useEffect(() => {
    api.get('/auth/me').then((r) => setUser(r.user)).catch(() => setUser(null)).finally(() => setLoading(false));
  }, []);
  useEffect(() => { if (user) loadEntete(); }, [user?.username, loadEntete]);

  useEffect(() => {
    const expired = () => { setUser((u) => { if (u) toast.error('Session expirée, veuillez vous reconnecter', { id: 'expired' }); return null; }); };
    const must = () => setUser((u) => (u ? { ...u, mustChangePassword: true } : u));
    window.addEventListener('auth:expired', expired);
    window.addEventListener('auth:must-change', must);
    return () => { window.removeEventListener('auth:expired', expired); window.removeEventListener('auth:must-change', must); };
  }, []);

  const login = useCallback(async (username, password) => {
    const r = await api.post('/auth/login', { username, password });
    setUser(r.user);
    return r.user;
  }, []);

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => {});
    setStoredToken(null);
    setUser(null);
    toast.success('À bientôt !');
  }, []);

  const can = useCallback((module, level = 'r') => {
    const p = user?.permissions?.[module];
    return !!p && (level === 'r' || p === 'w');
  }, [user]);

  const value = useMemo(() => ({ user, setUser, loading, login, logout, can, entete, loadEntete }), [user, loading, login, logout, can, entete, loadEntete]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
