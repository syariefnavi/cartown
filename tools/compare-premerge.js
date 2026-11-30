#!/usr/bin/env node
// Check that assets/ serves exactly what the multi-game server's /cartown-hd page served before the one-folder
// merge (its HD lookup rules, from archive/scrapper/server.js.before-cartown-move), for every file in the layers.
//
//   node tools/compare-premerge.js            # summary + first differences
//
// Old /swflib/<rel> (HD page): overrides/swflib, mirror/swflib (library.json.bin -> library.json), then
//   original/swflib, original/cdn/cdn.. (unused), original/<rel>, upstream/swflib, upstream/<rel>
//   (each: file, or .bin <-> .json twin).
// Old /cdn/<rel> (HD page): uvguide (cdn-dump, then overrides), sticker thumbs (mirror/cdn/ugg/st), wrap thumbs
//   (overrides/ugg/s), lopoly (cdn-dump), *.zip from mirror/cdn, then original/cdn, then upstream/cdn.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const S = (...p) => path.join(ROOT, 'source', ...p);
const A = (...p) => path.join(ROOT, 'assets', ...p);
const isFile = p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } };

function oldSwflib(rel) {
  for (const dir of [S('overrides/swflib'), S('mirror/swflib')]) {
    let c = path.join(dir, rel);
    if (!fs.existsSync(c) && c.endsWith('.json.bin') && fs.existsSync(c.slice(0, -4))) c = c.slice(0, -4);
    if (isFile(c)) return c;
  }
  for (const base of [S('original/swflib'), S('original/cdn'), S('original'), S('upstream/swflib'), S('upstream')]) {
    const p = path.join(base, rel);
    if (isFile(p)) return p;
    if (p.endsWith('.bin') && isFile(p.slice(0, -4))) return p.slice(0, -4);
    if (p.endsWith('.json') && isFile(p + '.bin')) return p + '.bin';
  }
  return null;
}
function newSwflib(rel) {   // server/index.js sendAsset on assets/swflib
  const root = A('swflib');
  if (isFile(path.join(root, rel))) return path.join(root, rel);
  if (rel.endsWith('.json.bin') && isFile(path.join(root, rel.slice(0, -4)))) return path.join(root, rel.slice(0, -4));
  if (rel.endsWith('.json') && isFile(path.join(root, rel + '.bin'))) return path.join(root, rel + '.bin');
  return null;
}
function oldCdn(rel) {
  let m = rel.match(/^(?:data\/6\/)?cars\/(\d+)\/uvguide\.png$/);
  if (m) { for (const f of [S('cdn-dump/uvGuide', `${m[1]}_uvGuide${m[1]}.png`), S('overrides/uvguide', `${m[1]}.png`)]) if (isFile(f)) return f; }
  else if ((m = rel.match(/^ugg\/st\/(\d+)_th\.png$/))) { const f = S('mirror/cdn/ugg/st', `${m[1]}_th.png`); if (isFile(f)) return f; }
  else if ((m = rel.match(/^ugg\/s\/(hd\d+x\d+)_th\.png$/))) { const f = S('overrides/ugg/s', `${m[1]}_th.png`); if (isFile(f)) return f; }
  else if (rel.endsWith('.zip')) {
    if ((m = rel.match(/^(?:data\/6\/)?cars\/(\d+)\/lopoly\.zip$/))) { const z = S('cdn-dump/LoPoly', `${m[1]}_lopoly_dae.zip`); if (isFile(z)) return z; }
    else if (isFile(S('mirror/cdn', rel))) return S('mirror/cdn', rel);
  }
  for (const base of [S('original/cdn'), S('upstream/cdn')]) {
    const p = path.join(base, rel);
    if (isFile(p)) return p;
    if (p.endsWith('.bin') && isFile(p.slice(0, -4))) return p.slice(0, -4);
    if (p.endsWith('.json') && isFile(p + '.bin')) return p + '.bin';
  }
  return null;
}
function newCdn(rel) {
  const p = A('cdn', rel);
  return isFile(p) ? p : null;
}

