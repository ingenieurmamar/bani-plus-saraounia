import 'dotenv/config';

const env = (k, d) => process.env[k] ?? d;
const isProd = env('NODE_ENV', 'development') === 'production' || Boolean(process.env.VERCEL);

const defaultOrigins = [
  'https://bani-plus-saraounia.vercel.app',
  'http://localhost:5173',
  'http://localhost:4010',
];

const extraOrigins = env('CLIENT_ORIGIN', '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const clientOrigins = [...new Set([...extraOrigins, ...defaultOrigins])];

export const config = {
  isProd,
  port: Number(env('PORT', 4000)),
  clientOrigin: clientOrigins[0] || 'https://bani-plus-saraounia.vercel.app',
  clientOrigins,
  db: {
    host: env('DB_HOST', '127.0.0.1'),
    port: Number(env('DB_PORT', 3306)),
    user: env('DB_USER', 'root'),
    password: env('DB_PASSWORD', ''),
    database: env('DB_NAME', 'bani_plus'),
    ssl: env('DB_SSL', 'false') === 'true' ? { rejectUnauthorized: false } : undefined,
  },
  jwtSecret: env('JWT_SECRET', 'change-me-with-a-long-random-string'),
  tokenTtlHours: Number(env('TOKEN_TTL_HOURS', 8)),
  maxFailedLogins: Number(env('MAX_FAILED_LOGINS', 5)),
  lockMinutes: Number(env('LOCK_MINUTES', 15)),
  cookieName: 'bani_token',
};

if (isProd && (config.jwtSecret.length < 32 || config.jwtSecret.startsWith('change-me'))) {
  throw new Error('JWT_SECRET invalide : définissez une valeur aléatoire de 32 caractères minimum en production.');
}