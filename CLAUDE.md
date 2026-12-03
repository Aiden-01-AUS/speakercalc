# CLAUDE.md

## What we are building

A speaker placement calculator and simulator that runs in a web browser.
The user places main and delay speakers in a stadium (160 m wide × 118 m
long by default, the size of Accor Stadium), adds listener positions, and the app works out the SPL at each
listener, the delay time for each delay speaker and the amplifier power
needed. It also simulates what a person hears at different spots in the
room. It is for audio crews planning events. They leave with a printed
worked sheet (PDF) that shows every formula and number, so someone else can
check it with a calculator.

## Commands (DONE)

- `npm run dev` starts the app locally.
- `npm test` runs the tests once. `npm run test:watch` re-runs on save.
- `npm run check` runs the type check, the linter and the tests. Run this
  before saying a task is finished.

## Tech choices (DONE)

- React and TypeScript, built with Vite. Tests use Vitest.
- No backend and no database. Everything runs in the browser.
- The room is drawn with SVG (the flat plan, also on the printed sheet).
  The 3D view uses three.js, loaded only when it is switched on; its code
  lives in `src/components/three/`. Like every screen component it does
  no acoustics maths.
- The PDF comes from the browser's print dialog and a print stylesheet.
- Icons come from `lucide-react`. Do not add another icon library, and
  do not use emoji as icons.
- Ask before adding any new dependency.

## Where code goes

- All acoustics maths lives in `src/acoustics/` as pure functions: numbers
  in, numbers out. No React, no DOM, no state, no rounding for display.
  Each file has a `.test.ts` beside it. Follow the style of `geometry.ts`,
  with units in the doc comment.
- Screen components never do acoustics maths themselves. They call
  functions from `src/acoustics/`. This keeps the maths testable against
  our hand calculations, and means the screen and the printed sheet always
  show the same answer.
- App state (room, placed speakers, selection) lives in `src/model/`: types
  plus a pure reducer, tested like the maths. No React there either.
- Browser audio (the Web Audio headphone demo) lives in `src/audio/`. It
  takes its numbers from `src/acoustics/` and does no acoustics maths itself.
- Screen components go in `src/components/`. `src/App.tsx` holds the top
  level.
- Example speaker data is in `data/`. Users import their own speaker
  library as a JSON file at runtime.

## Units and conventions

- Distance in metres (m), time in milliseconds (ms), level in dB SPL,
  power in watts (W), temperature in °C, speed of sound in m/s.
- Put the unit in variable and field names, e.g. `distanceM`, `delayMs`,
  `powerW`, `sensitivityDb`, `temperatureC`.
- Origin (0, 0) is the bottom-left corner of the room seen from above.
  x runs across the width, y runs along the length.
- **Stage (agreed):** any shape with straight edges (a polygon of 3 or more
  corners), 40 m × 40 m rectangle in the middle by default, with the
  audience all round it. The user can start from a shape (rectangle, round
  with 24 corners, thrust, L-shape), drag corners, add a corner halfway
  along an edge and remove corners (down to 3); edges may not cross. Width,
  depth and centre (of the rectangle round it) stretch or move the whole
  shape. The stage can turn round the middle of the rectangle round it
  (positive degrees clockwise seen from above, like aim; 15° steps with
  snap on); speakers on it turn with it, aim included, and a turn that
  would push a corner through a wall is refused. Spots on the stage or
  within 3 m of any edge are not seats: the coverage score and best delay
  leave them out. The user adds a main or a delay (separate buttons, any number of each). Mains 1 to 4 appear on the
  stage edge at its front, back, left and right, in line with the middle of
  the rectangle round it; later mains go beside the front one, 2 m further
  out each time, left then right. Delays appear halfway between the back of
  the stage and the back wall. Speakers on the stage (inside it or on an
  edge) move with it: on an edge they keep their share of the way along
  that edge; inside, their place in the rectangle round it. Everything else
  stays put. Plans saved before this (plan file version 1) keep a stage
  along the front wall, full width and 3 m deep; versions 2 and 3 saved a
  rectangle, read as 4 corners.
