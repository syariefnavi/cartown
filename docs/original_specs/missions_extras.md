# Missions extras: original spec

This file extends `missions.md` (§5 complete popup, §2 MissionIcon, §6 progress) and does not repeat it.

Sources:
- classes `MissionStatusPopup`, `MissionStatusPopupMediator`, `MissionIcon`, `MissionDock.showNewAgain`, `MissionStatusPopupMissionIcon`, `MissionStep`, `MissionStepDefinition`, `MissionStepIncrementCommand/Request`, `MissionTaskEvent` and every dispatcher listed in (c);
- libraries `swflib/cdn/static3/missionsystem/MissionCompletedPopup.swf` and `MissionAssets.swf`;
- catalog `US.xml` `<msdos>`;
- locale `en_US`.

---

## (a) Mission complete popup: `MissionStatusPopup` (v1, extends `PopupBase`)

> **Data warning:** `swflib/.../MissionCompletedPopup.swf/library.json` carries `"sintetica": {"origen": "assets_sinteticos.py"}`. It is a **synthesised stand-in, not the original swf**: plain Arial fields, stage 700×520, no exports. The original `MissionCompletedPopup.swf` is **not** in `cdn/static3/missionsystem/`, which only has `MissionAssets.swf` and `MissionStatusPopup_v2.swf`. The `MissionStatusPopup_v2.swf` swflib library is also marked synthetic, which affects `missions.md` §4.1.
>
> Below, the **symbol names and child names come from the class code** (they are authoritative). The char ids, rects and formats come from the synthetic library and should be treated only as placeholders consistent with the code.

### Load

`load()` → `ResourceManager.loadDisplayResourceIntoAppDomain(getStaticCacheURL("missionsystem/MissionCompletedPopup.swf"), onLoad)` → `draw()`. `readyToDisplay` is false until `draw()` finishes. `MissionStatusPopupMediator` re-dispatches the view's `MISSION_COMPLETE` and `MISSION_DEMONSTRATE_HINT`, then calls `view.setDispatcher(eventDispatcher)`.

### Symbols (class → synthetic char id; children used by code)

| class (code) | char | children used | synthetic geometry |
|---|---|---|---|
| `MissionCompletedBackgroundGraphic` | 2 | – | shape 1, bounds (-1,-1)–(641,471) |
| `MissionCompletedPopupTitleField` | 5 | `titleText` | shape 3 (-1.25,6.75)–(321.25,63.25); `titleText` rect (10,14)–(310,54), Arial 26, #ffffff, centre |
| `MissionCompletedPopupTitle` | 7 | `fldTitle` | rect (-200,6)–(200,38), Arial 22, #24476b, centre (registration at the horizontal centre) |
| `MissionCompletedWhiteBackgroundGraphic` | 9 | – | shape 8 (-0.75,-0.75)–(450.75,200.75) |
| `MissionCompletedTalkBubbleGraphic` | 12 | `descriptionText` | shape 10 (-1,-1)–(203,141); text (12,10)–(190,102), Arial 14, #24476b, multiline, wordWrap |
| `MissionCompletedYourRewardTextGraphic` | 14 | `fldText` | (0,0)–(300,26), Arial 18, #24476b, centre |
| `MissionCompletedTaskStepCompleteGraphic` | 21 | `titleText`, `descriptionText` | bg 15 (-0.75,-0.75)–(410.75,72.75); icon slot 16 (10,4)–(74,68); `titleText` (88,6)–(332,30) Arial 16 #24476b; `descriptionText` (88,30)–(352,68) Arial 12 #4a6178 wrap; check-mark sprite 19 (24×24) at (372,36) scale 1.3 |
| `MissionCompletedTaskStepPendingGraphic` | 27 | `titleText`, `descriptionText`, `tasksText` | as 21 (chars 22–25), plus `tasksText` (344,22)–(402,50) Arial 18 #24476b, right-aligned |
| `MissionCompletedHintField` = `MissionStatusHintField` | 33 | `hintText`, `hintIcon` | bg 28 (-0.75,-0.75)–(410.75,56.75); `hintIcon` sprite 31 at (30,28); `hintText` (62,6)–(402,50) Arial 13 #6b4a12 wrap |
| `MissionCompletedCreditRewardFieldGraphic` | 38 | `amountText` | icon 34 (bitmap 32×33) at (0,19.5); `amountText` (38,20)–(142,52) Arial 22 #24476b |
| `MissionCompletedMoneyRewardFieldGraphic` | 43 | `amountText` | icon 39 (bitmap 56×43) at (0,18.8) scale .8; `amountText` (51,20)–(155,52) |
| `MissionCompletedXpRewardFieldGraphic` | 45 | `amountText` | icon 29 at (0,22.5) scale 1.5; `amountText` (34,20)–(138,52) |

