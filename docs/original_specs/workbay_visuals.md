# Work bay visuals (and car-task visuals): original spec

This spec extends `workers_jobs.md`, which covers popups, trackers and RPCs. Here we cover what is **drawn** on the garage floor while a worker task runs: the bay asset, the customer car, the lift, dirt, the worker avatar and the car animations.

Sources:
- classes `WorkBayFloorObj`, `WorkBay`, `WorkBayEvent`, `WorkBayTaskTracker`, `SpoilableHomeTownWorkBayTaskTracker`, `Populator.addWorkBayFloorObj`, `WorkerTaskAssignRequest`, `StaticData.getRandomFactoryCar/constructFactoryCar`, `AnimatedCarDisplay`, `CarAnimator`, the `CarAnimation` subclasses, `AvatarWorkerManager(+Mediator)`, `AvatarAI`, `WorkerTask.getJobForWorkerTaskID`, the `*AvatarJob` and `*AvatarAnimation` classes, `MoveAroundCarActionProcess` and `GenericMoveAroundCarActionProcess`, `CarFloorObj`, `TaskManager`;
- libraries `swflib/cdn/data/6/items/it_156.swf`, `it_159.swf` and `dirt_*.swf`, plus `CarTownMain.swf` for particle symbols;
- catalog `US.xml` (`<wts>`, `<i ic="5">`).

---

## 1. Constants

`WorkBay` (static):

| Name | Value | | Name | Value |
|---|---|---|---|---|
| STATE_EMPTY | 0 | | DIRT_NONE | 0 |
| STATE_NEW | 1 | | DIRT_DIRT | 1 |
| STATE_WORKING | 2 | | DIRT_WATER | 2 |
| STATE_DONE | 3 | | DIRT_OIL | 3 |
| STATE_DIRTY | 4 | | DIRT_SKID | 4 |

Instance fields: `LIFTED_Y = -28` and `LOWERED_Y = 16`.

`CarAnimator.ANIM_*` maps the catalog `<wt a>` value (`WorkerTask.animType`) to an animation class (`CarAnimator.playAnimation`):

| a | constant | class |
|---|---|---|
| 0 | ANIM_NONE | (nothing) |
| 1 | ANIM_SHINE_ALL | `Shine` |
| 2 | ANIM_SHINE_BODY | `Shine` |
| 3 | ANIM_SHINE_WINDSHIELDS | `Shine` |
| 4 | ANIM_SHINE_BODYKIT | `Shine` |
| 5 | ANIM_SHINE_WING | `Shine` |
| 6 | ANIM_NEW_WHEELS | `NewWheels` |
| 7 | ANIM_LEAVES | `FloatingLeaves` |
| 8 | ANIM_BULLETS | `BulletImpacts` |
| 9 | ANIM_DVD_INSTALL | `DVDInstall` |
| 10 | ANIM_STEREO_INSTALL | `StereoInstall` |
| 11 | ANIM_PAINT_JOB | `Shine` via `playAnimation`, but work bays drive it through `initPaint`/`updatePaint` → `PaintJob` (§6) |
| 12 | ANIM_NEON_LIGHTS | `NeonLightFlicker` |
| 13 | ANIM_HYDRAULICS | `Hydraulics` |
| 14 | ANIM_WINDOW_TINT | `WindowTint` |
| 15 | ANIM_TIRE_REMOVAL | `TireRemoval` (sets `wheelsTipped = true`, `isAnimating = false`) |
| 16 | ANIM_JET_ENGINE | `JetEngine` |
| 17 | ANIM_NITROUS_PURGE | `NitrousPurge` |
| 18 | ANIM_MONSTER_CONVERSION | `MonsterConversion` |

`WorkerTask.TASKTYPE_CAR = 1` and `TASKTYPE_WORKBAY = 2`. Work-bay items have `Item.CAT_WORK_BAYS = 5`.

---

## 2. Work-bay items and asset

Catalog `<i ic="5">` (all have x=4, y=5, p=800, ip=1):
- 156 Tower Lift; 276–281 Tower Lift colour variants;
- 159 Pole Lift; 282–287 Pole Lift colour variants.

**Asset URL:** `AssetURLManager.getDataURL("items/it_" + itemID + ".swf")` → `/cdn/data/6/items/it_<id>.swf`. Only `it_156.swf` and `it_159.swf` are in swflib. The colour variants are not downloaded (not determined).