- **Stage height (agreed):** the stage top is 0 to 5 m above the floor,
  0 m by default. Every height is still measured from the floor, so no
  formula changes. Speakers stand on what is under them: a speaker on the
  stage can't be below its top; one moved onto or off the stage (or with
  the stage moved under it) keeps its height above what it stands on, and
  raising or lowering the stage takes the speakers on it with it. A new
  speaker on the stage starts 2.5 m above its top. The stage doesn't
  block, absorb or reflect sound. Plans before version 5 have a 0 m stage.
- Height (z) is metres above the floor.
- Calculate at full precision and round only for display. Show metres to
  2 decimal places, dB and ms to 1 decimal place and watts as whole numbers.
- Use Australian spelling in the interface: metre, colour, centre.

## The acoustics rules

Use these formulas and no others. If something needs a formula that isn't
here, propose it and wait for approval first (see "How we work").

- **Speed of sound:** `c = 331.3 + 0.606 × T` (m/s, T in °C). The default
  temperature is 20 °C, which the user can change.
- **SPL from one speaker:**
  `SPL = sensitivity + 10 × log10(power) − 20 × log10(distance)`.
  This is the inverse square law, so level drops 6 dB per doubling of
  distance.
- **Combining speakers:** `total = 10 × log10(Σ 10^(Li/10))`. Never add
  dB directly. Two equal levels give +3 dB.
- **Delay time:**
  `delay = (distance from main − distance from delay speaker) ÷ c × 1000 + offset`.
  Both distances are measured to the same listener. The default precedence
  (Haas) offset is **15 ms**, which the user can change. A delay is never
  negative: if the formula gives less than 0 ms, use 0 ms and flag it, so
  the screen can warn that the delay speaker is too far from the listener
  compared with the main speakers.
  The main distance is to the main speaker **nearest** the listener (its
  sound arrives first). There is one offset for the whole room. Limits:
  air temperature −20 to 50 °C, offset 0 to 50 ms.
- **Best delay (agreed):** one setting per delay speaker. It covers the
  seats (audience area, or the whole room if none; 1.2 m ear height)
  where it is the loudest single speaker. Best delay = the delay formula at
  the covered spot with the largest arrival gap (largest gap + offset). At
  each covered spot it arrives (setting − gap) ms after the main; warn if
  that is over **30 ms** (echo risk).
- **Amplifier power for a target SPL:**
  `power = 10 ^ ((target SPL + headroom − sensitivity + 20 × log10(distance)) ÷ 10)`.
  Default headroom is **10 dB**, which the user can change. Headroom 0
  gives the bare physics; exercise 6 is tested that way.
- **Twice as loud** means +10 dB, which is ten times the power.
- **Edge cases:** distances under 1 m are treated as 1 m. A speaker at 0 W
  gives no output and is left out of the combined total, rather than
  returning −∞.
- **Speaker limits:** if the set power is above the model's rated
  continuous power, or the predicted SPL at 1 m is above its max SPL, show
  a warning but still allow it.

- **Loudness map:** the combined level at the centre of each grid square
  (0.25 to 5 m, the finest that stays under 4000 squares). Shown in 5 bands
  of 3 dB in one-hue blue, counting down from the level 90% of the room is
  quieter than; louder spots share the top band.
- **Coverage score:** the combined level at the centre of each grid square
  in the audience area that is a seat (same grid rule as the map, at 1.2 m
  ear height). Spread = loudest − quietest. Even ≤ 6 dB, Fair ≤ 10 dB,
  Uneven above. The audience area defaults to the whole room.

## Assumptions and what is out of scope

- **Naming:** the interface calls the space a **stadium**. The code still
  calls it the room (`room`, `RoomView`, `resizeRoom`); keep those names.
- The room is always a rectangle. Non-rectangular rooms are out of scope.
  If asked to build one, say it is out of scope and ask before going on.
- **Height (agreed):** every speaker and listener has a height above the
  floor (defaults: speakers 2.5 m, listener ears 1.2 m seated; limits 0 to
  20 m). Every distance is 3D: √(Δx² + Δy² + Δz²). The loudness map is
  worked out at 1.2 m ear height.
