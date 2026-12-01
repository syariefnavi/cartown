// Car Town HD - standalone game server.
//   node server/index.js        (settings: .env, see .env.example)
// Players arrive through wkwk.fun (the game runs in its play page); everything except the login page needs a
// game session, including the art, so the files can't be pulled without an account.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cfg = require('./config');
const store = require('./store');
const session = require('./session');
const wkwk = require('./wkwk');
const social = require('./social');
const engine = require('./engine');
const catalog = require('./catalog');
const events = require('./events');
const locales = require('./locales');
const payments = require('./payments');
const photos = require('./photos');
const { CarTownGame, sharedCatalog } = require('./game');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');           // behind nginx / a local proxy

// ── security headers ─────────────────────────────────────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', `frame-ancestors 'self' ${cfg.WKWK_ORIGIN}${cfg.FRAME_ORIGINS ? ' ' + cfg.FRAME_ORIGINS : ''}`);
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// ── rate limits: per IP for everything, stricter for logins ──────────────────────────────────────────────
function limiter(windowMs, max) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const k = (req.ip || '') + (req.userId ? ':' + req.userId : '');
    const n = (hits.get(k) || 0) + 1;
    hits.set(k, n);
    if (n > max) { res.setHeader('Retry-After', Math.ceil(windowMs / 1000)); return res.status(429).send('Too many requests'); }
    next();
  };
}
const loginLimit = limiter(60000, 20);
const apiLimit = limiter(60000, 1200);
const assetLimit = limiter(60000, 6000);
// scrape guard: a play session loads a few thousand files; the whole library is ~190k. Each player gets a daily
// asset budget; going over it is refused and logged (data/scrape.log) so the account can be checked / banned.
const DAILY_ASSETS = +process.env.DAILY_ASSET_LIMIT || 60000;
const assetDay = new Map();
let assetDayKey = new Date().toISOString().slice(0, 10);
function assetBudget(req, res, next) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== assetDayKey) { assetDay.clear(); assetDayKey = today; }
  const n = (assetDay.get(req.userId) || 0) + 1;
  assetDay.set(req.userId, n);
  if (n === DAILY_ASSETS + 1) {
    try { fs.appendFileSync(path.join(cfg.DATA, 'scrape.log'), `${new Date().toISOString()} user ${req.userId} ip ${req.ip} passed ${DAILY_ASSETS} asset requests\n`); } catch (e) {}
  }
  if (n > DAILY_ASSETS) return res.status(429).end();
  next();
}

// ── same-origin check for anything that changes state (the session cookie is SameSite=None inside wkwk.fun) ─
function sameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.headers.origin;
  const self = cfg.PUBLIC_ORIGIN || `${req.protocol}://${req.headers.host}`;
  if (origin && origin !== self) return res.status(403).json({ ok: false, error: 'bad origin' });
  next();
}
app.use(sameOrigin);

const raw = express.raw({ type: '*/*', limit: '12mb' });
const json = express.json({ limit: '64kb' });

// ── sessions ─────────────────────────────────────────────────────────────────────────────────────────────
function withUser(req, res, next) {
  const id = session.read(req);
  if (id && store.account(id) && !store.account(id).banned) req.userId = id;
  next();
}
app.use(withUser);
const needUser = (req, res, next) => req.userId ? next() : res.status(401).json({ ok: false, error: 'login required' });
const needUserAsset = (req, res, next) => req.userId ? next() : res.status(401).end();

const games = new Map();                       // user id -> CarTownGame (most recently used last)
function gameOf(userId) {
  let g = games.get(userId);
  if (g) { games.delete(userId); games.set(userId, g); return g; }
  const acc = store.account(userId);
  g = new CarTownGame(userId, acc && acc.name);
  games.set(userId, g);
  if (games.size > 500) games.delete(games.keys().next().value);
  return g;
}
const switches = () => events.load(sharedCatalog().advListXml + sharedCatalog().locsXml, []);

