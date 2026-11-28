# Car Town: original design reference

Source: Anabel Sarango (Car Town UI artist from launch, July 2010), ArtStation project
"Car Town Facebook - UI/UX Garage Flow": https://anabelsarango.artstation.com/projects/gvPLK?album_id=574838

Her role, per the page: all UI icons and menus for launch; concepts for partner campaigns (Honda, Volkswagen,
Prius, NBC Back to the Future, Fast & Furious); the pipeline for car assets, environments and event add-ons;
environment layouts built from pre-rendered 3D props.

The images are the artist's work: use them as a style reference only, do not copy them into the game.

## What the three images show

1. **UI comps sheet** (early design)
   - Garage view, an indoor room: dark grey walls with posters, wood plank floor, red diner booth, vending machine,
     parked cars on yellow/black hazard-striped bays, cones. HUD as today: level gauge top left, coins + credits,
     Picture + settings top right.
   - Bottom bar: icon row (Edit Garage, Stats, Mail, Hire, Buy Cars, Car Show, Challenges), then friend cards with
     dark portrait squares, name, XP counter, "Invite Friends!" + GO! card first, yellow arrow to scroll.
   - Buy Car: big car render on a light grey-blue gradient, title in two lines ("'08 Aston Martin" / "Vantage"),
     class badge (green "A") + points, paint swatches, "XP Gain"; red pill "Back", sort dropdown + search, car strip
     with prices (coins / credits), page dots.
   - Car activity menu (per car): Race a Friend, Road Trip, Car Show, Deliver Pizza, each a round badge with
     XP / reward / cost and a GO! / Enter / Start button; "test drive" timer tag; Customize + Picture buttons.
   - Road Trip: car on a road, route map card ("Travel Time Remaining", "1/5 passengers", Stop), invite bubble
     with class badge and per-passenger earnings, five seats with "Pick up", "Post!" share, red "Home".
2. **Car Purchase Flow** chart: Main Garage → Showroom → {Car Info (name, stats, buy options) | Selection Nav
   (sort, search, scroll arrows) | Back}. Buy options → place inside garage → Confirm Purchase → "Congrats, share
   new car!". Dragging to the recycle bin cancels. (Matches the flow fixed in the HD drag patches.)
3. **Environment layouts**: the four town-racing spots, Lou's Diner, Tony's Pizza, the Coffee Place and the
   Drive-In ("Frontier" sign, giant popcorn "Refresh" stand, big screen with marquee lights).

## Event integrations (same artist)

### Back to the Future: Doc Brown's Garage
https://anabelsarango.artstation.com/projects/oqxRw?album_id=574842 — flow chart of the final design. An isometric
take on Doc's garage from the first film.

