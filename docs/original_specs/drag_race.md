# Friendly Racing (drag race): original behaviour spec

Source: decoded AS3 class dumps (`scratchpad/cls/*.js`), lazy static initialisers pulled from `car_town_engine_bundle.js`, `catalog/US.xml`, `cartown_login_seed.xml`, the `en_US` locale and `CarTownMain.swf/library.json`. Anything not found in code or data is marked **not determined**.

Stage: `GameBase.STAGE_WIDTH=760`, `STAGE_HEIGHT=700`, SWF frameRate `30`. All per-frame motion below is per ENTER_FRAME at 30 fps.

Classes involved (all `com.ciegames.cartown.views.racing.*` unless noted): `RaceManager`(+Mediator), `RaceAFriend`(+Mediator), `FriendRaceScroller`, `FriendRaceSprite`, `IncomingChallenge`, `RaceLimit`, `RaceDeclinedAlert`, `CarPicker`, `NoCarAlert`, `RacingPage` → `RaceAFriendPage`(+Mediator), `RaceView`, `RaceViewFactory`, `Track`, `ScrollingTiles`, `ScrollTile`, `RaceTrackWalls`, `ShiftControl` → `AbstractShiftControl`, `ShiftGauge`, `Lights`, `NosControl`, `RaceRules` → `AbstractRaceRules`, `RaceCarDisplay`, `PanelRace`, `MyResults`, `RaceResults`, `RaceChallengerInfo`, `NPCRacer`, `Race`, `Neighbor`, `RaceStats`; requests `Race*Request`; fuel `EnergyFuelHelper`, `EnergyFuelMediator`, `EnergyFuelHUDGauge`, `EnergyFuelDisplayMediator`.

---

## 1. Entry points and opponent selection

### 1.1 Ways in
All three dispatch the same flow into `RaceManager.showRaceAFriendPopup()`:

| Entry | Code | Event |
|---|---|---|
| Car task "Friendly Racing" (car options task list) | `GameBase`: if `task.id == WorkerTask.TASKID_RACE` (1000), it calls `raceMgr.setLastCarClicked(selectedFloorObj)` and then `raceMgr.showRaceAFriendPopup()`. This **pre-selects the clicked car**, so the car picker is skipped. | none |
| GPS location "Friendly Racing" | `LocationDelegateCasualRacing.getVisitLocationEvent` returns `RacingEvent.OPEN_RACE_POPUP` (or access-denied if locked). Name `GPSIcon_FriendlyRacing_Title` = "Friendly Racing"; description `GPSIcon_FriendlyRacing_Subtitle` = "Free!"; new-items badge `NumericIndicatorGreenCircle` at (-4,-57), visible when `user.newCasualRaces>0`. | `OPEN_RACE_POPUP` → `RaceManagerMediator.showRaceAFriendPopup(e)`. A non-null event clears `_selectedUserCar`. |
| HUD location indicator `LocIndicatorRaces` | `GameButton(LocIndicatorRaceGfx)` named "RaceButton", y=3; counter `NumericIndicatorGreenCircle` at (-2,-24), scale .8. | `OPEN_RACE_POPUP` |

The task sprite (`FriendRaceTaskSprite`, used for `TASKID_RACE` and `TASKID_GAG`) shows `Task_Challenge` = "Challenge", `Task_ChallengeXP(gains)` = "XP: {xp}" and `CurrencyValue(task.earns)`. Cost fields are hidden and `freeField` is shown. `WorkerTask.newRaceWorkerTask()` sets these hard-coded values: name `WorkerTask_FriendlyRacing` ("FRIENDLY RACING"), `moneyEarned=500`, `xpEarned=5`, `minutesToComplete=0`, `price=0`, button `Button_Go`, colour GREEN, `sortOrder=RACE_SORT_ORDER(1000)`. In tutorial version 6 (not complete), only the race task is listed.

`showRaceAFriendPopup`: if not `_expectingResults`, it calls `refreshRaces()`. That sends RPC `racerefresh`, and on `RACES_REFRESHED` the mediator builds lists and calls `handleRefreshedRaces(neighbors, races, friendsNotPlaying)`, which then runs `doCheckAndShowRaceAFriend()`.

`RaceManager` also auto-refreshes on a timer: `REFRESH_DELAY=0.05` min, so `Timer(3000ms, repeat)`. `RaceRefreshCommand` aborts (`REFRESH_RACES_ABORTED`) while `RaceAFriendModel.isRacing` or `proRacingModel.raceRunning` is true. Timer-triggered refreshes do not re-open the popup (`_updateDisplay = (e==null)`).

List inputs (`RaceManagerMediator.handleRefreshedRaces`):
- neighbors = `self.neighbors[].neighborData`, excluding the NPC unless `npcRacer.racesLeft>0`.
- friendsNotPlaying = `self.friends` with `!isAppUser`. These are used only for random pictures on invite tiles.

### 1.2 Declined-race alert (shown before the list)
`isThereDeclinedRace()`: for the first neighbor with `race.isDeclined`, it shows a `RaceDeclinedAlert(neighbor)` popup (w 430, h 400, cover, animate, close button) instead of the list. Closing it dispatches `RacingEvent.REQUEST_RESULTS`, which sends RPC `racegetresult`.

### 1.3 Race-a-friend popup (`RaceAFriend`)
Popup: `TYPE_REGULAR_POPUP`, w 724, h 379, yPos 0, showCover, animate, close button (hidden in tutorial v6 while `userSaveStates.t6ar!="1"` and tutorial not complete), frameColor "none". The view itself is at x=10.

| Child | Symbol / class | Position / props |
|---|---|---|
| `_top` container | Sprite | y 0 |
| masthead | `swcassets.ui.CarOptionsMasthead` (char 103) | (40,23) in `_top` |
| logo | `swcassets.ui.UiRaceAFriendLogo` (char 899; child `fld` at (-4.9,84.5)) | text `WorkerTask_FriendlyRacing` style sansD04; x=(masthead.w-logo.w)*.5+40, y=-20 |
| practice button | `TextButton(Button_Practice "Practice", YELLOW, 72, 48)` name `textButtonPractice` | (25,51); MOUSE_DOWN dispatches `PRACTICE_ONLY_SELECTED` |
| friend scroller | `FriendRaceScroller` | (24,110) |
| "No fuel needed!" burst | `swcassets.general.NoFuelNeededStarText` (char 894, child `fldText`) | text `Burst_NoFuelNeeded`; x=scroller.x+scroller.w-burst.w-10, y=scroller.y-burst.h/2+10 |
| search box | `SearchBox` | x=(masthead.w-box.w)*.5+40, y=105. CHANGE filters names by prefix (lower-case `firstName`). Disabled while tutorial is incomplete (`RaceAFriendMediator`). |
| spacer | 1x1 rect alpha 0 | y=-32 |

