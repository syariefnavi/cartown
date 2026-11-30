const fs = require('fs');
const path = require('path');

// Car Town game rules: one instance per player, holding that player's save (data/users/<id>.json).
// Ported from the single-player restoration server (scrapper/cartown_local_server.js).
const { ASSETS, DATA } = require('./config');
const store = require('./store');
const CATALOG_FILE = path.join(ASSETS, 'catalog', 'US.xml');
const UPLOADS = path.join(DATA, 'ugg', 'u');
const ctEvents = require('./events');   // event / feature switches (admin page /admin)
const races = require('./races');       // friend races (Friendly Racing against wkwk.fun friends)
const social = require('./social');     // friends (wkwk.fun follows) and who may see whose garage

// made-up drivers parked at town locations (Pizza, Coffee, Diner, Drive-In)
const LOCATION_DRIVER_BASE = 7700001;
const nowSec = () => Math.floor(Date.now() / 1000);
const attrsOf = (str) => { const o = {}; String(str).replace(/([a-zA-Z0-9_]+)="([^"]*)"/g, (m, k, v) => { o[k] = v; }); return o; };
const xmlAttrs = (obj) => Object.entries(obj).map(([k, v]) => `${k}="${v}"`).join(' ');

/**
 * The catalog tables the game actions need (same US.xml the client reads):
 * worker tasks <wts><wt>, missions <mdos><mdo> / steps <msdos><msdo>, items <is><i>,
 * lands <las><la>, levels <ls><l>, consts.
 */
function loadCatalog() {
  const cat = { tasks: {}, missions: {}, steps: {}, items: {}, lands: {}, levels: [], consts: {} };
  let xml = '';
  try { xml = fs.readFileSync(CATALOG_FILE, 'utf8'); } catch (e) { console.warn('[CarTown Server] catalog not found:', e.message); return cat; }
  const section = (tag) => (xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) || [])[1] || '';
  for (const m of section('wts').matchAll(/<wt\s[^>]*>/g)) { const a = attrsOf(m[0]); cat.tasks[a.id] = a; }
  for (const m of section('mdos').matchAll(/<mdo\s([^>]*)>/g)) { const a = attrsOf(m[1]); cat.missions[a.mid] = a; }
  for (const m of section('msdos').matchAll(/<msdo\s([^>]*)>([\s\S]*?)<\/msdo>/g)) {
    const a = attrsOf(m[1]);
    a.mids = [...((m[2].match(/<mids>([\s\S]*?)<\/mids>/) || [])[1] || '').matchAll(/<id>(\d+)<\/id>/g)].map(x => x[1]);
    cat.steps[a.msid] = a;
  }
  for (const m of section('is').matchAll(/<i\s[^>]*>/g)) { const a = attrsOf(m[0]); cat.items[a.id] = a; }
  // car collections <ccls><ccl id n me xpe pid rt rid><c id/>…</ccl> (CarCollection.Map)
  cat.collections = {};
  for (const m of section('ccls').matchAll(/<ccl\s([^>]*)>([\s\S]*?)<\/ccl>/g)) {
    const a = attrsOf(m[1]);
    a.cars = [...m[2].matchAll(/<c\s+id="(\d+)"/g)].map(x => x[1]);
    cat.collections[a.id] = a;
  }
  // garage value tiers <gvs><gv l mn xp c/> (GarageValueTierDataSet)
  cat.gvTiers = [...section('gvs').matchAll(/<gv\s[^>]*>/g)].map(m => attrsOf(m[0]))
    .map(a => ({ l: +a.l, mn: +a.mn, xp: +a.xp || 0, c: +a.c || 0 })).sort((x, y) => x.l - y.l);
  // item colours <ics><ic id/> — a user item's `ic` must be one of these or 0, otherwise the
  // client's UserItem.Create throws and the whole inventory fails to load
  cat.itemColorIds = new Set([...section('ics').matchAll(/<ic\s+id="(\d+)"/g)].map(m => m[1]));
  cat.cars = {}; cat.carColors = {};
  for (const m of section('cs').matchAll(/<c\s[^>]*>/g)) { const a = attrsOf(m[0]); cat.cars[a.id] = a; }
  for (const m of section('ccs').matchAll(/<cc\s([^>]*)>([^<]*)<\/cc>/g)) { const a = attrsOf(m[1]); (cat.carColors[a.cid] ||= []).push({ id: a.id, color: parseInt(m[2], 16) }); }
  for (const m of section('las').matchAll(/<la\s[^>]*>/g)) { const a = attrsOf(m[0]); cat.lands[a.id] = a; }
  for (const m of section('ls').matchAll(/<l\s([^>]*)>/g)) { const a = attrsOf(m[1]); cat.levels.push({ id: +a.id, xp: +a.xp, w: +a.w }); }
  cat.levels.sort((a, b) => a.id - b.id);
  cat.consts = attrsOf((xml.match(/<consts\s[^>]*>/) || [''])[0]);
  cat.advListXml = (xml.match(/<advlist>[\s\S]*?<\/advlist>/) || [''])[0];
  cat.locsXml = (xml.match(/<locs>[\s\S]*?<\/locs>/) || [''])[0];
  // daily login rewards <dr m><r d(day) t(Point|Coins|XP|Car|Item|Token) id q/>, item tasks <its><it id mc me/>
  cat.dailyRewards = [...(((xml.match(/<dr m="\d">([\s\S]*?)<\/dr>/) || [])[1]) || '').matchAll(/<r\s[^>]*>/g)].map(m => attrsOf(m[0]));
  cat.itemTasks = {};
  for (const m of section('its').matchAll(/<it\s[^>]*>/g)) { const a = attrsOf(m[0]); cat.itemTasks[a.id] = a; }
  // car parts <cps><cp id cpid(category) cid p cp cm cc xp/> (CarPart)
  cat.carParts = {};
  for (const m of section('cps').matchAll(/<cp\s[^>]*>/g)) { const a = attrsOf(m[0]); cat.carParts[a.id] = a; }
  // avatar items <as><a id t(category) p cp cm cc cs(can be stored)/> (AvatarData)
  cat.avatars = {};
  for (const m of section('as').matchAll(/<a\s[^>]*>/g)) { const a = attrsOf(m[0]); cat.avatars[a.id] = a; }
  // mystery boxes <myss><mys id(packageLevel) itid(item) cp rsp(respin credits) cids(car pool)/>
  cat.mysteryBoxes = {};
  for (const m of ((xml.match(/<myss[\s\S]*?<\/myss>/) || [''])[0]).matchAll(/<mys\s[^>]*>/g)) {
    const a = attrsOf(m[0]);
    cat.mysteryBoxes[a.id] = { level: a.id, itid: a.itid, cp: +a.cp || 0, rsp: +a.rsp || 0, cids: String(a.cids || '').split(',').filter(Boolean) };
  }
  // Adventure / Route 66 catalog sections (returned verbatim by advgetadventure)
  const advTags = ['advs', 'advls', 'advbs', 'ashs', 'obs', 'atcs', 'asils', 'acs', 'advms'];
  cat.advXmlRaw = advTags.map(t => (xml.match(new RegExp(`<${t}(?:\\s[^>]*)?>[\\s\\S]*?</${t}>`)) || [''])[0]).join('');
  cat.advNodes = {};
  for (const m of section('advs').matchAll(/<n\s([^>]*)>/g)) { const a = attrsOf(m[1]); cat.advNodes[a.id] = a; }
  cat.advChests = {};
  for (const m of section('atcs').matchAll(/<tc\s([^>]*)>/g)) { const a = attrsOf(m[1]); cat.advChests[a.id] = a; }
  cat.advMilestones = {};
  for (const m of section('advms').matchAll(/<advm\s([^>]*)>/g)) { const a = attrsOf(m[1]); cat.advMilestones[a.id] = a; }
  cat.advCurrencyPackages = {};
  for (const m of section('acs').matchAll(/<ac\s([^>]*)>/g)) { const a = attrsOf(m[1]); cat.advCurrencyPackages[a.id] = a; }
  cat.advShopItemLevels = {};
  for (const m of section('asils').matchAll(/<il\s([^>]*)>/g)) { const a = attrsOf(m[1]); cat.advShopItemLevels[a.id] = a; }
  // bosses <advbs rm sm om><advb id(node) cid(car)/>
  cat.advBosses = {};
  for (const m of ((xml.match(/<advbs[\s>][\s\S]*?<\/advbs>/) || [''])[0]).matchAll(/<advb\s([^>]*)>/g)) {
    const a = attrsOf(m[1]); cat.advBosses[a.id] = a;
  }
  cat.advBossMultiplier = Number(((xml.match(/<advbs\s([^>]*)>/) || [])[1] || '').replace(/^.*\bsm="([\d.]+)".*$/, '$1')) || 0.75;
  // consumables <cns><cn id cid(1 car fuel, 2 Route 66 energy refills) cp(credits) sz(amount)/>
  cat.consumables = {};
  for (const m of section('cns').matchAll(/<cn\s([^>]*)>/g)) { const a = attrsOf(m[1]); cat.consumables[a.id] = a; }
  return cat;
}

const xmlEsc = v => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// AvatarData categories: 1 eyes 2 mouth 3 brows 4 facial hair 5 hair 6 misc 7 hat 8 top 9 pants 10 nose 11 head 12 skirt
const AVATAR_FIELDS = { 1: ['e', 'es'], 2: ['mo', 'mos'], 3: ['eb', 'ebs'], 4: ['fh', 'fhs'], 5: ['hi', 'hs'], 6: ['mi', 'mis'],
  7: ['h', null], 8: ['t', null], 9: ['b', null], 10: ['n', 'ns'], 11: ['hd', 'hds'], 12: ['b', null] };
// CarPartCategory -> user car attribute (UserCar.Map); 3 graphics, 13 upgrades and 14 paint have their own requests
const CAR_PART_FIELDS = { 1: 'wh', 2: 't', 3: 'g', 4: 'bk', 5: 'wi', 6: 'ho', 7: 'hl', 8: 'tl', 9: 'li', 10: 'nl', 11: 'ha', 12: 'ti' };
const PAINT_PART_ID = '694';    // the "Paint" part (cpid 14): what a repaint costs
// hired workers only wear a uniform: <w ah(hat) at(top) ab(bottom)>
const WORKER_AVATAR_FIELDS = { 7: 'ah', 8: 'at', 9: 'ab', 12: 'ab' };

// Default initial state for local standalone Car Town
const DEFAULT_STATE = {
  user: {
    id: "4506",
    name: "brokbrok4000",
    coins: 100000,
    credits: 1000,
    xp: 500,
    level: 5,
    energy: 100,
    max_energy: 100,
    head: "68",
    top: "158",
    bottom: "57",
    nose: "60",
    hair: "0",
    garage_value: 50000
  },
  cars: [
    {
      id: "7328",
      uid: "4506",
      cid: "28", // 1973 Ford Pinto
      x: "4",
      y: "5",
      r: "0",
      ii: "1",
      pc: "2640127",
      lp: "WGBO11Q",
      wh: "512",
      t: "649",
      bk: "513",
      ho: "514",
      dp: "1795508240",
      rh: "1"
    },
    {
      id: "7329",
      uid: "4506",
      cid: "70", // 1997 Car Town Ice Cream Truck
      x: "10",
      y: "5",
      r: "0",
      ii: "1",
      pc: "16777215",
      lp: "4UKI093",
      wh: "611",
      t: "649",
      bk: "612",
      ho: "613",
      dp: "1795508240",
      rh: "1"
    },
    {
      id: "7330",
      uid: "4506",
      cid: "1535", // 1990 RWB Pandora One 964
      x: "15",
      y: "5",
      r: "0",
      ii: "1",
      pc: "16711680", // Red
      lp: "LOCAL01",
      wh: "4094",
      t: "648",
      bk: "4095",
      ho: "4096",
      dp: "1795508240",
      rh: "1"
    }
  ],
  items: [
    {
      uid: "40957",
      id: "156", // Car lift bay
      x: "0",
      y: "0",
      r: "0",
      ii: "1",
      cd: "1795508240",
      ic: "0"
    }
  ],
  floors: [
    {
      i: "1",
      tiles: "292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292|292,292,292,292,292,292,292,292,292,292"
    }
  ],
  workers: [
    {
      uid: "4506",
      tt: "2",
      tid: "4",
      fid: "40957",
      sd: String(Math.floor(Date.now() / 1000)),
      np: "0"
    }
  ],
  events: [
    {
      id: "12",
      name: "Route 66 Grand Tour Event",
      sd: String(Math.floor(Date.now() / 1000) - 3600),
      ed: String(Math.floor(Date.now() / 1000) + 86400 * 30),
      e: "100",
      c: "0",
      n: "1",
      nc: "0",
      s: "2",
      ucid: "7328",
      r: "0",
      acom: "0"
    }
  ],
  missions: [
    { id: "126" },
    { id: "136" }
  ]
};

let SHARED_CATALOG = null;
const sharedCatalog = () => SHARED_CATALOG || (SHARED_CATALOG = loadCatalog());