- Main Garage → GPS: select Doc Brown's Garage → loading screen → Doc Brown's Garage; GPS button returns home.
- Clickable props in the garage:
  - **Tutorial blackboard**: explains the "Go to the Future" job, the Mr. Fusion upgrade (Buy/Close) and the
    Flux Capacitor upgrade (Buy/Close).
  - **TV**: plays the DeLorean "Time Travel" animation and explains the "Time Travel" job.
  - **Guitar** (easter egg): the giant speaker explodes (the film's opening).
  - **DeLorean**: call to action to Buy or Upgrade the car.
- Game side: location ids 2 / 28 (Doc's Garage), `TYPE_BTTF_DOCS_LAB`, `backtothefuture` requests
  (TimeTravel, TimeTravelConvertCar).

### Fast Five
https://anabelsarango.artstation.com/projects/lYr4V?album_id=574842 — environment concepts + campaign UI.
New locations to explore and a campaign to unlock the bank-heist Dodge Chargers.

- **Rio street**: dense isometric street, brick and plaster buildings, outside stairs, posters, graffiti, overhead
  power lines and transformer poles, parked muscle cars; an NPC racer with a speech bubble ("race for pink slips?").
  Car Town and Fast Five logos on the key art.
- **Rio corner**: blue Brazilian road signs (BR-101, Av Santos Dumont), sidewalk trees, parked cars.
- **Dom's Garage interior**: concrete floor, tool wall, workbench, heist plan board on the wall, standing fan, two
  Chargers under restoration ("Link to Hideout Mission Progress" hotspots).
- Props were laid out so players can trigger races, see mission criteria and restoration progress.
- Game side: location ids 10 (Rio de Janeiro), 11 (Dom's Garage), 13 (Dom's Hideout),
  `TYPE_FAST_FURIOUS_DOMS_GARAGE`, `TYPE_FAST_FURIOUS_HIDEOUT`, pink-slip racing (`PopulateUserPinkSlipRacing…`).

### NASCAR Pro Championship
https://anabelsarango.artstation.com/projects/oqxR4?album_id=574838 — an event system built as a branding
platform for partners: modular series logos, the progression UI, trophy cases and props.

- **Logos**: "NASCAR Pro Championship presented by …" in three sponsor versions (Sprint, Sunoco, NASCAR.com), each
  with three track logos: Sprint 300 / 400 / 500, Sunoco 200 / 400 / 300, Inside NASCAR 300 / NASCAR.com
  RaceView 400 / NASCAR Nation 500. Oval badges, chequered-flag details, gold numbers; the frame stays the same
  and only the sponsor changes.
- **Race screen**: stock cars on a banked track with sponsor banners; a timing bar ("PERFECT!" in the middle),
  position and score counters, green round Start button, "How to play".
- **Race Grid popup**: track badge on top, "Track Achievements" (lap-time / first-place goals with point rewards),
  the player's sponsored car, driver list with avatars, green Race button.
- **Championship hub**: sponsor-yellow chequered background, the sponsored car (clickable), Sprint trophy case
  ("Grand Prize"), track-prize posters, "Leaderboard Medal Track Mission" wall, track-achievement badges along
  the top, "Fan Popularity" star counter, season countdown, bottom bar with Game Stats + car slots.
- **Win popup**: "Congratulations! You won the NASCAR Pro-Championship presented by Sprint!", champion trophy,
  trophy case, Share / Continue.
- Game side: hidden locations 5 (Daytona 500 Speedway) and 14 (Sunoco Pro-Championship); engine
  `TYPE_NASCAR_DAYTONA_GARAGE`, `TYPE_NASCAR_SOCIALSERIES_TRACK(_WITH_EMBEDDED_VIDEO)`, `TYPE_PRO_RACE_TRACK`,
  `DisplayNascarSocialSeries*` commands (intro, track selector, qualifying, race grid, race, results, trophy room,
  photoshoot, appearance, get sponsored), `GetNascarUSSDataRequest`, `GetNascarSocialSeriesPortKeyRequest`,
  16 `proracing` requests. Catalog switch `<nsss pk="0"/>` = no series running.

## Vehicle art production
https://anabelsarango.artstation.com/projects/1gbV8?album_id=574839 — how the cars were made: pre-rendered 3D
models, then 2D post-processing, with a pipeline (and small tools/scripts from the engineers) for adding new cars.

- **Look**: "chibi" versions of real cars: wheelbase shortened, body taller and rounder, oversized wheels and
  tyres, cabin and glass enlarged, details (grille, lights, badges) kept recognisable. Glossy paint, crisp
  reflections, soft studio light from the top-left, soft contact shadow, grey gradient backdrop in the renders.
- Examples shown: "Tacos Buenos" food truck (full custom livery, serving hatch on the roof), Ferrari F12,
  Mini Cooper in four paints (red / blue / yellow / white, each with matching stripes and white roof),
  Fisker Karma, Lamborghini Murciélago (key art).

How that shows up in our files (`cdn/data/6/cars/<carID>/`, `swflib/cdn/data/6/cars/<carID>/`):

- `ca_<id>_th.swf`: the thumbnail used in shops and lists.
- One folder per view: `angle/`, `front/`, `rear/`; inside, `basic/` plus body-kit variants (`bodykit_1`,
  `bodykit_2`), each also as a `.zip`.
- Each view is split into layers (pre-rendered PNGs inside converted SWFs):
  - `body.swf`: the paintable bodywork only. The player's paint colour (`pc`, from catalog `<ccs><cc cid id>RRGGBB`)
    is very likely applied to this layer at runtime (not yet confirmed in the engine code).
  - `body_np.swf`: the non-paintable parts: tyres, wheels, glass, chrome, lights, trim.
  - `shadow.swf`: the soft ground shadow.
  - Optional parts (`hood_np_1` etc.) placed by named coordinates; a missing coordinate is what the
    `[CT-V65] pieza sin coordenadas` debug message was about.
- Catalog: the car itself is `<cs><c id … p cp xp …/>`; colours `<ccs><cc>`; default parts `dwh`, `dt`, `dw`, `dbk`,
  `dho`, `dhl`, `dtl`, `dha`, `dg` (wheels, tyres, … as used by the local server when it creates a car).

So **adding a new car** means: render the chibi model for the three views, split each into `body` (neutral paint
so the tint works) + `body_np` + `shadow`, make a thumbnail, convert into the same SWF folder format, and add
`<c>` + `<cc>` rows to the catalog (served HD-only through the overrides). Check an existing car of the same type
first and copy its sizes and anchor points.

## Style notes (for new backgrounds, icons, popups)

- **Projection:** isometric, about 2:1, props pre-rendered in 3D then placed on flat lots; soft contact shadows.
- **Lots:** mid-grey asphalt with subtle texture and cracks, yellow parking lines, light concrete kerbs and
  sidewalks, trimmed green lawns, small round trees, wooden plank fences.
- **Buildings:** chunky toy-like proportions, strong readable silhouettes, one bold signature prop each (diner
  chrome + neon, pizza brick building with rooftop sign, coffee house green striped awnings, drive-in screen and
  popcorn stand). Signs carry the name.
- **Cars and people:** stubby "chibi" cars (big wheels, short bodies), saturated paint; tiny people in simple
  clothes scattered around.
- **Light:** even daylight, slightly warm. The drive-in is dusk-ish, with lamp cones on the fence posts.
- **Palette:** saturated but not neon, except accents (neon, marquee bulbs). Greys for ground, so cars pop.
- **UI:** light blue-grey glossy panels, rounded corners, dark navy outline; pill buttons in red (Back / cancel),
  green (Go / Buy / Done), navy round (GO!); condensed italic display font (DomDiagonal in our files); gauges
  for level and fuel; yellow arrows for scrolling.

## Features seen here that are hidden or missing in our build

- **Road Trip** (`roadtrip` requests: GetPassengers, JoinRoadTrip, StartRoadTrip): no server support yet.
- **Car Show** (`carshow` requests: CarShowGetList, CarShowVote): no server support yet.
- **Deliver Pizza** and the per-car activity menu: an early design; check the engine before assuming it exists.

See also `HIDDEN_CONTENT.md` (locations, adventures) and `locations/gemini/PROMPTS.md` (background prompts).
