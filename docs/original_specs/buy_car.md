# Buy Cars screen: original behaviour spec

Source: decoded AS3 class dumps (`scratchpad/cls/*.js`, string table decrypted) and the raw bundle `car_town_engine_bundle.js`. Class names are the original AS3 names. Symbol ids are CarTownMain.swf character ids from `swflib/main/CarTownMain.swf/library.json`. Locale ids resolve against `cdn/locale/en_US`. Library frame rate is 30 fps.

Constants: `GameBase.STAGE_WIDTH = 760`, `STAGE_HEIGHT = 700`, `PLAY_HEIGHT = 467`.

Filter notation: `GlowFilter(color, alpha, blurX, blurY, strength, quality)`, `DropShadowFilter(distance, angle, color, alpha, blurX, blurY, strength, quality)`. Colours are shown as hex, with the decimal value from the code in brackets where useful.

Shared components such as `StoreItem`, `AbstractItemScroller`, `TabbedStack` and the cash register are also described in `edit_garage.md`. This file repeats only what Buy Cars needs, and lists every value that differs.

---

## 1. Entry: the bottom-nav "Buy Cars" button

- Class: `LocButtonCarShopping` (a `LocationButton`). It is part of the self-garage `LocationButtons` row, as documented in `edit_garage.md` §1.
- `populateDisplay()` creates `LocButtonCarShoppingGfx` (char **2872**, 57.2×50.05, bounds origin (-27.2,-24.75)), wraps it in a `GameButton`, and sets `y = 2`.
  - The `fld` child (DomDiagonal Bd BT 15, white, centred) is set to `Nav_BuyCars` **12583** "Buy Cars" (style casualA01). It has `DropShadowFilter` with colour #563e34, distance 0, blur 3, strength 10 (an authored outline).
- Clicking it dispatches `CarEvent(CarEvent.BUY_CAR)`. `LocationButtonsMediator` re-dispatches it on the app bus.

Listeners on `CarEvent.BUY_CAR`:

| Listener | Effect |
|---|---|
| `DisplayBuyCarCommand` (mapEvent) | Builds the screen (§2). |
| `HudMediator.showBuyCarHud` | `hud.show()`, `hideEnergyFuelGauge()`, `hideCollections()`, `hideGarageValueMeter()`. |
| `MissionDockMediator.onHideDock` | Mission dock `visible = false`. |
| `AvatarWorkerManagerMediator.hideAllAvatars` | Hides all worker avatars and dispatches `CarTownEvent.HID_ALL_AVATARS`. |

The bottom nav is not hidden by `BUY_CAR`. `DisplayShellCommand` adds `BottomNav` (at y = 700-165 = 535) **before** `Hud`. BuyCar is inserted at the Hud's child index, so it is above the BottomNav and below the Hud. The BuyCar panel (y 467 to 700) and background therefore cover the bottom nav visually.

## 2. DisplayBuyCarCommand

1. Removes any existing `BuyCar` child of `contextView`.
2. `new BuyCar(userModelManager, serverTime, waitingListsModel, 760)`.
3. Inserts it at `contextView.getChildIndex(Hud)`. If there is no Hud, it uses `numChildren-1`.
4. If `event.car != null`, it calls `showCar(event.car, event.carFilter)`. Otherwise it calls `showDefault()`. From the bottom nav, `car` is null, so the screen opens with "Select a Car" and nothing selected.
5. If an adventure is open (`self.adventureModel.adventureIsOpen`), it dispatches `AdventureEvent.CLOSE`.

`BuyCarMediator.onRegister` also:
- dispatches `PopupContextEvent.SET_POPUP_CONTEXT` with `PopupContext.BUY_CAR_SCREEN_ACTIVE`. `preRemove` unsets it.
- If `allData.mysteryBoxData.pendingPreviewEvent` is set, calls `handleMysteryBoxPreviewUpdate` with it, so a mystery box preview opens immediately.

---

## 3. Display tree (BuyCar)

`BuyCar` extends Sprite. Its children are listed in creation order. The "container" is `_container`, a Sprite at (0,0) that is the first child of BuyCar.

### 3.1 Static children

