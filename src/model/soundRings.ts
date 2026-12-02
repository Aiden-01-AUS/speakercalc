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

/** With repeating pulses, each speaker sends a new ring this often, in ms of sound time. */
export const PULSE_INTERVAL_MS = 100

export interface RingStart {
  speaker: PlacedSpeaker
  /** When this speaker's sound starts, in ms after the mains. */
  startMs: number
  /** True for a delay speaker with no best delay, which starts with the mains. */
  noBestDelay: boolean
}

export interface SoundRing extends RingStart {
  /** Which pulse this ring is: 0 for the first. Always 0 without repeating pulses. */
  pulse: number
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

/**
 * Every ring at a moment, in ms after the mains start. Without repeating
 * pulses, one ring per speaker. With them, each speaker sends a ring at
 * its start time and every PULSE_INTERVAL_MS after; rings that have
 * travelled past the room's far corner are left out.
 */
export function soundRings(state: PlanState, best: BestDelays, timeMs: number, repeat = false): SoundRing[] {
  const ringAt = (start: RingStart, pulse: number): SoundRing => ({
    ...start,
    pulse,
    radiusM: wavefrontRadiusM({
      elapsedMs: timeMs - start.startMs - pulse * PULSE_INTERVAL_MS,
      temperatureC: state.temperatureC,
      speakerHeightM: start.speaker.heightM,
      earHeightM: DEFAULT_EAR_HEIGHT_M,
    }),
  })
  const starts = ringStarts(state, best)
  if (!repeat) return starts.map((start) => ringAt(start, 0))

  return starts.flatMap((start) => {
    const sinceStartMs = timeMs - start.startMs
    if (sinceStartMs < 0) return []
    // Pulses from the oldest still inside the room to the newest already sent.
    const outMs = farthestCornerMs(state, start.speaker)
    const first = Math.max(0, Math.ceil((sinceStartMs - outMs) / PULSE_INTERVAL_MS))
    const last = Math.floor(sinceStartMs / PULSE_INTERVAL_MS)
    const rings: SoundRing[] = []
    for (let pulse = first; pulse <= last; pulse++) rings.push(ringAt(start, pulse))
    return rings
  })
}

/** How long a speaker's sound takes to reach the room's farthest corner at ear height, in ms. */
function farthestCornerMs(state: PlanState, speaker: PlacedSpeaker): number {
  const { widthM, lengthM } = state.room
  const corners = [
    { x: 0, y: 0 },
    { x: widthM, y: 0 },
    { x: 0, y: lengthM },
    { x: widthM, y: lengthM },
  ]
  const farthestM = Math.max(...corners.map((c) => distance3d(speaker.position, speaker.heightM, c, DEFAULT_EAR_HEIGHT_M)))
  return (farthestM / speedOfSound(state.temperatureC)) * 1000
}

/** When the last ring has reached the far corner of the room, in ms after the mains start: where a single pulse ends. */
export function soundEndMs(state: PlanState, best: BestDelays): number {
  return Math.max(0, ...ringStarts(state, best).map(({ speaker, startMs }) => startMs + farthestCornerMs(state, speaker)))
}

/**
 * With repeating pulses, the picture repeats every PULSE_INTERVAL_MS once
 * every speaker's first ring has left the room (from endMs on). So a clock
 * that keeps running can be brought back into [endMs, endMs + interval)
 * by whole intervals without anything on screen jumping.
 */
export function loopPulseTimeMs(timeMs: number, endMs: number): number {
  if (timeMs < endMs + PULSE_INTERVAL_MS) return timeMs
  return timeMs - Math.floor((timeMs - endMs) / PULSE_INTERVAL_MS) * PULSE_INTERVAL_MS
}

/**
 * The moment to show for a clock reading, in ms: a single pulse stops at
 * endMs; repeating pulses loop (see loopPulseTimeMs). The slider, the
 * readout and the rings all use this, so they always agree.
 */
export function shownSoundTimeMs(timeMs: number, endMs: number, repeat: boolean): number {
  return repeat ? loopPulseTimeMs(timeMs, endMs) : Math.min(timeMs, endMs)
}
