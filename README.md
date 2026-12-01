# Speaker Planner

A tool for planning speakers in a room. You draw the room, place speakers,
and it works out how loud each listener position will be, what delay each
speaker needs, and how much amplifier power it takes. At the end it prints
a worked sheet as a PDF.

This repository is a starting point, not a finished app. It runs, it has
tests, and it has almost no features. Building the features is your job,
with an AI assistant doing most of the typing.

## The problem it solves

At a big event the main speakers sit at the front, beside the stage. The
people at the back are a long way from them, so it is too quiet there. The
fix is to add more speakers part way down the room, called **delay
speakers**.

That creates a new problem. Sound is slow, about 3 milliseconds per metre.
Someone at the back hears the speaker beside them first and the stage
speakers a moment later, which sounds like an echo. So the signal to each
delay speaker is held back by just the right amount. Working out that
amount, and how loud everything will be, is what this app does.

The audio crews who set up conferences, concerts and festivals do these
sums on every job. This app does them for you and shows the working, so
someone can check it.

## The real exercise

Anyone can ask an AI to "build a speaker calculator" and get something that
looks right. The skill is setting the project up so the result is right,
and so you can prove it. That means deciding things before the AI writes
code: what the formulas are, what the units are, what is out of scope, and
how you will check the answers.

## Getting started

You need Node 22 or newer, git, Claude Code and a GitHub account.

First, **fork** this repository: open
https://github.com/andrewyager/speakercalc and press **Fork**. That makes
your own copy on GitHub, which you can push your work to. Then copy your
fork's address from its green **Code** button and clone it:

```bash
git clone https://github.com/YOUR-USERNAME/speakercalc.git
cd speakercalc
npm install
npm run dev      # open the address it prints
npm test         # run the tests
npm run check    # type check, lint and tests together
```

If you use `nvm`, run `nvm use` in this folder to pick the right Node
version. The version is in `.nvmrc`.

When `npm run dev` is running, the page reloads every time you save a file.
Press `Ctrl+C` in the terminal to stop it.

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

## Working with Claude Code

Start it from this folder by typing `claude` in the terminal. It reads
`CLAUDE.md` at the start of every session, which is why that file matters
so much.

Some habits that help:

- **Ask for a plan.** "Plan milestone 1. Don't write any code yet." Read
  the plan. Say what you want changed.
- **Ask small.** One feature at a time is easier to check than five.
- **Ask why.** "Explain this function line by line" or "Why did you pick
  that formula?" are good questions, not slow ones.
- **Check the numbers yourself.** Put a case from your paper working into
  the app and see if it agrees. If it doesn't, find out which one is wrong
  before you fix anything.
- **Commit when it works.** If the next change goes badly, you can go back.
- **Start fresh when it gets muddled.** A long conversation can drift.
  Type `/clear` and start again; `CLAUDE.md` carries what matters.

## Saving your work with git

git keeps a history of your project. Each saved point is a **commit**.

```bash
git status                 # what has changed
git diff                   # the changes themselves
git add .                  # mark everything to be saved
git commit -m "Add the delay time function"
git push                   # copy your commits up to your fork on GitHub
```

A commit is saved on your computer. `git push` copies it to your fork, so
it is backed up and others can see it. Push at the end of each milestone.

Write the message as what the commit does, starting with a verb: "Add",
"Fix", "Change". You can also ask Claude Code to commit for you, but read
the message it writes.

## Words you will meet

| Word | Meaning |
| --- | --- |
| dB (decibel) | A way of comparing levels. +3 dB is double the power. |
| SPL | Sound pressure level: how loud it is at a point, in dB. |
| Sensitivity | How loud a speaker is 1 m away when given 1 watt. |
| Main speakers | The speakers at the front, beside the stage. |
| Delay speaker | A speaker further down the room whose signal is held back. |
| Delay time | How long a delay speaker's signal is held back, in ms. |
| Precedence (Haas) effect | We hear sound as coming from where it reached us first. |
| Headroom | Spare level kept in reserve for loud peaks in music or speech. |
| ms | Millisecond, one thousandth of a second. |
| Pure function | A function whose answer depends only on its inputs. Easy to test. |
| Test | A small program that checks another piece of code gives the right answer. |

`docs/acoustics.md` explains the sound side properly.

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
| `docs/screen-sketch.md` | One possible layout for the main screen. |
| `src/App.tsx` | The app's main screen. Screen code starts here. |
| `src/acoustics/` | The maths. Pure functions with tests, no screen code. |
| `src/acoustics/geometry.ts` | A finished example to copy the style of. |
| `src/acoustics/hand-calculations.json` | The test data. You own it; the AI does not edit it. |
| `data/speakers.example.json` | Made-up speaker data to get started with. |

## When something goes wrong

- **`npm` or `node` is not found.** Node is not installed, or the terminal
  was open before you installed it. Close the terminal and open a new one.
- **Errors after pulling new changes.** Run `npm install` again.
- **The page is blank.** Open the browser's developer tools (F12) and look
  at the Console tab. Copy the red error into Claude Code.
- **A test fails.** Read the message: it says what was expected and what
  came back. Decide whether the code or your paper working is wrong before
  changing anything.
- **`npm run check` fails on the type check.** TypeScript has found a
  mismatch, such as a number where text was expected. The first error is
  usually the one to fix.
- **You are stuck.** Ask Claude Code to explain the error in plain words,
  then ask your supervisor.
