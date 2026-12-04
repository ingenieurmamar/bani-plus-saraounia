import { useState } from 'react';
import { motion } from 'framer-motion';
import { PackagePlus, PackageMinus, Hourglass, Search } from 'lucide-react';
import { api, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { money, dateFr } from '../lib/format.js';
import { PageHead, Tabs, Modal, Field, Badge, Skeleton, useFetch, Empty } from '../components/ui.jsx';
import CrudPage from '../components/CrudPage.jsx';

const TYPES = { ajout: ['Entrée en stock', PackagePlus], sortie: ['Sortie de stock', PackageMinus], expire: ['Produits périmés', Hourglass] };

export default function Pharmacie() {
  const [tab, setTab] = useState('stock');
  return (
    <>
      <PageHead title="Pharmacie & stock" subtitle="Suivi des produits, entrées, sorties et péremptions." />
      <Tabs id="pharma" value={tab} onChange={setTab} tabs={[{ key: 'stock', label: 'État du stock' }, { key: 'produits', label: 'Produits & prix' }]} />
      {tab === 'stock' ? <Stock /> : (
        <CrudPage endpoint="/produits" module="pharmacie" pk="nom" noun="produit"
          columns={[{ key: 'nom', label: 'Produit' }, { key: 'prix', label: 'Prix', align: 'right', render: (r) => money(r.prix) }]}
          fields={[{ key: 'nom', label: 'Nom du produit', required: true, readOnlyOnEdit: true, span2: true }, { key: 'prix', label: 'Prix (FCFA)', type: 'number', required: true }]} />
      )}
    </>
  );
}

function Stock() {
  const { can } = useAuth();
  const { data, loading, reload } = useFetch(() => api.get('/stock'));
  const [term, setTerm] = useState('');
  const [m, setM] = useState(null);
  const [qte, setQte] = useState('');
  const [lieu, setLieu] = useState('Pharmacie');
  const w = can('pharmacie', 'w');
  const rows = (data?.rows || []).filter((r) => r.produit.toLowerCase().includes(term.toLowerCase()));

  async function submit() {
    try {
      await run(api.post('/stock/mouvement', { produit: m.produit, type: m.type, quantite: Number(qte), lieu }), { success: 'Mouvement enregistré 📦' });
      setM(null); setQte(''); reload();
    } catch { /* toast */ }
  }

  return (
    <>
      <div className="input-icon" style={{ maxWidth: 360, marginBottom: 14 }}><Search size={16} /><input className="input" placeholder="Rechercher un produit…" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
      {loading && !data ? <Skeleton /> : !rows.length ? <div className="card"><Empty text="Aucun produit" /></div> : (
        <div className="table-wrap"><table className="table stack">
          <thead><tr><th>Produit</th><th className="right">Prix</th><th className="right">Initial</th><th className="right">Entrées</th><th className="right">Sorties</th><th className="right">Périmés</th><th className="right">Ventes</th><th className="right">Reste</th><th /></tr></thead>
          <tbody>{rows.map((r, i) => (
            <motion.tr key={r.produit} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.02, 0.3) }}>
              <td data-label="Produit"><b>{r.produit}</b><br /><small className="muted">{r.date_stock ? `Maj ${dateFr(r.date_stock)}` : 'Jamais mouvementé'}</small></td>
              <td data-label="Prix" className="right mono">{money(r.prix)}</td>
              {['initial', 'ajout', 'sortie', 'expire', 'vente'].map((k) => <td key={k} data-label={k} className="right mono">{r[k] ?? 0}</td>)}
              <td data-label="Reste" className="right"><Badge tone={(r.reste ?? 0) <= 0 ? 'red' : r.reste <= 10 ? 'amber' : 'green'}>{r.reste ?? 0}</Badge></td>
              <td className="actions-cell">{w && <div className="actions">{Object.entries(TYPES).map(([t, [l, Ic]]) => <button key={t} className="btn icon sm" title={l} onClick={() => setM({ produit: r.produit, type: t })}><Ic size={15} /></button>)}</div>}</td>
            </motion.tr>))}</tbody>
        </table></div>
      )}
      <Modal open={!!m} onClose={() => setM(null)} title={m ? `${TYPES[m.type][0]} — ${m.produit}` : ''}
        footer={<><button className="btn" onClick={() => setM(null)}>Annuler</button><button className="btn primary" disabled={!Number(qte)} onClick={submit}>Valider</button></>}>
        <div className="grid">
          <Field label="Quantité"><input className="input" type="number" min="1" autoFocus value={qte} onChange={(e) => setQte(e.target.value)} /></Field>
          {m?.type === 'sortie' && <Field label="Destination"><input className="input" value={lieu} onChange={(e) => setLieu(e.target.value)} /></Field>}
        </div>
      </Modal>
    </>
  );
}
