#!/usr/bin/env node
/**
 * Readable copy of the Car Town engine bundle for reading code.
 *
 * The bundle hides most string literals behind a table: _0x005216[1234]. This writes a copy
 * with every _0x005216[n] replaced by its JSON string, so class/method/event names are
 * searchable ("ShowGarageValueTierLevelUpCommand", "@pid", ...). Identifiers stay minified.
 *
 * Usage: node tools/deob.js            -> tools/cache/bundle.deob.js
 * The copy is for READING only. Patches must target the RAW bundle text (see find.js).
 * Rebuilt automatically by find.js when the bundle changes.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'source', 'original', 'car_town_engine_bundle.js');
const OUT = path.join(__dirname, 'cache', 'bundle.deob.js');
const TABLE_PREFIX = 'var _0x005216=(function(){var c=';

function readTable(s) {
  const i0 = s.indexOf(TABLE_PREFIX);
  if (i0 < 0) throw new Error('string table not found');
  let d = 0, k = i0 + TABLE_PREFIX.length;
  for (; k < s.length; k++) {
    const ch = s[k];
    if (ch === '"') { k++; while (s[k] !== '"') { if (s[k] === '\\') k++; k++; } continue; }
    if (ch === '[') d++;
    if (ch === ']') { d--; if (!d) break; }
  }
  return JSON.parse(s.slice(i0 + TABLE_PREFIX.length, k + 1));
}

function deobfuscate(s) {
  const table = readTable(s);
  return s.replace(/_0x005216\[(\d+)\]/g, (m, n) => (table[n] === undefined ? m : JSON.stringify(table[n])));
}

/** Path to an up-to-date readable copy (rebuilds if the bundle is newer). */
function ensureDeob() {
  const srcM = fs.statSync(SRC).mtimeMs;
  if (fs.existsSync(OUT) && fs.statSync(OUT).mtimeMs >= srcM) return OUT;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, deobfuscate(fs.readFileSync(SRC, 'utf8')));
  return OUT;
}

module.exports = { SRC, OUT, ensureDeob, deobfuscate, readTable };

if (require.main === module) {
  const out = ensureDeob();
  console.log('readable bundle:', path.relative(ROOT, out), (fs.statSync(out).size / 1e6).toFixed(1) + ' MB');
}
