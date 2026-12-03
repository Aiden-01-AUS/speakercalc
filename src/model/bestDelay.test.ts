import { describe, expect, it } from 'vitest'
import handCalculations from '../acoustics/hand-calculations.json'
import { arrivalGapMs, delayTime } from '../acoustics/acoustics'
import { distance3d, type Point } from '../acoustics/geometry'
import { bestDelays, ECHO_LIMIT_MS } from './bestDelay'
import { NO_MAIN_PROBLEM } from './results'
import { gridSpots } from './levelMap'
import { DEFAULT_EAR_HEIGHT_M, initialPlanState, type PlacedSpeaker, type PlanState, type SpeakerRole } from './room'
import { placeStage } from './stage'

/** These tests are laid out for a 20 m × 40 m room and an 8 m × 6 m stage in the middle, whatever the app's defaults are. */
const testRoom = { widthM: 20, lengthM: 40 }
const testPlan: PlanState = { ...initialPlanState, room: testRoom, stage: placeStage(testRoom, { x: 10, y: 20 }, 8, 6) }

interface HandCase {
  id: string
  inputs: Record<string, unknown>
  expected: Record<string, number>
}
const data = handCalculations as unknown as { tolerance: { ms: number }; cases: HandCase[] }
const handCase = data.cases.find((c) => c.id === 'best-delay')

const model = initialPlanState.models[0]
/** A speaker pointing along +y (0°), level: down the test room, away from the front wall. */
function speaker(id: string, role: SpeakerRole, x: number, y: number, powerW = 100, heightM = 2.5): PlacedSpeaker {
  return { id, name: id, role, position: { x, y }, heightM, aimDeg: 0, tiltDeg: 0, modelId: model.id, powerW }
}
const plan = (speakers: PlacedSpeaker[], extra: Partial<PlanState> = {}): PlanState => ({ ...testPlan, speakers, ...extra })
// Same power, so the delay speaker is the loudest everywhere it is the nearer one.
const mainAndDelay = plan([speaker('main', 'main', 10, 0), speaker('delay', 'delay', 10, 20)])

/** The delay this speaker needs at one seat, from the plain delay formula. */
function delayAtSeat(state: PlanState, delay: PlacedSpeaker, seat: Point): number {
  const mains = state.speakers.filter((s) => s.role === 'main')
  const d = (s: PlacedSpeaker) => distance3d(s.position, s.heightM, seat, DEFAULT_EAR_HEIGHT_M)
  const mainDistanceM = Math.min(...mains.map(d))
  return delayTime({ mainDistanceM, delayDistanceM: d(delay), temperatureC: state.temperatureC, offsetMs: state.offsetMs }).delayMs
}

