import { describe, expect, it } from 'vitest'
import { coverageOf, coverageVerdict } from './coverage'
import { defaultAudienceArea, initialPlanState, type PlacedSpeaker, type PlanState } from './room'
import { planReducer } from './roomReducer'

/** These tests are laid out for a 20 m × 40 m room, whatever the app's default size is. */
const testPlan: PlanState = { ...initialPlanState, room: { widthM: 20, lengthM: 40 } }

const model = initialPlanState.models[0]
function speaker(id: string, x: number, y: number, powerW = 100): PlacedSpeaker {
  // At ear height, so distances are flat and easy to check.
  return { id, name: id, role: 'main', position: { x, y }, heightM: 1.2, modelId: model.id, powerW }
}
const withArea = (speakers: PlacedSpeaker[]): PlanState => ({
  ...testPlan,
  speakers,
  audienceArea: defaultAudienceArea(testPlan.room),
})

describe('coverage score', () => {
  it('calls 6 dB or less even, up to 10 dB fair, and more uneven', () => {
    expect(coverageVerdict(6)).toBe('even')
    expect(coverageVerdict(6.1)).toBe('fair')
    expect(coverageVerdict(10)).toBe('fair')
    expect(coverageVerdict(10.1)).toBe('uneven')
  })

  it('defaults to the whole room except the 3 m nearest the stage', () => {
    expect(defaultAudienceArea({ widthM: 20, lengthM: 40 })).toEqual({ x1: 0, y1: 3, x2: 20, y2: 40 })
  })

  it('finds the quietest spot at the back and the loudest at the front, for one stage speaker', () => {
    const c = coverageOf(withArea([speaker('main', 10, 0)]))!
    expect(c.quietest.point.y).toBeGreaterThan(39)
    expect(c.loudest.point.y).toBeLessThan(4)
    expect(c.spreadDb).toBeCloseTo(c.loudest.levelDb - c.quietest.levelDb, 9)
    expect(c.verdict).toBe('uneven')
  })

  it('agrees with the inverse square law: spread = 20 × log10(far ÷ near distance)', () => {
    const c = coverageOf(withArea([speaker('main', 10, 0)]))!
    const far = Math.hypot(c.quietest.point.x - 10, c.quietest.point.y)
    const near = Math.hypot(c.loudest.point.x - 10, c.loudest.point.y)
    expect(c.spreadDb).toBeCloseTo(20 * Math.log10(far / near), 9)
  })

  it('gets more even when a delay speaker fills in the back', () => {
    const before = coverageOf(withArea([speaker('main', 10, 0)]))!
    const after = coverageOf(withArea([speaker('main', 10, 0), speaker('fill', 10, 28, 20)]))!
    expect(after.spreadDb).toBeLessThan(before.spreadDb)
  })

  it('is null without an area or without sound', () => {
    expect(coverageOf({ ...testPlan, speakers: [speaker('main', 10, 0)] })).toBeNull()
    expect(coverageOf(withArea([]))).toBeNull()
  })
})

describe('setting the audience area', () => {
  it('turns it round, keeps it in the room, and refuses a sliver', () => {
    const set = (x1: number, y1: number, x2: number, y2: number) =>
      planReducer(testPlan, { type: 'setAudienceArea', area: { x1, y1, x2, y2 } }).audienceArea
    expect(set(15, 30, 5, 10)).toEqual({ x1: 5, y1: 10, x2: 15, y2: 30 })
    expect(set(-5, 10, 50, 60)).toEqual({ x1: 0, y1: 10, x2: 20, y2: 40 })
    expect(set(5, 10, 5.2, 30)).toBeNull()
  })

  it('shrinks with the room', () => {
    let state = planReducer(testPlan, { type: 'setAudienceArea', area: defaultAudienceArea(testPlan.room) })
    state = planReducer(state, { type: 'resizeRoom', widthM: 12, lengthM: 15 })
    expect(state.audienceArea).toEqual({ x1: 0, y1: 3, x2: 12, y2: 15 })
  })
})
