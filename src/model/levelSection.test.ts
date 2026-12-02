import { describe, expect, it } from 'vitest'
import { combineLevelsDb } from '../acoustics/acoustics'
import { levelSection, SECTION_TABLE_STEP_M, sectionTable } from './levelSection'
import { levelsAtListener } from './results'
import { DEFAULT_EAR_HEIGHT_M, initialPlanState, type Listener, type PlacedSpeaker, type PlanState, type SpeakerRole } from './room'
import { placeStage } from './stage'

/** These tests are laid out for a 20 m × 40 m room and an 8 m × 6 m stage in the middle, whatever the app's defaults are. */
const testRoom = { widthM: 20, lengthM: 40 }
const testPlan: PlanState = { ...initialPlanState, room: testRoom, stage: placeStage(testRoom, { x: 10, y: 20 }, 8, 6) }

const model = initialPlanState.models[0]
function speaker(id: string, role: SpeakerRole, x: number, y: number, powerW = 100, aimDeg = 0): PlacedSpeaker {
  return { id, name: id, role, position: { x, y }, heightM: 2.5, aimDeg, tiltDeg: 0, modelId: model.id, powerW }
}
const listener: Listener = { id: 'l', name: 'Listener A', position: { x: 6.3, y: 31.7 }, heightM: 1.7 }
const plan: PlanState = {
  ...testPlan,
  speakers: [speaker('main', 'main', 10, 17), speaker('delay', 'delay', 10, 30), speaker('off', 'main', 4, 17, 0)],
  listeners: [listener],
}

describe('level along a line', () => {
  it('runs through the listener at their ear height, or down the middle at seated ear height', () => {
    const through = levelSection(plan, listener)
    expect([through.xM, through.earHeightM]).toEqual([listener.position.x, listener.heightM])
    const middle = levelSection(plan, null)
    expect([middle.xM, middle.earHeightM]).toEqual([testRoom.widthM / 2, DEFAULT_EAR_HEIGHT_M])
  })

  it('covers the room from the front wall to the back wall, evenly, without too many spots', () => {
    const { rows, stepM } = levelSection(plan, null)
    expect(rows[0].yM).toBe(0)
    expect(rows.at(-1)!.yM).toBe(testRoom.lengthM)
    expect(rows.length).toBeLessThan(400)
    rows.slice(1).forEach((r, i) => expect(r.yM - rows[i].yM).toBeCloseTo(stepM, 9))
  })

  it('combines the speakers as powers at every spot, leaving out a speaker that is off', () => {
    for (const row of levelSection(plan, listener).rows) {
      expect(row.speakerLevelsDb[2]).toBeNull()
      expect(row.totalDb).toBe(combineLevelsDb(row.speakerLevelsDb))
    }
  })

  it('shows exactly the results panel numbers at the listener', () => {
    const at = levelSection(plan, listener).rows.find((r) => r.yM === listener.position.y)!
    const results = levelsAtListener(plan, listener)
    expect(at.totalDb).toBe(results.totalDb)
    expect(at.speakerLevelsDb).toEqual(results.rows.map((r) => r.splDb))
  })

  it('prints a table every 10 m, plus the listener, agreeing with the graph', () => {
    const section = levelSection(plan, listener)
    const table = sectionTable(plan, section)
    expect(table.map((r) => r.yM)).toContain(listener.position.y)
    const steps = table.filter((r) => r.yM !== listener.position.y && r.yM !== testRoom.lengthM)
    steps.forEach((r) => expect(r.yM % SECTION_TABLE_STEP_M).toBe(0))
    for (const row of table) {
      const fine = section.rows.find((r) => Math.abs(r.yM - row.yM) < 1e-9)
      if (fine) expect(row.totalDb).toBe(fine.totalDb)
    }
  })
})
