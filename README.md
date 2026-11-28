# Car Town HD

The original Car Town (Cie Games, 2010) engine with the HD / widescreen fixes, on its own server, played through
[wkwk.fun](https://wkwk.fun) (login, friends, sharing). One folder, one Node process.

```
server/      the game server (Express)
  index.js     routes, sessions, security, asset serving
  game.js      game rules, one instance per player (ported from the restoration workspace)
  store.js     accounts (wkwk.fun id -> game id) and saves, data/users/<id>.json
  wkwk.js      wkwk.fun launch tokens + friends API
  social.js    the game's Facebook-style friends API, answered from wkwk.fun
  catalog.js   the catalog the game downloads (+ wraps, stickers, event switches)
  events.js    event / feature switches (admin page)
  payments.js  top-up (provider pluggable, off by default)
  locales.js   extra languages (Indonesian)
engine/      engine patches (applied in memory to assets/engine/car_town_engine_bundle.js at start)
public/      game page, login page, top-up page, admin page
tools/       build-assets.js, check.js, the asset tools (converters, wraps, wheels, locations), test kit
docs/        notes: hidden content, art status, original design and feature specs
assets/      all game art the server serves (built from source/ by tools/build-assets.js, not in git)
source/      raw art layers the build merges (not in git; copyrighted art):
  original/    the first download of the game (engine, catalog, cdn, swflib, packs, css, js) - never edit
  upstream/    files fetched later from the upstream copy of the game
  mirror/      a later mirror of the game's art (real art where the first download had stand-ins)
  cdn-dump/    the original CDN dump (3D models, paint templates, item art, part zips)
  overrides/   our own HD art (converted items, wraps, paint templates, locations, wheels) - wins over the rest
  locales/     extra languages;  images/  logo
data/        saves, accounts, settings, orders, secrets (not in git; back it up)
archive/     the old multi-game workspace's Car Town files, kept for reference (not in git)
```

Everything Car Town is in this folder (`docs/MOVED_FROM_SCRAPPER.md` lists what came from the old multi-game
workspace). `source/` and `assets/` share files through hard links, so the art takes its space once.

## Run

```bash
npm install
cp .env.example .env        # fill in PUBLIC_ORIGIN and WKWK_GAME_SECRET
npm run check
npm start                   # or: pm2 start ecosystem.config.cjs
```

Local development without wkwk.fun: `npm run dev` (adds a "Dev login" button; never in production). On this Mac
the game runs under pm2 as `cartown-hd` on http://localhost:3100 with `DEV_LOGIN=1` in `.env`; the games portal on
localhost:3000 links here. The old single-player save is the dev player `brokbrok4000`.

Art: tools write into `source/` (mostly `source/overrides/`), then `node tools/build-assets.js` refreshes `assets/`
(hard links; `--copy` for real copies). `node tools/compare-premerge.js` checks that `assets/` serves exactly what the old multi-game
server's /cartown-hd page served. Deploy by copying the folder without `source/` and `archive/` (rsync turns
the hard links in `assets/` into files).

Keep it to **one process**: saves are kept in memory and written to `data/` (no cluster mode).

## wkwk.fun setup

1. In wkwk.fun's `.env`: `WKWK_GAME_SECRETS={"cartown":"<same long random string as WKWK_GAME_SECRET here>"}` and
   `NEXT_PUBLIC_GAME_ORIGINS=https://cartown.example.com` (this game's address).
2. Add the app on wkwk.fun with slug `cartown` and embed URL = this game's address.
3. Players open wkwk.fun → Games → Car Town. The play page gives the game a 2-minute launch token; the game
   turns it into its own session cookie. Friends = the wkwk.fun people the player follows who also play.

wkwk.fun pieces this needs (in that repo): `src/game-sdk/` (per-game secrets, `GET /api/games/sdk/friends`),
`auth.service.createGameLaunchToken(userId, app)`, and the play page bridge in
`client/src/components/apps/EmbedPlayLayout.tsx` (launch token, share with confirmation, friends, top-up).

## Admin

`/admin` with the admin token (`ADMIN_TOKEN`, or `"admin"` in `data/secrets.json`): event switches (Route 66,
places, mystery boxes, graphics editor, wraps, stickers, town races) and top-up orders. `GET /api/admin/players`
lists accounts.

## Top-up

`PAYMENT_PROVIDER=off` (default) shows the packages but sells nothing. `manual`: players create orders, you
approve paid ones on `/admin`. A gateway (Xendit, wkwk.fun wallet, …) is a module in `server/providers/<name>.js`
exporting `create(order) -> { payUrl }` and `verifyWebhook(req) -> { orderId, paid, amount }`; its webhook URL is
`/api/topup/webhook/<name>`. Packages: `data/topup.json`.

## Security notes

- Everything except the login page needs a session: the engine, every picture and the API.
- Session cookie: HMAC-signed, HttpOnly, `SameSite=None; Secure; Partitioned` on https (needed inside the iframe).
- State-changing requests must come from this origin (Origin check); the page may only be framed by wkwk.fun.
- Rate limits per IP/player; a daily asset budget per player (`DAILY_ASSET_LIMIT`, default 60000) against
  scraping, logged to `data/scrape.log`.
- Prices, rewards and timers are decided by the server (paid items need ownership, race prizes are capped).
- Put it behind HTTPS (nginx / Caddy / Cloudflare) and back up `data/`.
