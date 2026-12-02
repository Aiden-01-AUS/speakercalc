import { clampToRoom, type Point } from '../acoustics/geometry'
import {
  MIN_AUDIENCE_SIDE_M,
  type AudienceArea,
  DEFAULT_EAR_HEIGHT_M,
  DEFAULT_SPEAKER_HEIGHT_M,
  heightProblem,
  MAX_POWER_W,
  offsetProblem,
  roomSizeProblem,
  startingPowerW,
  temperatureProblem,
  type Listener,
  type PlacedSpeaker,
  type PlanState,
  type SpeakerRole,
} from './room'
import { mergeLibrary, type SpeakerModel } from './speakerLibrary'

/**
 * Every change to the room plan, as a pure function: old state and an
 * action in, new state out. No React here, so it can be tested directly.
 */

export type PlanAction =
  | { type: 'addSpeaker' }
  | { type: 'moveItem'; id: string; position: Point }
  | { type: 'setRole'; id: string; role: SpeakerRole }
  | { type: 'renameItem'; id: string; name: string }
  | { type: 'removeItem'; id: string }
  | { type: 'select'; id: string | null }
  | { type: 'resizeRoom'; widthM: number; lengthM: number }
  | { type: 'importModels'; models: SpeakerModel[] }
  | { type: 'setModel'; id: string; modelId: string }
  | { type: 'setPower'; id: string; powerW: number }
  | { type: 'addListener' }
  | { type: 'setTemperature'; temperatureC: number }
  | { type: 'setOffset'; offsetMs: number }
  | { type: 'setHeight'; id: string; heightM: number }
  | { type: 'loadPlan'; state: PlanState }
  | { type: 'setAudienceArea'; area: AudienceArea | null }

/** How many main speakers "Add speaker" makes before it switches to delays. */
const MAINS_BEFORE_DELAYS = 2

/** Distance of new main speakers from the stage wall, in metres. */
const MAIN_SETBACK_M = 1

const ROLE_LABEL: Record<SpeakerRole, string> = { main: 'Main', delay: 'Delay' }
const AUTO_NAME = /^(Main|Delay) \d+$/

/** The next free automatic name for a role, e.g. "Delay 3". */
function nextName(speakers: readonly PlacedSpeaker[], role: SpeakerRole): string {
  const used = new Set(speakers.map((s) => s.name))
  let n = 1
  while (used.has(`${ROLE_LABEL[role]} ${n}`)) n++
  return `${ROLE_LABEL[role]} ${n}`
}

/** Where a new speaker appears, in metres, before the user drags it. */
function startPosition(state: PlanState, role: SpeakerRole, mainsSoFar: number): Point {
  const { widthM, lengthM } = state.room
  if (role === 'main') {
    // First main on the left of the stage, second on the right, any more in the centre.
    const xByOrder = [widthM / 4, (widthM * 3) / 4]
    return { x: xByOrder[mainsSoFar] ?? widthM / 2, y: MAIN_SETBACK_M }
  }
  // Delays start halfway down the room, stepped 2 m apart so they don't overlap.
  const delaysSoFar = state.speakers.length - mainsSoFar
  return clampToRoom({ x: widthM / 2, y: lengthM / 2 + delaysSoFar * 2 }, state.room)
}

/**
 * The model a new speaker gets: mains get the loudest model (highest max SPL),
 * delays the smallest (lowest rated power). The user can change it after.
 */
function startingModel(models: readonly SpeakerModel[], role: SpeakerRole): SpeakerModel | undefined {
  const better =
    role === 'main'
      ? (a: SpeakerModel, b: SpeakerModel) => (b.maxSplDb > a.maxSplDb ? b : a)
      : (a: SpeakerModel, b: SpeakerModel) => (b.powerContinuousW < a.powerContinuousW ? b : a)
  return models.length === 0 ? undefined : models.reduce(better)
}

/** "Listener A", "Listener B", ... "Listener Z", then "Listener 27" and on. */
function nextListenerName(listeners: readonly Listener[]): string {
  const used = new Set(listeners.map((l) => l.name))
  for (let n = 0; ; n++) {
    const name = `Listener ${n < 26 ? String.fromCharCode(65 + n) : n + 1}`
    if (!used.has(name)) return name
  }
}

/**
 * An audience area put the right way round (x1 ≤ x2, y1 ≤ y2) and kept
 * inside the room. Null if it ends up thinner than MIN_AUDIENCE_SIDE_M.
 */
function fitArea(area: AudienceArea, room: PlanState['room']): AudienceArea | null {
  const a = clampToRoom({ x: Math.min(area.x1, area.x2), y: Math.min(area.y1, area.y2) }, room)
  const b = clampToRoom({ x: Math.max(area.x1, area.x2), y: Math.max(area.y1, area.y2) }, room)
  if (b.x - a.x < MIN_AUDIENCE_SIDE_M || b.y - a.y < MIN_AUDIENCE_SIDE_M) return null
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
}

function updateSpeaker(state: PlanState, id: string, change: (s: PlacedSpeaker) => PlacedSpeaker): PlanState {
  return { ...state, speakers: state.speakers.map((s) => (s.id === id ? change(s) : s)) }
}

