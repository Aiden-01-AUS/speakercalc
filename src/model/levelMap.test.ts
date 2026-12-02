import { describe, expect, it } from 'vitest'
import handCalculations from '../acoustics/hand-calculations.json'
import { initialPlanState, type PlanState } from './room'
import { placeStage } from './stage'
import { BAND_COUNT, bandIndex, bandTopDb, levelMap, mapStepM, MAX_MAP_CELLS, totalLevelAt } from './levelMap'

/** These tests are laid out for a 20 m × 40 m room and an 8 m × 6 m stage in the middle, whatever the app's defaults are. */
const testRoom = { widthM: 20, lengthM: 40 }
const testPlan: PlanState = { ...initialPlanState, room: testRoom, stage: placeStage(testRoom, { x: 10, y: 20 }, 8, 6) }

const ex1 = (handCalculations.cases as unknown as { id: string; inputs: Record<string, number>; expected: Record<string, number> }[]).find(
  (c) => c.id === 'exercise-1',
)!

const model = { ...initialPlanState.models[0], id: 'm', sensitivityDb: ex1.inputs.sensitivityDb }
const oneSpeaker: PlanState = {
  ...testPlan,
  models: [model],
  // Speaker at ear height, so the map's distances match the flat exercise. It points along +y (0°).
  speakers: [
    { id: 's', name: 'Main 1', role: 'main', position: { x: 10, y: 2 }, heightM: 1.2, aimDeg: 0, tiltDeg: 0, modelId: 'm', powerW: ex1.inputs.powerW },
  ],
}

describe('loudness map', () => {
  it('uses 0.5 m squares for the default 20 m by 40 m room', () => {
    expect(mapStepM(20, 40)).toBe(0.5)
  })

  it('never makes more squares than the limit, even in the biggest room', () => {
    for (const [w, l] of [
      [5, 5],
      [20, 40],
      [60, 60],
      [200, 200],
    ]) {
      const step = mapStepM(w, l)
      expect(Math.ceil(w / step) * Math.ceil(l / step)).toBeLessThanOrEqual(MAX_MAP_CELLS)
    }
  })

  it('agrees with exercise 1 at a point 8 m from the speaker', () => {
    const level = totalLevelAt(oneSpeaker, { x: 10, y: 2 + ex1.inputs.distanceM })!
    expect(Math.abs(level - ex1.expected.splDb)).toBeLessThanOrEqual(handCalculations.tolerance.db)
  })

  it('covers the whole room and is loudest within 1 m of the speaker', () => {
    // Closer than 1 m counts as 1 m, so every square within 1 m ties for loudest.
    const map = levelMap(oneSpeaker)
    expect(map.levelsDb).toHaveLength(map.cols * map.rows)
    const loudest = map.levelsDb.indexOf(map.maxDb)
    const centre = { x: ((loudest % map.cols) + 0.5) * map.stepM, y: (Math.floor(loudest / map.cols) + 0.5) * map.stepM }
    expect(Math.hypot(centre.x - 10, centre.y - 2)).toBeLessThanOrEqual(1)
  })

  it('counts the bands down from the level 90% of the room is quieter than, not the hot spot by the speaker', () => {
    const map = levelMap(oneSpeaker)
    const playing = map.levelsDb.filter((l): l is number => l !== null)
    const quieterThanTop = playing.filter((l) => l <= map.topDb!).length / playing.length
    expect(quieterThanTop).toBeGreaterThanOrEqual(0.9)
    expect(map.topDb!).toBeLessThan(map.maxDb!)
    expect(map.topDb! % 3).toBe(0)
  })

  it('is empty (null) when no speaker is playing', () => {
    const map = levelMap(testPlan)
    expect(map.topDb).toBeNull()
    expect(map.maxDb).toBeNull()
    expect(map.levelsDb.every((l) => l === null)).toBe(true)
  })
})

describe('colour bands', () => {
  it('rounds the loudest level up to a whole 3 dB band', () => {
    expect(bandTopDb(97.2)).toBe(99)
    expect(bandTopDb(99)).toBe(99)
  })

  it('puts levels in 3 dB bands from the top, with louder in the first band and quieter in the last', () => {
    expect(bandIndex(110, 99)).toBe(0)
    expect(bandIndex(98.5, 99)).toBe(0)
    expect(bandIndex(96, 99)).toBe(1)
    expect(bandIndex(95.9, 99)).toBe(1)
    expect(bandIndex(85, 99)).toBe(BAND_COUNT - 1)
    expect(bandIndex(40, 99)).toBe(BAND_COUNT - 1)
  })
})
