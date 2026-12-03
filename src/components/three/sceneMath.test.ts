import { describe, expect, it } from 'vitest'
import { offAxisAngles, type Point } from '../../acoustics/geometry'
import { aimDirection, MAX_CAMERA_TILT_DEG, rayToPlan, resetView, roomMiddle, toPlan, toScene, topView, zoomLimitsM, type Vec3 } from './sceneMath'

const room = { widthM: 160, lengthM: 118 }
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const length = (v: Vec3) => Math.hypot(...v)

describe('placing plan points in the 3D scene', () => {
  it('goes there and back, with height as up', () => {
    const p: Point = { x: 12.5, y: 80.25 }
    const scene = toScene(p, 2.5)
    expect(scene[1]).toBe(2.5)
    expect(toPlan(scene)).toEqual(p)
  })

  it('keeps the plan the right way round seen from above: +y away from the front wall, +x to the right', () => {
    const front = toScene({ x: 0, y: 0 }, 0)
    const back = toScene({ x: 0, y: room.lengthM }, 0)
    // From above, with the front wall at the bottom of the screen, "up the screen" is −z.
    expect(back[2]).toBeLessThan(front[2])
    expect(toScene({ x: 5, y: 0 }, 0)[0]).toBeGreaterThan(front[0])
  })
})

describe('speaker aim in 3D', () => {
  it('points the same way as the plan aim and tilt', () => {
    const speaker: Point = { x: 10, y: 10 }
    for (const [aimDeg, tiltDeg] of [
      [0, 0],
      [90, -10],
      [-135, 20],
      [180, -45],
    ]) {
      const d = aimDirection(aimDeg, tiltDeg)
      expect(length(d)).toBeCloseTo(1, 9)
      // A point straight along the aim, back on the plan, is on axis: no angle off.
      const ahead = toScene(speaker, 2)
      const tip: Vec3 = [ahead[0] + 10 * d[0], ahead[1] + 10 * d[1], ahead[2] + 10 * d[2]]
      const off = offAxisAngles(speaker, 2, { aimDeg, tiltDeg }, toPlan(tip), tip[1])
      expect(off.horizontalOffDeg).toBeCloseTo(0, 6)
      expect(off.verticalOffDeg).toBeCloseTo(0, 6)
    }
  })
})

describe('pointing at the floor', () => {
  it('finds the plan spot under the pointer at a given height', () => {
    const spot: Point = { x: 40, y: 70 }
    const camera: Vec3 = [10, 50, 20]
    const towards = sub(toScene(spot, 1.2), camera)
    const hit = rayToPlan(camera, towards, 1.2)!
    expect(hit.x).toBeCloseTo(spot.x, 9)
    expect(hit.y).toBeCloseTo(spot.y, 9)
  })

  it('finds nothing looking level or up, away from the floor', () => {
    expect(rayToPlan([0, 10, 0], [1, 0, 0], 0)).toBeNull()
    expect(rayToPlan([0, 10, 0], [0, 1, 0], 0)).toBeNull()
  })
})

describe('camera', () => {
  it('starts in front of the stadium and above it, looking at its middle', () => {
    const view = resetView(room, 16 / 9)
    expect(view.target).toEqual(roomMiddle(room))
    const offset = sub(view.position, view.target)
    expect(offset[1]).toBeGreaterThan(0)
    expect(offset[2]).toBeGreaterThan(0)
    const tiltFromStraightDown = (Math.acos(offset[1] / length(offset)) * 180) / Math.PI
    expect(tiltFromStraightDown).toBeLessThan(MAX_CAMERA_TILT_DEG)
    expect(length(offset)).toBeLessThan(zoomLimitsM(room).maxM)
  })

  it('looks straight down for the top view, far enough back to see the whole floor', () => {
    const view = topView(room, 1)
    const offset = sub(view.position, view.target)
    expect(Math.abs(offset[0])).toBe(0)
    expect(offset[1]).toBeGreaterThan(room.lengthM)
    expect(Math.abs(offset[2])).toBeLessThan(0.1)
    expect(length(offset)).toBeLessThan(zoomLimitsM(room).maxM)
  })
})
