import { describe, expect, it } from 'vitest'
import handCalculations from './hand-calculations.json'
import { distance3d, offAxisAngles } from './geometry'
import {
  COVERAGE_EDGE_DB,
  OFF_AXIS_FLOOR_DB,
  TWICE_AS_LOUD_DB,
  amplifierPowerW,
  arrivalGapMs,
  combineLevelsDb,
  dbToAmplitude,
  delayTime,
  offAxisLossDb,
  distanceLossDb,
  powerGainDb,
  powerForLevelIncreaseW,
  speedOfSound,
  splAtDistanceDb,
  wavefrontRadiusM,
} from './acoustics'

/**
 * Every expected number comes from hand-calculations.json. None is typed
 * into this file. Rule tests ("about 6 dB when the distance doubles") use
 * the rule from docs/acoustics.md, not a case from the data.
 */

interface HandCase {
  id: string
  inputs: Record<string, number | number[]>
  expected: Record<string, number | null>
  checkedBy: string | null
}

const data = handCalculations as unknown as {
  tolerance: { db: number; ms: number; metresPerSecond: number; w: number }
  cases: HandCase[]
}
const tol = data.tolerance

function getCase(id: string): HandCase {
  const found = data.cases.find((c) => c.id === id)
  if (!found) throw new Error(`No case "${id}" in hand-calculations.json`)
  return found
}

/** The expected value, failing (not skipping) if it has not been filled in. */
function expected(c: HandCase, key: string): number {
  const value = c.expected[key]
  if (value === null || value === undefined) {
    throw new Error(`Case "${c.id}" has no expected ${key} yet. Fill it in by hand.`)
  }
  return value
}

function input(c: HandCase, key: string): number {
  const value = c.inputs[key]
  if (typeof value !== 'number') throw new Error(`Case "${c.id}" has no numeric input ${key}`)
  return value
}

function levels(c: HandCase): number[] {
  const value = c.inputs.levelsDb
  if (!Array.isArray(value)) throw new Error(`Case "${c.id}" has no levelsDb input`)
  return value
}

/** Passes when actual is within tolerance of expected. */
function expectWithin(actual: number | null, want: number, tolerance: number) {
  expect(actual).not.toBeNull()
  expect(Math.abs((actual as number) - want)).toBeLessThanOrEqual(tolerance)
}

function splFor(c: HandCase) {
  return splAtDistanceDb(input(c, 'sensitivityDb'), input(c, 'powerW'), input(c, 'distanceM'))
}

function delayFor(c: HandCase) {
  return delayTime({
    mainDistanceM: input(c, 'mainDistanceM'),
    delayDistanceM: input(c, 'delayDistanceM'),
    temperatureC: input(c, 'temperatureC'),
    offsetMs: input(c, 'offsetMs'),
  })
}

describe('test data', () => {
  it('has a person named in checkedBy for every case', () => {
    for (const c of data.cases) expect(c.checkedBy, c.id).toBeTruthy()
  })
})

describe('speed of sound', () => {
  it('matches the value you chose for 20 °C', () => {
    const c = getCase('speed-of-sound-20c')
    expectWithin(speedOfSound(input(c, 'temperatureC')), expected(c, 'metresPerSecond'), tol.metresPerSecond)
  })

  it('is faster on a 35 °C day', () => {
    expect(speedOfSound(35)).toBeGreaterThan(speedOfSound(20))
  })
})

