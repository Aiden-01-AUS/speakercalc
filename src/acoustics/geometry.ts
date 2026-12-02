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