describe('best delay for a delay speaker', () => {
  it('is the plain delay formula at the seat that needs the most', () => {
    const best = bestDelays(mainAndDelay).delays[0]
    const seat = best.setFor!.seat
    expect(best.delayMs).toBeCloseTo(delayAtSeat(mainAndDelay, best.delaySpeaker, seat), 9)
  })

  it('is never less than any covered seat needs, so the delay speaker is never heard first', () => {
    const { delays, area } = bestDelays(mainAndDelay)
    const best = delays[0]
    expect(best.seats).toBeGreaterThan(0)
    const needs = gridSpots(area).spots.map((seat) => delayAtSeat(mainAndDelay, best.delaySpeaker, seat))
    // Seats it doesn't cover may need more, but the largest it covers is exactly the setting.
    expect(needs.filter((n) => n <= best.delayMs + 1e-9).length).toBeGreaterThanOrEqual(best.seats)
  })

  it('is set for a seat behind the delay speaker, in line with the main', () => {
    const seat = bestDelays(mainAndDelay).delays[0].setFor!.seat
    expect(seat.y).toBeGreaterThan(39)
    expect(Math.abs(seat.x - 10)).toBeLessThanOrEqual(0.25)
  })

  it('reports how late it arrives at the worst seat, and warns past the echo limit', () => {
    const best = bestDelays(mainAndDelay).delays[0]
    const latest = best.latest!
    const gap = arrivalGapMs(
      distance3d(latest.mainSpeaker.position, 2.5, latest.seat, DEFAULT_EAR_HEIGHT_M),
      distance3d(best.delaySpeaker.position, 2.5, latest.seat, DEFAULT_EAR_HEIGHT_M),
      mainAndDelay.temperatureC,
    )
    expect(latest.laterByMs).toBeCloseTo(best.delayMs - gap, 9)
    expect(latest.laterByMs).toBeGreaterThanOrEqual(mainAndDelay.offsetMs - 1e-9)
    expect(best.echoRisk).toBe(latest.laterByMs > ECHO_LIMIT_MS)
  })

  it('only counts seats where the delay speaker is the loudest', () => {
    const quiet = bestDelays(plan([speaker('main', 'main', 10, 0, 300), speaker('delay', 'delay', 10, 20, 1)])).delays[0]
    const loud = bestDelays(mainAndDelay).delays[0]
    expect(quiet.seats).toBeLessThan(loud.seats)
    const off = bestDelays(plan([speaker('main', 'main', 10, 0), speaker('delay', 'delay', 10, 20, 0)])).delays[0]
    expect(off.seats).toBe(0)
    expect(off.setFor).toBeNull()
  })

  it('ignores a main that is off, and needs at least one main that is on', () => {
    const offMain = speaker('main-off', 'main', 10, 25, 0)
    const withOff = bestDelays(plan([...mainAndDelay.speakers, offMain])).delays[0]
    expect(withOff.delayMs).toBe(bestDelays(mainAndDelay).delays[0].delayMs)
    expect(bestDelays(plan([offMain, speaker('delay', 'delay', 10, 20)])).problem).toBe(NO_MAIN_PROBLEM)
  })

  it('uses only the audience area when one is marked', () => {
    const area = { x1: 0, y1: 10, x2: 20, y2: 30 }
    const best = bestDelays({ ...mainAndDelay, audienceArea: area }).delays[0]
    expect(best.setFor!.seat.y).toBeLessThanOrEqual(30)
    expect(best.setFor!.seat.y).toBeGreaterThanOrEqual(10)
  })

  it('needs a main speaker to line up with', () => {
    expect(bestDelays(plan([speaker('delay', 'delay', 10, 20)])).problem).not.toBeNull()
    expect(bestDelays(plan([speaker('main', 'main', 10, 0)])).delays).toEqual([])
  })

  // Waits for the hand-worked case to be added to hand-calculations.json (id "best-delay").
  it.skipIf(!handCase)('matches the hand calculation', () => {
    const inputs = handCase!.inputs as {
      main: { x: number; y: number; heightM: number }
      delay: { x: number; y: number; heightM: number }
      earHeightM: number
      temperatureC: number
      offsetMs: number
      seat: Point
      sideSeat: Point
    }
    expect(inputs.earHeightM).toBe(DEFAULT_EAR_HEIGHT_M)
    const main = speaker('main', 'main', inputs.main.x, inputs.main.y, 100, inputs.main.heightM)
    const delay = speaker('delay', 'delay', inputs.delay.x, inputs.delay.y, 100, inputs.delay.heightM)
    const state = plan([main, delay], { temperatureC: inputs.temperatureC, offsetMs: inputs.offsetMs })
    const tol = data.tolerance.ms
    // The app's own answer (taken on its grid) agrees with the hand answer.
    expect(Math.abs(bestDelays(state).delays[0].delayMs - handCase!.expected.delayMs)).toBeLessThanOrEqual(tol)
    expect(Math.abs(delayAtSeat(state, delay, inputs.seat) - handCase!.expected.delayMs)).toBeLessThanOrEqual(tol)
    // At the side seat it arrives (setting − arrival gap) after the main; the gap is that seat's need minus the offset.
    const sideGapMs = delayAtSeat(state, delay, inputs.sideSeat) - inputs.offsetMs
    expect(Math.abs(handCase!.expected.delayMs - sideGapMs - handCase!.expected.sideSeatLaterByMs)).toBeLessThanOrEqual(tol)
  })
})