describe('SPL at a distance from one speaker', () => {
  it('matches the worked example', () => {
    const c = getCase('worked-example')
    expectWithin(splFor(c), expected(c, 'splDb'), tol.db)
  })

  it.each(['exercise-1', 'exercise-2', 'exercise-7'])('matches %s', (id) => {
    const c = getCase(id)
    expectWithin(splFor(c), expected(c, 'splDb'), tol.db)
  })

  it('drops by about 6 dB when the distance doubles', () => {
    const near = splAtDistanceDb(97, 100, 8) as number
    const far = splAtDistanceDb(97, 100, 16) as number
    expectWithin(near - far, 6, tol.db)
  })

  it('rises by about 3 dB when the power doubles', () => {
    const low = splAtDistanceDb(97, 100, 8) as number
    const high = splAtDistanceDb(97, 200, 8) as number
    expectWithin(high - low, 3, tol.db)
  })

  it('treats distances under 1 m as 1 m, including 0 m', () => {
    const atOneMetre = splAtDistanceDb(97, 100, 1)
    expect(splAtDistanceDb(97, 100, 0)).toBe(atOneMetre)
    expect(splAtDistanceDb(97, 100, 0.25)).toBe(atOneMetre)
    expect(Number.isFinite(atOneMetre)).toBe(true)
  })

  it('is sensitivity plus the power gain minus the distance loss (the printed working)', () => {
    const c = getCase('worked-example')
    const parts = input(c, 'sensitivityDb') + powerGainDb(input(c, 'powerW')) - distanceLossDb(input(c, 'distanceM'))
    expectWithin(parts, expected(c, 'splDb'), tol.db)
    expect(distanceLossDb(0.5)).toBe(0)
  })

  it('gives no output (null) at 0 W', () => {
    expect(splAtDistanceDb(97, 0, 8)).toBeNull()
  })
})

describe('combining several speakers', () => {
  it.each(['exercise-3a', 'exercise-3b'])('matches %s', (id) => {
    const c = getCase(id)
    expectWithin(combineLevelsDb(levels(c)), expected(c, 'totalDb'), tol.db)
  })

  it('one speaker on its own is unchanged', () => {
    expectWithin(combineLevelsDb([95]), 95, 1e-9)
  })

  it('leaves out speakers with no output (0 W)', () => {
    expectWithin(combineLevelsDb([95, null]), 95, 1e-9)
    expect(combineLevelsDb([null, null])).toBeNull()
    expect(combineLevelsDb([])).toBeNull()
  })
})

describe('delay time', () => {
  it.each(['exercise-4', 'exercise-5'])('matches %s', (id) => {
    const c = getCase(id)
    expectWithin(delayFor(c).delayMs, expected(c, 'delayMs'), tol.ms)
  })

  it('includes the precedence offset', () => {
    const base = { mainDistanceM: 20, delayDistanceM: 5, temperatureC: 20 }
    const without = delayTime({ ...base, offsetMs: 0 }).delayMs
    const withOffset = delayTime({ ...base, offsetMs: 15 }).delayMs
    expectWithin(withOffset - without, 15, 1e-9)
  })

  it('gets shorter on a hot day', () => {
    const c4 = delayFor(getCase('exercise-4')).delayMs
    const c5 = delayFor(getCase('exercise-5')).delayMs
    expect(c5).toBeLessThan(c4)
  })

  it('is the arrival gap plus the offset', () => {
    const c = getCase('exercise-4')
    const gap = arrivalGapMs(input(c, 'mainDistanceM'), input(c, 'delayDistanceM'), input(c, 'temperatureC'))
    expectWithin(gap + input(c, 'offsetMs'), expected(c, 'delayMs'), tol.ms)
  })

  it('is never negative, and flags when it had to be clamped', () => {
    const result = delayTime({ mainDistanceM: 5, delayDistanceM: 30, temperatureC: 20, offsetMs: 15 })
    expect(result.delayMs).toBe(0)
    expect(result.clamped).toBe(true)
    expect(delayFor(getCase('exercise-4')).clamped).toBe(false)
  })
})

