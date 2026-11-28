# Edit Garage: original behaviour spec

Source: the transpiled AS3 bundle (`car_town_engine_bundle.js`). Class names are the original AS3 names. Symbol ids are CarTownMain.swf character ids from `swflib/main/CarTownMain.swf/library.json`. Locale ids resolve against `cdn/locale/en_US`.

Constants used below: `GameBase.STAGE_WIDTH=760`, `STAGE_HEIGHT=700`, `PLAY_HEIGHT=467`.

---

## 1. Entry point: the "Edit Garage" bottom-nav button

### LocationButtons (container in BottomNav)
- Created in BottomNav: `_locationButtons = new LocationButtons(npcIds); y = 1; setSelfLocation()`.
- In your own garage, `setSelfLocation()` adds these buttons in order: `[LocButtonFastSix, LocButtonEditGarage, LocButtonCarShopping, LocButtonGlovebox]`.
- Layout (`addButtons`): each new button gets `x = this.width + 5`, where `this.width` is the container width before the button is added. The buttons therefore run left to right with a 5 px gap.
- After layout, `positionThis()` sets the container's `x = 510 - this.width`, so the row is right-aligned at x = 510.
- Clicking a button dispatches `LocationButton(e.currentTarget).eventToDispatch`. It also dispatches a `SoundFXEvent.STOP` for `ID_PHONERING`.
- Friend garages use `[LocButtonRaceAFriend, LocButtonGifting, LocButtonMessageFriend]`, so the Edit Garage button does not appear there.
- Whether `LocButtonFastSix` renders anything visible when Fast Six is not live is not determined. If it has no width, Edit Garage is the first button.

### LocButtonEditGarage
- Graphic: `LocButtonEditGarageGfx` (`swcassets.hud.LocButtonEditGarageGfx`, char **2886**).
  - Bounds (-31.85,-24.65)-(31.85,25.2), size 63.7×49.85.
  - Named child `fld` (char 2885), top-left (-31.9, 2.7), size 63.7×22.5.
- `fld` text: `BaseLocale.Nav_EditGarage` = id **12477** "Edit Garage", style **casualA01**.
- The graphic is wrapped in `GameButton(gfx)` (default scales) and placed at `y = 2`.
- Event: `new Event(MainPanels.EDIT_MODE)`.
- `LocationButtonsMediator.onEditMode` re-dispatches EDIT_MODE on the framework bus. It also dispatches `MusicEvent.SWITCH_TO_EDIT_LOOP`.

---

## 2. What `MainPanels.EDIT_MODE` triggers

### Commands mapped to EDIT_MODE
| Command | Effect |
|---|---|
| `CopyUserItemsForEditGarage` | Calls `editGarageModel.takeSnapShotOfUser()`. This stores `{xPos,yPos,rotation,placeID}` for every `userItems`, `userWallItems` and `userCars` entry, keyed by userItemID / userCarID. |
| `SetEditGarageTrueCommand` | `editGarageModel.isEditingGarage = true` |
| `DisplayEditGaragePanelCommand` | Creates `new EditGaragePanel(STAGE_WIDTH+2 = 762, 177, userModelManager, staticData, showFloorControls=true, eventDispatcher)` and adds it to the `GameBase` child at index `numChildren-2`. If `DeepLinkHelper.deepLinkToEditMode` is set, it calls `goToTab(deeplinkToTab)` on the sub-tabs. |

### Mediators reacting to EDIT_MODE
- `GameBaseMediator.handleSwitchToEditMode` calls `GameBase.onPanelsEditMode()`:
  - `dragMgr.isEditMode = true` and `mousingMgr.isEditMode = true`.
  - `floor.showGrid(true)`: grid lines are drawn on the floor.
  - `showEditFrame()`: adds `EditGarageFrame` (`swcassets.editgarage.EditGarageFrame`, char **2**, 760×655.95 at (0,0)) at child index `getChildIndex(activeToolTip) - 3`. Its MOUSE_UP re-dispatches `MainPanels.MOUSE_UP`, so dropping onto the frame stores the item.
  - Removes the live car-click listener.
- `CarTownControlsMediator.hideHud`: the HUD is hidden.
- `TaskManagerMediator.hide`: worker task bubbles are hidden.
- `BottomNavMediator.enterEditMode`: `_editModeActive = true`, then `hideAndRemoveControls()` (the bottom nav is hidden).
- `MissionDockMediator`: the mission dock is hidden.
- `EditGaragePanelMediator.onRegister` dispatches `UserEvent.EDIT_GARAGE_OPEN` and `GarageValueEvent.HIDE_GARAGE_VALUE_METER`.

### Leaving edit mode (`MainPanels.DEFAULT_MODE`)
- `SetEditGarageFalseCommand` sets `isEditingGarage = false`.
- `GameBase.onDefaultMode()` turns edit mode off, hides the grid, removes EditGarageFrame and re-adds the live car-click listener.
- The HUD, task manager, bottom nav and mission dock are shown again.
- `EditGaragePanelMediator.removeView` removes the panel and dispatches `GarageValueEvent.SHOW_GARAGE_VALUE_METER`.

---

## 3. EditGaragePanel (the bottom store/inventory bar)

Class chain: `EditGaragePanel` extends `MainTabbedStack` extends `TabbedStack`.

Constructor call: `TabbedStack(chromeW=762, chromeH=177, tabsX=10, tabsY=-29, tabsSpacing=110)`.
- Final panel position: `x = 0`, `y = STAGE_HEIGHT - 175 = 525`.
- `addContent()` builds everything in the order below. Z-order follows the order of `addChild` calls.

### 3.1 Chrome (background)
- Store mode (`populateChrome`): `RegularFrameWithBlueInnerFrame` (`swcasssets.hud.RegularFrameWithBlueInnerFrame`, char **1376**; native 762×137.65). It is stretched to 762×177 at (0,0).
- Storage mode (`populateBrownChrome`): `BrownFrameWithBrownGrayInnerFrame` (char **1489**; native 758.7×179.7), stretched to 762×177.
- The chrome sprite is the first child (added by the TabbedStack constructor).

