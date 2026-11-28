// The catalog the game downloads at start (/api/game/catalog/US): the original, plus
//   - the custom graphics editor for sale again (part 11)
//   - the 52 original stickers and our ready-made wraps listed
//   - garage items with no art anywhere taken out of the shop (they would show as grey boxes)
//   - the admin page's event / feature switches
// Rebuilt when the switches change (their version), cached otherwise.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { ASSETS } = require('./config');
const events = require('./events');

let cached = null, cachedVersion = -1;
const meta = name => { try { return JSON.parse(fs.readFileSync(path.join(ASSETS, 'meta', name), 'utf8')); } catch (e) { return null; } };

function build(switches) {
  if (cached && cachedVersion === switches.version) return cached;
  let xml = zlib.inflateSync(fs.readFileSync(path.join(ASSETS, 'catalog', 'US'))).toString('utf8');
  xml = xml.replace(/(<cp id="11" cpid="3"[^>]*?) ip="0"/, '$1 ip="1"');
  const st = meta('stickers.json') || [];
  if (st.length) xml = xml.replace(/<sts\s*\/>/, '<sts>' + st.map((n, i) => `<st sid="${n}" gid="1" so="${i + 1}" />`).join('') + '</sts>');
  const wraps = meta('wraps.json') || {};
  const cws = Object.keys(wraps).sort((a, b) => a - b).map(cid => wraps[cid].map(wid => `<cw wid="${wid}" cid="${cid}" uid="0" />`).join('')).join('');
  if (cws) xml = xml.replace(/<cws\s*\/>/, '<cws>' + cws + '</cws>');
  const rep = meta('item_art_report.json');
  if (rep) {
    const noArt = new Set((rep.no_source || []).filter(x => !x.includes('/')));
    xml = xml.replace(/<i id="(\d+)"([^>]*?) ip="1"/g, (m, id, mid) => noArt.has(id) ? `<i id="${id}"${mid} ip="0"` : m);
  }
  xml = events.applyToCatalog(xml, switches);
  cached = zlib.deflateSync(Buffer.from(xml, 'utf8'));
  cachedVersion = switches.version;
  return cached;
}

module.exports = { build };
