import { describe, expect, it } from 'vitest'
import { placeStage, stageBounds } from './stage'
import { rectCentre } from '../acoustics/geometry'
import { snapToGrid } from './snap'

/** A 20.5 m × 40 m room (not a whole number of steps wide) with a stage off the grid. */
const room = { widthM: 20.5, lengthM: 40 }
const stage = placeStage(room, { x: 10.3, y: 20.3 }, 8, 6)

describe('snap to grid', () => {
  it('goes to the nearest grid corner', () => {
    expect(snapToGrid({ x: 3.4, y: 7.6 }, 1, room, stage)).toEqual({ x: 3, y: 8 })
    expect(snapToGrid({ x: 3.4, y: 7.6 }, 5, room, stage)).toEqual({ x: 5, y: 10 })
    expect(snapToGrid({ x: 17.4, y: 2.9 }, 10, room, stage)).toEqual({ x: 20, y: 0 })
  })

  it('lands on a stage edge or centre line when that is nearer than the grid', () => {
    const box = stageBounds(stage)
    const centre = rectCentre(box)
    // Just in front of the stage's front edge, a little off its centre line.
    const near = { x: centre.x + 0.1, y: box.y1 - 0.1 }
    expect(snapToGrid(near, 1, room, stage)).toEqual({ x: centre.x, y: box.y1 })
    // Beside the left edge.
    expect(snapToGrid({ x: box.x1 + 0.2, y: 30.2 }, 1, room, stage)).toEqual({ x: box.x1, y: 30 })
  })

  it('lands on a wall near it, even when the room is not a whole number of steps, and never leaves the room', () => {
    expect(snapToGrid({ x: 20.4, y: 39.8 }, 1, room, stage)).toEqual({ x: room.widthM, y: room.lengthM })
    expect(snapToGrid({ x: 19.2, y: 1 }, 10, room, stage).x).toBeLessThanOrEqual(room.widthM)
    expect(snapToGrid({ x: -3, y: 50 }, 5, room, stage)).toEqual({ x: 0, y: room.lengthM })
  })
})
