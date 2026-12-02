import type { Point } from '../acoustics/geometry'
import { mapStepM, totalLevelAt } from './levelMap'
import { isSeat, type AudienceArea, type PlanState } from './room'

/**
 * Coverage score: how even the level is across the audience area. Samples
 * the combined level on a grid over the area (at seated ear height) and
 * finds the quietest and loudest spots. Spots on or near the stage are not
 * seats and are left out.
 */

/** A spread at or below this is even, in dB: the usual "within about 6 dB front to back". */
export const EVEN_SPREAD_DB = 6

/** A spread at or below this (but above even) is fair, in dB. Above it is uneven. */
export const FAIR_SPREAD_DB = 10

export type CoverageVerdict = 'even' | 'fair' | 'uneven'

export interface Spot {
  point: Point
  levelDb: number
}

export interface Coverage {
  quietest: Spot
  loudest: Spot
  /** Loudest minus quietest, in dB. */
  spreadDb: number
  verdict: CoverageVerdict
  /** Grid spacing used for the samples, in metres. */
  stepM: number
  /** How many seats (grid spots off the stage) were checked. */
  samples: number
}

export function coverageVerdict(spreadDb: number): CoverageVerdict {
  if (spreadDb <= EVEN_SPREAD_DB) return 'even'
  if (spreadDb <= FAIR_SPREAD_DB) return 'fair'
  return 'uneven'
}

/** Coverage over the audience area, or null if there is no area or nothing is playing. */
/** Grid spots over an area: the centre of each square, kept inside the area. Step chosen like the loudness map. */
export function areaSpots(area: AudienceArea): { stepM: number; spots: Point[] } {
  const widthM = area.x2 - area.x1
  const lengthM = area.y2 - area.y1
  const stepM = mapStepM(Math.max(widthM, 0.01), Math.max(lengthM, 0.01))
  const cols = Math.max(1, Math.ceil(widthM / stepM))
  const rows = Math.max(1, Math.ceil(lengthM / stepM))
  const spots: Point[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      spots.push({ x: Math.min(area.x1 + (c + 0.5) * stepM, area.x2), y: Math.min(area.y1 + (r + 0.5) * stepM, area.y2) })
    }
  }
  return { stepM, spots }
}

/** Seats in an area: its grid spots, less those on or near the stage. */
export function seatsIn(state: PlanState, area: AudienceArea): { stepM: number; seats: Point[] } {
  const { stepM, spots } = areaSpots(area)
  return { stepM, seats: spots.filter((p) => isSeat(state.stage, p)) }
}

/** Coverage over the audience area, or null if there is no area, no seats, or nothing is playing. */
export function coverageOf(state: PlanState, area: AudienceArea | null = state.audienceArea): Coverage | null {
  if (!area) return null
  const { stepM, seats: spots } = seatsIn(state, area)
  let quietest: Spot | null = null
  let loudest: Spot | null = null
  for (const point of spots) {
    const levelDb = totalLevelAt(state, point)
    if (levelDb === null) continue
    if (!quietest || levelDb < quietest.levelDb) quietest = { point, levelDb }
    if (!loudest || levelDb > loudest.levelDb) loudest = { point, levelDb }
  }
  if (!quietest || !loudest) return null
  const spreadDb = loudest.levelDb - quietest.levelDb
  return { quietest, loudest, spreadDb, verdict: coverageVerdict(spreadDb), stepM, samples: spots.length }
}
