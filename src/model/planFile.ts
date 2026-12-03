import { clampToRoom, wrapDeg, type Point, type Rect } from '../acoustics/geometry'
import {
  DEFAULT_EAR_HEIGHT_M,
  DEFAULT_SPEAKER_HEIGHT_M,
  DEFAULT_STAGE_HEIGHT_M,
  fitRect,
  heightProblem,
  initialPlanState,
  MAX_POWER_W,
  offsetProblem,
  roomSizeProblem,
  stageHeightProblem,
  surfaceUnderM,
  temperatureProblem,
  tiltProblem,
  type Listener,
  type PlacedSpeaker,
  type PlanState,
} from './room'
import { parseSpeakerLibrary } from './speakerLibrary'
import { defaultStage, fitStage, frontWallStage, MAX_STAGE_CORNERS, rectStage, STAGE_ID, type Stage } from './stage'

/**
 * Saving and loading a whole plan as JSON: for the browser's own storage
 * and for plan files the user exports and imports. Loading checks
 * everything, keeps what is good, and says what it had to skip or fix.
 */

export const PLAN_FILE_APP = 'speaker-planner'
/**
 * 2: the stage is a rectangle in the room. Version 1 plans had it along the front wall.
 * 3: speakers have an aim and a tilt. Older plans get 0° (along +y) and level.
 * 4: the stage is any shape, saved as its corners ({ points: [{ x, y }, …] }).
 *    Versions 2 and 3 saved a rectangle ({ x1, y1, x2, y2 }), read as 4 corners.
 * 5: the stage has a height (stageHeightM). Earlier plans have a stage on the floor (0 m).
 */
export const PLAN_FILE_VERSION = 5

export interface PlanLoad {
  /** The loaded plan, or null if the file could not be used at all. */
  state: PlanState | null
  /** Things that were skipped or fixed along the way. */
  notes: string[]
  /** Why the file could not be used, if it couldn't. */
  problem: string | null
}

/** The plan as JSON text. Selection is not saved: it is not part of the plan. */
export function serializePlan(state: PlanState): string {
  const { room, models, speakers, listeners, temperatureC, offsetMs, stage, stageHeightM, audienceArea } = state
  return JSON.stringify(
    { app: PLAN_FILE_APP, version: PLAN_FILE_VERSION, room, models, speakers, listeners, temperatureC, offsetMs, stage, stageHeightM, audienceArea },
    null,
    2,
  )
}

export function parsePlan(text: string): PlanLoad {
  // Whatever is in the file, the answer is a plan or a reason, never a crash.
  try {
    return readPlan(text)
  } catch {
    return { state: null, notes: [], problem: 'This plan file could not be read: it may be damaged or far too large.' }
  }
}

