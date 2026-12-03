import { clampToRoom, rectCentre, type Point, type RoomSize } from '../acoustics/geometry'
import { stageBounds, type Stage } from './stage'

/**
 * Snap to grid: dragged speakers and listeners land on the nearest grid
 * corner. The lines through the stage's corners and through its middle
 * count as snap lines too, so a main can be put back exactly on a stage
 * corner line or the middle of an edge (and then moves with the stage).
 * The walls count as well, so a spot near a wall lands on it. Positions
 * are in metres.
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
export function snapToGrid(point: Point, stepM: number, room: RoomSize, stage: Stage): Point {
  const centre = rectCentre(stageBounds(stage))
  return clampToRoom(
    {
      x: snapAxis(point.x, stepM, [0, room.widthM, centre.x, ...stage.points.map((p) => p.x)]),
      y: snapAxis(point.y, stepM, [0, room.lengthM, centre.y, ...stage.points.map((p) => p.y)]),
    },
    room,
  )
}

/**
 * Where to put the stage's centre so the front-left corner of the
 * rectangle round it lands on the nearest grid corner, given where the
 * user is dragging the centre to. Its edges then sit on grid lines
 * whatever its size. A wall counts too, so a stage dragged against the
 * back or right wall sits flush with it. The stage's own lines don't
 * count. Sizes and positions in metres.
 */
export function snapStageCentre(centre: Point, widthM: number, depthM: number, stepM: number, room: RoomSize): Point {
  const x1 = snapAxis(centre.x - widthM / 2, stepM, [0, room.widthM - widthM])
  const y1 = snapAxis(centre.y - depthM / 2, stepM, [0, room.lengthM - depthM])
  return { x: x1 + widthM / 2, y: y1 + depthM / 2 }
}