function* walk(d, base = d) {
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === '.DS_Store') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) yield* walk(p, base); else if (e.isFile()) yield path.relative(base, p);
  }
}
const same = (a, b) => {
  if (!a || !b) return a === b;
  const x = fs.statSync(a), y = fs.statSync(b);
  return x.ino === y.ino || (x.size === y.size && fs.readFileSync(a).equals(fs.readFileSync(b)));
};

// intended differences: folders whose mirror version is skipped on purpose (tools/art-choices.json)
const CHOICES = Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, 'art-choices.json'), 'utf8')).skipMirror || {})
  .map(p => p.replace(/^swflib\//, ''));
let intended = 0;
// files brought in from your own fbgamesweb session (source/capture, tools/import-capture.js) replace older art on purpose
const CAPTURED = { '/swflib': new Set(), '/cdn': new Set() };
for (const r of walk(S('capture/swflib'))) { CAPTURED['/swflib'].add(r); CAPTURED['/swflib'].add(r.replace(/\.json\.bin$/, '.json')); CAPTURED['/swflib'].add(r.replace(/\.json$/, '.json.bin')); }
for (const r of walk(S('capture/cdn'))) { CAPTURED['/cdn'].add(r); CAPTURED['/swflib'].add('cdn/' + r); }
let captured = 0;

function compare(label, requests, oldFn, newFn) {
  let ok = 0, missing = 0, extra = 0, differ = 0;
  const ex = { missing: [], differ: [] };
  for (const rel of requests) {
    if (label === '/swflib' && CHOICES.some(c => rel === c || rel.startsWith(c + '/'))) { intended++; continue; }
    if (CAPTURED[label].has(rel)) { captured++; continue; }
    const o = oldFn(rel), n = newFn(rel);
    if (!o && !n) continue;
    if (o && !n) { missing++; if (ex.missing.length < 8) ex.missing.push(rel); continue; }
    if (!o && n) { extra++; continue; }
    if (same(o, n)) ok++; else { differ++; if (ex.differ.length < 8) ex.differ.push(rel + '  (old: ' + path.relative(ROOT, o) + ')'); }
  }
  console.log(`${label}: same ${ok}, missing in standalone ${missing}, different ${differ}, only in standalone ${extra}`);
  for (const r of ex.missing) console.log('   missing  ' + r);
  for (const r of ex.differ) console.log('   differ   ' + r);
  return missing + differ;
}

// every file any layer could answer, as the engine asks for it (converted libraries as library.json.bin too)
const sw = new Set();
const addSw = r => { sw.add(r); if (r.endsWith('.json')) sw.add(r + '.bin'); };
for (const L of ['overrides/swflib', 'mirror/swflib', 'original/swflib', 'upstream/swflib']) for (const r of walk(S(L))) addSw(r);
for (const L of ['original/cdn', 'upstream/cdn']) for (const r of walk(S(L))) addSw('cdn/' + r);
const cdn = new Set();
for (const L of ['original/cdn', 'upstream/cdn', 'mirror/cdn']) for (const r of walk(S(L))) cdn.add(r);
for (const r of walk(S('overrides/ugg/s'))) if (r.endsWith('_th.png')) cdn.add('ugg/s/' + r);
for (const f of fs.readdirSync(S('cdn-dump/uvGuide'))) { const m = f.match(/^(\d+)_uvGuide\d+\.png$/); if (m) cdn.add(`data/6/cars/${m[1]}/uvguide.png`); }
for (const f of fs.readdirSync(S('overrides/uvguide'))) { const m = f.match(/^(\d+)\.png$/); if (m) cdn.add(`data/6/cars/${m[1]}/uvguide.png`); }
for (const f of fs.readdirSync(S('cdn-dump/LoPoly'))) { const m = f.match(/^(\d+)_lopoly_dae\.zip$/); if (m) cdn.add(`data/6/cars/${m[1]}/lopoly.zip`); }

const bad = compare('/swflib', sw, oldSwflib, newSwflib) + compare('/cdn', cdn, oldCdn, newCdn);
if (intended) console.log(`(${intended} requests in tools/art-choices.json folders differ on purpose; not counted)`);
if (captured) console.log(`(${captured} requests come from source/capture, your own fbgamesweb session; not counted)`);
console.log(bad ? `\n${bad} request(s) differ from the pre-merge page` : '\nSAME AS PRE-MERGE');
process.exit(bad ? 1 : 0);