describe('amplifier power for a target SPL', () => {
  it('matches exercise 6', () => {
    const c = getCase('exercise-6')
    const startW = input(c, 'startPowerW')
    expectWithin(TWICE_AS_LOUD_DB, expected(c, 'increaseDb'), tol.db)
    expectWithin(powerForLevelIncreaseW(startW, TWICE_AS_LOUD_DB), expected(c, 'powerW'), tol.w)

    // The same answer from the target-SPL formula, with headroom 0.
    const startSpl = splAtDistanceDb(97, startW, 8) as number
    const viaTarget = amplifierPowerW({
      targetSplDb: startSpl + TWICE_AS_LOUD_DB,
      sensitivityDb: 97,
      distanceM: 8,
      headroomDb: 0,
    })
    expectWithin(viaTarget, expected(c, 'powerW'), tol.w)
  })

  it('needs ten times the power for 10 dB more', () => {
    const base = { sensitivityDb: 97, distanceM: 8, headroomDb: 0 }
    const p1 = amplifierPowerW({ ...base, targetSplDb: 95 })
    const p2 = amplifierPowerW({ ...base, targetSplDb: 105 })
    expectWithin(p2 / p1, 10, 1e-9)
  })

  it('adds 10 dB of headroom by default', () => {
    const base = { targetSplDb: 95, sensitivityDb: 97, distanceM: 8 }
    const bare = amplifierPowerW({ ...base, headroomDb: 0 })
    const withDefault = amplifierPowerW(base)
    expectWithin(withDefault / bare, 10, 1e-9)
  })

  it('gives back the target SPL when that power is used (headroom 0)', () => {
    const p = amplifierPowerW({ targetSplDb: 100, sensitivityDb: 97, distanceM: 8, headroomDb: 0 })
    expectWithin(splAtDistanceDb(97, p, 8), 100, 1e-9)
  })
})

describe('dB to amplitude (for audio gain)', () => {
  it('is 1 at 0 dB, about 2 at +6 dB, and 0.1 at -20 dB', () => {
    expect(dbToAmplitude(0)).toBe(1)
    expectWithin(dbToAmplitude(6), 2, 0.01)
    expectWithin(dbToAmplitude(-20), 0.1, 1e-9)
  })

  it('squares to the power ratio (amplitude² = power)', () => {
    expectWithin(dbToAmplitude(10) ** 2, 10, 1e-9)
  })
})

describe('off-axis loss (coverage angles)', () => {
  const coverage = { coverageHorizontalDeg: 90, coverageVerticalDeg: 60 }

  it('loses nothing straight ahead', () => {
    expect(offAxisLossDb({ horizontalOffDeg: 0, verticalOffDeg: 0, ...coverage })).toBeCloseTo(0, 9)
  })

  it('is down by the coverage-edge amount exactly at the edge of each coverage angle', () => {
    expect(offAxisLossDb({ horizontalOffDeg: 45, verticalOffDeg: 0, ...coverage })).toBeCloseTo(COVERAGE_EDGE_DB, 9)
    expect(offAxisLossDb({ horizontalOffDeg: 0, verticalOffDeg: 30, ...coverage })).toBeCloseTo(COVERAGE_EDGE_DB, 9)
  })

  it('adds the across and up-down parts, and never goes below the floor', () => {
    const across = offAxisLossDb({ horizontalOffDeg: 20, verticalOffDeg: 0, ...coverage })
    const down = offAxisLossDb({ horizontalOffDeg: 0, verticalOffDeg: 10, ...coverage })
    expect(offAxisLossDb({ horizontalOffDeg: 20, verticalOffDeg: 10, ...coverage })).toBeCloseTo(across + down, 9)
    expect(offAxisLossDb({ horizontalOffDeg: 180, verticalOffDeg: 0, ...coverage })).toBe(OFF_AXIS_FLOOR_DB)
  })

  it('falls off more slowly for a wider speaker', () => {
    const narrow = offAxisLossDb({ horizontalOffDeg: 30, verticalOffDeg: 0, ...coverage })
    const wide = offAxisLossDb({ horizontalOffDeg: 30, verticalOffDeg: 0, coverageHorizontalDeg: 120, coverageVerticalDeg: 60 })
    expect(wide).toBeGreaterThan(narrow)
  })

  // These wait for the hand-worked cases in hand-calculations.json.
  const example = data.cases.find((c) => c.id === 'off-axis-example')
  it.skipIf(!example)('matches the hand calculation off to one side and below (off-axis-example)', () => {
    const i = example!.inputs as Record<string, number>
    const toPoint = { x: i.listenerX - i.speakerX, y: i.listenerY - i.speakerY }
    const angles = offAxisAngles({ x: 0, y: 0 }, i.speakerHeightM, { aimDeg: i.aimDeg, tiltDeg: i.tiltDeg }, toPoint, i.earHeightM)
    const lossDb = offAxisLossDb({ ...angles, coverageHorizontalDeg: i.coverageHorizontalDeg, coverageVerticalDeg: i.coverageVerticalDeg })
    expect(Math.abs(lossDb - (example!.expected.offAxisDb as number))).toBeLessThanOrEqual(tol.db)
    const distanceM = distance3d({ x: 0, y: 0 }, i.speakerHeightM, toPoint, i.earHeightM)
    const splDb = (splAtDistanceDb(i.sensitivityDb, i.powerW, distanceM) as number) + lossDb
    expect(Math.abs(splDb - (example!.expected.splDb as number))).toBeLessThanOrEqual(tol.db)
  })

  const edge = data.cases.find((c) => c.id === 'off-axis-edge')
  it.skipIf(!edge)('matches the hand calculation at the edge of the coverage angle (off-axis-edge)', () => {
    const i = edge!.inputs as Record<string, number>
    const lossDb = offAxisLossDb({
      horizontalOffDeg: i.horizontalOffDeg,
      verticalOffDeg: i.verticalOffDeg,
      coverageHorizontalDeg: i.coverageHorizontalDeg,
      coverageVerticalDeg: i.coverageVerticalDeg,
    })
    expect(Math.abs(lossDb - (edge!.expected.offAxisDb as number))).toBeLessThanOrEqual(tol.db)
  })
})