`WorkBayFloorObj` calls `super(4, 5, rotation, false, false, userItem)`, so the footprint is **hard-coded at 4×5** whatever the item's xDim/yDim. `buttonMode = true`.

### it_156.swf (Tower Lift): stage 105×119, 40 fps

The frame script on frame 0 is `stop()`. The root has 4 frames (one per rotation), but `WorkBayFloorObj` overrides `turnVisual`/`onAssetDisplay` and **never calls gotoAndStop**, so frame 1 is always shown. Rotation is done by flipping (§2.1).

Frame 1 children, in depth order:

| depth | char | name | matrix (tx, ty) | notes |
|---|---|---|---|---|
| 1 | 9 (shape, bounds -104.7,-60.5 → 142.3,140.5; bitmap 8, 247×201) | – | 0, 0 | floor / lift base art |
| 2 | 7 (empty sprite) | `shadowHolder` | 0, 18 | receives the car's shadow |
| 4 | 7 | `dirtHolder` | -79.7, 7 | receives the dirt swf |
| 6 | 7 | `backgroundWheelHolder` | 0, 18 | removed wheels (TireRemoval) |
| 8 | 6 (`LiftContainer` class; shape 5, bitmap 4, 105×86, bounds -44,4 → 61,90) | `liftContainer` | 0, 17 | the car is added here |
| 10 | 3 (`pole` class; bitmap 1, 30×121) | – | 59, -6 | tower in front of the car |

There is no `liftPart` and no `frontWheelHolder`. `WorkBay` treats both as optional (null).

### it_159.swf (Pole Lift): 105×119, `stop()` on frame 0, 4 frames

| depth | char | name | tx, ty |
|---|---|---|---|
| 1 | 10 (shape, bounds -105,16 → 143,142) | – | 0, 0 |
| 2 | 8 | `shadowHolder` | 0, 17 |
| 4 | 8 | `dirtHolder` | -79.7, 7 |
| 6 | 8 | `backgroundWheelHolder` | 0, 17 |
| 8 | 11 (mask shape, clipDepth 11, bounds 41.4,16 → 62,82.2) | – | -33.95, 0 |
| 9 | 7 (`LiftPart`; shape 6, bounds 10,67 → 30,111) | `liftPart` | -1.95, 17 |
| 12 | 8 | `frontWheelHolder` | 0, 17 |
| 14 | 4 (`LiftContainer`; shape 3, bounds -37,29 → 75,87) | `liftContainer` | 0, 17 |

`liftPart` (the piston) is masked by depth 8 and tweened together with `liftContainer`.

### 2.1 Rotation (`WorkBayFloorObj.turnVisual`)

`assetHolder` holds the `WorkBay`.

| rot | assetHolder.scaleX | assetHolder.x | car view |
|---|---|---|---|
| 0 | 1 | 0 | ISO_FRONT_VIEW |
| 1 | -1 | 70 | ISO_REAR_VIEW |
| 2 | 1 | 0 | ISO_REAR_VIEW |
| 3 | -1 | 70 | ISO_FRONT_VIEW |

When the car is first created, the view is `[0,3].includes(rot) ? ISO_FRONT_VIEW : ISO_REAR_VIEW`. A car that already exists is switched with `changeView(view, false)`.

Floor placement uses the normal floor-object formula (`Populator.addWorkBayFloorObj`): cell centre `((x+.5)·tileW, (y+.5)·tileH)` → `floorToLocalCoords` + `_dragFloorObjOffset`.

---

## 3. State machine

### 3.1 Initial state on load (`Populator.addWorkBayFloorObj`)

If `userItem.currentWorkerTask` is set:
- `elapsed = (serverNow − startDate)/1000`;
- `state = TaskStateManager.getState(elapsed, secondsToComplete, getPossibleDowntime(task, wt))`;
- `isExpired` → **STATE_DIRTY**;
- `isCompletedNotExpired` → **STATE_DONE**;
- otherwise **STATE_WORKING** and `setTimeLeft(secondsToComplete − elapsed, secondsToComplete)`;
- task ids NASCAR build / INDYCAR build / CAR_RESTORATION are forced to WORKING.

With no task: **STATE_EMPTY**. In every case `setAssetProps(wt.d, wt.l, wt.a)` is applied.

