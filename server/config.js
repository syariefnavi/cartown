// Settings from the environment (see .env.example). Secrets that are not given are generated once and kept in
// data/secrets.json (never logged), so a fresh install works without configuration.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.resolve(process.env.CT_ASSETS || path.join(ROOT, 'assets'));
const DATA = path.resolve(process.env.CT_DATA || path.join(ROOT, 'data'));
fs.mkdirSync(DATA, { recursive: true });

// tiny .env loader (no dependency): KEY=VALUE lines, # comments
try {
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (e) { /* no .env */ }

const secretsFile = path.join(DATA, 'secrets.json');
let secrets = {};
try { secrets = JSON.parse(fs.readFileSync(secretsFile, 'utf8')); } catch (e) { /* first start */ }
function secret(name, envName) {
  if (process.env[envName]) return process.env[envName];
  if (!secrets[name]) {
    secrets[name] = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretsFile, JSON.stringify(secrets, null, 1), { mode: 0o600 });
  }
  return secrets[name];
}

module.exports = {
  ROOT, ASSETS, DATA,
  PORT: +process.env.PORT || 3100,
  HOST: process.env.HOST || '127.0.0.1',
  // public origin of this game (https://cartown.example.com) - used for cookies and CSP
  PUBLIC_ORIGIN: process.env.PUBLIC_ORIGIN || '',
  SESSION_SECRET: secret('session', 'SESSION_SECRET'),
  ADMIN_TOKEN: secret('admin', 'ADMIN_TOKEN'),
  ASSET_SECRET: secret('asset', 'ASSET_SECRET'),
  // wkwk.fun platform (login, friends, sharing). WKWK_GAME_SECRET must equal wkwk.fun's secret for this game.
  WKWK_ORIGIN: (process.env.WKWK_ORIGIN || 'https://wkwk.fun').replace(/\/$/, ''),
  // wkwk.fun's backend: WKWK_API as given (e.g. https://api.wkwk.fun, which has no /api prefix), else <WKWK_ORIGIN>/api
  WKWK_API: (process.env.WKWK_API || (process.env.WKWK_ORIGIN || 'https://wkwk.fun').replace(/\/$/, '') + '/api').replace(/\/$/, ''),
  WKWK_GAME_SLUG: process.env.WKWK_GAME_SLUG || 'cartown',
  WKWK_GAME_SECRET: process.env.WKWK_GAME_SECRET || '',
  // local development: allow /dev-login without wkwk.fun (never set in production)
  DEV_LOGIN: process.env.DEV_LOGIN === '1',
  // where players' wkwk.fun avatars may be fetched from (https only; a host also allows its subdomains). The game
  // shows them from this server (server/social.js), never straight from these hosts.
  AVATAR_HOSTS: (process.env.AVATAR_HOSTS || 'res.cloudinary.com googleusercontent.com api.dicebear.com fbsbx.com fbcdn.net graph.facebook.com')
    .split(/\s+/).filter(Boolean).concat(new URL(process.env.WKWK_ORIGIN || 'https://wkwk.fun').hostname),
  // other sites that may show the game in a frame, space-separated (wkwk.fun always may), e.g. a local games portal
  FRAME_ORIGINS: (process.env.FRAME_ORIGINS || '').split(/\s+/).filter(o => /^https?:\/\/[\w.:-]+$/.test(o)).join(' '),
  // top-up / payments (payments.js): provider name or "off"
  PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER || 'off',
};
