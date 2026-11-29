// wkwk.fun platform link (replaces Facebook).
//   Login:   the play page on wkwk.fun hands the game a launch token (HS256 JWT, 2 minutes, aud = this game's slug,
//            signed with the secret this game shares with wkwk.fun). POST /api/session swaps it for a game session.
//   Friends: server to server, GET <wkwk>/api/games/sdk/friends with a 60-second JWT we sign with the same secret
//            (iss = our slug, aud = "wkwk-sdk", sub = the player's wkwk.fun id). Cached 60 s per player.
//   Share / add friend: the game page asks the wkwk.fun page around it (postMessage); see public/index.html.
const crypto = require('crypto');
const { WKWK_ORIGIN, WKWK_API, WKWK_GAME_SLUG, WKWK_GAME_SECRET } = require('./config');

const b64u = buf => Buffer.from(buf).toString('base64url');
function signJwt(payload, secret) {
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(head + '.' + body).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function verifyJwt(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('bad token');
  const head = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
  if (head.alg !== 'HS256') throw new Error('bad alg');
  const good = crypto.createHmac('sha256', secret).update(parts[0] + '.' + parts[1]).digest('base64url');
  if (good.length !== parts[2].length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(parts[2]))) throw new Error('bad signature');
  const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  const now = Math.floor(Date.now() / 1000);
  if (!(p.exp > now)) throw new Error('expired');
  if (p.nbf && p.nbf > now + 30) throw new Error('not yet valid');
  return p;
}

const seenJti = new Map();   // launch tokens are single use
function verifyLaunchToken(token) {
  if (!WKWK_GAME_SECRET) throw new Error('WKWK_GAME_SECRET not set');
  const p = verifyJwt(token, WKWK_GAME_SECRET);
  if (p.iss && p.iss.replace(/\/$/, '') !== WKWK_ORIGIN) throw new Error('wrong issuer');
  if (p.aud !== WKWK_GAME_SLUG) throw new Error('wrong audience');
  if (!p.sub) throw new Error('no user');
  if (p.jti) {
    if (seenJti.has(p.jti)) throw new Error('token already used');
    seenJti.set(p.jti, p.exp);
    if (seenJti.size > 5000) for (const [k, exp] of seenJti) if (exp < Date.now() / 1000) seenJti.delete(k);
  }
  return { wkwkId: String(p.sub), name: p.name || 'Driver', avatar: p.avatar || '' };
}

const friendCache = new Map();
async function friendsOf(wkwkId) {
  if (!WKWK_GAME_SECRET || !wkwkId) return [];
  const c = friendCache.get(wkwkId);
  if (c && c.until > Date.now()) return c.list;
  const now = Math.floor(Date.now() / 1000);
  const jwt = signJwt({ iss: WKWK_GAME_SLUG, aud: 'wkwk-sdk', sub: wkwkId, iat: now, exp: now + 60, jti: crypto.randomUUID() }, WKWK_GAME_SECRET);
  try {
    const r = await fetch(`${WKWK_API}/games/sdk/friends?limit=300`, { headers: { Authorization: `Bearer ${jwt}` }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    const list = (data.friends || []).map(f => ({ id: String(f.id), name: String(f.name || f.username || 'Friend').slice(0, 24), avatar: f.avatar || '' }));
    friendCache.set(wkwkId, { list, until: Date.now() + 60000 });
    return list;
  } catch (e) {
    console.warn('[wkwk] friends', e.message);
    return c ? c.list : null;   // null: unknown (wkwk.fun unreachable), not "follows nobody"
  }
}

module.exports = { verifyLaunchToken, friendsOf, signJwt, verifyJwt };
