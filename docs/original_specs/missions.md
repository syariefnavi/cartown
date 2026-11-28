# Missions (dock + Mission Status popup): original spec

Package `com.ciegames.cartown.integrations.missionsystem`. Classes:

- Views: `MissionDock`, `MissionIcon`, `GroupedMissionIcon`, `MissionStatusPopup_v2` (the status screen), `MissionStatusPopupMissionIcon`, `MissionStatusPopup` (the "mission complete" popup, legacy v1).
- Mediators: `MissionDockMediator`, `MissionIconMediator`, `MissionStatusPopup_V2Mediator`, `MissionStatusPopupMediator`.
- Model: `MissionManager`, `MissionDataSet`, `MissionDefinition`, `MissionStepDefinition`, `MissionHint`, `UserMission`, `UserMissionStep`, `Mission`, `MissionStep`, `MissionCategory`, `MissionRewardType`.
- Login / commands: `CreateUserMissionsProcess`, `ConfigureMissionsCommand` and the `Mission*Command` / `Mission*Request` classes.

Asset swfs are extracted under `swflib/cdn/static3/missionsystem/*.swf/library.json`. Their symbols are listed in the library `classes` map, not in `exports`.

---

## 1. Data sources

### 1.1 Catalog (`US.xml`), parsed by `MissionDataSet.parseXML(catalog)`

#### `<mdos><mdo …/></mdos>`: mission definitions (`MissionDefinition.Map`)

| XML | Field | Meaning |
|---|---|---|
| `@mid` | missionId | |
| `@mi` | missionIndex (Number) | `missionSequence`, used as a sort key |
| `<mc>` text | category | `standard` / `sponsored` / `location` / `tutorial` / `daily`; anything else becomes STANDARD. `valueOf`: SPONSORED=1, STANDARD=2, LOCATION=3, TUTORIAL=4, DAILY=5 |
| `<pmir><id>` list | previousMissionIdsRequired | all of these must be completed first |
| `<dsami><id>` list | dontShowAfterMissionIds | **Original bug:** these ids are pushed into the *pmir* list, so in practice they also act as prerequisites. The real `dontShowAfter…` list is always empty. |
| `@mlr` / `@mla` | min / max level | |
| `@me` / `@xpe` / `@ce` | money, xp and credits earned | |
| `<rt>` text | rewardType | `item` (default) / `car` / `car_part` |
| `@ri` | rewardId | item id granted when `missioncomplete` returns `riuid` |
| `@ugid` | userGroupId | stored only; not used for filtering in the client |
| `@lid` | locationId | if not 0, the hint is clickable (see §4.5) |
| `@sd` / `@ed` | start / end date (unix seconds) | |
| `<bte>` text | customCompleteButtonEvent | event type dispatched by the custom complete button |
| `@mce` | missionCompleteEvent | event type dispatched after a successful `missioncomplete` |
| `@hrod` | hideRegardlessOfDate (1 = hide) | |
| `@tid` | title | `MissionResourceBundleIndex(tid)`, the locale bundle "Mission" (ids shared with en_US) |
| `@did` | description | locale id; 0 = "" |
| `@cid` | completedMessage | locale id |
| `@bid` | customCompleteButtonText | locale id; 0 = "" |
| `@aid` | assetId | dock / list icon `missions/mission_<aid>.png` |
| `@nid` | npcId | NPC portrait `missions/npc_<nid>.swf`, used only by the v1 complete popup. If `tutorialVersion == 6` and `tutorialInfo == 1`, npc 6 and npc 7 are swapped. |
| `@rid` | rewardAssetId | if > 0, the reward is shown as the swf `missions/reward_<rid>.swf` instead of currency fields |
| `@ra` | | not read by the client |

#### `<msdos><msdo …/></msdos>`: step definitions (`MissionStepDefinition.Map`)

| XML | Field | Meaning |
|---|---|---|
| `@msid` | missionStepId | |
| `<mids><id>` | missionIds | the mission(s) that own this step |
| `@ugid` | userGroupId | |
| `<ste>` text | stepTaskEvent | an event type string, e.g. `MissionTaskEvent.WON_TOWN_RACE`. It equals the AS3 constant value, so the step listens for that event type on the global dispatcher. |
| `<step><id>` list | stepTaskEventParameter | allowed `event.parameter` values; empty = any |
| `@ttc` | tasksToComplete | |
| `@stl` | stepTaskLogic | `MissionStepDefinition.UNIQUE` = each distinct parameter counts only once; otherwise every event counts |
| `@tid` / `@did` | step title / description | locale ids |
| `@aid` | assetId | step icon `missions/step_<aid>.png` |

#### `<mhdos><mhdo mid mhid htid hid><msids><id>…</msids><lids><id>…</lids></mhdo>`: hints (`MissionHint.Map`)

- Fields: `hid` is the locale id of the hint text, `msids` are step ids, `lids` are location ids, `htid` is the hint target (stored only).