// ── login (wkwk.fun launch token) ────────────────────────────────────────────────────────────────────────
app.post('/api/session', loginLimit, json, (req, res) => {
  try {
    const who = wkwk.verifyLaunchToken(req.body && req.body.token);
    const acc = store.accountFor(who.wkwkId, { name: who.name, avatar: who.avatar });
    if (acc.banned) return res.status(403).json({ ok: false, error: 'banned' });
    const switched = req.userId !== acc.id;
    session.issue(res, acc.id);
    gameOf(acc.id);
    res.json({ ok: true, switched });
  } catch (e) {
    res.status(401).json({ ok: false, error: e.message });
  }
});
if (cfg.DEV_LOGIN) {
  console.warn('[cartown] DEV_LOGIN is on: /api/dev-login logs anyone in. Never use this in production.');
  app.post('/api/dev-login', loginLimit, json, (req, res) => {
    const name = String((req.body && req.body.name) || 'Dev').replace(/[^\w .-]/g, '').slice(0, 24) || 'Dev';
    const acc = store.accountFor('dev-' + name.toLowerCase(), { name });
    session.issue(res, acc.id);
    res.json({ ok: true });
  });
  // browser test kit (tools/testkit.js, window.ctTest), local development only
  app.get('/dev/testkit.js', (req, res) => res.type('application/javascript').sendFile(path.join(cfg.ROOT, 'tools', 'testkit.js')));
}
app.post('/api/logout', (req, res) => { session.clear(res); res.json({ ok: true }); });

// ── pages ────────────────────────────────────────────────────────────────────────────────────────────────
const PUB = path.join(cfg.ROOT, 'public');
const pageHtml = () => fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const loginHtml = () => fs.readFileSync(path.join(PUB, 'login.html'), 'utf8')
  .replace(/__WKWK_ORIGIN__/g, cfg.WKWK_ORIGIN).replace(/__WKWK_SLUG__/g, cfg.WKWK_GAME_SLUG).replace(/__DEV_LOGIN__/g, cfg.DEV_LOGIN ? '1' : '0');
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '"': '\\"' }[c]));
// art build number (assets/meta/build.json, written by tools/build-assets.js); the page adds it to art requests
function assetVersion() {
  try { return String(JSON.parse(fs.readFileSync(path.join(cfg.ASSETS, 'meta', 'build.json'), 'utf8')).version || ''); }
  catch (e) { return ''; }
}
app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!req.userId) return res.send(loginHtml());
  const boot = gameOf(req.userId).getBootConfig();
  boot.platform = { wkwkOrigin: cfg.WKWK_ORIGIN, slug: cfg.WKWK_GAME_SLUG, payments: payments.enabled(), assetVersion: assetVersion(),
    tutorial: gameOf(req.userId).tutorialStep() < 6 };   // beginner tutorial running: the page keeps the original camera
  const html = pageHtml()
    .replace(/<script type="application\/json" id="ct-boot">[\s\S]*?<\/script>/,
      `<script type="application/json" id="ct-boot">${JSON.stringify(boot).replace(/</g, '\\u003c')}</script>`)
    .replace(/Driver: [^<]*/, 'Driver: ' + String(boot.user.name).replace(/[<&]/g, ''));
  res.send(html);
});
app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));
app.get('/admin', (req, res) => { res.setHeader('X-Robots-Tag', 'noindex'); res.sendFile(path.join(PUB, 'admin.html')); });
app.get('/topup', (req, res) => res.sendFile(path.join(PUB, 'topup.html')));

// ── game API ─────────────────────────────────────────────────────────────────────────────────────────────
app.use('/api', apiLimit);
app.get('/api/cartown/boot', needUser, (req, res) => res.json(gameOf(req.userId).getBootConfig()));
app.get('/api/auth/csrf', needUser, (req, res) =>
  res.json({ ok: true, csrf_token: crypto.createHmac('sha256', cfg.SESSION_SECRET).update('csrf:' + req.userId).digest('base64url') }));
app.get('/api/game/catalog/:region', needUser, (req, res) => {
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, no-cache');
  res.send(catalog.build(switches()));
});
app.post('/api/game/call', needUser, raw, async (req, res) => {
  let xml;
  try { xml = await gameOf(req.userId).handleGameCall(req.body); } catch (e) { console.error('[game] call', req.userId, e); xml = '<x es="0" em="0"/>'; }
  res.setHeader('Content-Type', 'text/xml; charset=utf-8');
  res.send(xml);
});
app.post('/api/game/graphics-upload', needUser, raw, (req, res) => {
  let xml;
  try { xml = gameOf(req.userId).handleGraphicsUpload(req.body, req.headers['content-type']); } catch (e) { console.error('[game] upload', e); xml = '<x es="0" em="0"/>'; }
  res.setHeader('Content-Type', 'text/xml; charset=utf-8');
  res.send(xml);
});
app.post('/api/game/boot-log', (req, res) => res.status(204).end());
photos.routes(app, { needUser });            // Picture > Post!: keep the photo, answer its address (before /api/social/*)
app.all('/api/social/*', needUser, raw, (req, res) => social.handle(req, res, req.userId).catch(e => { console.error('[social]', e); res.status(500).json({ ok: false }); }));

// ── top-up (payments.js) ─────────────────────────────────────────────────────────────────────────────────
payments.routes(app, { needUser, json, raw, gameOf });

