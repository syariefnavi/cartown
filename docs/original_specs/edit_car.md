# Edit Car (Customize) screen: original behaviour spec

Source: decoded AS3 class dumps (`scratchpad/cls/*.js`) and the raw bundle. Classes: `EditCar`, `EditCarPanel`, `EditCarMediator`, `DisplayEditCarCommand`, `CarPartStoreItem`, `WheelCarPartStoreItem`, `PurchasableStoreItem`, `CarPartSubmenu`, `AbstractCarPartSubmenuItem`, `CarPartTireWidthSubmenuItem`, `CarPartWheelSizeSubmenuItem`, `BuyConfirm`, `ColorPicker` (`com.ciegames.cartown.views.panels.colorpicker`), `ColorPickerToPurchasableItemConnector`, plus the part RPC requests. Symbol ids are CarTownMain.swf character ids. Locale ids resolve against `cdn/locale/en_US`.

Constants: `STAGE_WIDTH = 760`, `PLAY_HEIGHT = 467`. Filter notation is the same as in `buy_car.md`.

`EditCarDisplay.js` exists in `cls/`, but `EditCar` does not use it. It uses `CarDisplay` directly. `CustomizeGraphics` (the custom-graphics editor) is a separate screen and is only referenced here.

---

## 1. Entry

- **CarOptions** (the car popup) adds a `GameButton(BtnEdit)` named "Customize" at (304, 56) in its container. Its `fld` is set to `Button_Customize` **10900** "Customize".
  - On `MOUSE_DOWN` it dispatches `UserCarEvent(EDIT_CAR, bubbles, cancelable, userCar)` on GameBase, then closes CarOptions.
- `UserCarEvent.EDIT_CAR` → `DisplayEditCarCommand`:
  1. `advancedPopupManager.removePopUp()`, then `suppressStageDependentPopups = true`.
  2. `editCar = new EditCar()`, then `editCar.init(event.userCar, self, serverTime)`.
  3. Inserts it into `contextView` at the Hud's index. That is above BottomNav and below Hud, the same as Buy Cars.
  4. If `event.gotoSubTab` is non-empty, calls `gotoEditCarSubTab(name)`. This selects the sub-tab whose localized label matches.
  5. Dispatches `MusicEvent.SWITCH_TO_EDIT_LOOP`.
- `AvatarWorkerManagerMediator` hides all avatars on `EDIT_CAR`.
- `EditCarMediator.onRegister`:
  - dispatches `EditCarEvent.START`. HudMediator handles it with `hideGVMeter`, which sets `forceMeterHidden = true` and hides the GV meter.
  - If the tutorial is not complete, calls `view.disableStorageTab()`.
- `EditCar.init` sets `PopupQueue.setPopupContext(LEGACY_POPUP_ONSCREEN)`.
- The bottom nav is not hidden explicitly. The full-stage `EditBG` covers it, because EditCar sits above BottomNav. The HUD stays on top.

---

## 2. Display tree (EditCar)

Children are listed in z-order, bottom to top.

| # | Child | Symbol / type | Position | Details |
|---|---|---|---|---|
| 1 | background | `EditBG` (char **586**, 760×700) | (0,0) | Added in the constructor. `name = "EditCar"`. |
| 2 | halo | `Bitmap(BuyCarGroundHalo)` (char 1313, 460×74) | (0, 332) | |
| 3 | `ourCarDisplay` | `CarDisplay(previewCar, PERSPECTIVE_VIEW, false)` | **(200, 390)** | Displays `ourUserPreviewCar = userCar.clone()`. The real car is not touched until a purchase. |
| 4 | `_fldMake` | TextField, autoSize LEFT, width 320 | (456, 101) | casualA01 **31** white, kerning. `GlowFilter(0x531A16, 1, 5, 5, 50, 2)`. Text `CarYearMake` **11077** "{car:maketext}". |
| 5 | `_fldModel` | TextField, autoSize LEFT, width 320 | (451, 132) | casualA01 **57** white, kerning, same glow. Text = `car.modelFlashHTMLText`. If the width is over 290, it is scaled uniformly to 290/width. |
| 6 | class label | TextField, autoSize LEFT | (463, 200) | sansA03 **10** 0x515F72, kerning. Text `BuyCar_ClassIconLabel` 10363 "Class:". |
| 7 | class icon | `CarClassRating<cl>` (101 → char 618, 102 → 613, 103 → 622, 104 → 620, 105 → 608) | (451, 220) | Replaced on `UPDATE_CAR_INFORMATION`. |
| 8 | `_ratingCard` | `PerformanceCard(previewCar.hp)` | (521, 225) | `UIPerformanceRatingIconBig` (char 2408) plus a Swis 35 number in 0x55A5E0 at x = 51. Updates live on the preview car's `PROPERTY_CHANGE`, for example while previewing upgrades. |
| 9 | `ourEditPanel` | `EditCarPanel(760, 233)` | y = 467 | See §3. |
| 10 | `ourPaintColorPicker` | `ColorPicker` (cartown colour picker), `hideCloseButton()` | (29, 526) | Hidden. See §5.2. |
| 11 | `ourTimeTravelInformation` | `TimeTravelCarInformation` (char 1325) | (448, 300) | `fld` = `BTTFLocale.TimeTravelCarInfo` 12252. Hidden. |
| 12 | `ourChalkboardPerformanceNumber` | `ChalkboardPerformanceNumber` (char **1327**, 113×59) | (640, 179) | Contains a TextField at (13, 4): autoSize CENTER, casualA01 **38** 0x009932 (39218), kerning. Hidden. Shown for BTTF conversion previews with "+performanceDelta". |

