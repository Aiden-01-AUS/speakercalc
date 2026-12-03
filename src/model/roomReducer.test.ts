import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ROOM_LENGTH_M,
  DEFAULT_ROOM_WIDTH_M,
  DEFAULT_SPEAKER_HEIGHT_M,
  initialPlanState,
  MAX_STAGE_HEIGHT_M,
  roomSizeProblem,
  speakerHeightProblem,
  tiltProblem,
  type PlanState,
} from './room'
import { DEFAULT_STAGE_DEPTH_M, DEFAULT_STAGE_WIDTH_M, defaultStage, isOnStage, placeStage, rectStage, STAGE_ID, stageBounds } from './stage'
import { bearingDeg, rectCentre, rotatePoint, wrapDeg } from '../acoustics/geometry'
import { planReducer, type PlanAction } from './roomReducer'

/** These tests are laid out for a 20 m × 40 m room and an 8 m × 6 m stage in the middle, whatever the app's defaults are. */
const testRoom = { widthM: 20, lengthM: 40 }
const testPlan: PlanState = { ...initialPlanState, room: testRoom, stage: placeStage(testRoom, { x: 10, y: 20 }, 8, 6) }

function run(...actions: PlanAction[]): PlanState {
  return actions.reduce(planReducer, testPlan)
}

const addMain: PlanAction = { type: 'addSpeaker', role: 'main' }
const addDelay: PlanAction = { type: 'addSpeaker', role: 'delay' }

