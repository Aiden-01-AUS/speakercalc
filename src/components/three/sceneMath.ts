import type { Point, RoomSize } from '../../acoustics/geometry'

/**
 * Geometry for the 3D view: where things go in the 3D scene and where the
 * camera looks from. No acoustics here; every level comes from
 * src/acoustics through src/model, the same as the flat plan.
 *
 * Scene axes (three.js style): x across the room, y up (height), z
 * towards the front wall. So a plan point (x, y) at height h is the scene
 * point (x, h, −y): the front wall (y = 0) is at z = 0 and the back wall
 * at z = −length. One scene unit is one metre.
 */

/** A scene point or direction: [x across, y up, z towards the front wall], in metres. */
export type Vec3 = [number, number, number]

/** A plan position at a height above the floor, as a scene point. */
export function toScene(point: Point, heightM: number): Vec3 {
  return [point.x, heightM, -point.y]
}

/** The plan position under a scene point (its height dropped). */
export function toPlan([x, , z]: Vec3): Point {
  return { x, y: -z }
}

/**
 * The way a speaker points, as a scene direction of length 1. Aim is
 * degrees across the plan (0° along +y, 90° along +x); tilt is degrees up
 * from level (negative is down), as everywhere else in the app.
 */
export function aimDirection(aimDeg: number, tiltDeg: number): Vec3 {
  const a = (aimDeg * Math.PI) / 180
  const t = (tiltDeg * Math.PI) / 180
  return [Math.sin(a) * Math.cos(t), Math.sin(t), -Math.cos(a) * Math.cos(t)]
}

/**
 * Where a ray from the camera through the pointer meets the level plane at
 * a height, as a plan position. Null if the ray runs level or points away
 * from that plane.
 */
export function rayToPlan(origin: Vec3, direction: Vec3, heightM: number): Point | null {
  const dy = direction[1]
  if (Math.abs(dy) < 1e-12) return null
  const t = (heightM - origin[1]) / dy
  if (t < 0) return null
  return toPlan([origin[0] + t * direction[0], heightM, origin[2] + t * direction[2]])
}

/** Field of view of the 3D camera, top to bottom, in degrees. */
export const CAMERA_FOV_DEG = 45

/** The camera can't tip further from straight down than this, in degrees, so it never looks from under the floor. */
export const MAX_CAMERA_TILT_DEG = 85

/** How far down from level the reset view looks, in degrees. */
const RESET_VIEW_DOWN_DEG = 45

/** A camera place: where it is and the point it looks at, in scene coordinates. */
export interface CameraView {
  position: Vec3
  target: Vec3
}

/** The middle of the stadium floor, in scene coordinates. */
export function roomMiddle(room: RoomSize): Vec3 {
  return toScene({ x: room.widthM / 2, y: room.lengthM / 2 }, 0)
}

/**
 * How far back the camera must be for a flat rectangle (width across the
 * screen, depth up the screen) to fit the view, with a little room round
 * it, in metres. `aspect` is the view's width ÷ height.
 */
export function fitDistanceM(widthM: number, depthM: number, aspect: number): number {
  const halfFov = ((CAMERA_FOV_DEG / 2) * Math.PI) / 180
  const forDepth = depthM / 2 / Math.tan(halfFov)
  const forWidth = widthM / 2 / (Math.tan(halfFov) * Math.max(aspect, 1e-6))
  return 1.1 * Math.max(forDepth, forWidth)
}

/** Straight down from above, with the front wall at the bottom of the screen, like the flat plan. */
export function topView(room: RoomSize, aspect: number): CameraView {
  const target = roomMiddle(room)
  const d = fitDistanceM(room.widthM, room.lengthM, aspect)
  // A hair towards the front wall, so "up the screen" is along the room (+y) rather than undefined.
  return { target, position: [target[0], d, target[2] + d * 1e-4] }
}

/** From in front of the stadium and above it, looking at its middle, the whole floor in view. */
export function resetView(room: RoomSize, aspect: number): CameraView {
  const target = roomMiddle(room)
  // Seen at an angle the near edge looks wider than the far one, so stand further back than for the top view.
  const d = 1.25 * fitDistanceM(room.widthM, room.lengthM, aspect)
  const down = (RESET_VIEW_DOWN_DEG * Math.PI) / 180
  return { target, position: [target[0], target[1] + d * Math.sin(down), target[2] + d * Math.cos(down)] }
}

/** How close and how far the camera may zoom from what it looks at, in metres. */
export function zoomLimitsM(room: RoomSize): { minM: number; maxM: number } {
  const longest = Math.max(room.widthM, room.lengthM)
  return { minM: 2, maxM: 4 * longest }
}
