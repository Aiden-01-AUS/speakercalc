import { clampToRoom, type Point, type RoomSize } from '../acoustics/geometry'
import { rectCentre, type Rect } from './room'

/**
 * Snap to grid: dragged speakers and listeners land on the nearest grid
 * corner. The stage's edges and centre lines count as snap lines too, so a
 * main can be put back exactly on a stage edge (and then moves with the
 * stage). The walls count as well, so a spot near a wall lands on it.
 * Positions are in metres.
 */

/** Snap spacings the user can pick, in metres. */
export const SNAP_STEPS_M = [1, 2, 5, 10] as const

/** Snap spacing when the app opens, in metres. */
export const DEFAULT_SNAP_STEP_M = 1

/** The nearest of: a multiple of the step, or one of the extra lines. */
function snapAxis(value: number, stepM: number, lines: readonly number[]): number {
  const candidates = [Math.round(value / stepM) * stepM, ...lines]
  return candidates.reduce((best, c) => (Math.abs(c - value) < Math.abs(best - value) ? c : best))
}

/** The nearest grid corner (or stage line, or wall) to a point, kept inside the room. */
export function snapToGrid(point: Point, stepM: number, room: RoomSize, stage: Rect): Point {
  const centre = rectCentre(stage)
  return clampToRoom(
    {
      x: snapAxis(point.x, stepM, [0, room.widthM, stage.x1, centre.x, stage.x2]),
      y: snapAxis(point.y, stepM, [0, room.lengthM, stage.y1, centre.y, stage.y2]),
    },
    room,
  )
}
