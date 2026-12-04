import mysql from 'mysql2/promise';
import { config } from './config.js';

export const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: process.env.VERCEL ? 1 : 10,
  maxIdle: process.env.VERCEL ? 1 : 10,
  idleTimeout: 10000,
  enableKeepAlive: true,
  dateStrings: true,           // DATE/DATETIME renvoyés en texte (pas de décalage de fuseau)
  charset: 'utf8mb4',
  namedPlaceholders: false,
});

/** Requête paramétrée → tableau de lignes. */
export async function q(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** Exécute fn(conn) dans une transaction. */
export async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

/** Prochain code "n/yy" (ex. 14/26) pour une colonne texte. */
export async function nextCode(conn, table, col, date = new Date()) {
  const yy = String(date.getFullYear()).slice(-2);
  const [[row]] = await conn.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(${col}, '/', 1) AS UNSIGNED)), 0) + 1 AS n
       FROM ${table} WHERE ${col} LIKE ? FOR UPDATE`,
    [`%/${yy}`]
  );
  return `${row.n}/${yy}`;
}
