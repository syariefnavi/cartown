// Car Town events & features that can be switched on / off at any time from the admin page (/cartown-admin).
// Config lives in data/events.json; every change bumps `version`, the HD catalog is rebuilt from it and the
// next login uses it (players reload the game to see a change).
//
//   adventures  catalog <advlist> + the player's progress in state.events. On: sent at login (dates renewed when
//               over). Off: not sent, so the town ramp and passport don't show; progress is kept.
//   locations   catalog <locs><loc vg>: GPS / town places (vg = visible in GPS).
//   features    mysteryBox (<myss>), customGraphics (Edit Car > Graphics, cp 11), wraps, stickers,
//               townRaces (parked cars to race at Pizza / Coffee / Diner / Drive-In).
const fs = require('fs');
const path = require('path');

const { DATA } = require('./config');
const FILE = path.join(DATA, 'events.json');

// what each switch needs to really work (art + data on disk, server logic)
const ADVENTURE_INFO = {
  12: { name: 'Route 66 Grand Tour', playable: true, note: 'route data, art and server logic present' },
};
const LOCATION_INFO = {
  1: 'High Stakes (town racing)', 4: 'Casual Racing (town racing)', 6: "Tony's Pizza", 7: 'Coffee Place',
  8: 'Drive-In Movie Theatre', 9: "Lou's Diner",
  2: "Doc's Garage (Back to the Future)", 28: "Doc's Garage 2 (Back to the Future)", 5: 'Daytona 500 Speedway (NASCAR)',
  10: 'Rio de Janeiro (Fast Five)', 11: "Dom's Garage (Fast & Furious)", 13: "Dom's Hideout (Fast & Furious)",
  33: "Dom's Garage Los Angeles (Fast Experience)", 34: "Tej's Garage (Fast Experience)",
  35: 'Parking Garage Race (Fast Experience)', 36: 'Golf Driving Range (Fast Experience)', 12: 'Indy Garage (IndyCar)',
  14: 'Sunoco Pro-Championship', 16: 'Pirelli World Challenge Garage', 17: 'Junk Yard', 18: 'Junk Yard 2',
  19: 'Ferrari Experience', 20: 'Ferrari Factory Entrance', 21: 'Ferrari Atelier Showroom', 25: 'Ferrari Gallery',
  26: 'Classiche Restorations (Ferrari)', 29: 'Top Gear',
};
const PLAYABLE_LOCATIONS = new Set([1, 4, 6, 7, 8, 9]);
const FEATURES = {
  mysteryBox: { name: 'Mystery boxes (car shop)', default: true },
  customGraphics: { name: 'Custom graphics editor (Edit Car > Graphics)', default: true },
  wraps: { name: 'Ready-made wraps in the graphics editor', default: true },
  stickers: { name: 'Stickers in the graphics editor', default: true },
  townRaces: { name: 'Parked cars to race at town places', default: true },
};

let cache = null;

function defaults(catalogXml, stateEvents) {
  const cfg = { version: 1, adventures: {}, locations: {}, features: {} };
  for (const m of (catalogXml.match(/<advlist>[\s\S]*?<\/advlist>/) || [''])[0].matchAll(/<advlistitem\s+id="(\d+)"/g)) {
    cfg.adventures[m[1]] = { enabled: !!(ADVENTURE_INFO[m[1]] || {}).playable, days: 30 };
  }
  for (const ev of stateEvents || []) {          // events made earlier with the old create-event API
    if (!cfg.adventures[ev.id]) cfg.adventures[ev.id] = { enabled: false, days: 30, custom: true };
  }
  for (const m of (catalogXml.match(/<locs>[\s\S]*?<\/locs>/) || [''])[0].matchAll(/<loc\s[^>]*>/g)) {
    const id = (m[0].match(/\sid="(\d+)"/) || [])[1];
    const vg = (m[0].match(/\svg="(\d)"/) || [])[1];
    if (id) cfg.locations[id] = { enabled: vg === '1' };
  }
  for (const [k, f] of Object.entries(FEATURES)) cfg.features[k] = { enabled: f.default };
  return cfg;
}