When the asset loads (`onAssetDisplay`), the code runs `new WorkBay(loader.content)`, then `onRegisterBay()`, then `setCar(stateType, userCar)`. Car-build tasks (`isCarBuild`) use `CarBuildHelper.createUserCarForWorkBay(carBuildId, stage)` and force WORKING. Task events that arrive before the asset has loaded are queued and replayed.

### 3.2 `WorkBay.setState(state)` (via `WorkBayEvent.SET_PARAMS`)

| state | lift | car | dirt |
|---|---|---|---|
| EMPTY | `setLiftLowered()` (instant y=16, shadow alpha 1) | `removeCar(true)` (die) | `removeDirt()`; dirtType = DIRT_NONE |
| DIRTY | `setLiftLowered()` | `removeCar(true)` | `showDirt()` |
| NEW | `raiseLift()`: only if useLift, tween 5 s | – | – |
| WORKING | if useLift, `setLiftRaised()` (instant y=-28, shadow alpha .5) | – | – |
| DONE | `lowerLift()`: always tweens 5 s to y=16 | – | `removeDirt()` |

- **`raiseLift`:** `TweenLite.to(liftContainer, 5, {y:-28, onComplete: dispatch LIFT_CHANGED_POSITION})`, `TweenLite.to(shadowHolder, 5, {alpha:.5})`, and `liftPart` (if present) tweened 5 s to y -28. The default ease is TweenLite's (Quad.easeOut).
- **`lowerLift`:** the same with y = 16 and shadow alpha 1. It runs even when useLift = false (no visible movement, because the lift is already at 16), and still fires LIFT_CHANGED_POSITION after 5 s.
- **Unused code:** `startLift` (`setTimeout(raiseLift, 1000)`) is never called. `finish()` (lower, then show dirt, then FINISHED) only listens for `WorkBayEvent.FINISH`, which nothing dispatches. `WorkBayFloorObj.onBayFinished` sends `SET_STATE`, which `WorkBay` does not listen for.

### 3.3 Dirt (`showDirt`, into `dirtHolder` at (-79.7, 7))

| dirtType | URL (`getDataURL`) |
|---|---|
| 1 | `items/dirt_dirt.swf` |
| 2 | `items/dirt_water.swf` |
| 3 | `items/dirt_oil.swf` |
| 4 | `items/dirt_skid.swf` |
| other (0, or 20 for task 33) | none |

- All four swfs are 100×60 at 24 fps, single frame.
- dirt / water / oil each have 6 shapes at identity.
  - Water fills are `#5aa9e6` at alpha .5 (×5) and `#bfe3ff` at alpha .35. Dirt and oil colours are not determined (no svgs in swflib).
  - Shape bounds: (0,61–52,87), (-7.8,62.3–20.8,76.6), (33.8,72.7–62.4,87), (23.4,60.35–46.8,72.05), (52,71.4–67.6,79.2), (10.08,65.54–31.92,76.46).
- skid: 2 shapes with bounds (-18.5,51.5–70.5,98.5), colour transform alpha multiplier .45.

### 3.4 Event flow during a task

1. **Assign** (`WorkerTaskAssignRequest.onResponse`, `es == 1`): `floorObj.setAssetProps(wt.dirtType, wt.useLift, wt.animType)`, then `floorObj.setCar(STATE_NEW)`, then `MissionTaskEvent.STARTED_WORKBAY_TASK_ID`.
   - `setCar(NEW)` dispatches SET_PARAMS → lift starts rising (5 s) if `l = 1`.
   - Then the customer car is created (§4) and drawn asynchronously. On `DRAWING_COMPLETE`, `workBay.setCar(car)` adds it to `liftContainer` at (0,0), so it rides the lift. `car.shadow` goes into `shadowHolder`.
   - `_removeTires` is true for workerTaskID 16, 19, 20, 29. If set, and the state is not DONE, the car plays `ANIM_TIRE_REMOVAL` with:
     - `animateWheelTip = (state == NEW && !car.wheelsTipped)`;
     - `ignoreActualWheelSize = (taskID == 20)`;
     - the bay's `frontWheelHolder` / `backgroundWheelHolder`.
   - Then `animateCar()`:
     - animType 11 (paint) and state NEW: `animator.initPaint(wt.secondsToComplete)` and state becomes WORKING.
     - State WORKING with paint: `updatePaint(secondsLeft, secondsToComplete)` from `setTimeLeft`, else `updatePaint()`.
     - State DONE and `!animator.isAnimating`: dispatch `CarAnimatorEvent.ANIMATE {animType, car}`. `WorkBayFloorObjMediator` re-dispatches it on the bus, and `RaceManagerMediator.animateCarIfRaceNotActive` re-dispatches it on `e.car` unless the racing screen is showing. `AnimatedCarDisplay.playAnimation` then calls `animate(animType)`, which `clearCurrent()`s and plays only if the anim id changed.
