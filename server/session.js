// Player sessions: a signed, http-only cookie "ct_s" = base64url(user id . expiry) . HMAC. No server-side
// session table, so restarts keep players logged in. 30 days; renewed on each game start.
const crypto = require('crypto');
const { SESSION_SECRET, PUBLIC_ORIGIN } = require('./config');

const NAME = 'ct_s';
const TTL = 30 * 86400;
const b64 = s => Buffer.from(s).toString('base64url');
const sign = data => crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');

function issue(res, userId) {
  const exp = Math.floor(Date.now() / 1000) + TTL;
  const data = b64(`${userId}.${exp}`);
  const secure = /^https:/.test(PUBLIC_ORIGIN);
  // inside the wkwk.fun iframe the game is a third-party site: the cookie must be SameSite=None; Secure
  const same = secure ? 'None; Secure' : 'Lax';
  res.setHeader('Set-Cookie', `${NAME}=${data}.${sign(data)}; Path=/; HttpOnly; SameSite=${same}; Max-Age=${TTL}${secure ? '; Partitioned' : ''}`);
}

function read(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)ct_s=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/);
  if (!m) return null;
  const good = sign(m[1]);
  if (good.length !== m[2].length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(m[2]))) return null;
  const [id, exp] = Buffer.from(m[1], 'base64url').toString().split('.');
  if (!id || !(+exp > Date.now() / 1000)) return null;
  return id;
}

function clear(res) { res.setHeader('Set-Cookie', `${NAME}=; Path=/; HttpOnly; Max-Age=0`); }

module.exports = { issue, read, clear };