### 3.2 Main tabs (top-left, above the frame)
`addTab(name, icon, color)` creates `TabMain2(icon, color)`. TabbedStack then sets `tab.y = tabsY = -29`, overriding TabMain2's own -25. Tab x = `10 + 110 * visibleIndex`.

TabMain2 internals:
- `TabAbstract("", icon, 5)`: the icon `GameButton` sits at `x = bg.width/2`, `y = 5`.
- Background (visible only when the tab is selected):
  - Normal: `TabMainBgNew` (char **1735**, 128.6×36.05).
  - Brown: `TabMainBgNewBrown` (char **2837**, 127.6×35.05) when the tab color is `TabMain.BG_BROWN`.

Each tab also gets a `ToolTip` showing the tab name.

| idx | Name (tooltip) | Icon | Visible | x |
|---|---|---|---|---|
| 0 | `Tab_New` 10062 "New" | `EditGarageBtnNewItems` (BtnNewItems char **1361**, `fld` = `Button_New` 12562 "New", casualA01) | **hidden** (`visible=false` right after `addTab`) | 10 (unused) |
| 1 | `Tab_Shop` 10063 "Shop" | `LocalizedShopButton` = `BtnShop2` (char **1365**, 49.15×42.85; `fldLabel` = `Tab_Shop` "Shop", casualA01) | selected initially | 10 |
| 2 | `Tab_Storage` 10425 "Storage" | `BtnStorage2` (char **1478**, 67×59), color BG_BROWN | yes | 120 |

The main tab index is also the filter type: `MainTabbedStack.FILTER_NEW=0`, `FILTER_NONE=1` (store), `FILTER_STORAGE=2`. `onTabClick` calls `changeStoreMode(e.integer)`.

### 3.3 Sub-tab strip (category tabs)
- `new SubTabbedStack(708, 123, tabsX=30, tabsY=-27, spacing=50, ROUNDED_BG2)`, placed at `x=26, y=41`.
- Chrome: `WhiteStrokedRoundedBackground2` (char **842**, native 584.1×116.45), stretched to 708×123.
- Each tab is a `TabSub(icon)`:
  - `TabAbstract("", icon, 25)`: icon at `y = 25`.
  - `tab.y = -27`.
  - Background `UITabSubBg` (char **3355**, 53.65×31.05), visible when selected.
- Each icon is scaled **0.75**.
- Tab x = `30 + 50 * visibleIndex`. `arrangeTabs(true)` counts visible tabs only.
- Each sub-tab dispatches `ImpressionTrackingEvent.LOG_TAB_IMPRESSION`.

Sub-tabs in creation order (`_addedSubTabs` index):

| # | Locale (tooltip) | Icon symbol (char) | Item categories (`ic`) | Store-mode x | Storage-mode |
|---|---|---|---|---|---|
| 0 | `EditGarage_Tab_WorkBays` 10431 "Work Bays" | BtnWorkBays (1504) | 5 | 30 | hidden |
| 1 | `EditGarage_Tab_Shop` 10432 "Shop Items" | BtnFurniture (1482) | 3 | 80 | hidden |
| 2 | `EditGarage_Tab_Functional` 10433 "Functional" | BtnFunctional (1475) | 4 | 130 | hidden |
| 3 | `EditGarage_Tab_Misc` 10434 "Misc" | BtnMisc (1498) | 9 | 180 | hidden |
| 4 | `EditGarage_Tab_ChairsTables` 10435 "Chairs & Tables" | BtnSeating (1506) | 2, 1 | 230 | hidden |
| 5 | `EditGarage_Tab_Flooring` 10436 "Flooring" | BtnFlooring (1484) | 6 | 280 | hidden |
| 6 | `EditGarage_Tab_Walls` 10437 "Walls" | BtnWall (1480) | 7 | 330 | hidden |
| 7 | `EditGarage_Tab_Signage` 10440 "Signage" | BtnSignage (1494) | 13 | 380 | hidden |
| 8 | `EditGarage_Tab_LandExpansion` 10441 "Land Expansion" | BtnLand (1487) | 0 (synthetic land items) | 430 | hidden |
| 9 | `EditGarage_Tab_All` 10442 "Item Storage" | BtnAllStorageItems (1473) | 5,2,1,10,11,4,3,6,7,9,13,12,14 | hidden | x=30, selected |
| 10 | `EditGarage_Tab_Cars` 10443 "Car Storage" | BtnCarStorage (1509) | user cars | hidden | x=80 |
| 11 | `EditGarage_Tab_TireBuyer` 10444 "TireBuyer" | BtnTireBuyer (1492) | 3, 13 with `gid == 1` (`Item.TIREBUYER_GROUP`) | 480 | hidden |
| 12 | `EditGarage_Tab_Fuel` 10445 "Fuel" | UIEnergyFuelStoreIconAsset (272) | 102 (energy-fuel consumables) | 530 | hidden |

Notes:
- `SUBCAT_DOORS` (10438 "Doors") and `SUBCAT_WINDOWS` (10439 "Windows") are defined but never added as tabs. Doors (ic 10) and windows (ic 11) appear only in "Item Storage".
- Wall art (ic 8) has no store tab.

Sub-tab click (`onSubTabClick`):
- If the tab is already populated and selected, it only calls `update()`.
- Otherwise it stores `_selectedSubTab`. In store mode it also remembers `_selectedStoreSubTab`.
- It then sets `_itemCatsInThisTab` from the table above and calls `populateItemScroller()` and `update()`.
- Car Storage instead calls `populateItemScrollerWithCarsFromStorage()` and shows the search box.

### 3.4 Item scroller
`EditGarageItemScroller` extends `AbstractItemScroller(viewW=650, viewH=123, itemSpacing=92)`.
- Position: `x=54, y=47`.
- Items per page = floor(650/92) = **7**.
- Item `i` is at `x = i*92`, `y = 5` (set by `addItemToScroller`). Items appear in StaticData.itemsList order, which is catalog order. No re-sort is applied (`SORT_BY_IDX`). The `so` attribute is not used here.
- Mask: rect 650×123.
- Arrows:
  - Left: `GameButton(BtnScrollArrowLeft)` (char **1459**, 43.7×54.3), resized to 31×39, at (x=-25, y=55).
  - Right: the same graphic rotated 180°, at (x=650+25=675, y=55).
  - An arrow is visible or mouse-enabled only when paging in that direction is possible.
