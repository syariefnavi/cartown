# GPS popup — original spec (Car Town AS3 → Pixi port)

Source classes (from `car_town_engine_bundle.js`): `GPSButton`, `DisplayGPSCommand`, `GPSMainContainer`, `GPSMain` (extends `TabbedStack`), `GPSTab` (extends `TabAbstract`), `GPSLocationScroller` (extends `Scroller`), `GPSLocationButton` (extends `LocationIndicator`), `GPSFriendList` (extends `Scroller`), `GPSFriendListSprite`, `GPSFriendListMediator`, `GPSMainMediator`, `GPSModel`, `GPSLocationData`, `GPSLocationsDataSet`, `LocationsDataSet`, `LocationsLibrary`, `Location`, `LocationMap`, `MapLocationsCommand`, `AbstractLocationDelegate` + `LocationDelegate*`, `LocationHelper`, `PopupDefaultDecorator`, `PopupFrameDecoratorWithDimensions`, `PopupCloseButtonDecorator`, `NumericIndicatorGreenCircle`, `GameButton`.

All coordinates are in the parent's local space, in Flash pixels. "char N" means the character id in `swflib/main/CarTownMain.swf/library.json`. Native sizes come from the shape bounds in that library.

---

## 1. Entry point

- **HUD GPS button (`GPSButton`).**
  - Graphic: `swcassets.hud.GPSButtonGfx` (char 1374, about 70.8×75.7).
  - The graphic is re-centred: `gfx.x = -gfx.width/2`, `gfx.y = -gfx.height/2`.
  - A `NumericIndicatorGreenCircle` sits at `x = 45` inside the gfx. Everything is wrapped in a `GameButton`.
  - In the bottom nav (`BottomNav`) it is placed at `x = 10 + width/2`, `y = -50 + height/2`.
- **Clicking the button** dispatches `HudEvent.OPEN_GPS`, which is mapped to `DisplayGPSCommand`.
- **New-races counter.**
  - `GPSButton.checkNewItems()` runs on a 15 s timer, and also whenever `GPSEvent.REFRESH_NEW_ITEMS_DATA` fires.
  - `newCasualRaces` = number of `self.races` where `userID1 != self.userID && !hasUser2Raced`, plus 1 if `npcRacer.racesLeft > 0`.
  - `newProRaces` = number of `proRacingModel.activeOpponents` where `race.userID1 != self` or (`race.userID1 == self && hasUser2Raced`).
  - The indicator shows `newCasualRaces + newProRaces` and is visible only when that is > 0.
  - It then dispatches `GPSEvent.REFRESHED_NEW_ITEMS_DATA` with `newItems = newAllRaces = sum`, `newCasualRaces` and `newProRaces`.
- **`DisplayGPSCommand.execute()`.**
  - Picks the current NASCAR social series. This is not visual.
  - If no `GPSMainContainer` is already queued, it creates `new GPSMainContainer(mediatorMap, userModelManager.isHomeTown, staticData.gpsFeaturedCarSlideID)`.
  - Sets `priority = PopupPriority.RAISED` and dispatches `IPopupEvent.ADD_POPUP_TO_QUEUE`.
  - Logs `CustomLogEvent` id 127. This is only analytics.

## 2. Popup shell — `GPSMainContainer` (extends `PopupBase`)

```
_gpsMain = new GPSMain(mediatorMap, isHomeTown, featuredSlideId)   // listens Event.CLOSE -> close()
addChild(_gpsMain)
PopupDefaultDecorator.decorate(this)                 // transparentBG=false, position=null
PopupFrameDecoratorWithDimensions.decorate(this, 720, 550)
PopupCloseButtonDecorator.decorate(this)             // callback=null, offsetX=10, offsetY=10
```

### Decorators

**`PopupDefaultDecorator(view, transparentBG = false, position = null)`**
- On focus-in it sets the stage cover: `coverColor = 0x000000`, `coverAlpha = 0.7` (0 if transparentBG), `blockClicksToStage = true`, `blockClicksToPopups = true`.
- It centres the frame on the stage: `display.x = (stageW - frame.width)/2 - frameBounds.x (+ negative bounds correction)`, and the same for y.
- It adds `DropShadowFilter(distance 12, angle 45, color 0, alpha 0.25, blurX 0, blurY 0)` to the decorated display.

