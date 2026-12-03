import { describe, expect, it } from 'vitest'
import handCalculations from '../acoustics/hand-calculations.json'
import { bearingDeg, offAxisAngles, type Point } from '../acoustics/geometry'
import { initialPlanState, type Listener, type PlacedSpeaker, type PlanState, type SpeakerRole } from './room'
import { delaysAtListener, demoSettingsAt, levelsAtListener, NO_MAIN_PROBLEM } from './results'
import type { SpeakerModel } from './speakerLibrary'

/**
 * These set up the hand-calculation exercises as rooms, the same way a
 * user would on screen, and check the results against hand-calculations.json.
 */

interface HandCase {
  id: string
  inputs: Record<string, number>
  expected: Record<string, number>
}
const data = handCalculations as unknown as { tolerance: { db: number; ms: number }; cases: HandCase[] }
const getCase = (id: string) => data.cases.find((c) => c.id === id)!

function model(sensitivityDb: number): SpeakerModel {
  return {
    id: 'm',
    manufacturer: 'Test',
    model: 'T',
    description: '',
    sensitivityDb,
    powerContinuousW: 1000,
    maxSplDb: 150,
    impedanceOhms: 8,
    coverageHorizontalDeg: 90,
    coverageVerticalDeg: 60,
  }
}

const listener: Listener = { id: 'l', name: 'Listener A', position: { x: 10, y: 30 }, heightM: 1.2 }

/**
 * A speaker pointed straight at the listener, so it loses nothing off axis
 * and the hand calculations (which have no coverage angles) still apply.
 */
function speaker(id: string, role: SpeakerRole, position: Point, powerW = 100, heightM = 1.2): PlacedSpeaker {
  const level = { aimDeg: 0, tiltDeg: 0 }
  const { elevationDeg } = offAxisAngles(position, heightM, level, listener.position, listener.heightM)
  return { id, name: id, role, position, heightM, modelId: 'm', powerW, aimDeg: bearingDeg(position, listener.position), tiltDeg: elevationDeg }
}

function plan(speakers: PlacedSpeaker[], changes: Partial<PlanState> = {}): PlanState {
  return { ...initialPlanState, models: [model(97)], speakers, listeners: [listener], ...changes }
}

describe('levels at a listener', () => {
  it('matches exercise 1 with one speaker 8 m away', () => {
    const c = getCase('exercise-1')
    const state = plan([speaker('main', 'main', { x: 10, y: 30 - c.inputs.distanceM }, c.inputs.powerW)], {
      models: [model(c.inputs.sensitivityDb)],
    })
    const result = levelsAtListener(state, listener)
    expect(result.rows[0].distanceM).toBeCloseTo(c.inputs.distanceM, 9)
    expect(Math.abs(result.totalDb! - c.expected.splDb)).toBeLessThanOrEqual(data.tolerance.db)
  })

  it('combines two equal speakers like exercise 3a', () => {
    // Exercise 3a: two equal levels combined. Two identical speakers the same
    // distance away should lift the total by the same amount above one.
    const c = getCase('exercise-3a')
    const [oneSpeakerDb] = c.inputs.levelsDb as unknown as number[]
    const expectedRiseDb = c.expected.totalDb - oneSpeakerDb

    const state = plan([speaker('a', 'main', { x: 2, y: 30 }), speaker('b', 'main', { x: 18, y: 30 })])
    const { rows, totalDb } = levelsAtListener(state, listener)
    expect(rows[0].splDb).toBeCloseTo(rows[1].splDb!, 9)
    expect(Math.abs(totalDb! - rows[0].splDb! - expectedRiseDb)).toBeLessThanOrEqual(data.tolerance.db)
  })

  it('leaves out a speaker at 0 W and shows no total when nothing is on', () => {
    const state = plan([speaker('a', 'main', { x: 10, y: 22 }, 0)])
    const { rows, totalDb } = levelsAtListener(state, listener)
    expect(rows[0].splDb).toBeNull()
    expect(totalDb).toBeNull()
  })
})

describe('delays at a listener', () => {
  // Exercise 4: main 20 m from the listener, delay 5 m.
  const exercise = (temperatureC: number) =>
    plan([speaker('main', 'main', { x: 10, y: 10 }), speaker('delay', 'delay', { x: 10, y: 25 })], { temperatureC, offsetMs: 15 })

  it.each([
    ['exercise-4', 20],
    ['exercise-5', 35],
  ])('matches %s', (id, temperatureC) => {
    const c = getCase(id)
    expect(c.inputs.temperatureC).toBe(temperatureC)
    const { delays } = delaysAtListener(exercise(temperatureC), listener)
    expect(delays[0].mainDistanceM).toBeCloseTo(c.inputs.mainDistanceM, 9)
    expect(delays[0].delayDistanceM).toBeCloseTo(c.inputs.delayDistanceM, 9)
    expect(Math.abs(delays[0].delayMs - c.expected.delayMs)).toBeLessThanOrEqual(data.tolerance.ms)
  })

  it('shows its working: gap plus offset is the delay', () => {
    const d = delaysAtListener(exercise(20), listener).delays[0]
    expect(d.arrivalGapMs + d.offsetMs).toBeCloseTo(d.delayMs, 9)
  })

  it('lines up with the main speaker nearest the listener', () => {
    const state = plan([
      speaker('far main', 'main', { x: 0, y: 0 }),
      speaker('near main', 'main', { x: 10, y: 10 }),
      speaker('delay', 'delay', { x: 10, y: 25 }),
    ])
    expect(delaysAtListener(state, listener).delays[0].mainSpeaker.id).toBe('near main')
  })

  it('needs a main speaker', () => {
    const state = plan([speaker('delay', 'delay', { x: 10, y: 25 })])
    expect(delaysAtListener(state, listener).problem).toMatch(/main speaker/)
  })

  it('flags a delay speaker that is too far away', () => {
    const state = plan([speaker('main', 'main', { x: 10, y: 28 }), speaker('delay', 'delay', { x: 10, y: 0 })])
    const d = delaysAtListener(state, listener).delays[0]
    expect(d.delayMs).toBe(0)
    expect(d.clamped).toBe(true)
  })
})

