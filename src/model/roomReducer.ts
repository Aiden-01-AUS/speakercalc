import { bearingDeg, clampToRoom, rectCentre, rotatePoint, wrapDeg, type Point } from '../acoustics/geometry'
import {
  DEFAULT_EAR_HEIGHT_M,
  fitRect,
  type AudienceArea,
  DEFAULT_SPEAKER_HEIGHT_M,
  heightProblem,
  MAX_POWER_W,
  offsetProblem,
  roomSizeProblem,
  startingPowerW,
  temperatureProblem,
  tiltProblem,
  type Listener,
  type PlacedSpeaker,
  type PlanState,
  type SpeakerRole,
} from './room'
import { mergeLibrary, type SpeakerModel } from './speakerLibrary'
import {
  addCorner,
  defaultStage,
  fitStage,
  followStage,
  isOnStage,
  MAX_STAGE_CORNERS,
  moveCorner,
  placeStage,
  removeCorner,
  rotateStage,
  shapePoints,
  stageBounds,
  stageSides,
  type Stage,
  type StageShape,
} from './stage'

/**
 * Every change to the room plan, as a pure function: old state and an
 * action in, new state out. No React here, so it can be tested directly.
 */

export type PlanAction =
  | { type: 'addSpeaker'; role: SpeakerRole }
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
  | { type: 'setStage'; stage: Stage }
  | { type: 'placeStage'; centre: Point; widthM: number; depthM: number }
  | { type: 'setStageShape'; shape: StageShape }
  | { type: 'moveStageCorner'; index: number; point: Point }
  | { type: 'addStageCorner'; edgeIndex: number }
  | { type: 'removeStageCorner'; index: number }
  /** Turn the stage clockwise (seen from above) by this many degrees, round `about` or the middle of the rectangle round it. */
  | { type: 'rotateStage'; byDeg: number; about?: Point }
  | { type: 'setAim'; id: string; aimDeg: number }
  | { type: 'setTilt'; id: string; tiltDeg: number }

/** Gap between speakers or listeners added one after another, in metres, so they don't overlap. */
const STEP_APART_M = 2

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
  const { x1, x2, y2 } = stageBounds(state.stage)
  const centre = rectCentre(stageBounds(state.stage))
  if (role === 'main') {
    // On the stage edge at its front (nearest y = 0), back, left and right.
    const sides = stageSides(state.stage)
    const byOrder = [sides.front, sides.back, sides.left, sides.right]
    if (mainsSoFar < byOrder.length) return byOrder[mainsSoFar]
    // Any more go beside the front one, 2 m further out each time, left then right of the middle.
    const extra = mainsSoFar - byOrder.length
    const sideM = (Math.floor(extra / 2) + 1) * STEP_APART_M * (extra % 2 === 0 ? -1 : 1)
    return { x: Math.min(Math.max(centre.x + sideM, x1), x2), y: sides.front.y }
  }
  // Delays start halfway between the back of the stage and the back wall, stepped apart.
  const delaysSoFar = state.speakers.length - mainsSoFar
  return clampToRoom({ x: centre.x, y: (y2 + state.room.lengthM) / 2 + delaysSoFar * STEP_APART_M }, state.room)
}

/**
 * Which way a new speaker points, in degrees: away from the middle of the
 * stage, so mains face out into the audience and delays face away from
 * the stage. Straight along +y (0°) if it is in the very middle.
 */
