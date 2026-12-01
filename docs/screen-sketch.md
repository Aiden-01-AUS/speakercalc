# Screen sketch

One possible layout for the main screen. Treat it as a conversation
starter: change anything you have a reason to change, and write the
decisions that matter into `CLAUDE.md`.

![Mockup of the main screen](screen-sketch.png)

## Layout

Three areas under a toolbar. On a narrow screen they stack.

- **Toolbar.** The project name, then actions: add speaker, add listener,
  import speaker data, simulate, print worked sheet. Air temperature sits
  here because it affects every delay time.
- **Speaker library (left).** The imported speaker models, each with its
  sensitivity and power. Click one to place it in the room.
- **Selected speaker (left, under the library).** Every placed speaker has
  its own model, power and role. Select one in the room to change them.
  A room can mix models: big speakers for the mains, small ones for the
  delays. The room shows each speaker's model and power beside its name.
- **Room (centre).** A top-down drawing to scale, with a grid in metres
  and the room's size along the edges. Main speakers, delay speakers and
  listeners use different shapes as well as different colours, so they
  can be told apart in a black and white printout.
- **Results (right).** For the selected listener: the level from each
  speaker, the combined level, and the delay time for each delay speaker
  with its working shown.

## Things to decide

- What does selecting something look like? What can you do to it?
- Where does the precedence offset get set: once for the room, or per
  delay speaker?
- How does a user know a speaker is being driven past its maximum power?
- What is on screen before any speaker has been placed?
