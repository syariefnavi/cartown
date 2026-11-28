// Top-up: buy credits (and coins) with real money.
// The payment provider is set later (PAYMENT_PROVIDER): until then the shop page shows the packages and says
// top-up is not open yet. Providers:
//   off      no purchases (default)
//   manual   the player creates an order and pays outside the game; an admin approves it (/api/admin/orders)
//   <gateway> e.g. xendit / wkwk wallet: add a module in providers/ with create(order) -> { payUrl } and
//            verifyWebhook(req) -> { orderId, paid }. Credits are only ever granted by the server, once per order.
// Orders: data/orders.json. Packages: data/topup.json (written with defaults on first start; edit to change).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA, PAYMENT_PROVIDER, ADMIN_TOKEN } = require('./config');

const PKG_FILE = path.join(DATA, 'topup.json');
const ORDERS = path.join(DATA, 'orders.json');
const DEFAULT_PACKAGES = {
  currency: 'IDR',
  packages: [
    { id: 'c10', name: '10 Car Town credits', credits: 10, coins: 0, price: 15000 },
    { id: 'c25', name: '25 Car Town credits', credits: 25, coins: 0, price: 35000 },
    { id: 'c60', name: '60 Car Town credits', credits: 60, coins: 0, price: 75000 },
    { id: 'c150', name: '150 Car Town credits', credits: 150, coins: 0, price: 175000 },
    { id: 'm50k', name: '50,000 coins', credits: 0, coins: 50000, price: 15000 },
  ],
};
if (!fs.existsSync(PKG_FILE)) fs.writeFileSync(PKG_FILE, JSON.stringify(DEFAULT_PACKAGES, null, 1));
const packages = () => { try { return JSON.parse(fs.readFileSync(PKG_FILE, 'utf8')); } catch (e) { return DEFAULT_PACKAGES; } };

let orders = [];
try { orders = JSON.parse(fs.readFileSync(ORDERS, 'utf8')); } catch (e) { /* none */ }
function saveOrders() {
  fs.writeFileSync(ORDERS + '.tmp', JSON.stringify(orders, null, 1));
  fs.renameSync(ORDERS + '.tmp', ORDERS);
}

let provider = null;
if (!['off', 'manual'].includes(PAYMENT_PROVIDER)) {
  try { provider = require(`./providers/${PAYMENT_PROVIDER.replace(/[^a-z0-9_-]/gi, '')}`); }
  catch (e) { console.warn(`[topup] provider "${PAYMENT_PROVIDER}" not found; top-up is off`); }
}
const enabled = () => PAYMENT_PROVIDER === 'manual' || !!provider;

function adminOk(req) {
  const got = Buffer.from(String(req.headers['x-admin-token'] || ''));
  const want = Buffer.from(ADMIN_TOKEN);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// grant once: an order moves pending -> paid exactly one time
function fulfil(order, gameOf) {
  if (order.status === 'paid') return false;
  const g = gameOf(order.user);
  g.state.user.credits = (+g.state.user.credits || 0) + order.credits;
  g.state.user.coins = (+g.state.user.coins || 0) + order.coins;
  g.saveState();
  order.status = 'paid';
  order.paidAt = Date.now();
  saveOrders();
  console.log(`[topup] order ${order.id} paid: user ${order.user} +${order.credits} credits +${order.coins} coins`);
  return true;
}

function routes(app, { needUser, json, raw, gameOf }) {
  app.get('/api/topup/packages', needUser, (req, res) => res.json({ enabled: enabled(), provider: enabled() ? PAYMENT_PROVIDER : 'off', ...packages() }));
  app.get('/api/topup/orders', needUser, (req, res) => res.json(orders.filter(o => o.user === req.userId).slice(-20).reverse()));
  app.post('/api/topup/orders', needUser, json, async (req, res) => {
    if (!enabled()) return res.status(503).json({ ok: false, error: 'topup_not_open' });
    const pkg = packages().packages.find(p => p.id === String(req.body && req.body.package));
    if (!pkg) return res.status(400).json({ ok: false, error: 'unknown package' });
    if (orders.filter(o => o.user === req.userId && o.status === 'pending').length >= 5) return res.status(429).json({ ok: false, error: 'too many open orders' });
    const order = { id: 'CT' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase(),
      user: req.userId, package: pkg.id, credits: +pkg.credits || 0, coins: +pkg.coins || 0, price: pkg.price,
      currency: packages().currency, status: 'pending', created: Date.now(), provider: PAYMENT_PROVIDER };
    try {
      if (provider) Object.assign(order, await provider.create(order));
    } catch (e) {
      console.error('[topup] provider create', e);
      return res.status(502).json({ ok: false, error: 'payment provider error' });
    }
    orders.push(order);
    saveOrders();
    res.json({ ok: true, order: { id: order.id, status: order.status, payUrl: order.payUrl || null, price: order.price, currency: order.currency } });
  });
  // gateway callback (signature checked by the provider module)
  app.post('/api/topup/webhook/:provider', raw, (req, res) => {
    if (!provider || req.params.provider !== PAYMENT_PROVIDER) return res.status(404).end();
    let r;
    try { r = provider.verifyWebhook(req); } catch (e) { console.warn('[topup] webhook rejected', e.message); return res.status(401).end(); }
    const order = orders.find(o => o.id === r.orderId);
    if (!order) return res.status(404).end();
    if (r.paid && +r.amount === +order.price) fulfil(order, gameOf);
    else if (r.failed) { order.status = 'failed'; saveOrders(); }
    res.json({ ok: true });
  });
  // admin (manual provider): list and approve / reject
  app.get('/api/admin/orders', (req, res) => adminOk(req) ? res.json(orders.slice(-200).reverse()) : res.status(401).end());
  app.post('/api/admin/orders/:id/:action', (req, res) => {
    if (!adminOk(req)) return res.status(401).end();
    const order = orders.find(o => o.id === req.params.id);
    if (!order) return res.status(404).end();
    if (req.params.action === 'approve') fulfil(order, gameOf);
    else if (req.params.action === 'reject' && order.status === 'pending') { order.status = 'rejected'; saveOrders(); }
    res.json(order);
  });
}

module.exports = { routes, enabled };
