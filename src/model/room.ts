import type { Point, RoomSize } from '../acoustics/geometry'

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

/** A speaker placed in the room. Model and power arrive in milestone 3. */
export interface PlacedSpeaker {
  id: string
  name: string
  /** Position in metres from the bottom-left corner. The stage is at y = 0. */
  position: Point
  role: SpeakerRole
}

export interface PlanState {
  room: RoomSize
  speakers: PlacedSpeaker[]
  selectedId: string | null
  /** Used to give each new speaker a unique id. */
  nextId: number
}

export const initialPlanState: PlanState = {
  room: { widthM: DEFAULT_ROOM_WIDTH_M, lengthM: DEFAULT_ROOM_LENGTH_M },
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