**`PopupFrameDecoratorWithDimensions(view, w, h)`**
- `popupFrame` is a Sprite holding one `UIBgFrame` (char 276, native 237.3×232.65), stretched to exactly `w×h`, so 720×550 here.
- The content display is placed at (0,0) on top of the frame. Z-order: frame, then content.

**`PopupCloseButtonDecorator(view, callback = null, offsetX = 10, offsetY = 10, callOnClose = null)`**
- Uses `IconButton(IconButton.CLOSE_BUTTON)`. Its top-right corner is aligned to `(frame.right - offsetX, frame.top + offsetY)`, which is (710, 10) on the 720×550 frame. It is the topmost child.
- On click it does three things in order:
  1. Calls `callback` if one was given.
  2. Dispatches `PopupCloseButtonEvent.CLOSE_BUTTON_CLICKED` (bubbles).
  3. Calls `callOnClose`, which defaults to `view.close`.

`GPSMainContainer.cleanup()` calls `_gpsMain.cleanup()`.

## 3. `GPSMain` — layout and z-order

`GPSMain` extends `TabbedStack(chromeW = 634, chromeH = 383, tabsX = 80, tabsY = 70, tabsSpacing = 113)`.

AS3 runs statements before `super()`, so the first two children are added before the TabbedStack chrome. Children are listed bottom to top.

| # | Child | Symbol (char) | Position | Size / scale | Notes |
|---|---|---|---|---|---|
| 1 | `_bg` | `swcassets.general.NewBlueBg` (498, native 665×462.25) | (30, 60) | `width = 664`, `height = 462` | Always visible |
| 2 | GPS title badge | `swcassets.hud.BigGPSIconGfx` (1420, native 215.45×147.05; named child `fld` at (96.3,-8.05)) | (-20, -50) | 1:1 | `fld` = locale `BaseLocale.GPS` (id 12266, "GPS"), style `casualA01` |
| 3 | `_chrome` > `_chromeBg` | `swcassets.hud.NewTanBgWithCity` (1405, native 644.02×389.06, bounds origin (-5.01,-3.03)) | (48, 125) | `width = 634`, `height = 383` (about 0.984 scale on both axes) | `filters = [GlowFilter(color 0x000000, alpha 0.4, blurX 12, blurY 12, strength 2)]`. Comes from `GPSMain.populateChrome()`, which overrides TabbedStack. |
| 4… | For each tab: a `ToolTip(tab, tabName)`, then the `GPSTab` | see §4 | x = `80 + 113 × visibleIndex`, y = 70 | | Added in the order WhatsNew, FastExperience, Racing, Friends |
| n | `_btnGoHome` | `GameButton(swcassets.hud.GPSHomeButtonGfx)` (926, native 107×100, `fld` at (-90.15,-45.55)) | x = `bg.x + bg.width/2` = **362**, y = `bg.y + bg.height` = **522** | GameButton default over-scale 1.2 | `fld` = `BaseLocale.MyGarage` (id 10473, "My Garage"), `casualA01`. Added only when `isHomeTown == false`, i.e. when visiting a friend or a location. |
| n+1 | `_locationScroller` | `GPSLocationScroller` | (50, 107) | see §5 | Added and removed per tab, so it sits above the home button |
| n+1 | `_friendList` | `GPSFriendList` | (50, 180) | see §7 | Added only on the Friends tab |

`TabbedStack` listens for `MouseEvent.CLICK` on itself. If the click target is a `GameButton` whose parent is an `ITab` that is a direct child, it calls `selectTab(tab)` and dispatches `TabbedStackEvent.SWITCH_TAB`. `selectTab` calls `setSelected()` on the chosen tab and `setUnselected()` on the others, then dispatches `IntEvent(TabbedStack.TAB_CLICKED, index)`, where `index` is the index in the full `_tabs` array, hidden tabs included.

## 4. Tabs

There are four tab definitions in `_tabs`, in this order:

| index | Tab-name / tooltip text | Icon graphic (char) | Icon text field | Initial |
|---|---|---|---|---|
| 0 | `TAB_WHATS_NEW` = `BaseLocale.GPS_Tab_WhatsNew` (id 10479) = **"Hot Spots"** | `swcassets.hud.GPSButWhatsNewGfx` (1400, 90.7×98.4, `fld` at (-72,16.2)) | `fld` = GPS_Tab_WhatsNew "Hot Spots", `casualA01` | `setSelected()` |
| 1 | `FAST_EXPERIENCE` = `FastExperienceLocale.GPSTitle` (id 24551, "Fast & Furious\nExperience") | `swcassets.hud.GPSButHotSpotsGfx` (1410, 126.3×106.75, `fld` at (-90.8,6.7)) | `fld`: `multiline = wordWrap = true`, `width = 120`, `autoSize = CENTER`, `y -= 4`, then the text above in `casualA01` size **15** | unselected; **hidden unless FastSix is live** |
| 2 | `TAB_RACING` = `BaseLocale.GPS_Tab_Racing` (id 10481) = **"Racing"** | `swcassets.hud.GPSButRacingGfx` (1396, 90.5×95.4, `fld` at (-90.65,14.7)) | `fld` = "Racing", `casualA01` | unselected |
| 3 | `TAB_FRIENDS` = `BaseLocale.GPS_Tab_Friends` (id 10483) = "Friends" (tooltip only) | `swcassets.hud.GPSButFriendsGfx` (1414, 91.15×93.4, `fld` at (-73.4,13.7)) | `fld` = `BaseLocale.GPS_Tab_Friends_Label` (id 12588) **"Friends List"**, `casualA01` | unselected |

- `TAB_HOT_SPOTS` = `BaseLocale.GPS_Tab_HotSpots` (id 10480, "Town Racing") and `TAB_FERRARI` (`FerrariExperienceLocale.GPSIcon_FerrariExperience_Title`) are defined, but no tab is created for them. `scrollToTownLocationAndGetButton` refers to `TAB_HOT_SPOTS`, but that tab never exists, so `selectTab` gets `undefined` and selects nothing.
- **Racing "new races" badge.** A `NumericIndicatorGreenCircle` is added inside the Racing icon at `x = icon.width/2 - 30`, `y = -icon.height/2 - 10`, with the mouse disabled.
  - It shows `gpsEvent.newAllRaces` and is visible only when that value is > 0.
  - It is updated by `GPSMainMediator`, which listens for `GPSEvent.REFRESHED_NEW_ITEMS_DATA`.
- **`GPSTab(icon)`** calls `TabAbstract("", icon, 8)`.
  - `createBg()` adds `_bg = swcassets.hud.GPSTabBg` (char 2816, 116.7×58) with `visible = false`.
  - `createIconButton` wraps the icon in `GameButton(icon, 1, 1.1)` (normal scale 1, roll-over scale 1.1, tween 0.1 s Quad.easeOut), with `mouseChildren = false`, at `x = bg.width/2` (58.35) and `y = 8`.
  - Selected: `bg.visible = true` and button `mouseEnabled = false`.
  - Unselected: `bg.visible = false` and button `mouseEnabled = isEnabled`.
  - `enabled = x` tweens `colorMatrixFilter.saturation` to x over 1 s (TweenMax). `addTab` sets `enabled = true`.
- **Tab x positions.** `arrangeTabs()` places only visible tabs: `x = 80 + 113 × k`, where k counts visible tabs. All tabs have `y = 70`.
  - FastSix not live (the normal case): Hot Spots at **80**, Racing at **193**, Friends List at **306**.
  - FastSix live: 80, 193, 306, 419.
- **`isFastSixLive()`** is `AllData.adventuresDataSet.currentAdventureId == DOMS_ADVENTURE_ID` (7). With the local server's `<advs><adv id="12">` it is false.

### `init(gpsModel)`, called by `GPSMainMediator.onRegister()`

1. If FastSix is not live, `hideTab(1)`.
2. If `gpsModel.newLocationsButtons.length == 0`: `hideTab(0)`, `arrangeTabs()`, then `selectTab(Racing)`. This fires TAB_CLICKED and populates Racing.
3. Otherwise: `arrangeTabs()`, then `populateContent()` with `_currentTabIndex = 0`, which is Hot Spots.
4. Dispatch `GPSEvent.REFRESH_NEW_ITEMS_DATA`. `GPSButton` recounts and answers with `REFRESHED_NEW_ITEMS_DATA` → `updateCounters`.
5. Dispatch `GPSEvent.CHECK_LOCATION_UNLOCK_STATUS`, mapped to `CheckCarRestorationLockedStatusCommand`. That only matters for the junkyard location.

