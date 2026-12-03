import { describe, expect, it } from 'vitest'
import { distance, rectCentre, type Rect } from '../acoustics/geometry'
import {
  addCorner,
  distanceToStage,
  followStage,
  isInsideStage,
  isOnStage,
  isSeat,
  moveCorner,
  placeStage,
  rectStage,
  removeCorner,
  rotateStage,
  ROUND_STAGE_CORNERS,
  shapePoints,
  STAGE_CLEARANCE_M,
  STAGE_SHAPES,
  stageBounds,
  stageLabelPoint,
  stageProblem,
  stageSides,
  stageSpans,
  type Stage,
} from './stage'

const room = { widthM: 40, lengthM: 60 }
const box: Rect = { x1: 10, y1: 20, x2: 30, y2: 40 }
const lShape: Stage = { points: shapePoints('l-shape', box) }
const thrust: Stage = { points: shapePoints('thrust', box) }

describe('stage shapes', () => {
  it('fills the rectangle it is drawn in, with no edges crossing', () => {
    for (const { shape } of STAGE_SHAPES) {
      const stage = { points: shapePoints(shape, box) }
      expect(stageProblem(stage)).toBeNull()
      const b = stageBounds(stage)
      expect(b.x1).toBeCloseTo(box.x1, 9)
      expect(b.x2).toBeCloseTo(box.x2, 9)
      expect(b.y1).toBeCloseTo(box.y1, 9)
      expect(b.y2).toBeCloseTo(box.y2, 9)
    }
    expect(shapePoints('round', box)).toHaveLength(ROUND_STAGE_CORNERS)
  })

  it('knows inside from outside, even in the notch of an L', () => {
    // The L is a strip across the front 40% and up the left 40%: its back-right is empty.
    expect(isInsideStage(lShape, { x: 12, y: 38 })).toBe(true)
    expect(isInsideStage(lShape, { x: 28, y: 22 })).toBe(true)
    expect(isInsideStage(lShape, { x: 28, y: 38 })).toBe(false)
    expect(isOnStage(lShape, { x: 28, y: 38 })).toBe(false)
    // Into the notch, the nearest stage is the inside edge of the L.
    expect(distanceToStage(lShape, { x: 28, y: 38 })).toBeCloseTo(10, 9)
  })

  it('counts a spot as a seat only beyond the clearance from any edge', () => {
    const notchCorner = { x: 18, y: 28 }
    expect(isSeat(lShape, { x: notchCorner.x + STAGE_CLEARANCE_M, y: 35 })).toBe(false)
    expect(isSeat(lShape, { x: notchCorner.x + STAGE_CLEARANCE_M + 0.01, y: 35 })).toBe(true)
  })

  it('finds where a line crosses the stage, in stretches', () => {
    // Down the line x = 28: only the front strip of the L.
    expect(stageSpans(lShape, 'y', 28)).toEqual([[20, 28]])
    // Across the line y = 25: the whole front strip.
    expect(stageSpans(lShape, 'x', 25)).toEqual([[10, 30]])
    expect(stageSpans(lShape, 'y', 50)).toEqual([])
  })

  it('puts the front main at the tip of a thrust runway, and labels the stage where it has room', () => {
    const sides = stageSides(thrust)
    expect(sides.front).toEqual({ x: 20, y: box.y1 })
    expect(sides.back).toEqual({ x: 20, y: box.y2 })
    for (const p of Object.values(sides)) expect(isOnStage(thrust, p)).toBe(true)
    expect(isInsideStage(thrust, stageLabelPoint(thrust))).toBe(true)
  })
})

describe('changing the stage', () => {
  it('moves and resizes a shaped stage, keeping its shape', () => {
    const moved = placeStage(room, { x: 25, y: 35 }, 10, 40, lShape)
    expect(stageBounds(moved)).toEqual({ x1: 20, y1: 15, x2: 30, y2: 55 })
    expect(moved).toEqual({ points: shapePoints('l-shape', stageBounds(moved)) })
  })

  it('keeps a speaker on an edge at the same share of the way along it, however the stage changes', () => {
    const front = { x: 20, y: box.y1 } // halfway along the front edge
    const bigger = placeStage(room, rectCentre(box), 30, 30, lShape)
    expect(followStage(lShape, bigger, front)).toEqual({ x: rectCentre(stageBounds(bigger)).x, y: stageBounds(bigger).y1 })
    // Drag the front-right corner (index 1) 4 m to the right: the speaker stays halfway along the front edge.
    const dragged = moveCorner(lShape, 1, { x: 34, y: box.y1 }, room)!
    expect(followStage(lShape, dragged, front)).toEqual({ x: 22, y: box.y1 })
  })

  it('refuses a corner move that makes edges cross, and keeps corners in the room', () => {
    // Pulling the back corner of the L's upright (index 4) down past the front edge folds the L over itself.
    expect(moveCorner(lShape, 4, { x: 25, y: 10 }, room)).toBeNull()
    const pushed = moveCorner(lShape, 1, { x: 99, y: -5 }, room)!
    expect(pushed.points[1]).toEqual({ x: room.widthM, y: 0 })
  })

  it('adds a corner halfway along an edge without changing the shape, and removes corners down to 3', () => {
    const square = rectStage(box)
    const five = addCorner(square, 0)
    expect(five.points).toHaveLength(5)
    expect(five.points[1]).toEqual({ x: 20, y: box.y1 })
    expect(isOnStage(square, five.points[1])).toBe(true)
    const triangle = removeCorner(square, 0)!
    expect(triangle.points).toHaveLength(3)
    expect(removeCorner(triangle, 0)).toBeNull()
  })

  it('turns the stage round its middle without changing its shape, and refuses to turn it through a wall', () => {
    const turned = rotateStage(thrust, 45, room)!
    expect(stageProblem(turned)).toBeNull()
    turned.points.forEach((p, i) => {
      const next = (i + 1) % turned.points.length
      expect(distance(p, turned.points[next])).toBeCloseTo(distance(thrust.points[i], thrust.points[next]), 9)
    })
    const full = rotateStage(thrust, 360, room)!
    full.points.forEach((p, i) => {
      expect(p.x).toBeCloseTo(thrust.points[i].x, 9)
      expect(p.y).toBeCloseTo(thrust.points[i].y, 9)
    })
    // Turned round a spot by the wall, the stage would swing out of the room.
    expect(rotateStage(thrust, 90, room, { x: 0, y: 30 })).toBeNull()
  })

  it('names what is wrong with a stage it cannot use', () => {
    expect(stageProblem({ points: [{ x: 0, y: 0 }, { x: 5, y: 0 }] })).toMatch(/3 corners/)
    const bowTie = { points: [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 5, y: 0 }, { x: 0, y: 5 }] }
    expect(stageProblem(bowTie)).toMatch(/cross/)
    expect(stageProblem(rectStage({ x1: 0, y1: 0, x2: 5, y2: 0.1 }))).toMatch(/at least/)
  })
})