function readPlan(text: string): PlanLoad {
  const fail = (problem: string): PlanLoad => ({ state: null, notes: [], problem })

  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return fail('This file is not valid JSON, so it is not a plan.')
  }
  if (!isObject(data) || data.app !== PLAN_FILE_APP) return fail('This is not a Speaker Planner plan file.')
  if (typeof data.version !== 'number' || data.version > PLAN_FILE_VERSION) {
    return fail('This plan was saved by a newer version of the app and cannot be opened here.')
  }

  const notes: string[] = []

  const room = isObject(data.room) ? { widthM: data.room.widthM as number, lengthM: data.room.lengthM as number } : null
  const roomWhy = room ? roomSizeProblem(room.widthM, room.lengthM) : 'The stadium size is missing.'
  if (!room || roomWhy) return fail(roomWhy ?? 'The stadium size is missing.')

  const library = parseSpeakerLibrary(JSON.stringify({ speakers: Array.isArray(data.models) ? data.models : [] }))
  if (library.models.length === 0) return fail('The plan has no usable speaker models.')
  for (const s of library.skipped) notes.push(`Speaker model ${s.label} was skipped: ${s.reasons.join('; ')}.`)
  const modelIds = new Set(library.models.map((m) => m.id))

  const usedIds = new Set<string>()
  const speakers: PlacedSpeaker[] = []
  for (const [i, raw] of listOf(data.speakers).entries()) {
    const label = nameOf(raw, `Speaker ${i + 1}`)
    const why = basicProblem(raw, usedIds)
    if (why) {
      notes.push(`${label} was skipped: ${why}.`)
      continue
    }
    const s = raw as Record<string, unknown>
    if (s.role !== 'main' && s.role !== 'delay') {
      notes.push(`${label} was skipped: its role must be "main" or "delay".`)
      continue
    }
    // Library ids are stored trimmed, so the speaker's model id is matched trimmed too.
    if (typeof s.modelId !== 'string' || !modelIds.has(s.modelId.trim())) {
      notes.push(`${label} was skipped: its speaker model is not in the plan's library.`)
      continue
    }
    if (typeof s.powerW !== 'number' || !Number.isFinite(s.powerW) || s.powerW < 0 || s.powerW > MAX_POWER_W) {
      notes.push(`${label} was skipped: its power must be 0 to ${MAX_POWER_W} W.`)
      continue
    }
    usedIds.add(s.id as string)
    speakers.push({
      id: s.id as string,
      name: s.name as string,
      role: s.role,
      modelId: s.modelId.trim(),
      powerW: s.powerW,
      position: placed(s.position as Point, room, label, notes),
      heightM: heightOf(s.heightM, DEFAULT_SPEAKER_HEIGHT_M, label, notes),
      ...aimOf(s.aimDeg, s.tiltDeg, label, notes),
    })
  }

  const listeners: Listener[] = []
  for (const [i, raw] of listOf(data.listeners).entries()) {
    const label = nameOf(raw, `Listener ${i + 1}`)
    const why = basicProblem(raw, usedIds)
    if (why) {
      notes.push(`${label} was skipped: ${why}.`)
      continue
    }
    const l = raw as Record<string, unknown>
    usedIds.add(l.id as string)
    listeners.push({
      id: l.id as string,
      name: l.name as string,
      position: placed(l.position as Point, room, label, notes),
      heightM: heightOf(l.heightM, DEFAULT_EAR_HEIGHT_M, label, notes),
    })
  }

  let temperatureC = data.temperatureC as number
  if (temperatureProblem(temperatureC) !== null) {
    temperatureC = initialPlanState.temperatureC
    notes.push(`The air temperature was missing or out of range, so it is ${temperatureC} °C.`)
  }
  let offsetMs = data.offsetMs as number
  if (offsetProblem(offsetMs) !== null) {
    offsetMs = initialPlanState.offsetMs
    notes.push(`The precedence offset was missing or out of range, so it is ${offsetMs} ms.`)
  }

  const audienceArea = readArea(data.audienceArea, room, notes)
  const stage = readStage(data.version, data.stage, room, notes)
  let stageHeightM = DEFAULT_STAGE_HEIGHT_M
  if (data.version >= 5) {
    if (isFiniteNumber(data.stageHeightM) && stageHeightProblem(data.stageHeightM) === null) stageHeightM = data.stageHeightM
    else notes.push(`The stage height was missing or out of range, so the stage is ${DEFAULT_STAGE_HEIGHT_M} m high.`)
  }
  // A speaker on the stage can't be below its top: one that is stands on the stage instead.
  const standing = speakers.map((s) => {
    if (s.heightM >= surfaceUnderM({ stage, stageHeightM }, s.position)) return s
    notes.push(`${s.name} was below the stage top, so it now stands on the stage, ${stageHeightM.toFixed(2)} m up.`)
    return { ...s, heightM: stageHeightM }
  })

  // New ids carry on after the highest number already used. A number too big to count on from exactly can't clash with new ids, so it is ignored.
  const nextId = [...usedIds].map((id) => Number(id.split('-').at(-1))).reduce((high, n) => (Number.isSafeInteger(n) && n > high ? n : high), 0) + 1

  return {
    state: {
      room,
      models: library.models,
      speakers: standing,
      listeners,
      selectedId: null,
      activeListenerId: listeners[0]?.id ?? null,
      temperatureC,
      offsetMs,
      stage,
      stageHeightM,
      audienceArea,
      nextId,
    },
    notes,
    problem: null,
  }
}

