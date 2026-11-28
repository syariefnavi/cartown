# Car Town: hidden content (to enable later)

Snapshot of what the game knows about but does not show, and what each piece needs.
Checked 2026-11-27 against `downloaded_games/car_town/catalog/US.xml` and the downloaded assets.

## Summary

| | In the game data | Shows today |
|---|---|---|
| Map / GPS locations (`<locs><loc>`) | 45 | 6 |
| Adventures (`<advlist>`) | 12 | 0 (Route 66 has art + route, but no server side) |

Two reasons something is hidden:

1. **Switched off in the catalog.** Each `<loc>` has `vg` (visible in GPS). The original server had set
   `vg="0"` on 39 locations when this catalog was saved (events over, sponsor deals ended).
2. **No artwork.** Only the art for the visible locations, Route 66 and the shared popups was downloaded.
   Turning a location on without its art gives an empty or broken screen.

## Locations

Columns: `id` (catalog), `t` (catalog type, meaning not confirmed: 0 / 1 / 2), name (locale string `n`),
`vg` (1 = visible), art downloaded.

### Visible now (6)

| id | t | Name | Art |
|---|---|---|---|
| 1 | 0 | High Stakes | yes (town racing) |
| 4 | 0 | Casual Racing | yes (town racing) |
| 6 | 1 | Tony's Pizza | yes, `townracing/environment_pizza_place.swf` (original, from the fbgamesweb mirror) |
| 7 | 1 | Coffee Place | yes, `townracing/environment_coffee_place.swf` (original, from the fbgamesweb mirror) |
| 8 | 1 | Drive-In Movie Theatre | yes, `townracing/environment_drive_in_v5.swf` (original, from the fbgamesweb mirror; its screen reads "More features coming soon") |
| 9 | 1 | Lou's Diner | yes, `townracing/environment_diner.swf` (original, from the fbgamesweb mirror) |

The AI-made backgrounds for these four were moved to `tools/cartown_hd/locations/ai_backgrounds_backup/` (2026-11-27,
the user asked for the original art). Our first download had these files with their pictures missing; the
fbgamesweb mirror has the complete originals, which `/cartown-hd` now serves.

### Hidden: real event / sponsor places (19 names, 21 rows)

Engine garage type in brackets where it is clear from `InteractiveGarage.TYPE_*`.

| id | t | Name | Event / sponsor |
|---|---|---|---|
| 2 | 2 | Doc's Garage | Back to the Future (`TYPE_BTTF_DOCS_LAB`, time travel) |
| 28 | 2 | Doc's Garage (second entry) | Back to the Future |
| 5 | 0 | Daytona 500 Speedway | NASCAR (`TYPE_NASCAR_DAYTONA_GARAGE`) |
| 10 | 1 | Rio de Janeiro | Fast Five (confirmed by the original concept art, see ORIGINAL_DESIGN.md) |
| 11 | 2 | Dom's Garage | Fast & Furious (`TYPE_FAST_FURIOUS_DOMS_GARAGE`) |
| 13 | 2 | Dom's Hideout | Fast & Furious (`TYPE_FAST_FURIOUS_HIDEOUT`) |
| 33 | 1 | Dom's Garage Los Angeles | Fast & Furious Experience (`TYPE_FAST_EXPERIENCE_*`) |
| 34 | 1 | Tej's Garage | Fast & Furious Experience (`TYPE_FAST_EXPERIENCE_TAJS_GARAGE`) |
| 35 | 1 | Parking Garage Race | Fast & Furious Experience (`TYPE_FAST_EXPERIENCE_LOS_ANGELES_RACE_LOCATION`) |
| 36 | 1 | Golf Driving Range | Fast & Furious Experience (`TYPE_FAST_EXPERIENCE_DRIVING_RANGE_TOWN_LOCATION`) |
| 12 | 0 | Indy Garage | IndyCar (`TYPE_INDY_CAR_GARAGE`, `TYPE_INDY_PAVILION`) |
| 14 | 0 | Sunoco Pro-Championship | Pro racing (`TYPE_PRO_RACE_TRACK`, `proracing` requests) |
| 16 | 2 | Pirelli World Challenge Garage | Pirelli (`TYPE_PIRELLI_WORLD_CHALLENGE_GARAGE`), min level 10 |
| 17 | 2 | Junk Yard | Car restoration (`TYPE_CAR_RESTORATION_JUNKYARD`, `carrestoration` requests) |
| 18 | 1 | Junk Yard (second entry) | Car restoration |
| 19 | 1 | Ferrari Experience | Ferrari |
| 20 | 1 | Ferrari Factory Entrance | Ferrari (`TYPE_FERRARI_ENTRANCE`) |
| 21 | 1 | Ferrari Atelier Showroom | Ferrari (`TYPE_FERRARI_ATELIER_SHOWROOM`) |
| 25 | 1 | Ferrari Gallery | Ferrari (`TYPE_FERRARI_GALLERIA`) |
| 26 | 1 | Classiche Restorations | Ferrari (`TYPE_FERRARI_CLASSICHE`) |
| 29 | 1 | Top Gear | Top Gear (`TYPE_TOP_GEAR`) |

