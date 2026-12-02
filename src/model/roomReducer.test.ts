import { describe, expect, it } from 'vitest'
import { initialPlanState, roomSizeProblem, type PlanState } from './room'
import { planReducer, type PlanAction } from './roomReducer'

function run(...actions: PlanAction[]): PlanState {
  return actions.reduce(planReducer, initialPlanState)
}

const add: PlanAction = { type: 'addSpeaker' }

describe('room plan', () => {
  it('opens as an empty 20 m by 40 m room', () => {
    expect(initialPlanState.room).toEqual({ widthM: 20, lengthM: 40 })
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
    expect(planReducer(state, { type: 'moveSpeaker', id, position: { x: 3.5, y: 12 } }).speakers[0].position).toEqual({
      x: 3.5,
      y: 12,
    })
    expect(planReducer(state, { type: 'moveSpeaker', id, position: { x: -4, y: 99 } }).speakers[0].position).toEqual({
      x: 0,
      y: 40,
    })
  })

  it('renames an automatic name when the role changes, but keeps a typed one', () => {
    let state = run(add, add, add)
    const delay = state.speakers[2]
    state = planReducer(state, { type: 'setRole', id: delay.id, role: 'main' })
    expect(state.speakers[2]).toMatchObject({ role: 'main', name: 'Main 3' })

    state = planReducer(state, { type: 'renameSpeaker', id: delay.id, name: 'Balcony fill' })
    state = planReducer(state, { type: 'setRole', id: delay.id, role: 'delay' })
    expect(state.speakers[2]).toMatchObject({ role: 'delay', name: 'Balcony fill' })
  })

  it('ignores a blank name', () => {
    const state = run(add)
    const renamed = planReducer(state, { type: 'renameSpeaker', id: state.speakers[0].id, name: '   ' })
    expect(renamed.speakers[0].name).toBe('Main 1')
  })

  it('removes a speaker and clears the selection if it was selected', () => {
    const state = run(add, add)
    const removed = planReducer(state, { type: 'removeSpeaker', id: state.speakers[1].id })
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
