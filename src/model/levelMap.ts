import { combineLevelsDb, splAtDistanceDb } from '../acoustics/acoustics'
import { distance3d, type Point } from '../acoustics/geometry'
import { DEFAULT_EAR_HEIGHT_M, type PlanState } from './room'

/**
 * The loudness map: the combined level at the centre of every square on a
 * grid over the room. Pure: plan in, numbers out. The screen colours them.
 */

/** Grid sizes to choose from, finest first, in metres. */
const MAP_STEPS_M = [0.25, 0.5, 1, 2, 5]

/** Most squares we draw, so dragging stays smooth. */
export const MAX_MAP_CELLS = 4000

/** Width of one colour band, in dB. */
export const BAND_DB = 3

/** Number of colour bands. The loudest band also holds everything above it, the quietest everything below. */
export const BAND_COUNT = 5

/**
 * The bands count down from the level that this share of the room is quieter
 * than. Not the very loudest square: that is always right beside a speaker,
 * and counting down from it would paint the whole audience area one colour.
 */
export const BAND_ANCHOR_SHARE = 0.9

export interface LevelMap {
  /** Size of one square, in metres. */
  stepM: number
  cols: number
  rows: number
  /** Level at each square's centre, row by row from y = 0, in dB. Null where nothing is playing. */
  levelsDb: (number | null)[]
  /** Loudest square, in dB. Null if nothing is playing. */
  maxDb: number | null
  /** Top of the loudest colour band, in dB (see BAND_ANCHOR_SHARE). Null if nothing is playing. */
  topDb: number | null
}

/** The finest grid step (in metres) that keeps the room under MAX_MAP_CELLS squares. */
export function mapStepM(widthM: number, lengthM: number): number {
  return MAP_STEPS_M.find((step) => Math.ceil(widthM / step) * Math.ceil(lengthM / step) <= MAX_MAP_CELLS) ?? 5
}

/**
 * Combined level from every speaker at one point in the room, in dB, heard
 * at an ear height (default: a seated listener). Null if none is playing.
 */
export function totalLevelAt(state: PlanState, point: Point, earHeightM = DEFAULT_EAR_HEIGHT_M): number | null {
  const levels = state.speakers.map((s) => {
    const model = state.models.find((m) => m.id === s.modelId)
    return model ? splAtDistanceDb(model.sensitivityDb, s.powerW, distance3d(s.position, s.heightM, point, earHeightM)) : null
  })
  return combineLevelsDb(levels)
}

export function levelMap(state: PlanState): LevelMap {
  const { widthM, lengthM } = state.room
  const stepM = mapStepM(widthM, lengthM)
  const cols = Math.ceil(widthM / stepM)
  const rows = Math.ceil(lengthM / stepM)
  const levelsDb: (number | null)[] = []
  let maxDb: number | null = null
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Centre of the square, kept inside the room where the last square is cut short by a wall.
      const x = Math.min((c + 0.5) * stepM, widthM)
      const y = Math.min((r + 0.5) * stepM, lengthM)
      const level = totalLevelAt(state, { x, y })
      levelsDb.push(level)
      if (level !== null && (maxDb === null || level > maxDb)) maxDb = level
    }
  }
  const playing = levelsDb.filter((l): l is number => l !== null).sort((a, b) => a - b)
  const anchor = playing.length > 0 ? playing[Math.floor(BAND_ANCHOR_SHARE * (playing.length - 1))] : null
  return { stepM, cols, rows, levelsDb, maxDb, topDb: anchor === null ? null : bandTopDb(anchor) }
}

/** Top of the loudest band: the loudest level rounded up to a whole band, in dB. */
export function bandTopDb(maxDb: number): number {
  return Math.ceil(maxDb / BAND_DB) * BAND_DB
}

/**
 * Which colour band a level falls in: 0 is the loudest band (and anything
 * louder), BAND_COUNT − 1 the quietest (and anything quieter).
 */
export function bandIndex(levelDb: number, topDb: number): number {
  const index = Math.floor((topDb - levelDb) / BAND_DB)
  return Math.min(Math.max(index, 0), BAND_COUNT - 1)
}