/** Change a speaker or a listener, whichever has this id. */
function updateItem<T extends PlacedSpeaker | Listener>(state: PlanState, id: string, change: (item: T) => T): PlanState {
  return {
    ...state,
    speakers: state.speakers.map((s) => (s.id === id ? change(s as T) : s)) as PlacedSpeaker[],
    listeners: state.listeners.map((l) => (l.id === id ? change(l as T) : l)) as Listener[],
  }
}

export function planReducer(state: PlanState, action: PlanAction): PlanState {
  switch (action.type) {
    case 'addSpeaker': {
      const mainsSoFar = state.speakers.filter((s) => s.role === 'main').length
      const role: SpeakerRole = mainsSoFar < MAINS_BEFORE_DELAYS ? 'main' : 'delay'
      const model = startingModel(state.models, role)
      if (!model) return state
      const speaker: PlacedSpeaker = {
        id: `speaker-${state.nextId}`,
        name: nextName(state.speakers, role),
        position: startPosition(state, role, mainsSoFar),
        heightM: DEFAULT_SPEAKER_HEIGHT_M,
        role,
        modelId: model.id,
        powerW: startingPowerW(model),
      }
      return { ...state, speakers: [...state.speakers, speaker], selectedId: speaker.id, nextId: state.nextId + 1 }
    }

    case 'moveItem':
      return updateItem(state, action.id, (item) => ({ ...item, position: clampToRoom(action.position, state.room) }))

    case 'setRole':
      return updateSpeaker(state, action.id, (s) => {
        if (s.role === action.role) return s
        // Keep a name the user typed; swap an automatic one to match the new role.
        const others = state.speakers.filter((o) => o.id !== s.id)
        const name = AUTO_NAME.test(s.name) ? nextName(others, action.role) : s.name
        return { ...s, role: action.role, name }
      })

    case 'renameItem': {
      const name = action.name.trim()
      if (name === '') return state
      return updateItem(state, action.id, (item) => ({ ...item, name }))
    }

    case 'removeItem': {
      const listeners = state.listeners.filter((l) => l.id !== action.id)
      const activeGone = state.activeListenerId === action.id
      return {
        ...state,
        speakers: state.speakers.filter((s) => s.id !== action.id),
        listeners,
        selectedId: state.selectedId === action.id ? null : state.selectedId,
        // If the active listener goes, show the last one left instead.
        activeListenerId: activeGone ? (listeners.at(-1)?.id ?? null) : state.activeListenerId,
      }
    }

    case 'select': {
      const isListener = state.listeners.some((l) => l.id === action.id)
      return { ...state, selectedId: action.id, activeListenerId: isListener ? action.id : state.activeListenerId }
    }

    case 'addListener': {
      const { widthM, lengthM } = state.room
      // Three quarters of the way down the room, stepped 2 m across so they don't overlap.
      const position = clampToRoom({ x: widthM / 2 + state.listeners.length * 2, y: lengthM * 0.75 }, state.room)
      const listener: Listener = {
        id: `listener-${state.nextId}`,
        name: nextListenerName(state.listeners),
        position,
        heightM: DEFAULT_EAR_HEIGHT_M,
      }
      return {
        ...state,
        listeners: [...state.listeners, listener],
        selectedId: listener.id,
        activeListenerId: listener.id,
        nextId: state.nextId + 1,
      }
    }

    case 'loadPlan':
      return action.state

    case 'setAudienceArea': {
      if (action.area === null) return { ...state, audienceArea: null }
      const area = fitArea(action.area, state.room)
      return area ? { ...state, audienceArea: area } : state
    }

    case 'setHeight':
      if (heightProblem(action.heightM) !== null) return state
      return updateItem(state, action.id, (item) => ({ ...item, heightM: action.heightM }))

    case 'setTemperature':
      if (temperatureProblem(action.temperatureC) !== null) return state
      return { ...state, temperatureC: action.temperatureC }

    case 'setOffset':
      if (offsetProblem(action.offsetMs) !== null) return state
      return { ...state, offsetMs: action.offsetMs }

    case 'importModels':
      return { ...state, models: mergeLibrary(state.models, action.models) }

    case 'setModel':
      if (!state.models.some((m) => m.id === action.modelId)) return state
      return updateSpeaker(state, action.id, (s) => ({ ...s, modelId: action.modelId }))

    case 'setPower':
      if (!Number.isFinite(action.powerW) || action.powerW < 0 || action.powerW > MAX_POWER_W) return state
      return updateSpeaker(state, action.id, (s) => ({ ...s, powerW: action.powerW }))

    case 'resizeRoom': {
      if (roomSizeProblem(action.widthM, action.lengthM) !== null) return state
      const room = { widthM: action.widthM, lengthM: action.lengthM }
      // A smaller room pulls anything that is now outside back to the nearest wall.
      const speakers = state.speakers.map((s) => ({ ...s, position: clampToRoom(s.position, room) }))
      const listeners = state.listeners.map((l) => ({ ...l, position: clampToRoom(l.position, room) }))
      const audienceArea = state.audienceArea && (fitArea(state.audienceArea, room) ?? null)
      return { ...state, room, speakers, listeners, audienceArea }
    }
  }
}