- Paging: `ScrollerPaging(684)` container at `x = round(650/2) = 325`, `y = 123`. The panel then sets `y -= 14`, so y = 109.
- Lazy load: `refreshScrollerIcons()` calls `StoreItem.load()` only for items on the current page.

### 3.5 StoreItem (one tile in the scroller)
`new StoreItem(item, quantity, advancedPopupManager, isCar=false, isStorage = filterType==FILTER_STORAGE)`. Children:

- `ourBG` sprite at (7,6). It contains, in order:
  - `StoreItemNewIconBg` (char **2802**, 87×84)
  - `StoreItemNewIconRestricted` (char **2811**): red, unaffordable
  - `UIItemGreenOverlay` (char **2350**, MULTIPLY blend): owned or installed
  - `StoreItemNewIconLocked` (char **2805**)
  - A `ToolTip(ourBG, item.getName())`
- Thumbnail (`CenteringLoaderContainer`), inserted just above `ourBG`. Center at `(bg.x + 87/2 + 3, bg.y + 84/2 + 3)`.
- Lock icon: `CenteredGameButton(UIIconLock char 468)`. It uses `UIIconGVLock` (char **2812**) instead if `minGarageValueTier > user.garageValueTier`.
  - Position `(1 + w/2, 1.5 + h/2)`.
  - Tooltip = `lockTooltipLabel`.
- Clock icon: `CenteredGameButton(UIIconClock char 2353)` at `(71 + w/2, 3 + h/2)`. Visible when `isLimited`. Tooltip = clock label.
- `UIIconOpenBox` (char 2357) at x=32: visible when `quantity > 0`.
- Quantity bubble: a circle at (48,10), r=10, fill 0x75A142, stroke 2 px 0x3E3A33.
  - It contains a TextField (casualA01 16 px white) at (-6,-12).
  - Visible when `quantity > 1`.
- `UIIconCheckMark` (char 2359) at (8,58): visible when installed.
- Price field: `PriceFieldFactory.createPriceField()` at (0,84).
  - Price = `cp` if credit-only (`cc && !cm`). Otherwise `p`, discounted via `ItemHelper.getDiscountedPrice` unless in storage.
  - `isCredits` is set the same way.
  - Alpha 0.2 when owned or installed.
- Locked label at y=84: casualA01 14 px 0xAE0000, centered, text `Item_Locked_Short` 10916 "LOCKED". It is overwritten by `lockTooltipLabel`.
- Early-release label: casualA01 14 px 0x2A8CC4, text `Item_EarlyRelease` 10935 "Summer Sale". Used for cars only.
- `UIIconEx` info icon (char 2808) at (71,68): visible when the item has a description.
- `UINewStarLabel` (char 1649): cars only.
- An invisible 1×1 pixel at x=97 pads the tile width.

Lock tooltip text (from `EditGaragePanel.addItemToScroller`):
- If `minGarageValueTier > user GV tier`: `MinGV` 18590 "GV {gv}" (long form `MinGV_Long` 18641 "Garage Value {gv}").
- Otherwise: `MinLevel` 10047 "Level {minlevel}".
- For land: GV, then level, otherwise `EditGarage_RequiresPrevUpgrade` 10448 "Prev Upgrade".
- Defaults: `EditGarage_Lock_Default` 10446 "Locked" and `EditGarage_Clock_Default` 10447 "Limited". If `dla` is set, the clock tooltip is `AvailableThru` 10449 "Available Thru {date:monthday}".

Item state:
- `isAffordable` = `(cc && !cm) ? cp <= credits : p <= money`.
- `isLocked` = `!item.isAvailable`. `StaticData.updatePurchaseableItemsForUser` sets `isAvailable = ml <= level && mgv <= garageValueTier`.
- Items the user already owns (quantity > 0) are forced available.

Thumbnail URLs (all via `getDataURL`):
- `items/it_<id>_th.swf`. Item id 0 maps to 164.
- Signage (ic 13): `items/flatPosters/it_<id>_th.swf`.
- Consumables: `items/cn_<id>_th.swf`.
- Land: a `LandStoreIcon` (char **1496**) whose `label` (88×32, casualA01) shows `Item_LandExpansion` 10959 "{xdim}x{ydim}" or `Item_FloorExpansionN` 10958 "{floor:ordinal} floor".

Mouse-down on a StoreItem:
1. If the item is unavailable and has a description, or the click hit `UIIconEx`: show `ItemInfoPopup` (a 524×452 popup).
2. If not affordable, quantity < 1, available, and not a car:
   - Not credit-only: dispatch `CarTownErrorEvent.INSUFFICIENT_MONEY`.
   - Credit-only on a platform without cash purchase: dispatch `INSUFFICIENT_CREDITS`.
3. If available, dispatch by category:
   - ic 1, 2, 3, 4, 5, 9, 12, 14: `StoreItemEvent.FLOOROBJ_ITEM_DOWN`
   - ic 6: `FLOORING_ITEM_DOWN`
   - ic 10, 11, 8, 13: `WALLOBJ_ITEM_DOWN`
   - ic 7: `WALL_ITEM_DOWN`
   - ic 0 (land): `PurchaseableEvent.BUY`
   - Consumables, avatar items and car parts: `PurchaseableEvent.PREVIEW`

### 3.6 Which items are listed
`populateItemScroller()` takes items whose `itemCategory` is in `_itemCatsInThisTab`, then filters by mode:
- `FILTER_NONE` (store): requires `ip=1`. TireBuyer additionally requires `gid==1` for ic 3/13.
- `FILTER_NEW`: requires `ip=1` and `dateAdded > 1267300000000` ms.
- `FILTER_STORAGE`: the item id must appear among the user's uninstalled items. "Uninstalled" means `!isInstalled`, i.e. `placeID == 0`.

