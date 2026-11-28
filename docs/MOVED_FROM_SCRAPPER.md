# Moved from scrapper

On 2026-11-28 every Car Town file left the multi-game workspace `/Users/rep/Documents/apps/scrapper` and came here, so the game is
one folder. To put one back: `mv <to> <from>` (paths below, relative to each folder).

| from (scrapper/) | to (cartown-hd/) |
|---|---|
| `downloaded_games/car_town` | `source/original` |
| `downloaded_games/car_town_fbgw` | `source/mirror` (first named source/fbgamesweb) |
| `downloaded_games/cache/cdn` | `source/upstream/cdn` |
| `downloaded_games/cache/swflib/cdn` | `source/upstream/swflib/cdn` |
| `downloaded_games/cache/swflib/main/CarTownMain.swf` | `source/upstream/swflib/main/CarTownMain.swf` |
| `downloaded_games/cache/swflib/main/CarTownPreloader.swf` | `source/upstream/swflib/main/CarTownPreloader.swf` |
| `CarTownAssetServer` | `source/cdn-dump` |
| `cartown_hd_overrides` | `source/overrides` |
| `cartown_locales` | `source/locales` |
| `downloaded_assets/images/car_town` | `source/images` |
| `docs/original_specs` | `docs/original_specs` |
| `tools/cartown_hd/CAR_ART_STATUS.md` | `docs/CAR_ART_STATUS.md` |
| `tools/cartown_hd/EVENT_ASSETS.json` | `docs/EVENT_ASSETS.json` |
| `tools/cartown_hd/HIDDEN_CONTENT.md` | `docs/HIDDEN_CONTENT.md` |
| `tools/cartown_hd/ORIGINAL_DESIGN.md` | `docs/ORIGINAL_DESIGN.md` |
| `tools/cartown_hd/verify.js` | `archive/scrapper/tools/cartown_hd/verify.js` |
| `tools/cartown_hd/cache` | `tools/cache` |
| `tools/cartown_hd/deob.js` | `tools/deob.js` |
| `tools/cartown_hd/fetch_event_art.js` | `tools/fetch_event_art.js` |
| `tools/cartown_hd/fetch_real_art.py` | `tools/fetch_real_art.py` |
| `tools/cartown_hd/find.js` | `tools/find.js` |
| `tools/cartown_hd/fix_wheel_other_side.py` | `tools/fix_wheel_other_side.py` |
| `tools/cartown_hd/locale.js` | `tools/locale.js` |
| `tools/cartown_hd/locations` | `tools/locations` |
| `tools/cartown_hd/make_uvguides.py` | `tools/make_uvguides.py` |
| `tools/cartown_hd/make_wraps.py` | `tools/make_wraps.py` |
| `tools/cartown_hd/rebuild_part_zips.py` | `tools/rebuild_part_zips.py` |
| `tools/cartown_hd/substitute_wheels.py` | `tools/substitute_wheels.py` |
| `tools/cartown_hd/swf2lib.py` | `tools/swf2lib.py` |
| `.claude/skills/cartown-hd` | `.claude/skills/cartown-hd` |
| `cartown_local_server.js` | `archive/scrapper/cartown_local_server.js` |
| `cartown_events.js` | `archive/scrapper/cartown_events.js` |
| `cartown_locales.js` | `archive/scrapper/cartown_locales.js` |
| `cartown_hd_patches.js` | `archive/scrapper/cartown_hd_patches.js` |
| `cartown_login_seed.xml` | `archive/scrapper/cartown_login_seed.xml` |
| `cartown_play_page.html` | `archive/scrapper/cartown_play_page.html` |
| `debug_cartown_page.html` | `archive/scrapper/debug_cartown_page.html` |
| `download_all_cartown_assets.py` | `archive/scrapper/download_all_cartown_assets.py` |
| `find_cartown_paths.py` | `archive/scrapper/find_cartown_paths.py` |
| `prepare_cartown_local.py` | `archive/scrapper/prepare_cartown_local.py` |
| `sniff_cartown_network.py` | `archive/scrapper/sniff_cartown_network.py` |
| `CARTOWN_PIXI_PORT_METHOD.md` | `archive/scrapper/CARTOWN_PIXI_PORT_METHOD.md` |
| `CARTOWN_PIXI_PORT_PLAN.md` | `archive/scrapper/CARTOWN_PIXI_PORT_PLAN.md` |
| `cartown_100_percent_local.png` | `archive/scrapper/cartown_100_percent_local.png` |
| `cartown_clean_boot.png` | `archive/scrapper/cartown_clean_boot.png` |
| `cartown_fixed_verification.png` | `archive/scrapper/cartown_fixed_verification.png` |
| `cartown_live_verified.png` | `archive/scrapper/cartown_live_verified.png` |
| `cartown_local_gameplay.png` | `archive/scrapper/cartown_local_gameplay.png` |
| `cartown_verified_final.png` | `archive/scrapper/cartown_verified_final.png` |
| `local_cartown_state.png` | `archive/scrapper/local_cartown_state.png` |
| `real_cartown_state.png` | `archive/scrapper/real_cartown_state.png` |
| `public/cartown.html` | `archive/scrapper/public/cartown.html` |
| `public/cartown_admin.html` | `archive/scrapper/public/cartown_admin.html` |
| `public/cartown_clean.png` | `archive/scrapper/public/cartown_clean.png` |
| `public/cartown_clean_gameplay_fitscreen.png` | `archive/scrapper/public/cartown_clean_gameplay_fitscreen.png` |
| `public/cartown_fitscreen_verified.png` | `archive/scrapper/public/cartown_fitscreen_verified.png` |
| `public/cartown_fixed.png` | `archive/scrapper/public/cartown_fixed.png` |
| `public/cartown_fixed2.png` | `archive/scrapper/public/cartown_fixed2.png` |
| `public/cartown_fixed_final.png` | `archive/scrapper/public/cartown_fixed_final.png` |
| `public/cartown_hd.html` | `archive/scrapper/public/cartown_hd.html` |
| `public/cartown_hd_location_preview.html` | `archive/scrapper/public/cartown_hd_location_preview.html` |
| `public/cartown_hd_testkit.js` | `archive/scrapper/public/cartown_hd_testkit.js` |
| `public/cartown_pixi` | `archive/scrapper/public/cartown_pixi` |
| `public/cartown_pixi_preview.png` | `archive/scrapper/public/cartown_pixi_preview.png` |
| `public/cartown_pixi_race.png` | `archive/scrapper/public/cartown_pixi_race.png` |
| `public/cartown_pixi_showroom.png` | `archive/scrapper/public/cartown_pixi_showroom.png` |
| `public/cartown_town_fitscreen.png` | `archive/scrapper/public/cartown_town_fitscreen.png` |
| `public/cartown_town_open.png` | `archive/scrapper/public/cartown_town_open.png` |
| `public/cartown_widescreen_default_verified.png` | `archive/scrapper/public/cartown_widescreen_default_verified.png` |
| `public/cartown_zoom_widescreen_final.png` | `archive/scrapper/public/cartown_zoom_widescreen_final.png` |
| `tools/assets` | `archive/scrapper/tools/assets` |
| `tools/parity` | `archive/scrapper/tools/parity` |
| `tools/bundle` | `archive/scrapper/tools/bundle` |
| `data/cartown` | `archive/scrapper/data/cartown` |
| `downloaded_games/cache/cartown_hd_overrides` | `archive/scrapper/downloaded_games/cache/cartown_hd_overrides` |
| `public/cartown_hd_testkit.js` | `tools/testkit.js` |