describe('delays ignore a main that is off', () => {
  const onMain = speaker('main-on', 'main', { x: 10, y: 0 })
  const offMain = speaker('main-off', 'main', { x: 10, y: 25 }, 0)
  const delay = speaker('delay', 'delay', { x: 10, y: 20 })

  it('lines the delay up with the nearest main that is on, as if the off one were not there', () => {
    const withOff = delaysAtListener(plan([onMain, offMain, delay]), listener)
    const without = delaysAtListener(plan([onMain, delay]), listener)
    expect(withOff.delays[0].mainSpeaker.id).toBe(onMain.id)
    expect(withOff.delays[0].delayMs).toBe(without.delays[0].delayMs)
  })

  it('says there is no main to line up with when every main is off', () => {
    expect(delaysAtListener(plan([offMain, delay]), listener)).toEqual({ delays: [], problem: NO_MAIN_PROBLEM })
  })
})

describe('headphone demo settings from the plan', () => {
  it('has the delay speaker arriving one offset after the main (exercise 4)', () => {
    const c = getCase('exercise-4')
    const state = plan([speaker('main', 'main', { x: 10, y: 10 }), speaker('delay', 'delay', { x: 10, y: 25 })], {
      temperatureC: c.inputs.temperatureC,
      offsetMs: c.inputs.offsetMs,
    })
    const demo = demoSettingsAt(state, listener)!
    expect(demo.delayArrivesLaterByMs).toBeCloseTo(c.inputs.offsetMs, 9)
    // Same model and power, 5 m against 20 m: the delay speaker is 20 × log10(20 / 5) dB louder.
    const levels = levelsAtListener(state, listener).rows
    expect(demo.delayLouderByDb).toBeCloseTo(levels[1].splDb! - levels[0].splDb!, 9)
    expect(demo.delayLouderByDb).toBeGreaterThan(0)
  })

  it('when the delay is raised to 0 ms, has the delay speaker arriving later by its whole extra distance', () => {
    // Main 2 m from the listener, delay speaker 30 m away: no delay can line it up.
    const state = plan([speaker('main', 'main', { x: 10, y: 28 }), speaker('delay', 'delay', { x: 10, y: 0 })])
    const d = delaysAtListener(state, listener).delays[0]
    expect(d.clamped).toBe(true)
    expect(demoSettingsAt(state, listener)!.delayArrivesLaterByMs).toBeCloseTo(-d.arrivalGapMs, 9)
    expect(-d.arrivalGapMs).toBeGreaterThan(state.offsetMs)
  })

  it('is null without a delay speaker', () => {
    expect(demoSettingsAt(plan([speaker('main', 'main', { x: 10, y: 10 })]), listener)).toBeNull()
  })
})

describe('coverage angles at a listener', () => {
  it('loses nothing when the speaker points straight at the listener', () => {
    const row = levelsAtListener(plan([speaker('main', 'main', { x: 16, y: 22 }, 100, 3)]), listener).rows[0]
    expect(row.offAxisDb).toBeCloseTo(0, 9)
  })

  it('is quieter by exactly the off-axis loss when the speaker is turned away', () => {
    const onAxis = speaker('main', 'main', { x: 16, y: 22 }, 100, 3)
    const turned = { ...onAxis, aimDeg: onAxis.aimDeg + 30, tiltDeg: 0 }
    const on = levelsAtListener(plan([onAxis]), listener).rows[0]
    const off = levelsAtListener(plan([turned]), listener).rows[0]
    expect(off.horizontalOffDeg).toBeCloseTo(30, 9)
    expect(off.verticalOffDeg).toBeCloseTo(Math.abs(onAxis.tiltDeg), 9)
    expect(off.offAxisDb).toBeLessThan(0)
    expect(off.splDb!).toBeCloseTo(on.splDb! + off.offAxisDb, 9)
  })
})

describe('height', () => {
  it('uses the 3D distance: a speaker 3.0 m up, 8 m across the floor from a 1.2 m ear', () => {
    const state = plan([speaker('main', 'main', { x: 10, y: 22 }, 100, 3)])
    const row = levelsAtListener(state, listener).rows[0]
    expect(row.floorDistanceM).toBeCloseTo(8, 9)
    expect(row.heightDiffM).toBeCloseTo(1.8, 9)
    expect(row.distanceM).toBeCloseTo(Math.sqrt(8 ** 2 + 1.8 ** 2), 9)
  })

  it('makes a raised speaker slightly quieter than the flat answer, by 20 × log10(3D ÷ floor distance)', () => {
    const flat = levelsAtListener(plan([speaker('main', 'main', { x: 10, y: 22 })]), listener).rows[0]
    const raised = levelsAtListener(plan([speaker('main', 'main', { x: 10, y: 22 }, 100, 3)]), listener).rows[0]
    expect(flat.splDb! - raised.splDb!).toBeCloseTo(20 * Math.log10(raised.distanceM / 8), 9)
  })

  it('uses 3D distances for delays too', () => {
    const state = plan([speaker('main', 'main', { x: 10, y: 10 }), speaker('delay', 'delay', { x: 10, y: 25 }, 100, 4.2)])
    expect(delaysAtListener(state, listener).delays[0].delayDistanceM).toBeCloseTo(Math.hypot(5, 3), 9)
  })
})
