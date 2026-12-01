# Speaker Planner

A tool for planning speakers in a room. You draw the room, place speakers,
and it works out how loud each listener position will be, what delay each
speaker needs, and how much amplifier power it takes. At the end it prints
a worked sheet as a PDF.

This repository is a starting point, not a finished app. It runs, it has
tests, and it has almost no features. Building the features is your job,
with an AI assistant doing most of the typing.

## The real exercise

Anyone can ask an AI to "build a speaker calculator" and get something that
looks right. The skill is setting the project up so the result is right,
and so you can prove it. That means deciding things before the AI writes
code: what the formulas are, what the units are, what is out of scope, and
how you will check the answers.

## Getting started

You need Node 22 or newer, git, and Claude Code.

```bash
npm install
npm run dev      # open the address it prints
npm test         # run the tests
npm run check    # type check, lint and tests together
```

## Order of work

1. Read `docs/acoustics.md` and do the hand calculations on paper. Put
   your answers in `src/acoustics/hand-calculations.json`.
2. Write `CLAUDE.md`. It is an outline with questions at the moment.
   Answer them in your own words.
3. Work through `docs/milestones.md` one milestone at a time.

## Ground rules

- Plan first. Ask the AI for a plan, read it, and change it before it
  writes any code.
- One milestone at a time. Finish it, check it, commit it.
- The AI writes the tests. You own the test data. Every expected number
  lives in `src/acoustics/hand-calculations.json`, and every number in
  that file was worked out or checked by hand by one of you.
- The AI may read that file but never change it. If a test fails, the
  code gets fixed, not the data.
- Read the tests the AI writes. A test that checks the wrong thing passes
  just as happily as one that checks the right thing.
- If you cannot explain what a piece of code does, ask the AI to explain
  it before you move on.

## Icons

The project uses [Lucide](https://lucide.dev), a free open-source icon set,
through the `lucide-react` package. It is already installed.

- Browse and search every icon: https://lucide.dev/icons
- How to use it in React: https://lucide.dev/guide/packages/lucide-react

```tsx
import { Speaker } from 'lucide-react'

<Speaker size={20} aria-hidden="true" />
```

Icons that suit this app: `Speaker`, `User` (a listener), `Ruler`, `Timer`,
`Volume2`, `Thermometer`, `Upload`, `Printer`, `Plus`, `Trash2`, `Move`,
`Grid3x3`, `Headphones`, `Play`, `AudioLines`.

An icon on its own says nothing to a screen reader. A button that is only
an icon needs an `aria-label`. An icon next to text gets
`aria-hidden="true"`.

## What it could look like

`docs/screen-sketch.md` describes one possible layout for the main screen.
It is a starting point for your own design, not a specification.

## What is where

| Path | What it is |
| --- | --- |
| `CLAUDE.md` | Instructions the AI reads every session. You write this. |
| `docs/acoustics.md` | The formulas, a worked example and exercises. |
| `docs/milestones.md` | The build order and what "done" means for each step. |
| `src/acoustics/` | The maths. Pure functions with tests, no screen code. |
| `src/acoustics/hand-calculations.json` | The test data. You own it; the AI does not edit it. |
| `docs/screen-sketch.md` | One possible layout for the main screen. |
| `data/speakers.example.json` | Made-up speaker data to get started with. |