`FriendRaceScroller` extends `Scroller(content=null, itemsPerPage=6, itemGap=7, chromeH=230, chromeY=10, chromeVisible=true, leftArrowOffset=-28, rightArrowOffset=20, chromeW=660)`. Paging uses `ScrollerPaging(684)`.
- Sort: `sortOn(["raceStatus","userXP","firstName"], [NUMERIC, NUMERIC, CASEINSENSITIVE])`. `Neighbor.raceStatus` values: 0 = results ready (`id==race.userID2 && hasUser2Raced`), 1 = incoming (`id==race.userID1`), 2 = pending (`id==userID2 && !hasUser2Raced && !isDeclined`), 3 = otherwise/no race.
- Neighbors with `user==null` get a blank `UserModel`. `xpRank = index+1`.
- "Axel"/"Rusty" sprites are included **only** when they have a race where they are `userID1` (an incoming challenge).
- An invite tile (`swcassets.ui.InviteFriend`, char 854: `fld`, `imagePanel`, `go_btn`) is inserted before every 5th friend, and the list is padded with invite tiles to at least 6 items. Invite tile: y=52, imagePanel.y=-10, hover tweens imagePanel to y -20 (.2s) and `go_btn.gotoAndStop(2)`. Picture is a random non-player friend's `picSquare`, else `PicSquareNPC`. Click dispatches `UserEvent.INVITE_FRIEND`. Text: `InviteFriends_CallToAction` and `Button_Go`.
- Pictures load lazily for the visible page.

`FriendRaceSprite` (gfx `UIFriendRaceSpriteGfx`, char 2401; sprite y=40):

| gfx child | pos |
|---|---|
| bgTan | (0,25.05) |
| bgGreen | (0,25.1) |
| bgYellow | (0,25.1) |
| raceFlags | (10.65,90.05) |
| incomingField | (-34.1,-22.55) "Incoming!" |
| pendingField | (-32.5,93.0) then y-=2 "PENDING" |
| friendPicture | (20.7,5.0); `UserIconImage(loader,53,53)` |
| nameField | (8.25,57.05) |

The four buttons are all `TextButton(...,62.5,35[,14])`, with x=(gfx.w-btn.w)/2 and y=bgTan.y+bgTan.h-btn.h/2.

| Status | Visible | Click |
|---|---|---|
| idle | bgTan, **RACE** (GREEN, `FriendRace_Button_Race`) | dispatch `CHALLENGE_FRIEND`, set pending |
| pending | bgTan, pendingField, **REMIND** (YELLOW, `Button_Remind`) | `REMIND_ABOUT_CHALLENGE` (feed post) |
| incomingChallenge | bgYellow, raceFlags, incomingField, **VIEW** (YELLOW, `Race_Button_View`) | `VIEW_CHALLENGE` |
| results | bgGreen, **RESULTS** (GREEN, `Button_Results`) | `VIEW_RESULTS` |

User id "3" (Axel) sprite name is `AxleSNeighborSprite`. Statuses other than idle require tutorial complete, or the neighbor must be Axel.

### 1.4 Choosing an opponent
- **Challenge friend** (`handleChallengeFriend`):
  1. If a pending race exists (`race && id==race.userID2 && !hasUser2Raced && !isDeclined`), show an error popup: `ErrorPopup_Title` + `Racing_AlreadyPending` ("You already have a pending race with this neighbor.").
  2. If `neighbor.racesRemaining<=0`, show the `RaceLimit` popup.
  3. Otherwise set `_challenged=false`. Then: if a car is pre-selected, `startRace()`; else if the user has cars, show the `CarPicker`; else show the `NoCarAlert`.
- **View challenge** sets `_challenged=true` and shows `IncomingChallenge`. Accept goes through the race-limit check, then the car picker or `startRace`. Decline sends RPC `racedecline`; for the NPC it is local only: `racesLeft=0`, `isDeclined=true`.
- **Practice** (`PRACTICE_ONLY_SELECTED`) sets `_practiceOnlyMode=true` and `_challenged=false`, then car picker / no-car / start.
- **View results** shows `RaceResults(true)` (see §3). Closing it dispatches `REQUEST_RESULTS`, which sends `racegetresult`.

`RaceLimit` popup (w 720, h 379):
- masthead (30,41); logo y -20.
- `UIWhiteStrokedRoundedBg` 680×230 at (20,125).
- Title `Racing_LimitReached_Title` ("Requests Full"), casualA01 50 #58728E, centred, y=bg.y+30.
- Body `Racing_LimitReached` ("A maximum of 10 races can be sent per neighbor during each race period."), 20.5 #7E94AB, chars 13–15 coloured #942424.
- OK button `TextButton(OK, GREEN, 80, 55, 30.5)` at y 350.

Races per neighbor: `Neighbor.racesRemaining` defaults to 10. `MyUserModel.setRaceStats(stats, staticData.maxRacesPerDay)` sets every neighbor to `consts@rmx` (=10) and then overrides from `RaceStats.rr` for each id. `Neighbor.subtractRace()` is called after each race (`RacingPage.setAfterRace`).

`CarPicker`: `new CarPicker(self.userCars)`, `setDefaultFilter(CarPicker.FILTER_PERFORMANCE)`, popup w 720, h 379. Selecting a car with `isTrial==2` dispatches `TestDriveEvent.UPDATE_STATUS` instead of racing. Full picker layout is in `CarPicker.js` and was not transcribed here (**not determined** in this spec).

`IncomingChallenge` popup (w 720, h 379, y -3):