### `draw()`: exact order and formulas (code)

1. Create the background, the title field, the mission title, the white steps background, an NPC portrait holder, the talk bubble and the hint.
2. **NPC holder:** an invisible rect (0,0,300,H) with H = 220 if `PriusHelper.isPriusNPC(npcId)`, else 300. Then `loadDisplayResource(getStaticCacheURL("missions/npc_" + npcId + ".swf"))`.
3. **Hint button,** if `missionDefinition.locationId != 0`:
   - an invisible rect (0, 0, hint.width, hint.hintText.textHeight + 10) added to the hint, `buttonMode`;
   - MOUSE_OVER → `TweenLite.to(hint, .1, {scaleX:1.05, scaleY:1.05})`;
   - MOUSE_OUT → `TweenLite.to(hint, .2, {scaleX:1, scaleY:1})`;
   - CLICK → `close()` + `MISSION_DEMONSTRATE_HINT {mission, share:true}`;
   - `setTimeout(applyIconBounceEffect, 500)`: `hintIcon.scale = .1`, then `TweenLite.to(hintIcon, 1, {scaleX:1, scaleY:1, ease:Elastic.easeOut})`.
4. **Texts:**
   - `title.titleText` ← `MissionSystemLocale.MissionCompletePopup_Title` = **19581 "Mission Complete"**, style casualA01;
   - `missionTitle.fldTitle` ← `mission.title` (casualA01).
5. **Steps:** for each step:
   - use `...StepCompleteGraphic` if `tasksCompleted >= tasksTotal`, else `...StepPendingGraphic`;
   - `titleText` ← step.title (casualA01), `descriptionText` ← step.description (sansD01);
   - `cascadeTextStyleOnTextField(casualA01, tasksText)`; pending steps set `tasksText = "<done>/<total>"`;
   - icon `step.iconAsset` (`missions/step_<aid>.png`, centred on its own registration) at **(42, 36)**;
   - stack with `y = (h + 12) · i`.
6. **Layout:**
   - `title.x = (bg.width − title.width)/2`
   - `bg.height = max(450, steps.height + 50)`; `bg.y = title.height − 30`
   - `white.height = max(steps.height + 40, 200)`; `white.x = 170`; `white.y = title.height`
   - `missionTitle.x = white.x + white.width/2`; `missionTitle.y = white.y`
   - `steps.x = white.x + (white.width − steps.width)/1.8`; `steps.y = white.y + (white.height − steps.height)/2`
   - `npc.x = −42`; `npc.y = bg.y + bg.height − npc.height · .97`
   - `bubble.descriptionText` ← mission.description (casualA01); `bubble.x = 50`; `bubble.y = npc.y + npc.height · .14`
   - `hint.hintText` ← `mission.hint` (casualA01); `hint.x = 225`; `hint.y = white.y + white.height + 15`; `hint.visible = hint text non-empty`
   - Hint text selection (`Mission.calculateCurrentHint`): take the first incomplete step. Use the first non-empty list of hints from this order:
     1. location matches and step matches;
     2. location matches and no steps;
     3. step matches;
     4. location matches;
     5. hints with no location and no steps.
