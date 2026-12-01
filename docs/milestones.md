# Milestones

Work through these in order. Each one should end with something you can
see working, a passing `npm run check`, and a git commit.

For every milestone: ask the AI for a plan, read it, push back on anything
you do not understand or do not want, and only then let it write code.

## 0. Set up

- Clone the repository, run `npm install`, `npm run dev` and `npm test`.
- Do the hand calculations in `docs/acoustics.md` and enter your answers
  in `src/acoustics/hand-calculations.json`.
- Write `CLAUDE.md`.

Done when: every TODO in `CLAUDE.md` is replaced, and someone who was not
in the room could read it and know what you are building.

## 1. The maths, with no screen

Build the functions in `src/acoustics`: speed of sound, level at a
distance, combining levels, delay time and amplifier power.

- Put your hand calculations into `hand-calculations.json`. This is the
  test data. You own it and the AI does not edit it.
- Ask the AI to turn the `it.todo` lines in `acoustics.test.ts` into real
  tests that read their expected numbers from that file. Do this before
  any function exists.
- Read the tests. Check each one tests what its name says.
- Then ask the AI to write the functions.

If the AI suggests an extra case, work it out on paper first and add it
to the file only when you agree with the answer.

Done when: every test passes, every number in `hand-calculations.json`
has a name in `checkedBy`, the AI changed none of them, and you can
explain each function in one sentence.

## 2. A room and some speakers

A top-down view of a rectangular room. Set its width and length in
metres. Add speakers, drag them around, remove them.

Decide first: how do pixels on screen map to metres? What stops a speaker
being dragged outside the room?

Done when: you can build a room with two main speakers and one delay
speaker in under a minute, without instructions.

## 3. Speaker library

Each placed speaker has a model, chosen from a library. Load the library
from a JSON file the user picks, and set the power for each speaker.

Decide first: is the format in `data/speakers.example.json` right? What
does the app do with a broken file?

Done when: you can import a file with real speakers from a manufacturer's
spec sheet, and a bad file gives a clear message instead of a crash.

## 4. Level at listener positions

Add listener positions to the room. For each one, show the level from
every speaker and the combined total.

Done when: you set up exercise 1 from `docs/acoustics.md` on screen and
get the same number you calculated by hand.

## 5. Delay times

Mark speakers as main or delay. For each delay speaker, calculate the
delay time against a chosen listener position, with an adjustable
precedence offset and air temperature.

Done when: exercise 4 on screen matches your hand calculation, and
changing the temperature changes the answer the way you predicted in
exercise 5.

## 6. The worked sheet

A printable page: the room drawing, a table of speakers, and for each
listener and delay speaker the full working, formula then numbers then
answer. It lists the assumptions the model makes.

Done when: you print it to PDF, hand it to someone who has not seen the
app, and they can check one of the answers with a calculator.

## 7. Simulator

Two parts. Do either or both.

**See it.** Shade the room by predicted level, so loud and quiet areas
are visible and change live as speakers move.

Decide first: how fine is the grid? What colours, and what dB range do
they cover?

**Hear it.** A headphone demo using the browser's Web Audio API: one
sound for the main speaker, one for the delay speaker, with sliders for
delay time and level. Sweep the delay and listen for the moment the sound
stops seeming to come from one side and jumps to the other, and for the
moment it becomes an echo.

Done when: someone who has never heard of the precedence effect can find
it with the sliders and describe what they heard.
