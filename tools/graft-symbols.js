#!/usr/bin/env node
/**
 * Take named drawings (library classes) from one copy of a converted Flash library and put them into the copy we
 * serve, as an HD override. For libraries where one layer's version is broken overall (tools/art-choices.json
 * skipMirror) but has a few better drawings.
 *
 *   node tools/graft-symbols.js --lib swflib/cdn/static3/adventures/AdvGlobalDependencies.swf \
 *        --from mirror --into original --class AdvCarAccessoryLeftDown,AdvCarAccessoryLeftUp,...
 *
 * --from / --into are layers under source/ (original, mirror, upstream, capture). The result is written to
 * source/overrides/<lib>/: library.json = the --into library plus each class's drawing tree copied from --from under new
 * character numbers (after the highest one), with the class pointing at the copy; the shapes / pictures it uses are
 * copied with the new numbers (SVG pattern ids and picture links rewritten). Everything else keeps coming from the
 * --into layer. Re-run it if the --into library ever changes. Then: node tools/build-assets.js.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
const lib = arg('--lib', ''), from = arg('--from', 'mirror'), into = arg('--into', 'original');
const classes = String(arg('--class', '')).split(',').filter(Boolean);
if (!lib || !classes.length) { console.log('usage: graft-symbols.js --lib <swflib/...swf> --from <layer> --into <layer> --class A,B'); process.exit(1); }

const dir = layer => path.join(ROOT, 'source', layer, lib);
const readLib = d => {
  for (const n of ['library.json', 'library.json.bin']) { const p = path.join(d, n); if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); }
  throw new Error('no library.json in ' + d);
};
const src = readLib(dir(from)), base = readLib(dir(into));
const out = path.join(ROOT, 'source', 'overrides', lib);

let next = Math.max(0, ...Object.keys(base.characters).map(Number)) + 1;
const map = new Map();                       // from-library id -> new id
const files = [];                            // [from relative file, new relative file, old id, new id]
function copy(id) {
  id = String(id);
  if (map.has(id)) return map.get(id);
  const c = src.characters[id];
  if (!c) throw new Error(`character ${id} missing in ${from}`);
  const nid = next++;
  map.set(id, nid);
  const n = JSON.parse(JSON.stringify(c));
  if (n.frames) for (const f of n.frames) for (const op of f) if (op.id != null) op.id = copy(op.id);
  if (n.bitmaps) n.bitmaps = n.bitmaps.map(copy);
  for (const k of ['svg', 'src']) if (n[k]) {
    const rel = n[k].replace(/(\d+)(\.\w+)$/, `${nid}$2`);
    files.push([n[k], rel, id, nid]);
    n[k] = rel;
  }
  base.characters[String(nid)] = n;
  return nid;
}

for (const cls of classes) {
  if (src.classes[cls] == null) throw new Error(`class ${cls} not in ${from}`);
  const was = base.classes[cls];
  base.classes[cls] = copy(src.classes[cls]);
  console.log(`${cls}: ${from} #${src.classes[cls]} -> #${base.classes[cls]} (was ${into} #${was})`);
}

fs.mkdirSync(out, { recursive: true });
for (const [a, b] of files) {
  fs.mkdirSync(path.dirname(path.join(out, b)), { recursive: true });
  let data = fs.readFileSync(path.join(dir(from), a));
  if (a.endsWith('.svg')) {                  // pattern ids and picture links carry the old numbers
    let s = data.toString('utf8');
    for (const [, , oid, nid] of files) {
      s = s.replace(new RegExp(`\\bP${oid}\\b`, 'g'), `P${nid}`).replace(new RegExp(`images/${oid}\\.(png|jpg)`, 'g'), `images/${nid}.$1`);
    }
    data = Buffer.from(s, 'utf8');
  }
  fs.writeFileSync(path.join(out, b), data);
}
fs.writeFileSync(path.join(out, 'library.json'), JSON.stringify(base));
console.log(`${map.size} characters, ${files.length} files -> ${path.relative(ROOT, out)}`);