7. **addChild order:** bg, white, steps, missionTitle, title, npc, bubble, hint.
8. **"Your Reward:" label** `MissionCompletedYourRewardTextGraphic.fldText` ← `StatusPopup_YourReward` = **12229 "Your Reward:"** (casualA01). `y = hint.y + hint.height − 8`. A reward holder sprite S is added.
   - **`rewardAssetId > 0`:**
     - label: scale .75, `x = bg.width·.5 − w·.5`, `y = hint.y + hint.height − 10`;
     - S: invisible rect 250×50 plus `missions/reward_<rid>.swf`, `x = bg.width·.5 − S.width·.5`, `y = label.y + label.height − 12`;
     - S filter `DropShadowFilter(2, 45, 0x000000, .5, 3, 3, 1, 2)`.
   - **Otherwise** build fields left to right:
     - credits `ce > 0`: Credit field, `amountText = CurrencyValue(ce)`, y = −6;
     - money `me > 0`: Money field at `x = S.width + 12`. If **not** `readyToCollect`, the whole S is desaturated (`TweenMax colorMatrixFilter saturation 0`, .1 s).
     - xp `xpe > 0`: Xp field, `amountText = BaseLocale.ExperiencePoints(xp)` = **10184 "{xp} XP"** (sansD01), `x = S.width + 12`.
     - Then label `x = white.x + white.width·.5 − w·.5`, `S.x = white.x + white.width·.5 − S.width·.5`, `S.y = label.y + label.height − 16`.