`GPSMainMediator.onRegister()` first dispatches `MissionTaskEvent.OPEN_GPS`, which can advance a mission step. It then re-dispatches these view events globally: `ProRacingEvent.OPEN_PRO_CAR_SELECTOR`, `RacingEvent.OPEN_RACE_POPUP`, `GPSEvent.REFRESH_NEW_ITEMS_DATA`, `GPSEvent.LOCATION_CHANGED`, `FerrariExperienceIntegrationEvent.DISPLAY_FERRARI_GPS`, `UserEvent.LOAD_HOME_TOWN`, `FastAndFuriousIntegrationEvent.SHOW_MISSION_STATUS`, `FastExperienceEvent.SHOW_FAST_EXPERIENCE_GPS_POPUP`, `MissionEvent.LOCATION_CHANGED`, `GPSLocationEvent.BUTTON_VIEW`, `MissionTaskEvent.WENT_TO_LOCATION`, `PopupContextEvent.SET_POPUP_CONTEXT`, and `CarRestorationEvent.VISIT_JUNKYARD`.

### Tab click (`onTabClick$GPSMain`)

```
_currentTabIndex = event.integer
populateContent()
_locationScroller.jumpToEnd(true); _locationScroller.gotoPage(0, true)   // instant, no tween
```

`populateContent()`:
1. Hide the location scroller and remove it from the display list. Remove the MOUSE_UP listeners from the old list. Remove the friend list.
2. Switch on the tab name:
   - **Hot Spots (index 0):** `list = gpsModel.newLocationsButtons`.
   - **FastExperience (index 1):** list = null. Dispatches `GPSEvent.LOCATION_CHANGED` and `FastExperienceEvent.SHOW_FAST_EXPERIENCE_GPS_POPUP`, then `Event.CLOSE`, which closes the GPS.
   - **Racing (index 2):** `list = gpsModel.racingLocationsButtons`.
   - **Friends (index 3):** list = null. `addChild(_friendList)` and `mediatorMap.createMediator(_friendList)`.
3. If there is a list: `addChild(_locationScroller)`, `visible = true`, add `MOUSE_UP → dispatchButtonEvent` to each button, `scroller.updateList(list)`, and re-apply the counters (`setNewItems(gpsEvent)` on each button that implements `IGPSHasNewItemsIndicator`).
4. Dispatch `GPSEvent.CHECK_LOCATION_UNLOCK_STATUS`.

## 5. `GPSLocationScroller` — paging and placement

The constructor calls `Scroller(content = null, itemsPerPage = 1, itemGap = 5, chromeH = 370, chromeY = 1, chromeVisible = false, leftArrowOffset = -14, rightArrowOffset = 20, chromeW = 620, chromeType = Scroller.ROUNDED_BG, arrowType = Scroller.ARROWS_SMALL, showPaging = false)`. `_locationsPerPage = 5`.

### Generic `Scroller` behaviour

- **Chrome.** `UIWhiteStrokedRoundedBg` (char 70) is sized `chromeW × chromeH` = 620×370 at `y = chromeY` = 1. It is invisible here.
- **Content container.** `_container.y = _yoffset = 20`, and `_mask.y = 20`. This is the "inner sprite at (0,20)". `_container.x = _mask.x = _xoffset = int((620 - (1×(itemW+5) - 5))/2)`. A page sprite is about 621 wide, so this comes to int(-0.5) = **0**.
- **Pages.** Pages sit at `x = (itemWidth + itemGap) × n`, where itemWidth is the first page's width. That is about 626 apart.
- **Mask.** A rectangle of `itemsPerPage × (itemW + gap) - gap` by `container.height + 50`, filled 0xFF6600 (used only as a mask).
- **Arrows.** `UIScrollArrowLeft` (char 837) and `UIScrollArrowRight` (char 838) are forced to **31×39** (ARROWS_SMALL).
  - x: left arrow at `leftArrowOffset` = **-14**; right arrow at `chrome.width - rightArrowOffset` = 620 − 20 = **600**.
  - y: both at `chromeBg.y + int((chromeBg.height - 39)/2)` = 1 + 165 = **166**.
  - Visibility: both are visible only when `content.length > itemsPerPage`, i.e. more than one page. Left is hidden on page 0. Right is hidden when `length - currentPage <= itemsPerPage`.
  - Clicking moves one page (`prevPage` / `nextPage`).