### 1.2 Login XML

`ProcessLoginToServerResponseCommand` runs `new CreateUserMissionsProcess(x.umdos.umdo, x.umsdos.umsdo, x.dms.dm)`.

| Tag | Attributes | Meaning |
|---|---|---|
| `<umdos><umdo mid di ds dc/>` | `mid` mission id, `di` dockIndex, `ds` dateStarted (sec), `dc` dateCompleted (sec) | `isAccepted` = ds > 0, `isComplete` = dc > 0 |
| `<umsdos><umsdo msid tc><sp>…</sp></umsdo>` | `msid` step id, `tc` tasksCompleted, `<sp>` stepParameters (comma-separated string) | |
| `<dms><dm id/>` | daily mission ids, in order | **Only `dms[0]` is today's daily mission.** At the next midnight `MissionManager.dailyMissionExpired()` calls `shift()` and re-runs `UPDATE_MISSIONS`, so `dms[1]` becomes today's. |

- After parsing, it loads `missionsystem/MissionAssets.swf?v=6` into the app domain. This provides `MissionNewGoalGraphic`, `MissionProgressGraphic`, `MissionToolTipGraphic`, `swcassets.mc.MissionProgressCounter` and `swcassets.mission.LongTermMissionsIcon`.
- `MissionDataSet.missions` builds one `Mission` per definition. If there is no `umdo`, it creates `UserMission(def, 0, Date(0), null)`. If there is no `umsdo`, it creates `UserMissionStep(stepDef, 0, "")`.

### 1.3 Which missions are active (`MissionManager.updateMissions`)

1. Pick the candidate pool. `checkForTutorialMissions()`: if `self.tutorialVersion == 6` (login attribute `ttv`), the pool is every TUTORIAL + DAILY mission. Otherwise it is every non-tutorial mission.
2. A mission is listed when all of these hold:
   - `startDate <= now` and (`endDate > now` or it was already started);
   - it is not DAILY, or its `missionId == dms[0]`;
   - (level in [mlr, mla], all prerequisites completed, and not disallowed) **or** it is already started;
   - `!hideRegardlessOfDate`, `!isComplete`, and `steps.length > 0`.
   - The level rule has special cases: `userGroupID == 115 && mid == 21` needs level ≥ 4; `114 && mid == 7` needs level ≥ 10; `115 && mid == 7` needs level ≥ 15.
3. Missions that fail these checks but are `readyToCollect && !isComplete` trigger `DISPLAY_MISSION_COMPLETE`.
4. Sort with `MissionManager.missionSort`, defined below. Then set `dockIndex = i + 1` and dispatch `MissionEvent.UPDATE_MISSION_DOCK` with `info = missions`. Any listed mission that is `readyToCollect` triggers `DISPLAY_MISSION_COMPLETE`.

**`missionSort(a, b)`**, in priority order:
1. More recent `lastProgressTime` first. This is the time of the last PROGRESS event this session; otherwise it is 0.
2. Unaccepted before accepted.
3. Unaccepted SPONSORED first.
4. DAILY first.
5. Lower `missionIndex` first.

**With the current local server** (`ttv="6"`, empty `<umdos/>`, `<dms><dm id="126"/><dm id="136"/>`, level 1), the active set is missions **100** ("Expansion"), **101** ("Car Washes") and **126** (daily).

- Mission 126: "Weekday Mission" (title id 31846).
  - Step 153: "Win at any Town Racing location" (id 21346), event `MissionTaskEvent.WON_TOWN_RACE`, ttc 20, icon `missions/step_151.png`.
  - Reward: xpe 100, rid 131017, so the reward shown is `missions/reward_131017.swf`. The list icon is `missions/mission_131017.png`.
- Mission 136 ("Weekend Challenge", id 20342; ce 5, rid 131020, hint id 20705) becomes the daily after midnight.

---

## 2. Mission dock (HUD)

- **Placement.** `CarTownControls` creates `_missionDock = new MissionDock` at **(40, 220)**. It is added only when `tutorialManager.isComplete` (`setupMissions`).
- **`MissionDockMediator` visibility:**
  - Hidden when the tutorial is incomplete. It is shown on `TutorialEvent.TUTORIAL_COMPLETE`.
  - Shown, followed by `showNewAgain()`, on `MainPanels.DEFAULT_MODE` and `UserModelEvent.USER_TOWN_LOADED`.
  - Hidden on `CarEvent.BUY_CAR`, `BUY_PART`, `BUY_DETAIL`, `MainPanels.EDIT_MODE` and `GameShowEvent.HIDE_UI_ELEMENTS`.
  - It tracks `PopupContext.STAGE_BLOCKED_BY_POPUP` / `LEGACY_POPUP_ONSCREEN`, which defer the animations.
