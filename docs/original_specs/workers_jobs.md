# Workers / Jobs — original screen spec

Source: the transpiled AS3 bundle (`car_town_engine_bundle.js`), read with the encrypted string table decoded.
**Important:** the base `find_class.py` prints `null` for about 40 encrypted strings, which include every `remoteCallName`. The action names below come from the decoded table.
Coordinates are AS3 pixels in the parent's local space. Symbol ids are character ids in `swflib/main/CarTownMain.swf/library.json` (`exports`).

This spec covers four connected parts:

1. **Workers indicator** in the bottom nav (`LocIndicatorWorkers`). It opens the **Hiring popup** (`Hiring`).
2. **Car jobs:** click a car, then the **CarOptions** popup opens with car task sprites, then a task is assigned to a free worker.
3. **Work-bay jobs:** click a work bay, then the **WorkBayOptions** popup opens with work-bay task sprites, then a task is assigned.
4. **Task tracking on the floor**, collecting, stopping and instant-finish, plus the RPCs each one uses.

---

## 1. Workers indicator (`LocIndicatorWorkers`, extends `LocationIndicator`)

### Container: `LocationIndicators` (extends `LocationButtons`)
- Created in `BottomNav`: `_locationIndicators = new LocationIndicators(npcIds); y = 1; setSelfLocation()`.
- In your own garage (`setSelfLocation`) it holds these children, left to right:
  1. `LocIndicatorLeaderboards`, only if `LeaderboardsModel.pastLeaderboard.leaderboardData.sawWeekly == false && currentAmount > 0`.
  2. `LocIndicatorWorkers`.
  3. `LocIndicatorStray`, unless `LocIndicatorStray.clicked`.
  4. `LocIndicatorRaces`.
- In a friend's garage it holds only `[LocIndicatorElbowGrease]`. In an interactive garage it is empty. In a non-friend town it is hidden.
- `arrange()`: `child.x = prevX`, then `prevX = int(child.x + child.width + 10)`. In other words, a 10 px gap, starting at x = 0.
- Container `x = GameBase.STAGE_WIDTH - this.width + 10`, where `STAGE_WIDTH = 760`. So the block is right-aligned to the stage and overhangs it by 10 px. The container is re-positioned whenever a child dispatches `Event.RESIZE`.
- Click: the container listens for `CLICK` on each child and dispatches `child.eventToDispatch`, if that event is not null.
- An indicator can remove itself with `Event.CLEAR`. The container then calls `cleanup()`, removes the child and re-arranges.

### `LocIndicatorWorkers`
- `populateDisplay()`:
  - `gfx = new LocIndicatorWorkersGfx`. Symbol `swcassets.hud.LocIndicatorWorkersGfx`, id **1431**, bounds (-22.05,-14.2)-(17.8,21.8), size 39.85×36.
  - `btn = new GameButton(gfx)` at **x = 5, y = 4**.
  - `NumericIndicatorGreenCircle` added **inside gfx** at **(-2, -24)**, scale **0.8**.
- `NumericIndicatorGreenCircle` is drawn in code, not a symbol:
  - Outer and inner ring sprites, with `DropShadowFilter(4, 45, 0, .65, 5, 5)` on the outer ring.
  - The value field uses TextStyle `sansA03`, size 14, white `0xFFFFFF`, bold, autoSize LEFT.
  - Ring width = `max(field.height + 1, field.length*18)`.
- `defineEvent()`: `new HiringEvent(HiringEvent.SHOW_HIRING_POPUP)`.
- Mediator `LocIndicatorWorkersMediator`:
  - **Recomputes on:** register, `UserEvent.LEVEL_UP`, `WorkerEvent.CREATE`, `HiringEvent.FIRED`.
  - **Count:** `max = staticData.levelsList[lookupLevelByXP(self.xp) - 1].maxWorkers`.
    - If `self.workers.length < max`: `visible = true` and the indicator shows `max - workers.length`.
    - Otherwise: `visible = false`.
  - **Note:** `self.workers` **includes the player**. The player is pushed first as worker #0 in `CreateUserTasksProcess`.

### Data
- `maxWorkers` comes from catalog `<ls><l id xp m w b e s>title</l>`, attribute **`w`**. Level `Map`: `id`→levelID, `xp`, `m`→moneyBonus, `w`→maxWorkers, `e`→maxEnergyFuelAmount, text→title.
- US.xml values: lvl 1–2 w=2, lvl 3–5 w=3, lvl 6–10 w=4, lvl 11–15 w=5, lvl 16–20 w=6, lvl 21–25 w=7, lvl 26+ w=8. There are 500 levels.

---

## 2. Hiring popup (`Hiring`, extends `PopupBase`)

**Opened by:** `HiringEvent.SHOW_HIRING_POPUP` → `DisplayHiringPopupCommand`. The command:
- Does nothing if a `Hiring` popup is already queued.
- Picks the candidate list:
  - `platform.canHireAnyFriends && self.friends.length > 0` → `self.friends`.
  - Otherwise → `self.neighbors`.
  - Then keeps only entries with `isAppUser == true`.
- Takes `workers = copy of self.workers` and calls `hiring.refresh(workers, candidates, self.xp)`.
- Dispatches `IPopupEvent.ADD_POPUP_TO_QUEUE`.

### Layout
`UI_OFFSET_X = -5` and `UI_OFFSET_Y = -35` are already applied to the positions below. Children are listed in z-order.

| # | Child | Symbol / type | Position | Notes |
|---|---|---|---|---|
| 0 | invisible 1×1 rect | code (white, alpha 0) | (0,0) | bounds anchor |
| 1 | `_masthead` | `CarOptionsMasthead` = `swcassets.ui.CarOptionsMasthead` id **103**, 620.55×57.3 | (50, 16) | |
| 2 | `_title` | `UIPopupTextTitle` id **1518**, 268.55×151.6; child `titleField` at (26.6,19) | (235, -35) | text `BaseLocale.Hiring_Title` (10461, "Hiring"), `casualA01`. Then `titleField.y = title.height*.5 - titleField.height*.5 - 1` |
| 3 | `_hiringScroller` | `HiringScroller` | (33, 139) | see below |
| 4 | `_searchBox` | `SearchBox` (code class, not in exports) | (293, 112) | `Event.CHANGE` → `scroller.updateSearchTerm(searchVal)` |
| 5 | `_hiringField` | code `TextField` | (507, 7) | style `casualA01` size **72** colour `0xFFFFFF`, kerning, autoSize LEFT, `GlowFilter(0x425264 (4346468), 1, 5, 5, 50, 2)`. Text = `workers.length + "/" + maxWorkers` |
| 6 | invisible 1×1 rect | code | (724, 411) | bottom-right bounds anchor |
| 7 | add-friends text + button | only when there are no candidates | see `showAddFriends` | |

**`refresh(workers, friends, xp)`:**
- Clears the search box.
- `level = levelsList[lookupLevelByXP(xp) - 1]`.
- Sets on the scroller: `canHire = workers.length < level.maxWorkers`, `maxWorkers`, `myLevelID = level.levelID`.
- Sets the counter text.
- `scroller.updateList(workers, friends)`.
- `showAddFriends(!scroller.hasFriends)`.

