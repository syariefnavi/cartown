#!/usr/bin/env node
// Build the game's assets/ folder (what the server serves) from the raw layers in source/.
//
//   node tools/build-assets.js [--copy]
//
// source/original     the first download of the game (engine, catalog, cdn, swflib, packs, css, js)
// source/upstream     files the old server fetched later from the upstream copy of the game
// source/mirror       a later mirror of the game's art (real art where the first download had stand-ins)
// source/capture      files your own browser loaded on cartown.fbgamesweb.com (tools/import-capture.js, from a HAR):
//                     the newest copy of the site's art, above the older downloads, below our HD overrides (optional)
// source/cdn-dump     the original CDN dump (3D models, paint templates, item art, part zips)
// source/overrides    our own HD art (converted items, wraps, paint templates, locations, wheels, cdn/ raw files)
// source/locales      extra languages (Indonesian)
// source/images       logo
//
// Every asset family is merged from several layers, lowest priority first, so a later layer replaces an
// earlier one file by file:
//   swflib/   converted Flash libraries:  upstream cache -> original download -> mirror -> capture -> HD overrides
//   cdn/      raw CDN files (part zips, locale, preloader, static3), plus the graphics editor's paint templates
//             (uvguide.png), 3D models (lopoly.zip) and wrap / sticker thumbnails at the paths the engine asks for
//   packs/, catalog/, locales/, web/ (page css + logo), engine/ (original engine bundle), meta/ (lists the HD
//   catalog is built from)
// Files are hard-linked by default (no extra disk space on the same volume; a deploy copies real files).
// --copy makes real copies. Re-running replaces what changed; it never deletes files you added.
//
// Two passes: first every layer is walked and, per destination path, the LAST layer that has the file wins (the
// plan); then assets/ is made to match the plan exactly (a destination that is not already the winning file is
// replaced). Never decide by size or date: an older same-size copy used to win over our HD art (the wheel fixes).
// Where one layer has a raw file and another a converted folder of the same name (x.swf vs x.swf/library.json),
// the folder wins.
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'source');
const OUT = path.join(__dirname, '..', 'assets');
const COPY = process.argv.includes('--copy');
const plan = new Map();    // logical destination -> { dst, src }

// X.json and X.json.bin are one file to the server (it answers library.json.bin with library.json and the other way
// round), so they compete as one: a higher layer's library.json must beat a lower layer's library.json.bin.
function put(src, dst) {
  const key = dst.endsWith('.json.bin') ? dst.slice(0, -4) : dst;
  plan.delete(key);        // re-insert, so the map's order follows the winning layer
  plan.set(key, { dst, src });
}

function tree(srcDir, dstDir, filter = () => true) {
  if (!fs.existsSync(srcDir)) { console.warn('missing layer', srcDir); return; }
  const walk = (s, d) => {
    for (const ent of fs.readdirSync(s, { withFileTypes: true })) {
      if (ent.name === '.DS_Store') continue;
      const sp = path.join(s, ent.name), dp = path.join(d, ent.name);
      if (!filter(sp)) continue;
      if (ent.isDirectory()) walk(sp, dp);
      else if (ent.isFile()) put(sp, dp);
    }
  };
  walk(srcDir, dstDir);
}

const S = (...p) => path.join(SRC, ...p);
const O = (...p) => path.join(OUT, ...p);
// folders whose mirror version is broken (tools/art-choices.json): the mirror layer is skipped for them entirely
const SKIP_MIRROR = Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, 'art-choices.json'), 'utf8')).skipMirror || {})
  .map(p => O(p));
const notSkipped = srcRoot => dstRoot => p => {
  const dst = path.join(dstRoot, path.relative(srcRoot, p));
  return !SKIP_MIRROR.some(f => dst === f || dst.startsWith(f + path.sep));
};
const optional = (src, dst, filter) => { if (fs.existsSync(src)) tree(src, dst, filter); };   // source/capture
const step = (name, fn) => { const t = Date.now(); const n0 = plan.size; fn(); console.log(`${name}: ${plan.size - n0} paths (${Date.now() - t} ms)`); };

