---
name: cartown-hd
description: Playbook for Car Town HD (/Users/rep/Documents/apps/cartown-hd, its own server on localhost:3100) — sharper rendering, widescreen layout, engine bug fixes, game-server RPC fixes, art/asset work, and adding cars/events/features — on the original transpiled AS3 engine. Use for any Car Town display, HD, widescreen, crash, popup/HUD position, reward/RPC, asset, or "make it better" work, and before testing Car Town in the browser.
---

# Car Town HD playbook

Car Town runs as a transpiled ActionScript 3 engine (one 25 MB minified bundle) drawing on a
2D canvas. There is one Car Town: Car Town HD, the original engine plus our fixes, in ONE folder,
`/Users/rep/Documents/apps/cartown-hd` (since 2026-11-28; the old `/cartown`, `/cartown-hd` and Pixi pages in the
multi-game "scrapper" workspace are gone and redirect to it). Players log in through wkwk.fun; on this Mac use
"Dev login" (`DEV_LOGIN=1` in `.env`). The local save of the old single-player game is player `brokbrok4000` (id 4506).

## Where things live (all paths relative to cartown-hd/)

| What | File |
|---|---|
| Game page: quality, widescreen layout, HUD pinning, camera, popup covers, scene side panels, settings dialog, wkwk.fun bridge | `public/index.html` (the `HD widescreen layout` block) |
| Engine patches applied in memory to the engine | `engine/patches.js` (list of `{id, why, from, to}`) |
| Routes, sessions, security, asset serving | `server/index.js` |
| Game rules (RPC actions, login XML, rewards), one instance per player | `server/game.js` → `handleGameCall` switch; saves `data/users/<id>.json` (`server/store.js`) |
| Catalog served to the game (+ wraps, stickers, event switches) | `server/catalog.js` from `assets/catalog/US`; event switches `server/events.js`, `data/events.json` |
| Original catalog / engine (READ ONLY) | `source/original/catalog/US.xml`, `source/original/car_town_engine_bundle.js` |
| Game art the server serves (built, never edit by hand) | `assets/` ← `node tools/build-assets.js` merges `source/*` |
| Raw art layers (lowest first): upstream cache, original download, mirror, our HD art | `source/upstream`, `source/original`, `source/mirror`, `source/overrides` (+ `source/cdn-dump` = original CDN dump: 3D models, paint templates, item art) |
| Asset tools (converters, wraps, wheels, part zips, locations, fetchers) | `tools/*.py`, `tools/*.js`; they write into `source/`, then run `tools/build-assets.js` |
| Code search helpers | `tools/find.js`, `tools/deob.js` |
| Health check (patches apply, engine parses, assets present) | `npm run check` |
| Browser test kit | `tools/testkit.js` (`window.ctTest`, served at `/dev/testkit.js` with DEV_LOGIN) |
| Hidden locations / adventures, what each needs to be enabled | `docs/HIDDEN_CONTENT.md` |
| Original art & UI style (artist's ArtStation; read before making new art, icons or popups) | `docs/ORIGINAL_DESIGN.md` |
| Original feature specs (buy car, races, edit car, garage, missions, workers) | `docs/original_specs/` |
| What came from the scrapper workspace, and the old files kept for reference | `docs/MOVED_FROM_SCRAPPER.md`, `archive/` |

Server: pm2 app `cartown-hd` on port 3100 (`ecosystem.config.cjs`, settings in `.env`). Restart after editing
`server/*.js`: `npx pm2 restart cartown-hd`. Logs: `npx pm2 logs cartown-hd --nostream --lines 80`. Editing
`engine/patches.js` or `public/*.html` needs no restart (the engine rebuilds when the patch file changes; reload the page).
After changing anything in `source/`, run `node tools/build-assets.js` (hard links, fast when little changed).
The multi-game portal (`../scrapper`, pm2 `fb-games-portal`, port 3000) only links here (`CARTOWN_URL`).

## Golden rules

1. Never modify `source/original/*`. Engine changes go in `engine/patches.js`; new or fixed art goes in
   `source/overrides/` (then build-assets).
2. All Car Town work happens in this folder; nothing Car Town goes back into scrapper.
3. Back up a save before any test that changes it, restore after (the server keeps saves in memory: stop it or
   restart it after restoring): `cp data/users/4506.json "$SCRATCH/save.bak"` … copy back, `npx pm2 restart cartown-hd`.
4. Copy behaviour and numbers from the original (live values, class code, catalog), never by eye.
5. Done means verified: `npm run check` passes AND the change was seen in the browser.

## Mystery boxes (server)

Real action names (from pm2 logs): `buymysterybox` [packageLevel, x, y, 0, floor] → `<x es gv uiid cid/>`;
`setspinstatemysterybox` [uiid, spin]; `claimmysterybox` [uiid] → `<x es cid ucid lp pc xpe gv/>`; respin is
probably `respinmysterybox` (accepted, not yet seen in logs). Boxes come from catalog `<myss><mys id itid cp rsp
cids/>` and are sold for credits. Unopened boxes persist in `state.mysteryBoxes` and go to login as `<mbts><mbt/>`.

## Choosing where a fix goes

- **Crash / wrong numbers after an RPC** (reward, purchase, login popups): usually the local server
  answers wrong. Unknown actions fall to `default: <x es="1"/>`, which the client reads as success
  with missing fields → nulls → crash. Read the request class's `onResponse` to see the attributes it
  needs, then add a `case` in `handleGameCall`. `es="0"` = "nothing to do" (client stays silent for most
  requests). Persist state in the player's save (add defaults in `migrateState`); state the client must
  know at login goes into `generateLoginXml` (e.g. finished collections as `<ccl id/>`).
- **Engine bug / startup-order crash / layout math inside the engine**: a patch in `engine/patches.js`.
- **Position / size / dimming / camera in widescreen**: usually the page layout code in
  `public/index.html`; only patch the engine if the engine computes it from `STAGE_WIDTH` or stage mouse coords.

## Reading engine code

```bash
node tools/find.js --class ShowGarageValueTierLevelUpCommand   # whole class, readable
node tools/find.js 'giveStandardRewards(e){' --ctx 600          # text search + raw match count
```
Strings in the bundle are hidden as `_0x005216[n]`; `find.js` shows them resolved. A patch `from` must
be text that exists in the RAW bundle (find.js prints the raw match count; it must be ≥ 1). Text with
event/attribute names usually differs between readable and raw; anchor on nearby identifiers instead.
Useful constants: stage is 760×700 (`GameBase.STAGE_WIDTH/HEIGHT`, minified `Ci.`), play area 467 tall,
zoom levels `[.26,.4,2/3,1]`. Request classes: `remoteCallName` is null; the action name is the class
name lowercased minus `Request` (e.g. `CarCollectionRewardRequest` → `carcollectionreward`; confirm in pm2 logs).

## Adding an engine patch

1. `find.js` the target, copy the exact raw text into a new entry in `engine/patches.js` with an `id`
   and a one-line `why`. Keep `from` short but unique (check the match count).
2. `npm run check` → every patch applies, the engine builds. If it fails, the server serves the unpatched
   engine; usually an unbalanced `)` from cutting a comma expression.
3. Reload http://localhost:3100 and check the behaviour.

## Widescreen model (how the HD layout works)

- `CT_UI_SCALE = min(h/700, w/760)`; patched engine draws noScale mode at that scale, so the stage is
  700 tall and `stageWidth = w / scale` (≥ 760).
- `CarTownMain.x = (stageWidth − 760) / 2` centres the original 760 box. Everything the game draws
  in box coordinates (popups, races, Buy Car) stays correct.
- Pinned HUD pieces (`PIN_LEFT` / `PIN_RIGHT` sets) move by ∓(half − `HUD_INSET_X`), and the `Hud` / `CarTownControls` containers move down by `HUD_INSET_Y` (user wanted space from the edges and the page header); `pinX` compares with a 0.5 tolerance
  because the engine rounds x (twips). Without that, pieces drift off-screen every tick.
- Full-screen covers (plain filled rects ≥ 740 wide, in `PopupContainer` or stage-level popup layers)
  get stretched to the stage width and pulled to x = −half.
- Scenes (extra `CarTownMain` children like `BuyCar`, or non-town pages inside `GameBase` like
  `RaceAFriendPage`) get dark side panels (`updateSceneCurtain`). New scene types are detected
  automatically if they are not in `MAIN_FIXED` / `GAMEBASE_FIXED`. `STRETCH_BG` scenes (`BuyCar`,
  `EditCar`) instead stretch their 760x700 backdrop over the whole stage (`stretchSceneBg`; Edit Car's is the
  vector `EditBG`), and `completeShopFloor` mirrors in the cut-off left end of the 460x74 floor ellipse.
- Camera: `keepTownInView` keeps the town floor covering the view once the camera is still;
  `limitZoomOut` turns the lowest reachable zoom step into the exact zoom where the current map's
  background (town, friend garage, location: all 3000 wide) fills the view, so the map edge never shows
  (16:9 → 44%, 21:9 → 58%). It rewrites `GameBase._zoomLevels` from the original steps every tick.
- Tall screens (portrait phones, tall windows): stage is 760 wide and taller than 700. `pinY` pushes
  main-level `PIN_BOTTOM` pieces (`BottomNav`) down by `CT_EXTRA_H = stageHeight − 700`. Popups and the
  rest of the HUD stay in the top 700. Minimum UI scale is 0.4 so a 375 px phone still gets the full 760 width.
- On tall screens, popups in `PopupContainer` already centre on the full stage height (the game uses
  stageHeight). Scenes (`BuyCar`, GameBase pages) are moved down by `CT_EXTRA_H / 2` in
  `updateSceneCurtain`, with dark panels above and below. `NO_VCENTER` (`EditGarageFrame`,
  `EditGaragePanel`) stays put: it is a frame around the live garage. Races (`RacingPage`) are untouched.
- The in-game fullscreen button (`BtnFullScreen`) sets `stage.scaleMode = showAll`, which drops widescreen.
  `keepWidescreenMode()` (runs every layout tick and on `fullscreenchange`) restores noScale + TL while
  the saved mode is widescreen. Real fullscreen can't be triggered in the Browser pane; simulate it by making
  `#game` `position:fixed; 100vw×100vh` and setting `showAll`.
- No mouse-wheel zoom on the HD page (user wants the in-game + / − buttons only); the wheel stays with the
  engine for list scrolling.
- The engine's sound on/off button floats bottom-right unless the page has `#ct-audio-slot`; the HD header
  provides one (it used to cover the bottom HUD on phones).
- Same bug family, other disguises: code that reads `_gameBase.mouseX/Y` (GameBase coords) into a variable
  named `…Global` and then uses it as a stage point, or that calls `globalToLocal(obj.x, obj.y)` on an object
  that lives in GameBase. Floor drag (buy car, mystery box, Edit Garage moves) needed three patches:
  `drag-point-hittest-global`, `drag-point-tile-global`, `drag-drop-to-gamespace`. Test drags by recording the
  object centre DURING the drag and AFTER the drop; they must match each other and the pointer.
- Fonts: `__ctFontStack` rules with a third item `true` replace the font outright (Arial Black →
  DomDiagonal Bold, so popup titles match the rest of the UI).
- Anything the engine places with `stage.mouseX/Y` while living inside the shifted box will be off
  by `half` (the hover tooltip was); fix with `parent.mouseX/Y` in a patch.

## Phones (bigger HUD on touch screens)

- `touchBoost()` in public/index.html (the `Phones:` block): coarse pointer + short screen side <= 520 CSS px (+ widescreen,
  not the beginner tutorial) -> B = clamp(0.76 / CT_UI_SCALE, 1, 1.6), ~1.5 on phones. Desktop (fine pointer) takes the
  old code path untouched. `localStorage.cthd_touch_ui = 'on' | 'off'` forces it (before/after shots at one size).
- The game area keeps its scale; only HUD containers/pieces are scaled and placed with `pinMap(o, axis, a, b)` (o = a*base+b,
  base = where the game puts it, rebased like pinX/pinY) and `pinScale`. `touchReset` puts everything back if it turns off.
- Landscape: Hud + CarTownControls scaled B from the top-left, pieces on the screen edges, tray 1.7x more. BottomNav scaled
  B, bottom edge on the screen bottom, centred or right of the left HUD column (`bottomBarLeft`). The bigger bar hides more
  town: `CT_VIEW_PAD_B` + patch `map-drag-bottom-pad` let the map scroll up that much further (0 on desktop).
- Portrait: the bar's frame and friends list fill the width and stay; its button row (strip, tab, GPS, place label,
  LocationButtons) grows with `growRow` (~1.4x, width-limited), indicators go above it on the right, Picture + tray move
  under the fuel gauge.
