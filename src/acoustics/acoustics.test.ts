import { describe, it } from 'vitest'

/**
 * Milestone 1 starts here.
 *
 * The AI writes these tests. You own the numbers they check against.
 *
 *   1. Do the hand calculations in docs/acoustics.md on paper.
 *   2. Put your answers in hand-calculations.json, with your name in
 *      checkedBy. That file is the test data, and the AI must not edit it.
 *   3. Ask the AI to turn the list below into real tests. Every expected
 *      number must be read from hand-calculations.json, never typed into
 *      the test.
 *   4. Read the tests it wrote. Does each one check what its name says?
 *      Run `npm test` and watch them fail, because no functions exist yet.
 *   5. Only then ask the AI to write the functions that make them pass.
 *
 * A case whose expected value is still null must fail, not be skipped.
 * Compare using the tolerance in hand-calculations.json. Nobody can hear
 * 0.01 dB, so the tests should not care about it either.
 *
 * Some tests below are rules, not numbers ("drops by about 6 dB when the
 * distance doubles"). Those need no data, but check the rule is one you
 * agree with.
 *
 * See geometry.test.ts for what a finished test looks like.
 */

describe('speed of sound', () => {
  it.todo('matches the value you chose for 20 °C')
  it.todo('is faster on a 35 °C day')
})

describe('SPL at a distance from one speaker', () => {
  it.todo('matches the worked example')
  it.todo('matches exercises 1, 2 and 7')
  it.todo('drops by about 6 dB when the distance doubles')
  it.todo('rises by about 3 dB when the power doubles')
  it.todo('does something sensible at 0 m (decide what, write it in CLAUDE.md)')
})

describe('combining several speakers', () => {
  it.todo('matches exercises 3a and 3b')
  it.todo('one speaker on its own is unchanged')
})

describe('delay time', () => {
  it.todo('matches exercises 4 and 5')
  it.todo('includes the precedence offset')
  it.todo('gets shorter on a hot day')
  it.todo('is never negative')
})

describe('amplifier power for a target SPL', () => {
  it.todo('matches exercise 6')
  it.todo('needs ten times the power for 10 dB more')
})