Decorators are applied in `refresh`, in this order:
1. `PopupDefaultDecorator.decorate(this)`
2. `PopupSimpleFrameDecorator.decorate(this, -40, 0, -20, 0)` (top, right, bottom, left)
3. `PopupCloseButtonDecorator.decorate(this)`, with default offsets 10,10

Then `readyToDisplay = true`.

**`showAddFriends(show)`**, created lazily:
- `_addFriendsField`: TextField 500×70, `casualA01` size 22, colour `0x7B7B7B` (8092539), centre-aligned, wordWrap, multiline.
  - Text: `BaseLocale.Hiring_NeedMoreWorkers_Subtext` (10464, "Hire more friends as workers\nto help out with tasks").
  - Position: `(scroller.x + 77, scroller.y + 10)`.
- `_addFriendsButton = new InviteFriendSpriteGfx`. Symbol `swcassets.hud.friendlist.InviteFriendSpriteGfx`, id **1552**. Named children: `bg` (0,18.4), `picture` (3.9,0), `but` (0.85,64.15), with `but.fld` inside.
  - `but.fld` text: `BaseLocale.AddFriends` (12589, "Add Friends"), `casualA01`; `fld.y = but.height*.5 - fld.textHeight*.5`.
  - Position: `(scroller.x + 290, scroller.y + 92)`.
  - Click → dispatches `PlatformPopupEvent.OPEN` and closes the popup.
- Both are visible only when `show` is true.

**Events:**
- The scroller's `HiringEvent.HIRE` and `HiringEvent.HIRE_ERROR` → `closeAndDispatch`: re-dispatch the event, then `close()`.
- `HiringMediator`:
  - `HIRE` → dispatch, which maps to `HireCommand`.
  - `HIRE_ERROR` → dispatch `HiringEvent.WORKERS_MAXED_OUT`, which maps to `DisplayHiringMessagingCommand`.
  - `PlatformPopupEvent.OPEN` → dispatch.

### `HiringScroller` (extends `Scroller`)
- Constructor: `Scroller(content=null, itemsPerPage=6, itemGap=7, chromeH=230, chromeY=-13, chromeVisible=true, leftArrowOffset=-24, rightArrowOffset=20, chromeW=655)`.
  - Defaults: `chromeType = 1` (ROUNDED_BG → `UIWhiteStrokedRoundedBg` id **70**), `arrowType = 0` (ARROWS_BIG: `UIScrollArrowLeft`/`UIScrollArrowRight` ids 837/838 at native size), paging = true.
  - `Hiring` then calls `setPagingType(Scroller.PAGE_WITH_COMBOBOX)`, which uses `ComboBoxPaging(100)` centred under the chrome at `y = chromeBg.y + chromeBg.height - 14`.
- **Sort:** `friendList.sortOn("firstName", DESCENDING).reverse()`. The net effect is ascending by firstName.
- **Sprites:** one `FriendHireSprite` per friend.
  - A friend who is already a worker (userID present in `currentWorkers`) gets `alpha = 0.3` and is not clickable.
  - Every other friend gets `buttonMode = true` and a CLICK listener.
- **Columns:** sprites go two per column. The first at y = 0, the second at `y = sprite.height + 7`. Columns are laid out by the Scroller at `x = (colWidth + 7) * i`, 6 columns per page.
- **Search:** case-insensitive prefix match on `friend.firstName`.
- **Lazy portraits:** after a page tween, `getPicture()` is called on the sprites of visible columns.
- **Click:**
  - If `canHire`: dispatch `HiringEvent.HIRE` with `user = friend`.
  - Otherwise: dispatch `HiringEvent.HIRE_ERROR`. There is also a dead loop that finds the next level with more workers.

### `FriendHireSprite`
- `gfx = new UIHireSprite`, symbol id **2373**, 80×82.4.
  - `nameField` at (5.55,65.45), size 73.5×17.6.
  - `friendPicture` at (15,11).
- `nameField` text: `UserModelValue(friend)`, which is the friend's display name, TextStyle `sansA01`.
- Picture: loads `friend.picSquare` through `PersistentResourceManager` (priority FRIEND_PORTRAITS). The result is shown as `UserIconImage(content, 50, 50, 0, 0)` added to `friendPicture`.

### Hire RPC — `HireRequest`
- `HiringEvent.HIRE` → `HireCommand` → `service.request(new HireRequest(event.user))`.
- **Action `"hire"`**, params `[friend.userID]`.
- Response `<x es="1">` on success:
  - Builds a new `UserModel` from the friend. If the friend is not an app user, it calls `inviteFriends()`, which dispatches `PlatformPopupEvent.OPEN`, and `populateWithDefaultData()`.
  - Sets `workerHatID = workerTopID = workerBottomID = 0`.
  - Dispatches `WorkerEvent.CREATE(model)`, which adds the worker and refreshes the indicator.
  - Dispatches `MissionTaskEvent.HIRED_A_FRIEND`.
  - Queues `PostHiringPopup(model)`.
- On error: `showErrorDialog(xml)`, which shows an error popup by `em` message id.

### `PostHiringPopup` (shown after a successful hire)
- `UIWhiteStrokedRoundedBg`: 480×340 at (20,50).
- `FriendHireSprite(worker)` centred: `x = 20 + (480 - w)/2`, `y = 150`.
- Title TextField: `casualA01` size 33, white, `GlowFilter(0x254C69 (2444393), 1, 6, 6, 40, 1)`.
  - Text: `BaseLocale.Hiring_PostHiring_Title(worker)` (10469, "{worker} now works for you!").
  - Centred horizontally, `y = 85`.
- Body TextField: width 480, `casualA01` size 22, colour `0x983F3B` (9977659), centred.
  - Text: `BaseLocale.Hiring_PostHiring(worker)` (10470, "Let everyone know that {worker} will be\nwashing your cars and cleaning your garage!").
  - `y = pic.y + pic.height + 30`.
- Decorators, in order:
  1. `PopupDefaultDecorator`
  2. `PopupSimpleFrameDecorator(this, 25)`, so top=25 and the other sides use defaults (20, 45, 20)
  3. `PopupCloseButtonDecorator`
  4. `PopupNascarButtonDecorator(postToFaceBook, "SHARE" (10183), BUTTON_LIGHT_BLUE)`
  5. `PopupNascarButtonDecorator(close, "Skip" (10260), BUTTON_GREY)`
- SHARE dispatches `PublishNewsEvent(TYPE_HIRING)` (a wall post) and closes.

### `HiringMessaging` (via `DisplayHiringMessagingCommand`)
**Triggered by:** `HiringEvent.WORKERS_MAXED_OUT` and `TaskEvent.NEED_MORE_WORKERS`. It is a `PopupDisplay` inside `Popup(TYPE_REGULAR_POPUP)` with `w/h = PopupDisplay.DEFAULT_WIDTH/HEIGHT`. Those values are not resolved here.