2. **Ready** (`UserWorkerTaskEvent.READY_TO_COLLECT` on the floor obj, from the tracker's `completeTask`): `state = DONE`, `workBay.setState(DONE)` (lift lowers over 5 s, dirt removed).
   - If `!useLift`, `animateCar()` runs immediately. With a lift it runs from `onLiftFinishedAnimation`, i.e. **after the 5 s lowering**.
   - Then the sound `SoundFXModel.ID_JOB_COMPLETE` plays.
   - So the "result" animation (sparkles, neon, hydraulics, …) plays on the finished car while it waits to be collected.
3. **Collect:**
   - `AbstractTaskTracker.onCollectResponse` dispatches `COLLECTED` → `state = DIRTY`: lift snaps down, the car is destroyed, and dirt for `dirtType` appears. The `CollectMoney` fly-up shows.
   - `initiateCleaning(false, …)` calls `finishCleaning` after **500 ms**. `WorkBayTaskTracker.finishCleaning` dispatches `CLEANED` → `state = EMPTY` (dirt removed).
   - Visible result: dirt flashes for 0.5 s, then the bay is empty.
4. **Expire** (home town, `SpoilableHomeTownWorkBayTaskTracker.setTaskAsSpoiled`): `WorkBayEvent.EXPIRED` → `setState(DIRTY)`: lift snaps down, car removed, dirt shown. The dirt stays until the expired task is cleaned through the tracker → `CLEANED` → EMPTY.
5. **Stop** (`workercancel` OK → `UserWorkerTaskEvent.STOPPED` → `TaskManager.stopTask` → `initiateCleaning(true, true, true)`): `finishCleaning` runs immediately → `CLEANED` → EMPTY. There is no dirt and no animation.

`die()` removes the dirt and the car and nulls the holders.

**Tutorial hint arrow:** `TutorialPointerArrow(DOWN)` at y = -100 inside the floor obj.

**Tracker anchor (`topCenter`):**
- x = hitBoundBox centre;
- y = car bounds y + first opaque row of `getPartBitmap(BODY_ALL)` (`getColorBoundsRect(0xFF000000, 0, false).y`) + 8.

`WorkBayTaskTracker.getLocationPoint` uses it when the bay has a car.

---

## 4. Customer car on the bay

- **Not from the street queue**, and **no drive-in animation**. The car simply appears on the lift when drawn.
- `createRandomCar(seed)` with `seed = floor(currentWorkerTask.startDate.getTime()/1000)`. If that is 0 or NaN, the seed is -1, which makes `getRandomFactoryCar` use `Math.random()*1e5`.
- The car is therefore deterministic per task start time and survives reloads.

`StaticData.getRandomFactoryCar(seed, winged=false, mastery=true, taskID)`:
1. `cars = carsList.filter(car.isPurchaseable)` (catalog `<c ip="1">`).
2. Mastery filter: keep cars with `carClassID (cl) <= 100 + workerTask(taskID).currentMasteryLevel`. The mastery level starts at 1, so mastery 1 allows classes ≤ 101.
3. `carID = cars[uint(seed % cars.length)].carID`. The catalog order is kept.
4. `constructFactoryCar(carID, seed)`:
   - `UserCar.CreateFromCar(carID)`, `graphicsID = 0`.
   - `paintColor = lookupCarColors(carID)` (catalog `<ccs><cc>` for that car, sorted by `carColorID` ascending) `[uint(seed % n)].color`.
   - For each category, in order HEADLIGHTS, BODY_KITS, HOOD_ACCESSORIES, HOODS, NEON_LIGHTS, TAILLIGHTS, TIRES, WHEELS, WINDOW_TINTS, WINGS: from the purchasable parts for this car (`carPartsList` with `carID == id && isPurchaseable`, in catalog order), take `parts[uint(seed % n)].carPartID` if any. It sets headlightsID, bodyKitID, hoodAccessoryID, hoodID, neonLightsID, taillightsID, tiresID, wheelsID, tintColorID and wingID.
- It is drawn as `new AnimatedCarDisplay(userCar, view, false)`.
- `SetCarInWorkbayProcess` (tutorial) instead uses `UserCar.CreateFromCar(57)` with STATE_NEW.

The street "customer car" queue (`CustomerCarsQueue`) is a separate system: traffic cars that link to friends' tasks, `QUEUE_LENGTH = 2`, slot step 170×85, `TIME_PER_POSITION` 1 s per slot (Linear), request delay `45000 − rand·30000` ms, honk timer `12000 − rand·2000` ms. It never moves a car into a bay.

---

## 5. Worker avatar

`AvatarWorkerManagerMediator` maps the events as follows:
- `ASSIGNED` → `assignWorker(task)` (fast = false);
- login `createWorkers` → `assignWorker(task, true)` (fast = true);
- `READY_TO_COLLECT` → `finishCurrentJob()`;
- `COLLECTED` / `STOPPED` → `wander()` (COLLECTED also runs `cleanedWorkbay` → wander);
- `SPOILED` → nothing (`taskSpoiled` is a no-op).

**`setWorkerTask` (work bay):**
- Target cell = **(bay.h + sizeH − 1, bay.v + sizeV − 1)**: the bay's far corner cell. For car tasks it is the same formula on the car floor obj.
- `job = WorkerTask.getJobForWorkerTaskID(id, gameSpace, floorObj)`.
- `elapsed < secondsToComplete` → `startJob(job, x, y, fast)`.
- Expired → `moveToAndProcess(x, y, fast, WALK, AvatarAnimationProcess(Idle))`.
- Completed, not expired → `startJob(job, x, y, true)` then `finishCurrentJob()`.
- An avatar not on the current floor is paused and hidden.

**`fast = true`** skips the run animation and teleports the avatar straight to the cell (`createPathAndMoveAvatar` places it, rotation = end rotation, or 180 if -1). Otherwise an A* path is built (`MoveToDestinationProcess`) with the movement speed below. The bay's `getWalkableCells` are made walkable temporarily while pathing: row `y−1` from h to h+sizeH−1, plus column `x−1` from v to y−1. All jobs use `TELEPORT_IF_NO_PATH_FOUND`.

**Animations** are `getSequenceAnimationName()` sequence names in the avatar 3D system. Frame counts are not determined here.

| class | sequence | speed |
|---|---|---|
| Run | `running` | 0.3 |
| Walk | `walk` | 0.85 |
| Idle | `idle` | |
| UseWrench | `fix2` | |
| Wash | `wash` | |
| WorkWithGun | `work_with_gun` | |
| WorkWithNothing | `work_with_nothing` | |
| WaveRag | `wave_rag` | |
| Dance1 | `dance1` | |
| Shoot | `shooting` | |
| Shoryuken | `shoryuken` | |
| HoldTrophy | `hold_trophy` | |
| Wave | `wave` | |
| WaveIceCream / EatIceCream | `wave_ice_cream` / `ice_cream` | |
| Pizza / WavePizza | `pizza` / `wave_pizza` | |
| WaveTaco / EatTaco | `wave_taco` / `taco` | |
| HoldMilk | `hold_milk` | |
| WaveMap / WaveLuggage | `wave_map` / `wave_luggage` | |

The units of "speed" (the `getMovementSpeed` passed to `MoveToDestinationProcess`) are not determined here.

### 5.1 Two job patterns

- **A `runToAndAnimate(anim, rot)`** (`AbstractAvatarJob`): run to the cell, then play `anim` with end rotation `rot`.
- **B `runToAndStartWalkingAround(anim)`** (`AbstractMoveAroundObjectAvatarJob`): run to the cell, then loop `GenericMoveAroundCarActionProcess`.
  - It pre-generates 8 random offsets. Each one is, by sequential `Math.random()` tests: 20% (0,0); else 50% (−floor(rand·3), 0); else (0, −floor(rand·4)).
  - Per cycle it walks (WALK, not fast) to `(h + off.x + sizeH − 1, v + off.y + sizeV − 1)`. End rotation is 180 for (0,0), 135 if off.x == 0, otherwise 225.
  - Then the loop process:
    1. Play `anim`.
    2. Then one of:
       - `rand < .3`: pause the animation, wait `5000 + floor(rand·15000)` ms, resume;
       - else `rand < .5`: pause, wait `2000 + floor(rand·5000)`, resume, play `anim` again, wait `3000 + floor(rand·12000)`;
       - else wait `4000 + floor(rand·12000)`.
    3. Go to the next offset (cyclic).
- **Finish (both):** rotate to 0 (face camera), then play the finish anim. It runs through `stopAllAndProcess`, so the avatar stays in place.

`CarShowAvatarJob` (task 1) runs `RagScrubActionProcess` with RUN: rotate 180, `wave_rag`, wait 10 s, next offset. It finishes with `hold_trophy`.

### 5.2 Job per workerTaskID (`getJobForWorkerTaskID`) and pattern

| ids | job | start | finish |
|---|---|---|---|
| 4, 11, 14, 48, 51, 55 | CarWash / CarWashAndWax / CarDetail | B `wash` | `wave_rag` |
| 5, 46, 47 | PaintJob | B `work_with_nothing` | `wave_rag` |
| 10 | InstallTint | B `work_with_nothing` | `wave_rag` |
| 27 | SmogCheck | B `work_with_nothing` | `wave_rag` |
| 12, 49, 58, 60 | EngineTune | B `fix2` | `wave_rag` |
| 13, 50 | OilChange | A `fix2`, rot 180 | rotate 0 + `wave_rag` |
| 2 | InstallDice | A `work_with_nothing`, 180 | `wave_rag` |
| 15 | InstallNavigationSystem | A `work_with_nothing`, 180 | `wave_rag` |
| 18, 54 | InstallAntennaBall | A `work_with_nothing`, 180 | `wave_rag` |
| 28, 52, 61 | InstallDVDSystem | A `work_with_nothing`, 180 | `wave_rag` |
| 16, 36, 38, 39, 42, 43, 66, 3001 | InstallHydraulicsSystem | B `fix2` | `dance1` |
| 17, 53 | InstallCarStereo | B `fix2` | `dance1` |
| 19, 35 | InstallTires | B `work_with_gun` | `dance1` |
| 20, 56 | MonsterTruckConversion | B `fix2` | `shoryuken` |
| 21, 57 | InstallWing | B `fix2` | `wave_rag` |
| 22 | InstallGraphics | B `fix2` | `wave_rag` |
| 23 | InstallSparkPlugs | B `fix2` | `fix2` |
| 24 | InstallBulletProofing | B `fix2` | `shooting` |
| 25 | HybridConversion | B `fix2` | `dance1` |
| 26 | InstallJetEngine | B `fix2` | `dance1` |
| 29, 62 | InstallSuspension | B `fix2` | `wave_rag` |
| 30 | InstallEjectionSeat | B `fix2` | `wave_rag` |
| 31 | InstallNeonLights | B `fix2` | `wave_rag` |
| 32, 59, 63 | InstallBodyKit | B `fix2` | `dance1` |
| 33 | InstallNitrous | B `fix2` | `dance1` |
| 1 | CarShow | rag scrub | `hold_trophy` |
| 3 / 6 / 7 / 8 | Deliver Pizza / IceCream / Milk / Tacos | A `pizza` / `wave_ice_cream` / `hold_milk` / `wave_taco`, rot 0 | `wave_pizza` / `ice_cream` / `wave` / `taco` |
| 34, 3000 | GoOnRoadTrip | A `wave_map`, 0 | `wave_luggage` |
| 37 | SendHelpToJapan | A `wave`, 0 | `wave` |
| 9, others | null | (no job) | |

---

## 6. Car result animations (`CarAnimation` subclasses)

Common base (`CarAnimation`):
- Particles: a `Timer(interval)` adds `AnimationParticle(type)` at a random opaque pixel of `_partBm` (inside `getColorBoundsRect(0xFF000000, 0xFF000000)`, up to 100 retries). The particle is removed when its movieclip reaches its last frame.
- Particle symbols (CarTownMain): `swcassets.car.Sparkle` 3473 (20 frames), `Leaf` 3469 (58), `Bullet` 3482 (8), `Note` 3465 (15), `MovieCloud` 3458 (45).

| class | behaviour |
|---|---|
| **Shine** (1–5, also 11 via playAnimation) | Overlay part bitmap, then SPARKLE particles every 300 ms. ALL → ALL_PARTS. BODY / PAINT → combined `*_NO_PAINT` parts + windshields. WINDSHIELDS. BODYKIT_ALL. WING_ALL. NEW_WHEELS → WHEELS_ALL. |
| **NewWheels** (6) | Sets `userCar.wheelsID` to one of 328, 1093, 278, 368, 453 (`round(rand·4)` index). On redraw it plays `Shine(ANIM_NEW_WHEELS)`. |
| **FloatingLeaves** (7) | LEAF over ALL_PARTS every 300 ms. |
| **BulletImpacts** (8) | BULLET over BODY_ALL every 50 ms. `impact.rotation = rand·(±90)`, `bounce.rotation = rand·(±45)`. |
| **DVDInstall** (9) | Windshields overlay with a colour matrix adding `rand·128` blue, re-randomised every `rand·300` ms. MOVIE_CLOUD every 1000 ms, `movieIcon.gotoAndStop(ceil(rand·6))`. |
| **StereoInstall** (10) | NOTE every 250 ms. Every 5th particle spawns a triplet: 3 notes, 150 ms apart, rotation `count·30−60`. Note frame `"note"+ceil(rand·5)`; singles get rotation `rand·(±30)`. A body blur (`TweenLite.from` blurY 15, 0.5 s) every 4th 100 ms tick. |
| **PaintJob** (11, work bay) | The painted body gets a grey `0xFF777777` primer layer (with shadows and highlights). `PaintBlotch` (3187) is ERASE-drawn at `PaintBrushPoints` positions spread over `secondsToComplete`: delay = total / totalIntervalReps · 1000 ms. On resume it fast-forwards the elapsed reps at 33 ms each. The car reveals its paint progressively over the task. |
| **NeonLightFlicker** (12) | Neon colour `getNeonColor(955 + ceil(rand·3))`. 33 ms timer: shadow glow (GlowFilter blur 10 + colour matrix +10% of rgb) on at ticks 1, 3, 5, 35, 37, 39 and off at 2, 4, 34, 36, 38. Restarts after 60. |
| **Hydraulics** (13) | Body + underbody rotate about the rear-wheel midpoint to +9° (front view) / −9° (rear) in 0.3 s Quint.easeOut. The front tires move (−0/−12 front view, −10/−12 rear) in 0.2 s after 0.1 s. After 250 ms they return over 1 s / 0.8 s Elastic.easeOut, then wait 550 ms and repeat. |
| **WindowTint** (14) | Windshields colourised `getTintColor(958 + ceil(rand·4))`, brightness .7, plus SPARKLE every 250 ms. |
| **TireRemoval** (15) | 4 wheel+tire bitmaps. Front and rear are at the car's coords; the far pair is offset (−70, −15)·sizeScale and rotated −120. They go into `frontWheelHolder` (front pair, if present) and `backgroundWheelHolder`. With `animateWheelTip`, after 1500 ms wheel1 tweens 1 s (Bounce.easeOut) to rotation −120, y + 15·scale, and wheel2 does the same with a 0.2 s delay. Otherwise they are set instantly. |
| **JetEngine** (16) | `JetEngineRear` 3190 (front view, behind) or `JetEngineFront` 3196 at coords `jet_engine`. `JetFlame` 3197 at (−35, −7), skew-jittered each frame. Rear view: tunnel colourised 0xFF6600 over 3 s and the flame fades in after 2000 ms (front view: 0 ms) to alpha .7 over .5 s. Off after 6 s (fade 1 s), on again after 3 s. |
| **NitrousPurge** (17) | `NitrousPurgeAnimation` 3224 at coords `nitrous`. `left_purge` / `right_purge` play, then repeat 2000 ms after the left one finishes. |
| **MonsterConversion** (18) | Sets `rideHeight = 2`, `tiresID = 650`, `wheelsID = 335` (redraw). |

### 6.1 Work-bay tasks with dirt / lift / anim (catalog `tt="2"`)

`d` = dirtType, `l` = useLift, `a` = animType, `mc` = minutes.

| id | name | d | l | a | mc |
|---|---|---|---|---|---|
| 4 | Car Wash | 2 | 0 | 1 | 5 |
| 46 | Wiper Fluid | 2 | 0 | 1 | 5 |
| 2 | Fuzzy Dice | 1 | 0 | 2 | 2 |
| 13 | Oil Change | 3 | 1 | 0 | 30 |
| 50 | Transmission Flush | 3 | 0 | 0 | 30 |
| 18 | Antenna Ball | 1 | 0 | 0 | 30 |
| 54 | Premium Antenna Ball | 1 | 0 | 0 | 30 |
| 11 | Wash n' Wax | 2 | 0 | 1 | 120 |
| 48 | Polish and Shine | 2 | 0 | 1 | 120 |
| 35 | New Tires | 4 | 1 | 6 | 120 |
| 15 | Nav System | 1 | 0 | 0 | 60 |
| 52 | Radar Detector | 1 | 0 | 0 | 60 |
| 23 | Spark Plugs | 1 | 0 | 0 | 60 |
| 58 | Ignition Coils | 1 | 0 | 0 | 60 |
| 31 | Neon | 0 | 0 | 12 | 60 |
| 27 | Smog Check | 0 | 0 | 0 | 240 |
| 60 | Engine Diagnostic | 0 | 0 | 0 | 240 |
| 19 | New Wheels | 4 | 1 | 6 | 240 |
| 55 | Wheel Refinishing | 4 | 0 | 6 | 240 |
| 14 | Car Detail | 2 | 0 | 1 | 480 |
| 51 | Clay Bar Detail | 2 | 0 | 1 | 480 |
| 20 | Monster Truck | 4 | 1 | 18 | 480 |
| 56 | Offroad Package | 4 | 0 | 18 | 480 |
| 21 | Wing Install | 1 | 0 | 5 | 600 |
| 57 | Rear Downforce | 1 | 0 | 5 | 600 |
| 5 | Paint Job | 1 | 0 | 11 | 720 |
| 47 | Paint Restoration | 1 | 0 | 11 | 720 |
| 24 | Bullet Proofing | 0 | 0 | 8 | 720 |
| 28 | DVD System | 0 | 0 | 9 | 720 |
| 61 | Entertainment Package | 0 | 0 | 9 | 720 |
| 10 | Window Tint | 1 | 0 | 14 | 1440 |
| 16 | Hydraulics | 3 | 1 | 13 | 1440 |
| 17 | Car Stereo | 1 | 0 | 10 | 1440 |
| 53 | Subwoofer | 1 | 0 | 10 | 1440 |
| 26 | Jet Engine | 0 | 0 | 16 | 1440 |
| 33 | Nitrous Install | 20 | 0 | 17 | 1440 |
| 12 | Engine Tune | 3 | 1 | 0 | 2880 |
| 49 | Engine Rebuild | 3 | 0 | 0 | 2880 |
| 29 | Suspension | 0 | 1 | 1 | 2880 |
| 62 | Coilovers | 0 | 0 | 1 | 2880 |
| 32 | Body Kit Install | 0 | 0 | 4 | 4320 |
| 63 | Aero Package | 0 | 0 | 4 | 4320 |
| 25 | Biofuel Upgrade | 0 | 0 | 7 | 4320 |
| 59 | Solar Panel | 0 | 0 | 7 | 4320 |

Car builds (36, 38, 39, 42, 43, 66, 3001; `icb = 1`, mc 32767) have `d = l = a = 0`.

---

## 7. Car tasks (worker next to a car, `CarFloorObj`)

- **Only car task with `a ≠ 0`:** id 1 Car Show (a = 1 SHINE_ALL, mc 1440). The worker uses `CarShowAvatarJob` (§5.1) at cell (h+sizeH−1, v+sizeV−1).
- **On assign:** `WorkerTaskAssignRequest` sets `userCar.currentWorkerTask` and dispatches `CarAnimatorEvent.ANIMATE {animType = wt.animType}` on `carFloorObj.carDisplay`.
- **On redraw** (`onCarDisplayComplete`), when the car has a task: `n = secondsToComplete − elapsed`. It animates if `(n > 0 && a != SHINE_ALL) || (n <= 0 && a == SHINE_ALL)`.
- **READY_TO_COLLECT:** dispatches ANIMATE with `ANIM_NONE`, which clears the current animation.
- **Caveat:** `CarFloorObj.turnVisual` builds `new CarDisplay(...)`, the base class. In this bundle only `AnimatedCarDisplay` registers the `CarAnimatorEvent.ANIMATE` listener. Whether car-task animations actually render on floor cars is therefore not determined; it may be a transpile name-resolution artefact.

---

## 8. Not determined

- Art for the colour-variant bays (276–287) and the dirt/oil/skid colours.
- Avatar sequence frame data and the movement-speed units.
- The exact `PaintBrushPoints.totalIntervalReps`.
- Whether `userItem.currentWorkerTask` is already set when `setCar(STATE_NEW)` runs on assign. `createRandomCar` needs it; `workers_jobs.md` §6 order suggests it is set before the RPC.
- The `CarDisplay` vs `AnimatedCarDisplay` question in §7.
