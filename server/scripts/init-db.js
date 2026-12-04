// Importe bani_plus.sql (si la base est vide), applique migration.sql et re-hache les mots de passe.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { config } from '../src/config.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../database');
const { database, ...conn } = config.db;

const root = await mysql.createConnection({ ...conn, multipleStatements: true, charset: 'utf8mb4' });
await root.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`);
await root.query(`USE \`${database}\``);

const [tables] = await root.query("SHOW TABLES LIKE 'users'");
if (tables.length === 0) {
  console.log('→ Import de bani_plus.sql …');
  await root.query(fs.readFileSync(path.join(dir, 'bani_plus.sql'), 'utf8'));
} else {
  console.log('→ Base déjà importée, import ignoré.');
}

console.log('→ Migration …');
// Découpe simple : les instructions PREPARE/EXECUTE sont sur une seule ligne chacune.
await root.query(fs.readFileSync(path.join(dir, 'migration.sql'), 'utf8'));

console.log('→ Hachage des mots de passe en clair …');
const [users] = await root.query("SELECT username, password FROM users WHERE password NOT LIKE '$2%'");
for (const u of users) {
  const hash = await bcrypt.hash(u.password, 12);
  await root.query('UPDATE users SET password = ?, must_change_password = 1 WHERE username = ?', [hash, u.username]);
}
console.log(`   ${users.length} compte(s) sécurisé(s). Ils devront changer leur mot de passe à la prochaine connexion.`);
console.log('✔ Base prête.');
await root.end();