// a new player's save: the starter garage with this player's ids
// Beginner tutorial (TutorialManager -> BeginnerTutorialV6): steps 0 collect the first job, 1 start the next job,
// 2 customize the car, 3 customize the avatar, 4 race Axel, 5 missions; complete at 6. Worker task 2 is the
// tutorial job (catalog: me=20 coins, xe=5 XP), paid once at step 1 (TUTORIAL_V6_FIRST_XP_UPDATE).
const TUTORIAL_VERSION = 6, TUTORIAL_DONE = 6, TUTORIAL_TASK_ID = '2';

function newState(userId, name) {
  const st = JSON.parse(JSON.stringify(DEFAULT_STATE));
  const now = nowSec();
  st.user.id = String(userId);
  st.user.name = name || 'Driver';
  st.user.coins = 5000; st.user.credits = 10; st.user.xp = 0; st.user.level = 1; st.user.garage_value = 0;
  // new players start the beginner tutorial (version 6, steps 0..5; 6 = done). Saves without these fields (players
  // from before the tutorial was switched on) count as done.
  st.user.tutorialStep = 0; st.user.tutorialInfo = 0;
  const carIds = {};
  st.cars = st.cars.slice(0, 1).map((c, i) => { const id = String(userId) + String(i + 1).padStart(2, '0'); carIds[c.id] = id; return { ...c, id, uid: String(userId), dp: String(now) }; });
  const bay = String(userId) + '90';
  st.items = st.items.map(it => ({ ...it, uid: bay, cd: String(now) }));
  st.workers = [];
  st.events = st.events.map(e => ({ ...e, ucid: carIds[e.ucid] || (st.cars[0] && st.cars[0].id), sd: String(now - 3600), ed: String(now + 30 * 86400) }));
  return st;
}

class CarTownGame {
  constructor(userId, name) {
    this.userId = String(userId);
    this.catalog = sharedCatalog();
    this.state = store.loadState(this.userId) || newState(this.userId, name);
    if (name && this.state.user.name !== name) this.state.user.name = name;
    this.migrateState();
    this.saveState();
  }

  /** Fields the original actions persist (added to older state files). */
  migrateState() {
    const st = this.state;
    let changed = false;
    const def = (k, v) => { if (st[k] === undefined) { st[k] = v; changed = true; } };
    def('userMissions', []);                                   // <umdos><umdo mid di ds dc/>
    def('userMissionSteps', [{ msid: '102', tc: '1', sp: '' }]); // <umsdos><umsdo msid tc><sp/>
    def('hiredWorkers', []);                                   // <ws><w id dh ah at ab><u/></w>
    def('taskCompletions', {});
    def('claimedCollections', {});
    def('mysteryBoxes', []);                                   // unopened boxes: { uiid, level, cid, ss }
    def('avatarItems', []);                                    // avatar storage <as><a id q/>: { id, q }
    def('saveStates', { adv_seen_rec_tut_adv_id: '12', advtut_hh_step: '11' }); // <svs><sv k v/> (SaveUserStateRequest)
    def('carParts', []);                                       // Edit Car parts box <cps><cp id q/>: { id, q }
    if (!st.user.avatar) {
      // the look the login used to send (most of it fixed), so nothing changes for existing saves
      const u0 = st.user;
      st.user.avatar = { hd: String(u0.head || 68), hds: '20000', e: String(u0.eyes || 1), es: '5425', mo: '12', mos: '5300',
        eb: '20', ebs: '7226', fh: '0', fhs: '0', hi: '33', hs: '0', mi: '0', mis: '0', h: String(u0.hair || 0),
        t: String(u0.top || 53), b: String(u0.bottom || 57), n: String(u0.nose || 60), ns: '6200' };
      changed = true;
    }
    // repair items saved with a non-existent colour id (earlier reward code stored the category)
    for (const it of st.items || []) {
      if (it.ic && it.ic !== '0' && !this.catalog.itemColorIds.has(String(it.ic))) { it.ic = '0'; changed = true; }
    }
    // highest garage-value tier already rewarded (start at the current tier: no back-pay)
    if (st.user.gvTierClaimed === undefined) { st.user.gvTierClaimed = this.gvTierFor(st.user.garage_value); changed = true; }                             // collection id -> plaque user item uid                                // work-bay mastery: tid -> times collected
    if (st.user.landID === undefined) { st.user.landID = 1; changed = true; }
    // worker tasks must reference a catalog task (drops leftovers such as tid "cs")
    const valid = (st.workers || []).filter(w => this.catalog.tasks[String(w.tid)]);
    if (valid.length !== (st.workers || []).length) { st.workers = valid; changed = true; }
    // Ensure adventure events have persistent chest/shop/refill fields
    for (const ev of st.events || []) {
      if (!ev.chests) {
        ev.chests = {};
        for (let i = 1; i <= 6; i++) ev.chests[String(i)] = { s: -1, keys: [] };
        changed = true;
      }
      if (!ev.ils) { ev.ils = []; changed = true; }
      if (ev.r === undefined) { ev.r = '5'; changed = true; }
      if (ev.e === undefined) { ev.e = '100'; changed = true; }
    }
    if (changed) this.saveState();
  }

  /** GarageValueTierDataSet.getGarageValueTierByGarageValue: highest tier with mn <= gv. */
  gvTierFor(gv) {
    let tier = 1;
    for (const t of this.catalog.gvTiers || []) { if ((Number(gv) || 0) >= t.mn) tier = t.l; else break; }
    return tier;
  }

  levelForXp(xp) {
    let lvl = this.catalog.levels[0] || { id: 1, w: 2 };
    for (const l of this.catalog.levels) { if (xp >= l.xp) lvl = l; else break; }
    return lvl;
  }

  /** UserEvent.UPDATE_XP / UPDATE_MONEY on the server copy; level follows <ls> like the client. */
  addRewards({ money = 0, credits = 0, xp = 0 } = {}) {
    const u = this.state.user;
    u.coins = Math.max(0, (u.coins || 0) + money);
    u.credits = Math.max(0, (u.credits || 0) + credits);
    u.xp = (u.xp || 0) + xp;
    u.level = this.levelForXp(u.xp).id;
  }

  /** self.workers = player + hired workers. */
  workerIds() { return [String(this.state.user.id), ...this.state.hiredWorkers.map(w => String(w.id))]; }

  // ── Avatar (EditAvatar: your look, or a hired worker's hat / top / bottom) ──
  // AvatarData categories -> login attributes (id, setting): see UserModel.populateFromXML
  avatarAttrs() {
    const a = this.state.user.avatar;
    return ['hd', 'e', 'mo', 'eb', 'fh', 'hi', 'mi', 'h', 't', 'b', 'n', 'es', 'mos', 'ebs', 'fhs', 'hs', 'mis', 'ns', 'hds']
      .map(k => `${k}="${a[k] || 0}"`).join(' ');
  }
  avatarStore(id, delta) {
    id = String(id || 0);
    const def = this.catalog.avatars[id];
    if (id === '0' || !def || def.cs !== '1') return;            // only storable items go to storage
    const list = this.state.avatarItems;
    let it = list.find(x => x.id === id);
    if (!it) { if (delta < 0) return; it = { id, q: 0 }; list.push(it); }
    it.q = Math.max(0, (+it.q || 0) + delta);
    if (!it.q) list.splice(list.indexOf(it), 1);
  }
  // mirrors the client's UpdateAvatarModelCommand: the replaced item goes to storage
  avatarInstall(uid, id, settings, fromStorage) {
    const u = this.state.user, def = this.catalog.avatars[String(id)];
    if (!def) return false;
    const cat = +def.t;
    if (!uid || String(uid) === String(u.id)) {
      const f = AVATAR_FIELDS[cat];
      if (!f) return false;
      if (fromStorage) this.avatarStore(id, -1);
      this.avatarStore(u.avatar[f[0]], +1);
      u.avatar[f[0]] = String(id);
      if (f[1]) u.avatar[f[1]] = String(parseInt(settings, 10) || 0);
      this.syncAvatarLegacy();
      return true;
    }
    const w = this.state.hiredWorkers.find(x => String(x.id) === String(uid));
    const key = WORKER_AVATAR_FIELDS[cat];
    if (!w || !key) return false;
    if (fromStorage) this.avatarStore(id, -1);
    if (w[key] && w[key] !== '0') this.avatarStore(w[key], +1);
    w[key] = String(id);
    return true;
  }
  // ── Edit Car parts (mirrors the client's UpdateUserCarCommand storage rules) ──
  partStore(id, delta) {
    id = String(id || 0);
    if (id === '0') return;
    const list = this.state.carParts;
    let it = list.find(x => x.id === id);
    if (!it) { if (delta < 0) return; it = { id, q: 0 }; list.push(it); }
    it.q = Math.max(0, (+it.q || 0) + delta);
    if (!it.q) list.splice(list.indexOf(it), 1);
  }
  partInstall(car, partId) {
    const def = this.catalog.carParts[String(partId)];
    const field = def && CAR_PART_FIELDS[+def.cpid];
    if (!field) return false;
    const cat = +def.cpid;
    if (cat !== 12) this.partStore(car[field], +1);   // window tint is not kept
    car[field] = String(partId);
    this.partStore(partId, -1);
    return true;
  }
  // UserCar.getCarValue: car price + cumulative upgrade prices + installed parts
  carValue(car) {
    const base = +((this.catalog.cars || {})[car.cid] || {}).p || 0;
    const k = this.catalog.consts;
    const up = (lvl) => { let n = 0; for (let s = 1; s <= Math.min(5, +lvl || 0); s++) n += Math.ceil(base * (+k['cs' + s] || 0)); return n; };
    let v = base + up(car.eu) + up(car.hu) + up(car.au) + up(car.wr);
    for (const f of ['wh', 't', 'bk', 'wi', 'ho', 'hl', 'tl', 'li', 'nl', 'ha', 'ti']) {
      const id = String(car[f] || 0);
      if (id !== '0') v += +((this.catalog.carParts[id] || {}).p) || 0;
    }
    return v;
  }

  // prize races per day (anti-farming): true while under the limit, and counts this one
  raceQuota(kind, max) {
    const day = Math.floor(Date.now() / 86400000), q = this.state.raceQuota || (this.state.raceQuota = {});
    if (q.day !== day) { for (const k of Object.keys(q)) delete q[k]; q.day = day; }
    if ((q[kind] || 0) >= max) return false;
    q[kind] = (q[kind] || 0) + 1;
    return true;
  }

  // the tutorial job's pay (catalog worker task 2), once per player; null when already paid or not in a tutorial
  payTutorialTask() {
    const u = this.state.user;
    if (u.tutorialTaskPaid || this.tutorialStep() >= TUTORIAL_DONE && u.tutorialStep === undefined) return null;
    const t = this.catalog.tasks[TUTORIAL_TASK_ID] || {};
    const me = parseInt(t.me, 10) || 0, xe = parseInt(t.xe, 10) || 0, fp = parseInt(t.fp, 10) || 0;
    u.tutorialTaskPaid = true;
    u.coins = (+u.coins || 0) + me;
    u.xp = (+u.xp || 0) + xe;
    return { me, xe, fp };
  }

  // beginner tutorial step for the login reply (tts): 0..5 while it runs, 6 = done (also for saves without the field)
  tutorialStep() {
    const s = parseInt(this.state.user.tutorialStep, 10);
    return Number.isFinite(s) ? Math.max(0, Math.min(TUTORIAL_DONE, s)) : TUTORIAL_DONE;
  }

  // daily login reward: dr = show the popup (not claimed today), dlr = last claim (ms), cfd = days in a row
  dailyAttrs() {
    const u = this.state.user, today = Math.floor(Date.now() / 86400000), last = +u.dailyLastDay || 0;
    const streak = last === today ? (+u.dailyStreak || 1) : last === today - 1 ? (+u.dailyStreak || 0) + 1 : 1;
    return `dr="${last < today ? 1 : 0}" dlr="${last ? last * 86400000 : 0}" cfd="${streak}"`;
  }

  syncAvatarLegacy() {
    const u = this.state.user, a = u.avatar;
    u.head = a.hd; u.eyes = a.e; u.top = a.t; u.bottom = a.b; u.nose = a.n; u.hair = a.h;
  }

  /** Random car from a mystery box pool (only cars the catalog knows), avoiding `not` if possible. */
  pickMysteryCar(box, not) {
    const pool = box.cids.filter(id => (this.catalog.cars || {})[id]);
    const choices = pool.length > 1 ? pool.filter(id => id !== String(not)) : pool;
    return choices[Math.floor(Math.random() * choices.length)] || box.cids[0] || '0';
  }

  nextId(list, key) {
    return String(Math.max(Date.now() % 100000000, ...list.map(x => Number(x[key]) + 1 || 0)));
  }

  saveState() {
    store.saveState(this.userId, this.state);
  }

  getBootConfig() {
    return {
      ok: true,
      flashvars: {
        bic: "1",
        bUrl: "/api/game/",
        cUrl: "/cdn/",
        cBack: "/api/game/",
        loc: "en_US",
        region: "US",
        cRegion: "US",
        platform: "FacebookGraphAPI",
        network: "Facebook",
        dtv: "6",
        fb_sig_user: this.state.user.id,
        fb_sig_session_key: "local_offline_key_active",
        sid: "0"
      },
      user: {
        id: this.state.user.id,
        name: this.state.user.name
      },
      links: {
        support: "/soporte",
        credits: "/donar",
        ticket: "/soporte",
        summary: "/api/support/summary"
      },
      serverTime: Math.floor(Date.now() / 1000)
    };
  }

