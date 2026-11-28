// Player accounts and saves.
//   data/accounts.json        wkwk.fun user id <-> Car Town user id (numeric strings, as the game expects), name,
//                             avatar, dates
//   data/users/<id>.json      one save per player (the game state the old single-player server kept in state.json)
// Writes are atomic (temp file + rename) and coalesced per player (at most one write per 300 ms).
const fs = require('fs');
const path = require('path');
const { DATA } = require('./config');

const USERS = path.join(DATA, 'users');
const ACCOUNTS = path.join(DATA, 'accounts.json');
fs.mkdirSync(USERS, { recursive: true });

function writeAtomic(file, text) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

let accounts = { nextId: 100001, byWkwk: {}, users: {} };
try { accounts = { ...accounts, ...JSON.parse(fs.readFileSync(ACCOUNTS, 'utf8')) }; } catch (e) { /* first start */ }
let accountsTimer = null;
function saveAccounts() {
  clearTimeout(accountsTimer);
  accountsTimer = setTimeout(() => writeAtomic(ACCOUNTS, JSON.stringify(accounts, null, 1)), 200);
}

// wkwk.fun user -> Car Town user id (made on first login)
function accountFor(wkwkId, profile = {}) {
  wkwkId = String(wkwkId);
  let id = accounts.byWkwk[wkwkId];
  if (!id) {
    id = String(accounts.nextId++);
    accounts.byWkwk[wkwkId] = id;
    accounts.users[id] = { wkwk: wkwkId, created: Date.now() };
  }
  const a = accounts.users[id];
  if (profile.name) a.name = String(profile.name).slice(0, 24);
  if (profile.avatar) a.avatar = String(profile.avatar).slice(0, 500);
  a.lastSeen = Date.now();
  saveAccounts();
  return { id, ...a };
}
// newer wkwk.fun profile data for a player (e.g. a friend's avatar from the friends list); not a login
function updateProfile(id, profile = {}) {
  const a = accounts.users[String(id)];
  if (!a || !profile.avatar) return;
  const avatar = String(profile.avatar).slice(0, 500);
  if (a.avatar !== avatar) { a.avatar = avatar; saveAccounts(); }
}
const account = id => accounts.users[String(id)] ? { id: String(id), ...accounts.users[String(id)] } : null;
const ctIdForWkwk = wkwkId => accounts.byWkwk[String(wkwkId)] || null;
const allAccounts = () => Object.entries(accounts.users).map(([id, a]) => ({ id, ...a }));

const fileOf = id => path.join(USERS, String(id).replace(/[^0-9a-zA-Z_-]/g, '') + '.json');
const live = new Map();          // saves of players currently in memory (newer than the file until it is written)
function loadState(id) {
  id = String(id);
  if (live.has(id)) return live.get(id);
  try { return JSON.parse(fs.readFileSync(fileOf(id), 'utf8')); } catch (e) { return null; }
}
const pending = new Map();
function saveState(id, state) {
  id = String(id);
  live.set(id, state);
  if (live.size > 1000) live.delete(live.keys().next().value);
  const text = JSON.stringify(state);
  if (pending.has(id)) { pending.get(id).text = text; return; }
  const entry = { text };
  pending.set(id, entry);
  setTimeout(() => { pending.delete(id); try { writeAtomic(fileOf(id), entry.text); } catch (e) { console.error('[store] save', id, e.message); } }, 300);
}
function flushAll() {
  for (const [id, e] of pending) { try { writeAtomic(fileOf(id), e.text); } catch (err) { /* ignore */ } }
  pending.clear();
  clearTimeout(accountsTimer);
  writeAtomic(ACCOUNTS, JSON.stringify(accounts, null, 1));
}
process.on('SIGINT', () => { flushAll(); process.exit(0); });
process.on('SIGTERM', () => { flushAll(); process.exit(0); });

module.exports = { accountFor, updateProfile, account, ctIdForWkwk, allAccounts, loadState, saveState, flushAll, USERS };
