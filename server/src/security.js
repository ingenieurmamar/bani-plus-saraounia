import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from './config.js';

const ROUNDS = 12;

export const hashPassword = (plain) => bcrypt.hash(plain, ROUNDS);
export const isHashed = (s) => typeof s === 'string' && /^\$2[aby]\$/.test(s);

/** Compare un mot de passe saisi au stockage (bcrypt, ou ancien texte clair pendant la migration). */
export async function verifyPassword(plain, stored) {
  if (isHashed(stored)) return bcrypt.compare(plain, stored);
  const a = Buffer.from(String(plain));
  const b = Buffer.from(String(stored ?? ''));
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', ROUNDS);

export const passwordSchema = z
  .string()
  .min(8, 'Au moins 8 caractères')
  .max(100)
  .regex(/[a-z]/, 'Au moins une minuscule')
  .regex(/[A-Z]/, 'Au moins une majuscule')
  .regex(/[0-9]/, 'Au moins un chiffre');

export function signToken(user) {
  return jwt.sign({ sub: user.username, tv: user.token_version || 0 }, config.jwtSecret, {
    expiresIn: `${config.tokenTtlHours}h`,
    algorithm: 'HS256',
  });
}

export const verifyToken = (t) => jwt.verify(t, config.jwtSecret, { algorithms: ['HS256'] });

export const cookieOptions = (req) => {
  const isHttps =
    Boolean(req?.secure) ||
    req?.get?.('x-forwarded-proto')?.split(',')[0]?.trim() === 'https';

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    maxAge: config.tokenTtlHours * 3600 * 1000,
    path: '/',
  };
};

export function randomPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) out += chars[randomInt(chars.length)];
  return out + 'aA1';
}