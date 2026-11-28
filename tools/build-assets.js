#!/usr/bin/env node
// Build the game's assets/ folder (what the server serves) from the raw layers in source/.
//
//   node tools/build-assets.js [--copy]
//
// source/original     the first download of the game (engine, catalog, cdn, swflib, packs, css, js)
// source/upstream     files the old server fetched later from the upstream copy of the game
// source/fbgamesweb   mirror of cartown.fbgamesweb.com (real art where the first download had stand-ins)
// source/cdn-dump     the original CDN dump (3D models, paint templates, item art, part zips)
// source/overrides    our own HD art (converted items, wraps, paint templates, locations, wheels)
// source/locales      extra languages (Indonesian)
// source/images       logo
//
// Every asset family is merged from several layers, lowest priority first, so a later layer replaces an
// earlier one file by file:
//   swflib/   converted Flash libraries:  upstream cache -> original download -> fbgamesweb mirror -> HD overrides
//   cdn/      raw CDN files (part zips, locale, preloader, static3), plus the graphics editor's paint templates
//             (uvguide.png), 3D models (lopoly.zip) and wrap / sticker thumbnails at the paths the engine asks for
//   packs/, catalog/, locales/, web/ (page css + logo), engine/ (original engine bundle), meta/ (lists the HD
//   catalog is built from)
// Files are hard-linked by default (no extra disk space on the same volume; a deploy copies real files).
// --copy makes real copies. Re-running replaces what changed; it never deletes files you added.
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'source');
const OUT = path.join(__dirname, '..', 'assets');
const COPY = process.argv.includes('--copy');
let linked = 0, skipped = 0;

function put(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  try {
    const a = fs.statSync(src);
    try {
      const b = fs.statSync(dst);
      if (b.ino === a.ino || (b.size === a.size && b.mtimeMs >= a.mtimeMs && !COPY)) { skipped++; return; }
      fs.unlinkSync(dst);
    } catch (e) { /* new */ }
    if (COPY) fs.copyFileSync(src, dst); else fs.linkSync(src, dst);
    linked++;
  } catch (e) {
    try { fs.copyFileSync(src, dst); linked++; } catch (e2) { console.warn('skip', src, e2.message); }
  }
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
const step = (name, fn) => { const t = Date.now(); const l0 = linked; fn(); console.log(`${name}: ${linked - l0} files (${Date.now() - t} ms)`); };

step('swflib', () => {
  tree(S('upstream/swflib/cdn'), O('swflib/cdn'));
  tree(S('upstream/swflib/main'), O('swflib/main'));
  tree(S('original/cdn'), O('swflib/cdn'));   // the old /swflib route also looked here
  tree(S('original/swflib'), O('swflib'));
  tree(S('fbgamesweb/swflib'), O('swflib'));
  tree(S('overrides/swflib'), O('swflib'));
});
step('cdn', () => {
  tree(S('upstream/cdn'), O('cdn'));
  tree(S('original/cdn'), O('cdn'));
  tree(S('fbgamesweb/cdn'), O('cdn'));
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
  const st = S('fbgamesweb/swflib/cdn/ugg/st');
  const ids = fs.existsSync(st) ? fs.readdirSync(st).map(n => (n.match(/^(\d+)\.swf$/) || [])[1]).filter(Boolean).map(Number).sort((a, b) => a - b) : [];
  fs.mkdirSync(O('meta'), { recursive: true });
  fs.writeFileSync(O('meta/stickers.json'), JSON.stringify(ids));
});
console.log(`done: ${linked} written, ${skipped} unchanged -> ${OUT}`);