---

## 3. EditCarPanel (bottom bar)

Class chain: `EditCarPanel` → `MainTabbedStack` → `TabbedStack`.
- `MainTabbedStack(760, 233)` uses the defaults tabsX = **90**, tabsY = **-36**, tabsSpacing = **76**.
- The panel is at y = 467. `addContent()` builds the children below. `super.addContent()`, which adds the cash register, runs last, and then `changeStoreMode()` runs.

| Child | Details |
|---|---|
| Chrome | Store mode: `UIBgFrame` (char 276) stretched to 760×233. Storage mode: `UIBgBrownFrame` stretched to 760×233. |
| Main tab 0 "New" | `addTab(Tab_New 10062, BtnNewItems char 1361)`, then `visible = false`. |
| Main tab 1 "Shop" | `addTab(Tab_Shop 10063, LocalizedShopButton)`. Icon `BtnShop2` (char 1365). Selected initially. x = 90, y = -36. Bg `UITabMainBg` (char 2090, 70×41.45). |
| Main tab 2 "Storage" | `addTab(Tab_Storage 10425 "Storage", BtnStorage char 1577 (62.15×52.9), TabMain.BG_BROWN)`. x = 166. Bg `UITabMainBrownBg` (char 2092). |
| `_subTabbedStack` | `SubTabbedStack(708, 144)` at (26, 58). Defaults: tabsX = 87, tabsY = -27, spacing = 51, chromeType ROUNDED_BG (1). Chrome is `UIWhiteStrokedRoundedBg` (char 70) stretched to 708×144. |
| `_itemScroller` | `AbstractItemScroller(650, 117, 92)` at (54, 74), `positionArrows(25, 61)`. 7 items per page. This is identical to Buy Cars (`buy_car.md` §5.2). Each tile sets `y = 5`. |
| `_optionsSubmenu` | `CarPartSubmenu` at (453, -130), which is stage (453, 337). Size options for wheels and tires (§4.4). |
| `_customizeCarConfirm` | `ConfirmCarCustomizationDialog`: 300×150, title `CustomGraphicsConfirm` 10967, confirm button (50,100), cancel button (150,100). Positioned at x = 760 - w - 20, y = -100. It is hidden and **never added** to the display list. |
| Cash register | From `MainTabbedStack`: Sprite at (32, 200) containing `CashRegister` (`BtnCashRegister` char 2088) with `DropShadowFilter(4, 90, 0, .3, 10, 10)`. A 115×60 casualA01 16 white text at (btn.w/2 + 10, btn.y - 30) reads `Bin_DropToRecycle` 10919. Visible only in Storage mode. |
| Done button | Added by EditCar: `CarTownButtonFactory.createPopupFrameButton(Button_Done 10571 "Done", BUTTON_GREEN)` at x = **695**, y = 0 (panel coordinates). See §7. |

Tab art:
- `TabMain` puts its icon at (bg.width/2, 30).
- `TabSub` puts its icon at (bg.width/2, 25), with bg `UITabSubBg` (char **3355**, 53.65×31.05). The bg is visible only when the tab is selected.
- Every tab gets a `ToolTip` showing its name.
- If the tutorial is not complete, `hideStorageTab()` calls `hideTab(1)` and sets `_storageTab.visible = false`. Index 1 is the **Shop** tab, so both Shop and Storage are hidden (a quirk of the original code).

### 3.1 Sub-tabs

Creation order (`_addedSubTabs` index):

| idx | Label (locale) | Icon symbol (char, size) | Categories (`cpid`) | Store-mode x | Storage mode |
|---|---|---|---|---|---|
| 0 | `EditCar_Tab_Paint` 10416 "Paint & Graphics" | BtnPartPaint (2716, 40.25×35.75) | 3 GRAPHICS, 14 PAINT | 87 | hidden |
| 1 | `EditCar_Tab_Wheels` 10417 "Wheels" | BtnPartWheels (2780) | 1 WHEELS | 138 | hidden |
| 2 | `EditCar_Tab_Tires` 10418 "Tires" | BtnPartTires (2568) | 2 TIRES | 189 | hidden |
| 3 | `EditCar_Tab_Body` 10419 "Body" | BtnPartBody (2718) | 4 BODY_KITS, 5 WINGS, 6 HOODS | 240 | hidden |
| 4 | `EditCar_Tab_Performance` 10420 "Performance" | BtnPartPerformance (2760) | 13 UPGRADES (synthetic, §4.2) | 291 | hidden |
| 5 | `EditCar_Tab_Suspension` 10421 "Suspension" | BtnPartSuspension (2557) | 200 ID_RIDEHEIGHT (synthetic, §4.3) | 342 | hidden |
| 6 | `EditCar_Tab_Tint` 10422 "Window Tint" | BtnPartTint (2592) | 12 WINDOW_TINTS | 393 | hidden |
| 7 | `EditCar_Tab_Lights` 10423 "Lights" | BtnPartLights (2705) | 7 HEADLIGHTS, 10 NEON_LIGHTS | 444 | hidden |
| 8 | `EditCar_Tab_All` 10415 "Item Storage" | BtnAllStorageParts (2590) | 1, 2, 4, 5, 6, 12, 7, 11, 10 | hidden | x = 87, selected |
| 9 | `BTTFLocale.TimeTravel` 10136 "Time Travel" | BtnPartTimeTravel (2778) | 17 TIME_TRAVEL | 495, only if the car is a time-travel car or upgradable to one | hidden |

