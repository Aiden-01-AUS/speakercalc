import example from '../../data/speakers.example.json'
import { DEFAULT_OFFSET_MS, DEFAULT_TEMPERATURE_C } from '../acoustics/acoustics'
import { clampToRoom, type Point, type Rect, type RoomSize } from '../acoustics/geometry'
import { parseSpeakerLibrary, type SpeakerModel } from './speakerLibrary'
import { defaultStage, isOnStage, MIN_AREA_SIDE_M, type Stage } from './stage'

/** Stadium width when the app opens, in metres (the size of Accor Stadium). The code calls it the room. */
export const DEFAULT_ROOM_WIDTH_M = 160

/** Stadium length when the app opens, in metres. */
export const DEFAULT_ROOM_LENGTH_M = 118

/** Smallest room width or length allowed, in metres. */
export const MIN_ROOM_M = 5

/** Largest room width or length allowed, in metres. */
export const MAX_ROOM_M = 200

/** Main speakers sit at the stage; delay speakers out in the audience. */
export type SpeakerRole = 'main' | 'delay'

/**
 * A new speaker starts at this fraction of its rated power: 1/10 is 10 dB
 * below full power, the same as our default headroom.
 */
export const STARTING_POWER_FRACTION = 0.1

/** Highest power the user can type for one speaker, in watts. */
export const MAX_POWER_W = 100000

/** Starting power for a model, in whole watts (at least 1 W). */
export function startingPowerW(model: SpeakerModel): number {
  return Math.max(1, Math.round(model.powerContinuousW * STARTING_POWER_FRACTION))
}

/** Height of a new speaker above the floor, in metres (on a stand). */
export const DEFAULT_SPEAKER_HEIGHT_M = 2.5

/** Height of a new listener's ears above the floor, in metres (seated). */
export const DEFAULT_EAR_HEIGHT_M = 1.2

/** Height limits for speakers and listeners, in metres above the floor. */
export const MIN_HEIGHT_M = 0
export const MAX_HEIGHT_M = 20

/** Height of the stage top above the floor in a new plan, in metres. 0 is a stage drawn on the floor. */
export const DEFAULT_STAGE_HEIGHT_M = 0

/** Highest the stage top can be above the floor, in metres. */
export const MAX_STAGE_HEIGHT_M = 5

/** A speaker placed in the room. Each one picks its own model and power. */
export interface PlacedSpeaker {
  id: string
  name: string
  /** Position in metres from the bottom-left corner. */
  position: Point
  /** Height above the floor, in metres. */
  heightM: number
  /** Direction it points across the floor plan, in degrees: 0° along +y, 90° along +x. */
  aimDeg: number
  /** How far it points up (positive) or down (negative) from level, in degrees. */
  tiltDeg: number
  role: SpeakerRole
  /** The id of a model in the library. */
  modelId: string
  /** Amplifier power, in watts. 0 W means the speaker is off. */
  powerW: number
}

/** The library model a placed speaker uses, or undefined if it isn't in the library. */
export function modelOf(models: readonly SpeakerModel[], speaker: PlacedSpeaker): SpeakerModel | undefined {
  return models.find((m) => m.id === speaker.modelId)
}

/** A listening position: where a person stands or sits. */
export interface Listener {
  id: string
  name: string
  /** Position in metres from the bottom-left corner. */
  position: Point
  /** Ear height above the floor, in metres. */
  heightM: number
}

/** Tilt limits the user can set, in degrees: straight down to straight up. */
export const MIN_TILT_DEG = -90
export const MAX_TILT_DEG = 90

/** Why a tilt is not allowed, or null if it is fine. */
export function tiltProblem(tiltDeg: number): string | null {
  if (!Number.isFinite(tiltDeg) || tiltDeg < MIN_TILT_DEG || tiltDeg > MAX_TILT_DEG) {
    return `Tilt must be between ${MIN_TILT_DEG}° (straight down) and ${MAX_TILT_DEG}° (straight up).`
  }
  return null
}

/** Air temperature limits the user can set, in °C. */
export const MIN_TEMPERATURE_C = -20
export const MAX_TEMPERATURE_C = 50

/** Precedence offset limits the user can set, in ms. */
export const MIN_OFFSET_MS = 0
export const MAX_OFFSET_MS = 50

/** Where the audience is, for the coverage score and best delays. */
export type AudienceArea = Rect

/** The audience area when first switched on: the whole room. Seats near the stage are left out anyway. */
export function defaultAudienceArea(room: RoomSize): AudienceArea {
  return { x1: 0, y1: 0, x2: room.widthM, y2: room.lengthM }
}

/**
 * A rectangle put the right way round (x1 ≤ x2, y1 ≤ y2) and kept inside
 * the room. Null if it ends up thinner than MIN_AREA_SIDE_M.
 */
export function fitRect(rect: Rect, room: RoomSize): Rect | null {
  const a = clampToRoom({ x: Math.min(rect.x1, rect.x2), y: Math.min(rect.y1, rect.y2) }, room)
  const b = clampToRoom({ x: Math.max(rect.x1, rect.x2), y: Math.max(rect.y1, rect.y2) }, room)
  if (b.x - a.x < MIN_AREA_SIDE_M || b.y - a.y < MIN_AREA_SIDE_M) return null
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
}