step('swflib', () => {
  tree(S('upstream/cdn'), O('swflib/cdn'));          // the old /swflib route's last resort (e.g. avatar 3D textures)
  tree(S('upstream/swflib/cdn'), O('swflib/cdn'));
  tree(S('upstream/swflib/main'), O('swflib/main'));
  tree(S('original/cdn'), O('swflib/cdn'));   // the old /swflib route also looked here
  optional(S('capture/cdn'), O('swflib/cdn'));   // newer raw files (e.g. avatar 3D textures), same way
  tree(S('original/swflib'), O('swflib'));
  tree(S('mirror/swflib'), O('swflib'), notSkipped(S('mirror/swflib'))(O('swflib')));
  // same site as the mirror, so the folders whose mirror version is broken stay skipped for the capture too
  optional(S('capture/swflib'), O('swflib'), notSkipped(S('capture/swflib'))(O('swflib')));
  tree(S('overrides/swflib'), O('swflib'));
});
step('cdn', () => {
  tree(S('upstream/cdn'), O('cdn'));
  tree(S('original/cdn'), O('cdn'));
  tree(S('mirror/cdn'), O('cdn'));
  optional(S('capture/cdn'), O('cdn'));
  // graphics editor: paint templates (dump original over our generated ones), 3D models, thumbnails
  const uvo = S('overrides/uvguide');
  if (fs.existsSync(uvo)) for (const f of fs.readdirSync(uvo)) {
    const m = f.match(/^(\d+)\.png$/); if (m) put(path.join(uvo, f), O('cdn/data/6/cars', m[1], 'uvguide.png'));
  }
  const uvd = S('cdn-dump/uvGuide');
  if (fs.existsSync(uvd)) for (const f of fs.readdirSync(uvd)) {
    const m = f.match(/^(\d+)_uvGuide\d+\.png$/); if (m) put(path.join(uvd, f), O('cdn/data/6/cars', m[1], 'uvguide.png'));
  }
  const lp = S('cdn-dump/LoPoly');
  if (fs.existsSync(lp)) for (const f of fs.readdirSync(lp)) {
    const m = f.match(/^(\d+)_lopoly_dae\.zip$/); if (m) put(path.join(lp, f), O('cdn/data/6/cars', m[1], 'lopoly.zip'));
  }
  tree(S('overrides/ugg/s'), O('cdn/ugg/s'), p => fs.statSync(p).isDirectory() || p.endsWith('_th.png'));
  // our own raw CDN files (e.g. floor tile pictures items/it_<id>.jpg made from the dump's item art), highest
  tree(S('overrides/cdn'), O('cdn'));
});
step('packs', () => tree(S('original/packs'), O('packs')));
step('catalog', () => tree(S('original/catalog'), O('catalog')));
step('locales', () => tree(S('locales'), O('locales')));
step('web', () => {
  tree(S('original/css'), O('web/css'));
  put(S('images/ct-coche.webp'), O('web/img/ct-coche.webp'));
});
step('engine', () => {
  put(S('original/car_town_engine_bundle.js'), O('engine/car_town_engine_bundle.js'));
  put(S('original/car_town_reflection.json'), O('engine/car_town_reflection.json'));
  tree(S('original/js'), O('web/js'));
});
step('meta', () => {
  put(S('overrides/ugg/wraps.json'), O('meta/wraps.json'));
  put(S('overrides/swflib/cdn/data/6/items/_convert_report.json'), O('meta/item_art_report.json'));
  const st = S('mirror/swflib/cdn/ugg/st');
  const ids = fs.existsSync(st) ? fs.readdirSync(st).map(n => (n.match(/^(\d+)\.swf$/) || [])[1]).filter(Boolean).map(Number).sort((a, b) => a - b) : [];
  fs.mkdirSync(O('meta'), { recursive: true });
  fs.writeFileSync(O('meta/stickers.json'), JSON.stringify(ids));
});

// ── apply the plan ───────────────────────────────────────────────────────────────────────────────────────────
const dirs = new Set();
for (const { dst } of plan.values()) for (let d = path.dirname(dst); d.length > OUT.length && !dirs.has(d); d = path.dirname(d)) dirs.add(d);
let written = 0, same = 0, shadowed = 0, failed = 0, twins = 0;
const fingerprint = require('crypto').createHash('sha1');   // what is served: path, size, date of every winning file
for (const [key, { dst, src }] of plan) {
  if (dirs.has(dst)) { shadowed++; continue; }               // a converted folder has this name
  // the losing twin (X.json vs X.json.bin) must not stay next to the winner: the server tries the exact name first
  const twin = dst === key ? key + '.bin' : key;
  if (key.endsWith('.json')) { try { if (fs.lstatSync(twin).isFile()) { fs.unlinkSync(twin); twins++; } } catch (e) { /* none */ } }
  let s, d = null;
  try { s = fs.statSync(src); } catch (e) { failed++; console.warn('skip', path.relative(SRC, src), e.message); continue; }
  fingerprint.update(`${path.relative(OUT, dst)}|${s.size}|${Math.trunc(s.mtimeMs)}\n`);
  try { d = fs.lstatSync(dst); } catch (e) { /* new */ }
  if (d && d.isFile() && (COPY ? d.size === s.size && Math.trunc(d.mtimeMs) === Math.trunc(s.mtimeMs) : d.ino === s.ino)) { same++; continue; }
  try {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (d && d.isDirectory()) { failed++; console.warn('skip (a folder is there)', path.relative(OUT, dst)); continue; }
    if (d) fs.unlinkSync(dst);
    if (COPY) { fs.copyFileSync(src, dst); fs.utimesSync(dst, s.atime, s.mtime); } else fs.linkSync(src, dst);
    written++;
  } catch (e) {
    try { fs.copyFileSync(src, dst); fs.utimesSync(dst, s.atime, s.mtime); written++; }
    catch (e2) { failed++; console.warn('skip', path.relative(SRC, src), e2.message); }
  }
}
// in folders whose mirror version is skipped, remove files an earlier build took from the mirror
const planned = new Set([...plan.values()].map(v => v.dst));
let stale = 0;
for (const f of SKIP_MIRROR) {
  const walkRm = d => { let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) { const p = path.join(d, e.name); if (e.isDirectory()) walkRm(p); else if (!planned.has(p)) { fs.unlinkSync(p); stale++; } } };
  walkRm(f);
}
// build number for the page (?v= on art requests, so browsers drop old copies); unchanged art keeps the number
const version = fingerprint.digest('hex').slice(0, 12);
const buildFile = path.join(OUT, 'meta', 'build.json');
let previous = '';
try { previous = JSON.parse(fs.readFileSync(buildFile, 'utf8')).version; } catch (e) { /* first build */ }
if (previous !== version) {
  fs.mkdirSync(path.dirname(buildFile), { recursive: true });
  fs.writeFileSync(buildFile, JSON.stringify({ version, built: new Date().toISOString() }) + '\n');
}
console.log(`art build ${version}${previous === version ? ' (unchanged)' : previous ? ' (was ' + previous + ')' : ''}`);
console.log(`done: ${written} written, ${same} already right, ${twins} stale .json/.json.bin twins removed, ${stale} stale files in skipped mirror folders removed, ${shadowed} raw files under converted folders, ${failed} failed -> ${OUT}`);