An item is then shown if it is purchasable and at least one of these holds:
- owned count > 0, or
- `ipo=1`, or
- `(dla == 0 || dla > now) && (dateFirstAvailable < now)`.

Land tab: adds `StaticData.getLandStoreItems(user)`. For every land with `id > user.landID`, it pushes **two** Item objects:
- Money variant: `isAvailable = id == landID+1 && ml <= level && mgv <= GVtier`.
- Credit variant: `minLevel = 0`, `isAvailable = id == landID+1`.

`update()`, called on inventory, money or XP changes:
- Recomputes quantities from stored items.
- Adds rows for stored items not yet listed.
- Removes rows with quantity 0 in Item Storage, or rows that are no longer purchasable or date-available.
- Re-locks items above the user's level.

### 3.7 Other panel children
- **Cash register / recycle bin** (from `MainTabbedStack.addCashRegister`):
  - Sprite at `x = 402` if the current land has `maxFloor > 1`, else `302`; `y = -15`.
  - Contains `CashRegister` = `GameButton(BtnCashRegister char 2088, 45.4×45.05)` with `DropShadowFilter(4, 90, 0, .3, 10, 10)`.
  - TextField 115×60, multiline, casualA01 16 px white, at `(btn.width/2 + 10, btn.y - 30)`, text `Bin_DropToRecycle` 10919 "drop items here to recycle for $.".
  - Visible **only in Storage mode** (`showCashRegister` in FILTER_STORAGE, `hideCashRegister` otherwise).
  - MOUSE_UP on it dispatches `CashRegister.RELEASE` (bubbles). This triggers the drag managers' "sell".
- **Search box**: `SearchBox` at (330,20). Visible only on the Car Storage sub-tab. It filters on "make model" (lowercase substring).
- **Done button**:
  - `CarTownButtonFactory.createPopupFrameButton(Button_Done 10571 "Done", CarTownColor.BUTTON_GREEN)` at `x = 695`. y is not set (0).
  - Click plays `ID_CLICK_1`. Rollover plays `ID_ROLLOVER_1`.
  - The mediator handles the actual click (see section 4).
- **Reset Floor button**:
  - `createMultilinePopupFrameButton(ClearGarageFloor_ResetFloor 18506 "Reset<br>Floor", BUTTON_RED)` at `x = 595`, y unset.
  - Click opens `ClearGarageFloorConfirmPopup` (see section 6).
- **Floor selector**: added only when `showFloorControls`, which is true from DisplayEditGaragePanelCommand.
  - `LocationLabel(0xFFFFFF)` at (205,-23).
  - `updateLocation("", "", userID)` and `updateFloors(land.maxFloor, user.currentFloor, true)`.
- MOUSE_UP anywhere on the panel (unless the target is the CashRegister) dispatches `MainPanels.MOUSE_UP` (bubbles). This is the "drop on panel = put into storage" signal.

The StyledTextButton geometry (size and registration point) for the Done and Reset buttons comes from `PopupFrameButtonStyle` / `PopupFrameButtonMultilineStyle`. It was not traced, so their exact y and size are **not determined**.

### 3.8 Initial state
`changeStoreMode(1)`:
- Blue chrome; cash register hidden.
- All sub-tabs except Item Storage and Car Storage are visible.
- `selectTabByIndex(_selectedStoreSubTab = 0)`: Work Bays is selected and populated.
- Search box hidden.

---

## 4. Done / leave handling (`EditGaragePanelMediator`)
- `btnEditDone` CLICK runs `handleEditDoneClick`. If `editGarageModel.isClearingGarage` is false:
  1. dispatch `ItemEvent.DONE_PURCHASING_GARAGE_ITEMS`, which runs `SaveEditGarageDataCommand` (the save RPC, section 7)
  2. dispatch `MusicEvent.SWITCH_TO_MAIN_LOOP`
  3. dispatch `MainPanels.DEFAULT_MODE`
  4. remove the panel
- While a Mystery Box reveal animates, Done is disabled with `alpha 0.5`.
- While a `BuyConfirm` is open, the whole panel is disabled and tinted black at 0.7 (0.5 s tween).
- There is no separate Cancel button. Edits apply immediately on screen and are sent as one batch on Done. Nothing in the client rolls back to the snapshot. The snapshot only lets the model drop no-op edits.
- The panel refreshes (`view.update()`) on these events:
  - `UNINSTALLED_ITEM`, `INSTALL_ITEM`, `SELL_ITEM_CONFIRMED`
  - `UserCarEvent.INSTALL` / `UNINSTALLED` / `PREVIEW_CAR_CANCELED` / `SELL_CAR_CANCELED`
  - `ACHIEVE_NEW_LEVEL`, `ITEM_INVENTORY_CHANGED`
  - `PROPERTY_CHANGED_CREDITS` / `MONEY` / `XP`
  - `MysteryBoxEvent.PREVIEW_ITEM_PLACEMENT_FAILED`
- Car-storage changes call `setToCarStorage()`: main tab 2 and the Car Storage sub-tab.

---

## 5. Placement rules (garage grid and drag managers)

### 5.1 Grid
- `CarTownGrid(w, h)`. The size comes from the user's land: catalog `<las><la id x y .../>`. Land 1 is 10×10; land 7 and up are 40×40.
- Each cell (`GridSlot`) holds `wallH`, `wallV`, `floorObj`, `deskObj` and `walkable`.
- Tile geometry:
  - The floor plane is a square grid in local space, projected isometrically. Drag highlights use `rotate 45° about Z, then 60° about X`.
  - Screen tile diamond: `Floor.tileWidth = 70`, `Floor.tileHeight = 35`. Grid-to-screen offset is `((h - v)*35, (h + v)*17.5)`.
  - The local square tile size `Floor.tileSize.width` is assigned at runtime and not found statically. The 50×50 flooring drag bitmap and the 70 px diamond suggest about 50; treat as **not determined**.

