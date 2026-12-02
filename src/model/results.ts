import {
  arrivalGapMs,
  combineLevelsDb,
  delayTime,
  distanceLossDb,
  effectiveDistanceM,
  powerGainDb,
  speedOfSound,
  splAtDistanceDb,
} from '../acoustics/acoustics'
import { distance } from '../acoustics/geometry'
import type { Listener, PlacedSpeaker, PlanState } from './room'
import type { SpeakerModel } from './speakerLibrary'

/**
 * What each listener gets, worked out from the plan with the functions in
 * src/acoustics. Every intermediate number is kept so the screen and the
 * printed sheet can show the working, not just the answer.
 */

export interface SpeakerAtListener {
  speaker: PlacedSpeaker
  model: SpeakerModel | null
  /** Straight-line distance from the speaker to the listener, in metres. */
  distanceM: number
  /** Level from this speaker alone, in dB. Null if it is off or has no model. */
  splDb: number | null
  /** The distance the formula used (under 1 m counts as 1 m), in metres. */
  usedDistanceM: number
  /** 10 × log10(power), in dB. Null when the speaker is off. */
  powerGainDb: number | null
  /** 20 × log10(distance), in dB. */
  distanceLossDb: number
}

export interface ListenerLevels {
  rows: SpeakerAtListener[]
  /** All speakers combined, in dB. Null if none is making sound. */
  totalDb: number | null
}

export function levelsAtListener(state: PlanState, listener: Listener): ListenerLevels {
  const rows = state.speakers.map((speaker) => {
    const model = state.models.find((m) => m.id === speaker.modelId) ?? null
    const distanceM = distance(speaker.position, listener.position)
    const splDb = model ? splAtDistanceDb(model.sensitivityDb, speaker.powerW, distanceM) : null
    return {
      speaker,
      model,
      distanceM,
      splDb,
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

export function delaysAtListener(state: PlanState, listener: Listener): ListenerDelays {
  const delaySpeakers = state.speakers.filter((s) => s.role === 'delay')
  const mains = state.speakers.filter((s) => s.role === 'main')
  if (delaySpeakers.length === 0) return { delays: [], problem: null }
  if (mains.length === 0) {
    return { delays: [], problem: 'Delay times need at least one main speaker to line up with.' }
  }

  const nearestMain = mains.reduce((best, s) =>
    distance(s.position, listener.position) < distance(best.position, listener.position) ? s : best,
  )
  const mainDistanceM = distance(nearestMain.position, listener.position)
  const { temperatureC, offsetMs } = state

  const delays = delaySpeakers.map((delaySpeaker) => {
    const delayDistanceM = distance(delaySpeaker.position, listener.position)
    const result = delayTime({ mainDistanceM, delayDistanceM, temperatureC, offsetMs })
    return {
      delaySpeaker,
      mainSpeaker: nearestMain,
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