Common elements:
- `AttentionIcon` (id **1017**, 100×85) at `(DEFAULT_WIDTH/2 - w/2, -h/2)`.
- `HireIcon` (`swcassets.ui.HireIcon` id **1010**, 85×73).
- Title width 500, centred. OK button hidden.

**Case 1: `workers.length < max`, `showHireMoreWorkers()`**
- Title: 10462 "No Available Workers".
- Body: 10463 "You need an available worker\nin order to start this task", at `y = 145`.
- `HireIcon` at (147,290), clickable. Hover tweens it to scale 1.2 over 0.1 s. Click dispatches `SHOW_HIRING_POPUP` and closes.
- Subtext field: width 240 at (205,260), `casualA01` 22 colour `0x7B7B7B`, left-aligned, text 10464.

**Case 2: workers are maxed, `showMaxWorkersReached(max, nextXP, nextLevel)`**
- Title: 10465 "Max Workers Hired".
- `HireIcon` at (147,160).
- Body text `"max/max"` at size 40, width 90, position (100,185).
- Subtext at (215,152): 10466 "You have the maximum number\nof workers for your level".
- Next-level line at (215,280):
  - If `nextLevel > 0`: text 10467 "Next increase in workers\nis level {level}", plus `XPGauge(nextLevel, nextXP)` at (100,270), scale 0.7.
  - Otherwise: text 10468 "You have reached the maximum\nnumber of workers allowed", centred.
- How the next level is found: the first level after the current one with `maxWorkers > max`, searched only while `max < 8`.

---

## 3. Car jobs: CarOptions popup

### Entry
1. `GameBase.onLiveCarClick(carFloorObj)` dispatches `UserCarEvent.SHOW_CAR_OPTIONS`, unless one of these applies:
   - `isTrial == 2` → `TestDriveEvent.TEST_DRIVE_EXPIRED`.
   - The current task `isCollecting` → nothing happens.
   - `userCarID` is empty or `"0"`, or the car is `DECORATIVE_NON_FUNCTIONAL_CAR` → `CAR_INFO_CLICK`.
2. `SHOW_CAR_OPTIONS` → `ShowCarOptionsCommand`: `new CarOptions(); setCar(userCar)`, then queue the popup.

### `CarOptions` (PopupBase) layout
Everything sits in `_container` at x = 25. Decorators:
1. `PopupDefaultDecorator`
2. **`PopupSimpleMediumLargeFrameDecorator`** (new): a `UIBgFrame` (id 276) stretched to **718×399** at (0,0), with content at (0,0). It takes no arguments.
3. `PopupCloseButtonDecorator`, default offsets 10,10.

Children of `_container`:

| Child | Symbol | Pos | Notes |
|---|---|---|---|
| masthead | `CarOptionsMasthead` id 103 | (25,21) | |
| car | `CarDisplay(userCar, PERSPECTIVE_VIEW, false)` | (126,87), scale 0.55 | car renderer |
| Customize btn | `GameButton(BtnEdit)`, `swcassets.btn.BtnEdit` id **98**, `fld` text 10900 "Customize" `casualA01` | (304,56) | only if `CarHelper.isCarCustomizable(car)`. MOUSE_DOWN → `UserCarEvent.EDIT_CAR` on GameBase, then close |
| Photo btn | `GameButton(BtnPhoto)` id **80**, `fld` 12476 "Picture" | (380,58) | added only if `PLATFORM_OBJ.canPostPictures`. Disabled until the car has rendered |
| Sell btn | `GameButton(BtnTradeIn)` id **76**: `fldText` 12676 "Sell" `casualA01` autoSize CENTER; `fldCurrency` "$" `sansA02` | (447,64) | not shown for trial cars. CLICK → `UserCarEvent.SELL_CAR` |
| trial UI | `UiTestDrive` id 91 | (268,-63) | only for trial cars. `fldTitle` uses `TestDriveLocale.LicensePlate_TestDriveLabel` `casualB01`; `time_txt` `sansD04` countdown "d:h:m:s" |
| task bg | `UIWhiteStrokedRoundedBg` id 70, 664×247 | (3,128) | |
| task scroller | `AbstractItemScroller(618, 281, 147)` | (30,83) | see below |

`CarOptionsMediator.onRegister`:
- `view.addTaskScroller(CarTasksHelper.getTasksForCar(userCar))`.
- Shows Edit if customizable, then Photo, then either Trial UI or Sell.
- Closes the popup on `TaskEvent.TASK_CLICKED`, `UserWorkerTaskEvent.VIEW` or `RoadTripEvent.VIEW_ROADTRIP_PROGRESS`.
- `UserWorkerTaskEvent.STOPPED` → `refreshTaskScroller`: the stopped sprite shows Start again and the other sprites are re-enabled.

### `AbstractItemScroller(viewW=618, viewH=281, spacing=147)`
- `itemsPerPage = floor(618/147) = 4`. `item.x = index * 147`. Mask is a 618×281 rect.
- Arrows are `GameButton(BtnScrollArrowLeft)` (`swcassets.btn.BtnScrollArrowLeft` id **1459**, 43.7×54.3). The right arrow is the same symbol rotated 180°.
  - CarOptions calls `positionArrows(25, 149)`, so the left arrow is at (-25,149) and the right at (643,149).
- Paging: `ScrollerPaging(684)` at `(round(viewW/2), viewH)`, visible only when there is more than one page.
- Page change: tween `container.x` to `-items[firstIdx].x` over 0.5 s with Quad.easeOut. Arrow visibility follows the current position.

### Which tasks a car gets: `CarTasksHelper.getTasksForCar(userCar)`
1. Candidates: `WorkerTaskHelper.getCarWorkerTasks(staticData.workerTaskList)`, which is every `<wt>` with `tt=1`.
2. For each candidate, look up `<ctas><ct id ccs cids>` by task id:
   - **`ccs`** is a comma list of car categories. The task is included if any entry `== 0` (ALL_CATEGORIES) or `== userCar.car.carCategory`. `ccs="-1"` means no category match.
   - **`cids`** is a comma list of car ids. The task is included if `userCar.car.carID` is in the list.
3. When Prius hybrid features are active, Pizza (3) and Road Trip (34) prices are discounted by `car.taskDiscount%`.
4. Ghostbusters tasks are dropped when they are not valid.
5. Each result becomes `Task(id = String(workerTaskID), taskType, title = name.toUpperCase(), minLevel, earns = moneyEarned, gains = xpEarned, time = secondsToComplete, cash = price, workerTaskID, buttonLabel, color, masteryLevel, sortOrder = 0, credit = creditPrice, isCredit)`.

US.xml `<ctas>`:

| ct id | ccs | cids |
|---|---|---|
| 1 | 1,2,4,11,12,16,17,19,20,23,24 | 0 |
| 3 | 1,2,4,5,11,15,16,17,23,24 | 0 |
| 6 | -1 | 70 |
| 7 | -1 | 73 |
| 8 | -1 | 71 |
| 9 | -1 | 72 |
| 34 | 1,4,5,11,15,16,17,23,24 | 0 |
| 44 | -1 | 1242 |
| 1000 | 1,4,5,11,12,15,16,17,23,24 | 0 |
| 1955 | -1 | 261,262 |
| 1956 | -1 | 261,262 |