`checkVacancyFloorObj(h, v, sizeH, sizeV, obj, ignoreObj)` returns one of:
- `CLOSED = 0` when:
  - any part is outside the grid, or
  - a cell is restricted, or
  - a cell holds another floorObj, or
  - an internal wall crosses the footprint: `wallV` on a cell with `x > h`, or `wallH` on a cell with `y > v`.
- `DESK = 3` when a desk-object is over a desk with a free `deskObj` slot.
- `DESK_CLOSED = 2` when that desk slot is taken.
- `OPEN = 1` otherwise.

Further grid rules:
- `occupyFloorObj` marks every footprint cell `floorObj = obj` and not walkable. A desk-object only fills `deskObj` of the anchor cell.
- Footprint: `sizeH = rot%2==0 ? xDim : yDim` and `sizeV = rot%2==0 ? yDim : xDim`, where xDim and yDim are the catalog `x` and `y`.
- `FloorObj` is constructed as `FloorObj(xDim, yDim, rot=0, isDesk = (ic == 2), isDeskObj = false, userItem)`, exactly as in the code. Work bays use `WorkBayFloorObj`; mystery boxes use `MysteryBoxFloorObject`. `isFunctionalItem = (ic == 4)` gives a button cursor.
- Floor object art: `items/it_<itemID>.swf` (data URL). Frame `rot+1` is shown when the clip has 4 or more frames.

### 5.2 Floor objects (`FloorObjDragManager`)
**Start of a drag**
- From the store (`FLOOROBJ_ITEM_DOWN`):
  - Reuses the first uninstalled `UserItem` with the same itemID. Otherwise it creates a new `UserItem` (no uid), which means a purchase.
  - Handle offset: (-35, -17.5).
- From the garage (`FloorObj.MOUSE_DOWN`, edit mode only, not while another drag is running, not stray cars):
  - Remembers the original x and y.
  - Removes the object from the grid.

**Each frame of the drag**
- Inside the play area (0,0,760,467) and over the floor plane: snap to tile `(floor(lx/tile), floor(ly/tile))`.
  - Green 8 px outline (0x00FF00) when vacancy is OPEN or DESK; red (0xFF0000) otherwise.
  - DESK raises `assetHolder.y` to -25.
- Over the playfield but off the floor: red outline, the object follows the mouse.
- Outside the play area (over the panel): no outline; the object shrinks to `min(1, 75/naturalWidth)`.

**Release over the game space (`GameSpace.MOUSE_UP`)**
- On the floor and vacancy CLOSED: the object returns to its origin. A preview car or mystery box is cancelled.
- On the floor and vacant:
  - Set `h`, `v` and `placeFloorObj(h, v, obj)`.
  - Moved existing object: `ItemEvent.INSTALL_ITEM {userItem, xPos=h, yPos=v, rotation=rot, obj}` (cars use `UserCarEvent.INSTALL`). A busy workbay or car also relocates its worker.
  - New object with a stored userItem (has uid): INSTALL_ITEM with rotation 0.
  - New object that must be bought: it stays as a preview and a `BuyConfirm(item, forCredit=!cm, 328, 364)` appears at `x=320, y=PLAY_HEIGHT-50=417`.
    - OK checks money or credits and dispatches `ItemEvent.BUY_ITEM {itemID, itemCategoryID, xPos, yPos, rotation=0, isMoney=cm, obj}`.
    - Not enough money: `INSUFFICIENT_MONEY`. Not enough credits: `INSUFFICIENT_CREDITS` with `buyActionName "editgarage"`.
    - Cancel removes the preview.
- Off the floor:
  - `ATTEMPTED_TO_PLACE_ITEM_OFF_OF_GRID`.
  - If the user's level is below 3: a street-sign popup `DragToBuy` 10017 "Click and DRAG new items up to your garage to buy them." at (209,254), sansA03 16 px white.
  - A moved object returns to its origin.

**Release over the panel or edit frame (`MainPanels.MOUSE_UP`): store**
- Installed item: `placeID = 0` and `ItemEvent.UNINSTALL_ITEM`. A `BoxPop` effect plays at the mouse for 1 s.
- Not yet bought: treated as "off grid" (as above).
- Items or cars with a running worker task cannot be stored. A `TextAlert` shows `CantDoThat` 10018 "Oops, You Can't Do That!" with `StoreBusyWorkbay` 10022 or `StoreBusyCar` 10021.

**Release on the cash register (`CashRegister.RELEASE`): sell**
- Owned item: `ItemEvent.SELL_ITEM` opens `GarageItemSaleConfirmation`. On confirm, `EditGarageModel.sellItem`:
  - `money += round(price * consts@rp)`, where `rp = 0.1` in US.xml.
  - Dispatches `SOLD_ITEM` and `GarageValueEvent.ITEM_SOLD`.
  - Adds the item to `itemsSold`.
- Busy items or cars: `SellBusyWorkbay` 10020 / `SellBusyCar` 10019.
- Unowned new object: treated as store.

**Rotate**
- In edit mode, hovering an owned floor object (one with a userItemID or userCarID) shows `BtnRotate` (char **68**, 66×55.35) at scale **0.32**, inside a GameButton at the object's hit-area centroid in global coordinates.
- Click dispatches `FloorObjEvent.ROTATE_BTN_CLICK`, handled by `GameBase.onTryFloorObjRotate`:
  - It checks vacancy at the same h,v with sizes swapped.
  - If OPEN or DESK: `rot = (rot+1) % 4`, re-occupy the grid, depth-sort, then `INSTALL_ITEM` (or `UserCarEvent.INSTALL`) with the new rotation.
  - Otherwise: play `ID_ACTION_DENIED` and shake the button (x -= 5, then tween back over 0.1 s, repeat 3, Bounce.easeInOut).

