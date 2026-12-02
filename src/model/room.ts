import example from '../../data/speakers.example.json'
import type { Point, RoomSize } from '../acoustics/geometry'
import { parseSpeakerLibrary, type SpeakerModel } from './speakerLibrary'

/** Room width when the app opens, in metres. */
export const DEFAULT_ROOM_WIDTH_M = 20

/** Room length when the app opens, in metres. */
export const DEFAULT_ROOM_LENGTH_M = 40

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

/** A speaker placed in the room. Each one picks its own model and power. */
export interface PlacedSpeaker {
  id: string
  name: string
  /** Position in metres from the bottom-left corner. The stage is at y = 0. */
  position: Point
  role: SpeakerRole
  /** The id of a model in the library. */
  modelId: string
  /** Amplifier power, in watts. 0 W means the speaker is off. */
  powerW: number
}

export interface PlanState {
  room: RoomSize
  /** The speaker library: every model a placed speaker can use. */
  models: SpeakerModel[]
  speakers: PlacedSpeaker[]
  selectedId: string | null
  /** Used to give each new speaker a unique id. */
  nextId: number
}

/** The made-up example speakers, so the app works before anything is imported. */
export const EXAMPLE_MODELS: SpeakerModel[] = parseSpeakerLibrary(JSON.stringify(example)).models

export const initialPlanState: PlanState = {
  room: { widthM: DEFAULT_ROOM_WIDTH_M, lengthM: DEFAULT_ROOM_LENGTH_M },
  models: EXAMPLE_MODELS,
  speakers: [],
  selectedId: null,
  nextId: 1,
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
