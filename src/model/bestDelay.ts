import { arrivalGapMs, delayTime, speedOfSound } from '../acoustics/acoustics'
import { speakerLevelAt } from './speakerLevel'
import { distance3d, type Point } from '../acoustics/geometry'
import { seatsIn } from './coverage'
import { DEFAULT_EAR_HEIGHT_M, type AudienceArea, type PlacedSpeaker, type PlanState } from './room'

/**
 * The best single delay setting for each delay speaker.
 *
 * A delay speaker covers the seats (grid spots in the audience area, or the
 * whole room if none is marked, less those on or near the stage) where it
 * is the loudest single speaker. At
 * each, its sound arrives earlier than the nearest main's by the arrival gap.
 * The best delay is the largest gap plus the offset (the existing delay
 * formula at the seat that needs the most delay), so it is never heard
 * first at any seat it covers. Seats are at seated ear height.
 */

/** Beyond this, in ms after the main, the delay speaker can be heard as a separate echo. */
export const ECHO_LIMIT_MS = 30

export interface BestDelay {
  delaySpeaker: PlacedSpeaker
  /** Number of seats (grid spots) this speaker covers. 0: it is never the loudest. */
  seats: number
  /** The seat that needs the most delay, and the working there. Null when it covers no seats. */
  setFor: {
    seat: Point
    mainSpeaker: PlacedSpeaker
    mainDistanceM: number
    delayDistanceM: number
    speedMps: number
    arrivalGapMs: number
    offsetMs: number
  } | null
  /** The setting, in ms. */
  delayMs: number
  /** True if the gap plus offset came out below 0 and was raised to 0 ms. */
  clamped: boolean
  /** The seat where it arrives latest after the main, and by how much, in ms. */
  latest: { seat: Point; mainSpeaker: PlacedSpeaker; laterByMs: number } | null
  /** True if it arrives more than ECHO_LIMIT_MS after the main at any seat it covers. */
  echoRisk: boolean
}

export interface BestDelays {
  delays: BestDelay[]
  /** The area the seats were taken from. */
  area: AudienceArea
  /** Grid spacing, in metres. */
  stepM: number
  problem: string | null
}

export function bestDelays(state: PlanState): BestDelays {
  const area = state.audienceArea ?? { x1: 0, y1: 0, x2: state.room.widthM, y2: state.room.lengthM }
  const { stepM, seats: spots } = seatsIn(state, area)
  const delaySpeakers = state.speakers.filter((s) => s.role === 'delay')
  const mains = state.speakers.filter((s) => s.role === 'main')
  const result = { delays: [] as BestDelay[], area, stepM, problem: null as string | null }
  if (delaySpeakers.length === 0) return result
  if (mains.length === 0) return { ...result, problem: 'Delay times need at least one main speaker to line up with.' }

  const { temperatureC, offsetMs } = state
  const distanceTo = (s: PlacedSpeaker, seat: Point) => distance3d(s.position, s.heightM, seat, DEFAULT_EAR_HEIGHT_M)
  const levelAt = (s: PlacedSpeaker, seat: Point) => {
    const model = state.models.find((m) => m.id === s.modelId)
    return model ? speakerLevelAt(s, model, seat, DEFAULT_EAR_HEIGHT_M).splDb : null
  }

  // For every seat: which speaker is loudest there, and the nearest main.
  const seats = spots.map((seat) => {
    let loudest: PlacedSpeaker | null = null
    let loudestDb = -Infinity
    for (const s of state.speakers) {
      const level = levelAt(s, seat)
      if (level !== null && level > loudestDb) {
        loudest = s
        loudestDb = level
      }
    }
    const mainSpeaker = mains.reduce((best, s) => (distanceTo(s, seat) < distanceTo(best, seat) ? s : best))
    return { seat, loudest, mainSpeaker, mainDistanceM: distanceTo(mainSpeaker, seat) }
  })

  result.delays = delaySpeakers.map((delaySpeaker) => {
    const covered = seats
      .filter((s) => s.loudest === delaySpeaker)
      .map((s) => {
        const delayDistanceM = distanceTo(delaySpeaker, s.seat)
        return { ...s, delayDistanceM, gapMs: arrivalGapMs(s.mainDistanceM, delayDistanceM, temperatureC) }
      })
    if (covered.length === 0) {
      return { delaySpeaker, seats: 0, setFor: null, delayMs: 0, clamped: false, latest: null, echoRisk: false }
    }
    const most = covered.reduce((a, b) => (b.gapMs > a.gapMs ? b : a))
    const { delayMs, clamped } = delayTime({ mainDistanceM: most.mainDistanceM, delayDistanceM: most.delayDistanceM, temperatureC, offsetMs })
    // It arrives later than the main by (setting − gap); most where the gap is smallest.
    const least = covered.reduce((a, b) => (b.gapMs < a.gapMs ? b : a))
    const laterByMs = delayMs - least.gapMs
    return {
      delaySpeaker,
      seats: covered.length,
      setFor: {
        seat: most.seat,
        mainSpeaker: most.mainSpeaker,
        mainDistanceM: most.mainDistanceM,
        delayDistanceM: most.delayDistanceM,
        speedMps: speedOfSound(temperatureC),
        arrivalGapMs: most.gapMs,
        offsetMs,
      },
      delayMs,
      clamped,
      latest: { seat: least.seat, mainSpeaker: least.mainSpeaker, laterByMs },
      echoRisk: laterByMs > ECHO_LIMIT_MS,
    }
  })
  return result
}