The order is the `<wts>` document order, filtered by the table above. No sort is applied.

### `populateItemScroller(tasks)`
- Skips forward and backward time-travel tasks (1955/1956). Note that the factory below still has sprite classes for them.
- For each remaining task: `sprite = TaskSpriteFactory.createTaskSprite(task, false, tasksMgr)`, then `sprite.setUserCar(car)`, `sprite.y = 2`.
- **If the car already has `currentWorkerTask`:**
  - Every other task sprite → `setAsDisabled(true)`.
  - The running task:
    - If it is Road Trip (34) or the worker task has `isDelivery` → `setTaskIsViewable(...)`: progress bar plus a **View** button.
    - Otherwise → `setTaskInProgress(...)`: progress bar plus a **Stop** button.
- If `task.cash > self.money` → `setAsNoMoney()`: the Start button is desaturated, and a click raises `CarTownErrorEvent.INSUFFICIENT_MONEY`.
- If `isCredit && credit > self.credits` → `setAsNoCredits()`.
- **Tutorial:** when `tutorialVersion == 6` and the tutorial is not complete, only the Friendly Racing sprite (1000) is added.

---

## 4. Work-bay jobs: WorkBayOptions popup

### Entry
1. `WorkBayFloorObj.LIVE_CLICK` (a `FloorObjEvent`) → `ClickedOnWorkBayCommand`.
2. The command hides the hint arrow, then branches on `userItem.currentWorkerTask`:
   - **Task belongs to a car build** (`self.getUserCarBuildByWorkerId`): opens the build stage UI (`CarBuildEvent.OPEN_ASSEMBLE_CREW`, `OPEN_CONSTRUCTION` or `OPEN_PREP`).
   - **Task exists, is not spoiled, not readyToCollect and not collecting:** dispatches `WorkBayFloorObj.INSTANT_FINISH_CLICK`. That maps to `ClickedOnInstantFinishCommand`, which opens `FinishTaskNowPopup(task, workerTask, elapsedSec, moneyEarned, xpEarned, finishJobNowPrice, floorObj, tutorialComplete)`. That popup's layout is not covered here.
   - **Otherwise:** `workBayTaskManager.onLiveWorkBayClick(floorObj)`.
3. `WorkBayTaskManager.onLiveWorkBayClick`:
   - If the bay's task is collecting or belongs to a car build, nothing happens.
   - Otherwise it builds `new WorkBayOptions(currentWorkerTask, self, serverNow, showAsDisabled = currentWorkerTask != null)`.
   - The view is wrapped in `Popup(TYPE_REGULAR_POPUP)` with `showCover = true`, **w = 720, h = 399**, `yPos = 0`, `animate = true`, `buttonCloseVisible = true`, `frameColor = "none"`, `dispatchToContent = true`.
   - The popup goes on `advancedPopupManager`, and `UserWorkerTaskEvent.SHOW_WORKBAY_OPTIONS` is dispatched.
   - The tutorial variant `DisplayWorkbayOptionsProcess` uses the same view with `yPos = 250` and the close button hidden, and adds `TutorialPointerArrow(UP, 50)` at stage (160,583).

### `WorkBayOptions` layout
`this.x = 25`. Children:

| Child | Symbol | Pos | Notes |
|---|---|---|---|
| masthead | `CarOptionsMasthead` id 103 | (25,21) | |
| service head | `UIServiceMenuHead`: a code Sprite that loads `getStaticCacheURL("ui/serviceMenuIcon.swf")` (/cdn/static3/ui/serviceMenuIcon.swf) | (344,-35), scale 0.7 | |
| bg | `UIWhiteStrokedRoundedBg` 664×247 | (3,128) | added on `ADDED_TO_STAGE` |
| scroller | `AbstractItemScroller(588, 331, 147)` | (43,33) | itemsPerPage = 4. `positionArrows(25, 199)` puts the arrows at (-25,199) and (613,199) |

Task list:
- Every `staticData.workerTaskMap` entry with `taskType == 2` and `!isCarBuild`.
- Built as `Task(..., sortOrder = so, ...)` and sorted by `sortOrder` ascending, with ties broken by `workerTaskID` ascending.

Per sprite:
- `TaskSpriteFactory.createTaskSprite(task, true)` → `WorkBaySprite`. `y = 52`.
- If `task.minLevel > playerLevel` → `setAsLocked(minLevel)`.
- If `showAsDisabled`: the running task gets `setTaskInProgress`, and every other task gets `setAsDisabled(true)`.
- If `cash > money` → `setAsNoMoney()`.
- Each sprite dispatches `ImpressionTrackingEvent.LOG_TASK_SPRITE_IMPRESSION`.
- After all sprites are built, the view dispatches `Event.COMPLETE`.

Mediator: `UserWorkerTaskEvent.STOPPED` → `refreshTaskScroller`.

---

## 5. Task sprites

### Class mapping: `TaskSpriteFactory.createTaskSprite(task, isWorkBay, taskMgr)`
| Condition | Class | Base chain |
|---|---|---|
| id 1000 (RACE) or 999 (GAG) | `FriendRaceTaskSprite` | WithGains |
| 1001 (NASCAR race) | `OvalRaceTaskSprite` | not read |
| 34 Road Trip | `RoadTripTaskSprite` | WithCostAndDuration |
| 1 Car Show | `CarShowTaskSprite` | WithCostAndDuration |
| 37 Japan relief | `JapanReliefTaskSprite` | not read |
| 41 / 45 | `IndyCarRaceTaskSprite` | not read |
| 44 / 64 | `CollectAllTaskSprite` | not read |
| backward / forward time travel | `BackwardTimeTravelTaskSprite` / `ForwardTimeTravelTaskSprite` | not read |
| pit-stop task | `IndyPitStopTaskSprite` | not read |
| ghost capture | `CatchGhostTaskSprite` | not read |
| `taskType == WORK_BAY (2)` | `WorkBayTaskSprite` | WithMastery → WithCostAndDuration → WithGains → Abstract |
| anything else | `CarTaskSprite` | WithCostAndDuration |

### `AbstractTaskSprite` base
**Gfx:** `UITaskSpriteGfxNew`, symbol id **147**, 149.2×281. Named children are listed as top-left (x,y) and size:

| name | top-left | size | default content / style |
|---|---|---|---|
| `bg` | (5,78.2) | 132×157.5 | |
| `icon` | reg (0,11) | holder | gets `new UITaskIcon<workerTaskID>()` (name "content"). Symbols `UITaskIcon1…UITaskIcon3011` exist, about 144×123, for example UITaskIcon4 id 2290, UITaskIcon1 id 2172, UITaskIcon34 id 1428, UITaskIcon1000 id 2170. Fallbacks: `UITaskIconGenericIcon`, `UITaskIconClean`, `UITaskIconExpired` |
| `titleField` | (16,92.5) | 111×29.1 | `task.title` (upper-cased name), **sansD04** |
| `lineSprite` | (24.5,157.8) | 94×1 | visible while showing info |
| `doneinField` | (16,139.2) | 110.9×18 | `Destination_DoneIn` (10914, "Done in: {time…}"), **sansA01** |
| `xpGainsField` | (16,160.2) | 111.9×63.8 | multiline; `Task_ChallengeXP` (10942, "XP: {xp}"), sansA03 |
| `moneyGainsSprite.moneyGainsField` | sprite (21.1,183.3) | 108.6×28.8 | `CurrencyValue(earns)`, sansA03, autoSize LEFT; `sprite.x = (spriteW - sprite.width)/2 + 5` |
| `roadTripGainsSprite.moneyGainsField` | (18,162.2) | 109.7×48 | `RoadTrip_Info_Earns` (10695, "Earns per passenger:"), sansA01 |
| `costHead` | (3,256.4) | 52×18 | `Cost` (12343, "Cost:"), sansA01 |
| `cashSprite.moneyField` | sprite (57.3,251.5) | 87.5×27 | `CurrencyValue(cash)`, sansA03. Then autoSize NONE, `height += 30`, `width = textWidth + 10` |
| `creditsSprite.moneyField` | (57.4,251.5) | 87.5×27 | sansA03. `FBCreditsIcon` (id 35) at (-6,3), scale .7, when FB credits are shown |
| `freeField` | (15,251.5) | 111×27 | `TaskLocale.Free` (15306, "FREE"), sansA03 |
| `gigawattsLabel` (fldNum, fldLabel) | (18.2,249.5) | 131×30.6 | "1.21" + `BTTFLocale.Task_Gigawatts`, sansA03 (time travel only) |
| `additionalCostText` | (17.2,200.6) | 109.7×16.9 | `BTTFLocale.TravelForwardSprite_AdditionalCost(2)`, sansA02 |
| `fldUnlocksAt` | (13,179) | 114×18 | `Task_UnlocksAt` (10939, "Unlocks at"), sansA02, hidden |
| `fldUnlocksLevel` | (13,191) | 114×21.9 | `Task_UnlocksAtLevel(n)` (10940, "level {minlevel}"), sansA02, hidden |
| `fldClickToCancel` | (18.9,193) | 104×16.2 | `TaskLocale.Option_CancelJob` (12473, "Click to cancel job"), sansA01, hidden |
| `masteryLevels` (l1..l5) | (22.4,-1) | 100.4×36.2 | hidden except for work-bay sprites |

Further details:
- An invisible 1×1 rect is added at `y = gfx.height + 20`. This extends the sprite's bounds.
- **Buttons.** All three use `TextButton(label, color, w=62, h=35, fontSize=18, flag=true)` with `DropShadowFilter(4, 45, 0, .3, 0, 0, 1, 0)`, and share the same position: `x = int((gfx.width - btn.width)/2)`, `y = gfx.height - btn.height/2 - 45`.
  - **Start:** label `WorkerTaskHelper.getLocaleButtonLabel(task.buttonLabel)`, which maps `start` → 10780 "Start", `enter` → 12678 "Enter", `buy` → 12187 "Buy", and anything else (including `go!`) → 10563 "GO!". Colour is `task.buttonColor` (catalog `c`: red/blue/green/yellow).
  - **Stop:** 10672 "Stop", RED, hidden by default.
  - **View:** 10945 "View", RED, hidden by default.
- **`toggleTextFields(true)`** (info mode): `lineSprite` visible and `fldClickToCancel` hidden. Each subclass then turns on its own fields:
  - **WithGains:** `moneyGainsSprite` and `xpGainsField`.
  - **WithCostAndDuration:** also `cashSprite`, `costHead` and `doneinField`.
  - **RoadTrip:** `roadTripGainsSprite` on; `moneyGains` and `xpGains` off.
  - **FriendRace:** `doneinField` set to `Task_Challenge` (10941 "Challenge") plus `freeField`. Cost is always hidden.
  - **CarShow:** `xpGainsField` = `CarShow_FirstPlace` (10943 "1st Place"); money = `StaticData.carShow1stPrize`.
- **States:**
  - `setAsLocked(level)`: shows the unlock fields, adds `UIIconLock` (id 468) at (59,131), hides Start.
  - `setAsDisabled(true)`: desaturates the whole sprite (`FilterUtil.DESATURATE_MATRIX`), hides cash/cost and Start.
  - `setTaskInProgress(uwt, wt, now)`: adds `ProgressWithTime(workerUserID, wt.secondsToComplete, elapsedSec, wt.color)` at (23,135), hides Start, shows Stop, info off.
  - `setTaskIsViewable(...)`: same progress bar, shows View.
  - When the progress bar fires `STATUS_COMPLETE`: all buttons are hidden.
  - `elapsedSec = max(0, (now - startDate)/1000)`.
- **Clicks:**
  - Start (MOUSE_DOWN):
    - If no money: `CarTownErrorEvent.INSUFFICIENT_MONEY`.
    - If no credits: `INSUFFICIENT_CREDITS`.
    - Otherwise: `TaskEvent(TASK_CLICKED, task)` with `workBayTask = isWorkBaySprite` and `userCar`.
  - Stop: disables itself, then dispatches `UserWorkerTaskEvent.STOP(userWorkerTask)`.
  - View: dispatches `UserWorkerTaskEvent.VIEW`. Road Trip overrides this with `RoadTripEvent.VIEW_ROADTRIP_PROGRESS`.
- **Mastery (work bay):**
  - `masteryLevels.l1..l<masteryLevel>` are set to `gotoAndStop(2)`.
  - Click → `UserWorkerTaskEvent.SHOW_MASTERY_LEVELS_INFO`, with `workerTaskID = task.id`.
  - Hover shows a `UITipBody` (id 476) at (-13,-30). Text: `BaseLocale.TaskMasteryLevel` (10936 "Job Mastery Level"), `casualA01`. Then `bg.width = tipField.width + 30`.

---

## 6. Assigning a task (`GameBase.handleTaskClicked`)

### Order of checks
1. Close the current popup (`advancedPopupManager.removePopUp()`).
2. Special ids:

   | Task | Action |
   |---|---|
   | backward time travel | `TimeTravelEvent.SHOW_TIME_TRAVEL_RACE` |
   | pit-stop game | `IndyCarRaceEvent.SHOW_PIT_STOP_GAME` |
   | forward time travel | credit check (buy action `"timetravel"`), then the time-travel race |
   | 41 | Indy cash race selector |
   | 1001 | NASCAR selector / prep |
   | 999 | April Fools gag race |
   | 45 | NHRA location |
   | 3000 | military race |
   | 44 / 64 | `ArmoredCarEvent.COLLECT_ALL` |
   | **1000 Friendly Racing** | `raceMgr.showRaceAFriendPopup()`. No RPC here |

