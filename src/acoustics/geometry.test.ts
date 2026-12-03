import { describe, expect, it } from 'vitest'
import { bearingDeg, clampToRoom, distance, distance3d, offAxisAngles, rotatePoint, wrapDeg } from './geometry'

describe('distance', () => {
  it('is 5 m across a 3 m by 4 m right triangle', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBeCloseTo(5, 6)
  })

  it('is 0 m from a point to itself', () => {
    expect(distance({ x: 2, y: 7 }, { x: 2, y: 7 })).toBe(0)
  })

  it('is the same in both directions', () => {
    const a = { x: 1, y: 1 }
    const b = { x: 6, y: 13 }
    expect(distance(a, b)).toBeCloseTo(distance(b, a), 6)
  })
})

describe('clampToRoom', () => {
  const room = { widthM: 20, lengthM: 40 }

  it('leaves a point inside the room where it is', () => {
    expect(clampToRoom({ x: 5, y: 12.5 }, room)).toEqual({ x: 5, y: 12.5 })
  })

  it('stops a point past each wall at that wall', () => {
    expect(clampToRoom({ x: -3, y: 10 }, room)).toEqual({ x: 0, y: 10 })
    expect(clampToRoom({ x: 25, y: 10 }, room)).toEqual({ x: 20, y: 10 })
    expect(clampToRoom({ x: 5, y: -1 }, room)).toEqual({ x: 5, y: 0 })
    expect(clampToRoom({ x: 5, y: 41 }, room)).toEqual({ x: 5, y: 40 })
  })

  it('stops a point past a corner at that corner', () => {
    expect(clampToRoom({ x: 30, y: 50 }, room)).toEqual({ x: 20, y: 40 })
    expect(clampToRoom({ x: -1, y: -1 }, room)).toEqual({ x: 0, y: 0 })
  })

  it('keeps points on the walls', () => {
    expect(clampToRoom({ x: 0, y: 40 }, room)).toEqual({ x: 0, y: 40 })
  })
})

describe('distance3d', () => {
  it('is 13 m for 3 m across, 4 m along and 12 m up', () => {
    expect(distance3d({ x: 0, y: 0 }, 0, { x: 3, y: 4 }, 12)).toBeCloseTo(13, 9)
  })

  it('is the floor distance when both heights are the same', () => {
    expect(distance3d({ x: 0, y: 0 }, 1.2, { x: 3, y: 4 }, 1.2)).toBeCloseTo(5, 9)
  })

  it('works out the plan example: 8 m across the floor, 3.0 m speaker, 1.2 m ear', () => {
    expect(distance3d({ x: 0, y: 0 }, 3, { x: 0, y: 8 }, 1.2)).toBeCloseTo(Math.sqrt(64 + 1.8 ** 2), 9)
  })
})

describe('aim angles', () => {
  const speaker = { x: 10, y: 10 }
  const level = { aimDeg: 0, tiltDeg: 0 }

  it('measures direction like a compass: 0° along +y, 90° along +x, 180° behind', () => {
    expect(bearingDeg(speaker, { x: 10, y: 20 })).toBeCloseTo(0, 9)
    expect(bearingDeg(speaker, { x: 20, y: 10 })).toBeCloseTo(90, 9)
    expect(bearingDeg(speaker, { x: 0, y: 10 })).toBeCloseTo(-90, 9)
    expect(Math.abs(bearingDeg(speaker, { x: 10, y: 0 }))).toBeCloseTo(180, 9)
  })

  it('wraps angles into −180 to 180', () => {
    expect(wrapDeg(190)).toBeCloseTo(-170, 9)
    expect(wrapDeg(-190)).toBeCloseTo(170, 9)
    expect(wrapDeg(-180)).toBe(180)
    expect(wrapDeg(720)).toBeCloseTo(0, 9)
  })

  it('is 0° off axis straight ahead, 90° to the side and 180° behind', () => {
    const off = (p: { x: number; y: number }, aim = level) => offAxisAngles(speaker, 1.2, aim, p, 1.2).horizontalOffDeg
    expect(off({ x: 10, y: 30 })).toBeCloseTo(0, 9)
    expect(off({ x: 25, y: 10 })).toBeCloseTo(90, 9)
    expect(off({ x: 10, y: 0 })).toBeCloseTo(180, 9)
    // Turning the speaker to face the point brings it back on axis, whichever way round.
    expect(off({ x: 25, y: 10 }, { aimDeg: 90, tiltDeg: 0 })).toBeCloseTo(0, 9)
    expect(off({ x: 0, y: 10 }, { aimDeg: 270, tiltDeg: 0 })).toBeCloseTo(0, 9)
  })

  it('measures up and down from the tilt, using the drop over the floor distance', () => {
    // Ears 1 m below the speaker, 1 m away across the floor: 45° down.
    const down = offAxisAngles(speaker, 2.2, level, { x: 10, y: 11 }, 1.2)
    expect(down.elevationDeg).toBeCloseTo(-45, 9)
    expect(down.verticalOffDeg).toBeCloseTo(45, 9)
    // Tilted 45° down, the speaker points straight at those ears.
    expect(offAxisAngles(speaker, 2.2, { aimDeg: 0, tiltDeg: -45 }, { x: 10, y: 11 }, 1.2).verticalOffDeg).toBeCloseTo(0, 9)
  })
})

describe('turning a point round a centre', () => {
  const centre = { x: 10, y: 20 }
  const point = { x: 13, y: 24 }

  it('turns clockwise seen from above, the same way aim angles count, keeping its distance', () => {
    for (const byDeg of [15, 90, -40, 180]) {
      const turned = rotatePoint(point, centre, byDeg)
      expect(distance(centre, turned)).toBeCloseTo(distance(centre, point), 9)
      expect(wrapDeg(bearingDeg(centre, turned) - bearingDeg(centre, point) - byDeg)).toBeCloseTo(0, 9)
    }
  })

  it('comes back to where it started after a full turn, or turning back again', () => {
    const full = rotatePoint(point, centre, 360)
    expect(full.x).toBeCloseTo(point.x, 9)
    expect(full.y).toBeCloseTo(point.y, 9)
    const back = rotatePoint(rotatePoint(point, centre, 37), centre, -37)
    expect(back.x).toBeCloseTo(point.x, 9)
    expect(back.y).toBeCloseTo(point.y, 9)
    expect(rotatePoint(centre, centre, 50)).toEqual(centre)
  })
})