| Child | Position / props |
|---|---|
| masthead | (45,20) |
| logo | y -20. Pink-slip variant `UiPinkRaceAFriendLogo` with `PinksChallenge_MissionTitle` |
| `UIWhiteStrokedRoundedBg` (or `UIPinkStrokedRoundedBg`) | 680×224 at (20,137) |
| title | `Racing_UserRaceChallenge` ("{challenger} wants to race!"), 34.5 #58728E, w 320, at (205,96) |
| challenger picture `FriendPicture` | (135,105) |
| text bubble | `race.message1`, above the picture |
| challenger car | `CarDisplay(PERSPECTIVE_VIEW)` scale .8 at (150,350) |
| make field | 31 white, glow #531A16, (380,161) |
| model field | 57 white, (380,192), scaled to max width 310 |
| `BigCarClassCard(10,101)` | below model, `updatePlate(hp, carClassID)` |
| buttons | `Button_Race` GREEN 83×57 at (400,355); `Button_Decline` RED next to it +20 |
| No-fuel burst | top-right of bg |

### 1.5 NPC racer (Rusty) from login `<npc>`
`NPCRacerProcess` → `NPCRacer.mapUserAndRacingInfo(<npc>)`. Seed: `<npc cid="21" s="145" nr="10" p="0" cc="73" nc="0"/>`.