9. **`readyToCollect`:**
   - remove the hint;
   - `label.y = white.y + white.height + 4`; `S.y = label.y + label.height − 12`;
   - bubble text ← `completedMessage` if non-empty, else `MissionSystemLocale.GoalComplete` = **10185 "Goal Complete!"**, style casualA01, **size 36, colour 9880939 (#96C46B)**;
   - `bounds = PopupHelper.getBoundsForInnerDisplayObject(this, bg, Rectangle(20,40,20,20))`;
   - decorators: `PopupDefaultDecorator`, `PopupSimpleFrameDecorator(y, w, h, x)`, `PopupCloseButtonDecorator(onClose → MISSION_COMPLETE{share:false}, popup not closed by the callback itself)`;
   - if `!isComplete`: `PopupNascarButtonDecorator(onShare, Button_Share = 10183 "SHARE", BUTTON_BLUE)`;
   - then if `customCompleteButtonText` is non-empty: `(onCustomButtonClick, that text, BUTTON_GREEN)`; else `(onComplete, Button_OK = 10101 "OK", BUTTON_GREEN)`.
10. **Not ready:** default, frame and close decorators (plain close) + `NascarButton(close, "OK", GREEN)`.

### Handlers

- `onShare`: `close()` → `MISSION_COMPLETE {mission, share:true}`.
- `onComplete`: `close()` → `{share:false}`.
- `onCustomButtonClick`: `close()`, `{share:false}`, then `eventDispatcher.dispatchEvent(new Event(customCompleteButtonEvent))` if set.

---

## (b) MissionIcon bubbles: details missing from `missions.md` §2

**Bubble art (`MissionAssets.swf`, original, not synthetic):** `MissionProgressGraphic` char 21 and `MissionNewGoalGraphic` char 23 share the same art:
- depth 1: sprite 17 → shape 16, (0,0)–(103.6,42.35), fill #000000 alpha 0.447, with a BlurFilter 8×8 q2 at matrix (1.003647, 0.978104, tx 1.35, ty −19.3) — the drop shadow;
- depth 4: shape 18, (0,−22.1)–(103.6,20.25), fill **#38a338**, stroke #ffffff 1.75;
- depth 5: `fldLabel` at (15.8, −8.55), rect (−2,−2)–(82.2,18), #ffffff, size 13, left.

Both bubbles are **green**; only the label text differs. Positions: `x = 68`, `y = gameButton.y − 5` (= −5), alpha 0, invisible.

**Timeline (`bounce(g)`):** `g.x = 68` is reset first. Then a new `TimelineLite`, with tweens appended:

| # | duration | vars | ease | append offset | overwrite |
|---|---|---|---|---|---|
| 1 | .8 | x "−30" (relative), autoAlpha 1 | Cubic.easeIn | −.3 | 1 (ALL) |
| 2 | .6 | x "+20" | Cubic.easeOut | 0 | 0 |
| 3 | .6 | x "−20" | Cubic.easeIn | −.3 | 0 |
| 4 | .4 | x "+10" | Cubic.easeOut | 0 | 0 |
| 5 | .4 | x "−10" | Cubic.easeIn | −.2 | 0 |
| 6 | .2 | x "+3" | Cubic.easeOut | 0 | 0 |
| 7 | .2 | x "−3" | Cubic.easeIn | −.1 | 0 |
| 8 | 1.5 | autoAlpha 0, delay 3 | Cubic.easeOut | 0 | 0, onComplete = `_completeFunction` |

Then `stop()` and `restart()`.

Absolute start times: the first offset on an empty timeline clamps to 0, so the tweens start at 0, 0.8, 1.1, 1.7, 1.9, 2.3, 2.4 and 2.6 (fade starts at 2.6 + 3 = 5.6). The timeline ends at 7.1 s.

Net x path: 68 → 38 → 58 → 38 → 48 → 38 → 41 → 38, ending at **38**. The bubble slides left from behind the icon and settles at x = 38, overlapping the icon's right half.

**Sequencing flags:**
- `showProgress()`:
  - if a legacy or new popup is on screen, set `_replayProgress = true` and stop;
  - else if `_showingNew`, set `_showProgressScheduled = true`;
  - else `_showingProgress = true`, `_completeFunction = progressComplete`, and bounce the progress bubble.
- `showNew()` is symmetric (`_replayNew`, `_showNewScheduled`, `newComplete`).
- `progressComplete`: `_showingProgress = false`; if `_showNewScheduled`, call `showNew()`. `newComplete` mirrors it.
- **Popup contexts:**
  - `SET_POPUP_CONTEXT`: `STAGE_BLOCKED_BY_POPUP` sets `_newPopupOnscreen`, `LEGACY_POPUP_ONSCREEN` sets `_legacyPopupOnscreen`. If either is set, a bubble currently playing gets its replay flag set. The running timeline is **not** stopped.
  - `UNSET_POPUP_CONTEXT` clears the flag. When both are clear, it replays `showNew()` and then `showProgress()` if flagged.
  - `CarEvent.BUY_CAR / BUY_PART / BUY_DETAIL` set legacy; `MainPanels.DEFAULT_MODE` clears it (no replay call there).
- `onClick` and `onDisplayStatus` reset all four flags. `onDisplayStatus` compares `e.info == this`, the icon rather than the mission, so it effectively never matches.
- `_glowFilter = GlowFilter(0xFFFF66, 1, 2, 2, 30, 2)` is created, but roll-over and roll-out set `filters = []` (the glow is unused).
- `MissionDock.showNewAgain()` calls `showNew()` on every icon whose mission is not accepted. It runs on DEFAULT_MODE and USER_TOWN_LOADED (missions.md §2).
- **`MissionStatusPopupMissionIcon`** (the v2 popup list), if `mission.unreviewdProgressCounter > 0`:
  - adds `swcassets.mc.MissionProgressCounter` (MissionAssets char 5: shape 2 (−15,−12)–(15,16); `fldCounter` at (−9,−9.4), rect (−0.5,−2)–(18.75,19), Arial Black 12, white, centre) at (15, 15) inside the graphic;
  - text = `IntegerValue(counter)`, style sansA03;
  - on click: tween alpha → 0 over 2 s, then `mission.missionViewed()`.

---

## (c) MissionTaskEvent types used by the catalog `<msdos><ste>`

**Listener and parameter rules:** see the UNIQUE section below.

All 52 catalog steps have `stl=""` (none is UNIQUE).

| ste (`MissionTaskEvent.` +) | steps (msid: allowed params) | dispatched by | parameter |
|---|---|---|---|
| `WON_TOWN_RACE` | 151–154, 165, 166 (any) | `TownRacingPageMediator.onResultsClosed` when `yourScore >= opponentScore` | none ("") |
| `WON_TOWN_RACE_AT_LOCATION` | 1:[8], 110:[9], 120:[6], 155:[6], 156:[7], 157:[8] | same, right after WON_TOWN_RACE | `String(view.townLocation.locationID)` |
| `WON_TOWN_RACE_WITH_PERFECT_SHIFTS` | 26:[1,2,3,4] | same, if `raceView.perfectShifts` (non-zero) | `String(raceView.perfectShifts)` (count) |
| `WON_TOWN_RACE_AGAINST_FASTER_OPPONENT` | 28, 163, 167 (any) | same, if `opponentUserCar.hp > yourUserCar.hp` | null |
| `BOUGHT_ITEM_CATEGORY` | 2:[5], 100:[5], 27:[13] | `EditGarageModel.updateBoughtItem(oldId, newId)`, called per `<bi><i oid nid>` in the `SaveEditGarageDataRequest` response | `String(item.category)` (5 = work bay) |
| `BOUGHT_ITEM_ID` | 23:[13], 24:[7] | same method, right after | `String(userItem.itemID)` |
| `DECORATE_GARAGE` | 104 (any) | `EditGarageModel.buyItem`, when the item is placed: once if category != `CAT_ENERGY_FUEL`, plus once unconditionally, so normally **twice** | none |
| `PAINTED_CAR` | 4 (any) | `PaintCarRequest.onResponse` (`paintcar`, es == 1) | null |
| `INSTALLED_CAR_PART_CATEGORY` | 5:[1] | `BuyCarPartRequest.onResponse` (es == 1) | `String(carPart.category)` |
| `INSTALLED_CAR_UPGRADE_TYPE` | 6:[1], 109:[1,2,3,4] | `UpgradeCarRequest.onResponse` (`upgradecar`, es == 1) | `String(upgradeType)` |
| `STARTED_WORKBAY_TASK_ID` | 102:[4] | `WorkerTaskAssignRequest.onResponse` (`workerassign`, es == 1), only if `taskType == TASKTYPE_WORKBAY` | `String(workerTaskID)` |
| `COLLECTED_WORKBAY_TASK_ID` | 7:[4], 19:[2], 124:[4], 150:[2] | `WorkerTaskCollectRequest.onResponse`, if work-bay task and `@me > 0`; also `TaskCollectAllRequest`, per collected task (no type check) | `String(workerTaskID)` |
| `FINISHED_ROAD_TRIP_WITH_CAR_ID` | 9, 122 (any) | `DisplayRoadTripCompleteCommand.execute` (after queueing `RoadTripCompletePopup`) | `String(car.carID)` |
| `GOT_TRIAL_CAR` | 22 (any) | `DefaultTestDriveEarnedCarCommand` / `DefaultTestDriveBoughtCarCommand` (param `carID`); `fcTestDriveEarnedCarCommand` and `TrialCar` close/skip/post on the earned/bought page (no param) | `carID` or "" |
| `LAND_EXPANDED` | 103 (any) | `UpgradeLandRequest.onResponse` (es == 1); also `CheckForAlreadyCompletedMissionsCommand` if `self.landID > 1` | none |
| `TAKE_PICTURE` | 105 (any) | `SendImage.onClose()` (Skip button, or after `postImage`) → `SendImageMediator.onTakePicture` re-dispatches it and closes | none |
| `OPEN_GPS` | 107 (any) | `GPSMainMediator.onRegister` (each time the GPS opens) | none |
| `WENT_TO_LOCATION` | 108:[9] | `GPSMain.dispatchButtonEvent` (unlocked location with an event) → `String(locID)`; `BuyCar.onVisitLabClicked` → "2"; `CarRestorationJunkyardMediator.onRegister` → "17" | location id |
| `OPEN_GLOVEBOX` | 115 (any) | `GloveBoxMainMediator.onRegister` | none |
| `OPEN_GIFTING` | 116 (any) | `GloveBoxMainMediator.onShowGiftingPopup`; JS callback `giftsOpen` (`LoginCompletedCommand.onGiftsOpen`) | none |
| `COMPLETED_CAR_COLLECTION_ID` | 118:[42] | `CarCollectionRewardRequest.notifyFrameworkOfCompletion` → `String(collectionID)`; `CheckForAlreadyCompletedMissionsCommand` → "42" if the user owns cars 7, 28, 85 and 267 | collection id |
| `OPEN_LEADERBOARDS` | 121 (any) | `LeaderboardsPopupMediator.onRegister` | none |
| `BOUGHT_AVATAR_ITEM_CATEGORY` | 20:[8], 21:[7] | **nothing dispatches it in this bundle** (constant only). Not determined. | – |
| `COMPLETED_DAILY_MISSION` | 1000–1003, 2000–2003 (any; ttc 5/10/20/50) | **not a `MissionTaskEvent` constant, and the string appears nowhere in the bundle**. These steps can never progress on the client. Not determined (possibly server-side). | – |

- **When `CheckForAlreadyCompletedMissionsCommand` runs:** on `MissionEvent.CHECK_FOR_OWNED_ITEMS`, which `MissionManager.updateMissions` dispatches at its end.
- **Event bus:** the "Mediator re-dispatch" entries (`EditGaragePanelMediator`, `GPSMainMediator`, `BuyCarMediator`) only forward view events to the global bus, where `MissionStep` listens.

### Listener and UNIQUE logic (`MissionStep.onTaskEvent`)

The step subscribes to the global dispatcher for `stepTaskEvent` (bubble phase; any earlier listener is removed first).

```
allowed = def.stepTaskEventParameter             // <step><id> list
seen    = stepParameters contains "," ? stepParameters.split(",") : []
if allowed && allowed.length > 0 && allowed[0] != "":
    if allowed.indexOf(e.parameter) == -1: return
if def.stepTaskLogic == "UNIQUE":                // MissionStepDefinition.UNIQUE = "UNIQUE" (also SEQUENTIAL = "SEQUENTIAL", unused)
    if stepParameters.length > 0:
        if stepParameters != e.parameter && seen.indexOf(e.parameter) == -1:
            stepParameters += "," + e.parameter; dispatch MISSION_STEP_INCREMENT(this)
    else:
        stepParameters = e.parameter; dispatch MISSION_STEP_INCREMENT(this)
else:
    dispatch MISSION_STEP_INCREMENT(this)        // stepParameters unchanged
```

- **Command (`MissionStepIncrementCommand`):** acts only when `info` is an `IMissionStep` and `userMissionStep.tasksCompleted < def.tasksToComplete`. It then calls `service.request(new MissionStepIncrementRequest(step))`.
- **Request:**
  - `requestVars = [step.stepId, step.userMissionStep.stepParameters]`, sent as action `missionstepincrement` (JSON `{a, p}`).
  - `onFault` is ignored.
  - `onResponse` with `@es == 1`:
    - if `PriusHelper.isPriusMissionStep(stepId)`, log `CustomLogEvent{id:20, info: "<tc>,<stepId>"}`;
    - then `step.incrementTask(int(@tc))`.
- **`incrementTask(tc)`:**
  - `wasBelow = tasksCompleted < ttc`;
  - `tasksCompleted = tc` if tc is non-zero, else `tasksCompleted + 1`;
  - if `wasBelow`, dispatch `MissionEvent.PROGRESS` (the dock "PROGRESS!" bubble, and completion checks in `Mission`).
- **No optimistic local increment:** the count only changes when the response arrives.
- **Duplicate requests:** several events before the response send several requests, each passing the `< ttc` check against the stale count.
- **UNIQUE `stepParameters`:** for UNIQUE steps, `stepParameters` is updated locally **before** the request, so the server receives the full comma list including the new value.

---

## Locale ids used here (bundle `MissionSystem` / `Base`, en_US)

- 19581 Mission Complete
- 10185 Goal Complete!
- 12229 Your Reward:
- 12228 PROGRESS!
- 12227 NEW GOAL!
- 10183 SHARE
- 10101 OK
- 10184 {xp} XP

## Not determined

- The original `MissionCompletedPopup.swf` art, geometry and fonts (only a synthetic library exists).
- Bundle-level font styles for `casualA01` / `sansD01` / `sansA03` are defined in TextStyle; they are not re-derived here.
- Dispatchers for `BOUGHT_AVATAR_ITEM_CATEGORY` and `COMPLETED_DAILY_MISSION`.