### 5.3 Walls (`WallDragManager`, ic 7)
- `StageWall` constants: `HORIZONTAL=1`, `VERTICAL=0`, `WALL_HEIGHT=136`, `WALL_THICKNESS=10`.
- Wall length in tiles = catalog `y` (minimum 1). `p1 == 1` marks a half wall.
- While dragging:
  - Snap to the tile corner `(h*tile, v*tile)`.
  - Orientation from the position inside the tile: `(lx % tile) < (ly % tile)` gives VERTICAL, else HORIZONTAL.
  - Validity comes from `grid.checkVacancyWall(h, v, length, isHorizontal, wall)`. It rejects positions out of bounds, an existing wall on the same edge, a segment that would cut through one floor object, or crossing another wall.
- A wall that carries a wall object cannot be picked up; the attached object plays a shake animation instead.
- New walls from the store are **sticky**: the drag continues after each successful placement, so the user can paint a run of walls.
  - Each placement installs a stored wall of that id if one exists (`INSTALL_ITEM`). Otherwise it buys: `BUY_ITEM` with isMoney=true.
  - Purchase errors: `NotEnoughCoinBuy` 10011 "Sorry, you don't have enough coin to buy that." (title `NotEnoughCoinBuy_Title` 10010 "Not Enough Coin"). Credits: 10013 "Sorry, you don't have enough points to buy that." / 10012 "Not Enough Points".
  - The drag stops when a non-purchasable wall's last stored copy is used.
- Release over the panel stores the wall (`UNINSTALL_ITEM`, placeID 0). Release on the cash register sells it.

### 5.4 Wall objects (`WallObjDragManager`; doors 10, windows 11, wall art 8, signage 13)
- `WallObj(xDim, 0, userItem)`. It reuses a stored copy if one exists, otherwise creates a purchase preview (as for floor objects).
- Placement is valid only if every covered edge already has a wall and that wall has no other wall object (`checkVacancyWallObj` / `occupyWallObj`).
- The full release, sell and store code was skimmed, not traced line by line. It mirrors the floor-object pattern: install, buy-confirm, store on panel, sell on register.

### 5.5 Flooring (`FlooringDragManager`, ic 6)
- On `FLOORING_ITEM_DOWN`, a 50×50 swatch (initially filled 0xFF808080) follows the mouse. The texture `items/it_<id>.jpg` (data URL) is drawn into it once loaded.
- Over the floor: a green outline at the snapped tile. Off the floor: red.
- Release on the floor (`GameSpace.MOUSE_UP`; ignored until the texture has loaded):
  - Stored tile of that id exists (`getStoredUserItem`): `placeID = currentFloor` and `INSTALL_ITEM {itemCategoryID=6, xPos, yPos, rotation 0}`.
  - Otherwise, after the money or credit check: `BUY_ITEM {itemID, itemCategoryID 6, x, y, rotation 0, isMoney true}`.
  - Then the tile is painted. Item id 0 cuts the tile out instead.
  - The swatch drag **continues** (brush mode) until the mouse is released over the panel (`MainPanels.MOUSE_UP` runs `stopDrag`).
- Release on the cash register sells a stored tile of that id.
- Installing a tile un-installs any other installed floor tile at the same x,y.
- Floor un-installs are not recorded as edits.

### 5.6 Land expansion
- Clicking a land StoreItem (`PurchaseableEvent.BUY`):
  - Dispatches `MainPanels.DISABLE_GAMEBASE`.
  - Opens `BuyConfirm(item, forCredit = cc && !cm, 328, 364)` in the context view.
- OK dispatches `LandEvent.EXPAND_LAND {landID, isMoney = !cc && cm}`, which runs `UpgradeLandCommand`:
  - If the target land has `mf > 1` and the edit model has pending changes, it first saves them (`DONE_PURCHASING_GARAGE_ITEMS`) and waits for `ItemEvent.GARAGE_SAVED`.
  - Credit path with insufficient credits: `INSUFFICIENT_CREDITS` (`buyActionName "upgradeland"`, param = landID).
  - Otherwise it deducts money or credits locally and sends RPC **`upgradeland`** with `p = [landID, isMoney ? 1 : 0]`.
  - Response `es=1`: `user.landID = landID`, `UserEvent.UPDATE_XP(amount = @xpe)`, `MissionTaskEvent.LAND_EXPANDED`, `UserEvent.LOAD_HOME_TOWN(isLandExpansion = true)` (the garage reloads).
  - Response `es!=1`: refunds the deducted price.

---

## 6. Reset Floor (`ClearGarageFloorConfirmPopup`)
- Loads the static asset `gamepopups/ClearGarageFloorPopup.swf` and uses its `ClearGaragePopupContent` symbol.
- Decorators, in order:
  - `PopupDefaultDecorator`
  - `PopupFrameDecoratorWithDimensions(632, 498)`
  - `PopupCloseButtonDecorator(callback = null, offsetX = 15, offsetY = 15)`
  - `PopupNascarButtonDecorator(close, "     " + Button_Close 10291 "Close" + "     ", BUTTON_GREY)`
  - `PopupNascarButtonDecorator(doClear, "     " + Button_Reset 18504 "Reset" + "     ", BUTTON_GREEN)`
- Text fields:
  - `titleField`: 18496 "Reset This Floor!" (casualA01)
  - `messageField`: 18497 "What would you like to put into storage from this floor?" (casualA01)
  - `message2Field`: 18498 "Floor tiles will be deleted, but all other items will be placed into your storage. Any garage items that need collecting will be reset when placed in storage." (casualA01)
  - Labels in sansD01: `garageItemsFld` 18499 "Garage Items", `workbayFld` 18500 "Workbays", `carsFld` 18501 "Cars", `wallsFld` 18502 "Walls", `floorTilesFld` 18503 "Floor Tiles"
- Five `CarCityCheckBox` at x = 275 and y = 208, 235, 262, 289, 316 (+27 each), in the same order as the labels.
- Reset dispatches `ClearGarageFloorEvent.CLEAR_GARAGE(items, workbays, cars, walls, floors)`, which runs `ClearGarageFloorCommand`:
  - Collects the matching game-space members. Cars or workbays with a running task are skipped.
  - Sets `isClearingGarage = true` while anything is animating. This blocks Done.
  - Each member tweens to (400, 1500) over 1.5 s with Cubic.easeIn. The stagger delay grows by 0.1 s per item up to 1 s, then 0.01 s up to 2 s, then 0.005 s.
  - On completion: `placeID = 0`, `UNINSTALL_ITEM` (cars: `UserCarEvent.UNINSTALL`), removed from the grid.
  - Floors: for every installed floor tile on the current floor it dispatches `BUY_ITEM` with **itemID 292** (the default floor, `p = 0`), category 6, same x,y, isMoney true, and cuts the tile out.