- **`updateIcons(missions)`**, called on `MissionEvent.UPDATE_MISSION_DOCK`.
  1. **Tooltip.** Created once: `MissionToolTipGraphic` (MissionAssets char 15; children `tipBackground` at (9.4,1.6) scaled 1.833×1, and `tipText` at (-41.7,-8.3), field bounds 298×21, color #8b3332, size 13.75).
     - `alpha = 0`, `visible = false`, `x = 32`, `tipText` styled `casualA01` size 13.
     - On `MOUSE_MOVE` over the dock, `y` tweens over 0.2 s to the mouse y in local coordinates.
  2. Remove the old icons.
  3. Create one `GroupedMissionIcon`.
  4. Lay out, with running offset `o = 32`:
     - Each **DAILY** mission gets its own `MissionIcon(m)` at `y = o`, then `o += icon.height` (`ICON_SPACING = 0`). The icon is about 66 tall, so the first daily is at y = 32.
     - Every **other** mission goes into the grouped icon.
     - Any mission not yet accepted, and not yet "shown" this session (tracked by mission id in `_missionIconsShown`), calls `showNew()` on its icon.
  5. If the grouped icon has any missions, it goes at `y = o` (98 when there is one daily).
- **Tooltip text on roll-over:**
  - Grouped icon: `MissionSystemLocale.Tooltip_ShowMissions` (19522) "Show all missions".
  - Otherwise: `mission.title`.
  - Style `casualA01` size 13. Then `tipBackground.width = textWidth + 15` and `tipBackground.height = textHeight + 15`.
  - Fade in: `autoAlpha` 1 over 0.5 s. Roll-out: `autoAlpha` 0 over 0.15 s.

### `MissionIcon(mission)`

- **Hit area.** `_graphic` is a Sprite with an invisible fill `drawRect(-33,-33,66,66)`, masked by an identical opaque rect. It loads `getStaticCacheURL(mission.iconAssetURL)` = `/cdn/static3/missions/mission_<aid>.png`.
  - When it loads, it is smoothed and placed at `(-w/2 + 3, -h/2 + 3)` at child index 0.
- **Button.** `_gameButton = new GameButton(_graphic, 1, 1.12)`: scale 1, roll-over 1.12, tween 0.1 s.
- **"PROGRESS!" bubble.** `_progressGraphic = MissionProgressGraphic` (char 21, 105.3×44.2), with `fldLabel` at (15.8,-8.55), white, size 13.
  - Text: `MissionSystemLocale.Progress_Label` (12228) "PROGRESS!", style `sansD01`, valign middle.
  - Placed at x = 68, y = -5, `alpha = 0`, invisible.
- **"NEW GOAL!" bubble.** `_newGoalGraphic = MissionNewGoalGraphic` (char 23), same geometry.
  - Text: `NewGoal_Label` (12227) "NEW GOAL!", style `sansD01`.
- **Z-order:** button, then progress, then new-goal.
- **`bounce(g)`**, a TimelineLite. It starts with `g.x = 68`. Steps (relative x tweens, with timeline offsets):
  1. `-30`, 0.8 s, Cubic.easeIn, autoAlpha 1, offset −0.3
  2. `+20`, 0.6 s, easeOut
  3. `-20`, 0.6 s, easeIn, offset −0.3
  4. `+10`, 0.4 s, easeOut
  5. `-10`, 0.4 s, easeIn, offset −0.2
  6. `+3`, 0.2 s
  7. `-3`, 0.2 s, offset −0.1
  8. autoAlpha 0 over 1.5 s with delay 3
- **Animation triggers:**
  - `showNew()` uses the new-goal bubble. `showProgress()` uses the progress bubble and fires on the mission's `MissionEvent.PROGRESS`.
  - If a popup is on screen, the animation is deferred until the popup context is unset. If the other bubble is already playing, this one is chained after it.
- **Click (`onClick`):**
  1. If the mission is not accepted, dispatch `MissionEvent.MISSION_STARTED(mission)`. This runs `MissionStartCommand`, which sends the `missionstart` RPC.
  2. Dispatch `MissionEvent.DISPLAY_MISSION_STATUS` with `info = mission`.
  3. Reset the replay flags.
- **`GroupedMissionIcon`:**
  - `_graphic` = `swcassets.mission.LongTermMissionsIcon` (MissionAssets char 9, bounds (-28,-34)–(42,36), 70×70), with no png loaded.
  - Click dispatches only `DISPLAY_MISSION_STATUS` with `info` = the first mission after `missionSort`. It never sends a start RPC.
- `MissionIconMediator` re-dispatches `DISPLAY_MISSION_STATUS` and `MISSION_STARTED` globally, and gives the view the dispatcher used for context tracking.

---

## 3. Opening the status popup

`MissionEvent.DISPLAY_MISSION_STATUS` is handled by `DisplayMissionStatusPopupCommand`:

- It acts only if `info` is null or an `IMission`, and no `MissionStatusPopup_v2` / `MissionStatusPopup` is already queued.
- It creates `new MissionStatusPopup_v2(missionManager, info ? info.missionDefinition.missionId : -1)`, pushes `PopupContext.BUY_CAR_SCREEN_ACTIVE` onto `blockedContexts`, and dispatches `IPopupEvent.ADD_POPUP_TO_QUEUE`.
- `MissionStatusPopup_V2Mediator.onRegister()`:
  - listens for `UPDATE_MISSION_DOCK` (calls `refreshMissions()`) and `DISPLAY_MISSION_COMPLETE` (calls `view.close()`);
  - re-dispatches `MISSION_COMPLETE`, `MISSION_DEMONSTRATE_HINT` and `CustomLogEvent.LOG`;
  - sets the dispatcher and serverTime, then calls `view.load()`.

---

## 4. `MissionStatusPopup_v2` (extends `ExternallyLoadedPopupBase`)

`load()` calls `startLoadingAsset(getStaticCacheURL("missionsystem/MissionStatusPopup_v2.swf"))`. When that finishes, `handleLoadedAsset` runs.

### 4.1 Content symbol: `swcassets.mc.MissionStatusPopupContentV2` (popup swf char 24, 648×528)

Children are listed by depth. Text-field rects are absolute in content coordinates.

| Depth | Name | Char | Position / rect | Text format in swf | Set by code |
|---|---|---|---|---|---|
| 1 | `bg` | 1 (shape) | (0,0), 648×528 | | |
| 2–4, 8 | (unnamed decoration) | 2, 3, 4, 8 | (0,0) | | |
| 5 | `fldPopupTitle` | 5 | rect (20,3)–(580,41) | left, #24476b, 24 | `MissionSystemLocale.MissionStatusPopup_Title` (19424) "Missions", `casualA01` |
| 6 | `fldDailyMissionTitle` | 6 | (14,54)–(198,76) | center, #24476b, 15 | `DailyMission_Title` (19423) "Daily Mission", `casualA01` |
| 7 | `fldDailyMissionCompleted` | 7 | (14,98)–(198,142) | center, #4a6178, 13, multiline | `DailyMission_Completed` (19573) "Completed", `casualA01`, `mouseEnabled = false`. Visible only when there is no daily mission in the list. |
| 9 | `dailyMissionIconContainer` | 9 | (106,114) | | holds the daily `MissionStatusPopupMissionIcon` |
| 14 | `fldTitle` | 16 | (222,50)–(632,76) | left, #24476b, 20 | the selected mission's `title`, `casualA01` |
| 18 | `fldReward` | 20 | (220,388)–(636,414) | center, #24476b, 18 | `StatusPopup_YourReward` (12229) "Your Reward:", `casualA01` |
| 60 | `missionScrollMask` | 10 | rect (14,180), 184×300 | | **timeline mask** (clipDepth 62) over depth 61 |
| 61 | `missionButtonsContainer` | 11 | (106,217) | | holds `missionIconsContainer` (the scrolling list) |
| 70 | `scrollUpButton` | 14 | (106,168), 26×16 | | wrapped in a `GameButton`, see §4.4 |
| 71 | `scrollDownButton` | 15 | (106,492), 26×16 | | wrapped in a `GameButton` |
| 80 | `stepBackground` | 17 | (220,78), native 417.5×151.5 | | height recalculated |
| 81 | `stepsContainer` | 18 | (230,88) | | |
| 82 | `hintContainer` | 19 | (220,250), y recalculated | | |
| 84 | `rewardContainer` | 21 | (428,436) | | |
| 85 | `avatarContainer` | 22 | (592,380) | | cleared only; **v2 does not use it** |
| 86 | `buttonContainer` | 23 | (428,486) | | |

- The swf text formats use Arial. Code then applies the TextStyle (font face via `LanguageManager.setTextFieldText`). Assume the swf size and colour are kept unless code passes a size.
- **Scroll buttons.** Each `scrollUp/DownButton` MovieClip is wrapped: `new GameButton(mc)` is placed at the mc's old x/y, the mc is reset to (0,0), and the wrapper is re-inserted at the original child index of `scrollUpButton`.

### 4.2 Frame and decorators

```
s = PopupHelper.getBoundsForInnerDisplayObject(this, content.bg, new Rectangle(20, 40, 20, 20))
     // rect.x += popupBounds.x (in bg space); rect.y += popupBounds.y;
     // rect.width -= popupBounds.right - bg.right; rect.height -= popupBounds.bottom - bg.bottom
     // content is (0,0,648,528) == bg, so s = (20, 40, 20, 20)
PopupDefaultDecorator.decorate(this)                               // 0.7 black cover, centred, drop shadow (12,45,0,.25,0,0)
PopupSimpleFrameDecorator.decorate(this, s.y=40, s.width=20, s.height=20, s.x=20)
PopupCloseButtonDecorator.decorate(this, this.onClose)              // offsets 10,10
```

**`PopupSimpleFrameDecorator(view, top = -50, right = 20, bottom = 45, left = 20)`**. These are the constructor defaults. The call here passes 40 / 20 / 20 / 20.

- Frame: `UIBgFrame` (CarTownMain char 276) with `width = display.width + left + right` and `height = display.height + top + bottom`. Here that is **688 × 588**.
- If `top < 0`, `frame.y = -top`. If `left < 0`, `frame.x = -left`.
- Content: `display.x = -bounds.x + max(left, 0)` = **20**, and `display.y = -bounds.y + max(top, 0)` = **40**.
- Z-order: frame, then content.
- Close button: top-right corner at (frame.right − 10, frame.top + 10). Clicking it calls `onClose` (callback), then dispatches `PopupCloseButtonEvent`, then calls `view.close`.

### 4.3 Mission list (`refreshMissionsList`)

- `missions = missionManager.getMissions().concat()`, sorted with `missionSort`.
- For each mission, create `MissionStatusPopupMissionIcon(m, iconClicked)`:
  - **DAILY:** added to `dailyMissionIconContainer` at (0,0). `fldDailyMissionCompleted` is hidden and `dailyMissionIcon` is remembered.
  - **Others:** `icon.y = missionIconsContainer.height + 0`, then added. They stack with no gap, about 66 px apart; the first icon is centred at y = 0.
  - Impression logging: missions 6, 18, 19, 21–28 and 31–35 send `CustomLogEvent` id 19 with info = missionId.
- **Initial selection.** If `currentMissionID < 0` or not found, use the daily mission's id; otherwise the first icon's id; otherwise −1. If the result is < 0, the popup closes.
- **`MissionStatusPopupMissionIcon`** extends `MissionIcon` (same 66×66 graphic, icon png, GameButton 1/1.12).
  - If `mission.unreviewdProgressCounter > 0`, it adds `swcassets.mc.MissionProgressCounter` (MissionAssets char 5, 30×28; `fldCounter` center, white, 12) at (15,15) inside `_graphic`.
    - `fldCounter` = `IntegerValue(counter)`, style `sansA03`; mouse disabled.
  - Click calls `simulateClick()`:
    - if not accepted, dispatch `MISSION_STARTED`, which sends the `missionstart` RPC;
    - fade the counter to alpha 0 over 2 s;
    - `mission.missionViewed()` resets the counter.
    - Then it calls `iconClicked`, which runs `displayMission(id)`.
- **`highlightSelectedMission(scroll)`:**
  - The selected icon gets `filters = [GlowFilter(0xFFFF66, 1, 7, 7, 30, 2)]`, and `simulateClick()` runs on it. The other icons get no filter.
  - On first display it calls `scrollTo(-icon.y)`.
- **Scrolling:**
  - `scrollUp`: target = `container.y + 300`. `scrollDown`: target = `container.y − 300`. 300 is the mask height.
  - `scrollTo(y)`:
    - If `container.height < 300`, hide both buttons and return.
    - Clamp y to `[-(container.height − 300), 0]`.
    - Hide the down button at the bottom limit and the up button at 0; show them otherwise.
    - Tween `TweenLite.to(container, 0.5, {y})`.

### 4.4 Main panel (`displayMission(id)`)

- If `id < 0`, close.
- `clearMainScreen()` stops the daily timer and empties `hintContainer`, `stepsContainer`, `avatarContainer`, `rewardContainer` and `buttonContainer`. Then it highlights the selected mission.
- `fldTitle` = `mission.title` (`casualA01`).

**Steps.** For each `step` in `mission.steps`, in catalog order:

```
g = (step.tasksCompleted >= step.tasksTotal) ? new TaskStepCompleteGraphic : new TaskStepPendingGraphic
g.titleText       = step.title        (casualA01)   // swf: rect (88,6)-(318,30), left, #24476b, 16
g.descriptionText = step.description  (sansD01)     // swf: (88,30)-(338,68), left, #4a6178, 12, multiline
if pending: g.tasksText = completed + "/" + total (casualA01)   // swf: (330,22)-(388,50), right, #24476b, 18
icon = step.iconAsset   // Sprite holder; loads /cdn/static3/missions/step_<aid>.png, centred on (0,0)
icon.x = 42; icon.y = 36
g.y = stepsContainer.height + (stepsContainer.height > 1 ? 12 : 0)
stepsContainer.addChild(g); g.addChild(icon)
```

- `TaskStepCompleteGraphic` is popup swf char 31 and `TaskStepPendingGraphic` is char 37. Both are 397.5×73.5.

**Daily expiration row.** Shown if the mission is DAILY and not `readyToCollect`.

- Symbol: `swcassets.missionstatuspopup.DailyMissionExpiration` (char 59, 397.5×45.5), placed at `y = stepsContainer.height + 12` inside `stepsContainer`.
- `fldTitle` (rect (12,11)–(192,33), left, #6b4a12, 14) = `DailyMission_Expiration` (19460) "This Daily Mission Expires in:", style `sansD01`.
- `fldTimer` (rect (192,10)–(384,34), right, #6b4a12, 17) = `BaseLocale.Timer` (16746 "{time:timer}") of `TimeDifferenceValue(nextMidnight − serverNow)`, style `sansD01`.
  - It is refreshed every 1000 ms by a Timer.
  - `nextMidnight = CarTownDateUtil.getMidnight(serverNow) + MSECS_DAY`.

**Step background.** `stepBackground.height = max(min(stepsContainer.height + 80, 330), 150)`.

**Hint.**

- Create `MissionStatusHintField` (char 43, 397.5×57.5). Children: `hintIcon` at (30,28) (19.6×18.8), and `hintText` with rect (62,6)–(388,50), left, #6b4a12, 13, multiline.
- `hintText` = `mission.hint` (`casualA01`).
- `mission.hint` is chosen at random from the first non-empty of these groups, using the first unfinished step and the current location (set by `MissionEvent.LOCATION_CHANGED` from the GPS):
  1. location matches and step matches;
  2. location matches and the hint has no steps;
  3. step matches;
  4. location matches;
  5. the hint has no locations and no steps;
  6. the hint has no steps.
- Placement: `hintContainer.y = stepBackground.y + stepBackground.height + 8`.
- Visible only if the hint is non-empty **and** `steps.length < 3`.
- If `missionDefinition.locationId != 0`:
  - Add a transparent hit rect of `hint.width × (hintText.textHeight + 10)` with `buttonMode`.
  - Hover: scale 1.05 over 0.1 s. Roll-out: scale 1 over 0.2 s.
  - 500 ms later the hint icon bounces: scale 0.1 → 1 over 1 s with Elastic.easeOut.
  - Click: close the popup, stop the timer, and dispatch `MISSION_DEMONSTRATE_HINT({mission, share: true})`.
  - `MissionDemonstrateHintCommand` then dispatches `MainPanels.DEFAULT_MODE` and runs `MissionDemonstrateHintTutorial`:
    - a pointer arrow at stage (39,490) points to the GPS button, which is the only clickable object;
    - after the GPS opens, `scrollToTownLocationAndGetButton(locationId)` runs;
    - the arrow moves to that button and waits for a click.

**Reward.**

- `fldReward` = "Your Reward:".
- **If `rewardAssetId > 0`:**
  - Load `/cdn/static3/missions/reward_<rid>.swf` into `rewardContainer`.
  - `rewardContainer.y = fldReward.y + fldReward.height − 12`. x stays at 428.
  - `filters = [DropShadowFilter(2, 45, 0, 0.5, 3, 3, 1, 2)]`.
- **Otherwise** (no filter), add the currency fields in this order:
  - **Credits** (`ce > 0`): `CreditRewardFieldGraphic` (char 48, 142×33; `amountText` rect (38,20)–(142,52), 22) = `CurrencyValue(ce)`, `casualA01`, at y = −6.
  - **Money** (`me > 0`): `MoneyRewardFieldGraphic` (char 53, 155×34.4; `amountText` (51,20)–(155,52)) = `CurrencyValue(me)`, at `x = rewardContainer.width + 12`.
    - If the mission is not `readyToCollect`, the **whole container** is tweened to saturation 0 (greyed out). This happens only on this branch.
  - **XP** (`xpe > 0`): `XpRewardFieldGraphic` (char 55, 138.75×32; `amountText` (34,20)–(138,52)) = `BaseLocale.ExperiencePoints` (10184 "{xp} XP"), `sansD01`, at `x = rewardContainer.width + 12`.
  - Then `rewardContainer.x = stepBackground.x + stepBackground.width × 0.5 − rewardContainer.width × 0.5`, and `rewardContainer.y = fldReward.y + fldReward.textHeight − 16`.

**Buttons.** These are `NascarButton`s added to `buttonContainer` at (428,486). Each is drawn centred on its own origin.

- **If `readyToCollect`** (every step has `tasksCompleted >= tasksTotal`):
  - Remove the hint.
  - If not `isComplete`, add a **Share** button: `NascarButton(BaseLocale.Button_Share (10183) "SHARE", BUTTON_BLUE)` → `onShare`.
  - Main button:
    - If `customCompleteButtonText` is non-empty: `NascarButton(customText, BUTTON_GREEN)` → `onCustomButtonClick`.
    - Otherwise: `NascarButton(BaseLocale.Button_OK (10101) "OK", BUTTON_GREEN)` → `onComplete`.
  - When both buttons exist: Share at `x = −share.width/2 − 15`, main at `x = share.width/2 + 15`.
- **Otherwise:** a single green "OK" button → `onClose`.

**`NascarButton(text, color)`**, drawn in code:

- Label: `casualA01` size 22, white, kerning, autoSize LEFT. Width `w = max(label.width × 1.25, 80)`; height 48.
- Body: a rounded rect (corner 57.6×48) in the button colour, with a 2 px stroke in the same colour × 0.6.
- Inner gloss: alpha 0.15 black, with an erased white highlight offset (4,−4).
- Shadow plate: `DropShadowFilter(6, 60, 0, 0.6, 10, 10, 1.4, 1, inner = false, knockout = false, hideObject = true)`.
- Roll-over: scale 1.2 over 0.1 s, plus rollover sound. Click plays click sound 1.
- Colours: `BUTTON_GREEN` = 0x638047, `BUTTON_BLUE` = 0x35648C.

### 4.5 Handlers

Every handler closes the popup and stops the daily timer.

- **`onClose`:** close. If the current mission is `readyToCollect`, dispatch `MISSION_COMPLETE({mission, share: false})`.
- **`onComplete`:** `MISSION_COMPLETE({mission, share: false})`.
- **`onShare`:** `MISSION_COMPLETE({mission, share: true})`.
- **`onCustomButtonClick`:** `MISSION_COMPLETE({mission, share: false})`, then dispatch `new Event(missionDefinition.customCompleteButtonEvent)` on the global dispatcher.
- **`onClickHint`:** see §4.4.
- While open, `UPDATE_MISSION_DOCK` calls `refreshMissions()`, which rebuilds the list and the panel. `DISPLAY_MISSION_COMPLETE` closes the popup.

---

## 5. Mission complete popup (`MissionStatusPopup`, v1)

- **Trigger.** `MissionEvent.DISPLAY_MISSION_COMPLETE(mission)` runs `DisplayMissionCompletePopupCommand`, which queues `new MissionStatusPopup(mission)` unless one is already queued. `Mission.onProgress` dispatches that event when every step is done.
- **Asset.** It loads `missionsystem/MissionCompletedPopup.swf`, then `draw()` runs.
- **Symbols** (in that swf, not traced to char ids): `MissionCompletedBackgroundGraphic`, `MissionCompletedPopupTitleField`, `MissionCompletedPopupTitle`, `MissionCompletedWhiteBackgroundGraphic`, `MissionCompletedTalkBubbleGraphic`, `MissionCompletedHintField`, `MissionCompletedTaskStep{Complete,Pending}Graphic`, `MissionCompleted{Credit,Money,Xp}RewardFieldGraphic`, `MissionCompletedYourRewardTextGraphic`.
- **Layout formulas** (from the code):
  - Steps: `y = (h + 12) × i`.
  - Title: `title.x = (bg.width − title.width)/2`.
  - Background: `bg.height = max(450, steps.height + 50)`, `bg.y = title.height − 30`.
  - White steps panel: `height = max(steps.height + 40, 200)`, x = 170, y = title.height.
  - `missionTitle` centred on the white panel's top edge.
  - Steps holder: `x = panel.x + (panel.w − steps.w)/1.8`, vertically centred in the panel.
  - **NPC portrait** `missions/npc_<nid>.swf`, inside a 300×300 hit box (220 tall for Prius NPCs): `x = −42`, `y = bg.y + bg.h − portrait.h × 0.97`.
  - Talk bubble: x = 50, `y = portrait.y + portrait.h × 0.14`, text = `mission.description`.
  - Hint: x = 225, `y = panel.y + panel.h + 15`.
  - Title text: `MissionSystemLocale.MissionCompletePopup_Title` (id not resolved here).
- **When `readyToCollect`:**
  - The hint is removed.
  - The bubble text becomes `completedMessage`, or `MissionSystemLocale.GoalComplete` if that is empty. Style `casualA01`, size 36, colour 9880939 (0x96C46B).
  - Frame: `PopupSimpleFrameDecorator(bounds of bg + Rect(20,40,20,20))`.
  - Close button: `PopupCloseButtonDecorator(callback → MISSION_COMPLETE share = false)`.
  - Buttons:
    - `PopupNascarButtonDecorator(onShare, "SHARE", BUTTON_BLUE)`, only if not complete;
    - then `PopupNascarButtonDecorator(onComplete / onCustomButtonClick, "OK" / customText, BUTTON_GREEN)`.
- **When not ready:** frame, close button, and one green "OK" button that closes.

**`PopupNascarButtonDecorator(view, callback, text, color)`** has no default arguments. It builds the same 48 px pill as `NascarButton`.

- It keeps a shared `popupButtons` list with `_spacing = 25`.
- `doLayout` lays the buttons out horizontally, centred on the frame's bottom edge:
  - `totalW = Σ widths + 25 × (n − 1)`; the first button's left edge is at `frame.left + (frame.width − totalW)/2`.
  - y = `frame.bottom − 15` in global coordinates.
  - Each button is left-centre aligned to that point; the next starts at `previous + width + 25`.

---

## 6. Progress tracking and RPCs

- **Step progress.** `MissionStep` listens on the global dispatcher for its `stepTaskEvent` type. On an event:
  - If the step has allowed parameters and `event.parameter` is not one of them, ignore it.
  - With `stl == UNIQUE`, a parameter already recorded in `stepParameters` (comma-separated) is ignored; a new one is appended.
  - Otherwise dispatch `MISSION_STEP_INCREMENT(step)`.
- **Event examples:**
  - GPS: `MissionTaskEvent.OPEN_GPS`, `WENT_TO_LOCATION(locId)`.
  - Races: `WON_TOWN_RACE`, `WON_TOWN_RACE_AT_LOCATION(locId)`.
  - Work bays: `STARTED_WORKBAY_TASK_ID(taskId)`, `COLLECTED_WORKBAY_TASK_ID`.
  - Other: `BOUGHT_ITEM_CATEGORY(ic)`, `PAINTED_CAR`, …

| Command (event) | Request class | Action `a` | Params `p` (order) | Response handling |
|---|---|---|---|---|
| `MissionStartCommand` (`MISSION_STARTED`) | `MissionStartRequest` | **`missionstart`** | `[missionId]` | `@es == 1` → `acceptMission()` (dateStarted = now) |
| `MissionStepIncrementCommand` (`MISSION_STEP_INCREMENT`), only if `tasksCompleted < ttc` | `MissionStepIncrementRequest` | **`missionstepincrement`** | `[stepId, stepParameters]` | `@es == 1` → `incrementTask(int(@tc))`: tc sets the count if non-zero, otherwise count + 1. If it was below ttc before, it dispatches PROGRESS → dock "PROGRESS!" bounce and `lastProgressTime` / unreviewed counter. When all steps are complete → `DISPLAY_MISSION_COMPLETE`. Prius steps also log id 20. |
| `MissionCompleteCommand` (`MISSION_COMPLETE`), only if not `isComplete` | `MissionCompleteRequest` | **`missioncomplete`** | `[missionId]` | `@es == 1` → `completeMission(@t)` (dateCompleted = t × 1000), which fires MISSION_ACCOMPLISHED → `updateMissions()`. Then `self.money += me`, `credits += ce`, `xp += xpe`. If `@riuid` is non-zero, push `UserItem(rewardId, 1, 1, 0)` with `userItemID = riuid`. Dispatch `Event(mce)` if set. If share, dispatch `PUBLISH_MISSION_COMPLETE_WALL_POST`. Otherwise show an error popup `CouldNotComplete` (10182). |
| `MissionUpdateDockIndexCommand` (`MISSION_DOCK_INDEX_UPDATED`) | `MissionUpdateDockIndexRequest` | **`updatedockindex`** | `[missionId, dockIndex]` | ignored. No view in this bundle dispatches that event. |

All requests use the JSON body `{a, p}` sent to `/api/game/call`, with responses as XML `<x es="1" …/>`.

### Compared with `cartown_local_server.js`

None of these four actions has a case. They fall through to `default`, which returns `<x es="1"/>`:

- `missionstart` works.
- `missionstepincrement`: `tc` is missing, so the client increments by 1 locally. This works.
- `missioncomplete`: `@t` is missing, so `dateCompleted = Date(0)` and `isComplete` stays **false**. The mission is never marked complete, it is offered again after `updateMissions()`, and the rewards are added on the client every time. The server should return `t = <now seconds>` (plus `riuid` if `ri > 0`) and persist an `<umdo mid ds dc>` row.
- The login sends `<umdos/>` (nothing started or completed) and `<umsdos><umsdo msid="102" tc="1"><sp/></umsdo></umsdos>`. Step 102 ("Start 2 car washes") belongs to mission 101.

---

## 7. Asset URLs (all via `getStaticCacheURL`, which gives `/cdn/static3/...`)

- `missionsystem/MissionAssets.swf?v=6` (loaded at login)
- `missionsystem/MissionStatusPopup_v2.swf`
- `missionsystem/MissionCompletedPopup.swf`
- `missions/mission_<aid>.png`: dock and list icons, 66×66 mask
- `missions/step_<stepAid>.png`: step icons
- `missions/reward_<rid>.swf`: reward art when `rid > 0`
- `missions/npc_<nid>.swf`: NPC portrait in the complete popup only. It is a **.swf**, not a png.

---

## 8. Not determined

- `MissionCompletedPopup.swf` child positions, char ids and `MissionCompletePopup_Title` / `GoalComplete` locale ids. That swf's library was not inspected in detail.
- `CarTownDateUtil.getMidnight` time zone. It is presumably the server-time day boundary; not verified.
- `ExternallyLoadedPopupBase` loading UI (spinner, sizing before the asset arrives).
- Whether `LanguageManager.setTextFieldText` keeps the swf font size and colour. The assumption is yes when no size is passed.
- Exact `MissionIcon.height` in the dock. About 66 from the hit rect; the bubbles at x = 68 do not affect the height.
- `UPDATE_MISSIONS` is dispatched from `GameBaseMediator`. The initial trigger timing (after login) was not traced.