describe('room plan', () => {
  it('opens as an empty room of the default size', () => {
    expect(initialPlanState.room).toEqual({ widthM: DEFAULT_ROOM_WIDTH_M, lengthM: DEFAULT_ROOM_LENGTH_M })
    expect(initialPlanState.speakers).toEqual([])
  })

  it('puts four mains at the middle of the stage edges (front, back, left, right), then delays', () => {
    const state = run(addMain, addMain, addMain, addMain, addDelay)
    expect(state.speakers.map((s) => [s.name, s.role])).toEqual([
      ['Main 1', 'main'],
      ['Main 2', 'main'],
      ['Main 3', 'main'],
      ['Main 4', 'main'],
      ['Delay 1', 'delay'],
    ])
    const { x1, y1, x2, y2 } = stageBounds(testPlan.stage)
    const middle = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }
    expect(state.speakers.slice(0, 4).map((s) => s.position)).toEqual([
      { x: middle.x, y: y1 },
      { x: middle.x, y: y2 },
      { x: x1, y: middle.y },
      { x: x2, y: middle.y },
    ])
    // The delay starts halfway between the back of the stage and the back wall.
    expect(state.speakers[4].position).toEqual({ x: middle.x, y: (y2 + testPlan.room.lengthM) / 2 })
  })

  it('adds mains and delays in any order, each with its own numbering, model and starting spot', () => {
    const state = run(addDelay, addMain, addDelay, addMain)
    expect(state.speakers.map((s) => [s.name, s.role])).toEqual([
      ['Delay 1', 'delay'],
      ['Main 1', 'main'],
      ['Delay 2', 'delay'],
      ['Main 2', 'main'],
    ])
    const { y1, y2 } = stageBounds(testPlan.stage)
    const [delay1, main1, delay2, main2] = state.speakers
    expect(main1.position.y).toBe(y1)
    expect(main2.position.y).toBe(y2)
    // Delays step 2 m apart however many mains came between them.
    expect(delay2.position.y - delay1.position.y).toBeCloseTo(2, 9)
    expect(delay1.modelId).toBe(run(addMain, addMain, addMain, addMain, addDelay).speakers[4].modelId)
    expect(main1.modelId).toBe(run(addMain).speakers[0].modelId)
  })

  it('puts mains after the fourth along the front edge, 2 m apart, never on top of another speaker', () => {
    const state = run(addMain, addMain, addMain, addMain, addMain, addMain, addMain)
    const { x1, y1, x2 } = stageBounds(testPlan.stage)
    const middleX = (x1 + x2) / 2
    expect(state.speakers.slice(4).map((s) => s.position)).toEqual([
      { x: middleX - 2, y: y1 },
      { x: middleX + 2, y: y1 },
      { x: middleX - 4, y: y1 },
    ])
    const spots = state.speakers.map((s) => `${s.position.x},${s.position.y}`)
    expect(new Set(spots).size).toBe(spots.length)
  })

  it('starts with a default-size stage in the middle of the room', () => {
    const { x1, y1, x2, y2 } = stageBounds(initialPlanState.stage)
    expect([x2 - x1, y2 - y1]).toEqual([DEFAULT_STAGE_WIDTH_M, DEFAULT_STAGE_DEPTH_M])
    expect([(x1 + x2) / 2, (y1 + y2) / 2]).toEqual([initialPlanState.room.widthM / 2, initialPlanState.room.lengthM / 2])
    // A room smaller than the stage gets a stage as big as the room.
    expect(defaultStage({ widthM: 5, lengthM: 5 })).toEqual(rectStage({ x1: 0, y1: 0, x2: 5, y2: 5 }))
  })

  it('moves the stage by its centre without shrinking it, sliding it along the wall instead', () => {
    const place = (x: number, y: number, widthM: number, depthM: number) =>
      stageBounds(planReducer(testPlan, { type: 'placeStage', centre: { x, y }, widthM, depthM }).stage)
    expect(place(10, 30, 8, 6)).toEqual({ x1: 6, y1: 27, x2: 14, y2: 33 })
    // Pushed past the left and back walls: same size, up against them.
    expect(place(-50, 99, 8, 6)).toEqual({ x1: 0, y1: 34, x2: 8, y2: 40 })
    // Bigger than the room: as big as the room. Smaller than the limit: the limit.
    expect(place(10, 20, 30, 0.1)).toEqual({ x1: 0, y1: 19.75, x2: 20, y2: 20.25 })
    expect(planReducer(testPlan, { type: 'placeStage', centre: { x: Number.NaN, y: 1 }, widthM: 8, depthM: 6 })).toBe(testPlan)
  })

  it('carries speakers on the stage with it, and leaves the rest', () => {
    // Four mains on the stage edges, a delay out in the audience, a listener.
    let state = run(addMain, addMain, addMain, addMain, addDelay, { type: 'addListener' })
    // A speaker in the middle of the stage, and one just off its front edge.
    const [inside, justOff] = [state.speakers[0].id, state.speakers[1].id]
    state = planReducer(state, { type: 'moveItem', id: inside, position: { x: 10, y: 20 } })
    state = planReducer(state, { type: 'moveItem', id: justOff, position: { x: 10, y: stageBounds(testPlan.stage).y1 - 0.5 } })
    const before = state

    const moved = planReducer(state, { type: 'placeStage', centre: { x: 12, y: 25 }, widthM: 8, depthM: 6 })
    const dx = 2
    const dy = 5
    const at = (st: typeof state, i: number) => st.speakers[i].position
    // Slid along with the stage:
    for (const i of [0, 2, 3]) expect(at(moved, i)).toEqual({ x: at(before, i).x + dx, y: at(before, i).y + dy })
    // Left where they were: the one just off the stage, the delay, and the listener.
    expect(at(moved, 1)).toEqual(at(before, 1))
    expect(at(moved, 4)).toEqual(at(before, 4))
    expect(moved.listeners[0].position).toEqual(before.listeners[0].position)
  })

  it('keeps edge speakers at the same place on the edge when the stage is resized', () => {
    const state = run(addMain, addMain, addMain, addMain)
    // Make the stage twice as wide and twice as deep, from its front-left corner.
    const { x1, y1, x2, y2 } = stageBounds(state.stage)
    const bigger = planReducer(state, { type: 'setStage', stage: rectStage({ x1, y1, x2: x1 + 2 * (x2 - x1), y2: y1 + 2 * (y2 - y1) }) })
    const s = stageBounds(bigger.stage)
    const middle = { x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 }
    expect(bigger.speakers.map((sp) => sp.position)).toEqual([
      { x: middle.x, y: s.y1 },
      { x: middle.x, y: s.y2 },
      { x: s.x1, y: middle.y },
      { x: s.x2, y: middle.y },
    ])
  })

  it('points new speakers away from the middle of the stage, level', () => {
    const state = run(addMain, addMain, addMain, addMain, addDelay)
    const b = stageBounds(testPlan.stage)
    const centre = { x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2 }
    for (const s of state.speakers) {
      expect(s.aimDeg).toBeCloseTo(bearingDeg(centre, s.position), 9)
      expect(s.tiltDeg).toBe(0)
    }
    // So the front main faces the front wall, the back main and the delay face the back, and the side mains face their sides.
    expect(state.speakers.map((s) => Math.abs(Math.round(s.aimDeg)))).toEqual([180, 0, 90, 90, 0])
  })

  it('turns a speaker to any aim (kept between −180° and 180°) and tilts it within ±90°', () => {
    const state = run(addMain)
    const id = state.speakers[0].id
    expect(planReducer(state, { type: 'setAim', id, aimDeg: 270 }).speakers[0].aimDeg).toBeCloseTo(-90, 9)
    expect(planReducer(state, { type: 'setAim', id, aimDeg: Number.NaN })).toBe(state)
    expect(planReducer(state, { type: 'setTilt', id, tiltDeg: -15 }).speakers[0].tiltDeg).toBe(-15)
    expect(planReducer(state, { type: 'setTilt', id, tiltDeg: 91 })).toBe(state)
    expect(tiltProblem(-90)).toBeNull()
    expect(tiltProblem(-91)).toMatch(/Tilt/)
  })

  it('swaps the stage to a starting shape in the same rectangle, and edits its corners', () => {
    let state = planReducer(testPlan, { type: 'setStageShape', shape: 'l-shape' })
    expect(stageBounds(state.stage)).toEqual(stageBounds(testPlan.stage))
    expect(state.stage.points).toHaveLength(6)
    state = planReducer(state, { type: 'addStageCorner', edgeIndex: 0 })
    expect(state.stage.points).toHaveLength(7)
    state = planReducer(state, { type: 'removeStageCorner', index: 1 })
    expect(state.stage.points).toHaveLength(6)
    const moved = planReducer(state, { type: 'moveStageCorner', index: 0, point: { x: 3, y: 15 } })
    expect(moved.stage.points[0]).toEqual({ x: 3, y: 15 })
    // A move that would cross edges, or a bad number, is refused.
    expect(planReducer(state, { type: 'moveStageCorner', index: 4, point: { x: 30, y: 0 } })).toBe(state)
    expect(planReducer(state, { type: 'moveStageCorner', index: 0, point: { x: Number.NaN, y: 1 } })).toBe(state)
    expect(planReducer(state, { type: 'addStageCorner', edgeIndex: 99 })).toBe(state)
  })

  it('keeps a main on the stage edge when a corner of that edge is dragged', () => {
    let state = run(addMain)
    const main = state.speakers[0].position
    // Drag the front-right corner (index 1) 2 m further right: the front edge gets longer.
    const corner = state.stage.points[1]
    state = planReducer(state, { type: 'moveStageCorner', index: 1, point: { x: corner.x + 2, y: corner.y } })
    expect(state.speakers[0].position).toEqual({ x: main.x + 1, y: main.y })
  })

  it('turns the stage round its middle, carrying speakers on it round with their aim, and leaving the rest', () => {
    // Four mains on the stage edges, and a delay out in the audience.
    const state = run(addMain, addMain, addMain, addMain, addDelay)
    const centre = rectCentre(stageBounds(state.stage))
    const byDeg = 30
    const turned = planReducer(state, { type: 'rotateStage', byDeg })
    turned.stage.points.forEach((p, i) => {
      const expected = rotatePoint(state.stage.points[i], centre, byDeg)
      expect(p.x).toBeCloseTo(expected.x, 9)
      expect(p.y).toBeCloseTo(expected.y, 9)
    })
    for (const i of [0, 1, 2, 3]) {
      const [before, after] = [state.speakers[i], turned.speakers[i]]
      const expected = rotatePoint(before.position, centre, byDeg)
      expect(after.position.x).toBeCloseTo(expected.x, 9)
      expect(after.position.y).toBeCloseTo(expected.y, 9)
      expect(isOnStage(turned.stage, after.position)).toBe(true)
      // Still facing straight out from the stage.
      expect(wrapDeg(after.aimDeg - before.aimDeg - byDeg)).toBeCloseTo(0, 9)
    }
    expect(turned.speakers[4]).toEqual(state.speakers[4])
    // Turning back puts everything where it was.
    const back = planReducer(turned, { type: 'rotateStage', byDeg: -byDeg })
    back.speakers.forEach((s, i) => expect(s.position.x).toBeCloseTo(state.speakers[i].position.x, 9))
  })

  it('refuses a turn that would push a corner through a wall, or a bad number', () => {
    // A stage the full width of the room has no room to turn at all.
    const wide = planReducer(testPlan, { type: 'setStage', stage: rectStage({ x1: 0, y1: 10, x2: testRoom.widthM, y2: 12 }) })
    expect(planReducer(wide, { type: 'rotateStage', byDeg: 10 })).toBe(wide)
    expect(planReducer(wide, { type: 'rotateStage', byDeg: Number.NaN })).toBe(wide)
  })

  it('raises and lowers the speakers on the stage with its height, and no others', () => {
    const state = run(addMain, addMain, addDelay)
    const raised = planReducer(state, { type: 'setStageHeight', heightM: 1.5 })
    expect(raised.stageHeightM).toBe(1.5)
    expect(raised.speakers[0].heightM).toBeCloseTo(state.speakers[0].heightM + 1.5, 9)
    expect(raised.speakers[1].heightM).toBeCloseTo(state.speakers[1].heightM + 1.5, 9)
    expect(raised.speakers[2].heightM).toBe(state.speakers[2].heightM)
    const lowered = planReducer(raised, { type: 'setStageHeight', heightM: 0.5 })
    expect(lowered.speakers[0].heightM).toBeCloseTo(state.speakers[0].heightM + 0.5, 9)
    expect(planReducer(state, { type: 'setStageHeight', heightM: MAX_STAGE_HEIGHT_M + 1 })).toBe(state)
    expect(planReducer(state, { type: 'setStageHeight', heightM: Number.NaN })).toBe(state)
  })

  it('keeps a speaker on the stage from going below the stage top', () => {
    const state = run(addMain, { type: 'setStageHeight', heightM: 2 })
    const id = state.speakers[0].id
    expect(planReducer(state, { type: 'setHeight', id, heightM: 1.9 })).toBe(state)
    expect(planReducer(state, { type: 'setHeight', id, heightM: 2 }).speakers[0].heightM).toBe(2)
    expect(speakerHeightProblem(state, state.speakers[0], 1.9)).toMatch(/stage top/)
  })

  it('keeps a speaker the same height above what it stands on when it moves on or off the stage', () => {
    let state = run(addMain, { type: 'setStageHeight', heightM: 1.5 })
    const id = state.speakers[0].id
    const onStage = state.speakers[0]
    expect(onStage.heightM).toBeCloseTo(DEFAULT_SPEAKER_HEIGHT_M + 1.5, 9)
    state = planReducer(state, { type: 'moveItem', id, position: { x: 2, y: 2 } })
    expect(state.speakers[0].heightM).toBeCloseTo(DEFAULT_SPEAKER_HEIGHT_M, 9)
    state = planReducer(state, { type: 'moveItem', id, position: onStage.position })
    expect(state.speakers[0].heightM).toBeCloseTo(onStage.heightM, 9)
    // The stage moved under a speaker on the floor lifts it onto the stage too.
    state = planReducer(state, { type: 'moveItem', id, position: { x: 2, y: 2 } })
    const b = stageBounds(state.stage)
    state = planReducer(state, { type: 'placeStage', centre: { x: 2 + (b.x2 - b.x1) / 2, y: 2 + (b.y2 - b.y1) / 2 }, widthM: b.x2 - b.x1, depthM: b.y2 - b.y1 })
    expect(isOnStage(state.stage, state.speakers[0].position)).toBe(true)
    expect(state.speakers[0].heightM).toBeCloseTo(DEFAULT_SPEAKER_HEIGHT_M + 1.5, 9)
  })

  it('selects the stage like a speaker', () => {
    expect(planReducer(testPlan, { type: 'select', id: STAGE_ID }).selectedId).toBe(STAGE_ID)
  })

  it('moves the stage, keeps it in the room, and refuses a sliver', () => {
    const set = (x1: number, y1: number, x2: number, y2: number) => planReducer(testPlan, { type: 'setStage', stage: rectStage({ x1, y1, x2, y2 }) }).stage
    expect(set(6, 0, 14, 6)).toEqual(rectStage({ x1: 6, y1: 0, x2: 14, y2: 6 }))
    expect(stageBounds(set(-3, 30, 8, 99))).toEqual({ x1: 0, y1: 30, x2: 8, y2: 40 })
    expect(set(5, 5, 5.2, 10)).toEqual(testPlan.stage)
  })

  it('selects a speaker as soon as it is added', () => {
    const state = run(addMain, addMain)
    expect(state.selectedId).toBe(state.speakers[1].id)
  })

  it('gives every speaker a different id', () => {
    const state = run(addMain, addMain, addMain, addMain)
    expect(new Set(state.speakers.map((s) => s.id)).size).toBe(4)
  })

  it('moves a speaker, but never outside the room', () => {
    const state = run(addMain)
    const id = state.speakers[0].id
    expect(planReducer(state, { type: 'moveItem', id, position: { x: 3.5, y: 12 } }).speakers[0].position).toEqual({
      x: 3.5,
      y: 12,
    })
    expect(planReducer(state, { type: 'moveItem', id, position: { x: -4, y: 99 } }).speakers[0].position).toEqual({
      x: 0,
      y: 40,
    })
  })

  it('renames an automatic name when the role changes, but keeps a typed one', () => {
    let state = run(addMain, addMain, addMain)
    const delay = state.speakers[2]
    state = planReducer(state, { type: 'setRole', id: delay.id, role: 'main' })
    expect(state.speakers[2]).toMatchObject({ role: 'main', name: 'Main 3' })

    state = planReducer(state, { type: 'renameItem', id: delay.id, name: 'Balcony fill' })
    state = planReducer(state, { type: 'setRole', id: delay.id, role: 'delay' })
    expect(state.speakers[2]).toMatchObject({ role: 'delay', name: 'Balcony fill' })
  })

  it('ignores a blank name', () => {
    const state = run(addMain)
    const renamed = planReducer(state, { type: 'renameItem', id: state.speakers[0].id, name: '   ' })
    expect(renamed.speakers[0].name).toBe('Main 1')
  })

  it('removes a speaker and clears the selection if it was selected', () => {
    const state = run(addMain, addMain)
    const removed = planReducer(state, { type: 'removeItem', id: state.speakers[1].id })
    expect(removed.speakers.map((s) => s.name)).toEqual(['Main 1'])
    expect(removed.selectedId).toBeNull()
  })

  it('pulls speakers back inside when the room shrinks', () => {
    let state = run(addMain, addMain, addMain, addMain, addDelay)
    state = planReducer(state, { type: 'resizeRoom', widthM: 12, lengthM: 15 })
    expect(state.room).toEqual({ widthM: 12, lengthM: 15 })
    for (const s of state.speakers) {
      expect(s.position.x).toBeLessThanOrEqual(12)
      expect(s.position.y).toBeLessThanOrEqual(15)
    }
    // The delay was beyond both new walls, so it stops in the corner.
    expect(state.speakers[4].position).toEqual({ x: 10, y: 15 })
  })

  it('keeps a speaker on the stage edge against a wall on that edge when the room gets narrower', () => {
    // A stage against the right wall, with a main on its right edge (the wall).
    const { widthM, lengthM } = testRoom
    let state = planReducer(testPlan, { type: 'setStage', stage: rectStage({ x1: widthM - 8, y1: 17, x2: widthM, y2: 23 }) })
    state = [addMain, addMain, addMain, addMain].reduce(planReducer, state)
    const right = state.speakers[3]
    expect(right.position.x).toBe(widthM)
    const narrower = planReducer(state, { type: 'resizeRoom', widthM: widthM - 2, lengthM })
    const moved = narrower.speakers[3].position
    expect(moved.x).toBeCloseTo(stageBounds(narrower.stage).x2, 9)
    expect(moved.y).toBeCloseTo(right.position.y, 9)
  })

  it('squeezes the stage with the room, or starts it again in the middle if nothing is left', () => {
    // The stage (x 6–14, y 17–23) is cut by the new back wall at 20 m.
    expect(stageBounds(planReducer(testPlan, { type: 'resizeRoom', widthM: 20, lengthM: 20 }).stage)).toEqual({ x1: 6, y1: 17, x2: 14, y2: 20 })
    // At 10 m long the whole stage is outside, so it goes back to the middle.
    const small = { widthM: 20, lengthM: 10 }
    expect(planReducer(testPlan, { type: 'resizeRoom', ...small }).stage).toEqual(defaultStage(small))
  })

  it('refuses a room size outside 5 to 200 m', () => {
    const state = run(addMain)
    expect(planReducer(state, { type: 'resizeRoom', widthM: 4, lengthM: 40 })).toBe(state)
    expect(planReducer(state, { type: 'resizeRoom', widthM: 20, lengthM: 201 })).toBe(state)
    expect(planReducer(state, { type: 'resizeRoom', widthM: Number.NaN, lengthM: 40 })).toBe(state)
    expect(roomSizeProblem(4, 40)).toMatch(/Width/)
    expect(roomSizeProblem(20, 40)).toBeNull()
  })
})

