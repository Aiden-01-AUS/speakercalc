# Acoustics reference

Everything the app calculates comes from the handful of ideas on this
page. Read it, do the exercises on paper, and keep your working. Your
answers go into `src/acoustics/hand-calculations.json` and become the
test data: the AI writes the tests, but it checks against your numbers.

## Decibels in one minute

Decibels (dB) describe ratios, not amounts. They compress a huge range of
sound power into numbers we can handle, and they roughly match how hearing
works.

| Change in level | What it takes | What you hear |
| --- | --- | --- |
| +3 dB | Double the amplifier power | Just noticeably louder |
| +6 dB | Four times the power, or half the distance | Clearly louder |
| +9 to +10 dB | Eight to ten times the power | About twice as loud |
| +20 dB | One hundred times the power | About four times as loud |

This is the gap between actual and perceived loudness. Going from 100 W
to 200 W sounds like a small step. To sound twice as loud you need
800 to 1000 W. It is also why mixing desk faders are marked in dB: equal
fader movements give equal steps in what you hear.

The power column is exact physics. The "what you hear" column is a
judgement people make, so it varies. Textbooks usually say 10 dB sounds
twice as loud; many audio engineers are taught 9 dB; experiments range
from about 6 to 10 dB.

### How loud is that?

Typical levels, rounded. Real ones vary a lot with distance, so treat
these as landmarks, not measurements.

| Sound | Level |
| --- | --- |
| Quietest sound you can hear | 0 dB |
| Quiet bedroom at night | 30 dB |
| Office | 55 dB |
| Conversation at 1 m | 60 dB |
| Busy road | 80 dB |
| Stadium crowd cheering | 100 dB |
| Rock concert near the front | 110 dB |
| Pain begins | 120 dB |

Workplace hearing rules are built around 85 dB averaged over a working
day, and every 3 dB above that halves the safe time. A level you plan
for an audience is a level someone has to stand in.

## 1. Speed of sound

Sound travels faster in warm air.

```
c = 331.3 + 0.606 × T
```

`c` is in metres per second and `T` is the air temperature in °C. Many
people just use 343 m/s, which is the answer for about 20 °C. Decide
which the app uses and write it in `CLAUDE.md`.

## 2. Level at a distance from one speaker

A spec sheet gives a speaker's **sensitivity**: the level it produces at
1 metre with 1 watt, for example "97 dB (1 W / 1 m)".

```
SPL = sensitivity + 10 × log10(power) − 20 × log10(distance)
```

Power is in watts and distance is in metres. The power term adds level as
you turn the amplifier up. The distance term takes level away as you walk
back: 6 dB for every doubling of distance. This is the inverse square law.

It treats the speaker as a point in open air with no walls. Real rooms
reflect sound, so real levels at the back are usually a little higher
than this predicts.

### Worked example

A speaker with 96 dB sensitivity, driven with 50 W, heard from 4 m.

```
10 × log10(50)  = 16.99
20 × log10(4)   = 12.04
SPL = 96 + 16.99 − 12.04 = 100.95 dB
```

## 3. Combining several speakers

You cannot add decibels directly. Two speakers at 95 dB each do not make
190 dB. Convert each level back to a power ratio, add those, and convert
back.

```
total = 10 × log10( 10^(L1/10) + 10^(L2/10) + ... )
```

Two equal levels come out 3 dB higher than one. A speaker that is 10 dB
quieter than another adds less than half a dB.

This is the right sum when the sounds arrive at slightly different times,
which is the normal case in a room. Two identical signals arriving at
exactly the same instant can add up to 6 dB. We use the formula above.

## 4. Delay time

Electricity is effectively instant. Sound is slow, about 3 ms per metre.
A listener at the back, standing near a delay speaker, hears that speaker
first and the main speakers at the stage noticeably later. It sounds like
an echo, and the voice seems to come from the nearby box instead of the
stage.

The fix is to hold back the signal to the delay speaker until the sound
from the stage has arrived.

```
delay (ms) = (distance from main − distance from delay speaker) ÷ c × 1000
             + offset
```

Both distances are measured to the same listener position.

### The offset, and why "slightly after" matters

When the same sound reaches you from two directions within about 30 ms,
your brain fuses them into one sound and places it where the first
arrival came from. This is the precedence effect, also called the Haas
effect.

So we add a small offset, typically 10 to 20 ms, to make the delay
speaker arrive just after the stage sound. The audience then hears the
sound as coming from the stage, even though most of the level they are
getting is from the speaker beside them. Too little offset and the image
jumps to the nearby speaker. Too much and it turns back into an echo.

## 5. Amplifier power for a target level

Rearranging the formula in section 2:

```
power = 10 ^ ( (target SPL − sensitivity + 20 × log10(distance)) ÷ 10 )
```

Music and speech have peaks well above their average level, so systems
are specified with headroom: spare level above the target. Decide whether
the app adds headroom, and how much.

## Hand calculations

Do these on paper with a calculator. Round dB and ms to one decimal place.

1. A speaker has 97 dB sensitivity and is driven with 100 W. What is the
   level 8 m away?
2. Same speaker and power. What is the level at 16 m? What is the
   difference from question 1, and why?
3. A listener gets 95 dB from one speaker and 95 dB from another. What is
   the total? What if the second speaker only gives 85 dB?
4. The main speakers are 20 m from a listener. A delay speaker is 5 m from
   the same listener. It is 20 °C and you want a 15 ms offset. What delay
   time do you set?
5. Repeat question 4 for an outdoor gig on a 35 °C day. Does the delay
   get longer or shorter? Would anyone notice?
6. A speaker driven with 100 W is not loud enough. The client wants it to
   sound twice as loud. How much power is that? Is there a cheaper way to
   get the same result?
7. Using the EX-12 in `data/speakers.example.json`, what level does it
   produce at 1 m at full continuous power? Compare that with the max SPL
   on its spec line.