describe('sound travelling out (wavefront)', () => {
  const wavefront = data.cases.find((c) => c.id === 'wavefront')
  // Display precision for metres (2 dp): there is no metres tolerance in hand-calculations.json.
  const halfLastDigitM = 0.005
  const base = { temperatureC: 20, speakerHeightM: 2.5, earHeightM: 1.2 }

  it('reaches ears at the distance sound travels in that time, measured in 3D', () => {
    for (const elapsedMs of [10, 50, 250]) {
      const radiusM = wavefrontRadiusM({ ...base, elapsedMs })!
      const straightLineM = distance3d({ x: 0, y: 0 }, base.speakerHeightM, { x: radiusM, y: 0 }, base.earHeightM)
      expect(straightLineM).toBeCloseTo((speedOfSound(base.temperatureC) * elapsedMs) / 1000, 9)
    }
  })

  it('has not started before 0 ms, nor reached ear height until it has come down that far', () => {
    expect(wavefrontRadiusM({ ...base, elapsedMs: -1 })).toBeNull()
    const downMs = ((base.speakerHeightM - base.earHeightM) / speedOfSound(base.temperatureC)) * 1000
    expect(wavefrontRadiusM({ ...base, elapsedMs: downMs * 0.99 })).toBeNull()
    expect(wavefrontRadiusM({ ...base, elapsedMs: downMs })).toBeCloseTo(0, 6)
  })

  it('travels further in warmer air', () => {
    const cold = wavefrontRadiusM({ ...base, temperatureC: 0, elapsedMs: 100 })!
    const warm = wavefrontRadiusM({ ...base, temperatureC: 30, elapsedMs: 100 })!
    expect(warm).toBeGreaterThan(cold)
  })

  // Waits for the hand-worked case to be added to hand-calculations.json (id "wavefront").
  it.skipIf(!wavefront)('matches the hand calculation (wavefront)', () => {
    const i = wavefront!.inputs as Record<string, number>
    const radiusM = wavefrontRadiusM({
      elapsedMs: i.elapsedMs,
      temperatureC: i.temperatureC,
      speakerHeightM: i.speakerHeightM,
      earHeightM: i.earHeightM,
    })!
    expect(Math.abs(radiusM - (wavefront!.expected.radiusM as number))).toBeLessThanOrEqual(halfLastDigitM)
  })
})