  generateLoginXml() {
    const now = Math.floor(Date.now() / 1000);
    const u = this.state.user;

    // Generate cars XML
    const carsXml = this.state.cars.map(c => {
      const attrs = Object.entries(c)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<c ${attrs}/>`;
    }).join('');

    // Generate items XML
    const itemsXml = this.state.items.map(i => {
      const attrs = Object.entries(i)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<i ${attrs}/>`;
    }).join('');

    // Generate floor XML
    const floorsXml = this.state.floors.map(f => {
      return `<f i="${f.i}">${f.tiles}</f>`;
    }).join('');

    // Generate worker tasks XML
    const workersXml = this.state.workers.map(w => {
      const attrs = Object.entries(w)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<wt ${attrs}/>`;
    }).join('');

    // Generate adventures/events XML
    const advXml = this.activeEvents().map(ev => {
      const atcsXml = this.advChestsXml(ev);
      const ilsXml = (ev.ils || []).map(id => `<il id="${id}"/>`).join('');
      return `<adv id="${ev.id}"><ua sd="${ev.sd}" ed="${ev.ed}" e="${ev.e}" c="${ev.c}" n="${ev.n}" nc="${ev.nc}" s="${ev.s}" ucid="${ev.ucid}" r="${ev.r || 0}" acom="${ev.acom}">${atcsXml}<ils>${ilsXml}</ils></ua></adv>`;
    }).join('');

    // Generate missions XML
    const missionsXml = this.state.missions.map(m => `<dm id="${m.id}"/>`).join('');
    const umdosXml = this.state.userMissions.map(m => `<umdo ${xmlAttrs(m)}/>`).join('');
    const umsdosXml = this.state.userMissionSteps.map(x => `<umsdo msid="${x.msid}" tc="${x.tc}"><sp>${x.sp || ''}</sp></umsdo>`).join('');
    // Hired workers: <ws><w id dh ah at ab><u .../></w> (names come from the friends list)
    const wsXml = this.state.hiredWorkers.map(w => `<w id="${w.id}" dh="${w.dh}" ah="${w.ah}" at="${w.at}" ab="${w.ab}"><u id="${w.id}" la="1"/></w>`).join('');

    // Completed car collections: CreateSelfUserProcess reads every <ccl id/> and calls
    // collectionComplete(), so a claimed collection is not re-claimed on the next login.
    const cclsXml = Object.keys(this.state.claimedCollections || {}).map(id => `<ccl id="${id}"/>`).join('');

    // Build the master response XML
    const xml = `<x es="1" tk="local_token_${u.id}_${now}" d="${now}" t="${now}" cs="0" ltl="0" nu="0" gid="0" lwnid="1" tts="${this.tutorialStep()}" ttv="${TUTORIAL_VERSION}" tti="${parseInt(u.tutorialInfo, 10) || 0}" dlft="0" dpz="0" ${this.dailyAttrs()} sc="506" rhr="100" rhucid="" rhf="0">` +
      `<sus/><cwls/><ccls>${cclsXml}</ccls><cns/><rips/><mbts>${(this.state.mysteryBoxes || []).map(b => `<mbt mid="${b.level}" uid="${b.uiid}" cid="${b.cid}" ss="${b.ss || 0}"/>`).join('')}</mbts>` +
      `<advs>${advXml}</advs>` +
      `<upsrps/><ces/>` +
      `<u id="${u.id}" m="${u.coins}" c="${u.credits}" x="${u.xp}" gv="${u.garage_value}" lvl="${u.level}" la="${u.landID || 1}" ${this.avatarAttrs()} rw="0" rl="0" cw="0" rh="0" fc="0" rhw="0" rhl="0" myip="127.0.0.1" i3="${u.id}" ebe="5" ed="${now}"/>` +
      `<as>${(this.state.avatarItems || []).filter(a => +a.q > 0).map(a => `<a id="${a.id}" q="${a.q}"/>`).join('')}</as>` +
      `<is>${itemsXml}</is>` +
      `<fs>${floorsXml}</fs>` +
      `<svs>${Object.entries(this.state.saveStates || {}).map(([k, v]) => `<sv k="${xmlEsc(k)}" v="${xmlEsc(v)}"/>`).join('')}</svs>` +
      `<cs>${carsXml}</cs>` +
      `<wts>${workersXml}</wts>` +
      `<tms/><ws>${wsXml}</ws><cps>${(this.state.carParts || []).filter(x => +x.q > 0).map(x => `<cp id="${x.id}" q="${x.q}"/>`).join('')}</cps><ms/><dts/><nhras/><nrps/><its/><irps/><ihs/>` +
      `<ress><pts><pt id="0"/></pts><cs l="1"><res/><ucr/><cr/><mm/><mrm/></cs></ress>` +
      `<cbs/><cbps/><fcbss/><npc cid="21" s="145" nr="10" p="0" cc="73" nc="0"/>` +
      `<lbs><lb w="752" t="CumulativeRaceScore" rt="Car" rd="" s="0"><p r="1" amt="1500" t="c" fid="1500"/><p r="2" amt="4000" t="c" fid="4000"/><p r="3" amt="9000" t="p" fid="3"/><p r="4" amt="18000" t="mb" fid="1"/></lb><lb w="753" t="MostRacesWon" rt="Car" rd="" s="0"><p r="1" amt="3" t="c" fid="1500"/><p r="2" amt="8" t="c" fid="4000"/><p r="3" amt="15" t="p" fid="3"/><p r="4" amt="30" t="mb" fid="1"/></lb><lb w="754" t="MostPerfectShifts" rt="Car" rd="" s="0"><p r="1" amt="3" t="c" fid="1500"/><p r="2" amt="10" t="c" fid="4000"/><p r="3" amt="25" t="p" fid="3"/><p r="4" amt="50" t="mb" fid="1"/></lb></lbs>` +
      `<ulbs/><umdos>${umdosXml}</umdos><umsdos>${umsdosXml}</umsdos>` +
      `<dms>${missionsXml}</dms>` +
      `<dock/><rmdrs/><cups/><wps/></x>`;

    return xml;
  }

  /**
   * SaveEditGarageDataRequest: p = [<ct> delta, currentFloor].
   *   <ie><i uid id ii x y r/>  moved / installed / stored owned items (ii = floor, 0 = storage)
   *   <ib><i uid=-n id ii x y r ic/>  bought this session (temporary negative uids)
   *   <is><i uid id/>  sold (round(p × consts@rp) coins)
   *   <ce><c id ii x y r/>  moved / stored cars
   * Floor tiles (catalog ic 6) are painted into <fs> at (x, y) of the current floor.
   * Response: <x es="1" gv xpe><bi><i oid nid/>…</bi></x>.
   */
  saveEditGarage(ctXml, floor) {
    const u = this.state.user;
    const cat = this.catalog;
    const block = (tag) => (ctXml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) || [])[1] || '';
    const rows = (tag, el) => [...block(tag).matchAll(new RegExp(`<${el}\\s[^>]*>`, 'g'))].map(m => attrsOf(m[0]));
    const isTile = (id) => (cat.items[String(id)] || {}).ic === '6';
    const paintTile = (id, x, y, f) => {
      let fl = this.state.floors.find(q => String(q.i) === String(f));
      if (!fl) { fl = { i: String(f), tiles: '' }; this.state.floors.push(fl); }
      const grid = fl.tiles.split('|').map(r => r.split(','));
      while (grid.length <= y) grid.push([]);
      while (grid[y].length <= x) grid[y].push('0');
      grid[y][x] = String(id);
      fl.tiles = grid.map(r => r.join(',')).join('|');
    };
    let gvDelta = 0, xpe = 0;
    const bi = [];

    for (const r of rows('ie', 'i')) {
      const it = this.state.items.find(q => String(q.uid) === String(r.uid));
      if (isTile(r.id) && Number(r.ii) > 0) {
        paintTile(r.id, Number(r.x), Number(r.y), r.ii);
        if (it) this.state.items = this.state.items.filter(q => q !== it); // a stored tile is used up
        continue;
      }
      if (!it) return `<x es="0" em="285"/>`; // ItemNotFound
      Object.assign(it, { ii: String(r.ii), x: String(r.x), y: String(r.y), r: String(r.r) });
    }

    for (const r of rows('ib', 'i')) {
      const item = cat.items[String(r.id)];
      if (!item) return `<x es="0" em="292"/>`; // WrongItem
      const credit = item.cc === '1' && item.cm !== '1';
      const price = Number(credit ? item.cp : item.p) || 0;
      // the client already deducted the price locally; keep the server copy in step
      if (credit) u.credits = Math.max(0, u.credits - price); else u.coins = Math.max(0, u.coins - price);
      gvDelta += Number(item.p) || 0;
      xpe += Number(item.xp) || 0;
      if (item.ic === '6') { paintTile(r.id, Number(r.x), Number(r.y), floor); continue; }
      const nid = this.nextId(this.state.items, 'uid');
      this.state.items.push({ uid: nid, id: String(r.id), x: String(r.x), y: String(r.y), r: String(r.r || 0), ii: String(Number(r.ii) || 0), cd: String(nowSec()), ic: String(r.ic || 0) });
      bi.push(`<i oid="${r.uid}" nid="${nid}"/>`);
    }

    for (const r of rows('is', 'i')) {
      const it = this.state.items.find(q => String(q.uid) === String(r.uid));
      if (!it) continue;
      if (this.state.workers.some(w => String(w.fid) === String(it.uid))) return `<x es="0" em="302"/>`; // HasTask
      const price = Number((cat.items[it.id] || {}).p) || 0;
      u.coins += Math.round(price * (Number(cat.consts.rp) || 0.1));
      gvDelta -= price;
      this.state.items = this.state.items.filter(q => q !== it);
    }

    for (const r of rows('ce', 'c')) {
      const car = this.state.cars.find(c => String(c.id) === String(r.id));
      if (!car) return `<x es="0" em="303"/>`; // CarNotFound
      if (String(r.ii) === '0' && this.state.workers.some(w => String(w.fid) === String(car.id))) return `<x es="0" em="302"/>`;
      Object.assign(car, { ii: String(r.ii), x: String(r.x), y: String(r.y), r: String(r.r) });
    }

    u.garage_value = Math.max(0, (Number(u.garage_value) || 0) + gvDelta);
    this.addRewards({ xp: xpe });
    this.saveState();
    return `<x es="1" gv="${u.garage_value}" xpe="${xpe}">${bi.length ? `<bi>${bi.join('')}</bi>` : ''}</x>`;
  }

  handleGameCall(body) {
    let payload = {};
    if (typeof body === 'string') {
      try { payload = JSON.parse(body); } catch (e) {}
    } else if (Buffer.isBuffer(body)) {
      try { payload = JSON.parse(body.toString('utf8')); } catch (e) {}
    } else if (body && typeof body === 'object') {
      payload = body;
    }

    const sent = String(payload.a || '').toLowerCase();
    const params = Array.isArray(payload.p) ? payload.p : [];
    const action = this.advAction(sent, params);
    console.log(`[CarTown Local RPC] Action: "${sent}"${action !== sent ? ` (${action})` : ''}, Params:`, params.slice(0, 3));

    const u = this.state.user;

    // friend races (server/races.js); a new challenge checks the wkwk.fun friends list, so it may answer later
    if (races.handles(action)) return races.handle(this, action, params);

    switch (action) {
      case 'login': {
        return this.generateLoginXml();
      }

      case 'carcollectionreward': {
        // CarCollectionRewardRequest p = [collectionID]. The client reads (all required):
        //   me / xpe  -> UPDATE_MONEY / UPDATE_XP (additive)
        //   pid / upid -> the collection plaque, added to inventory via addUserItem
        //                 (a missing pid made lookupItem() return null and crash the client)
        //   fid / ufid / rwt -> optional bonus Item or Car (CarCollection rt / rid)
        const colId = String(params[0] ?? '');
        const col = (this.catalog.collections || {})[colId];
        if (!col || !this.catalog.items[String(col.pid)]) return `<x es="0" em="292"/>`;
        const claimed = this.state.claimedCollections;
        const prev = claimed[colId] && this.state.items.find(i => String(i.uid) === String(claimed[colId]));
        if (prev) {
          // already rewarded: hand back the same plaque, pay nothing again
          return `<x es="1" me="0" xpe="0" pid="${col.pid}" upid="${prev.uid}" fid="0"/>`;
        }
        const me = Number(col.me) || 0;
        const xpe = Number(col.xpe) || 0;
        const upid = this.nextId(this.state.items, 'uid');
        this.state.items.push({ uid: upid, id: String(col.pid), x: '0', y: '0', r: '0', ii: '0', cd: String(nowSec()), ic: '0' }); // ic = item COLOUR id (<ics>), not the catalog category
        claimed[colId] = upid;
        let bonus = ' fid="0"';
        const rid = String(col.rid || '0');
        if (rid !== '0' && col.rt === 'Item' && this.catalog.items[rid]) {
          const ufid = this.nextId(this.state.items, 'uid');
          this.state.items.push({ uid: ufid, id: rid, x: '0', y: '0', r: '0', ii: '0', cd: String(nowSec()), ic: '0' }); // ic = item COLOUR id (<ics>), not the catalog category
          bonus = ` fid="${rid}" ufid="${ufid}" rwt="Item"`;
        } else if (rid !== '0' && col.rt === 'Car' && (this.catalog.cars || {})[rid]) {
          const car = this.catalog.cars[rid];
          const colors = (this.catalog.carColors || {})[rid] || [];
          const ufid = this.nextId(this.state.cars, 'id');
          this.state.cars.push({
            id: ufid, uid: u.id, cid: rid, x: '0', y: '0', r: '0', ii: '0',
            pc: String((colors[0] || { color: 0xffffff }).color), lp: 'CT' + String(ufid).padStart(4, '0').slice(-4),
            wh: car.dwh || '0', t: car.dt || '0', w: car.dw || '0', bk: car.dbk || '0', ho: car.dho || '0',
            hl: car.dhl || '0', tl: car.dtl || '0', ha: car.dha || '0', g: car.dg || '0',
            dp: String(nowSec()), rh: '1',
          });
          bonus = ` fid="${rid}" ufid="${ufid}" rwt="Car"`;
        }
        this.addRewards({ money: me, xp: xpe });
        this.saveState();
        return `<x es="1" me="${me}" xpe="${xpe}" pid="${col.pid}" upid="${upid}"${bonus}/>`;
      }

      case 'mybalance': {
        return `<x es="1" m="${u.coins}" c="${u.credits}" fbc="0"/>`;
      }

      case 'claimgaragereward': {
        // ClaimGVRewardRequest: the client asks whenever garage value passes its session high,
        // which includes the first value set after every login. Only a real tier-up pays:
        // <lvls><lvl xp c/> per tier gained (summed into GarageValueEvent.TIER_LEVEL_UP).
        // es="0" makes the client do nothing (no popup), as the original server did.
        const tier = this.gvTierFor(u.garage_value);
        const claimedTier = Number(u.gvTierClaimed) || 1;
        if (tier <= claimedTier) return `<x es="0"/>`;
        const gained = (this.catalog.gvTiers || []).filter(t => t.l > claimedTier && t.l <= tier);
        const money = gained.reduce((n, t) => n + t.c, 0);
        const xp = gained.reduce((n, t) => n + t.xp, 0);
        u.gvTierClaimed = tier;
        this.addRewards({ money, xp });
        this.saveState();
        return `<x es="1" m="${u.coins}"><lvls>${gained.map(t => `<lvl xp="${t.xp}" c="${t.c}"/>`).join('')}</lvls></x>`;
      }

      case 'saveeditgaragedata':
      case 'savegarage': {
        // params[0] contains XML snippet of modified items or floor
        const xmlData = params[0] || '';
        if (xmlData.includes('<i ')) {
          // Parse and update items
          const itemMatches = xmlData.match(/<i\s+[^>]+>/g) || [];
          if (itemMatches.length > 0) {
            const updatedItems = itemMatches.map(str => {
              const obj = {};
              str.replace(/([a-zA-Z0-9_]+)="([^"]*)"/g, (m, k, v) => { obj[k] = v; });
              return obj;
            });
            this.state.items = updatedItems;
          }
        }
        if (xmlData.includes('<f ')) {
          const fMatch = xmlData.match(/<f\s+i="1">([\s\S]*?)<\/f>/);
          if (fMatch) {
            this.state.floors[0].tiles = fMatch[1];
          }
        }
        this.saveState();
        return `<x es="1"/>`;
      }

      // --- mystery boxes (BuyMysteryBoxGarageItemRequest & co.). Action names are not in the
      // bundle in plain text, so the likely spellings are all accepted.
      case 'buymysterybox':
      case 'buymysteryboxgarageitem': {
        // p = [packageLevel, x, y, 0, floor]. The store sells boxes for credits (it shows only
        // the credit price) and the client deducts them itself; keep the server copy in step.
        const [level, x, y, , floor] = params.map(v => String(v ?? ''));
        const box = (this.catalog.mysteryBoxes || {})[level];
        if (!box) return `<x es="0" em="303"/>`;
        const item = this.catalog.items[box.itid] || {};
        const creditPrice = Number(item.cp) || box.cp;
        if (u.credits < creditPrice) return `<x es="0" em="53"/>`;
        u.credits -= creditPrice;
        const cid = this.pickMysteryCar(box);
        const uiid = this.nextId(this.state.items, 'uid');
        this.state.items.push({ uid: uiid, id: String(box.itid), x: x || '0', y: y || '0', r: '0', ii: String(Number(floor) || 0), cd: String(nowSec()), ic: '0' });
        this.state.mysteryBoxes.push({ uiid, level: String(level), cid, ss: 0 });
        this.saveState();
        return `<x es="1" gv="${u.garage_value}" uiid="${uiid}" cid="${cid}"/>`;
      }

      case 'buymysteryboxrespin':
      case 'respinmysterybox':
      case 'mysteryboxrespin': {
        const b = (this.state.mysteryBoxes || []).find(q => String(q.uiid) === String(params[0]));
        const box = b && (this.catalog.mysteryBoxes || {})[b.level];
        if (!box) return `<x es="0" em="303"/>`;
        if (u.credits < box.rsp) return `<x es="0" em="53"/>`;
        u.credits -= box.rsp;
        b.cid = this.pickMysteryCar(box, b.cid);
        b.ss = 2;
        this.saveState();
        return `<x es="1" cid="${b.cid}"/>`;
      }

      case 'setspinstatemysterybox':
      case 'updatemysteryboxspinstate':
      case 'updatespinstate':
      case 'mysteryboxspinstate': {
        const b = (this.state.mysteryBoxes || []).find(q => String(q.uiid) === String(params[0]));
        if (b) { b.ss = Number(params[1]) || b.ss; this.saveState(); }
        return `<x es="1"/>`;
      }

      case 'claimmysterybox':
      case 'mysteryboxclaimcar':
      case 'claimmysteryboxcar': {
        // the box item becomes the car, parked where the box stood
        const b = (this.state.mysteryBoxes || []).find(q => String(q.uiid) === String(params[0]));
        if (!b) return `<x es="0" em="303"/>`;
        const car = (this.catalog.cars || {})[b.cid];
        if (!car) return `<x es="0" em="303"/>`;
        const it = this.state.items.find(q => String(q.uid) === String(b.uiid)) || {};
        const colors = (this.catalog.carColors || {})[b.cid] || [];
        const color = (colors.slice().sort((p, q) => p.id - q.id)[0] || { color: 0xffffff }).color;
        const ucid = this.nextId(this.state.cars, 'id');
        const lp = 'CT' + String(ucid).padStart(4, '0').slice(-4);
        this.state.cars.push({
          id: ucid, uid: u.id, cid: String(b.cid), x: it.x || '0', y: it.y || '0', r: it.r || '0',
          ii: it.ii || '0', pc: String(color), lp,
          wh: car.dwh || '0', t: car.dt || '0', w: car.dw || '0', bk: car.dbk || '0', ho: car.dho || '0',
          hl: car.dhl || '0', tl: car.dtl || '0', ha: car.dha || '0', g: car.dg || '0',
          dp: String(nowSec()), rh: '1',
        });
        this.state.items = this.state.items.filter(q => String(q.uid) !== String(b.uiid));
        this.state.mysteryBoxes = this.state.mysteryBoxes.filter(q => q !== b);
        u.garage_value = (Number(u.garage_value) || 0) + (Number(car.p) || 0);
        const xpe = Number(car.xp) || 0;
        this.addRewards({ xp: xpe });
        this.saveState();
        return `<x es="1" cid="${b.cid}" ucid="${ucid}" lp="${lp}" pc="${color}" xpe="${xpe}" gv="${u.garage_value}"/>`;
      }

      case 'buycar': {
        // BuyCarRequest p = [carID, x, y, rotation, carColorID, isMoney, floor, isTutorial]
        const [carID, x, y, rot, colorID, isMoney, floor] = params.map(v => String(v ?? ''));
        const car = (this.catalog.cars || {})[carID];
        if (!car) return `<x es="0" em="303"/>`;
        const money = isMoney === '1';
        const price = Number(money ? car.p : car.cp) || 0;
        if (money ? u.coins < price : u.credits < price) return `<x es="0" em="${money ? 52 : 53}"/>`;
        if (money) u.coins -= price; else u.credits -= price;
        const colors = (this.catalog.carColors || {})[carID] || [];
        const color = (colors.find(c => c.id === colorID) || colors.slice().sort((a, b) => a.id - b.id)[0] || { color: 0xffffff }).color;
        const ucid = this.nextId(this.state.cars, 'id');
        const placed = Number(floor) > 0;
        const lp = 'CT' + String(ucid).padStart(4, '0').slice(-4);
        this.state.cars.push({
          id: ucid, uid: u.id, cid: carID, x: placed ? x : '0', y: placed ? y : '0', r: rot || '0',
          ii: placed ? floor : '0', pc: String(color), lp,
          wh: car.dwh || '0', t: car.dt || '0', w: car.dw || '0', bk: car.dbk || '0', ho: car.dho || '0',
          hl: car.dhl || '0', tl: car.dtl || '0', ha: car.dha || '0', g: car.dg || '0',
          dp: String(nowSec()), rh: '1',
        });
        u.garage_value = (Number(u.garage_value) || 0) + (Number(car.p) || 0);
        const xpe = Number(car.xp) || 0;
        this.addRewards({ xp: xpe });
        this.saveState();
        // UPDATE_MONEY.amount = me is additive; the client already deducted the price
        return `<x es="1" gv="${u.garage_value}" ucid="${ucid}" lp="${lp}" me="0" xpe="${xpe}"/>`;
      }

      // SellCarRequest: userCarID. The client adds ceil(car value x rp) itself (SellCarRequest.onResponse).
      case 'sellcar': {
        const carId = String(params[0] || '');
        const car = this.state.cars.find(c => c.id === carId);
        if (!car) return `<x es="0" em="303"/>`;
        if (this.state.workers.some(w => String(w.fid) === carId)) return `<x es="0" em="302"/>`;
        const value = this.carValue(car);
        u.coins += Math.ceil(value * (+this.catalog.consts.rp || 0.1));
        u.garage_value = Math.max(0, (Number(u.garage_value) || 0) - value);
        this.state.cars = this.state.cars.filter(c => c !== car);
        this.saveState();
        return `<x es="1"/>`;
      }

      // PaintCarRequest: userCarID, colour hex (RRGGBB), 1 = coins / 0 = credits. Priced as the Paint part.
      case 'paintcar': {
        const car = this.state.cars.find(c => c.id === String(params[0] || ''));
        if (!car) return `<x es="0" em="303"/>`;
        const def = this.catalog.carParts[PAINT_PART_ID] || { p: '500', cp: '5', xp: '8' };
        const credits = String(params[2]) === '0';
        const cost = credits ? +def.cp || 0 : +def.p || 0;
        if (credits ? u.credits < cost : u.coins < cost) return `<x es="0" em="${credits ? 53 : 52}"/>`;
        if (credits) u.credits -= cost; else u.coins -= cost;
        // the client sends RRGGBB hex; the login (UserCar.Map) reads pc as a decimal number
        const hex = String(params[1] || 'FFFFFF').replace(/^#|^0x/i, '');
        car.pc = String(/^[0-9a-f]{1,6}$/i.test(hex) ? parseInt(hex, 16) : 16777215);
        const xpe = +def.xp || 0;
        this.addRewards({ xp: xpe });
        this.saveState();
        return `<x es="1" xpe="${xpe}"/>`;
      }

      // BuyCarPartRequest: userCarID, carPartID, 1 = coins / 0 = credits (Edit Car shop)
      case 'buycarpart': {
        const car = this.state.cars.find(c => c.id === String(params[0] || ''));
        const def = this.catalog.carParts[String(params[1])];
        if (!car) return `<x es="0" em="303"/>`;
        if (!def || !CAR_PART_FIELDS[+def.cpid]) return `<x es="0"/>`;
        const credits = String(params[2]) === '0';
        const cost = credits ? +def.cp || 0 : +def.p || 0;
        if (credits ? u.credits < cost : u.coins < cost) return `<x es="0" em="${credits ? 53 : 52}"/>`;
        if (credits) u.credits -= cost; else u.coins -= cost;
        this.partInstall(car, def.id);
        u.garage_value = (Number(u.garage_value) || 0) + (+def.p || 0);
        const xpe = +def.xp || 0;
        this.addRewards({ xp: xpe });
        this.saveState();
        return `<x es="1" xpe="${xpe}" gv="${u.garage_value}"/>`;
      }
      // InstallCarPartRequest: userCarID, carPartID (from the parts box)
      case 'installcarpart': {
        // from the parts box only: the part must be there (bought earlier)
        if (!(this.state.carParts || []).some(x => x.id === String(params[1]) && +x.q > 0)) return `<x es="0"/>`;
        const car = this.state.cars.find(c => c.id === String(params[0] || ''));
        if (!car || !this.partInstall(car, params[1])) return `<x es="0"/>`;
        this.saveState();
        return `<x es="1"/>`;
      }
      // UninstallCarPartRequest: userCarID, carPartID (only neon and tint come off; neon goes to the box)
      case 'uninstallcarpart': {
        const car = this.state.cars.find(c => c.id === String(params[0] || ''));
        const def = this.catalog.carParts[String(params[1])];
        if (!car || !def) return `<x es="0"/>`;
        if (+def.cpid === 10) { this.partStore(car.nl, +1); car.nl = '0'; }
        else if (+def.cpid === 12) car.ti = '0';
        this.saveState();
        return `<x es="1"/>`;
      }
      // SellCarPartRequest: carPartID from the parts box; the client adds price x rp
      case 'sellcarpart': {
        const id = String(params[0] || ''), def = this.catalog.carParts[id];
        if (!def || !this.state.carParts.some(x => x.id === id && +x.q > 0)) return `<x es="0"/>`;
        this.partStore(id, -1);
        u.coins += Math.round((+def.p || 0) * (+this.catalog.consts.rp || 0.1));
        this.saveState();
        return `<x es="1"/>`;
      }

      // EditAvatar shop (BuyAvatarRequest: userID, avatarID, settings, 1 = coins / 0 = credits). The client then
      // installs it (AvatarItemBuyCompleteCommand -> ITEM_INSTALLED), so the server buys and installs in one go.
      case 'buyavatar': {
        const def = this.catalog.avatars[String(params[1])];
        if (!def) return `<x es="0"/>`;
        const credits = String(params[3]) === '0';
        const cost = credits ? (+def.cp || 0) : (+def.p || 0);
        if (credits ? (u.credits || 0) < cost : (u.coins || 0) < cost) return `<x es="0"/>`;
        if (credits) u.credits -= cost; else u.coins -= cost;
        if (!this.avatarInstall(params[0], params[1], params[2], false)) return `<x es="0"/>`;
        this.saveState();
        return `<x es="1"/>`;
      }
      // InstallAvatarRequest: userID, avatarID, settings, fromStorage (free items and items from storage)
      case 'installavatar': {
        const fromStorage = params[3] === true || String(params[3]) === 'true' || String(params[3]) === '1';
        // only free items install directly; a paid one must come from storage (bought earlier)
        const adef = this.catalog.avatars[String(params[1])];
        const owned = (this.state.avatarItems || []).some(x => x.id === String(params[1]) && +x.q > 0);
        if (!adef || (fromStorage ? !owned : ((+adef.p || 0) > 0 || (+adef.cp || 0) > 0))) return `<x es="0"/>`;
        if (!this.avatarInstall(params[0], params[1], params[2], fromStorage)) return `<x es="0"/>`;
        this.saveState();
        return `<x es="1"/>`;
      }
      // UninstallAvatarRequest: userID, category, settings (hat off, facial hair off, ...)
      case 'uninstallavatar': {
        const cat = parseInt(params[1], 10), uid = params[0];
        if (!uid || String(uid) === String(u.id)) {
          const f = AVATAR_FIELDS[cat];
          if (!f) return `<x es="0"/>`;
          this.avatarStore(u.avatar[f[0]], +1);
          u.avatar[f[0]] = '0';
          if (f[1]) u.avatar[f[1]] = '0';
          this.syncAvatarLegacy();
        } else {
          const w = this.state.hiredWorkers.find(x => String(x.id) === String(uid)), key = WORKER_AVATAR_FIELDS[cat];
          if (!w || !key) return `<x es="0"/>`;
          this.avatarStore(w[key], +1);
          w[key] = '0';
        }
        this.saveState();
        return `<x es="1"/>`;
      }
      // SellAvatarRequest: avatarID; pays price x catalog rp (AvatarItemSellCompleteCommand)
      case 'sellavatar': {
        const id = String(params[0]), def = this.catalog.avatars[id];
        const it = (this.state.avatarItems || []).find(x => x.id === id);
        if (!def || !it) return `<x es="0"/>`;
        this.avatarStore(id, -1);
        u.coins += Math.round((+def.p || 0) * (+this.catalog.consts.rp || 0));
        this.saveState();
        return `<x es="1"/>`;
      }

      // ClaimDailyRewardRequest: once a day; the reward comes from the catalog table for the server's own streak
      case 'claimdailyreward': {
        const today = Math.floor(Date.now() / 86400000), last = +u.dailyLastDay || 0;
        if (last === today) return `<x es="0"/>`;
        const streak = last === today - 1 ? (+u.dailyStreak || 0) + 1 : 1;
        const table = this.catalog.dailyRewards || [];
        const r = table.find(x => +x.d === Math.min(streak, table.length)) || { t: 'Coins', id: '0', q: '100' };
        const q = +r.q || 0;
        let uid = '0';
        if (r.t === 'Coins') u.coins += q;
        else if (r.t === 'Point') u.credits += q;
        else if (r.t === 'XP') this.addRewards({ xp: q });
        else if (r.t === 'Item' && this.catalog.items[r.id]) {
          uid = this.nextId(this.state.items, 'uid');
          this.state.items.push({ uid, id: String(r.id), x: '0', y: '0', r: '0', ii: '0', cd: String(nowSec()), ic: '0' });
        } else if (r.t === 'Car' && (this.catalog.cars || {})[r.id]) {
          const car = this.catalog.cars[r.id];
          uid = this.nextId(this.state.cars, 'id');
          this.state.cars.push({ id: uid, uid: u.id, cid: String(r.id), x: '0', y: '0', r: '0', ii: '0', pc: '16777215',
            lp: 'CT' + String(uid).slice(-4), wh: car.dwh || '0', t: car.dt || '0', w: car.dw || '0', bk: car.dbk || '0',
            ho: car.dho || '0', hl: '0', tl: '0', ha: '0', g: car.dg || '0', dp: String(nowSec()), rh: '1' });
        }
        u.dailyLastDay = today; u.dailyStreak = streak;
        this.saveState();
        return `<x es="1" rt="${r.t}" amt="${q}" fid="${r.id}" uid="${uid}"/>`;
      }
      // ── Beginner tutorial (see TUTORIAL_VERSION) ──
      // SetTutorialSuggestionRequest [step] (the client calls it 'tutorialsuggestion'): progress; step 1 (first XP update) also reports the tutorial job's pay
      // (me / xpe), which the client adds to the HUD.
      case 'tutorialsuggestion':
      case 'settutorialsuggestion': {
        const prev = this.tutorialStep();
        const step = Math.max(0, Math.min(TUTORIAL_DONE, parseInt(params[0], 10) || 0));
        if (prev >= TUTORIAL_DONE) return `<x es="1"/>`;          // finished tutorials never restart
        if (step > prev) u.tutorialStep = step;
        const pay = step === 1 ? this.payTutorialTask() : null;
        this.saveState();
        return pay ? `<x es="1" me="${pay.me}" xpe="${pay.xe}" vs="0" fp="${pay.fp}"/>` : `<x es="1"/>`;
      }
      // SetTutorialInfoRequest [info]: tutorial flags the client keeps (tti at login)
      case 'tutorialinfo':
      case 'settutorialinfo': {
        u.tutorialInfo = parseInt(params[0], 10) || 0;
        this.saveState();
        return `<x es="1"/>`;
      }
      // WorkerTaskCollectTutorialRequest [workerUserID, workerTaskID, foreignID]: collecting the tutorial job
      case 'workertaskcollecttutorial': {
        const pay = this.payTutorialTask() || { me: 0, xe: 0, fp: 0 };
        this.saveState();
        return `<x es="1" me="${pay.me}" xpe="${pay.xe}" vs="0" fp="${pay.fp}"/>`;
      }
      // SaveUserStateRequest: key, value ("" deletes): tutorial and popup flags
      case 'saveuserstate':
      case 'saveuserstates': {
        const k = String(params[0] || ''), v = String(params[1] ?? '');
        if (!k) return `<x es="0"/>`;
        if (v === '') delete this.state.saveStates[k]; else this.state.saveStates[k] = v;
        this.saveState();
        return `<x es="1"/>`;
      }
      // FireRequest: worker user id; the worker's uniform goes back to avatar storage (FireRequest.onResponse)
      case 'fire': {
        const w = this.state.hiredWorkers.find(x => String(x.id) === String(params[0]));
        if (!w) return `<x es="0"/>`;
        for (const k of ['ah', 'at', 'ab']) if (w[k] && w[k] !== '0') this.avatarStore(w[k], +1);
        this.state.hiredWorkers = this.state.hiredWorkers.filter(x => x !== w);
        this.saveState();
        return `<x es="1"/>`;
      }
      // ItemCollectRequest: userItemID, itemID. Pays the item task money once its minutes have passed (cd = last collect)
      case 'itemcollect': {
        const it = this.state.items.find(x => String(x.uid) === String(params[0]));
        const task = this.catalog.itemTasks[String(params[1])];
        if (!it || !task) return `<x es="0"/>`;
        if (nowSec() - (+it.cd || 0) < (+task.mc || 0) * 60 - 5) return `<x es="0"/>`;
        const me = +task.me || 0;
        u.coins += me;
        it.cd = String(nowSec());
        this.saveState();
        return `<x es="1" me="${me}" xpe="0"/>`;
      }

      // UpgradeCarRequest: carID, userCarID, type (1 engine 2 handling 3 aero 4 weight), stage 1..5.
      // Price = UserCar.getUpgradePrice: ceil(car price x catalog cs<stage>), paid in coins.
      case 'upgradecar': {
        const car = this.state.cars.find(c => c.id === String(params[1] || ''));
        const field = { 1: 'eu', 2: 'hu', 3: 'au', 4: 'wr' }[+params[2]];
        const stage = Math.max(0, Math.min(5, parseInt(params[3], 10) || 0));
        if (!car || !field || !stage) return `<x es="0"/>`;
        if ((+car[field] || 0) + 1 !== stage) return `<x es="0"/>`;     // one stage at a time
        const base = +((this.catalog.cars || {})[car.cid] || {}).p || 0;
        const price = Math.ceil(base * (+this.catalog.consts['cs' + stage] || 0));
        if (u.coins < price) return `<x es="0" em="52"/>`;
        u.coins -= price;
        car[field] = String(stage);
        u.garage_value = (Number(u.garage_value) || 0) + price;
        this.saveState();
        return `<x es="1" xpe="0" gv="${u.garage_value}"/>`;
      }
      // Test drive (TryTrialCarRequest: carID, trial level): a trial car in storage, it="1" + ds (start)
      case 'trytrialcar': {
        const cid = String(params[0] || ''), car = (this.catalog.cars || {})[cid];
        if (!car) return `<x es="0" em="303"/>`;
        const ucid = this.nextId(this.state.cars, 'id'), lp = 'CT' + String(ucid).slice(-4), ds = String(nowSec());
        this.state.cars.push({ id: ucid, uid: u.id, cid, x: '0', y: '0', r: '0', ii: '0', pc: '16777215', lp,
          wh: car.dwh || '0', t: car.dt || '0', w: car.dw || '0', bk: car.dbk || '0', ho: car.dho || '0', hl: '0', tl: '0',
          ha: '0', g: car.dg || '0', dp: ds, rh: '1', it: '1', ds, nw: '0' });
        this.saveState();
        return `<x es="1" ucid="${ucid}" lp="${lp}" ds="${ds}"/>`;
      }
      case 'removetrialcar': {
        const car = this.state.cars.find(c => c.id === String(params[0] || '') && c.it === '1');
        if (car) this.state.cars = this.state.cars.filter(c => c !== car);
        this.saveState();
        return `<x es="1" gv="${u.garage_value}"/>`;
      }
      // BuyTrialCarRequest: userCarID; paid with the car's credit price (the client deducts the same)
      case 'buytrialcar': {
        const car = this.state.cars.find(c => c.id === String(params[0] || '') && c.it === '1');
        if (!car) return `<x es="0" em="303"/>`;
        const cp = +((this.catalog.cars || {})[car.cid] || {}).cp || 0;
        if (u.credits < cp) return `<x es="0" em="53"/>`;
        u.credits -= cp;
        delete car.it; delete car.ds; delete car.nw;
        u.garage_value = (Number(u.garage_value) || 0) + (+((this.catalog.cars || {})[car.cid] || {}).p || 0);
        this.saveState();
        return `<x es="1" me="0"/>`;
      }
      // Street race against Rusty (RaceEndNPCChallengeRequest: userCarID, my score, ...). The login <npc s> is his
      // performance; like the town races he scores 1.4-2.1x it. Same prizes as a town race.
      case 'racenpc':
      case 'raceendnpcchallenge': {
        const my = Number(params[1]) || 0;
        const ns = Math.round(145 * (1.4 + Math.random() * 0.7));
        if (!this.raceQuota('npc', 10)) return `<x es="1" ns="${ns}" me="0" xpe="0"/>`;   // Rusty: nr="10" races a day
        const win = my > ns;
        const me = win ? 150 : 0, xpe = win ? 12 : 3;
        u.coins += me;
        this.addRewards({ xp: xpe });
        this.saveState();
        return `<x es="1" ns="${ns}" me="${me}" xpe="${xpe}"/>`;
      }

      // Edit Car > Suspension (CarHeightChangeRequest: userCarID, rideHeight 0 low / 1 normal / 2 high, 1 = coins).
      // Price from the catalog consts: crp="100" coins (crcp="1" credit).
      case 'changecarheight': {
        const carId = String(params[0] || '');
        const rh = Math.max(0, Math.min(2, parseInt(params[1], 10) || 0));
        const car = this.state.cars.find(c => c.id === carId);
        if (!car) return `<x es="0"/>`;
        if (String(car.rh) !== String(rh)) {
          if (String(params[2]) === '0') u.credits = Math.max(0, (u.credits || 0) - 1);
          else u.coins = Math.max(0, (u.coins || 0) - 100);
          car.rh = String(rh);
          this.saveState();
        }
        return `<x es="1" xpe="0"/>`;
      }

      case 'workertaskassign': {
        const bayFid = String(params[0] || '40957');
        const taskId = String(params[1] || '4');
        this.state.workers = [{
          uid: u.id,
          tt: "2",
          tid: taskId,
          fid: bayFid,
          sd: String(Math.floor(Date.now() / 1000)),
          np: "0"
        }];
        this.saveState();
        return `<x es="1"/>`;
      }

      case 'workertaskcollect': {
        u.coins += 350;
        u.xp += 45;
        if (u.xp >= u.level * 100) {
          u.level += 1;
        }
        this.state.workers = [];
        this.saveState();
        return `<x es="1" m="${u.coins}" x="${u.xp}" lvl="${u.level}"/>`;
      }

      // ── Missions (MissionStartRequest / MissionStepIncrementRequest / MissionCompleteRequest) ──
      case 'missionstart': {
        const mid = String(params[0] || '');
        if (!this.catalog.missions[mid]) return `<x es="0" em="0"/>`;
        let um = this.state.userMissions.find(m => m.mid === mid);
        if (!um) { um = { mid, di: '0', ds: String(nowSec()), dc: '0' }; this.state.userMissions.push(um); }
        else if (um.ds === '0') um.ds = String(nowSec());
        this.saveState();
        return `<x es="1"/>`;
      }

      case 'missionstepincrement': {
        const msid = String(params[0] || '');
        const step = this.catalog.steps[msid];
        if (!step) return `<x es="0" em="0"/>`;
        let us = this.state.userMissionSteps.find(x => x.msid === msid);
        if (!us) { us = { msid, tc: '0', sp: '' }; this.state.userMissionSteps.push(us); }
        us.tc = String(Math.min(Number(step.ttc) || 1, (Number(us.tc) || 0) + 1));
        us.sp = String(params[1] ?? us.sp ?? '');
        this.saveState();
        return `<x es="1" tc="${us.tc}"/>`;
      }

      case 'missioncomplete': {
        const mid = String(params[0] || '');
        const def = this.catalog.missions[mid];
        if (!def) return `<x es="0" em="0"/>`;
        let um = this.state.userMissions.find(m => m.mid === mid);
        if (um && Number(um.dc) > 0) return `<x es="0" em="0"/>`; // already completed
        if (!um) { um = { mid, di: '0', ds: String(nowSec()), dc: '0' }; this.state.userMissions.push(um); }
        // every step must be done
        const steps = Object.values(this.catalog.steps).filter(st => st.mids.includes(mid));
        const done = steps.every(st => Number((this.state.userMissionSteps.find(x => x.msid === st.msid) || {}).tc || 0) >= Number(st.ttc || 1));
        if (!done) return `<x es="0" em="0"/>`;
        const t = nowSec();
        um.dc = String(t);
        this.addRewards({ money: Number(def.me) || 0, credits: Number(def.ce) || 0, xp: Number(def.xpe) || 0 });
        let riuid = '0';
        if (Number(def.ri) > 0) {
          riuid = this.nextId(this.state.items, 'uid');
          this.state.items.push({ uid: riuid, id: String(def.ri), x: '0', y: '0', r: '0', ii: '0', cd: String(t), ic: '0' });
        }
        this.saveState();
        return `<x es="1" t="${t}" riuid="${riuid}"/>`;
      }

      case 'updatedockindex': {
        const um = this.state.userMissions.find(m => m.mid === String(params[0] || ''));
        if (um) { um.di = String(params[1] || '0'); this.saveState(); }
        return `<x es="1"/>`;
      }

      // ── Workers (HireRequest / WorkerTask*Request) ──
      case 'hire': {
        const fid = String(params[0] || '');
        const max = this.levelForXp(u.xp || 0).w || 2;
        if (!fid || this.workerIds().includes(fid)) return `<x es="0" em="0"/>`;
        if (this.workerIds().length >= max) return `<x es="0" em="0"/>`;
        this.state.hiredWorkers.push({ id: fid, dh: String(nowSec()), ah: '0', at: '0', ab: '0' });
        this.saveState();
        return `<x es="1"/>`;
      }

      case 'workerassign': {
        // [workerUserID, workerTaskID, foreignID (userCarID or work-bay userItemID)]
        const [workerId, taskId, foreignId] = params.map(String);
        const wt = this.catalog.tasks[taskId];
        if (!wt || !this.workerIds().includes(workerId)) return `<x es="0" em="0"/>`;
        if (this.state.workers.some(w => String(w.uid) === workerId || String(w.fid) === foreignId)) return `<x es="0" em="0"/>`;
        const isCredit = wt.ic === '1';
        const price = Number(isCredit ? wt.cp : wt.p) || 0;
        if (isCredit ? u.credits < price : u.coins < price) return `<x es="0" em="298"/>`; // InsufficientFunds
        // the client deducts the price itself (me/xpe here are extra deltas: 0)
        if (isCredit) u.credits -= price; else u.coins -= price;
        const st = nowSec();
        this.state.workers.push({ uid: workerId, tt: wt.tt, tid: taskId, fid: foreignId, sd: String(st), np: taskId === '34' ? '1' : '0' });
        this.saveState();
        return `<x es="1" st="${st}" me="0" xpe="0"/>`;
      }

      case 'workercollect': {
        const [workerId, taskId, foreignId] = params.map(String);
        const task = this.state.workers.find(w => String(w.uid) === workerId && String(w.tid) === taskId && String(w.fid) === foreignId)
          || this.state.workers.find(w => String(w.uid) === workerId);
        if (!task) return `<x es="0" em="0"/>`;
        const wt = this.catalog.tasks[task.tid] || {};
        const duration = Math.trunc((Number(wt.mc) || 0) * 60);
        const elapsed = nowSec() - Number(task.sd || 0);
        if (elapsed < duration) return `<x es="0" em="114"/>`; // not finished: the client keeps the task
        let me = 0, xpe = 0;
        if (elapsed < 2 * duration || duration === 0) {
          // mastery (work bays): xp per collect follows x2..x5 once m2..m5 completions are reached
          const times = (this.state.taskCompletions[task.tid] || 0) + 1;
          this.state.taskCompletions[task.tid] = times;
          let lvl = 1;
          for (let k = 2; k <= 5; k++) if (Number(wt[`m${k}`]) > 0 && times >= Number(wt[`m${k}`])) lvl = k;
          me = Number(wt.me) || 0;
          xpe = lvl > 1 ? Number(wt[`x${lvl}`]) || Number(wt.xe) || 0 : Number(wt.xe) || 0;
        } // spoiled (elapsed >= 2 × duration): collected for nothing
        this.state.workers = this.state.workers.filter(w => w !== task);
        this.addRewards({ money: me, xp: xpe });
        this.saveState();
        return `<x es="1" me="${me}" xpe="${xpe}" vs="0" fp="0"/>`;
      }

      case 'workercancel': {
        const workerId = String(params[0] || '');
        const before = this.state.workers.length;
        this.state.workers = this.state.workers.filter(w => String(w.uid) !== workerId);
        if (this.state.workers.length === before) return `<x es="0" em="0"/>`;
        this.saveState();
        return `<x es="1"/>`;
      }

      case 'workerbump': {
        const workerId = String(params[0] || '');
        const task = this.state.workers.find(w => String(w.uid) === workerId);
        if (!task) return `<x es="0" em="0"/>`;
        const wt = this.catalog.tasks[task.tid] || {};
        const cost = Number(wt.fp) || 0;
        if (u.credits < cost) return `<x es="0" em="298"/>`;
        u.credits -= cost;
        task.sd = String(nowSec() - Math.trunc((Number(wt.mc) || 0) * 60)); // finished now
        this.saveState();
        return `<x es="1"/>`;
      }

      // ── Edit Garage (SaveEditGarageDataRequest) / land (UpgradeLandCommand) ──
      case 'editgarage': {
        return this.saveEditGarage(String(params[0] || ''), Number(params[1]) || 1);
      }

      case 'upgradeland': {
        const landID = Number(params[0]) || 0;
        const isMoney = String(params[1]) === '1';
        const land = this.catalog.lands[String(landID)];
        if (!land) return `<x es="0" em="295"/>`;                                 // LandNotFound
        if (landID !== (Number(u.landID) || 1) + 1) return `<x es="0" em="294"/>`; // CantSkipLand
        const price = Number(isMoney ? land.p : land.cp) || 0;
        if (isMoney ? u.coins < price : u.credits < price) return `<x es="0" em="298"/>`;
        if (isMoney) u.coins -= price; else u.credits -= price;
        u.landID = landID;
        this.saveState();
        return `<x es="1" xpe="0"/>`;
      }

      // GetUserTownRequest: user id. A neighbour's garage from their own save (read only); our own otherwise. Other
      // players' garages only for friends and race opponents (social.canSee); NPC garages have no save (es 0, as before).
      case 'getusertown': {
        const id = String(params[0] || this.userId);
        if (id === this.userId) return CarTownGame.townXml(this.state);
        const st = store.loadState(id);
        if (!st) return `<x es="0"/>`;
        return social.canSee(this.userId, id).then(ok => (ok ? CarTownGame.townXml(st) : `<x es="0"/>`));
      }

      // GetUserCarRequest: [userCarID, userID]. One car of a player (a friend's car in a friend race, the results
      // screen) as UserCar reads it: <x es="1"><c …/></x>. em 196 = the car is gone (sold), no error dialog.
      case 'getusercar': {
        const carId = String(params[0] || ''), id = String(params[1] || this.userId);
        const st = id === this.userId ? this.state : store.loadState(id);
        const car = st && (st.cars || []).find(c => String(c.id) === carId);
        const xml = car ? `<x es="1"><c ${Object.entries(car).map(([k, v]) => `${k}="${xmlEsc(v)}"`).join(' ')}/></x>` : `<x es="0" em="196"/>`;
        if (!car || id === this.userId) return xml;
        return social.canSee(this.userId, id).then(ok => (ok ? xml : `<x es="0" em="196"/>`));
      }

      case 'getcarsntasks': {
        // Customers: with friends, GetCarsNTasksCommand asks for one friend's cars at a time; they drive up to the
        // garage as customers showing that friend's wkwk.fun photo (GetCarsNTasksRequest reads <cs><c/></cs> and
        // <wts><wt/></wts>). The friend's own jobs are not sent, so every car comes as a plain customer.
        const id = String(params[0] || '');
        const st = id && id !== this.userId ? store.loadState(id) : null;
        const attrs = o => Object.entries(o).map(([k, v]) => `${k}="${xmlEsc(v)}"`).join(' ');
        const xml = cs => `<x es="1"><cs>${cs}</cs><wts/></x>`;
        if (!st) return xml('');
        return social.canSee(this.userId, id).then(ok => xml(ok ? (st.cars || []).filter(c => c.ii !== '0').map(c => `<c ${attrs(c)}/>`).join('') : ''));
      }

      case 'getcarsinlocation': {
        // Cars parked at a town location (Pizza, Coffee, Diner, Drive-In). GetCarsInLocationRequest
        // reads <cs l u p m> performance ranges holding user cars (<c> like the garage cars);
        // the location view parks them on its own row markers.
        const locId = String(params[0] || '');
        if (!['6', '7', '8', '9'].includes(locId) || !ctEvents.feature(this.eventSwitches(), 'townRaces')) return `<x es="1"/>`;
        const cars = this.randomLocationCars(locId, 14);
        const ranges = [[0, 449], [450, 649], [650, 2000]];
        const per = cars.length / ranges.length;
        const groups = ranges.map(([l, h], i) => {
          const slice = cars.slice(Math.round(i * per), Math.round((i + 1) * per));
          const attrs = c => Object.entries(c).map(([k, v]) => `${k}="${v}"`).join(' ');
          return `<cs l="${l}" u="${h}" p="${Math.round(100 * slice.length / cars.length)}" m="${i === 1 ? 1 : 0}">` +
            slice.map(c => `<c ${attrs(c)}/>`).join('') + `</cs>`;
        });
        return `<x es="1">${groups.join('')}</x>`;
      }

      case 'racelocationstart':
      case 'gettownpreracingresult': {
        // Race a parked car at a location (GetTownPreRacingResultRequest): params [opponent car id,
        // opponent performance].
        // The client races against score `s`. Players score about 1.5-2x their car's performance
        // (a 576 car scored 1036 with average shifting), so the opponent scores 1.4-2.1x its own.
        const perf = Math.max(100, Number(params[1]) || 400);
        const s = Math.round(perf * (1.4 + Math.random() * 0.7));
        this._townRace = { opponent: String(params[0] || ''), s };
        return `<x es="1" s="${s}"/>`;
      }

      case 'racelocationend':
      case 'gettownracingresult': {
        // GetTownRacingResultRequest: params [userCarID, myScore, locationID, perfectShifts?];
        // me = money earned, xpe = xp earned. A foul scores -1 and earns nothing.
        const myScore = Number(params[1]) || 0;
        const perfect = Math.max(0, Math.min(10, Math.floor(Number(params[3]) || 0)));   // client-sent: capped
        if (!this.raceQuota('town', 60)) { this._townRace = null; return `<x es="1" me="0" xpe="0" bfa="0" sfp="0"/>`; }
        const opp = (this._townRace && this._townRace.s) || 0;
        const win = myScore >= opp && myScore > 0;
        const foul = myScore < 0;
        const me = win ? 150 + perfect * 25 : (foul ? 0 : 25);
        const xpe = win ? 12 + perfect * 2 : (foul ? 0 : 3);
        u.coins = (Number(u.coins) || 0) + me;
        u.xp = (Number(u.xp) || 0) + xpe;
        this._townRace = null;
        this.saveState();
        return `<x es="1" me="${me}" xpe="${xpe}" bfa="0" sfp="0"/>`;
      }

      // ==========================================
      // ADVENTURES (Route 66 / adv-12)
      // ==========================================
      case 'advgetadventure': {
        return `<x es="1">${this.catalog.advXmlRaw || ''}</x>`;
      }

      case 'advopenpassport': {
        const advsXml = this.activeEvents().map(ev => {
          const car = (this.state.cars || []).find(c => String(c.id) === String(ev.ucid));
          const cid = car ? car.cid : '28';
          const cst = Math.max(0, Number(ev.n) || 0);
          return `<adv id="${ev.id}"><ua ucid="${ev.ucid}" cid="${cid}" cst="${cst}" n="${ev.n}">${this.advChestsXml(ev)}</ua></adv>`;
        }).join('');
        return `<x es="1"><advs>${advsXml}</advs></x>`;
      }

      case 'advstart': {
        const ev = this.getAdv(params[1]);
        if (!ev) return `<x es="0" em="1"/>`;
        if (params[0]) ev.ucid = String(params[0]);
        ev.n = '1';
        ev.s = '3';
        ev.nc = '1';
        ev.e = ev.e || '100';
        ev.r = ev.r || '5';
        this.saveState();
        return `<x es="1"><advs><adv id="${ev.id}">${this.advUaXml(ev)}</adv></advs></x>`;
      }

      case 'advnodeadvance': {
        const ev = this.getAdv(params[0]);
        if (!ev) return `<x es="0" em="1"/>`;
        const nextNodeId = Math.min(200, (Number(ev.n) || 0) + 1);
        const node = this.catalog.advNodes[String(nextNodeId)] || { e: '3', s: '3' };
        const stepsCount = Math.max(1, Number(node.s) || 3);
        const energyCost = (Number(node.e) || 3) * stepsCount;
        if ((Number(ev.e) || 0) < energyCost) {
          return `<x es="0" em="427"/>`;
        }
        ev.e = String((Number(ev.e) || 0) - energyCost);
        ev.n = String(nextNodeId);
        ev.s = String(stepsCount);
        ev.nc = '0';
        const stepCoin = 25;
        this.addRewards({ money: stepCoin });
        // one tag per step, named by its prize (AdvLootType: c coins, ac Route 66 coins, k key, p blue points…);
        // <s/> is no prize (an empty <p/> would be read as 0 blue points)
        const steps = Array.from({ length: stepsCount }, (_, i) => i === 0 ? `<c am="${stepCoin}"/>` : `<s/>`);
        // keys for a chest you found but have not opened: half the stops drop one colour you still lack
        if (!ev.chests) ev.chests = {};
        const chestId = Object.keys(ev.chests).find(id => ev.chests[id].s === 0
          && new Set((ev.chests[id].keys || []).map(String)).size < 6);
        if (chestId && stepsCount > 1 && Math.random() < 0.5) {
          const have = new Set((ev.chests[chestId].keys || []).map(String));
          const color = [0, 1, 2, 3, 4, 5].find(c => !have.has(String(c)));
          ev.chests[chestId].keys = [...(ev.chests[chestId].keys || []), color];
          steps[stepsCount - 1] = `<k c="${chestId}" cid="${color}"/>`;
        }
        const ps = steps.join('');
        this.saveState();
        return `<x es="1">${this.advUaXml(ev)}<ps>${ps}</ps></x>`;
      }

      case 'advnodecomplete': {
        const ev = this.getAdv(params[0]);
        if (!ev) return `<x es="0" em="1"/>`;
        ev.nc = '1';
        const coins = 100;
        const curr = 1;
        this.addRewards({ money: coins, xp: 10 });
        ev.c = String((Number(ev.c) || 0) + curr);
        this.saveState();
        return `<x es="1">${this.advUaXml(ev)}<ps><c am="${coins}"/><ac c="${curr}"/></ps></x>`;
      }

      case 'advbossracestart': {
        const ev = this.getAdv(params[0]);
        const nodeNum = ev ? (Number(ev.n) || 1) : 1;
        // the boss's score: its car's performance (catalog <c s>, the number the encounter popup shows) times the
        // catalog's boss multiplier (<advbs rm sm om>, 0.75 for every surface)
        const boss = (this.catalog.advBosses || {})[String(nodeNum)];
        const car = boss && this.catalog.cars[String(boss.cid)];
        const s = car && Number(car.s) ? Math.round(Number(car.s) * (this.catalog.advBossMultiplier || 0.75))
          : Math.round(300 + Math.min(200, nodeNum) * 2);
        this._advBossScore = s;
        return `<x es="1" s="${s}"/>`;
      }

      case 'advbossracecomplete': {
        const myScore = Number(params[0]) || 0;
        const ev = this.getAdv(params[1]);
        if (!ev) return `<x es="0" em="1"/>`;
        const win = myScore >= (this._advBossScore || 700) && myScore > 0 ? 1 : 0;
        this._advBossScore = null;
        let ps = '';
        ev.nc = '1';           // win or lose the stop is done (the game marks it complete either way)
        if (win) {
          const coins = 250;
          const curr = 2;
          this.addRewards({ money: coins, xp: 25 });
          ev.c = String((Number(ev.c) || 0) + curr);
          ps = `<c am="${coins}"/><ac c="${curr}"/>`;
        }
        this.saveState();
        return `<x es="1" w="${win}">${this.advUaXml(ev)}<ps>${ps}</ps></x>`;
      }

      case 'advobstaclecomplete': {
        const ans = Number(params[0]) || 1;
        const ev = this.getAdv(params[1]);
        if (!ev) return `<x es="0" em="1"/>`;
        // the three answers (<ob a1 a2 a3>) are the off-road, racing and street way past the obstacle ("climb it",
        // "race around it", "sit and admire it"); the one that fits the Route 66 car's class (catalog <c ac>) wins
        const advCar = (this.state.cars || []).find(c => String(c.id) === String(ev.ucid));
        const cls = advCar && this.catalog.cars[String(advCar.cid)] ? this.catalog.cars[String(advCar.cid)].ac : '';
        const win = ans === ({ or: 1, r: 2, s: 3 }[cls] || 1) ? 1 : 0;
        let ps = '';
        ev.nc = '1';           // win or lose the stop is done (the game marks it complete either way)
        if (win) {
          const coins = 150;
          const curr = 1;
          this.addRewards({ money: coins, xp: 15 });
          ev.c = String((Number(ev.c) || 0) + curr);
          ps = `<c am="${coins}"/><ac c="${curr}"/>`;
        }
        this.saveState();
        return `<x es="1" w="${win}">${this.advUaXml(ev)}<ps>${ps}</ps></x>`;
      }

      case 'advchestcomplete': {
        const ev = this.getAdv(params[0]);
        if (!ev) return `<x es="0" em="1"/>`;
        const chest = Object.values(this.catalog.advChests || {}).find(c => String(c.nid) === String(ev.n)) || { id: '1' };
        ev.chests[chest.id] = ev.chests[chest.id] || { s: -1, keys: [] };
        ev.chests[chest.id].s = 0; // CHEST_CLOSED
        ev.nc = '1';
        this.saveState();
        return `<x es="1"><tc id="${chest.id}"/>${this.advUaXml(ev)}<ps/></x>`;
      }

      case 'advopenchest': {
        const chestId = String(params[0] || '1');
        const ev = this.getAdv(params[1]);
        if (!ev) return `<x es="0" em="1"/>`;
        ev.chests[chestId] = ev.chests[chestId] || { s: 0, keys: [] };
        ev.chests[chestId].s = 1; // CHEST_OPENED
        const coins = 500;
        this.addRewards({ money: coins, xp: 30 });
        this.saveState();
        return `<x es="1" gv="${u.garage_value}"/>`;
      }

      case 'advbuychestkey': {
        // sent as advbuytreasurekey [colour + 6 × chest id, adv id] (AdvBuyChestKeyRequest); price consts@advtckp
        const ev = this.getAdv(params[1]);
        if (!ev) return `<x es="0" em="1"/>`;
        const v = Number(params[0]) || 0;
        const chestId = String(Math.floor(v / 6)), color = v % 6;
        const price = Number(this.catalog.consts.advtckp) || 5;
        if ((Number(u.credits) || 0) < price) return `<x es="0" em="101"/>`;
        u.credits = Number(u.credits) - price;
        if (!ev.chests) ev.chests = {};
        const ch = ev.chests[chestId] || (ev.chests[chestId] = { s: 0, keys: [] });
        ch.keys = [...(ch.keys || []), color];
        this.saveState();
        return `<x es="1"/>`;
      }

      case 'advpurchaseitem': {
        const itemId = String(params[0] || '');
        const ev = this.getAdv(params[1]);
        if (!ev) return `<x es="0" em="1"/>`;
        // shop items <asils><il id t l c(price in Route 66 coins)>; the game takes the coins off on its side too
        const il = (this.catalog.advShopItemLevels || {})[itemId];
        const price = il ? Number(il.c) || 0 : 0;
        if ((Number(ev.c) || 0) < price) return `<x es="0" em="1"/>`;
        ev.c = String((Number(ev.c) || 0) - price);
        if (!Array.isArray(ev.ils)) ev.ils = [];
        if (itemId && !ev.ils.includes(itemId)) ev.ils.push(itemId);
        this.saveState();
        return `<x es="1"/>`;
      }

      case 'advshopcomplete': {
        const ev = this.getAdv(params[0]);
        if (!ev) return `<x es="0" em="1"/>`;
        ev.nc = '1';
        this.saveState();
        return `<x es="1">${this.advUaXml(ev)}<ps/></x>`;
      }

      case 'advmilestonecomplete': {
        const ev = this.getAdv(params[0]);
        if (!ev) return `<x es="0" em="1"/>`;
        ev.nc = '1';
        const ms = (this.catalog.advMilestones || {})[String(ev.n)];
        let ps = '<c am="500"/>';
        if (ms && ms.lt === 'ca' && ms.ld) {
          const cid = String(ms.ld);
          const ucid = this.nextId(this.state.cars, 'id');
          const colors = this.catalog.carColors[cid] || [{ color: 16777215 }];
          this.state.cars.push({
            id: ucid, uid: u.id, cid, x: '0', y: '0', r: '0', ii: '0',
            pc: String(colors[0].color), lp: 'ROUTE66', wh: '0', t: '0', bk: '0', ho: '0',
            dp: String(nowSec()), rh: '1'
          });
          u.garage_value = (Number(u.garage_value) || 0) + 10000;
          ps = `<ca cid="${cid}" ucid="${ucid}" lp="ROUTE66"/>`;
        } else {
          this.addRewards({ money: 500, xp: 50 });
        }
        this.saveState();
        return `<x es="1" gv="${u.garage_value}">${this.advUaXml(ev)}<ps>${ps}</ps></x>`;
      }

      case 'advconsumeenergy': {
        const ev = this.getAdv(params[0]);
        if (!ev) return `<x es="0" em="1"/>`;
        const refills = Math.max(0, Number(ev.r) || 0);
        if (refills <= 0) return `<x es="0" em="427"/>`;
        ev.r = String(refills - 1);
        ev.e = '100';
        this.saveState();
        return `<x es="1" ra="100" r="${ev.r}"/>`;
      }

      case 'advbuyenergy': {
        // sent as buyconsumable [consumable id]: <cn cid="2"> packs of energy refills (sz) for credits (cp)
        const ev = this.getAdv();
        if (!ev) return `<x es="0" em="1"/>`;
        const cn = (this.catalog.consumables || {})[String(params[0])];
        const price = cn ? Number(cn.cp) || 0 : 0;
        if ((Number(u.credits) || 0) < price) return `<x es="0" em="101"/>`;
        u.credits = (Number(u.credits) || 0) - price;
        ev.r = String((Number(ev.r) || 0) + (cn ? Number(cn.sz) || 1 : 1));
        this.saveState();
        return `<x es="1" r="${ev.r}"/>`;
      }

      case 'advbuycurrency': {
        const pkgId = String(params[0] || '1');
        const ev = this.getAdv(params[1]);
        if (!ev) return `<x es="0" em="1"/>`;
        const pkg = (this.catalog.advCurrencyPackages || {})[pkgId] || { bp: '10', c: '100' };
        const bp = Number(pkg.bp) || 0;
        if ((Number(u.credits) || 0) < bp) return `<x es="0" em="101"/>`;
        u.credits = Number(u.credits) - bp;
        ev.c = String((Number(ev.c) || 0) + (Number(pkg.c) || 0));
        this.saveState();
        return `<x es="1"/>`;
      }

      case 'advcomplete': {
        const ev = this.getAdv(params[0]);
        if (!ev) return `<x es="0" em="1"/>`;
        ev.acom = '1';
        ev.r = String((Number(ev.r) || 0) + 1);
        this.saveState();
        return `<x es="1" ra="1" r="${ev.r}"/>`;
      }

      case 'advsendenergytofriend': {
        return `<x es="1"/>`;
      }

      default: {
        return `<x es="1"/>`;
      }
    }
  }

  eventSwitches() { return ctEvents.load(this.catalog.advListXml + this.catalog.locsXml, this.state.events); }
  activeEvents() { return ctEvents.activeEvents(this.state.events, this.eventSwitches(), Math.floor(Date.now() / 1000)); }

  getAdv(advId) {
    const list = this.activeEvents();
    if (advId !== undefined && advId !== null && String(advId) !== '') {
      const found = list.find(e => String(e.id) === String(advId));
      if (found) return found;
    }
    return list.find(e => String(e.id) === '12') || list[0] || null;
  }

  // Route 66 requests under the names the engine really sends (each request class's remoteCallName, read from the
  // running game on 2026-11-30) -> the adventure cases in handleGameCall, which were first written under guessed
  // names (only advopenpassport, advopenchest, advchestcomplete, advmilestonecomplete and advcomplete were right).
  // Two names are shared: adventurenodecomplete is sent for a normal stop and for a shop stop (told apart by the
  // current stop's type), buyconsumable for Route 66 energy (AdvBuyEnergyRequest: one parameter) and the consumable
  // shop (BuyConsumableRequest: id + canUseMoney).
  advAction(action, params) {
    const ADV = {
      adventurestart: 'advstart', adventureadvance: 'advnodeadvance',
      adventurebossracestart: 'advbossracestart', adventurebossracecomplete: 'advbossracecomplete',
      adventureobstaclecomplete: 'advobstaclecomplete', adventurebuyshopitem: 'advpurchaseitem',
      advbuytreasurekey: 'advbuychestkey', buyadventurecoin: 'advbuycurrency', advrefillenergy: 'advconsumeenergy',
      advgiftfuel: 'advsendenergytofriend',
    };
    if (ADV[action]) return ADV[action];
    if (action === 'adventurenodecomplete') {
      const ev = this.getAdv(params[0]);
      const node = ev && this.catalog.advNodes[String(ev.n)];
      return node && node.t === 'Store' ? 'advshopcomplete' : 'advnodecomplete';
    }
    if (action === 'buyconsumable' && params.length < 2) return 'advbuyenergy';
    return action;
  }

  advChestsXml(ev) {
    const chests = ev.chests || {};
    const rows = [];
    for (let i = 1; i <= 6; i++) {
      const ch = chests[String(i)] || { s: -1, keys: [] };
      // keys: one entry per key found, its colour 0-5 (AdvKey.NUMBER_OF_COLORS); the game reads <tck cid n(count)>
      const counts = {};
      for (const k of ch.keys || []) if (/^[0-5]$/.test(String(k))) counts[k] = (counts[k] || 0) + 1;
      const tcks = Object.entries(counts).map(([cid, n]) => `<tck cid="${cid}" n="${n}"/>`).join('');
      rows.push(`<tc id="${i}" s="${ch.s}"><tcks>${tcks}</tcks></tc>`);
    }
    return `<atcs>${rows.join('')}</atcs>`;
  }

  advUaXml(ev) {
    return `<ua sd="${ev.sd}" ed="${ev.ed}" e="${ev.e}" c="${ev.c}" n="${ev.n}" s="${ev.s}" ucid="${ev.ucid}" r="${ev.r || 0}"/>`;
  }

  // Random shop cars with real art for a town location, owned by made-up local drivers.
  randomLocationCars(locId, count) {
    if (!this._locationCarPool) {
      const art = id => fs.existsSync(path.join(__dirname, 'downloaded_games', 'car_town_fbgw', 'swflib', 'cdn', 'data', '6',
        'cars', id, 'front', 'basic', 'shadow.swf', 'library.json'));
      this._locationCarPool = Object.values(this.catalog.cars || {})
        .filter(c => c.ip === '1' && c.dwh && c.dwh !== '0' && (this.catalog.carColors[c.id] || []).length && art(c.id))
        .map(c => c.id);
    }
    const pool = [...this._locationCarPool];
    const out = [];
    const now = nowSec();
    for (let i = 0; i < count && pool.length; i++) {
      const cid = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const c = this.catalog.cars[cid];
      const colors = this.catalog.carColors[cid];
      const color = colors[Math.floor(Math.random() * colors.length)];
      out.push({
        id: String(900000000 + Number(locId) * 1000 + i), uid: String(LOCATION_DRIVER_BASE + i),
        cid, x: '0', y: '0', r: '0', ii: '0', pc: String(color.color), lp: 'CT' + (1000 + Math.floor(Math.random() * 9000)),
        wh: c.dwh, t: c.dt || '649', w: c.dw || '0', bk: c.dbk || '0', ho: c.dho || '0',
        hl: '0', tl: '0', ha: '0', g: c.dg || '0', dp: String(now), rh: '1',
      });
    }
    return out;
  }

  // Custom car graphics (Edit Car > Graphics). CaptureCarRenders POSTs multipart form data to
  // <bUrl>graphics-upload: vars a=graphicsServlet, ucid, m, t, d, i and one picture per view,
  // "jpeg<n>" (+ "alpha<n>"): n=0 the 1024x1024 UV texture, n=1.. each rendered car view. The HD
  // patch custom-graphics-png makes "jpeg<n>" a PNG with transparency, so it is stored as is.
  // Each picture becomes a converted SWF the game loads back as
  // ugg/u/<userCarID>_<graphicsID-10000>_<n>.swf (served by server.js from data/cartown/ugg/u/).
  handleGraphicsUpload(body, contentType) {
    let m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
    // this runtime sends the multipart body with Content-Type x-www-form-urlencoded: take the
    // boundary from the body's first line ("--<boundary>\r\n")
    if (!m && Buffer.isBuffer(body) && body[0] === 0x2d && body[1] === 0x2d) {
      const eol = body.indexOf('\r\n');
      if (eol > 2 && eol < 200) m = [null, body.slice(2, eol).toString('latin1')];
    }
    if (!m || !Buffer.isBuffer(body)) {
      console.warn('[CarTown] graphics-upload: not multipart', contentType, Buffer.isBuffer(body) ? body.length : typeof body);
      return `<x es="0" em="0"/>`;
    }
    const boundary = Buffer.from('--' + (m[1] || m[2]).trim());
    const vars = {}, files = {};
    let pos = body.indexOf(boundary);
    while (pos >= 0) {
      const next = body.indexOf(boundary, pos + boundary.length);
      if (next < 0) break;
      const part = body.slice(pos + boundary.length + 2, next - 2);      // skip CRLF after boundary / before next
      const headEnd = part.indexOf('\r\n\r\n');
      if (headEnd > 0) {
        const head = part.slice(0, headEnd).toString('utf8');
        const data = part.slice(headEnd + 4);
        const name = (/name="([^"]*)"/.exec(head) || [])[1];
        // MultipartURLLoader writes each file as a "Filename" text part (jpeg0, alpha0, ...)
        // followed by its data in a part always named "Filedata"
        if (name === 'Filedata') files[vars.Filename || ('file' + Object.keys(files).length)] = data;
        else if (name) vars[name] = data.toString('utf8');
      }
      pos = next;
    }
    const car = (this.state.cars || []).find(c => String(c.id) === String(vars.ucid));
    const pics = Object.keys(files).filter(k => /^jpeg\d+$/.test(k));
    const isPng = b => b.length > 24 && b.readUInt32BE(0) === 0x89504e47;
    if (!car || !pics.length || !pics.every(k => isPng(files[k]))) {
      console.warn('[CarTown] graphics-upload rejected', { ucid: vars.ucid, pics: pics.length, car: !!car,
        vars: Object.keys(vars), files: Object.keys(files).map(k => k + ':' + files[k].length + ':' + files[k].slice(0, 4).toString('hex')),
        head: body.slice(0, 400).toString('latin1').replace(/[^\x20-\x7e\r\n]/g, '.') });
      return `<x es="0" em="0"/>`;
    }
    const u = this.state.user;
    const price = 1000;                                  // catalog car part 11 (Graphics): p="1000"
    if ((Number(u.coins) || 0) < price) return `<x es="0" em="298"/>`;
    u.coins = Number(u.coins) - price;
    car.gn = (Number(car.gn) || 0) + 1;                  // this car's design counter
    const gid = 10000 + car.gn;
    const dir = UPLOADS;
    for (const k of pics) {
      const n = k.slice(4), png = files[k];
      const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
      const swf = `${car.id}_${car.gn}_${n}.swf`;
      const out = path.join(dir, swf);
      fs.mkdirSync(path.join(out, 'images'), { recursive: true });
      fs.mkdirSync(path.join(out, 'shapes'), { recursive: true });
      fs.writeFileSync(path.join(out, 'images', '1.png'), png);
      fs.writeFileSync(path.join(out, 'shapes', '2.svg'),
        `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<svg xmlns:ffdec="https://www.free-decompiler.com/flash" xmlns:xlink="http://www.w3.org/1999/xlink" ffdec:objectType="shape" height="${h}.0px" width="${w}.0px" xmlns="http://www.w3.org/2000/svg">\n  <g transform="matrix(1.0, 0.0, 0.0, 1.0, 0.0, 0.0)">\n    <pattern height="${h}" id="PatternID_2_1" overflow="visible" patternTransform="matrix(1.0, 0.0, 0.0, 1.0, 0.0, 0.0)" patternUnits="userSpaceOnUse" viewBox="0 0 ${w} ${h}" width="${w}">\n      <image height="${h}" style="image-rendering:optimizeQuality" width="${w}" xlink:href="../images/1.png"/>\n    </pattern>\n    <path d="M0.0 0.0 L${w}.0 0.0 ${w}.0 ${h}.0 0.0 ${h}.0 0.0 0.0" ffdec:fill-bitmapId="1" fill-rule="evenodd" style="fill:url(#PatternID_2_1)"/>\n  </g>\n</svg>\n`);
      fs.writeFileSync(path.join(out, 'framescripts.json'), JSON.stringify({ swf, symbols: {}, version: 1 }));
      fs.writeFileSync(path.join(out, 'library.json'), JSON.stringify({
        backgroundColor: '#ffffff', bases: {}, classes: {}, documentClass: null, exports: {}, frameRate: 24,
        characters: { 1: { type: 'bitmap', src: 'images/1.png', width: w, height: h },
                      2: { type: 'shape', bitmaps: [1], bounds: [0, 0, w, h], svg: 'shapes/2.svg' } },
        root: { frames: [[{ depth: 1, id: 2, matrix: [1, 0, 0, 1, 0, 0], op: 'place' }]], labels: [], totalFrames: 1, type: 'sprite' },
        scenes: [], swf, swfVersion: 9, version: 1, width: w, height: h, user_design: true,
      }));
    }
    car.g = String(gid);
    this.saveState();
    console.log(`[CarTown] custom graphics saved: car ${car.id} (cid ${car.cid}) gid ${gid}, ${pics.length} pictures`);
    return `<x es="1" gid="${gid}" xpe="0" m="${u.coins}"/>`;
  }

  // a player's garage as GetUserTownRequest reads it: <u> + cars, items, floors, workers
  static townXml(st) {
    const u = st.user, a = u.avatar || {};
    const attrs = o => Object.entries(o).map(([k, v]) => `${k}="${xmlEsc(v)}"`).join(' ');
    const av = ['hd', 'e', 'mo', 'eb', 'fh', 'hi', 'mi', 'h', 't', 'b', 'n', 'es', 'mos', 'ebs', 'fhs', 'hs', 'mis', 'ns', 'hds'].map(k => `${k}="${a[k] || 0}"`).join(' ');
    return `<x es="1"><u id="${u.id}" x="${u.xp}" gv="${u.garage_value}" lvl="${u.level}" la="${u.landID || 1}" ${av} rw="0" rl="0" cw="0" rh="0" fc="0"/>` +
      `<cs>${(st.cars || []).filter(c => c.ii !== '0').map(c => `<c ${attrs(c)}/>`).join('')}</cs>` +
      `<is>${(st.items || []).filter(i => i.ii !== '0').map(i => `<i ${attrs(i)}/>`).join('')}</is>` +
      `<fs>${(st.floors || []).map(f => `<f i="${f.i}">${f.tiles}</f>`).join('')}</fs>` +
      `<wts/><ws/><ucbs/></x>`;
  }
}

module.exports = { CarTownGame, sharedCatalog, newState };
