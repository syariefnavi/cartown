#!/usr/bin/env node
// Quick health check: engine patches apply and parse, assets are in place, settings are sane.
//   npm run check
const fs = require('fs');
const path = require('path');
const cfg = require('../server/config');

let bad = 0;
const ok = (cond, msg) => { console.log(`${cond ? ' ok ' : 'FAIL'}  ${msg}`); if (!cond) bad++; };
const warn = (cond, msg) => { if (!cond) console.log(`warn  ${msg}`); };

const b = require('../server/engine').get();
ok(b.report.syntaxOk, `engine builds (${(b.body.length / 1e6).toFixed(1)} MB)`);
ok(!b.report.missing.length, `all ${b.report.patches.length} engine patches apply${b.report.missing.length ? ': missing ' + b.report.missing.join(', ') : ''}`);
for (const d of ['swflib/main', 'swflib/cdn/data/6/cars', 'cdn/data/6/cars', 'packs', 'catalog/US', 'engine/car_town_reflection.json', 'web/css', 'meta/wraps.json']) {
  ok(fs.existsSync(path.join(cfg.ASSETS, d)), `assets/${d}`);
}
warn(!!cfg.WKWK_GAME_SECRET, 'WKWK_GAME_SECRET is empty: wkwk.fun logins will fail');
warn(/^https:\/\//.test(cfg.PUBLIC_ORIGIN), 'PUBLIC_ORIGIN is not an https address: cookies will not work inside the wkwk.fun iframe');
warn(!cfg.DEV_LOGIN, 'DEV_LOGIN is on: never in production');
console.log(bad ? `\n${bad} problem(s)` : '\nALL GOOD');
process.exit(bad ? 1 : 0);