---

## 7. Save RPC (`SaveEditGarageDataCommand` / `SaveEditGarageDataRequest`)
- Trigger: `ItemEvent.DONE_PURCHASING_GARAGE_ITEMS` (from Done or before a multi-floor land upgrade).
- The command builds `xml = editGarageModel.getXMLData()`. If the XML has children it calls `service.request(new SaveEditGarageDataRequest(xml, user.currentFloor))`. With no changes, nothing is sent.
- **Action name: `editgarage`** (`remoteCallName`). `remoteServiceName = null`.
- `requestVars` (= `p`): `[ <ct> XML, currentFloor ]`.
- XML format (no pretty printing; each section is present only if non-empty):
  ```xml
  <ct>
    <ie><i uid="…" id="itemID" ii="placeID" x="h" y="v" r="rot"/>…</ie>          <!-- moved/installed/uninstalled owned items -->
    <ib><i uid="-1" id="itemID" ii="placeID" x="h" y="v" r="rot" ic="itemColorID"/>…</ib>  <!-- bought this session -->
    <is><i uid="…" id="itemID"/>…</is>                                             <!-- sold -->
    <ce><c id="userCarID" ii="placeID" x="h" y="v" r="rot"/>…</ce>                  <!-- moved/stored cars -->
  </ct>
  ```
- Rules for building the XML (EditGarageModel):
  - `ii` is the placeID: 0 = storage, 1..N = floor number.
  - Bought items get temporary uids `-1, -2, …` (`_tempUserItemID` decrements per purchase).
  - Editing a bought item updates its `<ib>` entry instead of adding to `<ie>`.
  - Selling removes the item from `<ib>` and `<ie>`.
  - An edit whose final `{x, y, r, placeID}` equals the snapshot is dropped.
  - Uninstalling floor tiles (ic 6) is never recorded.
  - Bought floor tiles are added with `placeID` left at 0 in the XML. The server must use `p[1]` (currentFloor) for them.
- Purchase effects are applied locally first:
  - `buyItem`: money -= discounted price, or credits -= cp (or the "spoken-for" credits).
  - Then `MissionTaskEvent.DECORATE_GARAGE` (dispatched twice for non-fuel items), `ItemEvent.BOUGHT_ITEM` and `GarageValueEvent.ITEM_BOUGHT`.
- Response parsing:
  - `es="1"`:
    - `user.garageValue = Number(@gv)`.
    - For each `<bi><i oid="tempUid" nid="realUid"/></bi>`: `updateBoughtItem(oid, nid)`. This replaces the uid, resets item-task collect dates, and fires `MissionTaskEvent.BOUGHT_ITEM_CATEGORY(ic)` and `BOUGHT_ITEM_ID(id)`.
    - For each sent `<ie><i>`: `ii=="0"` clears `lastCollectedDate`; `ii=="1"` keeps or sets the collect date.
    - `editGarageModel.clear()`, then `UserEvent.UPDATE_XP(amount = @xpe)` and `ItemEvent.GARAGE_SAVED`.
  - Otherwise: an error popup with `GarageSaveError` 10352 "There was a problem saving your garage. Please refresh your browser to try again." (title `ErrorPopup_Title` 10105 "Oops!"). This request does not read the server's `@em` code.
- Expected response shape: `<x es="1" gv="<garage value>" xpe="<xp earned>"><bi><i oid="-1" nid="123"/>…</bi></x>`.

### Server error message ids (`ErrorLocale`, shown by generic `@em` handling)
285 ItemNotFound "I'm sorry, some of the items you'd like to sell are not available" · 286 LevelNotMet "You can't buy some of the items at your current level, keep working, you'll get there!" · 287 NotPurchasable · 288 IsLimited "Sorry, time's up! Some of the items are no longer available." · 289 CantUseMoney · 290 CantUseCredit · 291 InvalidColor · 292 WrongItem · 293 NotOwner · 294 CantSkipLand "One step at a time, I'm sorry, you have to purchase the next expansion first" · 295 LandNotFound · 296 CantPlaceOutsideOfLand "You can only place items inside your garage" · 297 InvalidPlacement "You can't place items on top of each other" · 298 InsufficientFunds · 299 SoldItemNotFound · 300 FailOnBuy · 301 BadXml "Bad request data format" · 302 HasTask "I'm sorry, you can't remove items or cars that have a task assigned to them" · 303 CarNotFound · 304 WrongCar · 305 SoldCarNotFound · 338 InvalidFloor "I'm sorry, but you are editing an invalid garage floor".
`EditGarageLocale`: 12165 "Invalid Placement" / 12166 (car placement failure text), and 12163 / 12164 (mystery box placement failure).

---

## 8. Data sources