| # | Name | Parent | Symbol / type | Position | Size / style / notes |
|---|---|---|---|---|---|
| 1 | `_bg` | container | `Bitmap(BuyCarBG)`: bitmap char **1642**, 10×700, smoothing on | (0,0) | `scaleX = 760/10 = 76`, giving 760×700. |
| 2 | `_halo` | container | `Bitmap(BuyCarGroundHalo)`: bitmap char **1313**, 460×74 | (0,332) | Ground halo under the car. |
| — | `_ctaSelectCar` | container (added by `showDefault`) | `SelectACar` char **1631** | x=380, y=260 | See §4. |
| — | `_fldMake` | container (added on select) | TextField | (436, 61) | width 320, casualA01 **31** white, kerning, embedFonts, not selectable. `GlowFilter(0x531A16, 1, 5, 5, 50, 2)`. |
| — | `_fldModel` | container (added on select) | TextField | (431, 92) | width 230, casualA01 **47** white, kerning, mouseEnabled false. Same glow. |
| 3 | `_panel` | BuyCar | `BuyCarPanel` | y = 467 | See §5. |
| 4 | Back button | `_panel` | `TextButton` | (32, -30) in panel, so stage y = 437 | See §8. |
| 5 | `_btnBuyWithMoney` | BuyCar | `CarTownButtonFactory.createPanelFrameButton("Buy" 12187, BUTTON_GREEN)` | x = 482 + w/2, y = 467 | Hidden initially. See §6.4. |
| 6 | `_btnBuyWithCredits` | BuyCar | same factory, same label | x = 660 + w/2, y = 467 | Hidden initially. |
| — | `_classIconContainer` | container (added on select) | Sprite holding `CarClassRating<cl>` | (431, 175) | Class symbols: 101 char **618**, 102 char **613**, 103 char **622**, 104 char **620**, 105 char **608**. Each is about 59.9×60. |
| — | `_ratingCard` | container (added on select) | `PerformanceCard(0)` | (501, 179) | See §6.2. |
| 7 | `ourClassIconLabel` | BuyCar | TextField, autoSize LEFT | (442, 157) | sansA03 **10** 0x515F72 (5332850), kerning. Text `BuyCar_ClassIconLabel` **10363** "Class:". Hidden until a car is selected. |
| 8 | `_warningText` | BuyCar | TextField | (433, 332) | 325×86, multiline, wordWrap, casualA01 **14** 0xAE0000 (11403264), leading -3. It holds the car description. Hidden initially. |
| 9 | `_additionalInfo` | BuyCar | TextField | (464, 193) | width 280, autoSize LEFT, multiline, wordWrap, casualA01 **16** 0xAE0000. `GlowFilter(0xFFFFFF, 1, 2, 2, 50, 2)`. Used only by mystery boxes. Hidden. |
| 10 | `_visitLabButton` | BuyCar | `createPanelFrameButton(VisitLabBtnText 10041 "Visit Lab", BUTTON_BLUE)` | (306, 467) | Time-travel cars only. Hidden. |
| 11 | `_timeTravelInformation` | BuyCar | `TimeTravelCarInformation` char **1325** (295.3×71.05) | (431, 250) | `fld` = `BTTFLocale.TimeTravelCarInfo` **12252**. Hidden. |
| — | `_carCollectionsInfo` | container (when the car has a collection) | `CarCollectionsBuyCarInfo` (code class) | (431, 92) | Hidden. See §6.7. |
| 12 | `_visitShowroomButton` | BuyCar | `TextButton(VisitShowroomBtnText 10042 "Visit Showroom", BLUE, 100, 54, 16, false, null, 130, 54)` | x = 370 - width, y = 436 | Never shown by BuyCar's own code (only hidden). |
| 13 | `ourBrandIcon` | BuyCar | Sprite | (260, 85) | Holds `BackToTheFutureLogo` (char **1389**, 160×71) for time-travel cars. |
| 14 | `_waitingListMsg` | BuyCar | `BuyCarLockedText` char **1665** | x = buyMoney.x - width - 50, y = 467-45 = 422 | `fld` cascade casualA01 18, autoSize LEFT. Text = `VisitShowroomBtnText` 10042 (as written in the code). Hidden. |
| 15 | `_checkInButton` | BuyCar | `TextButton(CheckInBtnText 10044 "Check in!", YELLOW, 75, 55)` | x = waitingMsg.x + waitingMsg.width + 10, y = 467 - h/2 | `DropShadowFilter(5,45,0,.3,0,0,1,0)`. Hidden. |
| 16 | `_checkInIcon` | BuyCar | `WaitingListCheck` char **1662** (49×48) | (checkIn.x - w*0.4, checkIn.y - h*0.6) | mouseEnabled false. Hidden. |
| 17 | `_entourageMsg` | BuyCar | `BuyCarLockedText` | x = buyMoney.x - width - 50, y = 422 | Text `EntourageBtnText` 10045 "Entourage". Hidden. |
| 18 | `_entourageButton` | BuyCar | `GameButton(RecruitButtonGraphic char 1637)`, fld = `Button_Recruit` 12209 "Recruit!" | x = entMsg.x + entMsg.width + 10 + btn.width, y = 467-5 | DropShadow (5,45,0,.3,0,0,1,0). Hidden. |

`CarTownButtonFactory.createPanelFrameButton` returns a `StyledTextButton` with `PanelFrameButtonStyle`:
- minWidth 68, height 52, strokeWeight 3, font casualA01 24 white, centred, minTextFieldScale 0.7.
- `BUTTON_GREEN` colours: fill 0x587C48 (5798984), outer 0x445E38 (4480568), stroke 0x194F2A (1658666).
- `BUTTON_BLUE` colours: 0x3F688F (4155535), 0x3D5267 (4018791), 0x18263A (1582650).
- Click sound `ID_CLICK_1` (`ID_CLICK_2` for red).
- The code positions it with `x = left + width/2`, so the button's registration point is its centre. The exact rendered width of "Buy" is not determined (at least 68).

### 3.2 Symbol internals used on this screen