- `SUBCAT_ACCESSORIES` (10424 "Accessories", category 11) is defined but never added as a tab.
- Category ids (`CarPartCategory` statics): WHEELS 1, TIRES 2, GRAPHICS 3, BODY_KITS 4, WINGS 5, HOODS 6, HEADLIGHTS 7, TAILLIGHTS 8, LICENSE_PLATES 9, NEON_LIGHTS 10, HOOD_ACCESSORIES 11, WINDOW_TINTS 12, UPGRADES 13, PAINT 14, RIDE_HEIGHT 15, VANITY_PLATE 16, TIME_TRAVEL 17, RACE_FUEL 18, ID_UPGRADES 100, ID_RIDEHEIGHT 200.

`changeStoreMode()`:
- **Store** (FILTER_NONE = 1): `populateChrome()`, `hideCashRegister()`. Show every sub-tab, hide "Item Storage", `arrangeTabs(true)`, then select `_selectedStoreSubTab`. That starts at 0 = Paint & Graphics.
- **Storage** (FILTER_STORAGE = 2): `populateBrownChrome()`, `showCashRegister()`. Hide all sub-tabs, show only "Item Storage", arrange, then select it.

Selecting a sub-tab (`selectSubTab`):
1. Sets `_itemCatsInThisTab` from the table.
2. `_isReset = true`.
3. Cancels any open BuyConfirm.
4. Re-populates the scroller.

On initial open, `EditCar.init` calls `populateItemScroller()` with the Paint & Graphics categories. Main tab click sets `_filterType = e.integer`, resets, runs `changeStoreMode()` and re-populates.

---

## 4. Item lists

### 4.1 Real catalog parts (`populateItemScroller`)

The catalog is `<cps><cp/>`. `CarPart.Map` reads:

| Attribute | Field |
|---|---|
| `id` | carPartID |
| `cpid` | category |
| `cid` | carID (0 = universal) |
| `n` | name id in the "CarPart" bundle |
| `p` | price |
| `cp` | creditPrice |
| `cm` | canUseMoney |
| `cc` | canUseCredit |
| `ml` | minLevel |
| `mgv` | min GV tier |
| `ip` | isPurchaseable |
| `il` | isLimited |
| `dla` | dateLastAvailable |
| `xp` | xp |
| `sz` | size |
| `da` | dateAdded |
| `is` | isStock |
| `ai` | assetID |
| `so` | sortOrder |
| `bi` | brandID |

`dateFirstAvailable` is always epoch 0. `isAlwaysPurchaseable` is always false.

For each category in the tab, `filterCarParts(cat, filterType)` keeps parts with:
- `cpid == cat`, **and**
- `ip == 1`, **and**
- a mode condition:
  - FILTER_NONE: always true
  - FILTER_NEW: `dla > 1267300000000 ms`
  - FILTER_STORAGE: `userModel.checkCarPartStorage(id) > 0`

For TIRES and WHEELS, `StaticData.joinCarPartsByAssetID` groups parts by `ai`. The first part with each `ai` becomes the tile. Later ones go into `tile.children`. Each part's credit price is passed through `geoTargetedSale` discounting. Order is catalog order. No other sorting happens.

A part is then shown when **all** of these hold:
- `part.carID == 0` or `part.carID == activeCar.carID`;
- it is not expired: neither (`dla != 0` and `dla < now`) nor `dfa > now`;
- it is not a time-travel consumable on a non-time-travel car.

Tile setup:
- `WheelCarPartStoreItem(part, purchaseWhenClicked=false)` for wheels. `CarPartStoreItem(part)` (purchaseWhenClicked = true) otherwise.
- `isAffordable`: credit-only (`cc && !cm`) means `cp <= credits` (or FB credits are shown). Otherwise `p <= money`.
- `quantity = storage count`. `isInstalled = (activeCar value for the category == part id)`.
- `editable = car.getCarPartCategoryIsEditable(cpid)`, which is `(car.er & 2^cpid) == 0`. It uses the catalog car attribute `er`.
  - If editable or installed: `lockTooltipLabel = MinLevel` 10047 "Level {minlevel}".
  - Otherwise: `isLocked = true`, `isInstalled = false`, label `Unavailable` 10426.