### Hidden: not real places (18 rows)

| ids | Name |
|---|---|
| 37–50 | "Coming Soon..." placeholders (14) |
| 3, 22, 27, 30 | no name string (4) |

### Other special garages in the engine with no catalog location

`TYPE_DOCKS`, `TYPE_GAME_SHOW`, `TYPE_GHOSTBUSTERS_GARAGE`, `TYPE_NHRA_LOCATION`, `TYPE_NASCAR_SOCIALSERIES_TRACK`
(+ `_WITH_EMBEDDED_VIDEO`), `TYPE_HONDA_SHOWROOM`, `TYPE_PRIUS_SHOWROOM`, `TYPE_FORD_CANADA_SHOWROOM`,
`TYPE_TOWN_RACING` (used by the visible race spots). These were reached through events / promos rather than the GPS.

## Adventures (`<advlist>`)

| id | Started (sd, UTC) | Route data in catalog | Art downloaded |
|---|---|---|---|
| 1 | 2012-12-14 | no | no |
| 2 | 2013-01-31 | no | no |
| 3 | 2013-03-07 | no | no |
| 4 | 2013-04-12 | no | no |
| 5 | 2013-05-09 | no | no |
| 6 | 2013-06-03 | no | no |
| 7 | 2013-04-23 | no | no (sequence 1, step 1) |
| 8 | 2013-04-23 | no | no (sequence 1, step 2) |
| 9 | 2013-04-23 | no | no (sequence 1, step 3) |
| 10 | 2013-08-01 | no | no |
| 11 | 2013-08-22 | no | no |
| 12 | 2013-09-19 | **yes**: `<advs><adv id="12">`, 201 stops (`<n>`: Start, Normal, Boss, Obstacle, Treasure, Store) | **yes**: `swflib/cdn/static3/adventures/adv-12/` (OnRamp, map slices 1–8, images1, PassportPages) + shared `Adv*Popup*.swf` |

### Route 66 (adventure 12): what is missing

Only the server side. Clicking the ramp sends `advgetadventure [12]`; `cartown_local_server.js` has no case for
it, so it answers `<x es="1"/>` and nothing opens. Login already sends a basic `<advs><adv id><ua …>` from
`state.events`.

Client request classes to answer (read each `onResponse` with
`node tools/cartown_hd/find.js --class <Name>`; real action names show up in `npx pm2 logs fb-games-portal`):

- Open / move: `advgetadventure` (seen in logs), `AdvStartRequest` (reads `<advs><adv><ua sd ed e c n s ucid …>`),
  `AdvNodeAdvanceRequest` (`<ua n s/>` + `<ps>` steps), `AdvNodeCompleteRequest`, `AdvConsumeEnergyRequest`,
  `advopenpassport` (seen in logs)
