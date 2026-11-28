#!/usr/bin/env node
/**
 * Find code in the Car Town engine bundle.
 *
 *   node tools/find.js 'updatePosition(i){'           # text search
 *   node tools/find.js --class ActiveToolTip            # whole class body
 *   node tools/find.js 'stage.mouseX' --ctx 300 --max 20
 *
 * For each hit it prints readable context (strings resolved, from deob.js) and whether the
 * same text exists verbatim in the RAW bundle, with its raw match count. Only text that
 * exists in the raw bundle can be used as a patch `from` in engine/patches.js.
 */
const fs = require('fs');
const { SRC, ensureDeob } = require('./deob');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); if (i < 0) return def; const v = args[i + 1]; args.splice(i, 2); return v; };
const ctx = Number(opt('--ctx', 220));
const max = Number(opt('--max', 8));
const cls = opt('--class', null);
const query = args[0];

const readable = fs.readFileSync(ensureDeob(), 'utf8');
const raw = fs.readFileSync(SRC, 'utf8');
const count = (s, q) => s.split(q).length - 1;
// strip the transpiler's field-init noise so class bodies are readable
const tidy = t => t.replace(/Object\.prototype\.hasOwnProperty\.call\(this,"[^"]*"\)\?this\.[A-Za-z_$]*:/g, '').replace(/\s+/g, ' ');

if (cls) {
  // class bodies end with r(<minified>,"ClassName")
  const re = new RegExp(`r\\([A-Za-z0-9_$]+,"${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\)`);
  const m = re.exec(readable);
  if (!m) { console.log(`class "${cls}" not found`); process.exit(1); }
  const hit = m.index;
  const start = readable.lastIndexOf('=class', hit);
  const body = tidy(readable.slice(start, hit + m[0].length));
  console.log(`== class ${cls} (${body.length} chars)\n${body.slice(0, Number(opt('--len', 6000)) || 6000)}`);
  process.exit(0);
}

if (!query) {
  console.log('usage: find.js <text> [--ctx N] [--max N] | --class Name');
  process.exit(1);
}

console.log(`raw bundle: ${count(raw, query)} verbatim match(es) | readable copy: ${count(readable, query)} match(es)`);
let i = -1, n = 0;
while ((i = readable.indexOf(query, i + 1)) >= 0 && n < max) {
  n++;
  const s = Math.max(0, i - ctx), e = Math.min(readable.length, i + query.length + ctx);
  const owner = (readable.slice(i, i + 400000).match(/r\([A-Za-z0-9_$]+,"([A-Za-z0-9_$.]+)"\)/) || [])[1];
  console.log(`\n-- hit ${n}${owner ? ` (in/before class ${owner})` : ''}`);
  console.log(tidy(readable.slice(s, e)));
}
if (!n) console.log('no matches');
