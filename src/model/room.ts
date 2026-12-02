import example from '../../data/speakers.example.json'
import { DEFAULT_OFFSET_MS, DEFAULT_TEMPERATURE_C } from '../acoustics/acoustics'
import { clampToRoom, type Point, type RoomSize } from '../acoustics/geometry'
import { parseSpeakerLibrary, type SpeakerModel } from './speakerLibrary'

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

/** A rectangle on the floor plan, in metres. x1 ≤ x2 and y1 ≤ y2. */
export interface Rect {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** The middle of a rectangle, in metres. */
export function rectCentre(rect: Rect): Point {
  return { x: (rect.x1 + rect.x2) / 2, y: (rect.y1 + rect.y2) / 2 }
}

/** A rectangle's size, in metres: across (x) and along (y). */
export function rectSize(rect: Rect): { widthM: number; depthM: number } {
  return { widthM: rect.x2 - rect.x1, depthM: rect.y2 - rect.y1 }
}

/** Where the audience is, for the coverage score and best delays. */
export type AudienceArea = Rect

/** Smallest side of the stage or the audience area, in metres. */
export const MIN_AREA_SIDE_M = 0.5

/** Size of a new stage, in metres: across (x) and along (y). */
export const DEFAULT_STAGE_WIDTH_M = 40
export const DEFAULT_STAGE_DEPTH_M = 40

/** Spots on the stage, or this close to its edge, are not seats, in metres. */
export const STAGE_CLEARANCE_M = 3

/** A new stage: 40 m × 40 m in the middle of the room (smaller if the room is). */
export function defaultStage(room: RoomSize): Rect {
  const widthM = Math.min(DEFAULT_STAGE_WIDTH_M, room.widthM)
  const depthM = Math.min(DEFAULT_STAGE_DEPTH_M, room.lengthM)
  const x1 = (room.widthM - widthM) / 2
  const y1 = (room.lengthM - depthM) / 2
  return { x1, y1, x2: x1 + widthM, y2: y1 + depthM }
}

/** How far outside the stage edge a speaker can be and still count as on it, in metres (rounding room). */
export const ON_STAGE_TOLERANCE_M = 0.01

/** Whether a point is on the stage: inside it or on its edge. */
export function isOnStage(stage: Rect, point: Point): boolean {
  return distanceToRect(stage, point) <= ON_STAGE_TOLERANCE_M
}

/**
 * Where a point on the old stage ends up on the new one, in metres: the
 * same place relative to the stage. A move slides it along; a resize keeps
 * it the same share of the way across, so a speaker at the middle of an
 * edge stays at the middle of that edge.
 */
export function followStage(from: Rect, to: Rect, point: Point): Point {
  const share = (v: number, a: number, b: number) => (b - a > 0 ? Math.min(Math.max((v - a) / (b - a), 0), 1) : 0.5)
  return {
    x: to.x1 + share(point.x, from.x1, from.x2) * (to.x2 - to.x1),
    y: to.y1 + share(point.y, from.y1, from.y2) * (to.y2 - to.y1),
  }
}

/** The id used to select the stage, like a speaker or listener id. */
export const STAGE_ID = 'stage'

/**
 * The stage with a given centre and size, in metres. The size is kept
 * between MIN_AREA_SIDE_M and the room; the centre slides so the whole
 * stage stays inside the room, so dragging it to a wall never shrinks it.
 */
export function placeStage(room: RoomSize, centre: Point, widthM: number, depthM: number): Rect {
  const w = Math.min(Math.max(widthM, MIN_AREA_SIDE_M), room.widthM)
  const d = Math.min(Math.max(depthM, MIN_AREA_SIDE_M), room.lengthM)
  const cx = Math.min(Math.max(centre.x, w / 2), room.widthM - w / 2)
  const cy = Math.min(Math.max(centre.y, d / 2), room.lengthM - d / 2)
  return { x1: cx - w / 2, y1: cy - d / 2, x2: cx + w / 2, y2: cy + d / 2 }
}

/**
 * The stage for plans saved before the stage could move: along the front
 * wall (y = 0), the full width and 3 m deep, where those plans had it.
 */
export function frontWallStage(room: RoomSize): Rect {
  return { x1: 0, y1: 0, x2: room.widthM, y2: Math.min(STAGE_CLEARANCE_M, room.lengthM) }
}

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

/** Distance across the floor from a point to the nearest part of a rectangle, in metres. 0 if inside. */
export function distanceToRect(rect: Rect, point: Point): number {
  const dx = Math.max(rect.x1 - point.x, 0, point.x - rect.x2)
  const dy = Math.max(rect.y1 - point.y, 0, point.y - rect.y2)
  return Math.hypot(dx, dy)
}

/** Whether a spot counts as a seat: not on the stage and more than STAGE_CLEARANCE_M from it. */
export function isSeat(stage: Rect, point: Point): boolean {
  return distanceToRect(stage, point) > STAGE_CLEARANCE_M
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
  /** The stage, on the floor plan. */
  stage: Rect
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