describe('speaker models and power', () => {
  it('gives mains the loudest model and delays the smallest, at 1/10 of rated power', () => {
    const state = run(addMain, addMain, addMain, addMain, addDelay)
    expect(state.speakers.map((s) => [s.modelId, s.powerW])).toEqual([
      ['example-15-two-way', 50],
      ['example-15-two-way', 50],
      ['example-15-two-way', 50],
      ['example-15-two-way', 50],
      ['example-column-fill', 6],
    ])
  })

  it('changes a speaker to another model in the library, but not to an unknown one', () => {
    const state = run(addMain)
    const id = state.speakers[0].id
    expect(planReducer(state, { type: 'setModel', id, modelId: 'example-12-two-way' }).speakers[0].modelId).toBe(
      'example-12-two-way',
    )
    expect(planReducer(state, { type: 'setModel', id, modelId: 'nope' })).toBe(state)
  })

  it('sets power, allows 0 W (off), and refuses negative or silly values', () => {
    const state = run(addMain)
    const id = state.speakers[0].id
    expect(planReducer(state, { type: 'setPower', id, powerW: 120 }).speakers[0].powerW).toBe(120)
    expect(planReducer(state, { type: 'setPower', id, powerW: 0 }).speakers[0].powerW).toBe(0)
    expect(planReducer(state, { type: 'setPower', id, powerW: -1 })).toBe(state)
    expect(planReducer(state, { type: 'setPower', id, powerW: Number.NaN })).toBe(state)
  })

  it('adds imported models to the library', () => {
    const extra = { ...initialPlanState.models[0], id: 'real-1', model: 'Real One' }
    const state = planReducer(testPlan, { type: 'importModels', models: [extra] })
    expect(state.models.map((m) => m.id)).toContain('real-1')
    expect(state.models).toHaveLength(initialPlanState.models.length + 1)
  })

  it('does nothing when the library is empty', () => {
    const empty = { ...testPlan, models: [] }
    expect(planReducer(empty, addMain)).toBe(empty)
  })
})