- **BuyCarPrice** (char **550**, 125.7×33):
  - `fld` (Arial 21.6 bold white, left) at (34,5), with an authored DropShadow (#5f7791, distance 0, blur 3, strength 25), so it renders as an outline.
  - `creditIcon` (char 547) and `coinIcon` (char 549), both 32×33 at (0,0).
- **BuyCarLockedText** (char **1665**, bounds (-11,-9)-(228,33)):
  - `fld` (DomDiagonal 18, colour #4c5e72) at (57.3,5).
  - `coinIcon` (char 1664) at (0,0).
  - A lock graphic (char 468) at (-10.25,-6.5).
- **BuyCarGVLockedText** (char **1641**): `fld` the same as above at (57.3,5), plus a GV-lock shape (char 1640, 49×44) at (-18,-6).
- **UIEarlyModelReleaseLabel** (char **1651**). All text is Dom Diagonal Bold BT, colour #2a8cc4:
  - `fldSavings` at (69.2,-16), size 20
  - `fldTitle` at (69.2,2), size 24.45
  - `fldSubtitle` at (69.9,27.85), size 14.3
  - `newStar` (char 1649 UINewStarLabel) at (0,1.45)
- **UILimitedReleaseLabel** (char **1659**):
  - `fldTitle` (24.45, #2a8cc4) at (2,2)
  - `fldRemaining` (18, right-aligned) at (-2.3,27.85)
  - `quantity` (18) at (73.7,27.6)
- **UIOutOfStock** (char **1655**):
  - `fldTitle` (36, #a53b3b) at (2,2)
  - `fldRemaining` (19, right-aligned) at (4,36.85)
  - static text at (81,36.85)

---

## 4. Initial state (`showDefault`)

- `_ctaSelectCar.y = 260`, then `_container.addChild(_ctaSelectCar)` at x = 380.
- Its `fld` text is set with `setTextFieldText(fld, SelectACar 12611 "Select a Car", casualA01)`.
- SelectACar symbol (char 1631, 15 frames, loops):
  - `fld` (DomDiagonal Bd BT **56.15**, white, centred, leading -1.85) at (-220.05, 2), bounds 530 wide.
  - The authored filter is a DropShadow with colour #234f70, distance 0, blur 5, strength 40, quality 2. This renders as an outline.
  - Child sprite 1628 (an arrow, about 31×20) at x = -2.55. Its y moves 82.35 → 99.35 in about 1.2 px steps over 15 frames (a bobbing arrow below the text).
- Nothing is selected. `_selectedUserCar = null`. Make/model, class, rating, colour picker, prices and both Buy buttons are absent or hidden.
- The panel is visible, with the Back button, sort box, search box and scroller.
- `showNewPricesAnnouncement()` exists but nothing calls it. If it were called, it would load `special/reducedPrices_buycar.swf` from the static cache at (142,24) and move the CTA to y = 356.

---

## 5. BuyCarPanel (bottom bar)

Class chain: `BuyCarPanel` → `MainTabbedStack` → `TabbedStack`. The constructor call is `MainTabbedStack(760, 233, tabsX=128)`. The tabsY and tabsSpacing defaults from MainTabbedStack are -36 and 76. `BuyCar` sets `y = 467`, and so does the constructor.

| # | Child | Details |
|---|---|---|
| 1 | Chrome | `UIBgFrame` (char **276**, native 237.3×232.65), stretched to 760×233 at (0,0). |
| 2 | Cash register | Built by `MainTabbedStack.addCashRegister` at (32, 200). BuyCarPanel sets `_cashRegister.visible = false`, so it is never shown. |
| 3 | Tab 0 "New" | `addTab(Tab_New 10062, new EditGarageBtnNewItems)`, then `visible = false`. |
| 4 | Tab 1 "Shop" | `addTab(Tab_Shop 10063, new LocalizedShopButton)`. Icon is `BtnShop2` (char **1365**, 49.15×42.85), with `fldLabel` = "Shop". Tab x = 128 (the hidden New tab is not counted), y = -36. `setSelected()` shows the tab bg `UITabMainBg` (char **2090**, 70×41.45). The icon `GameButton` sits at (bg.width/2 = 35, 30). |
| 5 | `_scrollerBG` | `UIWhiteStrokedRoundedBg` (char **70**, native 194×197), stretched to 704×143 at (28, 60). |
| 6 | `ourItemScroller` | `AbstractItemScroller(viewW=650, viewH=117, itemSpacing=92)` at (54, 74). See §5.2. |
| 7 | Sort label | TextField 56×19 at (40, 40). casualA01 **17** 0x626564 (6448484), indent 4. Text `SortBox_SortBy` **10061** "Sort by:". |
| 8 | `_sortBox` | `CarTownComboBox` at (40+56+4 = **100**, 40). See §5.3. |
| 9 | `_searchBox` | `SearchBox` at x = max(330, sortBox.x + sortBox.width + 26) = **330** (100+185+26 = 311), y = 40. See §5.4. |
| — | Back button | Added by BuyCar (§8). |

Tab click (`TAB_CLICKED`) sets `ourFilterType = e.integer` and calls `populateScroller()`. This rebuilds `_allCarSprites` but does not refresh the scroller. Only the Shop tab is visible, so this never matters in practice. `MOUSE_UP` on the panel dispatches `MainPanels.MOUSE_UP`.

### 5.1 Which cars are listed

`populateScrollerProgressive()` walks `StaticData.carsList` (catalog `<cs><c>` order) and keeps a car if either condition holds:

1. `CarHelper.shouldCarBeInBuyCarStore(car, serverTime)`:
   - `ipo == 1` (isAlwaysPurchaseable), **or**
   - `ip == 1` **and** (`dla == 0` or `dla > now`) **and** `dfa < now` **and** `db != 1` **and** not `FerrariExperienceIntegrationHelper.isCarRestrictedFromPurchasingOutsideShowroom(carID)`.
   - A missing `dfa` counts as 0. When `ipo = 1`, the parser also forces `ip = 1`, `il = 0`, `dla = 0`, `dfa = 0`.
   - The Ferrari restriction is true when the car id is in `atelierUserCarLibrary`. The contents of that library are not determined; assume none.
2. `CarHelper.shouldCarBeInBuyCarStoreAndHasEntourage(car, self)`: `ip == 1` and the user has an entourage record for the car.

With the shipped `US.xml` and `now` = today:
- 749 cars in total, **370** listed.
- None has `ipo = 1`.
- No car is in early release, because the maximum `dn` is 1386637929 (2013).

Car attributes used here (`Car.Map`):

| Attribute | Field |
|---|---|
| `id` | carID |
| `y` | modelYear |
| `m` | make |
| `md` | model (plain text and HTML) |
| `p` | price (coins) |
| `cp` | creditPrice |
| `cm` | canUseMoney |
| `cc` | canUseCredit |
| `ml` | minLevel |
| `mgv` | minGarageValueTier |
| `ip` | isPurchaseable |
| `il` | isLimited |
| `q` | limited quantity |
| `dla` | dateLastAvailable (s) |
| `dfa` | dateFirstAvailable |
| `da` | dateAdded |
| `dn` | dateNormalInventory |
| `cl` | carClassID |
| `s` | score (base hp) |
| `xp` | xpEarned |
| `d` | description id in the "Car" bundle |
| `wld` | waitingListDays |
| `wlm` | waitingListDeposit |
| `me` | minEntourage |
| `db` | exclusive drive-by |
| `so` | sortOrder (not used here) |

`carCollectionID` reads an attribute whose name string is still encrypted. It is most likely `ccid`, since that is the only unmapped catalog attribute that fits, but this is not proven.

**Order:**
1. The kept cars are sorted by `orderedCars()`. With the initial combo value `"new"`, this hits the `default` branch, which is `sortByAdded`.
2. They are built as `BuyCarItem`s progressively: 14 on the first call, then up to 8 ms of work per `ENTER_FRAME`. The scroller is appended as items are built.
3. `updateItemScroller()` re-sorts via `filterList()` (§5.3).
4. AS3 `Array.sort` is not stable. The order of cars with equal `da` is therefore not determined.

### 5.2 Scroller and tiles

`updateItemScroller()` runs on construction, on sort change and on search change:

1. `clearAll()`.
2. **Mystery boxes first** (§7):
   - the "normal" box (lowest available of levels 3 → 1), then
   - levels `4 .. mysteryBoxModels.length` that have `a=1`.
3. The filtered and sorted cars.
4. `_newCarsMessage`: a transparent 154×80 Sprite. It holds a TextField at (10,16): casualA01 **24** 0x5C768F (6059663), centred, autoSize CENTER, multiline. Text `NewCarsAdded` **10046** "More cars added / all the time!" (two lines).
5. `_emptyItemForEndSpacing`, an empty Shape.
6. `_paging.currentPage = 1`.

`AbstractItemScroller(650,117,92)`:
- `itemsPerPage = floor(650/92) = 7`.
- Item i is at x = i*92 inside a container masked to 650×117. Item y is not set (0).
- Arrows: `GameButton(BtnScrollArrowLeft)` (char **1459**, 43.7×54.3). The right arrow is the same graphic rotated 180°. `positionArrows(25,61)` places the left arrow at (-25, 61) and the right at (675, 61), in scroller coordinates. An arrow is visible only when paging in that direction is possible.
- Page buttons: `ScrollerPaging(684)` container at (325, 117). It is hidden when the total page count is 1.
- Paging tweens `container.x` to `-items[firstIdx].x` over 0.5 s with `Quad.easeOut`. Thumbnails on the visible page are loaded on tween complete.
- With 6 boxes + 370 cars + 2 spacers = 378 items, there are ceil(378/7) = **54 pages**.

**BuyCarItem** extends `StoreItem(item, 0, null, isCar=true)`. The Item it builds:
- `price = p`, `creditPrice = cp`, `canUseMoney`, `canUseCredit`, `isAvailable`, `isLimited`, dates.
- `name` = `BuyCarItem_Name` **15399** "{car:modelyear} {car:modeltexthtml}". This is the tooltip on `ourBG`.

Tile layout (from StoreItem; see `edit_garage.md` §3.5 for full details):
- `ourBG` at (7,6) with `StoreItemNewIconBg` (char **2802**, 87×84).
- Thumbnail centred at (bg.x + 87/2 + 3, bg.y + 84/2 + 3).
- Price field at (0,84). Locked label (casualA01 14 0xAE0000) at y = 84. Early-release label (casualA01 14 0x2A8CC4) at (13,84).
- Clock icon at (71 + w/2, 3 + h/2) when `il = 1`, with tooltip `Item_LimitedInventory` 10963 "Limited Inventory!".
- An invisible 1 px pad at x = 97.

BuyCarItem-specific values:
- `mouseChildren = false`, `redOverlayDisabled = true` (never shows a red "unaffordable" bg).
- `ourLockIcon` and `ourLockedBg` are forced invisible, so locked cars show no lock art.
- `lockTooltipLabel` is `MinGV` 18590 "GV {gv}" if `mgv != 0`, otherwise `MinLevel` 10047 "Level {minlevel}". The same text replaces the locked label.
- `isLocked = !isAvailable`. `StaticData.updatePurchaseableItemsForUser` sets `isAvailable = ml <= level && mgv <= garageValueTier`.
- Bottom line for cars (`updatePurchasable`, isCar with serverTime):
  - `early = now <= dn`
  - price field visible when `!isLocked && !early`
  - locked label visible when `isLocked && !early`
  - early label `Item_EarlyRelease` 10935 "Summer Sale" and `UINewStarLabel` visible when `early`
- Price field value:
  - credit-only (`cc && !cm`): `cp`, with the credit icon
  - otherwise `ItemHelper.getDiscountedPrice(item)`. Cars are not `Item`-group discounted, so this is `p`.
  - `PriceField`: text `ItemPrice` 10921 "{price}", sansA02 15 white (size 12 if longer than 7 chars). Wrapped at x = 30 with `GlowFilter(0x5F7791,1,4,4,25,1)`. `UIIconCoin` (char 867) at (13,2) for the legacy (non-FB) variant.
- `isAffordable = (cc && cp <= credits) || (cm && p <= money)`. This has no visual effect because the red overlay is disabled.
- Thumbnail URL `getDataURL("cars/<id>/ca_<id>_th.swf")`, loaded lazily.
  - If the loaded clip has a child named `paint`, its first child is redrawn into a bitmap and tinted with `ColorTransform(0,0,0,1, r,g,b,0)` using the car's **first colour** (lowest `cc id`). It is overlaid with `ColorLayering` shadow and hilite bitmaps. The image is then offset by (-40,-40).
  - Otherwise the image is centred on its own size.
- Click (`CLICK`) dispatches `CarEvent(BUY_DETAIL, bubbles, cancelable, car.clone())`.

### 5.3 Sort ComboBox

`CarTownComboBox(dataProvider)` extends fl `ComboBox`:
- `height = 28`, `width = 185`, `labelField = "name"`, `buttonWidth = 33`.
- Text format casualA01 **16** 0x447FA2 (4489122), indent 4, embedFonts. The same format is used for dropdown cells (`CarTownComboBoxCellRenderer`).
- `dropdownWidth = 215` when the locale is not en_US.
- `rowCount = 6`, so all options show without scrolling.
- Skins: `CarTownComboScrollArrowDown/Up_*`, `CarTownComboScrollBar_thumbIcon`, `CarTownComboScrollThumb_*`, `CarTownComboScrollTrack_Skin`.
- Initial selection is index 0.

| idx | Label (locale id) | type | Comparator (on `BuyCarItem.car`) |
|---|---|---|---|
| 0 | "Added: New to Old" (10054) | `new` | `sortByAdded`: `dateAdded` descending (newest first) |
| 1 | "Model Name: A-Z" (10055) | `model` | `modelPlainText` ascending (plain string compare, case-sensitive) |
| 2 | "Manufacturer Name: A-Z" (10056) | `mfg` | `make` ascending |
| 3 | "Price: Low to High" (10057) | `pricelow` | `price` (`p`) ascending |
| 4 | "Price: High to Low" (10058) | `pricehigh` | `price` descending |
| 5 | "Level Lock: 1-100" (10059) | `levellock` | `minLevel` (`ml`) ascending |

- Sorts use coin price `p`, even for credit-only cars.
- Mystery boxes are not sorted. They always come first.
- `CHANGE` calls `updateItemScroller()`.
- An unused `sortCars` comparator also exists: `sortOrder` descending, then make, then model.

### 5.4 Search box

`SearchBox` wraps `UISearchBox` (char **2049**, 139.35×28):
- The shape background is at (0,0).
- `searchField` is an input TextField (Dom Diagonal Bold BT 16, #333333) at (29.2, 4.55), about 105 wide. Its style is cascaded to casualA01.
- On every text `CHANGE`: `searchVal = StringUtil.trim(text)`, then the event is re-dispatched.
- Clicking the field dispatches `ApplicationEvent.UNFULLSCREEN`.

BuyCarPanel: if `searchVal != _lastSearchValue`, it stores the value and calls `updateSearchTerm(searchVal)`. That sets `_searchTerm` and calls `updateItemScroller()`.

Filter (`filterList`):
- An empty term means all cars.
- Otherwise a car is kept when `(make.toLocaleLowerCase() + " " + modelPlainText.toLocaleLowerCase()).indexOf(term.toLocaleLowerCase()) != -1`. The year is not part of the match.
- Mystery boxes are always shown, whatever the search term.

`BuyCar.showCar(car, filter)` with a non-null filter calls `_panel.updateSearchTerm(filter)`. This filters the list but does not write the text into the field.

---

## 6. Selecting a car (`handleBuyDetail` → `showCar(car)`)

### 6.1 Reset (`clearCar()`)

`clearCar()` hides or removes:
- `_additionalInfo`, `_warningText`
- the mystery box display and both candidate car displays
- the new-prices announcement
- the CTA, make and model fields, colour picker, class icon, rating card
- both price displays, the early-release label, the XP text
- the limited and out-of-stock labels, both unlock messages
- the showroom, lab and entourage buttons, the collections info

It also kills the old `CarDisplay` and sets `_selectedUserCar = null`. The CTA is removed from the container (or set invisible).

### 6.2 What is shown

1. **Make / model**:
   - `_fldMake` text = `CarValue(car).getMakeString(locale)` (the make), casualA01 31.
   - `_fldModel` text = `car.modelFlashHTMLText`, casualA01 47.
   - Positions: (436,61) and (431,92). If `carCollectionID != 0`, they move to y = 0 and y = 32 instead.
2. **Class icon**: `CarClassRating<cl>` inside `_classIconContainer` at (431,175). Label "Class:" at (442,157) becomes visible.
3. **Performance card** `PerformanceCard` at (501,179):
   - `UIPerformanceRatingIconBig` (char **2408**, 51×53) at (0,0).
   - A Swis-font TextField, size 35, colour 0x55A5E0 (5613024), at (51, 0).
   - Text = `userCar.hp`. For a stock car this is the catalog `s` (score). Non-stock parts would add their category `s`, but a stock car has none.
4. **XP text** (field `_earlyReleaseText`, a misnomer):
   - New TextField at (437, 298), width 280, autoSize LEFT, casualA01 **26** 0x5C6E82 (6057602).
   - Text `XPGain` **10048** "XP Gain: {xpearned}", using catalog `xp`.
   - It moves to y = 320 for time-travel cars.
5. **Description**: `_warningText` (433,332) shows `car.description` (the "Car" bundle string `d`, or empty when `d = 0`). It moves to y = 365 for time-travel cars. It is visible.
6. **Colour swatches**:
   - `ColorPicker` (garage `com.ciestudios…ui.ColorPicker`, code class `ColorPicker__18656`) built from `lookupCarColors(carID)`. These are the catalog `<ccs><cc id cid>hex</cc>` entries for the car, sorted by `id` ascending.
   - Placed at (431, 260). It is added to the container only on `CarDisplayEvent.DRAWING_COMPLETE`.
   - Each swatch is a `ColorPickerButton`:
     - `UIColorPickerBubble` (char **3363**, 42×36.8) whose `colorSprite` draws `drawEllipse(0,0,37,31)` in the colour.
     - Laid out left to right with `x += width + 4`.
     - RollOver tweens the body to 1.2× (0.1 s, `Quad.easeOut`, re-centred). RollOut tweens back.
     - There is no selected-state highlight.
   - The initial colour is the first one: `_selectedUserCar.paintColor = colors[0]`.
   - Clicking a swatch sets `_selectedUserCar.paintColor`. `CarDisplay` listens for the `paintColor` property change and redraws (`refresh()`).
   - Time-travel cars hide the picker.
7. **Car display**:
   - `_selectedUserCar = UserCar.CreateFromCar(carID)`, with stock parts from the catalog `dwh`, `dt`, `dw`, `dbk`, `dho`, `dhl`, `dtl`, `dha`, `dg`, and `rideHeight = 1`.
   - `new CarDisplay(userCar, CarDisplay.PERSPECTIVE_VIEW, isReversed=false)` at **(200, 390)**, scale 1.
   - Inside CarDisplay, the rendered bitmap container is at (-243, -449). The loading preloader `LoadingAnim` is at (0, -120).
8. **Prices and Buy buttons**: see §6.4.
9. **Limited inventory** (`il = 1`, and the user has no entourage for the car):
   - `qty = car.getQuantity(serverNow)` = `round(q - q/(dla - da) * (now - da))`, in seconds. It is 0 after `dla`.
   - `qty > 0`: `UILimitedReleaseLabel` at (437,368):
     - `fldTitle` = `Item_LimitedInventory` 10963
     - `fldRemaining` = `Header_remaining` 12467 "remaining:"
     - `quantity` = the localized number
   - `qty <= 0`: `UIOutOfStock` at (437,368):
     - `fldTitle` = `Item_OutOfStock` 12468 "Out of Stock"
     - `fldRemaining` = "remaining:"
     - Both Buy buttons and both prices are hidden.
10. **Time-travel cars** (`TimeTravelHelper.isTimeTravelCar`):
    - `TimeTravelCarInformation` is shown, with the XP text moved to y = 320 and the description to y = 365.
    - `BackToTheFutureLogo` appears in `ourBrandIcon` (260,85).
    - The colour picker is hidden. The "Visit Lab" button (306,467) is shown. It calls `LocationHelper.visitLocation(2)` and dispatches `MissionTaskEvent.WENT_TO_LOCATION "2"`.

### 6.3 Early release

- `early = CarHelper.isEarlyRelease(car, serverTime)`, which is `serverNow <= dn`.
- In that case there is no coin purchase.
  - `UIEarlyModelReleaseLabel` is added at (330, 467 - label.height + 5).
  - Texts: `fldSavings` = BuyCarLocale **12461** "10% Off!", `fldTitle` = **12462** "SUMMER SALE ! !", `fldSubtitle` = **12463** "Limited Time Only!", `newStar.fld` = `Star_New` **12680** "NEW!".
- Credit price during early release: `CarHelper.getCurrentCreditPrice` = `ceil(0.9 * cp)`. Otherwise it is `cp`.
- No catalog car is early-released at present-day time.

### 6.4 Price displays and Buy button states

**Credit side** (only when `cc = 1`):
- `_btnBuyWithCredits.visible = car.canUseCredit`.
- `displayCreditPrice(price)`:
  - `BuyPriceFactory.createBuyPrice()` returns `BuyPriceLegacy`, or `BuyPriceFB` when `self.getShowFBCredits()`. Both are `BuyCarPrice` symbol instances.
  - `setAsCredit()` shows the credit icon and hides the coin icon.
  - `setAmount` writes the localized number in sansA02. `fld.autoSize = LEFT`.
  - Position: x = creditsBtn.x - price.width - 45, y = 467 - 45 = 422.
  - If `price > self.credits` and FB credits are not shown, the button gets a desaturate `ColorMatrixFilter` (`FilterUtil.DESATURATE_MATRIX`). It stays clickable.

**Coin side**:
- `_btnBuyWithMoney.visible = cm && isAvailable && !early`.
- If `cm && !early`, `displayPrice(isAvailable, p, wlm)` runs, but only when `isAvailable` is true:
  - New `BuyCarPrice`, coin icon visible.
  - Text = localized `p`, sansA02.
  - Position (moneyBtn.x - width - 45, 422).
  - The button is desaturated if `p - wlm > money`.
- So a car locked by level or GV shows **no coin price and no coin Buy button**. Its credit Buy button is still shown if `cc = 1`.

**Lock messages**, when `cm && !isAvailable && !early`. They stack upward from y = 467 with a 3 px gap (`c` starts at 3):
- `ml > level`:
  - `BuyCarLockedText`, `fld` width 305, casualA01 18.
  - Text `UnlocksAtLevel` 10049 "Unlocks at level {minlevel}", or `UnlocksAtLevel_WaitingList` 10050 "… + Special Order" when `wld > 0`.
  - x = max(moneyBtn.x - (msgWidth - (305 - textWidth)), 215), y = 467 - c - height.
- `mgv > garageValueTier`:
  - `BuyCarGVLockedText`, the same layout, stacked above.
  - Text `UnlocksAtGV` 18591 "Unlocks at GV {gv}", or `UnlocksAtGV_WaitingList` 18592.

**Final coin purchasability**:
- `_carCanBePurchasedWithMoney = cm && isAvailable && !early && (!il || qty > 0 || hasEntourage)`.

**Waiting list** (`setWaitingListControls`):
- `atFront` = the waiting list's `currentPosition == 0` if a list exists, otherwise `wld == 0`.
- If purchasable with money, `wld > 0` and not at the front: show `_waitingListMsg`, `_checkInButton` and `_checkInIcon`.
  - Check-in dispatches `CarEvent.WAITING_LIST_CHECK`.
  - `CarEvent.WAITING_LIST_UPDATED` re-runs this method.
- If at the front and purchasable, the coin button and price are shown. If not at the front, they are hidden.

**Entourage** (`me > 0`, `setEntourageControls`):
- Applies if purchasable with money and the entourage is incomplete.
- The coin Buy button and price are hidden. The Recruit button is shown.
- A `BuyCarLockedText` with `CarEntourageHelper.getPriceFieldTextForCar(car, p)` is placed at (moneyBtn.x - width, 422).
- Recruit opens `CarEntourageRecruitPopup`. Closing it re-runs `showCar`.

### 6.5 Buy click (no RPC yet)

- **Coins** (`onBtnBuyWithMoney` → `buyUserCarWithMoney`):
  - If `cm` and the money is short, dispatch `CarTownErrorEvent.INSUFFICIENT_MONEY` and stop. Short means `p > money` when `wld == 0`, or `p - wlm > money` when `wld > 0`.
  - Otherwise call `hideAllElements()` and dispatch `UserCarEvent(PREVIEW_CAR, userCar)` with `isMoney = true`.
  - `hideAllElements()` hides the container, panel, both buttons, class label, extra info, time-travel info, brand icon, lab, showroom and entourage buttons, description, waiting-list message, check-in button and icon.
- **Credits** (`onBtnBuyWithCredits`):
  - If `cc` and `!MyUserHelper.canAffordCreditsPrice(self, currentCreditPrice)` and the platform does not support cash purchase, dispatch `INSUFFICIENT_CREDITS` and stop.
  - Otherwise `hideAllElements()` and `PREVIEW_CAR` with `isPoints = true`.
- The chosen paint colour travels in `userCar.paintColor`.

---

## 7. Mystery boxes in the list and preview

Mystery box data comes from the catalog `<myss ex="…"><mys id itid cp rsp a cids ccls fcls/>`.
- `packageLevel = id`, `isAvailable = a`, `itemID = itid`, `creditPrice = cp`, `respinCreditPrice = rsp`.
- `cids` is the cars list. `ccls` is the candidate cars list. `fcls` is the feature cars list. Cars in `ex` are excluded via `MysteryBoxHelper.parseCarsList`.

Listing (`updateItemScroller`):
1. `getNormalMysteryBox()` loops levels 3, 2, 1 and keeps the **last** available one, which is the lowest available level. If none is available, it uses level 1.
2. Then levels 4 to `models.length` (11), each only when `a = 1`.
3. Shipped catalog: levels with `a=1` are 1,2,3,4,5,9,10,11. The list is therefore **level 1, then 4, 5, 9, 10, 11 = 6 tiles** before the cars.

Box tile, `MysteryBoxStoreItem(item)`:
- Built as `StoreItem(item, 0, null, isCar=true)` with serverTime null.
- `redOverlayDisabled = true`. Lock icon and lock bg are hidden.
- `isLocked = minLevel(1) > level`.
- `isAffordable = creditPrice <= credits`.
- `ourPriceField.priceField.visible = false` (number hidden), and `ourPriceField.x = 27`, so only the credit icon shows.
- Thumbnail `cars/mysterybox/thumb<level>.swf` for level >= 3, otherwise `cars/mysterybox/thumb.swf`, in a `SelfCenteringLoader`.
- Name `MysteryBoxColor` 15765 "{color;capitalize:first} Mystery Box", with colour words 15771 bronze, 15770 silver, 15769 gold, 16494 diamond, 17049 High Octane, 21565 Ferrari, 24340 Lamborghini, 27924 "American Muscle" (level 11).
- Click dispatches `MysteryBoxEvent.BUY_DETAIL` with `mysteryBoxItem`.

`MysteryBoxItem`:
- `price = 0`, `canUseMoney = false`, `canUseCredit = true`, `creditPrice = model.cp`, `minLevel = 1`, `itemCategory = CAT_MYSTERY_BOX`.
- `buyActionName = "buymysterybox"`.
- Colour constants: BRONZE 0xCC6633, SILVER 0xCCCCCC, GOLD 0xFFCC33, DIAMOND 0x333534, HIGH_OCTANE 0xFF6600, AMERICAN_MUSCLE 0x0000FF, CONVERTIBLE 0x00FFFF, CONCEPT 0x66CCFF, FERRARI 0xFF0000, LAMBORGHINI 0xFF0000.

Preview (`handlePreviewMysteryCarBox`):
1. Clear the car display and the time-travel info.
2. `_selectedOtherItem = box`. Hide the class label and the description. Show the credit Buy button.
3. Candidates: take `candidateCarsList`, sort by price descending, keep the first min(10, n), and shuffle. Features: shuffle `featureCarsList`. The display list starts with the first feature, with any duplicate of it removed from the candidates.
4. If there is one display car, show it at (670, 420) at scale 1, not reversed.
5. If there are two or more, show the second at (484, 340), scale 0.6, reversed. Show the first at (670, 420), scale 1. Both use the car's first colour, `PERSPECTIVE_VIEW`.
6. Make field = box name. Model field depends on level:
   - level 4: `LimitedEditionCars` 16515
   - level 9: `Ferrari_Inside` 21685
   - level 10: `LamborghiniCarsInside` 24369
   - otherwise: `MysteryCarCouldBeAnything` 10052 "It could be anything!"
   - Fields at y = 61 and 92.
7. Box art `cars/mysterybox/angle_<level>.swf` in a `SelfCenteringLoader` at (200, 300).
8. Reward text at (464,160), casualA01 26 0x5C6E82, from `MysteryBoxHelper.getRewardLevelsText()`:
   - 20390 "Two Reward Levels:", 15772 "Three…", or 16512.
   - `i = 4` if any of models[3..7] is available, else 3. Subtract 1 if a geo sale discount is below 1.
9. Level picker:
   - `ColorPicker(getColorPickerArray())`: BRONZE, SILVER, GOLD for available levels 1–3.
   - Scale 0.8 at (464,200).
   - Picking a colour dispatches `MysteryBoxEvent.UPDATE_BOX_PREVIEW` with `packageLevel` 1–10 mapped from the colour. The mediator re-runs the preview with that level.
10. `_additionalInfo` at y = 260 = `MysteryBoxHelper.getDescription(level)`.
11. Level >= 4: hide the reward text and the picker, and move the description to y = 160.
12. Credit price displayed at (creditsBtn.x - w - 45, 422). The coin side is hidden (`canUseMoney = false`). Waiting-list controls are hidden.
13. Buy dispatches `MysteryBoxEvent.PREVIEW_MYSTERY_BOX` with `isPoints` (credits) or `isMoney`. This goes to the same placement flow with a `MysteryBoxFloorObject`. The later purchase uses `buymysterybox` (not traced in this spec).

---

## 8. Back button

- `new TextButton(Button_Back 10504 "Back", TextButton.RED, w=88, h=47, fontSize=24, false, icon)`.
- `icon` is a Sprite with a white filled triangle: moveTo(0,7) → (10,0) → (7,13) → (0,7).
- Added to `_panel` at (32, -30). `DropShadowFilter(5, 45, 0, 0.3, 0, 0, 1, 0)`.
- Click:
  1. `self.resetLastViewedShowroomCarId()`
  2. `die()`: dispose the bg and halo bitmaps, kill the CarDisplay.
  3. Dispatch `BuyCarEvent.BACK`.

`BuyCarMediator.onBack`:
1. Dispatches `MainPanels.DEFAULT_MODE`.
2. Re-dispatches `BACK`. No other listener exists.
3. Dispatches `GarageValueEvent.SHOW_GARAGE_VALUE_METER`.

`DEFAULT_MODE` is also heard by:
- `BuyCarMediator.removeDisplay`, which removes the view.
- `HudMediator.showHud`
- `MissionDockMediator.onShowDock` (visible + `showNewAgain`)
- `AvatarWorkerManagerMediator.unhideAllAvatars`
- `BottomNavMediator.leaveEdit` (`showView` + `switchToDefaultMode`)
- `SetEditGarageFalseCommand`

BuyCar is also removed on `UserCarEvent.CAR_PURCHASED`, `UserCarEvent.MYSTERYCARBOX_PURCHASED`, and on `BackToTheFutureEvent.GOTO_GARAGE` from the view.

---

## 9. After Buy: placement flow, then the `buycar` RPC

### 9.1 PREVIEW_CAR handlers

| Handler | Effect |
|---|---|
| `CopyUserItemsForEditGarage`, `SetEditGarageTrueCommand` | Enter edit-garage state. |
| `DisplayEditGarageForCarPurchaseCommand` | Adds `EditGaragePanel(761, 177, …, showFloorControls=false)` to GameBase at `numChildren-2` (if one is not already there), then calls `setToCarStorage()`. That is the storage tab showing car storage. |
| `BottomNavMediator` | `checkIfNeedToGoHome` (returns to your own garage if you are away) and `enterEditMode` (hides the bottom nav and its default controls). |
| `GameBaseMediator.handleSwitchToEditMode` | `view.onPanelsEditMode(e)`. |
| `GameBaseMediator.handlePreviewCar` | `dragMgr.onPreviewNewCar(e)`. |

`FloorObjDragManager.onPreviewNewCar`:
- Creates `CarFloorObj(userCar, 0)` with `buyingWithMoney` / `buyingWithPoints` set from the event.
- Mouse is disabled on it. It is scaled by `gameSpace.scaleX` and added to GameBase at (300,300).
- Handle offset (-54, -45).
- The drag listeners start. The car follows the mouse, so the screen is in **placement mode in the garage**.

### 9.2 Release outcomes

- **On a vacant grid cell**: the car is placed and `showBuyConfirm()` runs.
  - `BuyConfirm(car, buyingWithPoints, 328, 364, false, early)`, then `x = 320`, `y = 467 - 50 = 417`. Added to contextView.
  - BuyConfirm is a white round rect 404×93 (radius 20) with a 3.5 px stroke 0x5F7791.
  - Text at x = 35, 240×84, casualA01 24 0x5B5B5B, leading -3:
    - credits: `Item_BuyForCredits` 11262 "Buy <font color='#387899'>{itemname}</font> for {cost} credits?". The cost is `ceil(0.9*cp)` when early.
    - coins: `Item_BuyForCoins` 10966 with `p`.
  - OK `IconButton(OK_BUTTON)` at (280,31) and Cancel `IconButton(CLOSE_BUTTON)` at (344,31), both scaled 1.2.
- **On a closed cell, or off the floor plane**: `PREVIEW_CAR_CANCELED`, which leads to `PlaceCarFailedCommand`.
- **Dropped on the edit panel (storage)**: `MainPanels.MOUSE_UP` → `onStoreFloorObj` → `StoreCarCommand`. The car has no `userCarID`, so it dispatches `CONFIRM_PURCHASE_CAR` → `ShowBuyConfirmationCommand`. That shows the same `BuyConfirm` at (320, 417).
- Off-grid drops at level < 3 show a street-sign popup `DragToBuy` 10017 at (209,254).

### 9.3 OK in the drag manager (`onBuyConfirmOk`)

1. If coins and `p > money`: remove the preview and dispatch `INSUFFICIENT_MONEY`.
2. If credits and `cp > credits + spokenForCredits`: dispatch `INSUFFICIENT_CREDITS` with `buyActionName = "buycar"` and `buyActionParam1 = carID`. On success it retries.
3. Otherwise:
   - `carColorID` = the `cc id` whose colour equals `userCar.paintColor`, or 0.
   - Dispatch `UserCarEvent.PURCHASE_CAR` with `{userCar, carID, xPos = h, yPos = v, rotation = 0, carColorID, isMoney, isPoints, buyAndInstall = true, obj = CarFloorObj}`.
   - Then dispatch `MainPanels.DEFAULT_MODE`, which exits edit mode.

OK in `ShowBuyConfirmationCommand` (storage drop):
- The same colour lookup.
- `PURCHASE_CAR` with `xPos = 0`, `yPos = 0`, `rotation = 0`, `buyAndInstall = false`, no `obj`.
- With FB credits and too few credits, it first raises `INSUFFICIENT_CREDITS` (buycar).

Cancel:
- The drag manager removes the preview and dispatches `DEFAULT_MODE` for an unbought car.
- `ShowBuyConfirmationCommand` calls `resetLastViewedShowroomCarId()` and dispatches `DEFAULT_MODE`.
- Either way, the user returns to the normal garage, **not** to Buy Cars.

### 9.4 RPC `buycar`

`BuyCarCommand`:
- `floor = buyAndInstall ? self.currentFloor : 0`.
- Calls `new BuyCarRequest(userCar, carID, xPos, yPos, rotation, carColorID, isMoney, floor, obj, suppressWallPostOption, isTutorialPurchase)`.

`BuyCarRequest`:
- `remoteCallName = "buycar"`, `remoteServiceName = null`.
- `requestVars` (positional `p`):

| idx | value |
|---|---|
| 0 | carID |
| 1 | xPos (grid h; 0 for storage) |
| 2 | yPos (grid v; 0 for storage) |
| 3 | rotation (always 0) |
| 4 | carColorID (catalog `<cc id>`; 0 if no match) |
| 5 | isMoney ? 1 : 0 |
| 6 | floor (`currentFloor` when placed, 0 when stored) |
| 7 | isTutorialPurchase ? 1 : 0 |

**Response** `<… es="1" gv="…" ucid="…" lp="…" me="…" xpe="…" wpid="…"/>`. On `es == 1`:
1. If `carID == lastViewedShowroomCarId` and feature `showroombuylog` is active, log CustomLog id 118.
2. Local currency:
   - coins: `money -= p` (or `p - wlm` if `wld > 0`)
   - credits: computed as `ceil(0.9*cp)` if `now <= dn`, else `cp`, and applied via `UPDATE_MONEY.credits = -n`
3. `self.garageValue = Number(@gv)`.
4. `ucid` is the new userCarID. `lp` is the licence plate.
5. Placed (`floor != 0` and `obj`):
   - Fill in `obj.userCar` (userCarID, licensePlate, placeID = floor, xPos, yPos, datePurchased = now).
   - Dispatch `ADD_CAR_TO_USER_INVENTORY`, then `CAR_PURCHASED` (with `suppressWallPostOption`), then `FloorObjEvent.ADDED_TO_SPACE`.
6. Stored: set userCarID, lp and datePurchased; `self.addUserCar(userCar)`; dispatch `PLACED_CAR_STORAGE`.
7. `UserEvent.UPDATE_MONEY`: `amount = int(@me)`, `credits = -n`.
8. `UserEvent.UPDATE_XP`: `amount = int(@xpe)`.
9. If `@wpid` is present: `wpidModelManager.addWpid(WPID_BUY_CAR, ucid, wpid)`.
10. If `carCollectionID != 0`: `CAR_COLLECTION_PURCHASE`. Otherwise `OPEN_CAR_PURCHASED_WALLPOST`.
11. Then:
    - add time-travel included items
    - remove the waiting list (coins)
    - reset entourage data (coins)
    - dispatch `MissionTaskEvent.BOUGHT_CAR_ID`

On failure:
- Dispatch `PURCHASE_CAR_FAILED` with the obj and userCar.
- `@em == 52` → `INSUFFICIENT_MONEY`. `@em == 53` → `INSUFFICIENT_CREDITS`. Anything else → error dialog.

**Local server comparison** (`cartown_local_server.js` case `'buycar'`):
- It reads only `params[0]` and always deducts 5000 coins.
- It always installs the car at x=12, y=8, ii=1 with paint 16777215.
- It returns `<x es="1" m=… c=…><c …/></x>`.
- The client does **not** read `m`, `c` or the `<c>` child. It needs `gv`, `ucid`, `lp`, `me` (new money total, used as `UPDATE_MONEY.amount`) and `xpe`, and optionally `wpid`.
- The server also ignores x/y/rotation/colour/isMoney/floor.

---

## 10. Not determined

- The exact rendered size of `StyledTextButton` panel buttons, so the exact x of the Buy buttons and the price displays to their left.
- `FerrariExperienceIntegrationHelper.atelierUserCarLibrary` contents. These would exclude some cars from the list.
- The attribute name for `carCollectionID` (encrypted string; probably `ccid`).
- The tie order for cars with equal `da`, `p`, `ml`, make or model (AS3 sort is unstable).
- `MysteryBoxItem.isAvailable` is false at construction, so `StoreItem.onMouseDown` does nothing for boxes. The click works through the `CLICK` listener. Whether anything later sets `isAvailable` is not traced.
- The internals of `ScrollerPaging` buttons, the `TextButton` RED/BLUE/YELLOW art, and `IconButton` symbols.
- Whether `BuyPriceFB` / `PriceFieldFB` (Facebook-credits variants) apply. This depends on `self.getShowFBCredits()`.
