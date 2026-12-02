import example from '../../data/speakers.example.json'
import { DEFAULT_OFFSET_MS, DEFAULT_TEMPERATURE_C } from '../acoustics/acoustics'
import type { Point, RoomSize } from '../acoustics/geometry'
import { parseSpeakerLibrary, type SpeakerModel } from './speakerLibrary'

/** Room width when the app opens, in metres. */
export const DEFAULT_ROOM_WIDTH_M = 80

/** Room length when the app opens, in metres. */
export const DEFAULT_ROOM_LENGTH_M = 83

/** Smallest room width or length allowed, in metres. */
export const MIN_ROOM_M = 5

/** Largest room width or length allowed, in metres. */
export const MAX_ROOM_M = 200

/** Main speakers sit beside the stage; delay speakers further down the room. */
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

/** A speaker placed in the room. Each one picks its own model and power. */
export interface PlacedSpeaker {
  id: string
  name: string
  /** Position in metres from the bottom-left corner. The stage is at y = 0. */
  position: Point
  /** Height above the floor, in metres. */
  heightM: number
  role: SpeakerRole
  /** The id of a model in the library. */
  modelId: string
  /** Amplifier power, in watts. 0 W means the speaker is off. */
  powerW: number
}

/** A listening position: where a person stands or sits. */
export interface Listener {
  id: string
  name: string
  /** Position in metres from the bottom-left corner. The stage is at y = 0. */
  position: Point
  /** Ear height above the floor, in metres. */
  heightM: number
}

/** Air temperature limits the user can set, in °C. */
export const MIN_TEMPERATURE_C = -20
export const MAX_TEMPERATURE_C = 50

/** Precedence offset limits the user can set, in ms. */
export const MIN_OFFSET_MS = 0
export const MAX_OFFSET_MS = 50

/** A rectangle on the floor plan where the audience is, in metres. x1 ≤ x2 and y1 ≤ y2. */
export interface AudienceArea {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** How far the default audience area starts from the stage, in metres. */
export const AUDIENCE_SETBACK_M = 3

/** Smallest audience area side, in metres. */
export const MIN_AUDIENCE_SIDE_M = 0.5

/** The audience area when first switched on: the whole room except the 3 m nearest the stage. */
export function defaultAudienceArea(room: RoomSize): AudienceArea {
  return { x1: 0, y1: Math.min(AUDIENCE_SETBACK_M, room.lengthM / 2), x2: room.widthM, y2: room.lengthM }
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