export interface PlanState {
  room: RoomSize
  /** The speaker library: every model a placed speaker can use. */
  models: SpeakerModel[]
  speakers: PlacedSpeaker[]
  listeners: Listener[]
  /** The selected speaker or listener, if any. */
  selectedId: string | null
  /** The listener whose results are shown: the last one selected. */
  activeListenerId: string | null
  /** Air temperature for the whole room, in °C. */
  temperatureC: number
  /** Precedence offset added to every delay speaker, in ms. */
  offsetMs: number
  /** The stage, on the floor plan: any shape (see stage.ts). */
  stage: Stage
  /**
   * How high the stage top is above the floor, in metres. Speakers on the
   * stage stand on it: their heights are still measured from the floor, but
   * can't be below the stage top. The stage doesn't block or reflect sound.
   */
  stageHeightM: number
  /** Where the audience is, for the coverage score. Null until the user sets one. */
  audienceArea: AudienceArea | null
  /** Used to give each new speaker or listener a unique id. */
  nextId: number
}

/** The made-up example speakers, so the app works before anything is imported. */
export const EXAMPLE_MODELS: SpeakerModel[] = parseSpeakerLibrary(JSON.stringify(example)).models

export const initialPlanState: PlanState = {
  room: { widthM: DEFAULT_ROOM_WIDTH_M, lengthM: DEFAULT_ROOM_LENGTH_M },
  models: EXAMPLE_MODELS,
  speakers: [],
  listeners: [],
  selectedId: null,
  activeListenerId: null,
  temperatureC: DEFAULT_TEMPERATURE_C,
  offsetMs: DEFAULT_OFFSET_MS,
  stage: defaultStage({ widthM: DEFAULT_ROOM_WIDTH_M, lengthM: DEFAULT_ROOM_LENGTH_M }),
  stageHeightM: DEFAULT_STAGE_HEIGHT_M,
  audienceArea: null,
  nextId: 1,
}

/** Why a temperature is not allowed, or null if it is fine. */
export function temperatureProblem(temperatureC: number): string | null {
  if (!Number.isFinite(temperatureC) || temperatureC < MIN_TEMPERATURE_C || temperatureC > MAX_TEMPERATURE_C) {
    return `Air temperature must be between ${MIN_TEMPERATURE_C} and ${MAX_TEMPERATURE_C} °C.`
  }
  return null
}

/** Why a precedence offset is not allowed, or null if it is fine. */
export function offsetProblem(offsetMs: number): string | null {
  if (!Number.isFinite(offsetMs) || offsetMs < MIN_OFFSET_MS || offsetMs > MAX_OFFSET_MS) {
    return `The offset must be between ${MIN_OFFSET_MS} and ${MAX_OFFSET_MS} ms.`
  }
  return null
}

/**
 * Why a room size is not allowed, or null if it is fine.
 * Sizes are in metres.
 */
export function roomSizeProblem(widthM: number, lengthM: number): string | null {
  for (const [label, value] of [
    ['Width', widthM],
    ['Length', lengthM],
  ] as const) {
    if (!Number.isFinite(value)) return `${label} must be a number of metres.`
    if (value < MIN_ROOM_M || value > MAX_ROOM_M) {
      return `${label} must be between ${MIN_ROOM_M} and ${MAX_ROOM_M} m.`
    }
  }
  return null
}

/** Why a height is not allowed, or null if it is fine. */
export function heightProblem(heightM: number): string | null {
  if (!Number.isFinite(heightM) || heightM < MIN_HEIGHT_M || heightM > MAX_HEIGHT_M) {
    return `Height must be between ${MIN_HEIGHT_M} and ${MAX_HEIGHT_M} m.`
  }
  return null
}

/** Why a stage height is not allowed, or null if it is fine. */
export function stageHeightProblem(heightM: number): string | null {
  if (!Number.isFinite(heightM) || heightM < 0 || heightM > MAX_STAGE_HEIGHT_M) {
    return `The stage height must be between 0 and ${MAX_STAGE_HEIGHT_M} m.`
  }
  return null
}

/** What a speaker at this spot stands on, as a height above the floor in metres: the stage top on the stage, else the floor (0). */
export function surfaceUnderM(state: Pick<PlanState, 'stage' | 'stageHeightM'>, point: Point): number {
  return isOnStage(state.stage, point) ? state.stageHeightM : 0
}

/** Why a speaker can't be at this height above the floor, or null if it can: within the limits, and not below the stage top when on the stage. */
export function speakerHeightProblem(state: Pick<PlanState, 'stage' | 'stageHeightM'>, speaker: PlacedSpeaker, heightM: number): string | null {
  const surfaceM = surfaceUnderM(state, speaker.position)
  if (heightM < surfaceM) return `On the stage, a speaker can't be below the stage top (${surfaceM.toFixed(2)} m above the floor).`
  return heightProblem(heightM)
}
