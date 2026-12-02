import { combineLevelsDb } from '../acoustics/acoustics'
import { DEFAULT_EAR_HEIGHT_M, modelOf, type Listener, type PlacedSpeaker, type PlanState } from './room'
import { speakerLevelAt } from './speakerLevel'

/**
 * Level along a line: the level from each speaker, and all of them
 * combined, at spots along a straight line from the front wall (y = 0) to
 * the back wall. The line runs through the listener being shown (at their
 * ear height), or down the middle of the room at seated ear height if there
 * is no listener. Every level comes from speakerLevelAt, like the rest of
 * the app, so the graph agrees with the results panel and the map.
 * Positions in metres, levels in dB SPL.
 */

/** Spacings to try between spots on the line, in metres: the finest that stays under MAX_SPOTS. */
const SECTION_STEPS_M = [0.25, 0.5, 1, 2, 5]
const MAX_SPOTS = 400

/** The printed table lists the levels every this many metres. */
export const SECTION_TABLE_STEP_M = 10

export interface SectionRow {
  /** Distance along the room from the front wall, in metres. */
  yM: number
  /** Each speaker's level here, in the same order as the plan's speakers; null if it is off. */
  speakerLevelsDb: (number | null)[]
  /** All speakers combined, in dB. Null if none is making sound. */
  totalDb: number | null
}

export interface LevelSection {
  /** Where the line runs across the room, in metres. */
  xM: number
  earHeightM: number
  /** The listener the line runs through, or null for the middle of the room. */
  listener: Listener | null
  speakers: PlacedSpeaker[]
  /** Spacing of the spots, in metres. */
  stepM: number
  rows: SectionRow[]
}

/** The levels at given spots along the line. */
export function levelsAlong(state: PlanState, xM: number, earHeightM: number, ysM: readonly number[]): SectionRow[] {
  return ysM.map((yM) => {
    const speakerLevelsDb = state.speakers.map((s) => {
      const model = modelOf(state.models, s)
      return model ? speakerLevelAt(s, model, { x: xM, y: yM }, earHeightM).splDb : null
    })
    return { yM, speakerLevelsDb, totalDb: combineLevelsDb(speakerLevelsDb) }
  })
}

/** Spots every step from 0 to the far wall (which is always included), plus any extra spots, in order. */
function spotsAlong(lengthM: number, stepM: number, extraM: readonly number[] = []): number[] {
  const ys: number[] = []
  for (let i = 0; i * stepM < lengthM - 1e-9; i++) ys.push(i * stepM)
  ys.push(lengthM, ...extraM)
  return [...new Set(ys)].sort((a, b) => a - b)
}

/** The level along the line through a listener (or the middle of the room), at fine spacing for the graph. */
export function levelSection(state: PlanState, listener: Listener | null): LevelSection {
  const { widthM, lengthM } = state.room
  const xM = listener ? listener.position.x : widthM / 2
  const earHeightM = listener ? listener.heightM : DEFAULT_EAR_HEIGHT_M
  const stepM = SECTION_STEPS_M.find((s) => lengthM / s < MAX_SPOTS) ?? SECTION_STEPS_M[SECTION_STEPS_M.length - 1]
  // The listener's own spot is always on the line, so the graph shows exactly the results panel's number there.
  const ys = spotsAlong(lengthM, stepM, listener ? [listener.position.y] : [])
  return { xM, earHeightM, listener, speakers: state.speakers, stepM, rows: levelsAlong(state, xM, earHeightM, ys) }
}

/** The same line at SECTION_TABLE_STEP_M spacing (and the listener's spot), for the printed table. */
export function sectionTable(state: PlanState, section: LevelSection): SectionRow[] {
  const extra = section.listener ? [section.listener.position.y] : []
  return levelsAlong(state, section.xM, section.earHeightM, spotsAlong(state.room.lengthM, SECTION_TABLE_STEP_M, extra))
}