- **Paging control.** `ScrollerPaging(684)` is not added, because `showPaging = false`.
- **Page change.** `showPage(i, instant)` tweens `_container.x` to `_xoffset - i × (itemW + gap)` over 0.5 s with Quad.easeOut, or jumps there when instant.
  - `PageTweenComplete` removes off-mask pages.
  - For each on-screen page, every `IPictureOnDemand` child (each `GPSLocationButton`) that has not started loading calls `getPicture()`. So **icons load lazily, page by page**.
  - It also dispatches `GPSLocationEvent.BUTTON_VIEW(locationID)`. `GPSMain` tags this with the current tab name, and `LogButtonViewCommand` sends analytics log info `"<locId>,<tabName>"`.
- The container is added to the stage 100 ms after `ADDED_TO_STAGE`, using a Timer(100, 1).

### `updateList(locations)`: button placement (exact)

```
pages = []
a = 5                                     // _locationsPerPage
for each button n in locations:
    n.x = 0; n.y = 0
    if a > 4:                             // start a new page
        s = new Sprite
        s.graphics.lineStyle(0, 0, 0)     // hairline, alpha 0
        s.graphics.drawRect(0, 0, 620, 370)
        pages.push(s); a = 0
    s.addChild(n)
    switch a:
      0: (0, 0)
      1: x = s.width - 220                                  // ≈ 401 (hairline makes s.width ≈ 621)
      2: x = s.width/2 - 110, y = s.height/2 - 90           // ≈ (200.5, 95.5)
      3: y = s.height - 180                                 // ≈ 191
      4: x = s.width - 220, y = s.height - 180              // ≈ (401, 191)
    a++
super.updateContent(pages)
```

