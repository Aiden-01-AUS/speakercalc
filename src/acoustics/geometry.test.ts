import { describe, expect, it } from 'vitest'
import { clampToRoom, distance, distance3d } from './geometry'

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
