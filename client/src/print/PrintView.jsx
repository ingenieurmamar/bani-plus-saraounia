import { useEffect, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { api, qs } from '../lib/api.js';
import { useFetch, Skeleton } from '../components/ui.jsx';
import { DOSSIER_TYPES, RENDERERS, TYPE_FORMAT } from './reports.jsx';

export default function PrintView() {
  const { type } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const params = useMemo(() => Object.fromEntries(sp.entries()), [sp]);
  const Render = RENDERERS[type];
  const endpoint = DOSSIER_TYPES.includes(type) ? 'dossier' : type;
  const { data, loading, error } = useFetch(() => (Render ? api.get(`/reports/${endpoint}${qs(params)}`) : Promise.reject(new Error('État inconnu'))), [type, sp.toString()]);

  // Format de page réel pour l'impression (taille de papier + orientation)
  useEffect(() => {
    const el = document.createElement('style');
    el.textContent = `@page { size: ${TYPE_FORMAT[type] || 'A4 portrait'}; margin: 0; }`;
    document.head.appendChild(el);
    return () => el.remove();
  }, [type]);

  return (
    <>
      <div className="print-toolbar no-print">
        <button className="btn" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))}><ArrowLeft size={16} />Retour</button>
        <span className="muted">Aperçu avant impression · {TYPE_FORMAT[type] || 'A4 portrait'}</span>
        <div className="spacer" />
        <button className="btn primary" disabled={!data} onClick={() => window.print()}><Printer size={16} />Imprimer</button>
      </div>
      <div className="print-stage">
        {loading ? <div style={{ maxWidth: 600, margin: '0 auto' }}><Skeleton rows={8} /></div>
          : error ? <div className="card" style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center' }}><h3>Impossible d’afficher ce document</h3><p className="muted">{error.message}</p></div>
          : <Render data={data.data} p={params} />}
      </div>
    </>
  );
}
