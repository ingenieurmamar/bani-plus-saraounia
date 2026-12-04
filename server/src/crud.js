import express from 'express';
import { z } from 'zod';
import { q, tx } from './db.js';
import { need, wrap, httpError } from './middleware.js';
import { audit } from './audit.js';

/**
 * Fabrique de routes CRUD sécurisées (requêtes paramétrées, champs en liste blanche).
 * fields : { colonne: 's' | 's!' | 'n' | 'n!' | 'd' | 'd!' }   (! = obligatoire)
 */
const spec = (s) => {
  const required = s.endsWith('!');
  const base =
    s[0] === 'n' ? z.coerce.number({ invalid_type_error: 'Nombre invalide' })
    : s[0] === 'd' ? z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Date invalide (AAAA-MM-JJ)')
    : z.string().trim().max(255, 'Texte trop long');
  return required ? (s[0] === 's' ? base.min(1, 'Obligatoire') : base) : base.nullish().or(z.literal('').transform(() => null));
};

export function crud({
  path, table, pk = 'id', fields, search = [], order = pk, module, label,
  stamp = 'users', autoId, extraWhere, deleteGuard, orderDir = 'ASC',
}) {
  const router = express.Router();
  const schema = z.object(Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, spec(s)])));
  const cols = Object.keys(fields);

  router.get('/', need(module), wrap(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 25, 500);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const where = [];
    const params = [];
    if (req.query.q && search.length) {
      where.push('(' + search.map((c) => `${c} LIKE ?`).join(' OR ') + ')');
      search.forEach(() => params.push(`%${req.query.q}%`));
    }
    for (const c of cols) {
      if (req.query[c] !== undefined && req.query[c] !== '' && c !== 'q') { where.push(`${c} = ?`); params.push(req.query[c]); }
    }
    if (extraWhere) { where.push(extraWhere); }
    const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const sel = [pk, ...cols.filter((c) => c !== pk)].join(', ');
    const rows = await q(`SELECT ${sel} FROM ${table} ${W} ORDER BY ${order} ${orderDir} LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const [{ total }] = await q(`SELECT COUNT(*) AS total FROM ${table} ${W}`, params);
    res.json({ rows, total });
  }));

  router.post('/', need(module, 'w'), wrap(async (req, res) => {
    const data = schema.parse(req.body);
    // Lu avant la transaction : le pool n'a qu'une connexion sur Vercel
    const hasUserCol = stamp ? await hasColumn(table, stamp) : false;
    const out = await tx(async (conn) => {
      const rec = { ...data };
      if (autoId) rec[pk] = await autoId(conn, rec);
      const names = Object.keys(rec).filter((k) => rec[k] !== undefined);
      const hasStamp = hasUserCol && !names.includes(stamp);
      if (hasStamp) { names.push(stamp); rec[stamp] = req.user.username; }
      await conn.query(
        `INSERT INTO ${table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`,
        names.map((n) => rec[n] ?? null)
      );
      return rec;
    });
    await audit(req, label || table.toUpperCase(), `Création ${label || table} : ${out[pk] ?? ''}`);
    res.status(201).json({ ok: true, row: out });
  }));

  router.put('/:id', need(module, 'w'), wrap(async (req, res) => {
    const data = schema.partial().parse(req.body);
    const names = Object.keys(data).filter((k) => k !== pk && data[k] !== undefined);
    if (!names.length) throw httpError(400, 'Aucune modification');
    const r = await q(`UPDATE ${table} SET ${names.map((n) => `${n} = ?`).join(', ')} WHERE ${pk} = ?`, [...names.map((n) => data[n] ?? null), req.params.id]);
    if (!r.affectedRows) throw httpError(404, 'Élément introuvable');
    await audit(req, label || table.toUpperCase(), `Modification ${label || table} : ${req.params.id}`);
    res.json({ ok: true });
  }));

  router.delete('/:id', need(module, 'w'), wrap(async (req, res) => {
    if (deleteGuard) await deleteGuard(req.params.id);
    const r = await q(`DELETE FROM ${table} WHERE ${pk} = ?`, [req.params.id]);
    if (!r.affectedRows) throw httpError(404, 'Élément introuvable');
    await audit(req, label || table.toUpperCase(), `Suppression ${label || table} : ${req.params.id}`);
    res.json({ ok: true });
  }));

  return { path, router };
}

const colCache = new Map();
async function hasColumn(table, col) {
  const key = `${table}.${col}`;
  if (!colCache.has(key)) {
    const rows = await q('SHOW COLUMNS FROM ?? LIKE ?', [table, col]);
    colCache.set(key, rows.length > 0);
  }
  return colCache.get(key);
}