describe('listeners and delay settings', () => {
  const addListener: PlanAction = { type: 'addListener' }

  it('adds listeners named A, B, ... between the stage and the back wall, and shows the newest', () => {
    const state = run(addListener, addListener)
    const { x1, x2, y2 } = stageBounds(testPlan.stage)
    const y = y2 + 0.75 * (testPlan.room.lengthM - y2)
    expect(state.listeners.map((l) => [l.name, l.position])).toEqual([
      ['Listener A', { x: (x1 + x2) / 2, y }],
      ['Listener B', { x: (x1 + x2) / 2 + 2, y }],
    ])
    expect(state.activeListenerId).toBe(state.listeners[1].id)
  })

  it('moves and renames a listener the same way as a speaker, and keeps it inside', () => {
    let state = run(addListener)
    const id = state.listeners[0].id
    state = planReducer(state, { type: 'moveItem', id, position: { x: 50, y: 5 } })
    state = planReducer(state, { type: 'renameItem', id, name: 'Front of house' })
    expect(state.listeners[0]).toMatchObject({ name: 'Front of house', position: { x: 20, y: 5 } })
  })

  it('keeps showing the last selected listener while a speaker is selected', () => {
    let state = run(addListener, addMain)
    expect(state.selectedId).toBe(state.speakers[0].id)
    expect(state.activeListenerId).toBe(state.listeners[0].id)
    state = planReducer(state, { type: 'select', id: state.listeners[0].id })
    expect(state.selectedId).toBe(state.listeners[0].id)
  })

  it('switches to another listener when the shown one is removed', () => {
    let state = run(addListener, addListener)
    state = planReducer(state, { type: 'removeItem', id: state.listeners[1].id })
    expect(state.activeListenerId).toBe(state.listeners[0].id)
    state = planReducer(state, { type: 'removeItem', id: state.listeners[0].id })
    expect(state.activeListenerId).toBeNull()
  })

  it('starts at 20 °C and 15 ms, and refuses values outside the limits', () => {
    expect(initialPlanState.temperatureC).toBe(20)
    expect(initialPlanState.offsetMs).toBe(15)
    const state = run({ type: 'setTemperature', temperatureC: 35 }, { type: 'setOffset', offsetMs: 10 })
    expect([state.temperatureC, state.offsetMs]).toEqual([35, 10])
    expect(planReducer(state, { type: 'setTemperature', temperatureC: 80 })).toBe(state)
    expect(planReducer(state, { type: 'setOffset', offsetMs: -1 })).toBe(state)
  })
})

describe('heights', () => {
  it('starts speakers at 2.5 m and listeners at 1.2 m (seated ears)', () => {
    const state = run(addMain, { type: 'addListener' })
    expect(state.speakers[0].heightM).toBe(2.5)
    expect(state.listeners[0].heightM).toBe(1.2)
  })

  it('sets a height between 0 and 20 m, and refuses others', () => {
    const state = run(addMain)
    const id = state.speakers[0].id
    expect(planReducer(state, { type: 'setHeight', id, heightM: 4 }).speakers[0].heightM).toBe(4)
    expect(planReducer(state, { type: 'setHeight', id, heightM: -1 })).toBe(state)
    expect(planReducer(state, { type: 'setHeight', id, heightM: 25 })).toBe(state)
  })
})
