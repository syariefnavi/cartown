/**
 * Car Town extra languages (served next to the game's own en_US / es_ES).
 *
 * The engine picks its language from the boot flashvar `loc` (the page sets it from the settings
 * language switch) and then requests, under cUrl (/cdn/):
 *   locale/<loc>                    zlib-compressed XML: <root><locale><bundle id><str id>text</str>…
 *   locale/styles/<loc>.styles.xml  font styles
 *   localizedAssets.<loc>           localized image list
 *
 * An extra language = the base language (en_US) with an overlay of translated strings:
 *   assets/locales/<loc>.json  ->  { "<bundle id>": { "<str id>": "translated text" } }
 * Strings missing from the overlay stay English, so a language can be translated bundle by
 * bundle. Overlay text is written exactly like the source XML text (keep &amp; &lt; &#10; and
 * {placeholders}). Tooling: node tools/cartown_hd/locale.js (export / stats / check).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const { ASSETS } = require('./config');
const CDN = path.join(ASSETS, 'cdn');
const OVERLAY_DIR = path.join(ASSETS, 'locales');

/** Extra languages: code -> { base, name }. en_US and es_ES ship with the game. */
const EXTRA_LOCALES = {
  id_ID: { base: 'en_US', name: 'Bahasa Indonesia' },
};

function readBaseXml(base) {
  return zlib.inflateSync(fs.readFileSync(path.join(CDN, 'locale', base))).toString('utf8');
}

function readOverlay(loc) {
  const f = path.join(OVERLAY_DIR, loc + '.json');
  if (!fs.existsSync(f)) return {};
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

/** Base XML with overlay strings substituted. Returns { xml, applied, total }. */
function buildLocaleXml(loc) {
  const cfg = EXTRA_LOCALES[loc];
  if (!cfg) throw new Error('unknown locale ' + loc);
  const overlay = readOverlay(loc);
  let applied = 0, total = 0;
  const xml = readBaseXml(cfg.base).replace(/<bundle id="([^"]+)">([\s\S]*?)<\/bundle>/g, (all, bundle, body) => {
    const tr = overlay[bundle];
    const out = body.replace(/<str id="([^"]+)">([\s\S]*?)<\/str>/g, (s, id, text) => {
      total++;
      if (tr && typeof tr[id] === 'string' && tr[id].length) { applied++; return `<str id="${id}">${tr[id]}</str>`; }
      return s;
    });
    return `<bundle id="${bundle}">${out}</bundle>`;
  });
  return { xml, applied, total };
}

const cache = new Map(); // loc -> { key, body, stats }
function getLocaleBody(loc) {
  const cfg = EXTRA_LOCALES[loc];
  const f = path.join(OVERLAY_DIR, loc + '.json');
  const key = (fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0) + ':' + fs.statSync(path.join(CDN, 'locale', cfg.base)).mtimeMs;
  const c = cache.get(loc);
  if (c && c.key === key) return c;
  const { xml, applied, total } = buildLocaleXml(loc);
  const entry = { key, body: zlib.deflateSync(Buffer.from(xml, 'utf8')), stats: { loc, applied, total } };
  cache.set(loc, entry);
  return entry;
}

/** Express routes. Register before the generic /cdn asset fallback. */
function registerLocaleRoutes(app) {
  for (const [loc, cfg] of Object.entries(EXTRA_LOCALES)) {
    app.get(`/cdn/locale/${loc}`, (req, res) => {
      try {
        const e = getLocaleBody(loc);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(e.body);
      } catch (err) {
        console.error('[cartown-locale]', loc, err.message);
        res.status(500).send('locale build failed');
      }
    });
    app.get(`/cdn/locale/styles/${loc}.styles.xml`, (req, res) =>
      res.sendFile(path.join(CDN, 'locale', 'styles', `${cfg.base}.styles.xml`)));
    app.get(`/cdn/localizedAssets.${loc}`, (req, res) =>
      res.sendFile(path.join(CDN, `localizedAssets.${cfg.base}`)));
  }
  app.get('/api/cartown/locales', (req, res) => {
    const list = [{ code: 'en_US', name: 'English' }];
    for (const [code, cfg] of Object.entries(EXTRA_LOCALES)) {
      let stats = null;
      try { stats = getLocaleBody(code).stats; } catch (e) {}
      list.push({ code, name: cfg.name, translated: stats && stats.applied, total: stats && stats.total });
    }
    res.json(list);
  });
}

module.exports = { EXTRA_LOCALES, buildLocaleXml, readBaseXml, readOverlay, registerLocaleRoutes, OVERLAY_DIR };
