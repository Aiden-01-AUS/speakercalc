import { describe, expect, it } from 'vitest'
import { coverageOf, coverageVerdict } from './coverage'
import { speakerLevelAt } from './speakerLevel'
import { DEFAULT_EAR_HEIGHT_M, defaultAudienceArea, initialPlanState, type PlacedSpeaker, type PlanState } from './room'
import { distanceToStage, isSeat, placeStage, STAGE_CLEARANCE_M, stageBounds } from './stage'
import { planReducer } from './roomReducer'

/** These tests are laid out for a 20 m × 40 m room and an 8 m × 6 m stage in the middle, whatever the app's defaults are. */
const testRoom = { widthM: 20, lengthM: 40 }
const testPlan: PlanState = { ...initialPlanState, room: testRoom, stage: placeStage(testRoom, { x: 10, y: 20 }, 8, 6) }

const model = initialPlanState.models[0]
/** A speaker at ear height (so distances are flat), pointing along +y (0°) unless told otherwise. */
function speaker(id: string, x: number, y: number, powerW = 100, aimDeg = 0): PlacedSpeaker {
  return { id, name: id, role: 'main', position: { x, y }, heightM: 1.2, aimDeg, tiltDeg: 0, modelId: model.id, powerW }
}
/** The front edge of the test stage: where a main speaker would stand. */
const frontEdgeY = stageBounds(testPlan.stage).y1
/** A main at the middle of the stage's front edge, facing out from the stage (180°, towards y = 0). */
const frontMain = speaker('main', 10, frontEdgeY, 100, 180)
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

  it('defaults to the whole room (seats near the stage are left out anyway)', () => {
    expect(defaultAudienceArea({ widthM: 20, lengthM: 40 })).toEqual({ x1: 0, y1: 0, x2: 20, y2: 40 })
  })

  it('does not count spots on the stage or within 3 m of it as seats', () => {
    const stage = testPlan.stage
    const box = stageBounds(stage)
    expect(isSeat(stage, { x: 10, y: 20 })).toBe(false) // on the stage
    expect(isSeat(stage, { x: 10, y: box.y1 - STAGE_CLEARANCE_M })).toBe(false) // exactly 3 m in front
    expect(isSeat(stage, { x: 10, y: box.y1 - STAGE_CLEARANCE_M - 0.01 })).toBe(true)
    // Off a corner the gap is measured straight to the corner.
    expect(distanceToStage(stage, { x: box.x2 + 3, y: box.y2 + 4 })).toBeCloseTo(5, 9)
    // Even with a speaker in the middle of the stage, the loudest seat is outside the gap.
    const c = coverageOf(withArea([speaker('main', 10, 20)]))!
    expect(distanceToStage(stage, c.loudest.point)).toBeGreaterThan(STAGE_CLEARANCE_M)
  })

  it('finds the quietest spot at the back and the loudest just in front of the stage, for a main facing out from its front edge', () => {
    const c = coverageOf(withArea([frontMain]))!
    expect(c.quietest.point.y).toBeGreaterThan(39)
    expect(c.loudest.point.y).toBeLessThan(frontEdgeY - STAGE_CLEARANCE_M)
    expect(c.loudest.point.y).toBeGreaterThan(frontEdgeY - STAGE_CLEARANCE_M - 1)
    expect(c.spreadDb).toBeCloseTo(c.loudest.levelDb - c.quietest.levelDb, 9)
    expect(c.verdict).toBe('uneven')
  })

  it('agrees with the inverse square law plus the off-axis loss at each spot', () => {
    const c = coverageOf(withArea([frontMain]))!
    const at = (p: { x: number; y: number }) => speakerLevelAt(frontMain, model, p, DEFAULT_EAR_HEIGHT_M)
    const far = at(c.quietest.point)
    const near = at(c.loudest.point)
    expect(c.spreadDb).toBeCloseTo(20 * Math.log10(far.distanceM / near.distanceM) + near.offAxisDb - far.offAxisDb, 9)
  })

  it('gets more even when a second main covers the back of the stage too', () => {
    const before = coverageOf(withArea([frontMain]))!
    const after = coverageOf(withArea([frontMain, speaker('back', 10, stageBounds(testPlan.stage).y2, 100, 0)]))!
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
    expect(state.audienceArea).toEqual({ x1: 0, y1: 0, x2: 12, y2: 15 })
  })
})