// ── admin: event / feature switches ──────────────────────────────────────────────────────────────────────
function adminOk(req) {
  const got = Buffer.from(String(req.headers['x-admin-token'] || ''));
  const want = Buffer.from(cfg.ADMIN_TOKEN);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
app.get('/api/admin/events', (req, res) => adminOk(req) ? res.json(events.describe(switches())) : res.status(401).json({ error: 'admin token required' }));
app.post('/api/admin/events', json, (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'admin token required' });
  res.json(events.describe(events.update(switches(), req.body || {})));
});
app.get('/api/admin/players', (req, res) => adminOk(req)
  ? res.json(store.allAccounts().map(a => ({ id: a.id, name: a.name, created: a.created, lastSeen: a.lastSeen, banned: !!a.banned })))
  : res.status(401).json({ error: 'admin token required' }));

// ── engine + assets (players only) ───────────────────────────────────────────────────────────────────────
app.get('/games/car_town/car_town_engine_bundle.hd.js', needUserAsset, (req, res) => {
  const b = engine.get();
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-cache');
  res.setHeader('ETag', b.etag);
  if (req.headers['if-none-match'] === b.etag) return res.status(304).end();
  res.send(b.body);
});

const A = (...p) => path.join(cfg.ASSETS, ...p);
const UPLOADS = path.join(cfg.DATA, 'ugg', 'u');
// art keeps its address when it is fixed (tools/build-assets.js), so browsers keep a copy for 10 minutes only, then
// re-check it (ETag / Last-Modified: an unchanged file costs a 304)
const assetOpts = { dotfiles: 'deny', maxAge: '10m', immutable: false };
function sendAsset(res, root, rel, next) {
  rel = rel.replace(/^\/+/, '');
  if (!rel || rel.includes('\0') || rel.split('/').includes('..')) return res.status(400).end();
  const tryFile = r => { try { return fs.statSync(path.join(root, r)).isFile(); } catch (e) { return false; } };
  // the engine asks for library.json.bin / framescripts.json.bin; files are stored either way
  let r = rel;
  if (!tryFile(r) && r.endsWith('.json.bin') && tryFile(r.slice(0, -4))) r = r.slice(0, -4);
  else if (!tryFile(r) && r.endsWith('.json') && tryFile(r + '.bin')) r = r + '.bin';
  if (!tryFile(r)) return next ? next() : res.status(404).end();
  if (r.endsWith('.json') || r.endsWith('.json.bin')) res.type('application/json');
  res.sendFile(r, { root, ...assetOpts });
}
const decode = p => { try { return decodeURIComponent(p); } catch (e) { return p; } };

app.get('/assets/car_town/ct-coche.webp', (req, res) => sendAsset(res, A('web', 'img'), 'ct-coche.webp'));   // logo: also on the login page
app.use(['/swflib', '/cdn', '/packs', '/games', '/assets'], needUserAsset, assetLimit, assetBudget);
app.use('/swflib/cdn/ugg/u', (req, res, next) => sendAsset(res, UPLOADS, decode(req.path), next));
app.use('/swflib', (req, res) => sendAsset(res, A('swflib'), decode(req.path).replace(/^(\/swflib)+/, '')));
locales.registerLocaleRoutes(app);            // /cdn/locale/id_ID etc. (extra languages)
app.use('/cdn', (req, res, next) => {
  // paint templates and 3D models are asked for as cars/<id>/... too
  const p = decode(req.path).replace(/^\/cars\//, '/data/6/cars/');
  sendAsset(res, A('cdn'), p, () => sendAsset(res, A('swflib', 'cdn'), p));
});
app.use('/packs', (req, res) => sendAsset(res, A('packs'), decode(req.path)));
app.use('/games/car_town/css', (req, res) => sendAsset(res, A('web', 'css'), decode(req.path)));
app.use('/games/car_town/js', (req, res) => sendAsset(res, A('web', 'js'), decode(req.path)));
app.get('/games/car_town/car_town_reflection.json', (req, res) => sendAsset(res, A('engine'), 'car_town_reflection.json'));

app.use((req, res) => res.status(404).send('Not found'));

app.listen(cfg.PORT, cfg.HOST, () => {
  console.log(`[cartown] Car Town HD on http://${cfg.HOST}:${cfg.PORT} (assets ${cfg.ASSETS}, data ${cfg.DATA})`);
  if (!cfg.WKWK_GAME_SECRET) console.warn('[cartown] WKWK_GAME_SECRET is not set: wkwk.fun logins will fail');
  setTimeout(() => { try { engine.get(); } catch (e) { console.error('[engine]', e.message); } }, 10);
});
