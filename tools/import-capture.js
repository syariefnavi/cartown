#!/usr/bin/env node
/**
 * Bring in art your own browser loaded while you played on cartown.fbgamesweb.com.
 *
 * The site's Cloudflare firewall blocks automated downloads (403 "Sorry, you have been blocked" since Nov 2026),
 * so nothing here fetches from it. Instead you play there yourself with the browser's DevTools Network tab open
 * ("Preserve/Keep log" + "Disable cache"), export the session as a HAR file, and this script copies the art out of it
 * into source/capture/ (a build layer above the older downloads, below our HD overrides).
 *
 *   node tools/import-capture.js <session.har> [more.har …] [--only avatar,static3/adventures] [--dry-run]
 *   node tools/build-assets.js && node tools/compare-premerge.js
 *
 * What is taken: GET 200 responses from *.fbgamesweb.com under /swflib/ and /cdn/, plus the files inside the site's
 * packs (/packs/meta.bin holds every library.json / framescripts.json; boot.bin and town.bin hold early art).
 * API calls, pages, scripts, packs themselves and Cloudflare pages are skipped; nothing from headers or cookies is kept.
 *
 * Converted Flash libraries (…/<name>.swf/) are taken WHOLE OR NOT AT ALL. The site re-made its art in Nov 2026:
 * a new library.json numbers and sizes its pictures differently, so new pictures with an old layout (or the other
 * way round) draw garbage. A library whose layout changed is taken only when every picture / shape / sound it lists
 * is in the capture; otherwise it is held back (listed as incomplete: play that screen again and re-import).
 * A library whose layout did not change takes its changed pictures directly (same numbering).
 * Raw files (e.g. avatar 3D textures cdn/data/6/avatar/assets3d/*.jpg) are taken as they are.
 * Folders in tools/art-choices.json skipMirror are never taken (the site's AdvGlobalDependencies.swf in Nov 2026 is
 * nearly the mirror's broken one).
 *
 * A file is written only when it differs from what source/capture or assets/ has now.
 * Log: source/capture/import_log.jsonl. Delete the .har afterwards: it holds your fbgamesweb session.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CAP = path.join(ROOT, 'source', 'capture');
const ASSETS = path.join(ROOT, 'assets');
const ROOTS = new Set(['swflib', 'cdn']);

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const oi = args.indexOf('--only');
const ONLY = (oi >= 0 ? args[oi + 1] || '' : '').split(',').filter(Boolean);
const hars = args.filter((a, i) => !a.startsWith('--') && !(oi >= 0 && i === oi + 1));
if (!hars.length) { console.log('usage: node tools/import-capture.js <session.har> [more.har …] [--only a,b] [--dry-run]'); process.exit(1); }

const canon = rel => rel.replace(/\.json\.bin$/, '.json');           // library.json.bin and library.json are one file
// folders whose site version draws wrong in our engine (tools/art-choices.json skipMirror; the build skips them too)
const SKIP = Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, 'art-choices.json'), 'utf8')).skipMirror || {});
const chosen = rel => (!ONLY.length || ONLY.some(o => rel.includes(o))) && !SKIP.some(s => rel === s || rel.startsWith(s + '/'));

// an earlier capture of the path, else what assets/ serves now
function served(rel) {
  const names = [rel, rel.endsWith('.json') ? rel + '.bin' : null].filter(Boolean);
  for (const dir of [CAP, ASSETS]) for (const p of names) {
    try { const f = path.join(dir, p); if (fs.statSync(f).isFile()) return fs.readFileSync(f); } catch (e) { /* none */ }
  }
  return null;
}

function relPath(url) {
  let u;
  try { u = new URL(url); } catch (e) { return null; }
  if (!/(^|\.)fbgamesweb\.com$/.test(u.hostname)) return null;
  const segs = u.pathname.split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch (e) { return s; } });
  if (segs.some(s => s === '..' || s === '.' || s.includes('/') || s.includes('\\') || s.includes('\0'))) return null;
  return segs.join('/');
}

// site pack: 4-byte big-endian header length, JSON header {files: {"/path": [offset, length, mime]}}, then the data
function packFiles(buf) {
  const out = new Map();
  try {
    const n = buf.readUInt32BE(0);
    const head = JSON.parse(buf.slice(4, 4 + n).toString('utf8'));
    for (const [p, [off, len]] of Object.entries(head.files || {})) {
      const rel = relPath('https://cartown.fbgamesweb.com' + p);
      if (rel && ROOTS.has(rel.split('/')[0])) out.set(canon(rel), buf.slice(4 + n + off, 4 + n + off + len));
    }
  } catch (e) { console.warn('could not read a pack:', e.message); }
  return out;
}

