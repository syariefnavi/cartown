// Car Town photos: the Picture button > "Publish a photo!" > Post!
//
// The engine (PublishPhotoCommand) posts the garage picture the way it did on Facebook: a Graph API photo upload,
// POST /me/photos, which reaches us as /api/social/graph/me/photos. The body is the old AS3 Facebook library's
// multipart: parts message (the caption), fileName, contentType, then the JPEG after `filename="Car Town Photo"`,
// boundary "-------", and no Content-Type header (so it gets its own body reader here).
//
// We keep the picture under data/photos/<player>/<random>.jpg and answer its https address; the game page
// (public/index.html) passes it to wkwk.fun's share dialog, which asks the player before posting it to their feed.
// The pictures are public by their (unguessable) address so the feed can show them. Limits: JPEG only, 3 MB, 20 a day
// per player, the newest 30 kept.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cfg = require('./config');

const DIR = path.join(cfg.DATA, 'photos');
const MAX_BYTES = 3 * 1024 * 1024;
const PER_DAY = 20;
const KEEP = 30;

function parseUpload(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 100) throw new Error('empty upload');
  const fileAt = buf.indexOf('filename=');
  if (fileAt < 0) throw new Error('no picture part');
  const start = buf.indexOf('\r\n\r\n', fileAt);
  if (start < 0) throw new Error('no picture data');
  const from = start + 4;
  if (!(buf[from] === 0xff && buf[from + 1] === 0xd8 && buf[from + 2] === 0xff)) throw new Error('not a JPEG');
  const end = buf.lastIndexOf(Buffer.from([0xff, 0xd9]));
  if (end <= from) throw new Error('JPEG has no end');
  const jpeg = buf.subarray(from, end + 2);
  if (jpeg.length > MAX_BYTES) throw new Error('picture too big');
  const head = buf.subarray(0, fileAt).toString('utf8');
  const m = head.match(/name="message"\r\n\r\n([\s\S]*?)\r\n-{3,}/);
  const message = m ? m[1].replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300) : '';
  return { jpeg, message };
}

function save(userId, buf) {
  const uid = String(userId);
  if (!/^\d+$/.test(uid)) throw new Error('bad player');
  const { jpeg, message } = parseUpload(buf);
  const dir = path.join(DIR, uid);
  fs.mkdirSync(dir, { recursive: true });
  const files = fs.readdirSync(dir).filter(f => /^[0-9a-f]{32}\.jpg$/.test(f))
    .map(f => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
  if (files.filter(x => x.t > Date.now() - 86400000).length >= PER_DAY) throw Object.assign(new Error('daily limit'), { status: 429 });
  const name = crypto.randomBytes(16).toString('hex') + '.jpg';
  fs.writeFileSync(path.join(dir, name), jpeg);
  for (const old of files.slice(KEEP - 1)) { try { fs.unlinkSync(path.join(dir, old.f)); } catch (e) { /* gone */ } }
  return { name, message, bytes: jpeg.length };
}

function routes(app, { needUser }) {
  // before the generic /api/social/* handler; the body has no Content-Type, so read it whatever it says
  app.post('/api/social/graph/me/photos', needUser, express.raw({ type: () => true, limit: '4mb' }), (req, res) => {
    try {
      const { name, message, bytes } = save(req.userId, req.body);
      const origin = (cfg.PUBLIC_ORIGIN || `${req.protocol}://${req.headers.host}`).replace(/\/$/, '');
      const url = `${origin}/photos/${req.userId}/${name}`;
      console.log(`[photos] player ${req.userId} saved ${name} (${Math.round(bytes / 1024)} KB)`);
      res.json({ id: name.slice(0, -4), post_id: name.slice(0, -4), url, message });
    } catch (e) {
      console.warn('[photos] player', req.userId, e.message);
      res.status(e.status || 400).json({ error: { message: e.message } });
    }
  });
  app.get('/photos/:uid/:file', (req, res) => {
    const { uid, file } = req.params;
    if (!/^\d+$/.test(uid) || !/^[0-9a-f]{32}\.jpg$/.test(file)) return res.status(404).end();
    res.sendFile(path.join(uid, file), { root: DIR, maxAge: '30d', immutable: true, dotfiles: 'deny' }, err => {
      if (err && !res.headersSent) res.status(404).end();
    });
  });
}

module.exports = { routes, parseUpload };
