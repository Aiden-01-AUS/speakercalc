import { describe, expect, it } from 'vitest'
import { DEFAULT_ROOM_LENGTH_M, DEFAULT_ROOM_WIDTH_M, initialPlanState, roomSizeProblem, type PlanState } from './room'
import { planReducer, type PlanAction } from './roomReducer'

/** These tests are laid out for a 20 m × 40 m room, whatever the app's default size is. */
const testPlan: PlanState = { ...initialPlanState, room: { widthM: 20, lengthM: 40 } }

function run(...actions: PlanAction[]): PlanState {
  return actions.reduce(planReducer, testPlan)
}

const add: PlanAction = { type: 'addSpeaker' }

describe('room plan', () => {
  it('opens as an empty room of the default size', () => {
    expect(initialPlanState.room).toEqual({ widthM: DEFAULT_ROOM_WIDTH_M, lengthM: DEFAULT_ROOM_LENGTH_M })
    expect(initialPlanState.speakers).toEqual([])
  })

  it('makes two mains by the stage, then delays', () => {
    const state = run(add, add, add)
    expect(state.speakers.map((s) => [s.name, s.role])).toEqual([
      ['Main 1', 'main'],
      ['Main 2', 'main'],
      ['Delay 1', 'delay'],
    ])
    expect(state.speakers[0].position).toEqual({ x: 5, y: 1 })
    expect(state.speakers[1].position).toEqual({ x: 15, y: 1 })
    expect(state.speakers[2].position).toEqual({ x: 10, y: 20 })
  })

  it('selects a speaker as soon as it is added', () => {
    const state = run(add, add)
    expect(state.selectedId).toBe(state.speakers[1].id)
  })

  it('gives every speaker a different id', () => {
    const state = run(add, add, add, add)
    expect(new Set(state.speakers.map((s) => s.id)).size).toBe(4)
  })

  it('moves a speaker, but never outside the room', () => {
    const state = run(add)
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
    let state = run(add, add, add)
    const delay = state.speakers[2]
    state = planReducer(state, { type: 'setRole', id: delay.id, role: 'main' })
    expect(state.speakers[2]).toMatchObject({ role: 'main', name: 'Main 3' })

    state = planReducer(state, { type: 'renameItem', id: delay.id, name: 'Balcony fill' })
    state = planReducer(state, { type: 'setRole', id: delay.id, role: 'delay' })
    expect(state.speakers[2]).toMatchObject({ role: 'delay', name: 'Balcony fill' })
  })

  it('ignores a blank name', () => {
    const state = run(add)
    const renamed = planReducer(state, { type: 'renameItem', id: state.speakers[0].id, name: '   ' })
    expect(renamed.speakers[0].name).toBe('Main 1')
  })

  it('removes a speaker and clears the selection if it was selected', () => {
    const state = run(add, add)
    const removed = planReducer(state, { type: 'removeItem', id: state.speakers[1].id })
    expect(removed.speakers.map((s) => s.name)).toEqual(['Main 1'])
    expect(removed.selectedId).toBeNull()
  })

  it('pulls speakers back inside when the room shrinks', () => {
    let state = run(add, add, add)
    state = planReducer(state, { type: 'resizeRoom', widthM: 12, lengthM: 15 })
    expect(state.room).toEqual({ widthM: 12, lengthM: 15 })
    expect(state.speakers[1].position).toEqual({ x: 12, y: 1 })
    expect(state.speakers[2].position).toEqual({ x: 10, y: 15 })
  })

  it('refuses a room size outside 5 to 200 m', () => {
    const state = run(add)
    expect(planReducer(state, { type: 'resizeRoom', widthM: 4, lengthM: 40 })).toBe(state)
    expect(planReducer(state, { type: 'resizeRoom', widthM: 20, lengthM: 201 })).toBe(state)
    expect(planReducer(state, { type: 'resizeRoom', widthM: Number.NaN, lengthM: 40 })).toBe(state)
    expect(roomSizeProblem(4, 40)).toMatch(/Width/)
    expect(roomSizeProblem(20, 40)).toBeNull()
  })
})

describe('speaker models and power', () => {
  it('gives mains the loudest model and delays the smallest, at 1/10 of rated power', () => {
    const state = run(add, add, add)
    expect(state.speakers.map((s) => [s.modelId, s.powerW])).toEqual([
      ['example-15-two-way', 50],
      ['example-15-two-way', 50],
      ['example-column-fill', 6],
    ])
  })

  it('changes a speaker to another model in the library, but not to an unknown one', () => {
    const state = run(add)
    const id = state.speakers[0].id
    expect(planReducer(state, { type: 'setModel', id, modelId: 'example-12-two-way' }).speakers[0].modelId).toBe(
      'example-12-two-way',
    )
    expect(planReducer(state, { type: 'setModel', id, modelId: 'nope' })).toBe(state)
  })

  it('sets power, allows 0 W (off), and refuses negative or silly values', () => {
    const state = run(add)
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
    expect(planReducer(empty, add)).toBe(empty)
  })
})

describe('listeners and delay settings', () => {
  const addListener: PlanAction = { type: 'addListener' }

  it('adds listeners named A, B, ... three quarters down the room, and shows the newest', () => {
    const state = run(addListener, addListener)
    expect(state.listeners.map((l) => [l.name, l.position])).toEqual([
      ['Listener A', { x: 10, y: 30 }],
      ['Listener B', { x: 12, y: 30 }],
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
    let state = run(addListener, add)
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
    const state = run(add, { type: 'addListener' })
    expect(state.speakers[0].heightM).toBe(2.5)
    expect(state.listeners[0].heightM).toBe(1.2)
  })

  it('sets a height between 0 and 20 m, and refuses others', () => {
    const state = run(add)
    const id = state.speakers[0].id
    expect(planReducer(state, { type: 'setHeight', id, heightM: 4 }).speakers[0].heightM).toBe(4)
    expect(planReducer(state, { type: 'setHeight', id, heightM: -1 })).toBe(state)
    expect(planReducer(state, { type: 'setHeight', id, heightM: 25 })).toBe(state)
  })
})
