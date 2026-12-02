import { speedOfSound, wavefrontRadiusM } from '../acoustics/acoustics'
import { distance3d } from '../acoustics/geometry'
import type { BestDelays } from './bestDelay'
import { DEFAULT_EAR_HEIGHT_M, type PlacedSpeaker, type PlanState } from './room'

/**
 * Sound travelling out from each speaker, for the animation: one ring per
 * speaker, showing where its sound has reached ear height at a moment.
 * Mains start at 0 ms; each delay speaker starts at its best delay (or at
 * 0 ms if it has none). Speakers that are off send nothing. Rings show
 * timing only, not loudness or aim.
 */

/** The animation runs this many times slower than real sound. */
export const SLOW_MOTION_FACTOR = 20

export interface RingStart {
  speaker: PlacedSpeaker
  /** When this speaker's sound starts, in ms after the mains. */
  startMs: number
  /** True for a delay speaker with no best delay, which starts with the mains. */
  noBestDelay: boolean
}

export interface SoundRing extends RingStart {
  /** How far out across the floor plan it has reached at ear height, in metres. Null before it gets there. */
  radiusM: number | null
}

/** When each speaker that is on starts its sound. */
export function ringStarts(state: PlanState, best: BestDelays): RingStart[] {
  return state.speakers
    .filter((s) => s.powerW > 0)
    .map((speaker) => {
      if (speaker.role === 'main') return { speaker, startMs: 0, noBestDelay: false }
      const setting = best.delays.find((d) => d.delaySpeaker.id === speaker.id)
      return setting?.setFor ? { speaker, startMs: setting.delayMs, noBestDelay: false } : { speaker, startMs: 0, noBestDelay: true }
    })
}

/** Every ring at a moment, in ms after the mains start. */
export function soundRings(state: PlanState, best: BestDelays, timeMs: number): SoundRing[] {
  return ringStarts(state, best).map((start) => ({
    ...start,
    radiusM: wavefrontRadiusM({
      elapsedMs: timeMs - start.startMs,
      temperatureC: state.temperatureC,
      speakerHeightM: start.speaker.heightM,
      earHeightM: DEFAULT_EAR_HEIGHT_M,
    }),
  }))
}

/** When the last ring has reached the far corner of the room, in ms after the mains start: where the animation ends. */
export function soundEndMs(state: PlanState, best: BestDelays): number {
  const { widthM, lengthM } = state.room
  const corners = [
    { x: 0, y: 0 },
    { x: widthM, y: 0 },
    { x: 0, y: lengthM },
    { x: widthM, y: lengthM },
  ]
  const speedMps = speedOfSound(state.temperatureC)
  const ends = ringStarts(state, best).map(({ speaker, startMs }) => {
    const farthestM = Math.max(...corners.map((c) => distance3d(speaker.position, speaker.heightM, c, DEFAULT_EAR_HEIGHT_M)))
    return startMs + (farthestM / speedMps) * 1000
  })
  return Math.max(0, ...ends)
}
