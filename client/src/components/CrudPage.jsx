import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Pencil, Trash2, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { api, qs, run } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Modal, Confirm, Field, Empty, Skeleton, useDebounced } from './ui.jsx';

/**
 * Page CRUD pilotée par configuration.
 * columns : [{ key, label, render?(row), align? }]
 * fields  : [{ key, label, type?, options?, required?, span2?, readOnlyOnEdit? }]
 */
export default function CrudPage({ endpoint, module, columns, fields, pk = 'id', defaults = {}, noun = 'élément', searchable = true, pageSize = 15, extra, onChanged, beforeSave }) {
  const { can } = useAuth();
  const writable = can(module, 'w');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [term, setTerm] = useState('');
  const q = useDebounced(term);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState(null); // { mode, values }
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => { setPage(0); }, [q]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.get(`${endpoint}${qs({ q, limit: pageSize, offset: page * pageSize })}`)
      .then((r) => { if (alive) { setRows(r.rows); setTotal(r.total); } })
      .catch(() => {}).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [endpoint, q, page, tick, pageSize]);

  const reload = () => { setTick((t) => t + 1); onChanged?.(); };
  const openNew = () => { setErrors({}); setForm({ mode: 'new', values: { ...defaults } }); };
  const openEdit = (row) => { setErrors({}); setForm({ mode: 'edit', values: { ...row } }); };
  const set = (k, v) => setForm((f) => ({ ...f, values: { ...f.values, [k]: v } }));

  async function save() {
    const errs = {};
    fields.forEach((f) => { if (f.required && (form.values[f.key] === undefined || form.values[f.key] === '' || form.values[f.key] === null)) errs[f.key] = 'Obligatoire'; });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const body = {};
    fields.forEach((f) => { if (!(form.mode === 'edit' && f.readOnlyOnEdit)) body[f.key] = form.values[f.key] === '' ? null : form.values[f.key] ?? null; });
    const payload = beforeSave ? beforeSave(body, form.values) : body;
    setSaving(true);
    try {
      await run(
        form.mode === 'new' ? api.post(endpoint, payload) : api.put(`${endpoint}/${encodeURIComponent(form.values[pk])}`, payload),
        { loading: 'Enregistrement…', success: form.mode === 'new' ? `${noun} créé(e) avec succès` : `${noun} mis(e) à jour` }
      );
      setForm(null); reload();
    } catch { /* toast déjà affiché */ } finally { setSaving(false); }
  }

  async function remove() {
    try {
      await run(api.del(`${endpoint}/${encodeURIComponent(toDelete[pk])}`), { loading: 'Suppression…', success: `${noun} supprimé(e)` });
      setToDelete(null); reload();
    } catch { setToDelete(null); }
  }

  const pages = Math.max(Math.ceil(total / pageSize), 1);
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}>
        {searchable && (
          <div className="input-icon" style={{ flex: '1 1 260px', maxWidth: 420 }}>
            <Search size={16} />
            <input className="input" placeholder="Rechercher…" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Rechercher" />
          </div>
        )}
        <div className="spacer" />
        {extra}
        {writable && <button className="btn primary" onClick={openNew}><Plus size={16} />Ajouter</button>}
      </div>

      {loading && !rows.length ? <Skeleton /> : !rows.length ? <div className="card"><Empty text={q ? 'Aucun résultat pour cette recherche' : `Aucun(e) ${noun} enregistré(e)`} /></div> : (
        <div className="table-wrap">
          <table className="table stack">
            <thead><tr>{columns.map((c) => <th key={c.key} className={c.align === 'right' ? 'right' : ''}>{c.label}</th>)}{writable && <th />}</tr></thead>
            <tbody>
              <AnimatePresence initial={false}>
                {rows.map((r, i) => (
                  <motion.tr key={r[pk]} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i * 0.025, 0.3) }}>
                    {columns.map((c) => <td key={c.key} data-label={c.label} className={c.align === 'right' ? 'right mono' : ''}>{c.render ? c.render(r) : r[c.key]}</td>)}
                    {writable && (
                      <td className="actions-cell"><div className="actions">
                        <button className="btn icon sm" onClick={() => openEdit(r)} aria-label="Modifier"><Pencil size={15} /></button>
                        <button className="btn icon sm" style={{ color: 'var(--danger)' }} onClick={() => setToDelete(r)} aria-label="Supprimer"><Trash2 size={15} /></button>
                      </div></td>
                    )}
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}

      {total > pageSize && (
        <div className="pager">
          <span>{total} résultats</span>
          <button className="btn icon sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Précédent"><ChevronLeft size={16} /></button>
          <span>{page + 1} / {pages}</span>
          <button className="btn icon sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} aria-label="Suivant"><ChevronRight size={16} /></button>
        </div>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.mode === 'new' ? `Nouveau / nouvelle ${noun}` : `Modifier ${noun}`}
        footer={<><button className="btn" onClick={() => setForm(null)}>Annuler</button><button className="btn primary" disabled={saving} onClick={save}>{saving && <span className="spinner" />}Enregistrer</button></>}>
        {form && (
          <div className="form-grid">
            {fields.map((f) => (
              <Field key={f.key} label={`${f.label}${f.required ? ' *' : ''}`} error={errors[f.key]} className={f.span2 ? 'span2' : ''}>
                {f.options ? (
                  <select className="input" value={form.values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
                    <option value="">— Choisir —</option>
                    {f.options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
                  </select>
                ) : (
                  <input className="input" type={f.type || 'text'} value={form.values[f.key] ?? ''} disabled={form.mode === 'edit' && f.readOnlyOnEdit}
                    onChange={(e) => set(f.key, f.type === 'number' ? e.target.value : e.target.value)} />
                )}
              </Field>
            ))}
          </div>
        )}
      </Modal>
      <Confirm open={!!toDelete} message={<>Supprimer définitivement <b>{toDelete && (toDelete.nom || toDelete.designation || toDelete.intitule || toDelete.libelle || toDelete[pk])}</b> ? Cette action est irréversible.</>} onConfirm={remove} onClose={() => setToDelete(null)} />
    </>
  );
}