// ── 1. everything the session received ───────────────────────────────────────────────────────────────────────
const files = new Map();          // canonical rel -> body (direct responses win over pack copies)
const fromPack = new Map();
const stats = { notArt: 0, notOk: 0, noContent: 0, blockPage: 0 };
for (const har of hars) {
  let entries;
  try { entries = JSON.parse(fs.readFileSync(har, 'utf8')).log.entries; }
  catch (e) { console.error(`${har}: not a HAR file (${e.message})`); process.exit(1); }
  for (const e of entries) {
    const rel = e.request && e.request.method === 'GET' ? relPath(e.request.url) : null;
    const top = rel && rel.split('/')[0];
    if (!rel || !(ROOTS.has(top) || top === 'packs')) { stats.notArt++; continue; }
    if (!e.response || e.response.status !== 200) { stats.notOk++; continue; }
    const c = e.response.content || {};
    if (typeof c.text !== 'string' || (!c.text && c.size > 0)) { stats.noContent++; continue; }
    if (/text\/html/i.test(c.mimeType || '')) { stats.blockPage++; continue; }
    const body = c.encoding === 'base64' ? Buffer.from(c.text, 'base64') : Buffer.from(c.text, 'utf8');
    if (!body.length) { stats.noContent++; continue; }
    if (top === 'packs') { if (/\.bin$/.test(rel)) for (const [k, v] of packFiles(body)) fromPack.set(k, v); continue; }
    files.set(canon(rel), body);
  }
}
for (const [k, v] of fromPack) if (!files.has(k)) files.set(k, v);

// ── 2. decide per library / raw file ─────────────────────────────────────────────────────────────────────────
const libOf = rel => { const m = rel.match(/^(.*?\.swf)\/(.+)$/); return m ? m[1] : null; };
const libs = new Map();           // lib dir -> [rel…]
const raw = [];
for (const rel of files.keys()) {
  if (!chosen(rel)) continue;
  const lib = libOf(rel);
  if (lib) { if (!libs.has(lib)) libs.set(lib, []); libs.get(lib).push(rel); } else raw.push(rel);
}

const write = [];                 // [rel, body, status]
const held = [];                  // [lib, missing count, example]
const result = { libsNew: 0, libsChanged: 0, libsPictures: 0, libsSame: 0, raw: 0, same: 0 };
const statusOf = (rel, body) => { const now = served(rel); return !now ? 'new' : now.equals(body) ? 'same' : 'changed'; };

for (const [lib, rels] of libs) {
  const layoutRel = lib + '/library.json';
  const layout = files.get(layoutRel);
  const changes = rels.map(r => [r, files.get(r), statusOf(r, files.get(r))]).filter(x => x[2] !== 'same');
  result.same += rels.length - changes.length;
  if (!changes.length) { result.libsSame++; continue; }
  const layoutChanged = changes.some(x => x[0] === layoutRel);
  if (!layoutChanged && served(layoutRel)) {          // same layout: pictures keep their numbers, take them
    write.push(...changes); result.libsPictures++; continue;
  }
  if (!layout) { held.push([lib, '?', 'no library.json in the capture']); continue; }
  let refs = [];
  try {
    const walk = v => { if (typeof v === 'string') { if (/^[A-Za-z]+\/[^/]+\.\w+$/.test(v)) refs.push(lib + '/' + v); }
      else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x); };
    walk(JSON.parse(layout.toString('utf8')));
  } catch (e) { held.push([lib, '?', 'library.json does not parse']); continue; }
  const missing = [...new Set(refs)].filter(r => !files.has(r));
  if (missing.length) { held.push([lib, missing.length, missing[0].slice(lib.length + 1)]); continue; }
  write.push(...changes);
  if (served(layoutRel)) result.libsChanged++; else result.libsNew++;
}
for (const rel of raw) {
  const st = statusOf(rel, files.get(rel));
  if (st === 'same') { result.same++; continue; }
  write.push([rel, files.get(rel), st]); result.raw++;
}

// ── 3. write ─────────────────────────────────────────────────────────────────────────────────────────────────
let bytes = 0;
const log = DRY || !write.length ? null : (fs.mkdirSync(CAP, { recursive: true }), fs.openSync(path.join(CAP, 'import_log.jsonl'), 'a'));
for (const [rel, body, status] of write) {
  bytes += body.length;
  if (DRY) continue;
  const dst = path.join(CAP, rel);
  if (!dst.startsWith(CAP + path.sep)) continue;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, body);
  fs.writeSync(log, JSON.stringify({ t: new Date().toISOString(), har: hars.map(h => path.basename(h)).join(','), path: rel, status, bytes: body.length }) + '\n');
}
if (log) fs.closeSync(log);

console.log(`${DRY ? '[dry run] ' : ''}${write.length} files${DRY ? ' would be' : ''} written to source/capture/ (${(bytes / 1024).toFixed(0)} KB):` +
  ` ${result.libsChanged} libraries updated whole, ${result.libsNew} new libraries, ${result.libsPictures} with new pictures only,` +
  ` ${result.raw} raw files; ${result.libsSame} libraries / ${result.same} files already the same`);
console.log(`session: ${files.size} art files (${fromPack.size} from packs); skipped ${stats.notArt} not art, ${stats.notOk} not 200,` +
  ` ${stats.blockPage} html pages, ${stats.noContent} without content`);
if (held.length) {
  console.log(`\nheld back: ${held.length} libraries whose new layout needs pictures the session did not load (play those screens, re-import):`);
  for (const [lib, n, ex] of held.slice(0, 25)) console.log(`  ${lib}  (${n} missing, e.g. ${ex})`);
  if (held.length > 25) console.log(`  … ${held.length - 25} more`);
}
const byFolder = new Map();
for (const [rel] of write) { const f = (libOf(rel) || path.dirname(rel)); byFolder.set(f, (byFolder.get(f) || 0) + 1); }
console.log('\ntaken:');
for (const [f, n] of [...byFolder].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`  ${f}: ${n}`);
if (byFolder.size > 30) console.log(`  … ${byFolder.size - 30} more`);
if (!DRY && write.length) console.log('\nNext: node tools/build-assets.js && node tools/compare-premerge.js');