3. **Money check:** `task.cash > self.money` shows an error popup (`CantStartJob_Title` 10007 "Oops...", body `NotEnoughMoneyJob` 10008 "You do not have enough money to start the job.") plus `INSUFFICIENT_MONEY`.
4. **Credit check:** `isCredit && credit > credits` → `INSUFFICIENT_CREDITS`.
5. **Work-bay task:** handled by `workBayTaskManager.handleTaskClicked(e)`.
   - It picks the **last** worker in `self.workers` (iterating from the end) whose `currentWorkerTask` is null.
   - If none is free → `TaskEvent.NEED_MORE_WORKERS`, which opens `HiringMessaging`. The event is remembered as `_pendingTaskEvent` and retried after a hire.
   - If one is free, it plays `SoundFXModel.ID_NEW_JOB` and builds a `UserWorkerTask`:
     - `workerTaskID = int(task.id)`
     - `foreignID = bay.userItem.userItemID`
     - `taskType = 2`
     - `workerUserID = worker.userID`
     - `startDate = serverNow`
   - It sets this as both the worker's and the bay item's `currentWorkerTask`, then dispatches `UserWorkerTaskEvent.ASSIGN` with `floorObj = bay`.
6. **Car task:** picks the **first** worker in `self.workers` with no task. If none, `NEED_MORE_WORKERS`. Builds a `UserWorkerTask` with `foreignID = userCar.userCarID` and `taskType = task.taskType`.
   - **Road Trip (34):** `numPassengers = 1`, then `RoadTripEvent.SHOW_DESTINATIONS`, which opens the destination picker. That picker is out of scope; it assigns later.
   - **Ghostbusters catch:** opens its own popup.
   - **Otherwise:** `UserWorkerTaskEvent.ASSIGN` with `floorObj`. If `task.id == "1"` (Car Show), it also queues `CarShowEnterConfirm(car)` in a `Popup` with w=720, h=379, yPos=0, close button visible.

### Assign RPC — `WorkerTaskAssignRequest`
`UserWorkerTaskEvent.ASSIGN` → `WorkerTaskAssignCommand`.
- **Action `"workerassign"`**, params **`[workerUserID, workerTaskID, foreignID]`**. `foreignID` is the userCarID or the work-bay userItemID.
- Response `<x es="1" me xpe st>`. On success:
  1. For a car task: `userCar.currentWorkerTask = uwt`. A `CarAnimatorEvent.ANIMATE` with `animType = workerTask.a` is sent to the car display.
  2. `UserEvent.UPDATE_MONEY(amount = me)`, then `UserEvent.UPDATE_XP(amount = xpe)`.
  3. `self.addUserWorkerTask(uwt)`; `worker.currentWorkerTask = uwt`; **`startDate = st * 1000`**. The server start time overrides the client time.
  4. `UserWorkerTaskEvent.ASSIGNED` (with floorObj). `TaskManagerMediator` reacts by adding a floor tracker; `CarOptionsMediator` updates time-travel costs.
  5. `UPDATE_MONEY(-workerTask.price)` and `self.credits -= workerTask.creditPrice`. **The price is deducted on the client.** Whether the server's `me` is meant as an extra delta could not be determined.
  6. For a work bay: `bay.setAssetProps(d (dirtType), l (useLift), a (animType))`; `bay.setCar(WorkBay.STATE_NEW)`; `MissionTaskEvent.STARTED_WORKBAY_TASK_ID(workerTaskID)`.
- On failure: `worker.currentWorkerTask = null` and `showErrorDialog` (uses `em`).

---

## 7. Floor task tracking

**Owner:** `TaskManager`, a Sprite layer with `TaskManagerMediator`.
- `addTrackerByFloorObject(floorObj)` runs on `FloorObjEvent.ADDED_TO_SPACE` and on `ASSIGNED`.
- Trackers are keyed by worker UserModel.
- The whole layer is hidden on `MainPanels.EDIT_MODE` and shown again on `MainPanels.DEFAULT_MODE`.

### `TaskTrackerFactory`
- Work bay (non car build) → `SpoilableHomeTownWorkBayTaskTracker`.
- Road Trip → `RoadTripTaskTracker`.
- Car Show → `CarShowTaskTracker`.
- Other car tasks → `HomeTownCarTaskTracker`.
- Car builds: `CarRestorationTracker` (ids 42/43) or `CarBuildTaskTracker`.
- The home-town trackers only set themselves up when `isHomeTown` is true.

### `TaskStateManager.getState(elapsedSec, durationSec, downtime = 0)`
- `elapsed >= 2*duration + downtime` → **Expired** (spoiled).
- `elapsed >= duration` → **Completed** (collectable).
- Otherwise → **InProgress**.
- `getTimeUntilExpiration = 2*duration + downtime - elapsed`.
- `duration = mc * 60` seconds. `downtime` comes from `DowntimeLog` (server-outage compensation).

### `AbstractTaskTracker`
- **Notifier:** a `TaskNotifier` bubble, `UiObjectBubbleSmall` (`swcassets.ui.UiObjectBubbleSmall` id **2134**, 116 frames). It is positioned at the floor object's `centroid`; work-bay and car trackers use `topCenter` instead.
  - Frame labels: carShow 1, taskMoney 11, objectMoney 22, cleanUp 34, progressWheel 43, roadTrip 55, taskExpired 65, nascarAssembleCrew 75, nascarBuildCar 85, nascarRacePrep 95, alert 106.
  - The `TaskNotifier.STATE_*` constants are those label names, set with `gotoAndStop(label)`.
- **Scale:** follows zoom. 1 when `parent.scaleX >= 1`, otherwise `clamp(int(parent.scaleX/3), 0.7, 1)`.
- **In progress:** a one-shot timer of `(duration - (elapsed+1))*1000` ms, then `completeTask()`. That sets `readyToCollect = true`, shows the `taskMoney` bubble (fade-in 0.3 s), and dispatches `READY_TO_COLLECT`.
- **Hover:** `showStatus()` highlights the object and tweens in `StatusFull(workerUserID, duration, elapsed, workerTaskID, color, name, 1000, true, isHomeTown, downtime)` from scale 0.1/alpha 0 to scale 1 over 0.2 s. For work bays, `displayFinishJobNowMessage = true`. Roll-out hides it.
- **Click when `elapsed >= duration`:**
  - Mark `isCollecting`, set the bubble to `progressWheel`, and dispatch `ADD_TO_COLLECT_QUEUE`.
  - The queue runs one collection at a time: `StatusMini(workerUserID, 2, 0, 33)` at (-w/2-0.5, -42.5) in the notifier, about a 2 s wheel.
  - When the wheel completes it dispatches `UserWorkerTaskEvent.COLLECT` → `WorkerTaskCollectCommand`.
- **Click while in progress:**
  - Work bay → re-dispatches `WorkBayFloorObj.LIVE_CLICK`, which leads to instant finish.
  - Car → `CarFloorObjEvent.LIVE_CLICK`, which opens CarOptions with the Stop button.
