// Friend races (Friendly Racing against wkwk.fun friends who play). One player challenges a friend and races; the
// friend answers later with a run of their own; the higher score wins. Every request reaches the server as the
// request class name lowercased minus "Request":
//   racerefresh                                             -> <rs><r/>…</rs> this player's open races
//   racestartchallenge   [friendId, userCarID, fuelID, payFuelOnSpot] -> rid (counts toward rmx races a day)
//   raceendchallenge     [raceID, score1, message1, friendId]
//   racedecline          [raceID]                          (the friend says no; RaceDeclinedChallengeRequest)
//   racestartanswer      [raceID, userCarID, fuelID, payFuelOnSpot]
//   raceendanswer        [raceID, score2, challengerId]     -> win me xpe (the friend's reward, now)
//   raceendanswermessage [raceID, message2, challengerId]
//   racegetresult        [raceID, otherId]                  -> win me xpe (the challenger's reward; closes the race)
// win: 1 = challenger won, 2 = friend won, 0 = tie / no race. Numbers from the catalog consts: rsx XP for racing, plus
// rwm coins and rwx XP for a win (the results screen shows $500 / 5XP), rrex hours (+ rmc minutes) to answer. A race is stored once
// (store.races, data/races.json) and each reward goes only to the player asking for it.
const store = require('./store');
const social = require('./social');

const now = () => Math.floor(Date.now() / 1000);
const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const score = v => Math.max(-10001, Math.min(5000, Math.round(Number(v) || 0)));   // client-sent: kept sane (-10001 = FOUL)
const message = v => String(v ?? '').slice(0, 200);
const NO = '<x es="0"/>';

function rules(game) {
  const c = game.catalog.consts || {};
  return {
    perDay: +c.rmx || 10, winCoins: +c.rwm || 500, winXp: +c.rwx || 4, raceXp: +c.rsx || 1,
    answerHours: (+c.rrex || 72) + (+c.rmc || 0) / 60,
  };
}
const expired = (r, k) => (r.exp ? now() > r.exp : now() - r.ds > k.answerHours * 3600);

function raceXml(r) {
  const a = { id: r.id, u1: r.u1, u2: r.u2, ds: r.ds, da: r.da || 0, s1: r.s1 || 0, s2: r.s2 || 0, uc1: r.uc1 || '', uc2: r.uc2 || '',
    hr2: r.hr2 ? 1 : 0, rc: r.rc ? 1 : 0, dc: r.dc ? 1 : 0, uf1: r.uf1 || 0, uf2: r.uf2 || 0, b: 0,
    c1: r.c1 || 0, c2: r.c2 || 0, h1: r.h1 || 0, h2: r.h2 || 0 };
  return `<r ${Object.entries(a).map(([k, v]) => `${k}="${esc(v)}"`).join(' ')}><m1>${esc(r.m1)}</m1><m2>${esc(r.m2)}</m2></r>`;
}

// the car a player races with: its catalog model and rating for the results screen
function carInfo(game, userCarId) {
  const car = (game.state.cars || []).find(c => String(c.id) === String(userCarId));
  if (!car) return null;
  return { uc: String(car.id), c: String(car.cid), h: +((game.catalog.cars[car.cid] || {}).s) || 0 };
}

// race fuel (an optional boost part): from the parts box, or paid on the spot, as the client already did locally
function payFuel(game, fuelId, onSpot, sign) {
  fuelId = String(fuelId || 0);
  if (fuelId === '0') return true;
  if (String(onSpot) === '0') {
    if (sign < 0 && !(game.state.carParts || []).some(p => p.id === fuelId && +p.q > 0)) return false;
    game.partStore(fuelId, sign);
    return true;
  }
  const def = game.catalog.carParts[fuelId];
  if (!def) return false;
  const u = game.state.user;
  if (def.cm === '1') u.coins = Math.max(0, (u.coins || 0) + sign * (+def.p || 0));
  if (def.cc === '1') u.credits = Math.max(0, (u.credits || 0) + sign * (+def.cp || 0));
  return true;
}

// drop races nobody will look at again: collected or expired ones after two weeks, abandoned starts after an hour
function prune() {
  const t = now();
  store.races.remove(r => (r.ended1 || t - r.ds < 3600) && t - r.ds < 14 * 86400);
}

function refresh(game) {
  prune();
  const me = String(game.userId), k = rules(game);
  const open = store.races.list().filter(r => r.ended1 && (
    (r.u1 === me && !r.rc) ||                                     // mine: waiting, answered, declined or expired
    (r.u2 === me && !r.hr2 && !r.dc && !expired(r, k))));         // a friend's challenge to answer
  return `<x es="1"><rs>${open.map(raceXml).join('')}</rs></x>`;
}

