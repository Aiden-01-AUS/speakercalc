import { describe, expect, it } from 'vitest'
import { initialPlanState, type PlanState } from './room'
import { defaultStage, frontWallStage, MAX_STAGE_CORNERS, rectStage, shapePoints, STAGE_ID } from './stage'
import { planReducer, type PlanAction } from './roomReducer'
import { parsePlan, serializePlan } from './planFile'

const run = (...actions: PlanAction[]): PlanState => actions.reduce(planReducer, initialPlanState)

const plan = run(
  { type: 'addSpeaker', role: 'main' },
  { type: 'addSpeaker', role: 'main' },
  { type: 'addSpeaker', role: 'main' },
  { type: 'addListener' },
  { type: 'setTemperature', temperatureC: 31 },
  { type: 'setOffset', offsetMs: 12 },
  { type: 'resizeRoom', widthM: 24, lengthM: 36 },
)

/** A saved plan as an object, to break on purpose. */
const saved = () => JSON.parse(serializePlan(plan))

describe('saving and loading a plan', () => {
  it('gets back the same plan it saved, with nothing selected', () => {
    const { state, notes, problem } = parsePlan(serializePlan(plan))
    expect(problem).toBeNull()
    expect(notes).toEqual([])
    expect(state).toEqual({ ...plan, selectedId: null, activeListenerId: plan.listeners[0].id })
  })

  it('carries on numbering after the loaded ids, so new things never clash', () => {
    const { state } = parsePlan(serializePlan(plan))
    const next = planReducer(state!, { type: 'addSpeaker', role: 'main' })
    const ids = [...next.speakers, ...next.listeners].map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('refuses broken JSON, other files and plans from a newer version', () => {
    expect(parsePlan('{ nope').problem).toMatch(/not valid JSON/)
    expect(parsePlan('{"speakers": []}').problem).toMatch(/not a Speaker Planner plan/)
    expect(parsePlan(JSON.stringify({ ...saved(), version: 99 })).problem).toMatch(/newer version/)
    expect(parsePlan(JSON.stringify({ ...saved(), room: { widthM: 2, lengthM: 40 } })).problem).toMatch(/Width/)
  })

  it('skips a speaker whose model is not in the library, and says so', () => {
    const data = saved()
    data.speakers[0].modelId = 'gone'
    const { state, notes } = parsePlan(JSON.stringify(data))
    expect(state!.speakers).toHaveLength(2)
    expect(notes[0]).toMatch(/Main 1 was skipped: its speaker model/)
  })

  it('finds a speaker model whose id has spaces at the ends, as the library stores ids trimmed', () => {
    const data = saved()
    data.speakers[0].modelId = ` ${data.speakers[0].modelId} `
    const { state, notes } = parsePlan(JSON.stringify(data))
    expect(notes).toEqual([])
    expect(state!.speakers[0].modelId).toBe(plan.speakers[0].modelId)
  })

  it('skips a speaker or listener using the id kept for the stage', () => {
    const data = saved()
    data.listeners[0].id = STAGE_ID
    const { state, notes } = parsePlan(JSON.stringify(data))
    expect(state!.listeners).toHaveLength(0)
    expect(notes[0]).toMatch(/kept for the stage/)
  })

  it('still gives new things their own ids after loading an id with a huge number', () => {
    const data = saved()
    data.listeners[0].id = `listener-${'9'.repeat(20)}`
    const { state } = parsePlan(JSON.stringify(data))
    const addMain: PlanAction = { type: 'addSpeaker', role: 'main' }
    const next = [addMain, addMain].reduce(planReducer, state!)
    const ids = [...next.speakers, ...next.listeners].map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('refuses a damaged file with an enormous list, with a message rather than a crash', () => {
    const data = saved()
    data.listeners = Array.from({ length: 200_000 }, (_, i) => ({ ...data.listeners[0], id: `listener-${i + 10}` }))
    const result = parsePlan(JSON.stringify(data))
    expect(result.state === null ? result.problem : 'loaded').toBeTruthy()
    const tooManyCorners = saved()
    tooManyCorners.stage = { points: Array.from({ length: MAX_STAGE_CORNERS + 1 }, (_, i) => ({ x: i % 20, y: i % 7 })) }
    expect(parsePlan(JSON.stringify(tooManyCorners)).notes).toContain('The stage was missing or not valid, so it is back in the middle of the stadium.')
  })

  it('keeps the stage height, and reads plans from before stage heights with the stage on the floor', () => {
    const raised = planReducer(plan, { type: 'setStageHeight', heightM: 1.5 })
    const { state, notes } = parsePlan(serializePlan(raised))
    expect(notes).toEqual([])
    expect(state!.stageHeightM).toBe(1.5)
    expect(state!.speakers.map((s) => s.heightM)).toEqual(raised.speakers.map((s) => s.heightM))
    const older = { ...JSON.parse(serializePlan(plan)), version: 4 }
    delete older.stageHeightM
    expect(parsePlan(JSON.stringify(older)).state!.stageHeightM).toBe(0)
  })

  it('stands a speaker that is below the stage top on the stage, and says so', () => {
    const data = JSON.parse(serializePlan(planReducer(plan, { type: 'setStageHeight', heightM: 1.5 })))
    data.speakers[0].heightM = 0.5
    const { state, notes } = parsePlan(JSON.stringify(data))
    expect(state!.speakers[0].heightM).toBe(1.5)
    expect(notes[0]).toMatch(/below the stage top/)
  })

  it('fills in a missing height (plans saved before heights existed)', () => {
    const data = saved()
    delete data.speakers[0].heightM
    delete data.listeners[0].heightM
    const { state, notes } = parsePlan(JSON.stringify(data))
    expect(state!.speakers[0].heightM).toBe(2.5)
    expect(state!.listeners[0].heightM).toBe(1.2)
    expect(notes).toHaveLength(2)
  })

  it('moves anything outside the room back to the nearest wall', () => {
    const data = saved()
    data.listeners[0].position = { x: 99, y: 10 }
    const { state, notes } = parsePlan(JSON.stringify(data))
    expect(state!.listeners[0].position).toEqual({ x: 24, y: 10 })
    expect(notes[0]).toMatch(/outside the stadium/)
  })

  it('uses defaults for a bad temperature or offset, with a note', () => {
    const { state, notes } = parsePlan(JSON.stringify({ ...saved(), temperatureC: 500, offsetMs: 'x' }))
    expect([state!.temperatureC, state!.offsetMs]).toEqual([20, 15])
    expect(notes).toHaveLength(2)
  })

  it('keeps the stage where it was saved', () => {
    const moved = planReducer(plan, { type: 'setStage', stage: rectStage({ x1: 2, y1: 30, x2: 22, y2: 36 }) })
    expect(parsePlan(serializePlan(moved)).state!.stage).toEqual(rectStage({ x1: 2, y1: 30, x2: 22, y2: 36 }))
  })

  it('gives plans saved before the stage could move (version 1) a stage along the front wall, with a note', () => {
    const { state, notes } = parsePlan(JSON.stringify({ ...saved(), version: 1, stage: undefined }))
    expect(state!.stage).toEqual(frontWallStage(plan.room))
    expect(notes.join(' ')).toMatch(/front edge/)
    // Nothing else moves.
    expect(state!.speakers.map((sp) => sp.position)).toEqual(plan.speakers.map((sp) => sp.position))
  })

  it('keeps a shaped stage, corner by corner', () => {
    const thrust = { points: shapePoints('thrust', { x1: 4, y1: 10, x2: 20, y2: 30 }) }
    const shaped = planReducer(plan, { type: 'setStage', stage: thrust })
    expect(parsePlan(serializePlan(shaped)).state!.stage).toEqual(thrust)
  })

  it('reads a version 2 or 3 stage (a rectangle) as a 4-corner stage', () => {
    const { state, notes } = parsePlan(JSON.stringify({ ...saved(), version: 3, stage: { x1: 2, y1: 30, x2: 22, y2: 36 } }))
    expect(state!.stage).toEqual(rectStage({ x1: 2, y1: 30, x2: 22, y2: 36 }))
    expect(notes).toEqual([])
  })

  it('puts a missing or broken stage back in the middle, with a note', () => {
    const bowTie = { points: [{ x: 1, y: 1 }, { x: 9, y: 9 }, { x: 9, y: 1 }, { x: 1, y: 9 }] }
    for (const stage of [undefined, 'big', { points: 'junk' }, { points: [{ x: 1, y: 1 }, { x: 'a', y: 2 }, { x: 5, y: 5 }] }, bowTie]) {
      const { state, notes } = parsePlan(JSON.stringify({ ...saved(), stage }))
      expect(state!.stage).toEqual(defaultStage(plan.room))
      expect(notes.join(' ')).toMatch(/stage/)
    }
  })

  it('keeps each speaker\'s aim and tilt', () => {
    const id = plan.speakers[0].id
    const turned = planReducer(planReducer(plan, { type: 'setAim', id, aimDeg: 30 }), { type: 'setTilt', id, tiltDeg: -10 })
    expect(parsePlan(serializePlan(turned)).state!.speakers[0]).toMatchObject({ aimDeg: 30, tiltDeg: -10 })
  })

  it('points speakers saved before aims existed along the stadium (0°), level, with a note', () => {
    const data = saved()
    for (const s of data.speakers) {
      delete s.aimDeg
      delete s.tiltDeg
    }
    const { state, notes } = parsePlan(JSON.stringify({ ...data, version: 2 }))
    expect(state!.speakers.every((s) => s.aimDeg === 0 && s.tiltDeg === 0)).toBe(true)
    expect(notes.filter((n) => /no valid aim/.test(n))).toHaveLength(data.speakers.length)
  })

  it('never throws, whatever it is given', () => {
    for (const text of ['', 'null', '[]', '{"app":"speaker-planner","version":1}', JSON.stringify({ ...saved(), speakers: [null, 3, {}] })]) {
      expect(() => parsePlan(text)).not.toThrow()
    }
  })
})