- **Work-bay spoiling:** `TaskTrackerSpoilerControl` starts a timer at completion, delay `getTimeUntilExpiration*1000`. The timer is only started if the delay is under 7405567 ms.
  - When it fires: `task.isSpoiled = true`, the bubble switches to `taskExpired`, and `WorkBayEvent.EXPIRED` and `UserWorkerTaskEvent.SPOILED` are dispatched.
  - A spoiled task is still collected through the same `workercollect` call. Presumably the server pays 0.
- **After a collect response:** `onCollectResponse(me, xpe)` creates a `CollectMoney` fly-up. The tracker then cleans up and clears the worker's task.
- `RotatingTaskGauge` and its gauge states are **not part of this flow**. They are only created by the Indy pit-stop and NHRA rebuild processes.

### Collect RPC — `WorkerTaskCollectRequest`
- **Action `"workercollect"`**, params **`[workerUserID, workerTaskID, foreignID]`**.
- Response attributes: `es`, `me` (money earned), `xpe` (xp earned), `vs`, `fp`, `wpid`, `riid`, child `<us><u id/></us>` for road trips, and `em` on error.
- On success:
  - **Work-bay task with `me > 0`:**
    - `workerTask.addCompletionAndGetCurrentMasteryLevel()`.
    - If the mastery level went up (and is above 1): add the `<tls><tl l m c x>` bonus for the new level (`m` money, `c` credits, `x` xp) and dispatch `SHOW_MASTERY_LEVEL_UP` with `masteryRewardUserItemID = riid`.
    - Apply the leaderboard "most money from jobs" amount.
  - `UPDATE_MONEY(amount = me + bonus, credits = bonusCredits)` and `UPDATE_XP(xpe + bonus)`.
  - `collectionData = {xpe, me, vs, fp}`. `wpid` is stored as a car-show wall-post id.
  - Road Trip: friends from `<us><u id>`.
  - Work-bay task with `me > 0`: also `MissionTaskEvent.COLLECTED_WORKBAY_TASK_ID`.
- **Cleanup rule:** if the response succeeded, or failed with any `em` other than `"114"`, the task is removed (`removeUserWorkerTask`) and `COLLECTED` is dispatched. On failure the error dialog is also shown.
- All amounts are **deltas**. The client never reads absolute `m` / `x` / `lvl` from this response.

### Stop RPC — `WorkerTaskStopRequest`
- **Action `"workercancel"`**, params **`[workerUserID]`**.
- On success: `STOPPED`, remove the task, and clear `currentWorkerTask` on the car (taskType 1) or on the work-bay item (taskType 2, also clearing `currentItemTask`). There is no refund logic in the client.

### Instant finish RPC — `WorkerTaskInstantFinishRequest`
- **Action `"workerbump"`**, params **`[workerUserID]`**.
- On success: dispatches `ChangeTaskTimesEvent.UPDATE_TASK_TIMES`, which moves the task's start to `serverNow - secondsToComplete` so it becomes collectable.
- The credit cost (catalog `fp`) is shown in `FinishTaskNowPopup`. That popup was not read further.

---

## 8. Data sources

### Catalog `US.xml` `<wts><wt .../></wts>` — `WorkerTask.Map`
| attr | field | meaning |
|---|---|---|
| `id` | workerTaskID | task id; also the `UITaskIcon<id>` symbol suffix |
| `tt` | taskType | **1 = car task, 2 = work-bay task** |
| `n` | name | locale id (`ResourceBundleIndex("WorkerTask", n)`; resolves in the merged en_US table) |
| `p` | price | coin cost, deducted on assign |
| `cp` | creditPrice | credit cost |
| `fp` | finishJobNowPrice | credits for instant finish |
| `ic` | isCredit | price is in credits |
| `mc` | minutesToComplete | duration in minutes; `secondsToComplete = int(mc*60)` |
| `me` | moneyEarned | coin reward shown on the sprite |
| `xe` | xpEarned | XP at mastery 1 |
| `ms` | scoreForMaxEarned | (unused here) |
| `ml` | minLevel | lock level (work-bay list) |
| `sc` | specificToCarID | |
| `c` | color | Start button colour name |
| `bl` | buttonLabel | Start/Enter/Buy/GO! |
| `d` | dirtType | work-bay visual |
| `l` | useLift | work-bay lift |
| `a` | animType | car or bay animation |
| `dv` | isDelivery | delivery tasks show View, not Stop |
| `so` | sortOrder | work-bay list order |
| `icb` | isCarBuild | excluded from WorkBayOptions |
| `m2..m5` | masteryLevelsThresholds[1..4] | completions needed for mastery 2–5 (index 0 is 0) |
| `x2..x5` | masteryLevelsTaskXPGains[1..4] | XP per collect at mastery 2–5 |
| `ri5` | masteryRewardItemID | item at mastery 5 |

**Mastery:** `currentMasteryLevel` = the highest `e+1` with `timesComplete >= thresholds[e]`. `xpEarned` is updated to the gain for that level. Mastery level-up bonuses come from `<tls><tl l="2" m="5000"/><tl l="3" m="10000"/><tl l="4" m="15000"/><tl l="5" m="20000" c="1"/>`.

**Code-only car tasks:** `newRaceWorkerTask()` (1000, earns 500, xp 5), `newOvalRaceWorkerTask()` (1001), `newGagRaceWorkerTask()` (999). Task 1000 is also in the catalog.

US.xml car tasks (tt=1):

| id | name | p | mc | me | xe | bl / c |
|---|---|---|---|---|---|---|
| 1 | Car Show | 100 | 1440 | 0 | 0 | Enter / yellow |
| 3 | Deliver Pizza | 5 | 5 | 40 | 10 | Start / red (dv=1) |
| 6–9 | Ice Cream / Milk / Taco / Tow Truck | 75 | 1440 | 1500 | 175 | car-specific |
| 34 | Road Trip | 250 | 1440 | 0 | 0 | GO! / red |
| 44 | Collect Coins | cp 1 | 0 | – | – | Buy |
| 1000 | Friendly Racing | 0 | 0 | 500 | 5 | GO! / green |
| 1955 / 1956 | Save Your Jobs / Go To The Future | 0 | – | – | – | time travel |

