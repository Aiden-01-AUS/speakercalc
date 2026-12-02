import type { Point } from '../acoustics/geometry'

/**
 * How numbers are shown, in one place (the rounding rule in CLAUDE.md):
 * metres to 2 decimal places, dB, ms and degrees to 1, working terms to 2.
 * Display only: the maths always uses the full-precision value.
 */

export const m = (v: number) => `${v.toFixed(2)} m`
export const db = (v: number) => `${v.toFixed(1)} dB`
export const ms = (v: number) => `${v.toFixed(1)} ms`
export const deg = (v: number) => `${v.toFixed(1)}°`

/** A working term, to 2 decimal places and no unit, so the reader's sum lands on the 1 dp answer. */
export const term = (v: number) => v.toFixed(2)

/** A spot on the floor plan: "(12.50, 39.75 m)". */
export const at = (p: Point) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)} m)`