- `isLocked` starts as `!part.isAvailable`. `StaticData.updatePurchaseableItemsForUser` sets `isAvailable = ml <= level && mgv <= GV tier`.

Tile icon per category. Every icon except wheels is wrapped in a `CenteredContainer`:

| Category | Icon | Text |
|---|---|---|
| 2 Tires | `CarPartTires<ai>` (e.g. 20 → char 2646), `fld` | Profile by ai: 20/24/28/32/40 → `TireProfile_Low` 12232 "Low"; 21/25/29/33/41 → 12233 "Medium"; 22/26/30/34/42 → 12234 "Tall"; 23/27/31/35/43 → 12235 "Monster". Uses `doNotPurchaseWhenClicked`. |
| 3 Graphics | `CarPartCustomize` (char 2774) | `EditCarLocale.CustomGraphics_Label` 12230 "Graphics". `isInstalled = false`. The only graphics part (id 11) has `ip = 0`, so it is **not listed** with this catalog. |
| 14 Paint | `CarPartPaintColor` (char **2563**, 46×55.9; `fld` DomDiagonal 13 #407692) | `EditCarLocale.Paint_Label` 12231 "Paint". `isInstalled = false`, tile `name = "Paint"`. Catalog part **694**: p 500, cp 5, cm 1, cc 1, ml 1. |
| 4/5/6 Body, wing, hood | `CarPartBody<cpid>` (4 → char 2679, 5 → 2682, 6 → 2674) | `label` set via `setLabel(part.name)`. Purchase fires on click (see §4.4). |
| 1 Wheels | `WheelCarPartStoreItem.loader` (`CenteringLoaderContainer`) | URL `getDataURL("wheels/w_<ai>_th.swf")`, loaded lazily when on page. |
| 17 Time travel | `CarPart<id>` (43, 44, 45, 46) | `isInstalled = false`. Locked with `Requires` 10427 "Req. {requirement}" if a required part is missing. Shown as installed if the car implicitly contains it. |
| 12 Tint | `CarPart<id>` (959–962), `fld` | 959 `Tint_Black_Label` 12240 "Full Black"; 960 12239 "50% Black"; 961 12242 "Full Blue"; 962 12241 "Full Red". |
| 10 Neon | `CarPart<id>` (956, 957, 958, 2965–2969), `fld` | 956 "Neon Yellow" 12249; 957 "Neon Aqua" 16528; 958 "Neon Pink" 16531; 2965 "Neon Blue" 12250; 2966 "Neon Orange" 16529; 2967 "Neon Red" 16530; 2968 "Neon Green" 16546; 2969 "Neon Purple" 12251. |
| Other | `CarPart<id>` | |

**Remove tiles.** If the Tint tab (or Lights tab for neon) has any installed part:
- A synthetic part is appended: `CarPart.getRemoveTintCarPart()` / `getRemoveNeonCarPart()`. Name `CarPart_RemoveTint` 10987 / `CarPart_RemoveNeon` 10988, price 0, available.
- Icon `CarPartRemoveTint` (char 2637) / `CarPartRemoveNeon`. `isAffordable = true`.
- `SELECT` calls `removeTint` / `removeNeon`:
  1. Remove the BuyConfirm.
  2. Dispatch `CarEvent.UNINSTALL_PART {userCarID, id = current tint/neon id}`.
  3. Set the preview value to 0.
  4. Re-populate.

Counts with the shipped catalog (universal, `ip = 1`, not expired):
- Wheels: 475 parts in **95 tiles**, each with sizes 14, 16, 18, 20, 22.
- Tires: 60 parts in **20 tiles**. Width = int(sz/100) % 10: 0 thin, 1 normal, 2 wide.
- Per-car body kits, wings and hoods come from parts with `cid = carID`. For example, car 28 has one wheel, one body kit and one hood part.
- Tint: 959, 961, 962 are listed. 960 has `ip = 0`.
- Neon: 8 parts.
- Headlights (7) and hood accessories (11): no catalog parts.

### 4.2 Performance tab (synthetic upgrades, `addUpgradeParts`)

- Not shown in Storage mode.
- `StaticData.getCarUpgradeParts(activeCar)` builds 20 `CarUpgradePart`s: types Engine 1, Handling 2, Aerodynamic 3, Weight 4, each with stages 1–5.
- Price per stage, with base = car `p`:
  - Stages 1–4: `ceil(cs_n * p)`, with a minimum of `cmi`. Coins only.
  - Stage 5: `ceil(ceil(cs5 * p) * csc)` credits. Credits only.
  - Catalog consts: `cs1 = 0.01`, `cs2 = 0.02`, `cs3 = 0.05`, `cs4 = 0.07`, `cs5 = 0.1`, `csc = 8.3333333E-4`, `cmi = 25`.
  - Score per stage: `cus = 20`. Max stage: `cum = 5`.
- Name locales: `CarPart_EngineUpgradeN` 10954, `CarPart_HandlingUpgradeN` 10955, `CarPart_AerodynamicsUpgradeN` 10956, `CarPart_WeightUpgradeN` 10957.
- `category = 100 + type`. `isAvailable = (stage == current+1)`. `isInstalled = (stage < current+1)`.
- Icon: `CarPartUpgrade<100+type>` (101 → char 2667), with its `label` hidden.
- `HpAmount` (char 2756) is added to the tile at (25, 56). Its `label` reads "+20", which is `carUpgradeScore` localized.
- If the category is editable or the stage is installed: `isLocked = !isAvailable && !isInstalled`, with label `RequiresUpgrade` 10428 "Req. Upgrade {stage-1}". Otherwise the tile is locked with "Unavailable".
- `buyActionName = "upgradecar"`.
- Order: the 5 engine stages, then 5 handling, then 5 aero, then 5 weight.

### 4.3 Suspension tab (synthetic, `addSuspensionParts`)

- Not shown in Storage mode.
- Three parts, id 0 / 1 / 2 (Lowered / Stock / Raised): `Item_RideHeightLow` 10960, `Item_RideHeightNormal` 10961, `Item_RideHeightHigh` 10962.
- Price `crp = 100` coins (credit price from the consts attribute `crcp = 1`, but `canUseCredit = false`).
- `isInstalled = (id == activeCar.rideHeight)`.
- Icon: `CarPartSuspension<201+id>` (201 → char 2630), with `fld` = `Suspension_Low` 12236 / `Medium` 12237 / `High` 12238.
- Editability check: `getCarPartCategoryIsEditable(15)`.

### 4.4 Tile mechanics and size submenu

Tiles are `PurchasableStoreItem`:
- `UIStoreItemIconBg` (char **2364**, 80.2×75.85) at (7, 6), with `ToolTip(name)`.
- Image centred on the bg centre.
- `UIItemGreenOverlay` (MULTIPLY) when owned or installed.
- `UIItemRedOverlay` (char 2361, MULTIPLY) when unaffordable, not installed, not locked, and quantity < 1.
- `UIItemLockedOverlay` (char 2355) plus lock icon `CenteredGameButton(UIIconLock)` at (1 + w/2, 1.5 + h/2) when locked and not installed.
- Clock icon at (71 + w/2, 3 + h/2) when `il`.
- Open-box icon at x = 32 when quantity > 0. Quantity bubble at (48, 10), r = 10, when quantity > 1.
- Check mark at (8, 58) when installed.
- Price field at (0, 84): credit-only shows `cp`, otherwise `p`. Alpha 0.2 when installed or owned.
- Locked label (casualA01 14 0xAE0000, centred) at y = 84. It replaces the price when locked.
- Rollover glow tween on owned items: `glowFilter` colour 0, blur 2, 0.3 s.

Mouse handling:
- **Mouse down**: if the tile is locked, unavailable, installed, or unaffordable with quantity < 1, it dispatches `INSUFFICIENT_CREDITS` (credit-only; `buyActionName`, amount, retry callback) or `INSUFFICIENT_MONEY`, then stops. Otherwise the image is lifted into a drag sprite on the stage (`startDrag(true)`).
- **Mouse up** (`CarPartStoreItem.onMouseUp`): the image returns to its slot.
  - If released on `CashRegister`, it dispatches `CarEvent.SELL_PART {id}` (bubbles).
  - Otherwise, if `purchaseWhenClicked`, it fires `PurchaseableEvent.PREVIEW(item)`. Then it dispatches `Event.SELECT`.
- `SELECT` on real catalog tiles goes to `selectedStoreItem`:
  - **Part has children** (wheels and tires):
    1. `opts = children + [part]`, sorted by `size` ascending.
    2. Show `_optionsSubmenu` with `CarPartWheelSizeSubmenuItem` or `CarPartTireWidthSubmenuItem`.
    3. Select the option whose size matches the installed wheel or tire. Tires compare width id = int(sz/100). If none matches, select option 0.
    4. Selecting an option fires `PREVIEW(option part)`.
  - **No children**: hide the submenu and call `firePurchaseEvent()` (a PREVIEW).
  - Body, wing and hood tiles keep `purchaseWhenClicked = true`, so they fire PREVIEW twice (once on mouse-up, once from `selectedStoreItem`). The second BuyConfirm replaces the first.

`CarPartSubmenu`:
- A `LinearSelfSpacedLayout` at angle 0 with spacing (0, 0), so items run left to right from (0, 0).
- Each item (`AbstractCarPartSubmenuItem`):
  - `PartSubmenuBackground` (char 3349, 50.6×47.85).
  - `PartSubmenuRollOverOutline` (char 3347), shown on rollover.
  - `UIItemGreenOverlay` (MULTIPLY) sized to the bg, shown when selected. A selected item is not clickable.
  - Box icon `UIIconOpenBox` at scale 0.62, at (bg.w/2 - w/2, -5), when the user has that size in storage.
  - Caption: 55×20 at (0, 44), sansA03 10 0x515F72, centred, `GlowFilter(0xFFFFFF, 1, 3, 3, 4000)`.
  - A price field is created but never added.
- Wheel item:
  - `WheelSizeIcon` (char 3351) at the bg centre, alpha 0.5. Scale is a linear map from size 14 → 0.7 to size 22 → 2.
  - Caption: 14 `WheelSize_Smallest` 10406 "X-Small"; 16 10407 "Small"; 18 10408 "Medium"; 20 10409 "Large"; 22 10410 "X-Large".
- Tire item:
  - `TireWidthIcon` (char 3353) at the bg centre. `scaleX` = `Conversion(0,1,5,5)` of width id.
  - Caption: width 0 `TireWidth_Thin` 10403; 1 "Normal" 10404; 2 "Wide" 10405.

---

## 5. Preview behaviour

### 5.1 Generic preview (`EditCar.previewItem` and `EditCarPanel.showPurchaseConfirmDialog`)

Both functions listen for `PurchaseableEvent.PREVIEW` on the panel. The panel's own listener is registered first.

**`EditCarPanel.showPurchaseConfirmDialog(item)`:**
1. **Upgrade**:
   - Un-preview any previous upgrade by restoring the four stages from the real car.
   - Mark this tile installed. Set the preview car's stage for that type. This changes hp, and the rating card updates.
   - `stopImmediatePropagation()`, so `EditCar.previewItem` does not run for upgrades.
2. **Owned part**: if this is a non-consumable `CarPart` with storage count > 0 and not installed, dispatch `CarEvent.INSTALL_PART {car, id, userCarID}` immediately, close any BuyConfirm, and return. There is no confirmation.
3. **Graphics**:
   - Show a `GenericPopup(281×80)` titled `Loading_Title` 10429 "Loading". It contains an `IconPaint` and the caption `EditCar_CustomizeGraphics` 10430 "Customize Graphics" (casualA01 26 white, `GlowFilter(0x5F7791, 1, 6, 6, 25, 1)`). Popup size 325×166, no close button.
   - Dispatch `UserCarEvent.OPEN_CUSTOM_GRAPHICS` → `DisplayCustomizeGraphicsCommand` (not traced here). Return.
4. **Paint**: dispatch `UserCarEvent.OPEN_PAINT_COLOR {item}` (§5.2).
5. **BTTF conversion part** (`CarConversionPart`, ids 45/46):
   - Change the preview car to `convertToCarID` with stock parts, and dispatch `UserCarEvent.CHANGED`, which makes CarDisplay rebuild.
   - Show the chalkboard "+performanceDelta" and the time-travel info.
   - Any other item hides the chalkboard.
6. Replace any existing BuyConfirm with `new BuyConfirm(item, forCredit = cc && !cm, x = 328, y = -65, allowStageCancel = false)`. This is in panel coordinates, so stage (328, 402).
   - Layout: 404×93 white round rect, radius 20, stroke 3.5 px 0x5F7791.
   - Text: casualA01 24 0x5B5B5B, 240×84 at x = 35, vertically centred. `Item_BuyForCoins` 10966 or `Item_BuyForCredits` 11262, with the item name and price. The text is fixed at creation.
   - OK icon button at (280, 31), close icon button at (344, 31), both at scale 1.2.
7. Dispatch `EditCarPanelEvent.UPDATE_CAR_INFORMATION {updatedCar}`. EditCar refreshes make, model and class (relevant for conversions).

**`EditCar.previewItem(item)`:**
1. Records `{cat, val = real car's value for cat, item = part currently on the real car}`.
2. If the item can be stored, and the currently fitted part is in storage: `putBackInStorage = true` and remove the item from storage.
3. Time-travel category: set the preview `neonLightsID = 0`.
4. Paint on a first car (bodyKit or hood equals the `FIRST_CAR_*` index): reset the preview body kit and hood to stock.
5. `setUserCarValue(cat, item.id)` on the preview car:

| Category | Preview field set |
|---|---|
| wheels | wheelsID |
| tires | tiresID |
| body kits | bodyKitID |
| wings | wingID |
| hoods | hoodID |
| ride height | rideHeight |
| graphics | graphicsID |
| paint | paintColor |
| upgrades | paintColor (as written in the code) |
| neon | neonLightsID |
| tint | tintColorID |

   `CarDisplay` redraws immediately for `paintColor`, `graphicsID` and `neonLightsID` changes. Other property changes re-retrieve the assets on the next frame.
6. `refreshItemScroller()`, keeping the paging page.

**Cancel** (BuyConfirm close button) → `onPurchaseConfirmCancel`:
- Restores previewed upgrade stages from the real car.
- Reverts a conversion preview to the real carID with stock parts.
- Dispatches `PurchaseableEvent.CANCELED` → `EditCar.reset()`:
  - restores the previous category value
  - for paint, restores graphicsID and first-car body/hood
  - returns the stored part if `putBackInStorage`
  - for time travel, restores wheels, tires, ride height, tint and neon
  - removes the colour picker
  - refreshes the scroller
- Also dispatches `HIDE_CHALKBOARD` and `UPDATE_CAR_INFORMATION`.

### 5.2 Paint flow

1. `OPEN_PAINT_COLOR` → `EditCar.openPaintColor`:
   - Preview `graphicsID = 0`.
   - Connect `ColorPickerToPurchasableItemConnector(picker, paintItem)`.
   - `picker.selectClosestSwatch(ColorValue(preview.paintColor))`.
   - `picker.visible = true` at (29, 526). `panel.hideSubStack()` hides the sub-tab strip; the picker covers the scroller area.
2. Then `EditCar.previewItem` runs for the original PREVIEW. Its id is still the catalog id 694, so the preview paint is briefly set to 694 (0x0002B6) until the user picks a colour. This is literal original behaviour.
3. The cartown `ColorPicker` uses `ColorPickerPanel` (char **2555**, 712.1×163.3, bounds origin (-1, -20.85)). Children:
   - `brightness_btn` at (425, 27.5), rotated, sliding over 70 px.
   - `red_txt`, `green_txt`, `blue_txt` (Arial 12, right-aligned) at x = 530, y = 29 / 55 / 81.
   - `hex_txt` at (485, 106).
   - `checkmark_btn` at (682.1, 0.1), hidden by `hideCloseButton()`.
   - A swatch grid at (8, 12): 68×20 swatches (columns 0..67, rows 0..19), 5 px cells. Hue runs across the columns, saturation 1 → 0 down the rows. A brightness slider sits beside it.
4. Each colour pick (`CHANGE_SELECTED_COLOR`): the connector sets `paintItem.id = hexColor`, `category = PAINT`, and fires `PREVIEW`. `EditCar.previewItem` then recolours the preview car live. The open BuyConfirm keeps the same item object, so its id now holds the colour.
5. OK sends the purchase (§6). `paintCarRequest` sets the real car's `graphicsID = 0` (and resets first-car body/hood), removes the picker and shows the sub-tabs again.

---

## 6. Confirm (OK) and RPCs

`EditCarPanel.onPurchaseConfirmOk(item)`:

1. Credit-only and `cp > credits`: dispatch `CarTownErrorEvent.INSUFFICIENT_CREDITS` with `amount = cp`, `buyActionName = item.buyActionName`, `buyActionParam1 = item.buyActionParam1`, `buyActionParam2 = userCarID`, and retry or cancel callbacks. Stop. For upgrades, `EditCar.onInsufficientCredits` replaces `buyActionParam1` with the carID.
2. **Upgrade**:
   - Locally deduct `money -= p` (if cm) and `credits -= cp` (if cc).
   - Set the preview stage and refresh.
   - Dispatch `UserCarUpgradeEvent.UPGRADE(userCarID, carID, type, stage)` → `UpgradeCarCommand`.
3. **Ride height**: `money -= p`, then `UserCarRideHeightEvent.CHANGE(userCarID, id)` → `CarHeightChangeCommand`.
4. **Paint**: `money -= p`, then `UserCarGraphicsEvent.PAINT_CAR {userCarID, color = item id (RGB int), isMoney = item.canUseMoney}` → `EditCar.paintCarRequest` → mediator → `PaintCarCommand`. For part 694, `forCredit` is false (cm = 1), so this is always 500 coins.
5. **BTTF / Mr Fusion conversion part**: dispatch the convert event (`TimeTravelConvertCarCommand`, not traced), deduct locally, refresh.
6. **Consumable** (ids 43, 44): deduct locally, then `CarEvent.BUY_PART {car, id, userCarID, isMoney = !canUseCredit}`.
7. **Any other part**:
   - If storage count > 0: `INSTALL_PART`.
   - Otherwise: `BUY_PART`, deducting `money -= p` if cm and `credits -= cp` if cc.
   - Payload: `{car, id, userCarID, isMoney = !canUseCredit}`.
8. `removeBuyConfirm()` also hides the size submenu.

Event → command mapping:
- `BUY_PART` → `BuyCarPartCommand` and `UpdateUserCarCommand`
- `INSTALL_PART` → `InstallCarPartCommand` and `UpdateUserCarCommand`
- `UNINSTALL_PART` → `UninstallCarPartCommand`
- `PART_UNINSTALLED` → `UpdateUserCarCommand`
- `SELL_PART` → `DisplayCarPartSaleConfirmationCommand`
- `PAINT_CAR` → `PaintCarCommand`
- `UserCarRideHeightEvent.CHANGE` → `CarHeightChangeCommand`
- `UserCarUpgradeEvent.UPGRADE` → `UpgradeCarCommand`

`UpdateUserCarCommand` runs **before the server reply** for buy and install. On the real user car:
- Body kit, hood, wheels and tires: the old part goes to storage, the new part is set and removed from storage.
- Wing: same, but the old wing goes to storage only if there was one.
- Tint: set the id, or 0 on uninstall.
- Neon: the old neon goes to storage, then the new one is set (0 on uninstall).
- Time travel: the part is added to storage.

It then dispatches `UserCarEvent.UPDATED` → `EditCarMediator.confirmPurchase` → `view.confirmPurchase()`, which clears `putBackInStorage`, refreshes the scroller and removes the picker.

All requests have `remoteServiceName = null`. Params are the positional `requestVars`.

| Action | Request class | Params `p[]` | Response attributes read | Success effects |
|---|---|---|---|---|
| `buycarpart` | BuyCarPartRequest | `[userCarID, carPartID, isMoney?1:0]` | `es`, `xpe`, `gv` | `CarEvent.PART_INSTALLED`, `UPDATE_XP(xpe)`, `MissionTaskEvent.INSTALLED_CAR_PART_CATEGORY`, `GarageValueEvent.CAR_UPGRADED(gv)` |
| `installcarpart` | InstallCarPartRequest | `[userCarID, carPartID]` | `es` | `PART_INSTALLED` |
| `uninstallcarpart` | UninstallCarPartRequest | `[userCarID, carPartCategoryID]` (category, not part id) | `es` | `PART_UNINSTALLED` → UpdateUserCarCommand |
| `paintcar` | PaintCarRequest | `[userCarID, "RRGGBB" (6 hex chars, no #), isMoney?1:0]` | `es`, `xpe` | `UPDATE_XP`, `MissionTaskEvent.PAINTED_CAR`. `PaintCarCommand` first dispatches `TutorialEvent.PAINT_SELECTED` and sets the real car's `paintColor` locally. |
| `upgradecar` | UpgradeCarRequest | `[carID, userCarID, upgradeType(1 engine, 2 handling, 3 aero, 4 weight), stage(1-5)]` | `es`, `xpe`, `gv` | `UserCarUpgradeEvent.UPGRADED` → `UpgradeUserCarCommand` (not traced) and EditCar `confirmPurchase`, `UPDATE_XP`, `CAR_UPGRADED(gv)`, `MissionTaskEvent.INSTALLED_CAR_UPGRADE_TYPE` |
| `changecarheight` | CarHeightChangeRequest | `[userCarID, rideHeight(0 lowered, 1 stock, 2 raised), 1]` (the third value is a hard-coded true) | `es`, `xpe` | `UserCarRideHeightEvent.CHANGED` → `UpdateUserCarRideHeight` and EditCar `confirmPurchase`, `UPDATE_XP` |
| `sellcarpart` | SellCarPartRequest (after the sale confirmation popup) | `[carPartID]` | `es` | `money += resellPercentage * part.p`, `removeSoldCarPart`, `CarEvent.PART_SOLD` → `confirmPurchase`. `SELL_ITEM_CANCELED` → `cancelPurchase`. |

On `es != 1`, every request calls `showErrorDialog(xml)`. Coins bought mid-screen (`PROPERTY_CHANGED_MONEY`) trigger `view.cancelPurchase()`, which refreshes the scroller.

**Local server comparison:**
- `cartown_local_server.js` implements only `paintcar`. It reads `params[0]` as the user car id and `params[1]` as the colour, and stores `pc = params[1]`. That is the hex string, while the login `pc` attribute is decimal. It returns `<x es="1"/>` with no `xpe`.
- `buycarpart`, `installcarpart`, `uninstallcarpart`, `upgradecar`, `changecarheight` and `sellcarpart` are not handled.

---

## 7. Exit

**Done button:**
- `createPopupFrameButton("Done", BUTTON_GREEN)` at (695, 0) in panel coordinates.
- Rollover plays `ID_ROLLOVER_1`. Click plays `ID_CLICK_1` and calls `close()`:
  1. `cleanCar()` kills the CarDisplay.
  2. Dispatch `EditCarEvent.DONE`.
  3. Dispatch `MusicEvent.SWITCH_TO_MAIN_LOOP`.
  4. `PopupQueue.unsetPopupContext(LEGACY_POPUP_ONSCREEN)`.
- Done sends **no RPC**. Every purchase was already committed when it was confirmed. Unconfirmed previews are dropped, because only the cloned preview car changed.

**`EditCarMediator.removeDisplay`:**
1. Removes the view.
2. Dispatches `MainPanels.DEFAULT_MODE`. This restores the HUD, the mission dock, the avatars and the bottom nav default mode, as in `buy_car.md` §8.
3. Dispatches `EditCarEvent.DONE` on the app bus. HudMediator `showGVMeter` sets `forceMeterHidden = false` and calls `hud.show()`.

During the tutorial, `TutorialEvent.PAINT_SELECTED` also closes the screen through `view.close()`.

---

## 8. Not determined

- Contents and behaviour of `DisplayCustomizeGraphicsCommand` / `CustomizeGraphics`, `TimeTravelConvertCarCommand`, `UpgradeUserCarCommand`, `UpdateUserCarRideHeight` and `DisplayCarPartSaleConfirmationCommand`'s popup layout.
- `staticData.resellPercentage` (the consts attribute was not traced).
- Rendered size of the `createPopupFrameButton` Done button, and the `IconButton` OK/close art.
- `HEADLIGHTS` (7) and `HOOD_ACCESSORIES` (11) have no catalog parts, so the icon art for them is unknown.
- Whether the AS3 field-initializer order differs from the transpiled JS for `EditCarPanel`. `addContent()` runs inside the super constructor before the subclass fields are assigned. In the original AS3, fields are initialized first. The values in this spec follow the AS3 intent.
- The FB-credits variants (`PriceFieldFB`), used when `getShowFBCredits()` is true.