function startingAimDeg(stage: Stage, position: Point): number {
  const centre = rectCentre(stageBounds(stage))
  return centre.x === position.x && centre.y === position.y ? 0 : bearingDeg(centre, position)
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

/** The plan with a new stage. Speakers on the old stage move with it, keeping their place on it. */
function withStage(state: PlanState, stage: PlanState['stage']): PlanState {
  const old = state.stage
  const speakers = state.speakers.map((s) => (isOnStage(old, s.position) ? { ...s, position: followStage(old, stage, s.position) } : s))
  return { ...state, stage, speakers }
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
      const { role } = action
      const mainsSoFar = state.speakers.filter((s) => s.role === 'main').length
      const model = startingModel(state.models, role)
      if (!model) return state
      const position = startPosition(state, role, mainsSoFar)
      const speaker: PlacedSpeaker = {
        id: `speaker-${state.nextId}`,
        name: nextName(state.speakers, role),
        position,
        heightM: DEFAULT_SPEAKER_HEIGHT_M,
        aimDeg: startingAimDeg(state.stage, position),
        tiltDeg: 0,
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
      // Three quarters of the way from the back of the stage to the back wall, stepped across.
      const bounds = stageBounds(state.stage)
      const { y2 } = bounds
      const position = clampToRoom(
        { x: rectCentre(bounds).x + state.listeners.length * STEP_APART_M, y: y2 + 0.75 * (state.room.lengthM - y2) },
        state.room,
      )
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
      const area = fitRect(action.area, state.room)
      return area ? { ...state, audienceArea: area } : state
    }

    case 'placeStage': {
      const { centre, widthM, depthM } = action
      if (![centre.x, centre.y, widthM, depthM].every(Number.isFinite)) return state
      return withStage(state, placeStage(state.room, centre, widthM, depthM, state.stage))
    }

    case 'setStage': {
      const stage = fitStage(action.stage, state.room)
      return stage ? withStage(state, stage) : state
    }

    case 'setStageShape': {
      // The new shape fills the same rectangle as the old one.
      const bounds = stageBounds(state.stage)
      return withStage(state, { points: shapePoints(action.shape, bounds) })
    }

    case 'moveStageCorner': {
      if (!Number.isFinite(action.point.x) || !Number.isFinite(action.point.y)) return state
      const stage = moveCorner(state.stage, action.index, action.point, state.room)
      return stage ? withStage(state, stage) : state
    }

    case 'addStageCorner':
      if (action.edgeIndex < 0 || action.edgeIndex >= state.stage.points.length || state.stage.points.length >= MAX_STAGE_CORNERS) return state
      return withStage(state, addCorner(state.stage, action.edgeIndex))

    case 'rotateStage': {
      // Speakers on the stage turn with it, position and aim, so they keep facing the same way from the stage.
      const about = action.about ?? rectCentre(stageBounds(state.stage))
      const stage = rotateStage(state.stage, action.byDeg, state.room, about)
      if (!stage) return state
      const speakers = state.speakers.map((s) =>
        isOnStage(state.stage, s.position)
          ? { ...s, position: clampToRoom(rotatePoint(s.position, about, action.byDeg), state.room), aimDeg: wrapDeg(s.aimDeg + action.byDeg) }
          : s,
      )
      return { ...state, stage, speakers }
    }

    case 'removeStageCorner': {
      const stage = removeCorner(state.stage, action.index)
      return stage ? withStage(state, stage) : state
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

    case 'setAim':
      if (!Number.isFinite(action.aimDeg)) return state
      return updateSpeaker(state, action.id, (s) => ({ ...s, aimDeg: wrapDeg(action.aimDeg) }))

    case 'setTilt':
      if (tiltProblem(action.tiltDeg) !== null) return state
      return updateSpeaker(state, action.id, (s) => ({ ...s, tiltDeg: action.tiltDeg }))

    case 'setModel':
      if (!state.models.some((m) => m.id === action.modelId)) return state
      return updateSpeaker(state, action.id, (s) => ({ ...s, modelId: action.modelId }))

    case 'setPower':
      if (!Number.isFinite(action.powerW) || action.powerW < 0 || action.powerW > MAX_POWER_W) return state
      return updateSpeaker(state, action.id, (s) => ({ ...s, powerW: action.powerW }))

    case 'resizeRoom': {
      if (roomSizeProblem(action.widthM, action.lengthM) !== null) return state
      const room = { widthM: action.widthM, lengthM: action.lengthM }
      // A stage squeezed to a sliver by the new walls starts again in the middle.
      const stage = fitStage(state.stage, room) ?? defaultStage(room)
      // Speakers on the stage follow it first, from where they were, so one on an edge against a wall stays on that edge.
      const followed = withStage(state, stage)
      // Then a smaller room pulls anything that is now outside back to the nearest wall.
      const speakers = followed.speakers.map((s) => ({ ...s, position: clampToRoom(s.position, room) }))
      const listeners = state.listeners.map((l) => ({ ...l, position: clampToRoom(l.position, room) }))
      const audienceArea = state.audienceArea && fitRect(state.audienceArea, room)
      return { ...followed, room, speakers, listeners, audienceArea }
    }
  }
}