- `GPSLocationButton.W = 220` and `H = 180`.
- This makes five slots per 620×370 page, in reading order: top-left, top-right, centre, bottom-left, bottom-right. Slot 4 (bottom-right) takes the 5th button.
- In scroller-local coordinates (add the container's y of 20): (0,20), (401,20), (200.5,115.5), (0,211), (401,211).

## 6. `GPSLocationButton` (one location tile)

Extends `LocationIndicator` (a Sprite). `buttonMode = true`. Constructed with an `ILocation` (`Location`). The initial display is empty until `getPicture()` runs.

- **`getPicture()`**, called once: `ResourceManager.loadDisplayResourceIntoAppDomain(location.assetURL, handlePictureLoadComplete)`.
  - Asset URL: `AssetURLManager.getStaticCacheURL("gps/locationicons/" + id + ".swf")` → `/cdn/static3/gps/locationicons/<id>.swf`. No delegate used here overrides `getAssetURL`.
- **`handlePictureLoadComplete`:**
  1. `asset = loader.content` (a MovieClip).
  2. If `asset.fldTitle` exists, it is set to `location.name` (`casualA01`). If `asset.fldSubtitle` exists, it is set to `location.description` (`casualA01`).
     - The current icon swfs (1, 4, 6, 7, 8, 9) contain **only static text**. Their stage is 220×180 and the title is baked in. Neither field exists, so no dynamic text is written.
  3. Intro: `asset.alpha = 0`, then `TweenLite.to(asset, 0.3, {alpha: 1})`.
  4. Centring wrapper: `holder = new Sprite`, `holder.addChild(asset)`, `asset.x = -asset.width/2`, `asset.y = -asset.height/2`.
  5. `_button = new GameButton(holder, 1, 1.1)`, positioned at `(asset.width/2, asset.height/2)`.
     - Net effect: the swf content draws at its native swf coordinates inside the 220×180 cell.
     - Roll-over scales it to 1.1 about the point (w/2, h/2), where w and h are the content bounds size, not 220×180.
  6. Add the indicators (all children of `_button`, added in this order):
     - **New items:** `location.getNewItemsIndicator(gpsEvent)`, if set earlier.
     - **Lock:** `getLockedIndicator()` gives `UIIconLockLarge` (char 3075, 40×60) at `(0, -height/2)` = (0, -30), visible only if locked.
       - While locked, the asset gets `colorMatrixFilter {brightness: 1.25, saturation: 0}`, i.e. washed-out grey.
       - Otherwise `{brightness: 1, saturation: 1}`.
     - **Leaderboards:** `getLeaderboardsLocationIndicator()`.
  7. Dispatch `Event.COMPLETE`.
- **Locked rule (`AbstractLocationDelegate.getIsLocked`):** `self.level < minLevel`, where `minLevel` is the catalog `ml`.
- **Click.** `GPSMain` listens for **MOUSE_UP** on each button. `dispatchButtonEvent`:

```
if LocationHelper.isLocationUnlocked(locID) && LocationHelper.getEventForLocation(locID) != null:
    dispatch GPSEvent.LOCATION_CHANGED
    dispatch MissionEvent(LOCATION_CHANGED, locID)          // missions use it for hints
    dispatch MissionTaskEvent(WENT_TO_LOCATION, String(locID), false)   // mission step counter
    dispatch Event.CLOSE                                    // closes the GPS
LocationHelper.visitLocation(locID)   // always: dispatches location.visitLocationEvent on the global dispatcher
                                      // (for locked locations that is the delegate's accessDeniedEvent)
```

- **Default access-denied event:** `LocationEvent.DISPLAY_DEFAULT_ACCESS_DENIED_POPUP`, which runs `DisplayDefaultAccessDeniedPopupCommand`. `Location.unlockMessage` comes from catalog `um`; it is 0 (empty) for every current location.

### Per-location delegates (`MapLocationsCommand`; default delegate `LocationDelegateCasualRacing`)

| loc id | Delegate | Name shown (locale id, text) | Description | Visit event | New-items indicator | Leaderboard indicator |
|---|---|---|---|---|---|---|
| 8 | `LocationDelegateMovieTheater` | `StreetChallengeLocale.GPSIcon_DriveIn_Title` 12282 "Drive-In Theater" | catalog `d` = 0, so "" | `TownRacingEvent.VISIT_TOWN_LOCATION` with `visitTownLocation = DriveInTownLocation` | default: hidden green circle at (0,0) | `LocButtonLeaderboardsGfx` (char 2869, 78.5×57.85), `fld.visible = false`, at (-25,-25), scale 0.8, **always shown** |
| 7 | `LocationDelegateCoffeePlace` | `GPSIcon_CoffeeShop_Title` 12301 "Coffee Shop" | "" | same, `CoffeePlaceTownLocation` | default | same leaderboard icon |
| 9 | `LocationDelegateDiner` | `GPSIcon_Diner_Title` 12302 "Lou's Diner" | "" | same, `DinerTownLocation` | default | same |
| 6 | `LocationDelegatePizza` | `GPSIcon_Pizza_Title` 12283 "Pizza Shop" | "" | same, `PizzaTownLocation` | default | same |
| 1 | `LocationDelegateProRacing` | `BaseLocale.GPSIcon_HighStakesTrack` 12292 "High Stakes Track" | `GPSIcon_HighStakesTrack_SubtitleClosed` 12293 "CLOSED FOR MAINTENANCE" | **null**, so clicking does nothing and the GPS stays open | green circle at (-50,0), visible if `newProRaces > 0`, but it shows `newCasualRaces` (an original bug) | empty Sprite |
| 4 | `LocationDelegateCasualRacing` | `GPSIcon_FriendlyRacing_Title` 12288 "Friendly Racing" | `GPSIcon_FriendlyRacing_Subtitle` 12289 "Free!" | `RacingEvent.OPEN_RACE_POPUP` (access denied if locked) | green circle at (-4,-57), visible if `newCasualRaces > 0`, shows `newCasualRaces` | empty Sprite |

- The `name` and `description` above are written into `fldTitle` / `fldSubtitle` only if the icon swf has those fields, and the current swfs do not.
- **`TownRacingEvent.VISIT_TOWN_LOCATION`** is handled by `GetTownLocationCommand`. It sends **no RPC**. It builds a local `InteractiveGarage` user (`USER_ID`) with:
  - `firstName = TownRacingHelper.getTownLocationName(class)`, `workerTopID = 83`, `workerBottomID = 58`, `landID = 4`.
  - It then dispatches `InteractiveGarageEvent.LOADING_INTERACTIVE_GARAGE` and `INTERACTIVE_GARAGE_RECEIVED` with `garageType = InteractiveGarage.TYPE_TOWN_RACING`, `garageBG` = a 3000×2610 bitmap filled 0x5CA240 at scale 1.5, and `townRacingGarageClass`.
  - It also dispatches `GarageValueEvent.HIDE_GARAGE_VALUE_METER`.

## 7. Data: how locations are chosen, ordered and positioned

### Catalog (`US.xml`): `<locs><loc .../></locs>`

`GPSLocationData.createFromXML` reads these attributes:

| attr | field | meaning |
|---|---|---|
| `id` | id | location id; also the icon swf name |
| `in` | isNew | 1 = "new"; also listed on the Hot Spots tab |
| `s` | sortOrder | numeric sort key, ascending |
| `t` | locType | 0 = `RACING_LOCATION`, 1 = `HOTSPOT_LOCATION`, 2 = other (never on a tab unless `in = 1`) |
| `ml` | minLevel | locked while `self.level < ml` |
| `a` | isAccessible | parsed; the delegate ignores it (accessible = isLocked) |
| `vg` | isVisible | **1 = included in the GPS at all** (`LocationsLibrary.getVisibleLocations`) |
| `n` | nameLocaleID | `LocationResourceBundleIndex(n)`; overridden by every delegate listed above |
| `d` | descriptionLocaleID | 0 means "" |
| `um` | unlockMessageLocaleID | 0 means "" |

`AllData.locationsDataSet` = `LocationsDataSet(gpsLocations)`, which wraps each `GPSLocationData` in a `Location` and looks up the delegate with `LocationMap.getDelegateForLocationId`. Delegates are flyweights.

### `GPSModel.createItems()`

```
for loc in locationsDataSet.library.getVisibleLocations():   // vg == 1, catalog order
    btn = new GPSLocationButton(loc); btn.sortOrder = loc.sortOrder
    if loc.locType == 0: racing.push(btn)
    if loc.locType == 1: hotspots.push(btn)
    if loc.isNew || loc.locType == 1: newLocations.push(btn)   // = "Hot Spots" tab
each list sorted with Array.sortOn(["sortOrder"], [Array.NUMERIC])
```

- The same button instance can be in two lists.
- `hotspotsLocationsButtons` is only used by `scrollToTownLocationAndGetButton` and cleanup. The **Hot Spots tab shows `newLocationsButtons`**.

### Current catalog result

Visible locations (`vg = 1`): ids 1, 4, 6, 7, 8, 9.

- **Hot Spots tab** (`t = 1` or `in = 1`): 8 (s=0), 7 (s=1), 9 (s=2), 6 (s=4).

  | Slot | Position in page | Location | Icon |
  |---|---|---|---|
  | 0 | (0,0) | Drive-In Theater | `gps/locationicons/8.swf` |
  | 1 | (401,0) | Coffee Shop | `7.swf` |
  | 2 | (200.5,95.5) | Lou's Diner | `9.swf` |
  | 3 | (0,191) | Pizza Shop | `6.swf` |

  One page, so no arrows.
- **Racing tab** (`t = 0`): 1 (s=16), 4 (s=17).

  | Slot | Position in page | Location | Icon |
  |---|---|---|---|
  | 0 | (0,0) | High Stakes Track | `1.swf` |
  | 1 | (401,0) | Friendly Racing | `4.swf` |

  All `ml` values are 1, so nothing is locked.
- The sort is stable on `s` only. Ties keep catalog order (Flash `sortOn` is not guaranteed stable, but there are no ties among the visible locations).

## 8. Friends List tab (`GPSFriendList`)

- **Placement.** Added at **(50, 180)** inside `GPSMain`.
- **Scroller arguments.** `Scroller(null, itemsPerPage = 7, itemGap = 10, chromeH = 270, chromeY = 1, chromeVisible = false, -14, 20, chromeW = 620, ROUNDED_BG2, ARROWS_SMALL, showPaging = false)`.
  - The chrome is `WhiteStrokedRoundedBackground2` (char 842), invisible here.
  - The container sits at y = 20, and its x is centred inside 620.
- **Search box.** `SearchBox` at `x = width/2 - searchBox.width/2`, `y = -25`.
  - `SearchBox` is a code class and is not in the CarTownMain exports. Its internals were not traced.
  - On `Event.CHANGE` the filter becomes the case-insensitive *prefix* of `firstName`.
- **Data (`GPSFriendListMediator.onRegister`).** If there is no list yet, it calls `updateList(self.neighbors as Array, self.userID)`.
  - Neighbours come from the login / social data (`UserModel` objects with `userID`, `firstName`, `xp`, `picSquare`).
  - Sort: `sortOn(["xp","firstName"], [NUMERIC|DESCENDING, CASEINSENSITIVE])`. Each model gets `xpRank = index + 1`.
  - **userID "3" is excluded** (the built-in NPC).
  - The player's own sprite is shown but has `mouseEnabled = mouseChildren = false`.
  - `refresh(xp, level = StaticData.lookupLevelByXP(xp), rank)`.
- **Layout (`updateDisplay`).**
  - The filtered list is cut into chunks of 21.
  - Each chunk gets `min(7, chunk.length)` column Sprites.
  - Sprites are dealt row by row: row d, column o, then `sprite.y = d × (sprite.height + 10)`. That gives up to **7 columns × 3 rows** per page.
  - Columns become scroller items: `x = (firstColumnWidth + 10) × i` inside the container, 7 per page.
  - If there are more than 21 columns, it calls `jumpToEnd()`.
- **Cell (`GPSFriendListSprite`).**
  - Graphic: `swcassets.hud.GPSFriendListSpriteGfx` (char 2411, 69×76). Named children: `picture` at (3.9,14) and `nameField` at (-59.35,2).
  - `nameField` = `FriendsHelper.getFriendDisplayUserNameFromUserModel(neighbor)`, `casualA01`.
  - `mouseChildren = false`.
  - Hover: `picture.y` tweens 14 → 9 and `nameField.y` 0 → -5 over 0.2 s. Rolling out reverses it.
  - Tooltip: `ToolTip(this, BaseLocale.FriendList_VisitTooltip (id 10478, "Visit"), 0)`, anchored at (20,-35).
  - Portrait: loaded lazily per visible page through `PersistentResourceManager.loadDisplayResource(neighbor.picSquare, …, LoaderPriority.FRIEND_PORTRAITS)`, then added as `UserIconImage(bitmap, 52, 50, 2, 0)` into `gfx.picture.picContainer`.
- **Click.**
  - All other friends are re-enabled and the clicked sprite gets `mouseEnabled = false`.
  - It dispatches `UserModelEvent.LOAD_USER_TOWN(neighbor)`. The mediator re-dispatches it, then dispatches `UserTownEvent.GET_USER_TOWN(userID)`, which leads to the RPC that loads that user's garage (the server's `getusertown` case).
  - `GPSMain.handleLoadUserTown` dispatches `Event.CLOSE`.