- **Coverage angles (agreed):** each speaker's level gets an off-axis loss
  `−6 × [ (θh ÷ (H/2))² + (θv ÷ (V/2))² ] dB`, never below **−20 dB**.
  H and V are the model's horizontal and vertical coverage angles; θh is
  how far the listener is to the side of the aim seen from above (0 to
  180°), θv how far above or below the tilt. So 0 dB straight ahead and
  exactly −6 dB at the coverage edge (the spec-sheet definition). The
  square-law curve and the −20 dB floor are our modelling choices.
  Aim 0° points along +y, 90° along +x; tilt 0° is level, negative is
  down (limits −90 to 90°). New speakers point away from the middle of
  the stage, level. Every level in the app includes this loss.
- In scope, but no agreed formula yet: **reflections and reverb** (off
  the stands, ground and roof). Write out the formula, the source it comes
  from and one worked example, then wait for approval before writing code.
  Until then the model is open air (free field). The printed sheet must
  list what is and is not modelled.

## Speaker data

- A **speaker model** (from the library) has these fields: `id`,
  `manufacturer`, `model`, `description`, `sensitivityDb`,
  `powerContinuousW`, `maxSplDb`, `impedanceOhms`,
  `coverageHorizontalDeg`, `coverageVerticalDeg`. This is the format in
  `data/speakers.example.json`.
- A **placed speaker** (in the room) stores its own `id`, the `modelId` it
  uses, its position (`x`, `y`), its `heightM`, its `powerW`, its role (`main` or
  `delay`), its `aimDeg` and its `tiltDeg`. Each placed speaker picks its
  own model, power and aim.
- A new speaker starts at 1/10 of its rated continuous power (10 dB below
  full, matching the default headroom). Mains start with the model that has
  the highest max SPL, delays with the lowest rated power. The user changes
  either freely. 0 W means the speaker is off.
- **Import:** importing adds to the library; a model with the same `id` as
  one already there replaces it. Check every speaker in the file. Import the valid ones, skip
  any with a missing field or a value outside a sensible range (e.g.
  sensitivity outside 70–120 dB, or power ≤ 0; the full ranges are
  `NUMBER_RULES` in `src/model/speakerLibrary.ts`), and show a clear list of
  which speakers were skipped and why. A broken file must never crash the
  app.

## Saving plans

- The plan autosaves in the browser (`localStorage`) and can be saved and
  opened as a JSON plan file. Loading checks everything like the speaker
  importer does: it keeps what is good, fixes or skips the rest, and lists
  what it changed. A bad file never replaces the current plan.
  `src/model/planFile.ts` holds the format; change its `version` if the
  format changes.

## How we work

- Plan first. For each task, show a short plan and wait for my OK before
  writing code.
- Keep changes small: one milestone from `docs/milestones.md`, or one
  feature within it, at a time. Don't start the next milestone unasked.
- You write the tests. We own the test data. Every expected number comes
  from `src/acoustics/hand-calculations.json`.
  - Never edit `hand-calculations.json`.
  - Never type an expected number straight into a test.
- When a test fails, fix the code, not the data.
- If you think one of our numbers is wrong, or you are unsure about the
  physics, stop. Show your working and ask. Don't guess, and don't work
  around it.
- If you want a test case that isn't in the file, suggest the inputs. We
  work it out on paper and add it ourselves.
- Also stop and ask before adding a dependency, changing a formula or
  default in this file, or building anything listed as out of scope.
- Commit after each change, once `npm run check` passes. One change per
  commit. Write the message as what the commit does, starting with a verb
  ("Add", "Fix", "Change"), e.g. "Add the delay time function". Don't
  push unless asked.

## Definition of done

Before saying a task is finished:

- [ ] `npm run check` passes (types, lint, tests).
- [ ] New maths has tests, and they read their expected values from
      `hand-calculations.json`.
- [ ] `hand-calculations.json` is unchanged.
- [ ] The change covers the current milestone or task only.
- [ ] You've said what to try in the browser (`npm run dev`) to see it
      working.
- [ ] Any new assumption or limitation is listed for the printed sheet.
- [ ] The change is committed with a clear message.