### 8.1 Catalog items: `US.xml <is><i …/></is>` (parsed by `Item.Map`, 1476 entries)
| attr | field | meaning |
|---|---|---|
| `id` | itemID | item id; asset key for `items/it_<id>…` |
| `ic` | itemCategory | 0 land (synthetic) · 1 tables · 2 chairs · 3 tools ("Shop Items") · 4 functional · 5 work bays · 6 floors · 7 walls · 8 wall art · 9 decoration ("Misc") · 10 doors · 11 windows · 12 trophies · 13 signage · 14 mystery box · (101 car, 102 energy fuel: code only) |
| `gid` | groupID | 1 = TireBuyer group; also a discount group (`ItemHelper.getDiscountedPrice` applies `DISCOUNT_VALUE` inside a date window) |
| `x`,`y` | xDim,yDim | footprint in tiles (floor objects); walls: `y` = length; wall objects: `x` = width along the wall |
| `p` | price | coin price |
| `cp` | creditPrice | points (credits) price |
| `cm` | canUseMoney | 1 = buyable with coins |
| `cc` | canUseCredit | 1 = buyable with points (credit-only = `cc=1, cm=0`) |
| `ip` | isPurchaseable | listed in the store |
| `ipo` | isAlwaysPurchaseable | forces `ip=1`, `il=0`, `dla=0` |
| `il` | isLimited | shows the clock icon |
| `ml` | minLevel | level lock |
| `mgv` | minGarageValueTier | GV lock (absent in US.xml, so 0) |
| `dla` | dateLastAvailable (unix s) | availability end (39 items) |
| `xp` | xpEarned | XP for buying |
| `da` | dateAdded (unix s) | used by the New filter |
| `dn` | dateNormalInventory | absent in US.xml |
| `cg` | itemColorGroupID | colour group (`<ics><ic id cg>RRGGBB</ic>`) |
| `so` | sortOrder | parsed; not used by the edit panel |
| `p1` | property1 | walls: 1 = half wall |
| `n`,`d` | name/description locale ids (bundle "Item") | |

Example: `<i id="156" ic="5" x="4" y="5" p="800" cp="0" cm="1" cc="0" ip="1" ml="1" xp="8" n="11410" …/>` is a 4×5 work bay costing 800 coins.

### 8.2 Lands: `US.xml <las><la id x y p cp ml mgv mf/></las>`
| id | grid | p (coins) | cp (points) | ml | mgv | mf (floors) |
|---|---|---|---|---|---|---|
| 1 | 10×10 | 0 | 0 | 1 | 0 | 1 |
| 2 | 15×15 | 7500 | 6 | 4 | 0 | 1 |
| 3 | 20×20 | 15000 | 12 | 10 | 0 | 1 |
| 4 | 25×25 | 25000 | 21 | 17 | 0 | 1 |
| 5 | 30×30 | 40000 | 33 | 25 | 0 | 1 |
| 6 | 35×35 | 75000 | 62 | 34 | 0 | 1 |
| 7 | 40×40 | 100000 | 83 | 42 | 0 | 1 |
| 8 | 40×40 | 300000 | 120 | 50 | 0 | 2 |
| 9 | 40×40 | 450000 | 135 | 62 | 0 | 3 |
| 10 | 40×40 | 1000000 | 200 | 0 | 9 | 4 |
| 11 | 40×40 | 1000000 | 200 | 0 | 10 | 5 |

`mf` defaults to 1. The resale fraction is `<consts rp="0.1">`.

### 8.3 Login XML (`CreateUserItemsProcess`)
- `<is><i uid id x y r ii cd ic/></is>`: one entry per owned item.
  - uid = userItemID; id = itemID; x,y = grid position; r = rotation 0..3; ii = placeID (0 = storage, otherwise floor number; `isInstalled = ii > 0`); cd = last-collected time (unix s); ic = itemColorID (0 = none).
  - Items whose catalog `ic == 7` go to `userWallItems`; all others go to `userItems`.
- `<fs><f i="floorNumber">row|row|…</f></fs>`: the floor tiles of each floor.
  - Rows are separated by `|`, cells by `,`. Each cell is a floor itemID; 0 or empty means no tile.
  - Cell index = x, row index = y.
  - Each tile with a value > 0 becomes `UserItem.CreateFromValues(itemID, x, y, floor)`, with `userItemID = "0"` (`FLOORING_ITEM_USER_ITEM_ID`), `rotation = 1`, and `lastCollectedDate = now`.
- The current floor is `UserModel.currentFloor`. It defaults to 1 and is changed by `SetNewFloorCommand`.

---

## 9. Asset URLs
- `getDataURL`:
  - `items/it_<id>_th.swf` (store thumbnail)
  - `items/flatPosters/it_<id>_th.swf` (signage thumbnail)
  - `items/cn_<id>_th.swf` (consumable)
  - `items/it_<id>.swf` (placed art; 4 frames = rotations)
  - `items/it_<id>.jpg` (floor texture)
- `getStaticCacheURL`: `gamepopups/ClearGarageFloorPopup.swf`.

---

## 10. Mismatches with `cartown_local_server.js`
1. The client sends action **`editgarage`**. The server handles only `saveeditgaragedata` and `savegarage`, so `editgarage` falls through to `default` and returns `<x es="1"/>`.
   - The client then sets `garageValue = Number(undefined) = NaN`.
   - Bought items keep negative temporary uids, because there is no `<bi>` mapping.
   - Nothing is persisted.
2. `p[0]` is a **delta** `<ct>` document (`<ie>`, `<ib>`, `<is>`, `<ce>`). The server's handler treats every `<i …>` it finds as the **complete** item list (`state.items = updatedItems`). This would wipe unchanged items and mix sold, bought and moved entries. It also expects `<f i="1">…</f>` floor data, which the client never sends. Floor tiles arrive as `<ib>` / `<ie>` entries with ic-6 item ids plus x and y.
3. `p[1]` (currentFloor) is ignored by the server.
4. The response needs `gv` and `xpe` attributes, and `<bi><i oid nid/></bi>` for each `<ib>` entry.
5. **`upgradeland`** (`p = [landID, isMoney 1/0]`; response `es`, `xpe`) is not handled; it gets the default `es=1`. The client would then set landID and reload the home town, but the server's state and login XML never change the land.
6. Selling gives coins only on the client side (`round(p * 0.1)`). The server never sees the sale except through `<is>` in `editgarage`.

---

## 11. Not determined
- The exact local tile size (`Floor.tileSize`); see 5.1.
- The size and registration point of the StyledTextButton used for Done and Reset (`PopupFrameButtonStyle`), and therefore their exact y.
- Whether `LocButtonFastSix` takes up space in the bottom-nav row when Fast Six is inactive.
- The line-by-line wall-object release logic (summarised in 5.4) and the `GarageItemSaleConfirmation` popup layout (not traced).
- The internals of `SearchBox`, `LocationLabel` floor buttons, `ScrollerPaging` and `PriceFieldFactory`. These are shared components not traced here.
