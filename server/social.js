// The social API the game's Facebook layer calls (/api/social/...), answered from wkwk.fun:
//   friends = the wkwk.fun people this player follows who also play Car Town (have a save here).
// There is no separate add-friend / request / invite system any more: adding friends happens on wkwk.fun.
const store = require('./store');
const wkwk = require('./wkwk');

const DEFAULT_PIC = '/assets/car_town/ct-coche.webp';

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

// friends who play: wkwk.fun follows mapped to Car Town ids
async function friendIds(userId) {
  const acc = store.account(userId);
  if (!acc || !acc.wkwk) return [];
  const list = await wkwk.friendsOf(acc.wkwk);
  return list.map(f => store.ctIdForWkwk(f.id)).filter(id => id && id !== String(userId));
}

async function handle(req, res, userId) {
  const p = req.path.replace(/^\/api\/social/, '');
  const me = profileOf(userId);
  if (!me) return res.status(401).json({ ok: false, error: 'no session' });
  const graphUser = x => ({ id: x.id, first_name: x.first_name, last_name: '', name: x.name, locale: 'en_US', installed: true, picture: { data: { url: x.picture } } });

  if (/^\/graph\/[^/]+\/picture/.test(p)) {
    const id = p.split('/')[2] === 'me' ? userId : p.split('/')[2];
    const acc = store.account(id);
    const url = acc && /^https:\/\//.test(acc.avatar || '') ? acc.avatar : DEFAULT_PIC;
    res.setHeader('Cache-Control', 'private, max-age=600');
    return res.redirect(302, url);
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

module.exports = { handle, profileOf, friendIds };
