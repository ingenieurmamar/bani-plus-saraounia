import { useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api, qs } from '../lib/api.js';
import { dateTimeFr } from '../lib/format.js';
import { PageHead, Badge, Skeleton, Empty, useFetch, useDebounced } from '../components/ui.jsx';

export default function Journal() {
  const [f, setF] = useState({ q: '', domaine: '', statut: '', debut: '', fin: '' });
  const dq = useDebounced(f.q);
  const [page, setPage] = useState(0);
  const size = 30;
  const { data, loading } = useFetch(() => api.get(`/logs${qs({ ...f, q: dq, limit: size, offset: page * size })}`), [dq, f.domaine, f.statut, f.debut, f.fin, page]);
  const set = (k, v) => { setPage(0); setF({ ...f, [k]: v }); };
  return (<>
    <PageHead title="Journal d’activité" subtitle="Traçabilité des connexions et des actions sensibles." />
    <div className="row" style={{ marginBottom: 14 }}>
      <div className="input-icon" style={{ flex: '1 1 220px', maxWidth: 320 }}><Search size={16} /><input className="input" placeholder="Rechercher dans les actions…" value={f.q} onChange={(e) => set('q', e.target.value)} /></div>
      <select className="input" style={{ width: 170 }} value={f.domaine} onChange={(e) => set('domaine', e.target.value)}><option value="">Tous les domaines</option>{data?.domaines.map((d) => <option key={d}>{d}</option>)}</select>
      <select className="input" style={{ width: 140 }} value={f.statut} onChange={(e) => set('statut', e.target.value)}><option value="">Tous statuts</option><option>Reussite</option><option>Echec</option></select>
      <input className="input" style={{ width: 150 }} type="date" value={f.debut} onChange={(e) => set('debut', e.target.value)} aria-label="Du" />
      <input className="input" style={{ width: 150 }} type="date" value={f.fin} onChange={(e) => set('fin', e.target.value)} aria-label="Au" />
    </div>
    {loading && !data ? <Skeleton /> : !data?.rows.length ? <div className="card"><Empty text="Aucune entrée" /></div> : (
      <div className="table-wrap"><table className="table stack"><thead><tr><th>Date</th><th>Utilisateur</th><th>Domaine</th><th>Action</th><th>Statut</th><th>Poste / IP</th></tr></thead>
        <tbody>{data.rows.map((l, i) => (
          <motion.tr key={l.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.01, 0.25) }}>
            <td data-label="Date" className="mono">{dateTimeFr(l.date_heure)}</td><td data-label="Utilisateur"><b>{l.users}</b></td><td data-label="Domaine"><Badge tone="grey">{l.domaine}</Badge></td><td data-label="Action">{l.action}</td>
            <td data-label="Statut"><Badge tone={l.statut === 'Reussite' ? 'green' : 'red'}>{l.statut === 'Reussite' ? 'Réussite' : 'Échec'}</Badge></td><td data-label="Poste / IP"><small className="muted">{l.host_name} · {l.host_ip}</small></td>
          </motion.tr>))}</tbody></table></div>)}
    {data && data.total > size && <div className="pager"><span>{data.total} entrées</span>
      <button className="btn icon sm" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></button><span>{page + 1} / {Math.ceil(data.total / size)}</span>
      <button className="btn icon sm" disabled={(page + 1) * size >= data.total} onClick={() => setPage(page + 1)}><ChevronRight size={16} /></button></div>}
  </>);
}