function load(catalogXml, stateEvents) {
  if (cache) return cache;
  const base = defaults(catalogXml || '', stateEvents);
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { /* first run */ }
  for (const k of ['adventures', 'locations', 'features']) {
    for (const [id, v] of Object.entries(saved[k] || {})) base[k][id] = { ...(base[k][id] || {}), ...v };
  }
  base.version = saved.version || 1;
  cache = base;
  if (!fs.existsSync(FILE)) save(base, false);
  return cache;
}

function save(cfg, bump = true) {
  if (bump) cfg.version = (cfg.version || 1) + 1;
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(cfg, null, 1));
  fs.renameSync(FILE + '.tmp', FILE);
  cache = cfg;
  return cfg;
}

// admin page: config + what each entry is
function describe(cfg) {
  const out = { version: cfg.version, adventures: [], locations: [], features: [] };
  for (const [id, v] of Object.entries(cfg.adventures)) {
    const info = ADVENTURE_INFO[id];
    out.adventures.push({ id, enabled: !!v.enabled, days: v.days || 30, name: info ? info.name : (v.custom ? 'Custom event ' + id : 'Adventure ' + id),
      playable: !!(info && info.playable), note: info ? info.note : v.custom ? 'made with the old create-event API: no route data' : 'no route data or art in our files' });
  }
  for (const [id, v] of Object.entries(cfg.locations)) {
    if (!LOCATION_INFO[id]) continue;                // "Coming Soon" placeholders and unnamed rows
    out.locations.push({ id, enabled: !!v.enabled, name: LOCATION_INFO[id], playable: PLAYABLE_LOCATIONS.has(+id),
      note: PLAYABLE_LOCATIONS.has(+id) ? 'art present' : 'no art in our files: the place would open empty' });
  }
  for (const [k, f] of Object.entries(FEATURES)) out.features.push({ id: k, name: f.name, enabled: !!(cfg.features[k] || {}).enabled });
  return out;
}

function update(cfg, patch) {
  for (const k of ['adventures', 'locations', 'features']) {
    for (const [id, v] of Object.entries((patch || {})[k] || {})) {
      if (!cfg[k][id]) continue;                     // only known entries
      if (typeof v.enabled === 'boolean') cfg[k][id].enabled = v.enabled;
      if (k === 'adventures' && Number.isFinite(+v.days) && +v.days >= 1 && +v.days <= 365) cfg[k][id].days = Math.round(+v.days);
    }
  }
  return save(cfg);
}

// HD catalog: GPS places, mystery boxes, graphics editor part, wrap / sticker lists
function applyToCatalog(xml, cfg) {
  xml = xml.replace(/<locs>[\s\S]*?<\/locs>/, block => block.replace(/<loc\s[^>]*>/g, tag => {
    const id = (tag.match(/\sid="(\d+)"/) || [])[1];
    const v = cfg.locations[id];
    return v ? tag.replace(/\svg="\d"/, ` vg="${v.enabled ? 1 : 0}"`) : tag;
  }));
  const f = id => (cfg.features[id] || {}).enabled !== false;
  if (!f('mysteryBox')) xml = xml.replace(/<myss(\s[^>]*)?>[\s\S]*?<\/myss>/, (m, attrs) => `<myss${attrs || ''}></myss>`);
  if (!f('customGraphics')) xml = xml.replace(/(<cp id="11" cpid="3"[^>]*?) ip="1"/, '$1 ip="0"');
  if (!f('wraps')) xml = xml.replace(/<cws>[\s\S]*?<\/cws>/, '<cws />');
  if (!f('stickers')) xml = xml.replace(/<sts>[\s\S]*?<\/sts>/, '<sts />');
  return xml;
}

// login / passport: only switched-on adventures; renew the dates of one that has ended
function activeEvents(stateEvents, cfg, nowSec) {
  const out = [];
  for (const ev of stateEvents || []) {
    const v = cfg.adventures[ev.id];
    if (!v || !v.enabled) continue;
    if (!(+ev.ed > nowSec)) {
      ev.sd = String(nowSec);
      ev.ed = String(nowSec + (v.days || 30) * 86400);
    }
    out.push(ev);
  }
  return out;
}

function feature(cfg, id) { return (cfg.features[id] || {}).enabled !== false; }

module.exports = { load, save, update, describe, applyToCatalog, activeEvents, feature, FILE };
