#!/usr/bin/env node
/**
 * Translation helper for Car Town extra languages (see server/locales.js).
 *
 *   node tools/locale.js stats  id_ID                     # coverage per bundle
 *   node tools/locale.js export id_ID Base DailyRewards   # untranslated English -> stdout JSON
 *        [--all] (include already translated) [--out file.json]
 *   node tools/locale.js merge  id_ID file.json           # add/replace translations
 *   node tools/locale.js check  id_ID                     # placeholders / markup / ids
 *
 * Overlay: source/locales/<loc>.json = { bundle: { strId: text } }, text in source XML form.
 */
const fs = require('fs');
const path = require('path');
const { EXTRA_LOCALES, readBaseXml } = require('../server/locales');
// translations live in source/locales/ (assets/locales/ holds the same files; run tools/build-assets.js after adding a language)
const OVERLAY_DIR = path.join(__dirname, '..', 'source', 'locales');
const readOverlay = l => { const f = path.join(OVERLAY_DIR, l + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; };

const [cmd, loc, ...rest] = process.argv.slice(2);
if (!cmd || !loc || !EXTRA_LOCALES[loc]) {
  console.log('usage: locale.js <stats|export|merge|check> <' + Object.keys(EXTRA_LOCALES).join('|') + '> …');
  process.exit(1);
}

function parseBase() {
  const xml = readBaseXml(EXTRA_LOCALES[loc].base);
  const bundles = {};
  for (const m of xml.matchAll(/<bundle id="([^"]+)">([\s\S]*?)<\/bundle>/g)) {
    const b = (bundles[m[1]] = {});
    for (const s of m[2].matchAll(/<str id="([^"]+)">([\s\S]*?)<\/str>/g)) b[s[1]] = s[2];
  }
  return bundles;
}
const overlayFile = path.join(OVERLAY_DIR, loc + '.json');
const saveOverlay = o => {
  fs.mkdirSync(OVERLAY_DIR, { recursive: true });
  const sorted = {};
  for (const b of Object.keys(o).sort()) { sorted[b] = {}; for (const id of Object.keys(o[b]).sort((x, y) => x - y)) sorted[b][id] = o[b][id]; }
  fs.writeFileSync(overlayFile, JSON.stringify(sorted, null, 1) + '\n');
};
// Pronoun / word-form placeholders render English words (his/her, he/she, Day/Days); Indonesian
// uses -nya, the name, or no inflection, so a translation may drop them. Every other placeholder must be kept.
const PRONOUN = /^\{[^}:;]+[:;](mode:)?(possessive|person|objective|reflexive|pluralise|plural|genderselect)\b[^}]*\}$/;
const tokens = t => ({
  ph: (t.match(/\{[^}]+\}/g) || []).filter(x => !PRONOUN.test(x)).sort().join(' '),
  tags: (t.match(/<\/?[a-zA-Z][^>]*>/g) || []).map(x => x.replace(/\s.*$/, '').toLowerCase()).sort().join(' '),
  nl: (t.match(/&#10;/g) || []).length,
});

const base = parseBase();
const overlay = readOverlay(loc);

if (cmd === 'stats') {
  let done = 0, all = 0;
  const rows = Object.entries(base).map(([b, strs]) => {
    const n = Object.keys(strs).length, t = Object.keys(overlay[b] || {}).filter(id => strs[id] !== undefined).length;
    done += t; all += n;
    return [b, t, n];
  }).filter(r => r[1] > 0 || rest.includes('--all')).sort((a, b) => b[2] - a[2]);
  for (const [b, t, n] of rows) console.log(`${b.padEnd(24)} ${String(t).padStart(5)}/${n}`);
  console.log(`TOTAL ${done}/${all} strings (${(100 * done / all).toFixed(1)}%)`);
} else if (cmd === 'export') {
  const all = rest.includes('--all');
  const oi = rest.indexOf('--out');
  const out = oi >= 0 ? rest[oi + 1] : null;
  const names = rest.filter((x, i) => !x.startsWith('--') && (oi < 0 || i !== oi + 1));
  const res = {};
  for (const b of names) {
    if (!base[b]) { console.error('no bundle ' + b); continue; }
    for (const [id, text] of Object.entries(base[b])) {
      if (!all && overlay[b] && overlay[b][id]) continue;
      (res[b] ||= {})[id] = text;
    }
  }
  const json = JSON.stringify(res, null, 1);
  if (out) { fs.writeFileSync(out, json); console.log('wrote', out, Object.values(res).reduce((n, b) => n + Object.keys(b).length, 0), 'strings'); }
  else console.log(json);
} else if (cmd === 'merge') {
  const add = JSON.parse(fs.readFileSync(rest[0], 'utf8'));
  let n = 0, skipped = [];
  for (const [b, strs] of Object.entries(add)) {
    for (const [id, text] of Object.entries(strs)) {
      if (!base[b] || base[b][id] === undefined) { skipped.push(`${b}/${id} (unknown id)`); continue; }
      (overlay[b] ||= {})[id] = text; n++;
    }
  }
  saveOverlay(overlay);
  console.log(`merged ${n} strings into ${path.relative(process.cwd(), overlayFile)}` + (skipped.length ? `; skipped ${skipped.length}: ${skipped.slice(0, 5).join(', ')}` : ''));
} else if (cmd === 'check') {
  const problems = [];
  for (const [b, strs] of Object.entries(overlay)) {
    for (const [id, text] of Object.entries(strs)) {
      const src = base[b] && base[b][id];
      if (src === undefined) { problems.push(`${b}/${id}: id not in ${EXTRA_LOCALES[loc].base}`); continue; }
      const a = tokens(src), t = tokens(text);
      // every non-pronoun placeholder must survive; extras must reuse a source parameter
      const need = a.ph ? a.ph.split(' ') : [], have = t.ph ? t.ph.split(' ') : [];
      const params = new Set((src.match(/\{[^}]+\}/g) || []).map(x => x.slice(1).split(/[:;}]/)[0]));
      const missing = need.filter(x => !have.includes(x));
      const foreign = have.filter(x => !need.includes(x) && !params.has(x.slice(1).split(/[:;}]/)[0]));
      if (missing.length || foreign.length) problems.push(`${b}/${id}: placeholders missing [${missing.join(' ')}] unknown [${foreign.join(' ')}]`);
      if (a.tags !== t.tags) problems.push(`${b}/${id}: markup differs`);
      if ((text.match(/\{[^}]+\}/g) || []).some(x => PRONOUN.test(x))) problems.push(`${b}/${id}: English pronoun placeholder kept`);
      if (/<(?!\/?[a-zA-Z])/.test(text) || /&(?!#\d+;|[a-z]+;)/.test(text)) problems.push(`${b}/${id}: unescaped < or &`);
    }
  }
  for (const p of problems) console.log(p);
  console.log(problems.length ? `${problems.length} problem(s)` : 'OK: no problems');
  process.exit(problems.length ? 1 : 0);
} else {
  console.log('unknown command ' + cmd);
  process.exit(1);
}