/** Why an entry can't be a speaker or listener, before the role-specific checks. */
function basicProblem(raw: unknown, usedIds: Set<string>): string | null {
  if (!isObject(raw)) return 'it is not a valid entry'
  if (typeof raw.id !== 'string' || raw.id === '') return 'its id is missing'
  if (usedIds.has(raw.id)) return `its id "${raw.id}" is used twice`
  if (raw.id === STAGE_ID) return `its id "${STAGE_ID}" is kept for the stage`
  if (typeof raw.name !== 'string' || raw.name.trim() === '') return 'its name is missing'
  const p = raw.position
  if (!isObject(p) || !isFiniteNumber(p.x) || !isFiniteNumber(p.y)) return 'its position is missing'
  return null
}

function placed(position: Point, room: PlanState['room'], label: string, notes: string[]): Point {
  const inside = clampToRoom(position, room)
  if (inside.x !== position.x || inside.y !== position.y) notes.push(`${label} was outside the stadium and was moved to the nearest edge.`)
  return inside
}

function heightOf(value: unknown, fallback: number, label: string, notes: string[]): number {
  if (isFiniteNumber(value) && heightProblem(value) === null) return value
  notes.push(`${label} had no valid height, so it is ${fallback} m.`)
  return fallback
}

/** A rectangle from the file, fitted inside the room. Null if it is missing, broken or a sliver. */
function readRect(value: unknown, room: PlanState['room']): Rect | null {
  if (!isObject(value) || ![value.x1, value.y1, value.x2, value.y2].every(isFiniteNumber)) return null
  return fitRect(value as unknown as Rect, room)
}

function aimOf(aimDeg: unknown, tiltDeg: unknown, label: string, notes: string[]): { aimDeg: number; tiltDeg: number } {
  if (isFiniteNumber(aimDeg) && isFiniteNumber(tiltDeg) && tiltProblem(tiltDeg) === null) return { aimDeg: wrapDeg(aimDeg), tiltDeg }
  notes.push(`${label} had no valid aim, so it points along the stadium (0°) and is level.`)
  return { aimDeg: 0, tiltDeg: 0 }
}

function readArea(value: unknown, room: PlanState['room'], notes: string[]): PlanState['audienceArea'] {
  if (value === undefined || value === null) return null
  const area = readRect(value, room)
  if (!area) notes.push('The audience area was not valid, so it was left out.')
  return area
}

/** The stage's corners from a version 4 file, kept inside the room. Null if missing, broken, too thin or crossing itself. */
function readCorners(value: unknown, room: PlanState['room']): Stage | null {
  if (!isObject(value) || !Array.isArray(value.points) || value.points.length > MAX_STAGE_CORNERS) return null
  const points = value.points.filter((p): p is Point => isObject(p) && isFiniteNumber(p.x) && isFiniteNumber(p.y))
  if (points.length !== value.points.length) return null
  return fitStage({ points: points.map((p) => ({ x: p.x, y: p.y })) }, room)
}

function readStage(version: number, value: unknown, room: PlanState['room'], notes: string[]): Stage {
  if (version < 2) {
    notes.push('This plan was made with the stage along the front edge, so it keeps a stage there: full width, 3 m deep.')
    return frontWallStage(room)
  }
  const rect = version < 4 ? readRect(value, room) : null
  const stage = version < 4 ? rect && rectStage(rect) : readCorners(value, room)
  if (stage) return stage
  notes.push('The stage was missing or not valid, so it is back in the middle of the stadium.')
  return defaultStage(room)
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function nameOf(raw: unknown, fallback: string): string {
  return isObject(raw) && typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name : fallback
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}
