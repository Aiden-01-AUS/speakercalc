# CLAUDE.md

<!--
This file is read by the AI at the start of every session. Whatever is in
here, it will follow. Whatever is missing, it will guess.

Right now it is an outline. Each section has questions. Answer them in
your own words, then delete the questions. Aim for about one page: short,
specific instructions work better than long ones.

Sections marked DONE are facts about this repository and are filled in.
-->

## What we are building

<!--
Two or three sentences. What does the tool do? Who uses it? What do they
walk away with at the end?
-->

TODO

## Commands (DONE)

- `npm run dev` starts the app locally.
- `npm test` runs the tests once. `npm run test:watch` re-runs on save.
- `npm run check` runs the type check, the linter and the tests. Run this
  before saying a task is finished.

## Tech choices (DONE)

- React and TypeScript, built with Vite. Tests use Vitest.
- No backend and no database. Everything runs in the browser.
- The room is drawn with SVG.
- The PDF comes from the browser's print dialog and a print stylesheet.
- Icons come from `lucide-react`. Do not add another icon library, and
  do not use emoji as icons.
- Ask before adding any new dependency.

## Where code goes

<!--
The scaffold keeps all the maths in src/acoustics as pure functions:
numbers in, numbers out, no React.

- Why is that worth making a rule? What goes wrong if the maths ends up
  inside the screen components?
- Write the rule as an instruction the AI cannot misread.
- Where should screen components live? Where does speaker data live?
-->

TODO

## Units and conventions

<!--
The AI will mix units if you let it.

- What unit for distance? For time? For level? For power? For temperature?
- Where is the room's origin (0, 0), and which way do x and y run?
- How many decimal places do we show on screen for dB, ms, metres, watts?
- Australian or American spelling in the interface?
-->

TODO

## The acoustics rules

<!--
The most important section. If the formulas are not written here, the AI
will pick its own, and they will look convincing.

For each one, write the formula and one line on what it means. Use
docs/acoustics.md and your hand calculations.

- Speed of sound. Which formula or value are we using? Pick one.
- SPL at a distance from one speaker.
- Combining the level from several speakers.
- Delay time for a speaker, including the precedence offset. What is our
  default offset in ms?
- Amplifier power for a target SPL. Do we add headroom? How much?
- What should happen at 0 m, or with 0 W?
-->

TODO

## Assumptions and what is out of scope

<!--
Every model simplifies. List what ours ignores, so the AI does not try to
build it and so the printed sheet can be honest about it.

- Do we model walls reflecting sound? Reverb?
- Do speakers radiate equally in all directions, or do we use coverage
  angles?
- Is the room always a rectangle?
- Is height included, or is it a flat top-down view?
- What should the AI say if asked to build something on this list?
-->

TODO

## Speaker data

<!--
- What fields does a speaker model have? Look at
  data/speakers.example.json and decide whether to keep, change or add.
- A model (from the library) and a placed speaker (in the room) are
  different things. What does each one store? Each placed speaker picks
  its own model and power.
- What happens when an imported file is missing a field or has a silly
  value, such as a sensitivity of 900 dB?
-->

TODO

## How we work

<!--
Tell the AI how you want it to behave.

- Should it write code straight away, or show a plan first?
- How big should one change be?
- The AI writes the tests, but you own the test data in
  src/acoustics/hand-calculations.json. Write that as a rule. Is the AI
  allowed to edit that file? To type an expected number straight into a
  test?
- What should it do when a test fails: change the code, or the data?
- What should it do when it thinks one of your numbers is wrong?
- If it wants a test case that is not in the file, what happens first?
- What should it do when it is unsure about the physics?
- When should it stop and ask you a question?
-->

TODO

## Definition of done

<!--
A checklist the AI must meet before it tells you something is finished.
Think about: tests, `npm run check`, whether you have seen it working in
the browser, and whether the change matches the current milestone only.
-->

TODO