## 9. Other handlers

- **Home button.** Dispatches `MissionEvent(LOCATION_CHANGED, 0)`, `UserEvent.LOAD_HOME_TOWN`, then `Event.CLOSE`.
- **`cleanup`:**
  - Removes mediators.
  - Removes the MOUSE_UP listeners from all three button lists.
  - Clears the chrome glow filter.
  - Removes the friend list.
  - Calls `locationScroller.updateContent([])` and `friendList.updateContent([])`.
- **`scrollToTownLocationAndGetButton(locId)`**, used by the mission hint tutorial (`ScrollToTownLocationProcess`):
  - Searches the hotspot buttons, then the racing buttons.
  - Selects the matching tab. The Hot Spots variant is broken (see §4).
  - Calls `gotoPage(floor(index / 5), true)` and returns the button.

## 10. RPCs

**None.** The GPS itself sends no server request. Location data is static (catalog `<locs>`). Friends come from login / social data. Visiting a friend triggers the user-town request handled outside this screen.

## 11. Assets loaded

- `/cdn/static3/gps/locationicons/<locId>.swf`, lazily per page. Ids used now: 8, 7, 9, 6, 1, 4. All are 220×180 stages, and 16.swf also exists.
- Friend portraits come from `neighbor.picSquare` URLs.
- Everything else (symbols listed above) is in CarTownMain.swf.

## 12. Not determined / caveats

- `SearchBox`, `ToolTip`, `IconButton.CLOSE_BUTTON` and `UserIconImage` internals were not traced. The close button is the standard one used by all popups.
- `NumericIndicatorGreenCircle` is drawn in code, not from a symbol:
  - Outer ellipse: linear gradient 0xFFFFFF → 0x8F8C81 at 45°, with `DropShadowFilter(4, 45, 0, 0.65, 5, 5)`.
  - Inner ellipse: radial gradient 0x59B228 → 0x2A501B, at 0.8 scale.
  - Text: `sansA03` size 14, white, bold.
  - Width = `max(textHeight + 1, digits × 18)`; height = `textHeight + 1`.
- Hidden tab 1 is still in `_tabs`. Its index (1) stays reserved, so Racing is index 2 and Friends is index 3 in `TAB_CLICKED` events.
- `ToolTip` objects are added as siblings *before* each tab, so they sit under the tab in z-order.
