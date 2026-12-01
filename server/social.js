// The social API the game's Facebook layer calls (/api/social/...), answered from wkwk.fun:
//   friends = the wkwk.fun people this player follows who also play Car Town (have a save here), plus anyone with a
//   friend-race challenge to this player still open (follows are one-way).
// There is no separate add-friend / request / invite system any more: adding friends happens on wkwk.fun.
const store = require('./store');
const wkwk = require('./wkwk');
const { AVATAR_HOSTS, WKWK_ORIGIN, DEV_LOGIN, WKWK_GAME_SECRET } = require('./config');

// ── profile photos ───────────────────────────────────────────────────────────────────────────────────────────
// The engine asks /api/social/graph/<id>/picture for every player photo (patch profile-photos-wkwk). The photo is
// the player's wkwk.fun avatar, fetched here and served from this origin: the game draws it into its canvas (a
// picture from another site would taint it), wkwk.fun's default avatar is an SVG the game cannot use, and avatar
// addresses stay on the server. Only https addresses on AVATAR_HOSTS are fetched. No photo -> 404, and the game
// shows its "?" portrait.
const hostOk = h => AVATAR_HOSTS.some(a => h === a || h.endsWith('.' + a));
function avatarSource(avatar) {
  let u;
  try { u = new URL(avatar, WKWK_ORIGIN); } catch (e) { return null; }
  if (u.protocol !== 'https:' || !hostOk(u.hostname)) return null;
  if (u.hostname === 'api.dicebear.com') {
    u.pathname = u.pathname.replace(/\/svg$/, '/png');        // default wkwk.fun avatar: ask for a bitmap
    u.searchParams.set('size', '128');
  } else if (u.hostname === 'res.cloudinary.com' && u.pathname.includes('/image/upload/')) {
    u.pathname = u.pathname.replace('/image/upload/', '/image/upload/c_fill,g_face,w_128,h_128,f_jpg/');   // small JPEG
  }
  return u.toString();
}
// the engine's loader recognises a picture without a file extension by its first bytes: PNG, JPEG or GIF only
// (no WebP), so ask for those and serve nothing else
const PHOTO_TYPES = /^image\/(jpeg|png|gif)$/;
const photos = new Map();   // source address -> { buf, type, until } or { miss, until }
async function fetchPhoto(src) {
  const hit = photos.get(src);
  if (hit && hit.until > Date.now()) return hit;
  let entry;
  try {
    let url = src, r;
    for (let hop = 0; ; hop++) {      // follow redirects ourselves, only to allowed hosts
      r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { Accept: 'image/png,image/jpeg,image/gif' } });
      const loc = r.status >= 300 && r.status < 400 && r.headers.get('location');
      if (!loc) break;
      const next = new URL(loc, url);
      if (hop >= 3 || next.protocol !== 'https:' || !hostOk(next.hostname)) throw new Error('redirect to ' + next.hostname);
      url = next.toString();
    }
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!r.ok || !PHOTO_TYPES.test(type)) throw new Error(`HTTP ${r.status} ${type}`);
    if (+r.headers.get('content-length') > 1e6) throw new Error('too big');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 1e6) throw new Error('too big');
    entry = { buf, type, until: Date.now() + 6 * 3600e3 };
  } catch (e) {
    console.warn('[photos]', new URL(src).hostname, e.message);
    entry = { miss: true, until: Date.now() + 10 * 60e3 };
  }
  photos.delete(src);
  photos.set(src, entry);
  if (photos.size > 500) photos.delete(photos.keys().next().value);
  return entry;
}

function profileOf(id) {
  const acc = store.account(id);
  const st = store.loadState(id);
  if (!acc || !st) return null;
  const u = st.user, a = u.avatar || {};
  const num = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
  return {
    id: String(id), first_name: acc.name || u.name || 'Driver', last_name: '', name: acc.name || u.name || 'Driver',
    gender: '', locale: 'en_US', installed: true, picture: `/api/social/graph/${id}/picture`,
    level: u.level || 1, xp: u.xp || 0, online: Date.now() - (acc.lastSeen || 0) < 5 * 60000, last_seen: Math.floor((acc.lastSeen || 0) / 1000),
    u: {
      id: String(id), x: u.xp || 0, gv: u.garage_value || 0, lvl: u.level || 1, la: u.landID || 1,
      hd: num(a.hd, 68), e: num(a.e, 1), mo: num(a.mo, 12), eb: num(a.eb, 20), fh: num(a.fh, 0), hi: num(a.hi, 33),
      mi: num(a.mi, 0), h: num(a.h, 0), t: num(a.t, 53), b: num(a.b, 57), n: num(a.n, 60), es: num(a.es, 5425),
      mos: num(a.mos, 5300), ebs: num(a.ebs, 7226), fhs: num(a.fhs, 0), hs: num(a.hs, 0), mis: num(a.mis, 0),
      ns: num(a.ns, 6200), hds: num(a.hds, 20000), rw: 0, rl: 0, cw: 0, rh: 0, fc: 0, rhw: 0, rhl: 0, text: '',
    },
  };
}

// players with a friend-race challenge to this player that can still be answered (server/races.js): follows on wkwk.fun
// are one-way, so the challenger may not be in this player's follows; without them in the friends list the game
// would never show the challenge (RaceRefresh only matches races to neighbours)
function openChallengers(userId) {
  const me = String(userId), t = Math.floor(Date.now() / 1000);
  return store.races.list().filter(r => r.u2 === me && r.ended1 && !r.hr2 && !r.dc && (r.exp || 0) > t).map(r => r.u1);
}

