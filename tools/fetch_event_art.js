#!/usr/bin/env node
// Fetch every event / feature asset the engine references under static3 (adventures, NHRA, Ghostbusters, Ferrari,
// Back to the Future, Fast & Furious, NASCAR, Indy, Game Show, Docks, ...) that we do not have yet, through the
// local server's asset route: a miss there is fetched from the configured upstream and saved in
// source/upstream (server.js "Smart Cache"). Library files first, then every picture / shape / font / sound
// they list. Gentle: one request at a time, ~4 per second.
//
//   node tools/fetch_event_art.js            # all folders
//   node tools/fetch_event_art.js nhra bttf  # some folders
// Writes tools/EVENT_ASSETS.json (what exists / what is missing, per folder).
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BUNDLE = path.join(ROOT, 'source/original/car_town_engine_bundle.js');
// NOTE: this fetched through the old multi-game server's upstream proxy (localhost:3000), which no longer serves Car
// Town; the original event CDN is gone too. Kept for reference: set CT_LOCAL to a server that proxies the old CDN.
const BASE = process.env.CT_LOCAL || 'http://localhost:3000';
const ROOTS = ['source/overrides/swflib', 'source/fbgamesweb/swflib', 'source/original/swflib',
  'source/upstream/swflib'].map(r => path.join(ROOT, r, 'cdn/static3'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

function referencedPaths() {
  const src = fs.readFileSync(BUNDLE, 'utf8');
  const out = new Set();
  // literal static3 paths: "nhra/NhraGarage.swf", "adventures/AdvAvatar.swf", "ghostbusters/catchghosts/x.swf"
  for (const m of src.matchAll(/"([a-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)+\.swf)"/g)) {
    const p = m[1];
    if (/^(cars|wheels|items|avatar|data|swflib|cdn)\//.test(p)) continue;
    out.add(p);
  }
  // per-adventure files (AdventureHelper.getAdventureAssetPathById: adventures/adv-<id>/...)
  for (let id = 1; id <= 12; id++) {
    for (const f of ['OnRamp.swf', 'PassportPages.swf', 'AdventureTeaserPopup.swf', 'AdventureTeaserPopupTitle.swf',
      'AdventureClosedPopup.swf', 'adv' + id + '_dependencies.swf']) out.add(`adventures/adv-${id}/${f}`);
  }
  return [...out].sort();
}

function localLibrary(p) {
  for (const r of ROOTS) {
    for (const f of ['library.json', 'library.json.bin']) {
      const lj = path.join(r, p, f);
      if (fs.existsSync(lj)) {
        try { return { dir: path.join(r, p), lib: JSON.parse(fs.readFileSync(lj, 'utf8')) }; } catch (e) { /* broken */ }
      }
    }
  }
  return null;
}

function subFiles(lib) {
  const files = new Set(['framescripts.json']);
  for (const c of Object.values(lib.characters || {})) {
    for (const k of ['src', 'svg', 'file']) if (c[k]) files.add(c[k]);
  }
  return [...files];
}

function haveFile(p, f) {
  return ROOTS.some(r => fs.existsSync(path.join(r, p, f)) || fs.existsSync(path.join(r, p, f + '.bin')));
}

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      await sleep(250);
      if (r.status === 404) return null;
      if (r.ok) return Buffer.from(await r.arrayBuffer());
    } catch (e) { /* retry */ }
    await sleep(2000 * (i + 1));
  }
  return null;
}

(async () => {
  const want = process.argv.slice(2);
  const paths = referencedPaths().filter(p => !want.length || want.includes(p.split('/')[0]));
  const report = {};
  let fetched = 0;
  for (const p of paths) {
    const folder = p.split('/')[0];
    const rep = report[folder] ||= { ok: [], missing: [], partial: [] };
    let loc = localLibrary(p);
    if (!loc) {
      const buf = await get(`${BASE}/swflib/cdn/static3/${p}/library.json.bin`);
      if (!buf) { rep.missing.push(p); continue; }
      fetched++;
      loc = localLibrary(p);
      if (!loc) { try { loc = { lib: JSON.parse(buf.toString('utf8')) }; } catch (e) { rep.missing.push(p); continue; } }
    }
    let lacking = 0;
    for (const f of subFiles(loc.lib)) {
      if (haveFile(p, f)) continue;
      const buf = await get(`${BASE}/swflib/cdn/static3/${p}/${f}${f.endsWith('.json') ? '.bin' : ''}`);
      if (buf) fetched++; else if (f !== 'framescripts.json') lacking++;
    }
    (lacking ? rep.partial : rep.ok).push(p);
    process.stdout.write(`\r${Object.values(report).reduce((n, r) => n + r.ok.length + r.missing.length + r.partial.length, 0)}/${paths.length} paths, ${fetched} files fetched   `);
  }
  console.log();
  const summary = Object.fromEntries(Object.entries(report).map(([k, r]) => [k, { ok: r.ok.length, partial: r.partial.length, missing: r.missing.length }]));
  console.table(summary);
  fs.writeFileSync(path.join(__dirname, 'EVENT_ASSETS.json'), JSON.stringify({ checked: new Date().toISOString(), summary, detail: report }, null, 1));
})();
