import { offAxisLossDb, splAtDistanceDb } from '../acoustics/acoustics'
import { distance3d, offAxisAngles, type Point } from '../acoustics/geometry'
import type { PlacedSpeaker } from './room'
import type { SpeakerModel } from './speakerLibrary'

/**
 * The level one speaker gives at one spot, with every step kept for the
 * working: distance, how far off its aim the spot is, and the off-axis loss.
 * Every level in the app (listeners, map, coverage, best delay) comes from here.
 */
export interface SpeakerLevel {
  /** Straight-line (3D) distance from the speaker to the ears, in metres. */
  distanceM: number
  /** How far to the side of the aim, seen from above, in degrees (0 to 180). */
  horizontalOffDeg: number
  /** How far above or below the tilt, in degrees. */
  verticalOffDeg: number
  /** Angle from the speaker up (positive) or down (negative) to the ears, in degrees. */
  elevationDeg: number
  /** Level lost off axis, in dB (0 or less). */
  offAxisDb: number
  /** Level at the spot, in dB, including the off-axis loss. Null if the speaker is off. */
  splDb: number | null
}

export function speakerLevelAt(speaker: PlacedSpeaker, model: SpeakerModel, point: Point, earHeightM: number): SpeakerLevel {
  const distanceM = distance3d(speaker.position, speaker.heightM, point, earHeightM)
  const angles = offAxisAngles(speaker.position, speaker.heightM, speaker, point, earHeightM)
  const offAxisDb = offAxisLossDb({
    ...angles,
    coverageHorizontalDeg: model.coverageHorizontalDeg,
    coverageVerticalDeg: model.coverageVerticalDeg,
  })
  const onAxisDb = splAtDistanceDb(model.sensitivityDb, speaker.powerW, distanceM)
  return { distanceM, ...angles, offAxisDb, splDb: onAxisDb === null ? null : onAxisDb + offAxisDb }
}
