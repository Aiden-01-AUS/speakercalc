import { clampToRoom, type Point } from '../acoustics/geometry'
import { MAX_POWER_W, roomSizeProblem, startingPowerW, type PlacedSpeaker, type PlanState, type SpeakerRole } from './room'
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

function updateSpeaker(state: PlanState, id: string, change: (s: PlacedSpeaker) => PlacedSpeaker): PlanState {
  return { ...state, speakers: state.speakers.map((s) => (s.id === id ? change(s) : s)) }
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
        role,
        modelId: model.id,
        powerW: startingPowerW(model),
      }
      return { ...state, speakers: [...state.speakers, speaker], selectedId: speaker.id, nextId: state.nextId + 1 }
    }

    case 'moveItem':
      return updateSpeaker(state, action.id, (s) => ({ ...s, position: clampToRoom(action.position, state.room) }))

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
      return updateSpeaker(state, action.id, (s) => ({ ...s, name }))
    }

    case 'removeItem':
      return {
        ...state,
        speakers: state.speakers.filter((s) => s.id !== action.id),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
      }

    case 'select':
      return { ...state, selectedId: action.id }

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
      // A smaller room pulls any speaker that is now outside back to the nearest wall.
      const speakers = state.speakers.map((s) => ({ ...s, position: clampToRoom(s.position, room) }))
      return { ...state, room, speakers }
    }
  }
}