- Popups: PopupContainer is scaled to fit (bounds = what is drawn, opaque part of pictures; a Route 66 car picture has
  lots of transparent space). Only the container's SCALE changes; the shift goes on its popups. The game places a new
  popup by subtracting its parents' x/y, so shifting the container pushed the next popup off centre. Close buttons
  (IconButton drawing UISymbolClose) 1.5x. Roxy (AdventuresTutorialContainer) follows the popup in landscape.
- Route 66: resources bar + tray + prize badges top-left, countdown top-right (the engine put it at stageWidth-172 inside the
  box: off-screen on wide screens), friends bar + GO! as one bottom group; portrait: passport/chest/luggage row via
  growRow (its mask is a sibling Sprite, scaled with it) and GO! above it on the right.
- Settings dialog (HTML): `@media (pointer: coarse)` makes its buttons 40 px tall.
- Not changed: scenes (Buy Car, Edit Car, Edit Garage panel, races) keep the game scale; portrait friends cards stay
  35x51 px. The runtime already snaps a touch that misses by 8-16 px to the button there (InputManager.touchSlop).
- Testing: the Browser pane emulates touch only below 768 px width (mobile preset; 740x360 for landscape); its own clicks
  arrive as MOUSE pointers. Synthetic touch: PointerEvent from a blank iframe with pointerType 'touch' (stub
  `canvas.setPointerCapture`, a fake pointer can't be captured). Touch drags must be slow (~30 moves over 1.2 s) or the
  map drag starts after the moves. Test on a copy of data/ (second server, `CT_DATA`, port 3105, 127.0.0.1 origin so the
  cookie is separate). Desktop check: every HUD button's stage bounds identical before/after.

## Languages (EN / ID)

- The engine reads boot flashvar `loc`; the HD page sets it from the EN | ID switch (`cthd_lang` in
  localStorage) and reloads. `en_US`/`es_ES` ship with the game (`cdn/locale/<loc>`, zlib XML).
- Extra languages live in `server/locales.js` (`EXTRA_LOCALES`): base locale + overlay
  `source/locales/<loc>.json` = `{ bundle: { strId: text } }`. Untranslated strings stay English.
  Fonts/images reuse the base locale. `tools/locale.js merge` writes the same file the server reads (hard link); a new
  language file needs `tools/build-assets.js`.
- Workflow: `node tools/locale.js export id_ID <Bundle…> --out f.json` → translate →
  `merge id_ID f.json` → `check id_ID` (must say OK) → `stats id_ID`.
- Rules: keep every `{placeholder}`, `&#10;`, `&lt;tag&gt;` and `&amp;` exactly; DROP English
  word-form placeholders (`:possessive`, `:person`, `:objective`, `:pluralise`, `genderselect`) and
  use "-nya" / the name / no plural instead (check allows that). Keep car, brand and place names.
  Indonesian runs longer than English: keep labels in small boxes (sort menus, buttons) about as long
  as the English, and look at the screen after translating a bundle.
- Translated so far: `Base`, `DailyRewards` (see `stats`). Some labels are images (e.g. "Reset Floor").

## Location backgrounds (Town Racing hot spots)

- Lou's Diner, Coffee Shop, Drive-In and Pizza Shop scenes are one 3000×2200 bitmap each
  (`swflib/cdn/static3/townracing/environment_<loc>.swf`). The originals are lost; what loads is a
  flat stand-in from the upstream cache (`source/upstream/swflib/...`). Cars park on the row
  markers (`rowNStart`/`rowNEnd`) in that swf's library.json, so new art must keep the lot there or
  the markers must move.
- Our art: `source/overrides/swflib/<same path>` wins over every other layer when `tools/build-assets.js` builds
  `assets/`.
- Install new art: `node tools/locations/install.js <diner|coffee_place|drive_in_v5|pizza_place> <image>`
  (resizes to 3000×2200, writes the override), then `node tools/build-assets.js` and reload. Rows:
  `tools/locations/rows/<loc>.json` → `install.js <loc> --rows-only`. Undo: `install.js <loc> --remove`. (The old
  drag-to-align preview page is kept in `archive/scrapper/public/cartown_hd_location_preview.html`; it needs a server
  that serves it.)
- Gemini prompts + reference art: `tools/locations/gemini/PROMPTS.md` (run in Antigravity's agent;
  its agentapi needs an in-app CSRF token, so it can't be driven from here).
- The engine requests `library.json.bin`; the server maps it to `library.json`. Drive-In: `rows/drive_in_v5.json` hides the old `movie`/`ticketOffice` placements
  (their art is in the new background); the game adds a 40% dark "night" layer there on purpose.
- `frameLocationOnce` in public/index.html frames each location once its 3000×2200 background has
  loaded (the game opens them on the lower part, hiding the building).
- Installed 2026-11-26: Gemini art for all four (`tools/locations/gemini/*_v1.png`).
- In game: GPS button → Hot Spots tab → location icon.

## Performance (lag over long sessions)

Target: render < 10 ms/frame at Sharp. Measure with `window.__ctRenderStats` and the JS Self-Profiling API
(the page needs the response header `Document-Policy: js-profiling` for `new Profiler({sampleInterval:10, maxBufferSize:1e5})`;
the old server sent it, server/index.js does not yet).
- Hot spot found: the grass border surface (`kind === "grass"`) filled with a bitmap pattern every frame
  (~20–60 ms at HD). Patch `grass-border-cache` routes it through `__ctGrassCache` in the page, which
  re-renders only when canvas size / transform / alpha change. A/B: 61.6 ms → 6–7 ms per frame.
- `createPattern` was called ~800×/s: patch `bitmap-fill-pattern-cache` + `__ctPattern` (WeakMap keyed by
  bitmap version + repeat) → 0/s.
- The engine spams `console.error` debug traces (`[CT-GARAGE-V55]`, login traces, car-part "no coords").
  With DevTools open these pile up and slow the tab; the `quiet-*` patches silence them. Silence new
  spam the same way (replace the call with `(()=>{})(`), never by deleting code.
- Measuring gotcha: the Browser pane throttles a hidden tab (`document.visibilityState === 'hidden'`),
  so frame times jump to ~190 ms after a few minutes. Check visibility before calling it a regression.
- Ground textures are NOT original art: the engine file carries a local add-on (`__ctLocalGarageTerrain`,
  embedded WebP map/grass/parking/road). The game turns it off by default (patches `terrain-off-*`,
  `__ctTerrainOff` / `ctSetTerrain('original'|'textured')`, settings buttons, localStorage `cthd_terrain`).
  Original ground renders in ~1 ms/frame vs ~11 ms textured.
- GPU cost is invisible to JS timings: check `ctTest.fps()` (browser frames) and count `flashPlayer.render`
  calls per second (game caps at 30). If JS is mostly idle but fps drops, it's the GPU. Example: Sharp
  forced `imageSmoothingQuality = 'high'` on every draw → 3200px canvas fell to ~17 fps; 'medium' = 30 fps,
  same look in a 4× close-up. Don't reintroduce 'high' on the main canvas.
- Pausing the game in a test: `flashPlayer.running = false` stops the loop; restart with
  `flashPlayer.running = false; flashPlayer.start()` (setting running = true alone does nothing).
- Camera drag felt laggy: MapDragManager only moved the camera every 67 ms (patch `map-drag-no-throttle`), and the
  game renders only on its 30 fps tick. The page now calls `flashPlayer.render()` on display frames whenever
  GameSpace x/y/scale changed (capped ~60/s). Rendering never advances animations; ticks stay at 30.
  `gb.isDraggingMap` is NOT reliable from the page (the drag manager sets it on another object).
- A/B a cache by setting its `window.__ct…` hook to null (the patch falls back to the raw path).

## Portraits

`FriendPicture` (above customer cars, leaderboards) used a brown `UIPictureBg` frame, black inside when
`_picSquare` is empty. Patches `friend-picture-nopic-hook` (in `getPicture`) and `friend-picture-loaded-hook`
(after the photo loads) call `globalThis.__ctNoPic(fp)`. The page hides the brown frame and uses the friends-bar art
(`new FriendListSpriteGfx().getChildByName('picture')`): one copy under the photo (background + "?" silhouette,
shown only with no photo) and one above it (grey-blue `frame` only). The photo is fitted to the `picContainer` opening.

## Opening a popup by hand (for testing)

```js
let sd, umm, ed; ctTest.walk(ctTest.stage(), o => { try {
  if (!sd && o.staticData) sd = o.staticData; if (!umm && o.userModelManager?.self) umm = o.userModelManager;
  if (!ed && o.eventDispatcher?.dispatchEvent) ed = o.eventDispatcher; } catch (e) {} }, 22);
ed.dispatchEvent(new IPopupEvent(IPopupEvent.ADD_POPUP_TO_QUEUE, new TestDriveCarPickerPopup(sd.carTrialList, 3, umm)));
```
Popups queue: one already open (or queued by the game, e.g. the tutorial Test Drive) shows first. Test Drive:
patches `testdrive-box-hook` / `testdrive-cars-hook` align the white panel to the header and centre the cars;
the tutorial variant offers only cars 85 and 267 by design.

Friendly Racing "Invite Friends!" cards (`InviteFriend`, made in `FriendRaceScroller.addInviteSprite`) had a
black picture panel: patch `invite-friend-pic-hook` → `__ctInvitePic(card)` swaps in the same "?" art.
Friend race cards (`FriendRaceSprite`, `_gfx.UIPictureBg` + `_gfx.friendPicture`) get the same grey-blue frame via
patches `race-card-pic-hooks` / `race-card-pic-loaded-hook` → `__ctRaceCardPic(card)`. Friendly Racing opens from
the chequered-flag button at the bottom right of BottomNav.
Test in a second tab when the user is playing in the main one, and close it afterwards.

## 3D avatars

Avatars are Away3D models (`Avatar` → `View3D`), drawn as one canvas path per triangle (`drawTriangles` →
engine fn that builds a `Path2D` per triangle). Anti-aliased edges leave hairline gaps; the hover glow
(`RollOverHighlightConnector`, `RollOverEffectsHelper.YELLOW_HIGHLIGHT`) shines through them as a "wireframe".
Patch `triangle-seam-pad` grows each triangle 1.5 units (`globalThis.__ctTriPad`, 0 = off); 0.8 still showed
faint lines at 100% zoom. Avatars walk: re-read their bounds right before every snapshot, and freeze with
`flashPlayer.running = false` (restart: `running = false; start()`).

## Testing in the Browser pane

```js
// in javascript_tool on http://localhost:3100 (Dev login first; the old save is player "brokbrok4000")
await new Promise(r => { const s = document.createElement('script');
  s.src = '/dev/testkit.js?' + Date.now(); s.onload = r; document.head.append(s); });
await ctTest.waitBoot();
ctTest.status();                       // mode, stage size, ui scale, dpr, camera/floor
ctTest.setPopupsVisible(false);        // get past Daily Bonus without claiming it
await ctTest.clickButton('Race!');     // click by label (stage coords, native events)
ctTest.findByClass(/CarFloorObj/);     // garage cars with stage bounds
await ctTest.hover(x, y);              // hover tooltips
ctTest.snapshot();                     // overlay real canvas pixels, then take a screenshot
ctTest.tree(ctTest.main(), 1);         // inspect containers
ctTest.popupCentres();                 // visible popup frames: offset from screen centre (|offset|>20 = bug)
```
Test sizes: 1600×900 (16:9), 1280×720 (laptop), 2560×1080 (ultrawide); `resize_window`, then reload,
and reset with `preset: "desktop"` at the end.

Gotchas (each one cost time before):
- `new MouseEvent(...)` throws: the engine shadows it. The test kit uses native constructors.
- Coordinate clicks from screenshots miss under viewport emulation; click by label / stage coords.
- Editing a file under `public/` can open it in a new pane tab, which pushes the game tab into the
  background → `ctTest.fps()` = 0 and tweens freeze. Close that tab (`tabs_close`) and `tabs_select` the game.
- `GameBase.instantZoom` never applies x; use `tweenZoom`/`zoomTo` or fix x yourself.
- The console keeps old messages across reloads in the same tab; use a fresh tab to judge errors.
- Racer cars drive in; wait until `RacingCarsQueue` children are on screen before clicking.
- Login always shows Daily Bonus; close it with its ✕ (`findButtons('')` → `UIIconButtonBodyRed`) or hide popups; clicking OK claims the reward.
- Fonts: UI SWFs embed glyph SUBSETS registered under the real family name ("Arial Black" with ~10
  letters), so missing letters used to fall back to plain Arial (mixed fonts in one line). Patch
  `font-fallback-stack` + `__ctFontStack` in public/index.html put a complete font of the same family
  second (`… CTEmbed` locale fonts, or `CTLocal …` aliases of this Mac's fonts). New font family in a
  mixed-looking text → add a rule there. List families: `[...document.fonts].map(f => f.family)`.
- Same family: code that takes a GLOBAL point (`localToGlobal(...)`, `stage.mouseX`) and assigns it as
  `.x/.y` of something added to GameBase/main (inside the shifted box). Fixed: edit-garage rotate button,
  floor-object/wall/flooring drag previews (convert with `parent.globalToLocal`). Audit list:
  `node tools/find.js 'localToGlobal(' --max 40`.
- Popups: `AbstractPopup` adds its group to the stage (no `addTo`) or to `_addTo`; the centring patch
  subtracts `_addTo`'s stage x (NOT `_parent$as`, which only supplies the stage). Other stage-width
  centring inside the box uses `globalThis.__ctGX(o)` (stage x of o, defined by public/index.html).
- Anything the game centres with `stage.stageWidth` but adds INSIDE the shifted box lands `half` too far
  right (race "You Won!" popup via `AbstractPopup` + `addTo`). Fix in a patch by subtracting the parent's
  stage x or `globalThis.CT_BOX_X` (the page publishes the box offset there).
- Winning a race in a test: click the racer, `Race!`, `GO!` on a car, `Race!`; then press the gauge's
  `btnGo` once, wait until `_shiftGauge.btnFld.text` changes (green light, no FOUL), press, and for
  each of 3 gears press when `_shiftGauge.needle.rotation` reaches ~110°. Axel races once a day.
- In player item XML (`<is><i …/>`), `ic` is the item COLOUR id (`<ics>`, ids 1–6) or 0, not the
  catalog category. A bad `ic` makes `UserItem.Create` throw inside `CreateUserItemsProcess`, which
  leaves `userItems`/`userWallItems` null: empty Edit Garage shop/storage and item-reward crashes.
  `migrateState` repairs bad ids on server start.

## Before saying done

1. `npm run check` → ALL GOOD.
2. Fresh tab, http://localhost:3100, no new `TypeError`/`ReferenceError`/`SyntaxError` in the console.
3. Looked at the change at 1600×900 (plus ultrawide/laptop if it is layout work).
4. Summary says what changed and anything not verified.

## Town locations (Pizza, Coffee, Diner, Drive-In)

- Parked cars come from server action `getcarsinlocation <locId>` → `<cs l u p m><c …user car…/></cs>` groups
  (`randomLocationCars` in server/game.js). Racing them: `racelocationstart [oppCarId, oppPerf]` → `<x es="1" s=score/>`,
  `racelocationend [userCarId, score, locId]` → `me` coins, `xpe` XP. Player race scores run about 1.5-2x car performance.
- Taps on parked cars were swallowed by the full-map overlay Bitmap above the ParkingLot: the runtime treats Bitmaps
  over 600k px as solid. Patch `big-overlay-click-through` lets non-bottom huge Bitmaps pass clicks.
- Anything the engine adds straight to CarTownMain that is not a full-screen page (e.g. `TownRacingRollOverCarInfo`)
  must be in `MAIN_FIXED`, or `updateSceneCurtain` draws dark side panels behind it.
- Restarting the server mid-session makes the client show "Uh oh"; reload the page after a restart.

## Custom car graphics (Edit Car > Graphics)

- Pieces: catalog (part 11 ip=1, `server/catalog.js`), `lopoly.zip` + `uvguide.png` built into
  `assets/cdn/data/6/cars/<id>/` from `source/cdn-dump` (original) and `source/overrides/uvguide` (drawn by
  `tools/make_uvguides.py`), save at `POST /api/game/graphics-upload` (`handleGraphicsUpload`), designs in
  `data/ugg/u/`, patches `custom-graphics-png` / `custom-graphics-part-compose(-recompose)` with page
  helpers `__ctGfxPart` / `__ctGfxRecompose` in `public/index.html`.
- This runtime draws LAYER-blend sprites with an ALPHA child + mask wrongly until its layer cache settles (grey mask,
  holes). Prefer composing into one bitmap with canvas ops (`bitmapData.context()`, then `changed()`).
- Testing an upload without a real file dialog: override `HTMLInputElement.prototype.click` for `type=file`, set
  `files` from a `DataTransfer`, and fire `change` with `document.createEvent('HTMLEvents')` (the engine shadows `Event`).
- A save takes ~60 s (7 renders, PNG-encoded in AS3). Check `data/ugg/u/` and the "custom graphics saved" log.
- The user may be playing at the same time: before restoring a save backup, diff it against the live one. The server
  keeps the save in memory: after copying a backup over `data/users/<id>.json`, restart it or the next save writes the old state back.
- Wraps tab: our own wraps from `tools/make_wraps.py` (6 per car, from the 3D model); no originals exist.
- Open the editor / Edit Car without clicking a car: `ev = new UserCarEvent(UserCarEvent.OPEN_CUSTOM_GRAPHICS)` (or
  `.EDIT_CAR`), `ev.userCar = <userCar>`, `ctTest.main()._context._eventDispatcher.dispatchEvent(ev)`. Edit Car sub tab:
  `ec.ourEditPanel.selectSubTabByString(ec.ourEditPanel.SUBCAT_SUSPENSION)`.

## Ride height (Edit Car > Suspension)

- `rideHeight` 0 low / 1 normal / 2 high. The bundle's own `carSuspensionOffset` (local "1:1 wheel & suspension fix")
  drops a low body 6 px (garage) / 12 px ×1.35 (angle view) more than the original 3 px step.
- Server `changecarheight`: saves `rh`, 100 coins (`crp`) or 1 credit.
- Near-side wheels are drawn over the body (`handleOverbodyWheels`), so a lowered body left the tire on top of the
  fender. Patch `lowered-car-tuck-wheels` draws them through `__ctTuckWheels(cd, angle, drop)`: hides tire pixels where
  the body is opaque and the spot `drop` px higher was not tire (the fender). Covers `CarDisplay` (garage, town, Edit
  Car); race cars (`AnimatedCarDisplay`) keep separate wheel bitmaps that are not trimmed.

## Garage photos (Picture button > Publish a photo! > Post!)

- The engine posts the picture as a Graph API photo upload (`/me/photos` -> `POST /api/social/graph/me/photos`, old
  AS3 multipart, boundary `-------`, no Content-Type). `server/photos.js` keeps it (JPEG only, 3 MB, 20 a day, newest 30)
  in `data/photos/<player>/<random>.jpg`, served publicly at `/photos/<player>/<random>.jpg`, and answers `{id, url,
  message}`. The page's fetch hook (public/index.html, `__ctLastPhoto`) sends `wkwk:share` with that address; wkwk.fun
  shows it only when the address is https (PUBLIC_ORIGIN). The game's "upload complete" popup appears regardless.
- Before 2026-11-30 the upload fell into social.js's `/graph/me` branch and was thrown away.

## Profile photos (wkwk.fun avatars)

- The engine builds every player photo as `FacebookURLDefaults.GRAPH_URL + "/<id>/picture?type=square"`; patch
  `profile-photos-wkwk` sets GRAPH_URL to `/api/social/graph`, so photos hit `server/social.js`. That route serves your own
  and your friends' wkwk.fun avatar from this origin (fetched from `AVATAR_HOSTS`, cached 6 h), 404 for anyone else
  (the game then shows its "?" portrait). Friends' avatars are refreshed from the wkwk.fun friends list.
- The runtime loader decides by file extension; a URL without one is sniffed by its first bytes: PNG, JPEG, GIF only, NOT
  WebP. So the server asks avatar hosts for PNG/JPEG (dicebear `/svg` -> `/png`, Cloudinary `f_jpg`) and serves nothing else.
- Customers: with friends, `getcarsntasks [friendId]` returns that friend's cars; they drive up as customers with the
  friend's photo. Without friends' cars the engine invents customers from 20 fixed names (Jack, Richard, ...) with no photo.
- Test the friend path locally: a stand-in friends API (any HTTP server answering `/api/games/sdk/friends` with
  `{friends:[{id,name,avatar}]}`) plus a second instance with `CT_DATA=<copy of data>`, `WKWK_API`, `WKWK_GAME_SECRET`, `PORT`.

## wkwk.fun

Login, friends and sharing come from wkwk.fun (`/Users/rep/Documents/apps/wkwk.fun`): launch token per game
(`WKWK_GAME_SECRETS`), `GET /api/games/sdk/friends`, the play-page bridge in
`client/src/components/apps/EmbedPlayLayout.tsx`. The engine patch `platform-host-wkwk` turns off fbgamesweb's
neighbour panel; invites/gifts/wall posts go to wkwk.fun through `__ctPlatformHost` in `public/index.html`.

## Art build rules (must match the pre-merge /cartown-hd page)

- `tools/build-assets.js` plans every path first (last layer wins), then makes `assets/` match exactly. `X.json` and
  `X.json.bin` count as one file (the server answers either name). Layers, lowest first: `/swflib`: upstream/cdn,
  upstream/swflib, original/cdn, capture/cdn, original/swflib, mirror/swflib, capture/swflib, overrides/swflib; `/cdn`:
  upstream/cdn, original/cdn, mirror/cdn (only part zips and sticker thumbnails win), capture/cdn, then uvguide / lopoly /
  wrap thumbnails, overrides/cdn.
- cartown.fbgamesweb.com blocks automated downloads (Cloudflare 403 "Sorry, you have been blocked", 2026-11-30, robots.txt
  still 200). Do not fetch from it or work around the block (no fake browser, no driving the user's Chrome or the Browser
  pane there). Newer art comes from the user's own play session: they export a HAR from Chrome DevTools and
  `node tools/import-capture.js <file.har> --only data/6/avatar,static3/adventures` copies the art into `source/capture/`
  (git-ignored); then build-assets and compare-premerge (captured paths count as intended). The original CDN
  (d2lcjxq3hpzw9v.cloudfront.net) no longer resolves. The site re-made its art in Nov 2026 (new numbering/sizes), so the
  importer takes a library whole or not at all; layouts come from the HAR's /packs/meta.bin (our page never loads packs,
  it fetches each library.json). First import 2026-11-30: avatar textures + Route 66 slice 1-2, passport, inventory;
  134 libraries held back (map slices 3-8, most adventure popups) until a session loads them.
- Route 66 (adventure 12) request names are NOT the class names: read them at runtime
  (`getDefinitionByName('com.ciegames.cartown.integrations.adventures.remote.<Class>')`, call the remoteCallName getter).
  `server/game.js advAction()` maps them (adventureadvance, adventurestart, adventurenodecomplete for normal AND shop
  stops, adventurebossrace*, adventureobstaclecomplete, adventurebuyshopitem, advbuytreasurekey, buyadventurecoin,
  advrefillenergy, buyconsumable with one parameter, advgiftfuel). Step prizes are tags named by AdvLootType
  (c coins, ac Route 66 dollars, k key c=chest cid=colour 0-5, p blue points…). Checked 2026-11-30 on stops 1-7 (GO!,
  normal stop, boss win/lose, obstacle, chest, key drop); shop, milestone and energy purchase not played yet.
- Avatar 3D clothes: the 3D avatar paints `avatar/assets3d/<material>.jpg` (shirt_<id> + sleeve_<id>, pants_<id>,
  skirt_<id>, hat_<id>, hair_<id>; 128×128 UV atlas, areas in CarTownMain binaryData 3574 AvatarSettingsMap). Only 18
  were on disk on 2026-11-30, so most clothes (e.g. Blue Honda T-Shirt, id 83) do not change the 3D avatar.
- `node tools/compare-premerge.js` re-implements the old multi-game server's HD lookup rules and compares every file
  with `assets/` (must say SAME AS PRE-MERGE, apart from 4 raw car-288 .swf files the game never asks for). Run it
  after any change to the build script. Missing upstream files are what made the avatar arms, the Daily Bonus and
  Route 66 look broken/old on 2026-11-29.
- `tools/art-choices.json` `skipMirror`: folders where the mirror's (generated) version is broken, taken whole from the
  layer below instead. AdvGlobalDependencies.swf is there: the mirror's version drew the Route 66 friends bar, energy bar
  and currency bar as huge broken shapes. When a screen looks messy, compare the layers' versions of the library that
  defines its graphics classes (grep the class name in library.json) and test one by one before adding a folder here.
- To keep a few good drawings from a skipped library, graft them: `node tools/graft-symbols.js --lib <swflib/...swf>
  --from mirror --into original --class A,B` writes source/overrides/<lib>/ (the --into library + the copied drawing trees
  under new numbers). Done 2026-11-30 for the Route 66 roof luggage (AdvCarAccessoryLeftDown/LeftUp/RightDown/RightUp:
  the mirror's 96×70 pictures instead of the original's plain box). Re-run it if the original library changes.

## Rim pictures and the rims add-on

- The engine file carries a rims add-on (`recoveredRimGraphics`, "aros y suspension"): ~940 rims (`<rim>_i_a`
  garage/road, `<rim>_a_a` Edit Car) are rebuilt in the browser and slanted to fit low-res faces. Patch
  `real-rims-over-recovered` loads the real art instead when `assets/` has it (825 rims; list computed when
  engine/patches.js loads, so touch that file after rebuilding art). Without it RX-3 / Dom's RX-7 / Fire Truck rims
  face backwards.
- Check rims by drawing a crop of the game canvas into an overlay canvas; screenshots are too small to judge.
