import { describe, expect, it } from 'vitest'
import { speedOfSound, wavefrontRadiusM } from '../acoustics/acoustics'
import { distance3d } from '../acoustics/geometry'
import { bestDelays } from './bestDelay'
import { DEFAULT_EAR_HEIGHT_M, initialPlanState, type PlacedSpeaker, type PlanState, type SpeakerRole } from './room'
import { placeStage } from './stage'
import { loopPulseTimeMs, PULSE_INTERVAL_MS, ringStarts, shownSoundTimeMs, soundEndMs, soundRings, type SoundRing } from './soundRings'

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

describe('repeating pulses', () => {
  const best = bestDelays(mainAndDelay)
  const delayStartMs = best.delays[0].delayMs
  /** Each speaker's ring radii, in a fixed order, so two moments can be compared. */
  const picture = (rings: SoundRing[]) =>
    rings
      .map((r) => `${r.speaker.id}:${r.radiusM === null ? 'none' : r.radiusM.toFixed(9)}`)
      .sort()
      .join(' ')

  it('sends a ring at each start time and every pulse interval after, each as far out as its own time allows', () => {
    const timeMs = delayStartMs + 2.5 * PULSE_INTERVAL_MS
    const rings = soundRings(mainAndDelay, best, timeMs, true)
    // Per speaker: the pulses still in the room run in order up to the newest one sent.
    for (const id of ['main', 'delay']) {
      const pulses = rings.filter((r) => r.speaker.id === id).map((r) => r.pulse)
      const newest = Math.floor((timeMs - rings.find((r) => r.speaker.id === id)!.startMs) / PULSE_INTERVAL_MS)
      expect(pulses.at(-1)).toBe(newest)
      pulses.forEach((p, i) => i > 0 && expect(p).toBe(pulses[i - 1] + 1))
    }
    for (const ring of rings) {
      const expected = wavefrontRadiusM({
        elapsedMs: timeMs - ring.startMs - ring.pulse * PULSE_INTERVAL_MS,
        temperatureC: mainAndDelay.temperatureC,
        speakerHeightM: ring.speaker.heightM,
        earHeightM: DEFAULT_EAR_HEIGHT_M,
      })
      expect(ring.radiusM).toBe(expected)
    }
  })

  it('keeps each delay ring the same time behind the main ring it lines up with, pulse after pulse', () => {
    const timeMs = delayStartMs + 3 * PULSE_INTERVAL_MS
    const rings = soundRings(mainAndDelay, best, timeMs, true)
    const startOf = (r: SoundRing) => r.startMs + r.pulse * PULSE_INTERVAL_MS
    const mains = rings.filter((r) => r.speaker.id === 'main').map(startOf)
    const delays = rings.filter((r) => r.speaker.id === 'delay').map(startOf)
    for (const d of delays) expect(mains.some((mn) => Math.abs(d - mn - delayStartMs) < 1e-9)).toBe(true)
  })

  it('drops rings once they have travelled past the far corner of the room', () => {
    const endMs = soundEndMs(mainAndDelay, best)
    const rings = soundRings(mainAndDelay, best, endMs + 10 * PULSE_INTERVAL_MS, true)
    expect(rings.find((r) => r.pulse === 0)).toBeUndefined()
    // Never more rings per speaker than fit in the time it takes to cross the room, plus the newest.
    const perSpeaker = Math.ceil(endMs / PULSE_INTERVAL_MS) + 1
    expect(rings.filter((r) => r.speaker.id === 'main').length).toBeLessThanOrEqual(perSpeaker)
  })

  it('shows the same picture one pulse interval later once every first ring has left, so the loop is seamless', () => {
    const endMs = soundEndMs(mainAndDelay, best)
    for (const timeMs of [endMs, endMs + 37, endMs + 5 * PULSE_INTERVAL_MS + 12]) {
      const looped = loopPulseTimeMs(timeMs, endMs)
      expect(looped).toBeGreaterThanOrEqual(endMs)
      expect(looped).toBeLessThan(endMs + PULSE_INTERVAL_MS)
      expect(picture(soundRings(mainAndDelay, best, looped, true))).toBe(picture(soundRings(mainAndDelay, best, timeMs, true)))
    }
    // Before that, the clock is left alone.
    expect(loopPulseTimeMs(endMs / 2, endMs)).toBe(endMs / 2)
  })

  it('shows a single pulse stopped at its end, and repeating pulses looped', () => {
    const endMs = soundEndMs(mainAndDelay, best)
    const late = endMs + 3.5 * PULSE_INTERVAL_MS
    expect(shownSoundTimeMs(late, endMs, false)).toBe(endMs)
    expect(shownSoundTimeMs(late, endMs, true)).toBe(loopPulseTimeMs(late, endMs))
    expect(shownSoundTimeMs(endMs / 2, endMs, false)).toBe(endMs / 2)
  })

  it('without repeating, is one ring per speaker as before', () => {
    const rings = soundRings(mainAndDelay, best, delayStartMs + 3 * PULSE_INTERVAL_MS)
    expect(rings.map((r) => [r.speaker.id, r.pulse])).toEqual([
      ['main', 0],
      ['delay', 0],
    ])
  })
})