| attr | field | default |
|---|---|---|
| cid | racer car id | "1" |
| s | `_racerPerformanceScore` (becomes the NPC car's `hp`) | 100 |
| nr | `racesLeft` | 0 |
| p | `pinkSlip = p!=0` | |
| cc | car colour | |
| nc | `chancesLeft` (pink slip) | |

The racer `UserModel` comes from `staticData.npcxml[0].u[0]` (`[1]` for tutorial v6 = Axel, id "3"). `UserModelManager.populateFriends` injects friend "2" "Rusty" (pic `npcracer/rusty-nuf.jpg`) and "3" "Axel" (`npcracer/axle.jpg`).

`NPCRacer.createRace()` is called by `RacingCarsQueueMediator.handleRefreshedRaces` when `racesLeft>0 && !beat && no race`. It builds a local `Race`:
- `raceID = int(random*1e7)`, `userID1 = racer id` ("3" in tutorial v6), picture `npcracer/rusty.jpg`.
- `dateSent = server now`, `score1=0`, `userCarID1=cid`.
- `userCar1 = staticData.constructFactoryCar(cid, dateSent/1000, cc)` with `hp = s`.
- Message via `setMessage()` (locale `NPCRacer_*`, e.g. `NPCRacer_IncMessage1`; at self level < 3 with >1 race left it uses `RacerTauntMessage_LV1_2(500)` = "Let's race! Beat me and win $500!").

The NPC therefore appears as an **incoming challenge** (`id==userID1`).

### 1.6 Fuel cost / "not enough fuel"
Friendly racing consumes **no energy fuel**. `RaceAFriend` and `IncomingChallenge` show the "No fuel needed!" burst, the GPS subtitle is "Free!", and no `RaceAFriend*`/`RacingPage` code reads `EnergyFuelHelper`.

The only "fuel" in this flow is an optional fuel car part:
- `PanelRace` has a `FuelSelector`, used only when `PanelRace(proRace=true)`.
- Friendly racing creates `PanelRace(false)` (`addRacePanel()` default), so `fuelID=0`, `payFuelOnSpot=null`, `fuelBonus=0` are sent.

There is therefore no "not enough fuel" path for friendly racing. The energy-fuel "not enough" path belongs to Town Racing (street challenge), see §4.4.

---

## 2. The drag race screen

### 2.1 `startRace()` (RaceManager)
1. Wires `RACE_LIMIT_REACHED`, `POST_RESULTS`, `POST_CHALLENGE`, `CLOSED`, `UPDATE_RACE_HISTORY` on `RaceAFriendPage`.
2. Dispatches `SHOW_RACE_A_FRIEND_PAGE`. This runs `SetRacingContextCommand`, and the mediator sets `popupManager.suppressStageDependentPopups=true` and switches music to `SWITCH_TO_RACE_LOOP`.
3. Adds the page to the parent and calls `initiateRace(userCar, opponent, challenged, practiceOnly)`.

On close (`RacingEvent.CLOSED`): music returns to the previous loop (Rio / adventures / fast-6 / main), and any pending pink-slip car is previewed.

### 2.2 `RacingPage` display tree (back to front)

| # | Child | Props |
|---|---|---|
| bg | page graphics | fill `0xAC9F88` stage-size (`initDisplay`) |
| 0 | `RaceView` | hidden until car drawn (`READY_TO_START`) |
| 1 | `MyResults` | hidden until race over |
| 2 | `_resultsPopupCover` | black α .5 full stage, hidden |
| 3 | `_resultsPopupHolder` | holds `RaceResults` popup |
| 4 | `_redout` | `0x9B0000` α .8 full stage, hidden (foul) |
| 5 | `_foulMsg` | `Racing_Result_Foul` "FOUL", casualA01 86 `#9B0000`, GlowFilter(white,1,15,15,12,1), hidden |
| 6 | `PanelRace` | y = stageHeight − 230 (= 470) |

### 2.3 `RaceView` display tree (raceType `TYPE_REGULAR_RACE` = 0)
`RaceViewFactory` tables are indexed by raceType. Index 0 values: bgWallTiles 4, bgX 350, bgY −130, fgWallTiles 9, fgX −18, fgY 190.

| order | child | props |
|---|---|---|
| bg | own graphics | `0xAB9F87` full stage (default branch) |
| 0 | `Track(false)` | at (−230,−115) |
| 1 | bg walls `RaceTrackWalls(4,false,true)` | (350,−130) |
| 2 | fg walls `RaceTrackWalls(9,false)` | (−18,190) |
| 3 | **player car** (`addChildAt(car,3)`) | `CarDisplayFactory.getRaceCarDisplay(userCar, CarDisplay.ISO_FRONT_VIEW, true)` (Indy pavilion cars use `IndyFoytRaceCarDisplay`). Position `CAR_START_X=135`, `CAR_START_Y=120`, scale 1 |
| 4 | `_redout` | `0xFF0000` α .3 full stage, mouse disabled, flashes 200 ms on negative points |
| 5 | `ShiftControl(new RaceRules)` | x = round((760 − width)/2), y = 30 |
| 6 | score label | `Racing_RaceView_Score` "SCORE", DomDiagField(0,20,CENTER), x 660 |
| 7 | score value | "0", centred under label, y = label.y+20 |
| 8 | "Driving animation" checkbox `CarCityCheckBox(true)` | (542,383); label `Racing_DrivingAnimOn` casualA01 18 `#4F4A50`?? |

Note on row 8: the label colour is `5196368` = `#4F4A50`. The label sits at checkbox.x + checkbox.w + 2, y−5. Unchecked state means no scrolling, and the car gets brightness `ColorMatrix` offsets of −100 on RGB.

**Track** (`Track` extends `ScrollingTiles`), 4 tiles in `_linesContainer`:
- tile[0] = `RACETRACK_START`, tiles[1..3] = `ROAD_LINES`, each at (placementX·i, placementY·i) = (452i, 226i).
- A static `ScrollingTiles(4, ROAD)` underneath is never started.

Tile art is all drawn with code (no bitmaps). Each is a 640×640 square, rotated −45°, then `scaleY=.5`:
- ROAD: fill `0xA19C96`, placement 230,115.
- ROAD_LINES: 4 white dashes 10×100 down the centre.
- RACETRACK_START: white bar `(0, 640−150, 640, 15)`, plus a `0x6D808E` arrow polygon with 10 px white round stroke: (280,0)→(280,540)→(320,640)→(360,540)→(360,0).
- RACETRACK_FINISH: white bands at y 40 and 180 (h 40), plus text `Finish` "FINISH" sansB01 90 white at y 75.

**Walls**: `ScrollingTiles(n, WALL)`, tile = bitmap `swcassets.scrolltile.RaceWall` (char 3233, 145×194), placement (126,63). In the regular race only the overlaid `WALL_LINE` layer (y=34) scrolls. That layer is drawn with code: grey `0x999999` ellipses at (3,9,2,4) and (27,21,2,4), and a 1 px `0xBBBBBB` polyline (24,0)(16,5)(16,26)(8,48)(8,58).

### 2.4 Panel (`PanelRace`, 760×230 at page y 470)
- `UIBgFrame` 760×230.
- `UIYellowStrokedRoundedBg` 700×136 at (29,57) (practice).
- `UIGreenStrokedRoundedBg` same rect (race).
- `UIWhiteStrokedRoundedBg` (fuel, unused here).
- Text sprites at (307,68): "Practice" casualA01 56 `#791B1B`; "Race!" 56 white; message 18 white.
- `PanelRacePracticeInstructions` (practice demo).
- Buttons (all 80×54, size 22, y −80 relative to panel, DropShadow 5,45,0,.3):
  - Practice (YELLOW): x = (w − 2·btn − 25)/2.
  - Race! (GREEN): Practice.x + w + 25.
  - Exit (RED): at Race position.
  - Next (GREEN): centred.
  - Brag (BLUE), Rematch (YELLOW), Done (GREEN): y = −80+12−35.
- Message input: `InputBubble(170,4,...)` plus prompt `Racing_Panel_MessagePrompt` ("Send a message along with your race!"), 18 white right-aligned, glow `#5C5C5C`.

Modes (`setMode`):

| mode | key visibility |
|---|---|
| prePractice | practiceBg; input bubble at (168,−467) and prompt (25,−425) only if not challenged; Practice + Race buttons; Exit only in practice-only |
| practice | demo instructions, practice title at y −75; no buttons |
| postPractice | Practice; Race (unless practice-only); Exit if practice-only. Tutorial v6 incomplete: `PRACTICE_RACING_COMPLETE` + close |
| race | raceBg, "Race!" (`Racing_Panel_RaceTitle`) + `Racing_Panel_RaceMessage` ("This is the race that counts. You only get one try. Good luck!") |
| afterRace | title `Racing_Panel_AfterRace_Title` "Good Race" at (277,88); Next → (challenged ? doneRacing : challenger popup) |
| doneRacing | if challenged: bubble at (470,−443), prompt (364,−453); Brag + Done if won (`_won==2`), else Done centred |

Race click order: `SWITCH_TO_RACE_MODE`, then immediately `FUEL_SELECTED` (fuelBonus 0), which calls `RaceView.startRaceRun(0)` → `shiftControl.visible=true; setParams(userCar.hp + 0)`.

### 2.5 Shift control layout (`AbstractShiftControl.init`)
- `Lights`:
  - 4 rows spaced 50 px. Rows 0–2 use bitmap `swcassets.race.LightsYellowBmd` (char 3237, 99×46); row 3 uses `LightsGreenBmd` (char 3236, 99×46). Each bitmap is centred in a holder at (w/2, h/2 + 50i).
  - Each row has a dimmer: two black α .4 circles r 23 at (23,23) and (76,23).
  - Total height 196. `lights.x = gauge.width/2 − lights.width/2`.
- `ShiftGauge` at y = lights.height + 20 (= 216):
  - Outer circle r 76.5 `#CBCBCB`, inner r 72.5 `#3C3C3C`, both centred at (76.5,76.5).
  - Green wedge `#00FF00` from 241° to 247°; red wedge `#4E0505` from ~247° to 360°.
  - Angles use point = (−r·sinθ, r·cosθ), so 0° points down and angles increase clockwise on screen (down → left → up → right), matching Flash needle rotation.
  - DropShadow(2,60,0,1,6,6,1,2).
- Needle: polygon (−3,−18)(3,−18)(.5,80)(−.5,80) `#FF7F29`, hub circles r 18 `#CCCCCC` and r 15 `#550000`, at gauge centre. Rotation 0 points down.
- Go button: bitmap `swcassets.race.BtnGo` (char 2409, 88×88) centred on the gauge, hidden until `activate()`.
  - Activate tween: scale .2 → 1 over .2 s, "easeoutback".
  - Deactivate tween: → .2 over .3 s, easeoutexpo, then hidden.
  - Hover colour offset +35 RGB.
  - Its label `btnFld` is DomDiagField size 30 and shows "Start" / "Click!" / gear number.
- Points field `DomDiagField` at y = lights.y + lights.height, centred over lights. Shown 1200 ms. White normally; red `ColorTransform(1,0,0,1)` when negative.
- Nitrous points: DomDiagField(`#85ECFE`, 36, CENTER, glow `#234F70`), tween y −60 over 1.2 s.
- `NosControl` (symbol `swcassets.nosracingassets.NosControlAsset`) at (125,191). Present only if `CarHelper.hasNos(car)`, i.e. category OPEN_WHEEL_NOS, FAST_AND_FURIOUS or FAST_5_HEIST_POLICE_CHARGER.
  - Enabled after start and after each shift; disabled after use and in the last gear.
  - Use: +`NOS_BONUS_PER_USE=50` points, which are added to the next shift's score.
- Gauge-in animation: start at scale .2, offset +60,+60; tween .3 s Quad.easeOut to (x0,y0) scale 1 α 1. Gauge-out is the reverse.

### 2.6 Input
**Mouse only.** `MOUSE_DOWN` on the Go button dispatches `ShiftGauge.GO_PRESSED`. No keyboard handlers exist in `AbstractShiftControl`, `ShiftGauge`, `RaceView`, `RacingPage`, `PanelRace`. The same button is used for "Start", the launch ("Click!") and the 3 shifts.

### 2.7 Start sequence and timings
1. `prepare()` sets the button text to `readyText` = `Racing_Shift_Ready` "Start" and arms `GO_PRESSED → startCountdown`.
2. Pressing Start dispatches `COUNTDOWN_STARTED`, which runs `RacingPage.handleCountdownStarted`:
   - Race mode and not challenged: `panel.confirmMessage()` (hides the bubble and stores the message).
   - Race mode: `dealWithChallenge()` — see §3.3. The countdown starts only after the server response (or immediately for NPC / already-accepted races).
   - Practice: `raceView.runCountdown()` directly.
3. `runCountdown`: wait `1500 + floor(random·1500)` ms (tutorial: 1500), then `lights1`.
4. `lights1`: amber row 0 on, sound `ID_YELLOW_LIGHT`, dispatch `LIGHTS_STARTED`. **GO is armed here.** `rules.lastTimeStamp = getTimer()`.
   - +500 ms: `lights2` (row 1, yellow sound).
   - +1000 ms: `lights3` (row 2).
   - +1500 ms: `lights4` (green row 3, `ID_GREEN_LIGHT`, button text `Racing_Shift_Click` "Click!").
   - `lightsOn(i)`: hide that dimmer and pop scale 1.3 → 1 (.3 s Quad.easeOut).
5. Launch click (`onGo`), with `e = now − lights1 time` and `lightTime = 1500`:
   - `e < 1500`: **foul** (`redlined=true`, `SHOW_FOUL`).
   - otherwise: bonus if `e < 1550`; `points = rating × (bonus?2:1) × (1 − min(1,(e−1500)/1000))`. Shift type is `bonus` or `normal`, message "Bonus!" or "".
   - Not fouled: `gear=1`, button "1", dispatch `START_RACE`, needle starts dialling.

### 2.8 Tachometer and shift logic
- `setParams(hp)`: `rating = hp` (`carPerformanceRating`); `throttleTime = MIN_THROTTLE_TIME(2000) + 2·max(0, 1000 − rating)` ms. Tutorial: `TUTORIAL_THROTTLE_TIME = 5000`.
- Dial (ENTER_FRAME): `needle.rotation = min(.95, (now − lastTimeStamp)/throttleTime) · 360`, so it caps at 342°.
- On shift, the needle angle is read. Flash rotation is in (−180,180], and negative values are converted to `rot + 360`.
- Shift scoring (`calculateScore(a)`), with `DEGREES_REDLINE_STARTS = 244`, `DEGREES_BONUS_STARTS = 241` (244−3), `DEGREES_BONUS_ENDS = 247` (244+3), all lazy statics:

| angle | type | points | sound |
|---|---|---|---|
| a < 241 | `normal` | `round(rating·a/244)` | `ID_APPROVAL_SOUND` |
| 241 ≤ a ≤ 247 | `perfect` | `round(2·rating·(244 − abs(244−a))/244)`; message "Perfect!" if exactly 2·rating else "Bonus!" | `ID_SUCCESS_SOUND_2` |
| a > 247 | `redlined` | `−round(rating·(a−247)/(342−247))`; red flash | `ID_ACTION_DENIED` |

  The launch uses `bonus` → `ID_SUCCESS_SOUND_1`. Pending NOS points are added for normal and perfect shifts.
- After each shift: `lastTimeStamp=now`, then a recharge animation `rotation = max(0,(1 − t/200)·247)`, i.e. a 200 ms drop to 0. The dial then resumes with t measured from the shift, so it jumps to `200/throttle·360`.
- Gears: launch (gear 1, label "1"), shift 1 (`onFirst`, label "2"), shift 2 (`onSecond`, label "3"), shift 3 (`onThird`, label "3", `LAST_GEAR`). After the last shift the button deactivates. **3 shifts + launch = 4 scored events.**
- Score: `RaceView.scoreByGear = [launch, g1, g2, g3]`, `score = sum`. Maximum = 8 × hp.
- Foul: points = `−rating`, text `Racing_Shift_Foul(rating)` "FOUL! -{penalty}", sound `ID_JOB_EXPIRED`.
  - Practice: switch to reset mode.
  - Race: dispatch `FOUL`, then `RaceView.handleFoul`, which hides the shift control and dispatches `RACE_FOUL`.

### 2.9 Speed / scrolling model (car stats → display)
Car speed on screen is **cosmetic and independent of hp**. The only input is the launch type:
- `startRace`: bonus launch → target velocity 50 over 1 s; otherwise 40 over 3 s. Tween `Quad.easeIn`; velocity setter rounds.
- If `2·target ≥ fgWalls tileWidth` (126), subtract 13. This does not trigger for 50/40.
- Each frame, the tiles of the Track and the wall lines move `x −= 2v`, `y −= v`. The world scrolls up-left and the car stays put at (135,120).
- When a tile's y < −height, it is re-placed after the last tile (+placement). When the start tile leaves, it becomes ROAD_LINES.
- Shift kick (`RaceCarDisplay.shift(type)`) tweens the body rotation and master offset, then eases back:

| | rotation° | rotTime | backTime | masterTime | masterBackTime | dx | dy | backDx | backDy |
|---|---|---|---|---|---|---|---|---|---|
| first gear normal | 1.5 | .1 | 1 | .1 | 1 | 4 | 2 | 30 | 15 |
| first gear bonus | 3 | .1 | 1 | .1 | .7 | 4 | 2 | 50 | 25 |
| first gear perfect | 3 | .1 | .1 | .1 | .3 | 12 | 6 | 50 | 25 |
| normal | 1.5 | .1 | .1 | .1 | .3 | 4 | 2 | 20 | 10 |
| perfect | 3 | .1 | .1 | .1 | .3 | 12 | 6 | 50 | 25 |
| redlined | 1.5 | .1 | .1 | .1 | .3 | 2 | 1 | 10 | 5 |

  Mechanics: body rotates to −rotation (Quad.easeOut) and back; master moves (−dx,−dy) Quad.easeIn and then (+backDx,+backDy) Quad.easeOut. The net result is that the car creeps forward (down-right) each shift. Wheels spin (`SpinningWheelFrames`) from launch.
- How hp is built (`UserCar`): `hp = car.score` (catalog `<cs><c s=…>`) + (engineUpgrade + handlingUpgrade + aerodynamicUpgrade + weightReduction) × `consts@cus` (20) + Σ non-stock part category score (`<cpcs><cpc s>`; all are 0 in US.xml). Weight and class are **not used** by the race.

### 2.10 Opponent during the race
Friendly racing shows **only the player's car**; there is no AI opponent on screen. The opponent's score is either the stored friend score (async) or the NPC score returned by the server (`racenpc` → `ns`).

(`VersusRaceView`, used by Town Racing and not by friendly racing, does have an AI car: start (377,0), separation (242,−120), shift scores from `RacingScoreInterpolator.getShuffledShiftScoresWithBigStart(target,5)`, first opponent shift 1500 + int(random·200) ms after lights start.)

### 2.11 Finish
1. The third shift dispatches `LAST_GEAR`, which runs `RaceView.initEnd`: `animateGaugeOut()`, and after **1350 ms** `endRace()`.
2. `endRace()`: hides the shift control, calls `track.finish()` (last tile replaced by the FINISH tile, `LAST_CYCLE_STARTED`), and dispatches `RACE_IS_OVER` **immediately**. The finish line is cosmetic.
3. When the finish tile wraps (`LAST_CYCLE_COMPLETE`), scrolling stops and the car drives off: each frame `car.x += 2v`, `car.y += v` until `x > 760 + w/2`.

Foul path (`RacingPage.handleRaceFoul`):
1. foulMsg y 170, scale .3, α .5, centred.
2. Tween .13 s to α 1, scale 1.15, x−10 (Quad.easeIn).
3. Then .3 s back to scale 1 (Quad.easeOut).
4. Then a 2000 ms timer; redout shown meanwhile.
5. Then hide and `handleRaceIsOver`. The score is stored as `SCORE_FOR_FOUL = −10001`. `SCORE_FOR_DNR = −10000`.

### 2.12 Camera
There is no camera. The view is fixed at 760×700; motion comes only from tile scrolling and car tweens.

### 2.13 Practice mode
- `switchToPracticeMode`: resets, shows `RaceTutorial` (regular race), `startPractice`, gauge in, hides the animation checkbox.
- After a foul or the last shift: `switchToResetMode` (dispatches `SWITCHED_TO_RESET_MODE`), then the panel goes to `postPractice`.
- Practice scores are never sent.

---

## 3. Results and RPCs

RPC transport: `{a: <remoteCallName>, p: [requestVars…]}` (positional; see `cartown_local_server.js handleGameCall`). Success is `es="1"`; otherwise `showErrorDialog`.

### 3.1 `MyResults` (overlay right after the race)
- Black α .4 full stage.
- Labels (casualA01 31 white right-aligned, DropShadow 0,45,#234F70,1,8,8,40), x 272 from y 11:
  - `Racing_Reaction_Title` "Reaction:"
  - "Gear 1:", "Gear 2:", "Gear 3:"
  - "Total Score:" (+30 gap)
- Values to the right (+20), total value in size 49.
- Reaction shows "FOUL" if < 0. Missing gears show "0".
- Bottom message (24 white, centred): `Racing_RaceOver_Challenged` "And the winner is..." if challenged, else `Racing_RaceOver_Challenger(opponent)` "Your challenge was sent to {opponent}."

`determineWin()`: `my > their && my > 0` → 2 (won), else 0. This is passed to `panel.setAfterRace`, and `RacingEvent.RACE_OVER{wonRace}` is dispatched.

### 3.2 `RaceResults` (challengee after Next, or "View results"; popup w 720, h 379, yPos 29)

| Child | Props |
|---|---|
| masthead | (46,20); logo y −30 (pink logo y −40 if pink slip) |
| result bg | 664×224 at (28,135): win `UILightGreenGreenStrokedBg`, lose `UIGrayRedStrokedRoundedBg`, no-win `UIGrayStrokedRoundedBg`, pink `UIPinkStrokedRoundedBg` |
| opponent picture | (12,100) |
| user picture | (641,100) |
| opponent name | (86,135) w 180 left, 21 #58728E |
| user name | (453,135) right |
| scores | opponent (278,158) right; user (372,158), 20.5 #FFBF00, shadow #292929. Negative scores show "DNR" (−10000) or "FOUL" |
| title | 57 pt, w 450, x 355−225, y 85: "You Won!" #719E5A (glow #253B1C), "You Lose" #C03B3B, "No Win" #919191 (both negative) |
| rewards | `Racing_Result_Rewards(500, 5)` "$500 / 5XP" from `newRaceWorkerTask` (**hard-coded display values**), 37 #597C47, w 78, at (320,200). Pink: `Racing_Result_PinkSlip(xp)` #EDAFCA |
| cars | `CarDisplay(PERSPECTIVE_VIEW)` scale .7: opponent holder (100,350) +10; user holder (595,350) |
| buttons | Brag BLUE (267,350); Done GREEN beside (centred if not won). Visible only with `showControls` |
| bubble | opponent message above opponent picture |

Win check: `userScore >= opponentScore` (ties count as a win here). Missing cars load via `UserCarEvent.LOAD_USER_CAR`; deleted cars fall back to `UserCar.CreateFromCar(carIDn)` with `hp = carNHp`.

`RaceChallengerInfo` (challenger after Next):
- white bg 664×224 at (28,135).
- Title `Racing_Challenge_Title` "Who will win?" 38 white with a coin and "500".
- Opponent picture at bg+(330,74).
- Text `Racing_ChallengeRemindUpdate` "Tell {opponent} to race you back!" plus `Racing_ChallengeRemind`.
- User car scale .85 at (140,350).
- Buttons: Tell BLUE (280,350) → feed post; Skip GRAY.

### 3.3 RPC sequence

| When | Action | params (order) | Response read |
|---|---|---|---|
| Popup open / every 3 s | `racerefresh` | none | `<rs><r …>` → `Race.Map`: `id,u1,u2,ds,da,s1,s2,uc1,uc2,<m1>,<m2>,hr2,rc,dc,uf1,uf2,b,c1,c2,h1,h2`. Own races older than `raceExpirationInHours = rrex + rmc/60` (72 + 3/60 h) that are unanswered trigger `racegetresult` |
| Challenger presses Start (new race) | `racestartchallenge` | neighbor.id, userCarID, userFuelID(0), payFuelOnSpot(null) | `es`, `rid` (new raceID). Failure: error + `RACES_MAXED_OUT` (page closes) |
| Challengee presses Start (friend) | `racestartanswer` | race.raceID, userCarID, fuelID, payFuelOnSpot | `es` |
| vs NPC | none at start | | |
| Challenger race over | `raceendchallenge` | raceID, race.score1, message (input bubble), opponent userID | `es`. Failure refunds fuel part / money and dispatches `UPDATE_MONEY(betAmount)` |
| Challengee race over (friend) | `raceendanswer` | raceID, race.score2, opponent userID | `win` (2 = trial car won: `ucid`, `wpid`), `me` (money earned → `UPDATE_MONEY`), `xpe` (→ `UPDATE_XP`); sets `hasUser2Raced` |
| Challengee race over (NPC) | `racenpc` | userCarID, race.score2, fuelID, payFuelOnSpot | `ns` (NPC score → score1). `beat = score2 > ns`. If beat: pink slip → `<c>` car added; else `me` money; plus `xpe`; `racesLeft=0`. If lost: pink → `chancesLeft−1`, `racesLeft=0`; else `racesLeft−1` |
| Challengee closes results with message | `raceendanswermessage` | raceID, message, opponent userID | `es` |
| Decline | `racedecline` | raceID | `es` |
| View results / expired / declined | `racegetresult` | raceID, opponent userID | `win` (1 = trial car: `ucid`,`wpid`), `me`, `xpe` |

The NPC results screen appears only after the `racenpc` response (`handleNPCRaceEndedOnServer`).

Win/loss counting is client-side: `RaceManager.updateRaceHistory(my, their)`: `addRaceWin()` if my > their, `addRaceLoss()` if my < their, and `raceHighScore = my`. It runs on `UPDATE_RACE_HISTORY` (challengee done) and when viewing results. Login `<u rw rl rh rhw rhl>` hold stats.

Server-side reward consts (`<consts>`): `rwm=500` → `raceWinMoney`, `rwx=4` → `raceWinXp`, `rsx=1` → `raceStartXp`, `rmx=10` → `maxRacesPerDay`. These are parsed by `StaticData` but **never read by client code**; actual amounts come from `me`/`xpe`. How the server applies them is **not determined**.

Feed posts: `PublishNewsEvent TYPE_RACING` with `msgType` "win" / "challenge" / "challenge2" (Brag / Tell / Remind).

### 3.4 Local server gap
`cartown_local_server.js` implements none of `racerefresh`, `racestartchallenge`, `racestartanswer`, `raceendchallenge`, `raceendanswer`, `raceendanswermessage`, `racenpc`, `racegetresult`, `racedecline`, `buyconsumable`, `racelocationstart`, `racelocationend`. All of them fall to `default` and return `<x es="1"/>`. Effects:
- `racenpc` returns no `ns`, so the NPC score is 0.
- `racestartchallenge` returns no `rid`.
- `racerefresh` has no `<rs>`.

---

## 4. Energy fuel (used by Town Racing and other modes, not friendly racing)

### 4.1 Model
- `self.baseEnergyFuelAmount` comes from login `<u ebe>` (seed `ebe="5"`).
- `dateEnergyLastReplenished` comes from `<u ed>` (seconds; seed `1795509528`).
- `<u e>` is a different field (**not determined** for fuel).
- Max by level: `<ls><l e=…>`: levels 1–5 → 5, 6–10 → 6, 11–15 → 7, 16–20 → 8, 21–25 → 9, 26–30 → 10, 31–35 → 11, 36–40 → 12, 41–45 → 13, 46–49 → 14, 50+ → 15. This is `Level.maxEnergyFuelAmount`.
- Regen period: `ConsumableDataSet.energyFuelReplenishInMSec = consts@ert × 1000` = **560 000 ms (9:20)**, +1 per tick.
- First delay (`firstReplenishDelay`): if `0 < now − lastReplenished < period`, the delay is `max(1000, period − elapsed)`; otherwise it is the full period.
- On each tick (`EnergyFuelMediator.replenishEnergyFuel`):
  - If amount < max: `UPDATE_ENERGY_FUEL` with `amount = max(1, min(floor((now − last)/period), max − amount))`. This runs `UpdateEnergyFuelCommand`: amount += delta and `last = now`.
  - The timer is always restarted with the full period.
- When fuel drops from ≥ max, the timer resets and `last = now` (`EnergyFuelDisplayMediator.energyFuelChanged`).

### 4.2 Spend
- `EnergyFuelHelper.getEnergyFuelCostToRace()` returns 1.
- `InitiateTownRaceCommand` calls `spendEnergyFuel(1)` locally, then sends RPC `racelocationstart` [opponentCarID, opponentHp]. The response `s` is the opponent score.
- On failure: if `em==152`, fuel is set to 0; otherwise the spent 1 is refunded.
- End: `racelocationend` [userCarID, score, locationID, perfectShifts] → `me`, `xpe`, `bfa`, `sfp`, `wpid`.

### 4.3 Purchase
- Store `BuyFuelStore` (opened by `ShowEnergyFuelStoreCommand`) lists consumables with category 1 that are `isPurchaseable`, sorted by `sortOrder` descending. Thumbnails: `items/cn_<id>_th.swf`. Store y = 473 over a black α .7 cover.
- Catalog `<cns>`:

| id | p (money) | cp (credits) | cm | cc | ip | sz |
|---|---|---|---|---|---|---|
| 1 | 1000 | 1 | 0 | 0 | 0 | 1 |
| 2 | 2000 | 2 | 0 | 0 | 0 | 2 |
| 3 | 2000 | 2 | 0 | 1 | 1 | 3 |
| 4 | 5000 | 5 | 0 | 1 | 1 | 7 |
| 5 | 8000 | 8 | 0 | 1 | 1 | 12 |

  The fuel granted per item is hard-coded in `getEnergyFuelAmountForItem`: 1→1, 2→2, 3→3, 4→7, 5→12.
- `BuyConsumableCommand` adds the fuel optimistically and deducts money/credits, then sends RPC **`buyconsumable`** [consumableID, int(canUseMoney)]. On failure it shows an error, calls `GET_BALANCE`, and removes the fuel again.
- "Get Fuel" (`GET_FUEL`): in the home town it enters edit-garage fuel mode; elsewhere it opens the store. Asking friends posts a feed request.

### 4.4 "Not enough fuel" (Town Racing)
`TownLocationMediator.onSelectedRace`: if `accumulated < costToRace (1)`, it queues `AskForMoreFuelPopup(REQUEST_MORE_FUEL_MESSAGE_STREET_CHALLENGE)` and the race does not start.

### 4.5 HUD gauge (`EnergyFuelHUDGauge`, scale .85, DropShadow 3,45,0,1,8,8)
- Symbol `UIEnergyFuelGaugeGfx` (char 1451). Children:

| child | pos |
|---|---|
| energyBar | (6.75,6.75), masked |
| needle | (55.55,55.75) |
| fuelAmountText | (−27.65,11.55) |
| statusText | (2,89.25) |
| getFuelButton | (58.9,129.9) |
| fuelIconNormal | (57.55,74.5), α .7 |
| fuelIconIlluminated | (57.55,74.15) |

- Angle map: `Conversion(0 → −210°, max → 32°)`. The needle rotation is `angle − (−210)`. The fill mask is a wedge of radius 100 drawn in 6° steps from the needle angle to −210°.
- Amount changes tween over 1 s with Elastic.easeOut.
- Amount < 1 (`LOW_FUEL_LIGHT_THRESHOLD`): illuminated icon plus the "Get Fuel" button (`Button_GetFuel`).
- Amount > max: overloaded text glow `#15A688`; otherwise black glow.
- Status: `Hud_MoreFuelIn(TimeDifferenceValue(ms))` "More in: {time:timer}" while below max, or `Hud_FuelFull` "Full". It updates every 500 ms; ms = `getMSecToNextReplenishment()`. The exact `{time:timer}` format string (assumed m:ss) is **not determined** from `TimeDifferenceValue`.

---

## 5. Differences vs `public/cartown_pixi/js/scenes/DragRaceScene.js`

1. **No opponent selection.** The original goes task/GPS/HUD → `racerefresh` → RaceAFriend friend list (with NPC as an incoming challenge) → car picker → race. The port jumps straight into a race against a hard-coded car (cid 68).
2. **No opponent car on screen.** The original friendly race shows only the player car (iso front view, fixed at 135,120). The port renders and animates an opponent with a progress race.
3. **Winner logic.** The original compares point scores (launch + 3 shifts; win if my > their and > 0; NPC score from the server `ns`). The port decides by who reaches progress 100 first.
4. **Track art.** The original uses `0xAB9F87` ground, code-drawn iso tiles (640² rotated −45°, scaleY .5, placement 452×226), `RaceWall` bitmap walls with a scrolling wall-line layer, and a FINISH tile that appears only after the last shift. The port uses a green field, grey polygon, a static checkered line, and moves the cars instead of scrolling the world.
5. **Lights.** The original has 4 rows of bitmaps (3 yellow + 1 green, `LightsYellowBmd`/`LightsGreenBmd`). They start after a random 1500–3000 ms, then come on at 0/500/1000/1500 ms. The launch is measured from row 0, foul if < 1500 ms, bonus if < 1550 ms. The port uses fixed 650 ms steps with green at 2600 ms, and a false start only shows text.
6. **Tachometer.** The original is a code-drawn circle (r 76.5/72.5) with a green wedge 241–247° and a red zone 247–360°. The needle sweeps 0 → 342° over `2000 + 2·max(0,1000−hp)` ms and drops back over 200 ms after a shift. The port uses an HTML/CSS ring with 0–280° and a linear rpm of +1.3/frame.
7. **Scoring.** The original is hp-based (normal `hp·a/244`, perfect up to `2·hp`, redline negative, launch up to `2·hp`, foul `−hp`, NOS +50). The port uses fixed +350/+120.
8. **Input.** The original is mouse-only on the Go button. The port adds the Space key and a DEMO auto-shift (not in the original).
9. **Speed.** Original velocity tweens to 50 (bonus launch, 1 s) or 40 (3 s) and does not change with shifts or hp; shifts only kick the car body. The port adds speed per shift.
10. **Finish timing.** The original ends 1350 ms after the third shift (`RACE_IS_OVER`), then shows the MyResults overlay and panel flow (Next → RaceResults / ChallengerInfo). The port ends on progress ≥ 100 and auto-exits after 2.2 s.
11. **Rewards.** The original rewards come from the server (`me`/`xpe` from `raceendanswer`/`racenpc`/`racegetresult`); the client only displays a hard-coded "$500 / 5XP". The port grants 500 coins + 25 XP (win) or 100 coins (loss) locally, and no RPCs are sent.
12. **Panel.** The original bottom panel is 760×230 at y 470 with Practice/Race/Exit/Next/Brag/Done/Rematch, a message input bubble, and practice/race/afterRace modes. The port shows static practice instructions plus a Back button.
13. **Extras present in the original only:** the redout flash, the FOUL animation, the "Driving animation on" checkbox, NOS control for NOS cars, race-limit (10 per neighbor) and pending checks, music switch to the race loop, and the stage-popup suppression.
14. **HUD.** Both hide the HUD (the original suppresses stage popups; the port hides `ctPixi.hud`).
15. **Fuel.** Both are free. The port has no indication; the original shows the "No fuel needed!" burst.

## Not determined
- Server-side reward/score rules: how `me`/`xpe`/`ns` are computed, and how `rwm`/`rwx`/`rsx` are used.
- Exact `TimeDifferenceValue` "{time:timer}" format.
- `CarPicker` and `PanelRacePracticeInstructions` internal layouts.
- `RaceTutorial` steps.
- `TextButton` art, the meaning of `<u e>`, and the `AskForMoreFuelPopup` layout.
- Sound file mapping for the `SoundFXModel` IDs.
