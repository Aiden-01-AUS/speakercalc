import { describe, expect, it } from 'vitest'
import { speedOfSound, wavefrontRadiusM } from '../acoustics/acoustics'
import { distance3d } from '../acoustics/geometry'
import { bestDelays } from './bestDelay'
import { DEFAULT_EAR_HEIGHT_M, initialPlanState, placeStage, type PlacedSpeaker, type PlanState, type SpeakerRole } from './room'
import { ringStarts, soundEndMs, soundRings } from './soundRings'

/** These tests are laid out for a 20 m × 40 m room and an 8 m × 6 m stage in the middle, whatever the app's defaults are. */
const testRoom = { widthM: 20, lengthM: 40 }
const testPlan: PlanState = { ...initialPlanState, room: testRoom, stage: placeStage(testRoom, { x: 10, y: 20 }, 8, 6) }

const model = initialPlanState.models[0]
function speaker(id: string, role: SpeakerRole, x: number, y: number, powerW = 100): PlacedSpeaker {
  return { id, name: id, role, position: { x, y }, heightM: 2.5, aimDeg: 0, tiltDeg: 0, modelId: model.id, powerW }
}
const plan = (speakers: PlacedSpeaker[]): PlanState => ({ ...testPlan, speakers })
// Same power, so the delay speaker covers the seats behind it and has a best delay.
const mainAndDelay = plan([speaker('main', 'main', 10, 0), speaker('delay', 'delay', 10, 20)])

describe('sound travelling out', () => {
  it('starts mains at 0 ms and each delay at its best delay', () => {
    const best = bestDelays(mainAndDelay)
    const [main, delay] = ringStarts(mainAndDelay, best)
    expect(main.startMs).toBe(0)
    expect(delay.startMs).toBe(best.delays[0].delayMs)
    expect(delay.noBestDelay).toBe(false)
  })

  it('starts a delay with no best delay along with the mains, and flags it', () => {
    // Turned right down, it is never the loudest, so it has no seats and no best delay.
    const state = plan([speaker('main', 'main', 10, 0, 300), speaker('delay', 'delay', 10, 20, 0.001)])
    const best = bestDelays(state)
    expect(best.delays[0].setFor).toBeNull()
    const delay = ringStarts(state, best)[1]
    expect(delay).toMatchObject({ startMs: 0, noBestDelay: true })
  })

  it('leaves out speakers that are off', () => {
    const state = plan([speaker('main', 'main', 10, 0), speaker('off', 'main', 5, 0, 0)])
    expect(ringStarts(state, bestDelays(state)).map((r) => r.speaker.id)).toEqual(['main'])
  })

  it('has each ring as far out as its own sound has travelled since it started', () => {
    const best = bestDelays(mainAndDelay)
    const timeMs = best.delays[0].delayMs + 40
    for (const ring of soundRings(mainAndDelay, best, timeMs)) {
      const expected = wavefrontRadiusM({
        elapsedMs: timeMs - ring.startMs,
        temperatureC: mainAndDelay.temperatureC,
        speakerHeightM: ring.speaker.heightM,
        earHeightM: DEFAULT_EAR_HEIGHT_M,
      })
      expect(ring.radiusM).toBe(expected)
    }
    // Before the delay starts, it has no ring yet.
    const early = soundRings(mainAndDelay, best, best.delays[0].delayMs / 2)
    expect(early[1].radiusM).toBeNull()
  })

  it('ends when the last ring has reached the far corner of the room', () => {
    const best = bestDelays(mainAndDelay)
    const endMs = soundEndMs(mainAndDelay, best)
    const delay = mainAndDelay.speakers[1]
    const farCornerM = distance3d(delay.position, delay.heightM, { x: 0, y: 0 }, DEFAULT_EAR_HEIGHT_M)
    // The delay starts late enough that its ring, reaching a front corner, is the last to finish.
    expect(endMs).toBeCloseTo(best.delays[0].delayMs + (farCornerM / speedOfSound(mainAndDelay.temperatureC)) * 1000, 9)
    expect(soundEndMs(plan([]), bestDelays(plan([])))).toBe(0)
  })
})
