/**
 * Geometry helpers. Positions are in metres, measured from the room's
 * bottom-left corner when viewed from above.
 *
 * This file is the pattern for everything else in src/acoustics:
 * small pure functions, units in the doc comment, and a test file beside it.
 */

export interface Point {
  /** Metres across the room. */
  x: number
  /** Metres along the room. */
  y: number
}

/** Straight-line distance between two points, in metres. */
export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** A rectangular room's size, in metres. */
export interface RoomSize {
  /** Metres across the room (x). */
  widthM: number
  /** Metres along the room (y). */
  lengthM: number
}

/**
 * The nearest point inside the room, in metres. A point already inside is
 * returned unchanged; one outside stops at the wall it crossed.
 */
export function clampToRoom(point: Point, room: RoomSize): Point {
  return {
    x: Math.min(Math.max(point.x, 0), room.widthM),
    y: Math.min(Math.max(point.y, 0), room.lengthM),
  }
}

/**
 * Straight-line distance in 3D, in metres: √(Δx² + Δy² + Δz²).
 * Positions are on the floor plan; heights are metres above the floor.
 */
export function distance3d(a: Point, aHeightM: number, b: Point, bHeightM: number): number {
  return Math.hypot(b.x - a.x, b.y - a.y, bHeightM - aHeightM)
}

/** Angle in degrees, brought into the range −180 to 180. */
export function wrapDeg(angleDeg: number): number {
  const a = ((((angleDeg + 180) % 360) + 360) % 360) - 180
  return a === -180 ? 180 : a
}

/**
 * Compass-style direction from a to b across the floor plan, in degrees:
 * 0° points along +y (up the plan), 90° along +x. Range −180 to 180.
 * 0° if the points are in the same place.
 */
export function bearingDeg(a: Point, b: Point): number {
  return (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI
}

export interface Aim {
  /** Direction the speaker points across the floor plan, in degrees (0° = +y, 90° = +x). */
  aimDeg: number
  /** How far the speaker points up (positive) or down (negative) from level, in degrees. */
  tiltDeg: number
}

/**
 * How far off a speaker's aim a point is, in degrees: across (seen from
 * above, 0 to 180) and up or down (0 and up), as used by offAxisLossDb.
 * Heights are metres above the floor.
 */
export function offAxisAngles(speaker: Point, speakerHeightM: number, aim: Aim, point: Point, pointHeightM: number) {
  const floorM = distance(speaker, point)
  const horizontalOffDeg = floorM === 0 ? 0 : Math.abs(wrapDeg(bearingDeg(speaker, point) - aim.aimDeg))
  const elevationDeg = (Math.atan2(pointHeightM - speakerHeightM, floorM) * 180) / Math.PI
  return { horizontalOffDeg, verticalOffDeg: Math.abs(elevationDeg - aim.tiltDeg), elevationDeg }
}

/** A rectangle lined up with the room, in metres: x1 ≤ x2 across, y1 ≤ y2 along. */
export interface Rect {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** The middle of a rectangle, in metres. */
export function rectCentre(rect: Rect): Point {
  return { x: (rect.x1 + rect.x2) / 2, y: (rect.y1 + rect.y2) / 2 }
}

/** A rectangle's size, in metres: across (x) and along (y). */
export function rectSize(rect: Rect): { widthM: number; depthM: number } {
  return { widthM: rect.x2 - rect.x1, depthM: rect.y2 - rect.y1 }
}

/** Distance across the floor from a point to the nearest part of a rectangle, in metres. 0 if inside. */
export function distanceToRect(rect: Rect, point: Point): number {
  const dx = Math.max(rect.x1 - point.x, 0, point.x - rect.x2)
  const dy = Math.max(rect.y1 - point.y, 0, point.y - rect.y2)
  return Math.hypot(dx, dy)
}

/**
 * A point turned round a centre on the floor plan, in metres. Positive
 * degrees turn clockwise seen from above, the same way aim angles count
 * (0° along +y, 90° along +x), so a point due +y of the centre turned 90°
 * ends up due +x. The distance from the centre doesn't change.
 */
export function rotatePoint(point: Point, centre: Point, byDeg: number): Point {
  const a = (byDeg * Math.PI) / 180
  const dx = point.x - centre.x
  const dy = point.y - centre.y
  return {
    x: centre.x + dx * Math.cos(a) + dy * Math.sin(a),
    y: centre.y - dx * Math.sin(a) + dy * Math.cos(a),
  }
}
