import toast from 'react-hot-toast';

const DEFAULT_PROD_API = 'https://bani-plus-saraounia-api.vercel.app/api';
const rawBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_BASE = rawBase
  ? (rawBase.endsWith('/api') ? rawBase : `${rawBase}/api`)
  : (import.meta.env.PROD ? DEFAULT_PROD_API : '/api');

const TOKEN_KEY = 'bani_auth_token';
export const getStoredToken = () => {
  try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY); } catch { return null; }
};
export const setStoredToken = (token) => {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {}
};

async function request(method, url, body) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API_BASE + url, {
    method,
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (data?.token) setStoredToken(data.token);
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/auth/login')) {
      setStoredToken(null);
      window.dispatchEvent(new Event('auth:expired'));
    }
    if (data?.code === 'MUST_CHANGE_PASSWORD') window.dispatchEvent(new Event('auth:must-change'));
    throw Object.assign(new Error(data?.error || `Erreur ${res.status}`), { status: res.status });
  }
  return data;
}

export const api = {
  get: (u) => request('GET', u),
  post: (u, b = {}) => request('POST', u, b),
  put: (u, b = {}) => request('PUT', u, b),
  del: (u) => request('DELETE', u),
};

export const qs = (o) =>
  '?' + new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();

/** Affiche un toast "chargement → succès / erreur" autour d'une promesse. */
export const run = (promise, { loading = 'Enregistrement…', success = 'Opération réussie' } = {}) =>
  toast.promise(promise, { loading, success, error: (e) => e.message || 'Une erreur est survenue' }, { success: { duration: 2800 } });