- Stops: `AdvBossRaceStartRequest`, `AdvBossRaceCompleteRequest`, `AdvObstacleCompleteRequest`,
  `AdvChestCompleteRequest`, `AdvOpenChestRequest`, `AdvBuyChestKeyRequest`, `AdvShopCompleteRequest`,
  `AdvPurchaseItemRequest`, `AdvMilestoneCompleteRequest`
- Energy / currency: `AdvBuyEnergyRequest`, `AdvBuyCurrencyRequest`, `AdvSendEnergyToFriendRequest`
- End: `AdvCompleteRequest`, `AdvGetUserDataForPastAdventuresRequest`

Suggested order: open + move along the route → boss races and obstacles → chests, shop, energy.
Save progress in `data/cartown/state.json` (add defaults in `migrateState`).

## Other hidden features (no server support yet)

- Road Trip (`roadtrip`: GetPassengers, JoinRoadTrip, StartRoadTrip)
- Car Show (`carshow`: CarShowGetList, CarShowVote)
- NASCAR Pro Championship / Social Series (locations 5 and 14): 16 `proracing` requests
  (Join, RacesSearch, StartChallenge/Answer, EndChallenge/Answer, Retry…, GetResult, LeaveTrack, SetFlag…) plus
  `GetNascarUSSDataRequest` and `GetNascarSocialSeriesPortKeyRequest`; catalog `<nsss pk="0"/>` (series off);
  no art downloaded.

The original UI for these is described in `ORIGINAL_DESIGN.md`.

## Custom car graphics (wraps, stickers, "skins")

Back then players could put a full livery on a car: an unfolded 1024×1024 texture ("template", e.g. the fan
skins on CartownSKIN.blogspot) painted onto a 3D model of the car, plus stickers you could move, scale and rotate.
Special event cars (e.g. the Ghostbusters ice-cream truck) were finished cars with a livery already on them.

**Brought back on /cartown-hd (2026-11-28): Edit Car > Graphics (1,000 coins) opens the editor; upload your own
picture, paint with the brush, move / scale / rotate, save. Checked end to end on the RX-3 Race Edition.**
- Catalog: car part 11 (category 3, Graphics) is hidden (`ip="0"`); `server.js` serves HD a catalog with `ip="1"`.
- 3D models: `/cdn/data/6/cars/<id>/lopoly.zip` served from `CarTownAssetServer/LoPoly/` (630 cars).
- Paint templates: `cars/<id>/uvguide.png` from `CarTownAssetServer/uvGuide/` (308), the rest drawn from the model's
  UV layout by `tools/cartown_hd/make_uvguides.py` into `cartown_hd_overrides/uvguide/` (322). Without it the
  editor canvas never zooms to fit and uploads land off-screen.
- Save: `POST /api/game/graphics-upload` (multipart; this runtime sends it as x-www-form-urlencoded, and each picture
  is a `Filename` part + a `Filedata` part). `handleGraphicsUpload` stores 7 pictures (0 = 1024 UV texture, 1-4 garage
  views, 5-6 shop views) as converted SWFs in `data/cartown/ugg/u/<userCarID>_<n>_<view>.swf`, sets the car's `g`
  to 10000+n, charges 1,000 coins. Served at `/swflib/cdn/ugg/u/` (both pages).
