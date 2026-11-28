// The game engine: the original transpiled bundle with engine/patches.js applied in memory at start (and again
// when the patch file changes). Served only to logged-in players.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ASSETS, ROOT } = require('./config');

const SRC = path.join(ASSETS, 'engine', 'car_town_engine_bundle.js');
const PATCHES = path.join(ROOT, 'engine', 'patches.js');
let built = { key: '', body: null, etag: '', report: null };

function get() {
  const key = fs.statSync(SRC).mtimeMs + ':' + fs.statSync(PATCHES).mtimeMs;
  if (built.body && built.key === key) return built;
  delete require.cache[require.resolve(PATCHES)];
  const { buildHdBundle } = require(PATCHES);
  const { js, report } = buildHdBundle(fs.readFileSync(SRC, 'utf8'));
  if (!report.syntaxOk) console.error('[engine] patched bundle has a syntax error, serving unpatched:', report.syntaxError);
  if (report.missing.length) console.warn('[engine] patch targets not found:', report.missing.join(', '));
  const body = Buffer.from(js, 'utf8');
  built = { key, body, etag: '"' + crypto.createHash('sha1').update(body).digest('base64url') + '"', report };
  return built;
}

module.exports = { get };