US.xml work-bay tasks (tt=2), in `so` order. Columns are `so | id name | ml | p | mc(min) | me | xe`:
1. `1 | 4 Car Wash | 1 | 10 | 5 | 40 | 10`
2. `1 | 46 Wiper Fluid | 33 | 15 | 5 | 25 | 10`
3. `2 | 13 Oil Change | 1 | 15 | 30 | 125 | 20`
4. `2 | 50 Transmission Flush | 66 | 20 | 30 | 3075 | 20`
5. `3 | 35 New Tires | 7 | 30 | 120 | 335 | 38`
6. `4 | 19 New Wheels | 1 | 35 | 240 | 500 | 63`
7. `4 | 55 Wheel Refinishing | 74 | 45 | 240 | 2200 | 63`
8. `5 | 5 Paint Job | 2 | 25 | 720 | 1175 | 120`
9. `5 | 47 Paint Restoration | 62 | 30 | 720 | 45 | 120`
10. `6 | 10 Window Tint | 1 | 55 | 1440 | 2000 | 160`
11. `7 | 11 Wash n' Wax | 2 | 12 | 120 | 300 | 35`
12. `7 | 48 Polish and Shine | 64 | 15 | 120 | 2300 | 35`
13. `8 | 12 Engine Tune | 2 | 300 | 2880 | 2675 | 250`
14. `8 | 49 Engine Rebuild | 38 | 345 | 2880 | 2750 | 250`
15. `9 | 15 Nav System | 2 | 35 | 60 | 200 | 21`
16. `9 | 52 Radar Detector | 70 | 45 | 60 | 980 | 21`
17. `10 | 14 Car Detail | 3 | 20 | 480 | 850 | 95`
18. `10 | 51 Clay Bar Detail | 40 | 25 | 480 | 144 | 95`
19. `11 | 16 Hydraulics | 3 | 150 | 1440 | 2100 | 162`
20. `12 | 21 Wing Install | 6 | 670 | 600 | 1700 | 105`
21. `12 | 57 Rear Downforce | 76 | 840 | 600 | 1750 | 105`
22. `13 | 23 Spark Plugs | 8 | 150 | 60 | 325 | 22`
23. `13 | 58 Ignition Coils | 50 | 190 | 60 | 1955 | 22`
24. `14 | 24 Bullet Proofing | 9 | 250 | 720 | 1425 | 130`
25. `15 | 25 Biofuel Upgrade | 10 | 1000 | 4320 | 3900 | 280`
26. `15 | 59 Solar Panel | 52 | 1250 | 4320 | 4250 | 280`
27. `16 | 18 Antenna Ball | 14 | 75 | 30 | 190 | 22`
28. `16 | 54 Premium Antenna Ball | 44 | 95 | 30 | 5250 | 22`
29. `17 | 27 Smog Check | 15 | 75 | 240 | 655 | 78`
30. `17 | 60 Engine Diagnostic | 54 | 95 | 240 | 6500 | 78`
31. `18 | 29 Suspension | 16 | 1050 | 2880 | 4000 | 312`
32. `18 | 62 Coilovers | 58 | 1325 | 2880 | 3570 | 312`
33. `19 | 31 Neon | 17 | 800 | 60 | 1011 | 27`
34. `20 | 28 DVD System | 18 | 800 | 720 | 2235 | 146`
35. `20 | 61 Entertainment Package | 85 | 1000 | 720 | 1850 | 146`
36. `21 | 33 Nitrous Install | 19 | 1750 | 1440 | 4175 | 200`
37. `22 | 32 Body Kit Install | 20 | 2000 | 4320 | 5650 | 337`
38. `22 | 63 Aero Package | 60 | 2500 | 4320 | 6000 | 337`
39. `23 | 20 Monster Truck | 23 | 500 | 480 | 1525 | 118`
40. `23 | 56 Offroad Package | 46 | 625 | 480 | 1800 | 118`
41. `24 | 17 Car Stereo | 25 | 2000 | 1440 | 4575 | 204`
42. `24 | 53 Subwoofer | 72 | 2500 | 1440 | 6000 | 204`
43. `25 | 26 Jet Engine | 30 | 3000 | 1440 | 5650 | 217`
44. `0 | 2 Fuzzy Dice | 1 | 0 | 2 | 20 | 5`

Excluded because `icb=1`: 36, 38, 39, 42, 43, 66, 3001. Every listed work-bay task has `fp = 3`. All car tasks have `fp = 0`.

### Login XML
- **`<wts><wt uid tt tid fid sd np/></wts>`** → `UserWorkerTask`:
  - `uid` = workerUserID (the player's own id when the player is doing the job)
  - `tt` = taskType
  - `tid` = workerTaskID
  - `fid` = foreignID (userCarID for tt=1, work-bay userItemID for tt=2)
  - `sd` = start date in epoch seconds
  - `np` = numPassengers
  - For a Road Trip, `np` and `roadTripID` are taken from the `<urt np id>` element.
  - `CreateUserTasksProcess` attaches each task to the matching worker UserModel, and to the car (`fid == userCarID`) or item (`fid == userItemID`).
- **`<ws><w id dh ah at ab><u .../></w></ws>`** → hired workers:
  - `id` = userID
  - `dh` = date hired
  - `ah` / `at` / `ab` = worker hat / top / bottom avatar ids
  - `<u>` = user data
  - The player is always prepended as worker #0, using `hatID` / `topID` / `bottomID`.
- `ttv` = tutorial version. When it is 6 and the tutorial is not complete, CarOptions shows only Friendly Racing.

---

## 9. Mismatches with `cartown_local_server.js`
1. **Action names.** The server handles `workertaskassign` / `workertaskcollect`. The client sends **`workerassign`**, **`workercollect`**, **`workercancel`**, **`workerbump`** and **`hire`**. None of these match, so they all fall through to `default: <x es="1"/>`.
2. **Param order.** The server reads `p[0]` as the bay fid and `p[1]` as the task id. The real order is `[workerUserID, workerTaskID, foreignID]`, so the bay or car id is in **p[2]** and p[0] is the worker's user id.
3. **Assign response.** The client needs `st` (start time in seconds), because it overrides `startDate` with `st*1000`. A missing `st` gives `new Date(0)`, which makes the task instantly expired or spoiled. The client also reads `me` and `xpe` as deltas; send 0. The price is deducted on the client.
4. **Collect response.** The client reads deltas `me` and `xpe` (and optionally `vs`, `fp`, `wpid`, `riid`). The server sends absolute `m`, `x`, `lvl`, which the client ignores, so no reward shows.
5. **The server stores a single task.** Its `workertaskassign` overwrites `this.state.workers` with one task where `uid` is the player and `tt="2"`, and collect clears all tasks. The client supports one task per worker, with `maxWorkers` concurrent tasks.
6. **Workers are never persisted.** The login sends `<ws/>`, and `hire` is unhandled, so the hiring list cannot persist workers.

## 10. Not determined / out of scope
- `PopupDisplay.DEFAULT_WIDTH/HEIGHT` for `HiringMessaging`.
- The internals of `SearchBox`, `ComboBoxPaging`, `ScrollerPaging`, `TextButton`, `ProgressWithTime`, `StatusFull`, `StatusMini` and `CollectMoney`. Only how they are called is documented.
- The layouts of `FinishTaskNowPopup`, `CarShowEnterConfirm`, the Road Trip destination picker, and the `OvalRace` / `Indy` / `CollectAll` / `TimeTravel` / `JapanRelief` / `CatchGhost` sprites. These classes exist but were not read.
- What the server's `me` / `xpe` on the **assign** response are meant to represent. Assume 0.
- The exact BottomNav y offset of `LocationIndicators`. Its own y is 1 inside BottomNav; BottomNav's stage placement was not traced.
- How the server treats spoiled collects and `em="114"`. The client keeps the task when `em="114"`.