// friends who play: the wkwk.fun people this player follows and the players who follow this player (friendship
// counts both ways: one follow is enough for both to race, visit and see each other), plus open challengers
async function friendIds(userId) {
  const me = String(userId);
  const acc = store.account(me);
  if (!acc || !acc.wkwk) return [];
  const ids = [];
  const add = id => { if (id && id !== me && !ids.includes(id) && store.account(id)) ids.push(id); };
  // local testing (DEV_LOGIN, no wkwk.fun secret): dev players are all friends with each other
  if (DEV_LOGIN && !WKWK_GAME_SECRET && String(acc.wkwk).startsWith('dev-')) {
    store.allAccounts().filter(a => String(a.wkwk || '').startsWith('dev-')).forEach(a => add(a.id));
  } else {
    const list = await wkwk.friendsOf(acc.wkwk);    // null when wkwk.fun could not be reached: keep what we knew
    if (list) {
      const followed = [];
      for (const f of list) {
        const id = store.ctIdForWkwk(f.id);
        if (!id || id === me) continue;
        store.updateProfile(id, { avatar: f.avatar }); // friends' photos stay current between their logins
        followed.push(id);
      }
      store.follows.set(me, followed);
    }
    for (const id of store.follows.ids(me)) add(id);
    for (const id of store.follows.followersOf(me)) add(id);
  }
  for (const id of openChallengers(me)) add(id);
  return ids;
}

// may this player see that player's garage, cars and photo? themselves, friends, and anyone they raced (a race is kept
// two weeks: the results screen shows both cars and photos even when the two do not follow each other)
async function canSee(userId, id) {
  const me = String(userId);
  id = String(id);
  if (id === me) return true;
  if (store.races.list().some(r => (r.u1 === me && r.u2 === id) || (r.u2 === me && r.u1 === id))) return true;
  return (await friendIds(me)).includes(id);
}

async function handle(req, res, userId) {
  const p = req.path.replace(/^\/api\/social/, '');
  const me = profileOf(userId);
  if (!me) return res.status(401).json({ ok: false, error: 'no session' });
  const graphUser = x => ({ id: x.id, first_name: x.first_name, last_name: '', name: x.name, locale: 'en_US', installed: true, picture: { data: { url: x.picture } } });

  if (/^\/graph\/[^/]+\/picture/.test(p)) {
    const seg = p.split('/')[2];
    const id = seg === 'me' ? String(userId) : seg;
    // your own photo, your friends' (customers, friends bar, their garages) and race opponents'; nobody else's
    const visible = await canSee(userId, id);
    const acc = visible ? store.account(id) : null;
    const src = acc && acc.avatar ? avatarSource(acc.avatar) : null;
    const photo = src ? await fetchPhoto(src) : null;
    if (!photo || photo.miss) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).end();
    }
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.setHeader('Content-Type', photo.type);
    return res.end(photo.buf);
  }
  if (p.startsWith('/graph/me/friends')) {
    const ids = await friendIds(userId);
    return res.json({ data: ids.map(profileOf).filter(Boolean).map(graphUser), paging: {} });
  }
  if (p.startsWith('/graph/me')) return res.json(graphUser(me));
  if (p.startsWith('/me')) {
    return res.json({ user: { id: me.id, first_name: me.first_name, name: me.name, level: me.level, xp: me.xp, online: true, picture: me.picture },
      settings: { display_name: me.name, username: me.name } });
  }
  if (p.startsWith('/users')) {
    // POST {ids}: profiles of yourself and your friends only (a neighbour bar / hiring list)
    let body = req.body;
    if (Buffer.isBuffer(body)) { try { body = JSON.parse(body.toString('utf8') || '{}'); } catch (e) { body = {}; } }
    const allowed = new Set([String(userId), ...(await friendIds(userId))]);
    const ids = (Array.isArray(body && body.ids) ? body.ids : [userId]).map(String).filter(id => allowed.has(id)).slice(0, 300);
    return res.json({ users: ids.map(profileOf).filter(Boolean), ok: true });
  }
  if (p.startsWith('/neighborhood')) {
    const ids = await friendIds(userId);
    return res.json({ neighbors: ids.map(profileOf).filter(Boolean), counts: { neighbors: ids.length, requests_in: 0, gifts_in: 0 },
      limits: { neighbors_max: 300, requests_per_day: 0 }, ok: true });
  }
  if (p.startsWith('/counts')) {
    const ids = await friendIds(userId);
    const now = Math.floor(Date.now() / 1000);
    return res.json({ counts: { neighbors: ids.length, requests_in: 0, gifts_in: 0 }, last_neighbor_at: now, serverTime: now, ok: true });
  }
  if (p.startsWith('/requests')) return res.json({ incoming: [], outgoing: [], ok: true });
  if (p.startsWith('/gifts')) return res.json({ level: me.level, offer: [], incoming: [], ok: true });
  if (p.startsWith('/invites')) return res.json({ invites: [], sponsorships: [], ok: true });
  // search / add / accept / invite codes: friends are managed on wkwk.fun
  return res.status(410).json({ ok: false, error: 'use_wkwk_friends' });
}

module.exports = { handle, profileOf, friendIds, canSee };
