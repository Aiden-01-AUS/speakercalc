import {
  arrivalGapMs,
  combineLevelsDb,
  delayTime,
  distanceLossDb,
  effectiveDistanceM,
  powerGainDb,
  speedOfSound,
} from '../acoustics/acoustics'
import { distance, distance3d } from '../acoustics/geometry'
import { modelOf, type Listener, type PlacedSpeaker, type PlanState } from './room'
import type { SpeakerModel } from './speakerLibrary'
import { speakerLevelAt } from './speakerLevel'

/**
 * What each listener gets, worked out from the plan with the functions in
 * src/acoustics. Every intermediate number is kept so the screen and the
 * printed sheet can show the working, not just the answer.
 */

export interface SpeakerAtListener {
  speaker: PlacedSpeaker
  model: SpeakerModel | null
  /** Straight-line (3D) distance from the speaker to the listener's ears, in metres. */
  distanceM: number
  /** Distance across the floor plan, ignoring height, in metres. */
  floorDistanceM: number
  /** Speaker height minus ear height, in metres. */
  heightDiffM: number
  /** Level from this speaker alone, in dB. Null if it is off or has no model. */
  splDb: number | null
  /** The distance the formula used (under 1 m counts as 1 m), in metres. */
  usedDistanceM: number
  /** 10 × log10(power), in dB. Null when the speaker is off. */
  powerGainDb: number | null
  /** 20 × log10(distance), in dB. */
  distanceLossDb: number
  /** How far the listener is off the speaker's aim, across and up-down, in degrees. */
  horizontalOffDeg: number
  verticalOffDeg: number
  /** Level lost off axis, in dB (0 or less). Already included in splDb. */
  offAxisDb: number
}

export interface ListenerLevels {
  rows: SpeakerAtListener[]
  /** All speakers combined, in dB. Null if none is making sound. */
  totalDb: number | null
}

export function levelsAtListener(state: PlanState, listener: Listener): ListenerLevels {
  const rows = state.speakers.map((speaker) => {
    const model = modelOf(state.models, speaker) ?? null
    const distanceM = distance3d(speaker.position, speaker.heightM, listener.position, listener.heightM)
    const level = model ? speakerLevelAt(speaker, model, listener.position, listener.heightM) : null
    return {
      speaker,
      model,
      distanceM,
      horizontalOffDeg: level?.horizontalOffDeg ?? 0,
      verticalOffDeg: level?.verticalOffDeg ?? 0,
      offAxisDb: level?.offAxisDb ?? 0,
      floorDistanceM: distance(speaker.position, listener.position),
      heightDiffM: speaker.heightM - listener.heightM,
      splDb: level?.splDb ?? null,
      usedDistanceM: effectiveDistanceM(distanceM),
      powerGainDb: speaker.powerW > 0 ? powerGainDb(speaker.powerW) : null,
      distanceLossDb: distanceLossDb(distanceM),
    }
  })
  return { rows, totalDb: combineLevelsDb(rows.map((r) => r.splDb)) }
}

export interface DelayWorking {
  delaySpeaker: PlacedSpeaker
  /** The main speaker the delay is lined up with: the one nearest the listener. */
  mainSpeaker: PlacedSpeaker
  mainDistanceM: number
  delayDistanceM: number
  temperatureC: number
  /** Speed of sound used, in m/s. */
  speedMps: number
  /** (main − delay) ÷ c × 1000, before the offset, in ms. */
  arrivalGapMs: number
  offsetMs: number
  /** The delay to set, in ms. Never negative. */
  delayMs: number
  /** True if the formula went below 0 ms and was raised to 0. */
  clamped: boolean
}

export interface ListenerDelays {
  delays: DelayWorking[]
  /** Why delays could not be worked out, if they couldn't. */
  problem: string | null
}

/** Shown when there are delay speakers but no main that is on to line them up with. */
export const NO_MAIN_PROBLEM = 'Delay times need at least one main speaker that is on (above 0 W) to line up with.'

/**
 * The mains that are making sound: above 0 W, with a model in the library.
 * A main that is off sends nothing, so it can never be the first arrival
 * a delay lines up with.
 */
export function soundingMains(state: PlanState): PlacedSpeaker[] {
  return state.speakers.filter((s) => s.role === 'main' && s.powerW > 0 && modelOf(state.models, s) !== undefined)
}

/** The main speaker nearest a spot (its sound arrives first), given how far each one is, in metres. */
export function nearestMain(mains: readonly PlacedSpeaker[], distanceToM: (s: PlacedSpeaker) => number): PlacedSpeaker {
  return mains.reduce((best, s) => (distanceToM(s) < distanceToM(best) ? s : best))
}

export function delaysAtListener(state: PlanState, listener: Listener): ListenerDelays {
  const delaySpeakers = state.speakers.filter((s) => s.role === 'delay')
  const mains = soundingMains(state)
  if (delaySpeakers.length === 0) return { delays: [], problem: null }
  if (mains.length === 0) return { delays: [], problem: NO_MAIN_PROBLEM }

  const to = (s: PlacedSpeaker) => distance3d(s.position, s.heightM, listener.position, listener.heightM)
  const mainSpeaker = nearestMain(mains, to)
  const mainDistanceM = to(mainSpeaker)
  const { temperatureC, offsetMs } = state

  const delays = delaySpeakers.map((delaySpeaker) => {
    const delayDistanceM = to(delaySpeaker)
    const result = delayTime({ mainDistanceM, delayDistanceM, temperatureC, offsetMs })
    return {
      delaySpeaker,
      mainSpeaker,
      mainDistanceM,
      delayDistanceM,
      temperatureC,
      speedMps: speedOfSound(temperatureC),
      arrivalGapMs: arrivalGapMs(mainDistanceM, delayDistanceM, temperatureC),
      offsetMs,
      delayMs: result.delayMs,
      clamped: result.clamped,
    }
  })
  return { delays, problem: null }
}

export interface DemoSettings {
  delaySpeakerName: string
  mainSpeakerName: string
  /** How much later the delay speaker's sound reaches the listener than the main's, in ms. Negative: it arrives first. */
  delayArrivesLaterByMs: number
  /** Delay speaker level minus main speaker level at the listener, in dB. */
  delayLouderByDb: number
}

/**
 * What a listener actually hears from the first delay speaker and its main:
 * the arrival difference and the level difference, for the headphone demo.
 * Arrives later by = delay time − arrival gap (equal to the offset unless the
 * delay was raised to 0 ms). Null if there is no delay speaker to compare, or
 * either speaker is silent.
 */
export function demoSettingsAt(state: PlanState, listener: Listener): DemoSettings | null {
  const d = delaysAtListener(state, listener).delays[0]
  if (!d) return null
  const { rows } = levelsAtListener(state, listener)
  const delaySpl = rows.find((r) => r.speaker.id === d.delaySpeaker.id)?.splDb ?? null
  const mainSpl = rows.find((r) => r.speaker.id === d.mainSpeaker.id)?.splDb ?? null
  if (delaySpl === null || mainSpl === null) return null
  return {
    delaySpeakerName: d.delaySpeaker.name,
    mainSpeakerName: d.mainSpeaker.name,
    delayArrivesLaterByMs: d.delayMs - d.arrivalGapMs,
    delayLouderByDb: delaySpl - mainSpl,
  }
}