- Engine patches: `custom-graphics-png` (save PNG with alpha instead of JPEG + mask), `custom-graphics-part-compose`
  + `-recompose` (each painted part is composed into a plain bitmap by the page helper `__ctGfxPart`; the original
  LAYER/ALPHA/mask sprite drew a grey box and wheel holes for ~2 s after each view change, and nothing for mirrored
  views; mirrored views flip the 3D render about the car's own bounds).
  `custom-graphics-pack-parts`: the editor only drew parts loaded one by one, so the paintable body kit that
  comes inside a body-kit pack (805 original packs) was missing, e.g. the Shelby GT500 front bumper.
- Stickers (2026-11-28): every catalog copy (ours and fbgamesweb's) has empty `<cws/>` and `<sts/>` lists, but
  cartown.fbgamesweb.com still serves the 52 original stickers: `swflib/cdn/ugg/st/1..52.swf` (vector) and
  `cdn/ugg/st/<n>_th.png`. Downloaded with `fetch_real_art.py --stickers`; `server.js` lists them in the HD catalog
  (`<st sid gid="1" so>`) and serves the thumbnails. Checked: the tab shows all 52, a sticker lands on the template
  and on the 3D preview.
- Wraps: the originals were player-submitted designs (`<cw wid cid uid>`, `ugg/s/<wid>.swf`, wid is a string) and
  none survive on any source (fbgamesweb `ugg/s/1..1500` all 404; re-checked 2026-11-28: their catalog now lists the
  52 stickers with gid="0" but `<cws/>` is still empty). Livery UV textures (`ugg/d/<dg>_0`) don't exist either.
  So `/cartown-hd` has its own: `tools/cartown_hd/make_wraps.py` draws 6 designs per car from its 3D model
  (white / black racing stripes, black centre stripe, black lower two-tone, white side stripes, checkers):
  630 cars, 3,780 wraps, `cartown_hd_overrides/swflib/cdn/ugg/s/hd<car>x<n>.swf` (1024 picture, ~130 MB total) +
  `cartown_hd_overrides/ugg/s/hd<car>x<n>_th.png`, index `cartown_hd_overrides/ugg/wraps.json`. `server.js`
  `cartownHdCatalog()` lists them in `<cws>`, the HD `/cdn` route serves the thumbnails. Checked on the Mustang:
  6 thumbnails, a click puts the wrap on the template and the 3D preview; wraps stack as layers (engine behaviour).
- Liveries: view 6 (mirrored shop view) was missing; `--liveries` now fetches `_1.._6` (310 more files).
- fbgamesweb's catalog differs from ours only in shop flags: it sells more body kits (category 4, ip=1) and hides the
  two DeLorean time machines (261, 262).
- "Template" / "Forums" buttons point at the old website.

Original notes (before the above):

Engine (`com.ciegames.cartown.views.editcar.customgraphics.*`, readable with `find.js --class <Name>`):
- `CustomizeGraphics` (screen) + `CustomizeGraphicsMediator`, opened by `DisplayCustomizeGraphicsCommand`.
- `ControlPanel` with tabs: `CarWrapList` (wraps) and `CarStickerList` (stickers); `GraphicsEditor` composes them;
  `transform.TransformManager` = move / scale / rotate tool for stickers; `CarAngles` = view switcher.
- `EditCarDisplay.loadUVMap` → `AlphaImage.downloadImage(userCarID, graphicsID, UVMAP)` → 1024×1024 texture.
- `views.car.ColladaDrawer`: loads `cars/<carID>/lopoly.zip` (low-poly Collada model), puts the texture on it
  (`getTextureFileName`, `updateTextureAngle`) and renders each view.
- `CaptureCarRenders`: renders the finished 3D car at every game angle, so the 2D game shows the custom livery.
- Save: `SubmitUserCarWrapRequest` (+ `DisplaySubmitWrapPopupCommand`,
  `UpdateMoneyAfterCustomGraphicsSuccessCommand`: it cost coins/credits).

Asset URLs it expects (real values from our running game: CACHE_URL `/cdn/`, UGG_USER_URL `/cdn/ugg/u/`):
- wraps `/cdn/ugg/s/<wrapID>.swf`, stickers `/cdn/ugg/st/<stickerID>.swf`
- saved designs: `graphicsID < 10000` → `/cdn/ugg/d/<graphicsID>_<type>.swf` (game-made designs);
  otherwise per user `/cdn/ugg/u/<userCarID>_<graphicsID-10000>_<type>.swf`
- 3D model per car `/cdn/cars/<carID>/lopoly.zip` (note: not under `data/6/`)

In our download: **0** `lopoly.zip`, **0** `ugg/` files, no server case for any of it.

Also missing on the upstream revival (`98-159-97-87.sslip.io`, the source `server.js` proxies missing files
from), checked 2026-11-27 with HEAD requests: `lopoly.zip` for cars 1, 53, 286, 1002, 1636 and `ugg/s`, `ugg/st`,
`ugg/d` samples all return 404, while a normal car file (`/cdn/data/6/cars/1636/angle/basic.zip`) returns 200.
So the revival doesn't have the customisation assets either.

**Found locally (2026-11-27): `CarTownAssetServer/`** (234 MB, ~9,800 files). A fan (TechX, see its
README-CREDITS.txt) found the original Car Town file CDN still online in 2023 and downloaded almost all of it
(wheels and player avatars missing). Relevant here:
- `LoPoly/<carID>_lopoly_dae.zip`: 630 cars (594 in our catalog), each with one `lopoly.dae` (Collada). Served
  to the engine as `/cdn/cars/<carID>/lopoly.zip`, these are the missing 3D models.
- `uvGuide/<carID>_uvGuide<carID>.png`: 308 UV templates, 1024×1024, i.e. the layout a skin must follow.
- `CarCoords/<carID>_coords.xml` (455), `bodykit/` (645 cars, 33 we lack), `Wings/` (275, 32 we lack),
  `Hoods/` (141, 6 we lack), `Basic/` (677 cars, full original SWFs; ours hold 79-byte stubs + converted images),
  `Items/`, `PrizeCars/`, `flatPosters/`, `mysteryBox/`, `mysteryCarUpgrades/`, `SpinningWheels/`, `AvatarStuff/`,
  plus the CarTown / CarTown EX main and preloader SWFs and the downloader's source.
- Not in it: wraps / stickers (`ugg/`), and art for the 89 catalog cars we also lack (probably never on the CDN).

What it would take to bring back:
1. 3D low-poly models: **now available** for 594 catalog cars in `CarTownAssetServer/LoPoly/` (see above);
   serve them (HD-only override) at `/cdn/cars/<carID>/lopoly.zip`.
2. Wrap and sticker files (`ugg/s`, `ugg/st`), or our own: any 1024×1024 template laid out like the car's UV map.
3. Server: store a user's design (`SubmitUserCarWrapRequest`), serve it back under the `ugg/` URLs, give the car
   a `graphicsID`, charge the price.
4. Test on a single car whose model we have.

Cheaper alternative if the models never turn up: make fixed "livery" variants of a car as normal 2D car art
(new `body` layer per view, see ORIGINAL_DESIGN.md → Vehicle art production), i.e. a new car id per livery.

## Broken / generated car art (why some cars look wrong)

Our car art was scraped from the 98-159-97-87.sslip.io revival. Where Car Town's CDN had no file, that revival
**generated** one, and marked it in the converted `library.json` with `"sintetica": {…}`. Found 2026-11-27:
**1,539** generated files in `downloaded_games/car_town/swflib/cdn/data/6/` (list: grep -l '"sintetica"').

| What | Files | Method (`sintetica`) | Looks |
|---|---|---|---|
| Car hoods, angle/front/rear | 581 | `normales_3d` from `cars/<id>/lopoly.zip` | flat, faceted |
| Car body kits, angle view | 156 | `reproyeccion_3d` (front + rear art re-projected on the 3D model) | smeared streaks, e.g. Brian's Supra (1327) |
| Wheels | ~390 + 168 | thumbnail cropped to an ellipse / `generica` flat grey rim | low-res / generic rims |
| Car views + thumbs | 68 | borrowed from mobile "Car Town Streets" 1.0.17 | different style |
| Items, avatar parts, placeholders | ~165 | small helper scripts, aliases, `_vacio.swf` | mostly OK |

Converted images for these live in `downloaded_games/cache/swflib/...` (fetched on demand).

**None of them have an original in `CarTownAssetServer/`**: the generated files are exactly the files that
nobody captured from the CDN (e.g. car 1327 has original body kit front + rear, but no angle). Its `PrizeWheels/`
are 4 KB JPEG thumbnails, not wheel art. So the real art is lost; fixing means better replacements:
- **Car Town Streets (mobile, 2013)**: same cars, higher-res art; the revival already used it for 68 files.
  An APK (archive) could supply proper wheels and parts.
- **Hand / AI repaint per car**: use the original front/rear body kit (in the dump) + the clean original body as
  references to paint the missing angle view. Per-car work; start with the most-seen cars.
- **Hide instead of show**: for some generated hoods the original body already shows the hood, so the generated
  layer could be dropped (check per car; body kits can't, the body has cut-outs where they go).

## Real car art + built-in liveries (fixed 2026-11-27, /cartown-hd only)

- **Source:** cartown.fbgamesweb.com serves real versions of our 1,539 generated files (body kits, hoods, rims)
  publicly at the same `/swflib/...` paths, plus the built-in liveries `swflib/cdn/ugg/d/<dg>_<1..5>.swf`.
- **Fetch:** `python3 tools/cartown_hd/fetch_real_art.py --out downloaded_games/car_town_fbgw/swflib`
  (`--all` = mirror everything we know, `--liveries` = catalog `dg` designs, `--only <path part>` = one car).
  Resumable, ~3 req/s, stops on 403/429; log in `downloaded_games/car_town_fbgw/fetch_log.jsonl`.
- **Serving:** server.js serves `/swflib` for the HD page from `cartown_hd_overrides/swflib`, then
  `downloaded_games/car_town_fbgw/swflib`, then the original download. `/cartown` is unchanged.
- **Status 2026-11-27:** full mirror done: 8,033 assets + 1,550 livery files (9,583 converted assets, 318 MB) in
  `downloaded_games/car_town_fbgw/swflib`, 0 errors. ~164 assets are generated on their site too (mostly car
  thumbnails and items), so no better version exists. /cartown-hd boots with no console errors.
- **Gap found later:** the mirror only fetched paths our first download had. Cars whose angle view / wheels were
  fetched on demand from the old revival (e.g. Falcon XR6 UTE 1392, wheel 3549_a_a) kept generated art.
  `--expected` builds every path the catalog implies (6 base layers × 3 views per car, body kit / wing / hood layers
  per part, 1,444 wheel parts × a_a / i_a / i_b / thumb; ~33k paths) and fetches the ones that exist upstream.
- **Part zips (second cause of holes):** the engine loads car parts from `cars/<id>/<view>/<group>.zip`, whose
  entries are pointer files (`CTLIB1 {"lib": ".../library.json"}`). The old revival's zips point every part it
  lacked to the empty `cars/_vacio.swf`, so real art we downloaded was never asked for (Javelin 1275: no grille).
  `tools/cartown_hd/rebuild_part_zips.py` writes HD-only zips into `downloaded_games/car_town_fbgw/cdn/` pointing
  at real art where it exists (3,618 pointers fixed); server.js serves them to /cartown-hd. Re-run it after any
  new download.
- **Totals after `--expected` (2026-11-27):** 20,685 converted assets in the new copy (688 MB), ~1,180 of them
  generated on their site too (no better version exists). /cartown-hd boots with no errors or failed files.
- **Liveries:** 311 cars have a built-in design (catalog `dg`, 310 distinct). The engine skipped them (it only
  loaded the "wrap" layer for player designs >= 10000); engine patch `car-default-livery` loads any non-zero id.

## Gameplay videos (how each part really worked)

Channel: https://www.youtube.com/@cartown7976/videos (18 videos, uploaded about 12 years ago). Watch the one for a
feature before building it: screens, order of popups, rewards, what each click does.

| Video | Length | Covers (our ids / names) |
|---|---|---|
| [Car Town - Beginning](https://www.youtube.com/watch?v=2xXCu_irjVA) | 3:07 | first-time tutorial, start of the game |
| [Car Town - Level Up!](https://www.youtube.com/watch?v=U4sYsAcPi1w) | 4:20 | levelling up, rewards |
| [Car Collections](https://www.youtube.com/watch?v=YKpXH2-zwbo) | 3:13 | car collections (`<ccls>`, collection rewards) |
| [Street Racing](https://www.youtube.com/watch?v=wros34AAEAY) | 1:01 | town / street racing (visible locations 1, 4, 6–9) |
| [Ferrari Racing with all cars](https://www.youtube.com/watch?v=BiTjXCrLW4A) | 8:32 | Ferrari locations 19–21, 25, 26 (racing) |
| [Ferrari Collection (cars, items, spinning Mystery Boxes)](https://www.youtube.com/watch?v=9UAzH6WPDd8) | 4:23 | Ferrari collection, Ferrari mystery boxes |
| [Fast and Furious Experience (all locations, mini games)](https://www.youtube.com/watch?v=F4eSa86fHJg) | 3:42 | Fast & Furious Experience: 33 Dom's Garage LA, 34 Tej's Garage, 35 Parking Garage Race, 36 Golf Driving Range |
| [Pirelli World Challenge](https://www.youtube.com/watch?v=lwurbPiwLRY) | 0:45 | 16 Pirelli World Challenge Garage |
| [The Docks](https://www.youtube.com/watch?v=ozVUgDgazyA) | 0:27 | `TYPE_DOCKS` (no catalog location) |
| [Doc Brown (Back To The Future Garage)](https://www.youtube.com/watch?v=v590wxmM-4M) | 0:45 | 2 / 28 Doc's Garage |
| [Top Gear](https://www.youtube.com/watch?v=Tn6PBkXLdJs) | 0:31 | 29 Top Gear |
| [Ghostbusters](https://www.youtube.com/watch?v=47WT-Sm-CUc) | 2:16 | `TYPE_GHOSTBUSTERS_GARAGE`, catch-ghosts mini game |
| [Junk Yard (including Master Mechanic)](https://www.youtube.com/watch?v=qc6Q18-iOGc) | 1:41 | 17 / 18 Junk Yard, car restoration |
| [Indianapolis Motor Speedway (Pavilion, Garages, Pitstop, Race win)](https://www.youtube.com/watch?v=Mxkbl1Xvlc0) | 3:02 | 12 Indy Garage, `TYPE_INDY_PAVILION` |
| [Daytona International Speedway (Garages, Win)](https://www.youtube.com/watch?v=_yuRgrIznvI) | 2:02 | 5 Daytona 500 Speedway (NASCAR) |
| [NHRA Dragstrip (Garages, Loss and Win)](https://www.youtube.com/watch?v=wyC42_se-zQ) | 1:37 | `TYPE_NHRA_LOCATION` (no catalog location) |
| [Game Show (Winning Daily Jackpot)](https://www.youtube.com/watch?v=rQKOgd2-LmU) | 2:02 | `TYPE_GAME_SHOW` (no catalog location) |
| [2011 Ford Fusion #21 Trevor Bayne Motorcraft](https://www.youtube.com/watch?v=ZTnDn36L664) | 1:17 | a single car (NASCAR Ford Fusion) |

Not covered by a video: Route 66 / adventures, Rio de Janeiro + Dom's Garage / Hideout (Fast Five), Sunoco
Pro-Championship (14), Road Trip, Car Show.

## How to enable a location later

1. **Get its art.** Find the location's SWF(s) (archive / old CDN mirror). Put converted assets under
   `cartown_hd_overrides/swflib/...` (served only to `/cartown-hd`), like the location backgrounds in
   `tools/cartown_hd/locations/`.
2. **Make it visible.** Set `vg="1"` on its `<loc>` in the catalog the client loads. Prefer an HD-only copy
   of `US.xml` served through the overrides, so `/cartown` keeps the original.
3. **Add server support** for whatever it does (races, restoration, pro racing…) in `cartown_local_server.js`,
   checking the request classes' `onResponse` for the reply format.
4. Test on `/cartown-hd` in a separate tab, then check `/cartown` still loads.