async function startChallenge(game, [friendId, userCarId, fuelId, onSpot]) {
  const me = String(game.userId), fid = String(friendId || '');
  if (!fid || fid === me || !store.account(fid)) return NO;
  if (!(await social.friendIds(me)).includes(fid)) return NO;    // only wkwk.fun friends who play
  const car = carInfo(game, userCarId);
  if (!car) return NO;
  const k = rules(game);
  // one unanswered challenge per direction (the friend may have challenged us too: RaceRefresh shows theirs first)
  if (store.races.list().some(r => r.ended1 && !r.rc && !r.hr2 && !r.dc && !expired(r, k) && r.u1 === me && r.u2 === fid)) return NO;
  store.races.remove(r => !(r.u1 === me && r.u2 === fid && !r.ended1));   // a start never finished (page closed mid-race)
  if (!game.raceQuota('friend', k.perDay)) return NO;            // RACES_MAXED_OUT
  if (!payFuel(game, fuelId, onSpot, -1)) return NO;
  const r = store.races.add({ u1: me, u2: fid, ds: now(), uc1: car.uc, c1: car.c, h1: car.h,
    uf1: String(fuelId || 0), pay1: String(onSpot ?? '1') });
  game.saveState();
  return `<x es="1" rid="${r.id}"/>`;
}

function endChallenge(game, [raceId, s1, m1]) {
  const r = store.races.get(raceId);
  // The racing page opened from a friend's garage ("Race") starts as an answer when that friend has challenged us
  // (dealWithChallenge -> racestartanswer) but ends as a challenge (it was opened in challenger mode). Count it as
  // the answer it really is; the reward is paid, the page just does not show it.
  if (r && r.u2 === String(game.userId) && r.uc2 && !r.hr2 && !r.dc) {
    endAnswer(game, [raceId, s1]);
    if (m1) r.m2 = message(m1);
    store.races.save();
    return '<x es="1"/>';
  }
  if (!r || r.u1 !== String(game.userId) || r.ended1) return NO;
  // exp: when the friend can no longer answer (also read by social.friendIds: open challengers count as friends)
  Object.assign(r, { s1: score(s1), m1: message(m1), ended1: true, ds: now(), exp: now() + Math.round(rules(game).answerHours * 3600) });
  store.races.save();
  return '<x es="1"/>';
}

function decline(game, [raceId]) {
  const r = store.races.get(raceId);
  if (!r || r.u2 !== String(game.userId) || r.hr2) return NO;
  r.dc = true;
  r.da = now();
  store.races.save();
  return '<x es="1"/>';
}

function startAnswer(game, [raceId, userCarId, fuelId, onSpot]) {
  const r = store.races.get(raceId), k = rules(game);
  if (!r || r.u2 !== String(game.userId) || !r.ended1 || r.hr2 || r.dc || expired(r, k)) return NO;
  const car = carInfo(game, userCarId);
  if (!car || !payFuel(game, fuelId, onSpot, -1)) return NO;
  Object.assign(r, { uc2: car.uc, c2: car.c, h2: car.h, uf2: String(fuelId || 0), pay2: String(onSpot ?? '1') });
  store.races.save();
  game.saveState();
  return '<x es="1"/>';
}

function endAnswer(game, [raceId, s2]) {
  const r = store.races.get(raceId), k = rules(game);
  if (!r || r.u2 !== String(game.userId) || !r.uc2 || r.hr2 || r.dc) return NO;
  Object.assign(r, { s2: score(s2), hr2: true, da: now() });
  store.races.save();
  const won = r.s2 > r.s1, win = won ? 2 : r.s2 < r.s1 ? 1 : 0;
  const me = won ? k.winCoins : 0, xpe = k.raceXp + (won ? k.winXp : 0);   // the results screen shows rsx + rwx for a win
  game.addRewards({ money: me, xp: xpe });
  game.saveState();
  return `<x es="1" win="${win}" me="${me}" xpe="${xpe}"/>`;
}

function answerMessage(game, [raceId, m2]) {
  const r = store.races.get(raceId);
  if (!r || r.u2 !== String(game.userId)) return NO;
  r.m2 = message(m2);
  store.races.save();
  return '<x es="1"/>';
}

function getResult(game, [raceId]) {
  const r = store.races.get(raceId), k = rules(game);
  if (!r || r.u1 !== String(game.userId) || r.rc) return '<x es="1" win="0" me="0" xpe="0"/>';
  let win = 0, me = 0, xpe = 0;
  if (r.hr2) {
    win = r.s1 > r.s2 ? 1 : r.s1 < r.s2 ? 2 : 0;
    me = win === 1 ? k.winCoins : 0;
    xpe = k.raceXp + (win === 1 ? k.winXp : 0);
    game.addRewards({ money: me, xp: xpe });
  } else if (r.dc || expired(r, k)) {
    payFuel(game, r.uf1, r.pay1, +1);                              // not raced: the fuel comes back
  } else return '<x es="1" win="0" me="0" xpe="0"/>';               // still waiting for the friend
  r.rc = true;
  store.races.save();
  game.saveState();
  return `<x es="1" win="${win}" me="${me}" xpe="${xpe}"/>`;
}

const HANDLERS = {
  racerefresh: refresh, racestartchallenge: startChallenge, raceendchallenge: endChallenge,
  racedecline: decline, racedeclinedchallenge: decline,      // RaceDeclinedChallengeRequest is sent as "racedecline"
  racestartanswer: startAnswer, raceendanswer: endAnswer,
  raceendanswermessage: answerMessage, racegetresult: getResult,
};
const handles = action => Object.prototype.hasOwnProperty.call(HANDLERS, action);
const handle = (game, action, params) => HANDLERS[action](game, params.map(v => v ?? ''));

module.exports = { handles, handle };
