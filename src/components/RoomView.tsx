import { memo, useId, useRef, type Dispatch, type KeyboardEvent, type PointerEvent } from 'react'
import { RotateCw } from 'lucide-react'
import { bearingDeg, rectCentre, rectSize, wrapDeg, type Point } from '../acoustics/geometry'
import type { BestDelays } from '../model/bestDelay'
import type { Coverage } from '../model/coverage'
import { bandIndex, type LevelMap } from '../model/levelMap'
import { levelsAtListener } from '../model/results'
import { modelOf, type Listener, type PlacedSpeaker, type PlanState } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { snapStageCentre, snapToGrid } from '../model/snap'
import type { SoundRing } from '../model/soundRings'
import { MAX_STAGE_CORNERS, rotateStage, STAGE_CLEARANCE_M, STAGE_ID, stageBounds, stageLabelPoint, type Stage } from '../model/stage'
import { warningsFor } from '../model/warnings'
import { m } from './format'

interface Props {
  state: PlanState
  dispatch: Dispatch<PlanAction>
  /** Shade the room by predicted level, if given. */
  map?: LevelMap | null
  /** Quietest and loudest spots in the audience area, marked Q and L. */
  coverage?: Coverage | null
  /** Best delay settings: the seat each is set for is marked, and any echo seat. */
  best?: BestDelays | null
  /** Sound travelling out from each speaker at one moment, drawn as rings. */
  rings?: SoundRing[] | null
  /** Told where the pointer is in the room (metres), or null when it leaves. */
  onPointerAt?: (point: Point | null) => void
  /** Snap dragged speakers and listeners to a grid this many metres apart; null for no snapping. */
  snapStepM?: number | null
}

/** Distance a speaker moves per arrow-key press, in metres (Shift: 1 m). */
const NUDGE_M = 0.1

/** Grid spacings to choose from, in metres. */
const GRID_STEPS_M = [1, 2, 5, 10, 20, 50]

/** The finest grid that draws no more than about 25 lines along the long side. */
export function gridStepM(longestSideM: number): number {
  return GRID_STEPS_M.find((step) => longestSideM / step <= 25) ?? 50
}

/** How far an arrow key moves the selected thing, in metres (a given step, or else Shift: 1 m), or null for other keys. */
function arrowMove(e: KeyboardEvent, stepM: number | null = null): Point | null {
  const step = stepM ?? (e.shiftKey ? 1 : NUDGE_M)
  const moves: Record<string, Point> = {
    ArrowLeft: { x: -step, y: 0 },
    ArrowRight: { x: step, y: 0 },
    ArrowUp: { x: 0, y: step },
    ArrowDown: { x: 0, y: -step },
  }
  return moves[e.key] ?? null
}

/** With snapping on, the stage turns in steps of this many degrees. */
const TURN_SNAP_DEG = 15

/**
 * What is being dragged: a speaker or listener, the whole stage, one stage
 * corner, or the turn handle. A turn keeps one centre for the whole drag
 * and remembers how far it has turned the stage so far, in degrees.
 */
type Drag =
  | { kind: 'item'; id: string; grabOffset: Point }
  | { kind: 'stage'; grabOffset: Point; widthM: number; depthM: number }
  | { kind: 'corner'; index: number }
  | { kind: 'turn'; about: Point; startBearingDeg: number; turnedDeg: number }

/**
 * The room seen from above, drawn to scale.
 *
 * One SVG unit is one metre, so the browser does all the scaling. SVG's y
 * runs down the screen but ours runs up from the front wall, so every y is
 * drawn at (length − y). That keeps y = 0 at the bottom.
 */
export function RoomView({ state, dispatch, map = null, coverage = null, best = null, rings = null, onPointerAt, snapStepM = null }: Props) {
  const { widthM, lengthM } = state.room
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)
  // Each drawing (the screen's and the printed sheet's) needs its own clip id, or one would clip by the other's.
  const clipId = useId()

  // Sizes that scale with the room, so labels stay readable in any room.
  const unit = Math.max(widthM, lengthM) / 40
  const margin = 3.5 * unit
  const step = gridStepM(Math.max(widthM, lengthM))

  const svgY = (yM: number) => lengthM - yM

  /** The room position under the pointer, in metres. */
  function pointerToRoom(e: PointerEvent): Point | null {
    const ctm = svgRef.current?.getScreenCTM()
    if (!ctm) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    return { x: p.x, y: lengthM - p.y }
  }

  function startDrag(e: PointerEvent<SVGGElement>, item: PlacedSpeaker | Listener) {
    const at = pointerToRoom(e)
    if (!at) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind: 'item', id: item.id, grabOffset: { x: item.position.x - at.x, y: item.position.y - at.y } }
    dispatch({ type: 'select', id: item.id })
  }

  /** Drag the whole stage by where it was grabbed; it keeps its size. */
  function startStageDrag(e: PointerEvent<SVGGElement>) {
    const at = pointerToRoom(e)
    if (!at) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const bounds = stageBounds(state.stage)
    const centre = rectCentre(bounds)
    drag.current = { kind: 'stage', grabOffset: { x: centre.x - at.x, y: centre.y - at.y }, ...rectSize(bounds) }
    dispatch({ type: 'select', id: STAGE_ID })
  }

  /** Drag one corner of the stage; the others stay put. */
  function startCornerDrag(e: PointerEvent<SVGElement>, index: number) {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind: 'corner', index }
  }

  /** Turn the stage round its middle by dragging the handle round it. */
  function startTurnDrag(e: PointerEvent<SVGElement>) {
    const at = pointerToRoom(e)
    if (!at) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const about = rectCentre(stageBounds(state.stage))
    drag.current = { kind: 'turn', about, startBearingDeg: bearingDeg(about, at), turnedDeg: 0 }
  }

  /** Arrow keys on the turn handle: right turns clockwise 1° (15° with Shift), left turns back. */
  function onTurnKey(e: KeyboardEvent) {
    const sign = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (sign === 0) return
    e.preventDefault()
    dispatch({ type: 'rotateStage', byDeg: sign * (e.shiftKey ? TURN_SNAP_DEG : 1) })
  }

  /** Add a corner halfway along an edge, and carry straight on dragging it. */
  function startAddCorner(e: PointerEvent<SVGElement>, edgeIndex: number) {
    dispatch({ type: 'addStageCorner', edgeIndex })
    startCornerDrag(e, edgeIndex + 1)
  }

  function moveDrag(e: PointerEvent) {
    const at = pointerToRoom(e)
    if (!at) return
    if (onPointerAt) {
      const inside = at.x >= 0 && at.x <= widthM && at.y >= 0 && at.y <= lengthM
      onPointerAt(inside ? at : null)
    }
    const d = drag.current
    if (!d) return
    if (d.kind === 'item') {
      // Alt places it freely, just for this drag.
      dispatch({ type: 'moveItem', id: d.id, position: snapped({ x: at.x + d.grabOffset.x, y: at.y + d.grabOffset.y }, e.altKey) })
    } else if (d.kind === 'stage') {
      // With snapping on, the front-left corner of the rectangle round the stage lands on the grid (Alt for free).
      const wanted = { x: at.x + d.grabOffset.x, y: at.y + d.grabOffset.y }
      const centre = snapStepM === null || e.altKey ? wanted : snapStageCentre(wanted, d.widthM, d.depthM, snapStepM, state.room)
      dispatch({ type: 'placeStage', centre, widthM: d.widthM, depthM: d.depthM })
    } else if (d.kind === 'corner') {
      dispatch({ type: 'moveStageCorner', index: d.index, point: snapped(at, e.altKey) })
    } else {
      // How far round the pointer has gone since the drag began; 15° steps with snapping on (Alt for free).
      const raw = wrapDeg(bearingDeg(d.about, at) - d.startBearingDeg)
      const target = snapStepM === null || e.altKey ? raw : Math.round(raw / TURN_SNAP_DEG) * TURN_SNAP_DEG
      const byDeg = target - d.turnedDeg
      // A turn that would push a corner through a wall is skipped; the stage waits where it is.
      if (byDeg !== 0 && rotateStage(state.stage, byDeg, state.room, d.about)) {
        dispatch({ type: 'rotateStage', byDeg, about: d.about })
        d.turnedDeg = target
      }
    }
  }

  function endDrag() {
    drag.current = null
  }

  /** Arrow keys move the stage: one grid square at a time with snapping on (landing on the grid), else 0.1 m (1 m with Shift). */
  function onStageKey(e: KeyboardEvent) {
    const move = arrowMove(e, snapStepM)
    if (!move) return
    e.preventDefault()
    const bounds = stageBounds(state.stage)
    const size = rectSize(bounds)
    const centre = rectCentre(bounds)
    const wanted = { x: centre.x + move.x, y: centre.y + move.y }
    const placed = snapStepM === null ? wanted : snapStageCentre(wanted, size.widthM, size.depthM, snapStepM, state.room)
    dispatch({ type: 'placeStage', centre: placed, ...size })
  }

  /** Arrow keys move a stage corner (a grid square at a time with snapping on); Delete removes it. */
  function onCornerKey(e: KeyboardEvent, index: number) {
    const move = arrowMove(e, snapStepM)
    if (move) {
      e.preventDefault()
      const { x, y } = state.stage.points[index]
      dispatch({ type: 'moveStageCorner', index, point: snapped({ x: x + move.x, y: y + move.y }) })
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      dispatch({ type: 'removeStageCorner', index })
    }
  }

  /** A position snapped to the grid, if snapping is on and not turned off for this move. */
  function snapped(position: Point, free = false): Point {
    return snapStepM === null || free ? position : snapToGrid(position, snapStepM, state.room, state.stage)
  }

  function onItemKey(e: KeyboardEvent, item: PlacedSpeaker | Listener) {
    // With snapping on, each press moves one grid square.
    const move = arrowMove(e, snapStepM)
    if (move) {
      e.preventDefault()
      const { x, y } = item.position
      dispatch({ type: 'moveItem', id: item.id, position: snapped({ x: x + move.x, y: y + move.y }) })
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      dispatch({ type: 'removeItem', id: item.id })
    }
  }

  const activeListener = state.listeners.find((l) => l.id === state.activeListenerId) ?? null
  const listenerRows = activeListener ? levelsAtListener(state, activeListener).rows : null
  const gridXs = range(step, widthM, step)
  const gridYs = range(step, lengthM, step)
  const marker = 0.9 * unit
  const font = 0.85 * unit
  const stageBox = stageBounds(state.stage)
  const stageSize = rectSize(stageBox)
  const stageLabel = stageLabelPoint(state.stage)
  const stageCentre = rectCentre(stageBox)
  // The turn handle sits behind the stage, beyond its back edge.
  const turnHandleY = stageBox.y2 + 2.2 * marker
  const stagePath = polygonPath(state.stage, svgY)
  const selectedSpeaker = state.speakers.find((s) => s.id === state.selectedId)
  const selectedModel = selectedSpeaker && modelOf(state.models, selectedSpeaker)

  return (
    <svg
      ref={svgRef}
      className={`room${map ? ' with-map' : ''}`}
      viewBox={`${-margin} ${-margin} ${widthM + 2 * margin} ${lengthM + 2 * margin}`}
      role="group"
      aria-label={`Stadium, ${widthM.toFixed(2)} m wide and ${lengthM.toFixed(2)} m long, stage from ${m(stageBox.x1)} to ${m(stageBox.x2)} across and ${m(stageBox.y1)} to ${m(stageBox.y2)} along`}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => onPointerAt?.(null)}
      onPointerDown={() => dispatch({ type: 'select', id: null })}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={widthM} height={lengthM} />
        </clipPath>
      </defs>
      {/* Floor and grid */}
      <rect className="floor" x={0} y={0} width={widthM} height={lengthM} />
      {map && <LevelMapLayer map={map} widthM={widthM} lengthM={lengthM} />}
      {gridXs.map((x) => (
        <line key={`gx${x}`} className="grid" x1={x} y1={0} x2={x} y2={lengthM} />
      ))}
      {gridYs.map((y) => (
        <line key={`gy${y}`} className="grid" x1={0} y1={svgY(y)} x2={widthM} y2={svgY(y)} />
      ))}
      <rect className="walls" x={0} y={0} width={widthM} height={lengthM} />

      {/* Stage: any shape on the floor plan. Drag to move; when selected, drag a corner to reshape it. */}
      <g
        className={`stage-item${state.selectedId === STAGE_ID ? ' selected' : ''}`}
        tabIndex={0}
        role="button"
        aria-label={`Stage, ${state.stage.points.length} corners, ${m(stageSize.widthM)} across by ${m(stageSize.depthM)} along. Drag or use the arrow keys to move it.`}
        aria-pressed={state.selectedId === STAGE_ID}
        onPointerDown={startStageDrag}
        onFocus={() => dispatch({ type: 'select', id: STAGE_ID })}
        onKeyDown={onStageKey}
      >
        <path className="stage" d={stagePath} />
        <text
          className="label stage-label"
          x={stageLabel.x}
          y={svgY(stageLabel.y)}
          fontSize={font}
          dominantBaseline="middle"
          textAnchor="middle"
        >
          Stage
        </text>
      </g>

      {/* Sizes along the edges */}
      <text className="label" x={widthM / 2} y={-1.2 * unit} fontSize={font} textAnchor="middle">
        {m(widthM)} wide
      </text>
      <text
        className="label"
        x={-1.2 * unit}
        y={lengthM / 2}
        fontSize={font}
        textAnchor="middle"
        transform={`rotate(-90 ${-1.2 * unit} ${lengthM / 2})`}
      >
        {m(lengthM)} long
      </text>
      <text className="label faint" x={widthM} y={lengthM + 1.3 * unit} fontSize={font * 0.8} textAnchor="end">
        Grid: {step} m
      </text>
      <text className="label faint" x={-0.3 * unit} y={lengthM + 0.3 * unit} fontSize={font * 0.7} textAnchor="end" dominantBaseline="hanging">
        (0, 0)
      </text>

      {/* Where seats start: a band 3 m wide all round the stage (shown with the audience area).
          The stage outline drawn with a pen 6 m wide reaches exactly 3 m out, rounded at the corners. */}
      {state.audienceArea && (
        <path className="stage-clearance" aria-hidden="true" d={stagePath} strokeWidth={2 * STAGE_CLEARANCE_M} clipPath={`url(#${clipId})`} />
      )}

      {/* Audience area: dashed outline */}
      {state.audienceArea && (
        <g className="audience" aria-hidden="true">
          <rect
            x={state.audienceArea.x1}
            y={svgY(state.audienceArea.y2)}
            width={state.audienceArea.x2 - state.audienceArea.x1}
            height={state.audienceArea.y2 - state.audienceArea.y1}
          />
          <text className="label faint" x={state.audienceArea.x1 + 0.4 * unit} y={svgY(state.audienceArea.y1) - 0.4 * unit} fontSize={font * 0.8}>
            Audience area
          </text>
        </g>
      )}
      {coverage &&
        (['quietest', 'loudest'] as const).map((which) => {
          const { point, levelDb } = coverage[which]
          const cx = point.x
          const cy = svgY(point.y)
          const r = marker * 0.6
          // Label beside the marker, kept off the walls. L goes to the left, away from the speaker's own labels.
          const toLeft = which === 'loudest' ? cx > widthM * 0.25 : cx > widthM * 0.75
          const ty = point.y > lengthM - 1.5 * unit ? cy + r * 1.8 : point.y < 1.5 * unit ? cy - r * 1.8 : cy
          return (
            <g key={which} className={`spot ${which}`} role="img" aria-label={`${which === 'quietest' ? 'Quietest' : 'Loudest'} spot, ${levelDb.toFixed(1)} dB`}>
              <polygon points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`} />
              <text
                className="label"
                x={toLeft ? cx - r * 1.4 : cx + r * 1.4}
                y={ty}
                fontSize={font * 0.85}
                dominantBaseline="middle"
                textAnchor={toLeft ? 'end' : 'start'}
              >
                {which === 'quietest' ? 'Q' : 'L'} {levelDb.toFixed(1)} dB
              </text>
            </g>
          )
        })}

      {/* Where each best delay is set for (+), and seats at risk of an echo (!) */}
      {best?.delays.flatMap((d) => {
        const marks = []
        if (d.setFor) marks.push({ key: 'set', point: d.setFor.seat, text: `${d.delaySpeaker.name} set here`, echo: false })
        if (d.echoRisk && d.latest) marks.push({ key: 'echo', point: d.latest.seat, text: `Echo risk (${d.latest.laterByMs.toFixed(1)} ms)`, echo: true })
        return marks.map((mk) => {
          const cx = mk.point.x
          const cy = svgY(mk.point.y)
          const r = marker * 0.45
          const toLeft = cx > widthM * 0.6
          const ty = mk.point.y > lengthM - 1.5 * unit ? cy + r * 2.4 : cy
          return (
            <g key={`${d.delaySpeaker.id}-${mk.key}`} className={`delay-mark${mk.echo ? ' echo' : ''}`} role="img" aria-label={mk.text}>
              {mk.echo ? (
                <circle cx={cx} cy={cy} r={r} />
              ) : (
                <path d={`M ${cx - r} ${cy} L ${cx + r} ${cy} M ${cx} ${cy - r} L ${cx} ${cy + r}`} />
              )}
              <text className="label" x={toLeft ? cx - r * 1.6 : cx + r * 1.6} y={ty} fontSize={font * 0.75} dominantBaseline="middle" textAnchor={toLeft ? 'end' : 'start'}>
                {mk.text}
              </text>
            </g>
          )
        })
      })}

      {/* Lines from the listener being shown to each speaker, with the 3D distance (the same one the Results panel uses) */}
      {listenerRows &&
        activeListener &&
        state.speakers.map((s, i) => {
          const a = { x: s.position.x, y: svgY(s.position.y) }
          const b = { x: activeListener.position.x, y: svgY(activeListener.position.y) }
          const metres = listenerRows[i].distanceM
          return (
            <g key={`line-${s.id}`} className="sightline" aria-hidden="true">
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <text className="label faint" x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 0.3 * unit} fontSize={font * 0.75} textAnchor="middle">
                {m(metres)}
              </text>
            </g>
          )
        })}

      {/* A hint in the middle of an empty room */}
      {state.speakers.length === 0 && state.listeners.length === 0 && (
        <text className="label faint" x={widthM / 2} y={lengthM / 2} fontSize={font} textAnchor="middle">
          Press “Add main” to start
        </text>
      )}

      {/* The selected speaker's horizontal coverage: the area within its coverage angle */}
      {selectedSpeaker && selectedModel && selectedModel.coverageHorizontalDeg < 360 && (
        <path
          className="coverage-wedge"
          aria-hidden="true"
          clipPath={`url(#${clipId})`}
          d={wedgePath(
            { x: selectedSpeaker.position.x, y: svgY(selectedSpeaker.position.y) },
            selectedSpeaker.aimDeg,
            selectedModel.coverageHorizontalDeg,
            Math.max(widthM, lengthM) * 0.25,
          )}
        />
      )}

      {/* Sound travelling out: where each speaker's sound has reached ear height */}
      {rings && (
        <g className="sound-rings" aria-hidden="true" clipPath={`url(#${clipId})`}>
          {rings.map((ring) =>
            ring.radiusM === null ? null : (
              <circle
                key={`${ring.speaker.id}-${ring.pulse}`}
                className={ring.speaker.role}
                cx={ring.speaker.position.x}
                cy={svgY(ring.speaker.position.y)}
                r={ring.radiusM}
                strokeOpacity={Math.max(0.3, 1 - ring.radiusM / Math.hypot(widthM, lengthM))}
              />
            ),
          )}
        </g>
      )}

      {/* Speakers */}
      {state.speakers.map((s) => {
        const cx = s.position.x
        const cy = svgY(s.position.y)
        const selected = s.id === state.selectedId
        const model = modelOf(state.models, s)
        const overLimit = warningsFor(state.models, s).length > 0
        const label = labelPlaces(s, state.room, cx, cy, marker, font)
        const tip = towards(s.aimDeg, marker * 2)
        return (
          <g
            key={s.id}
            className={`speaker ${s.role}${selected ? ' selected' : ''}${overLimit ? ' over-limit' : ''}`}
            tabIndex={0}
            role="button"
            aria-label={`${s.name}, ${s.role} speaker${overLimit ? ', pushed past its limits' : ''}, ${m(s.position.x)} across, ${m(s.position.y)} along. Arrow keys move it, Delete removes it.`}
            aria-pressed={selected}
            onPointerDown={(e) => startDrag(e, s)}
            onFocus={() => dispatch({ type: 'select', id: s.id })}
            onKeyDown={(e) => onItemKey(e, s)}
          >
            {selected && (
              <rect className="selection" x={cx - marker * 1.1} y={cy - marker * 1.1} width={marker * 2.2} height={marker * 2.2} />
            )}
            {/* Which way it points: a short line from its centre */}
            <line
              className="aim"
              x1={cx}
              y1={cy}
              x2={cx + tip.x}
              y2={cy + tip.y}
            />
            {s.role === 'main' ? (
              <rect className="mark" x={cx - marker / 2} y={cy - marker / 2} width={marker} height={marker} />
            ) : (
              <polygon
                className="mark"
                points={`${cx},${cy - marker * 0.65} ${cx + marker * 0.6},${cy + marker * 0.45} ${cx - marker * 0.6},${cy + marker * 0.45}`}
              />
            )}
            <text className="label name" x={label.x} y={label.nameY} fontSize={font} textAnchor={label.anchor}>
              {s.name}
            </text>
            <text className="label faint" x={label.x} y={label.modelY} fontSize={font * 0.75} textAnchor={label.anchor}>
              {model?.model ?? '?'}, {Math.round(s.powerW)} W
            </text>
            {overLimit && (
              <g className="badge" aria-hidden="true">
                <circle cx={cx + marker * 0.85} cy={cy - marker * 0.7} r={marker * 0.42} />
                <text x={cx + marker * 0.85} y={cy - marker * 0.7} fontSize={marker * 0.6} textAnchor="middle" dominantBaseline="central">
                  !
                </text>
              </g>
            )}
          </g>
        )
      })}

      {/* Handles on the selected stage, above everything so they can always be grabbed:
          a square on each corner, and a + halfway along each edge to add a corner there. */}
      {state.selectedId === STAGE_ID && (
        <g className="stage-handles">
          {state.stage.points.length < MAX_STAGE_CORNERS &&
            state.stage.points.map((p, i) => {
              const next = state.stage.points[(i + 1) % state.stage.points.length]
              const mid = { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 }
              const r = marker * 0.32
              return (
                <g
                  key={`add-${i}`}
                  className="stage-add"
                  tabIndex={0}
                  role="button"
                  aria-label={`Add a stage corner between corners ${i + 1} and ${((i + 1) % state.stage.points.length) + 1}`}
                  onPointerDown={(e) => startAddCorner(e, i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      dispatch({ type: 'addStageCorner', edgeIndex: i })
                    }
                  }}
                >
                  <circle cx={mid.x} cy={svgY(mid.y)} r={r} />
                  <path d={`M ${mid.x - r * 0.55} ${svgY(mid.y)} H ${mid.x + r * 0.55} M ${mid.x} ${svgY(mid.y) - r * 0.55} V ${svgY(mid.y) + r * 0.55}`} />
                </g>
              )
            })}
          <g
            className="stage-turn"
            tabIndex={0}
            role="button"
            aria-label="Turn the stage round its middle. Drag round, or use the left and right arrow keys (1°, 15° with Shift)."
            onPointerDown={startTurnDrag}
            onKeyDown={onTurnKey}
          >
            <line x1={stageCentre.x} y1={svgY(stageBox.y2)} x2={stageCentre.x} y2={svgY(turnHandleY)} />
            <circle cx={stageCentre.x} cy={svgY(turnHandleY)} r={marker * 0.55} />
            <RotateCw x={stageCentre.x - marker * 0.35} y={svgY(turnHandleY) - marker * 0.35} width={marker * 0.7} height={marker * 0.7} strokeWidth={2.5} />
          </g>
          {state.stage.points.map((p, i) => (
            <rect
              key={`corner-${i}`}
              className="stage-handle"
              tabIndex={0}
              role="button"
              aria-label={`Stage corner ${i + 1} of ${state.stage.points.length}, ${m(p.x)} across, ${m(p.y)} along. Drag or use the arrow keys to move it; Delete removes it.`}
              x={p.x - (marker * 0.7) / 2}
              y={svgY(p.y) - (marker * 0.7) / 2}
              width={marker * 0.7}
              height={marker * 0.7}
              onPointerDown={(e) => startCornerDrag(e, i)}
              onKeyDown={(e) => onCornerKey(e, i)}
            />
          ))}
        </g>
      )}

      {/* Listeners */}
      {state.listeners.map((l) => {
        const cx = l.position.x
        const cy = svgY(l.position.y)
        const selected = l.id === state.selectedId
        const shown = l.id === state.activeListenerId
        return (
          <g
            key={l.id}
            className={`listener${selected ? ' selected' : ''}${shown ? ' shown' : ''}`}
            tabIndex={0}
            role="button"
            aria-label={`${l.name}, listener, ${m(l.position.x)} across, ${m(l.position.y)} along. Arrow keys move it, Delete removes it.`}
            aria-pressed={selected}
            onPointerDown={(e) => startDrag(e, l)}
            onFocus={() => dispatch({ type: 'select', id: l.id })}
            onKeyDown={(e) => onItemKey(e, l)}
          >
            {selected && <circle className="selection" cx={cx} cy={cy} r={marker * 1.1} />}
            <circle className="mark" cx={cx} cy={cy} r={marker / 2} />
            <text className="label name" x={cx} y={cy - marker * 1.3} fontSize={font} textAnchor="middle">
              {l.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/**
 * The loudness map's coloured squares. Kept apart (and memoised) so the
 * thousands of squares aren't redrawn while only other things change,
 * e.g. on every frame of the sound animation.
 */
const LevelMapLayer = memo(function LevelMapLayer({ map, widthM, lengthM }: { map: LevelMap; widthM: number; lengthM: number }) {
  const { topDb } = map
  if (topDb === null) return null
  return (
    <g className="level-map" aria-hidden="true" shapeRendering="crispEdges">
      {map.levelsDb.map((level, i) => {
        if (level === null) return null
        const x = (i % map.cols) * map.stepM
        const y = Math.floor(i / map.cols) * map.stepM
        // Squares on the far walls are cut short so the map never spills outside the room.
        const w = Math.min(map.stepM, widthM - x)
        const h = Math.min(map.stepM, lengthM - y)
        return <rect key={i} className={`band-${bandIndex(level, topDb)}`} x={x} y={lengthM - (y + h)} width={w} height={h} />
      })}
    </g>
  )
})

/**
 * Where a speaker's name and model labels go, in SVG units: beside its aim
 * line, never on it. Pointing mostly up or down the plan: labels to the
 * side (the left near the right wall). Pointing mostly sideways: labels
 * above (below near the top wall).
 */
function labelPlaces(speaker: PlacedSpeaker, room: { widthM: number; lengthM: number }, cx: number, cy: number, marker: number, font: number) {
  const aimRad = (speaker.aimDeg * Math.PI) / 180
  if (Math.abs(Math.sin(aimRad)) < Math.SQRT1_2) {
    const side = speaker.position.x > room.widthM * 0.85 ? -1 : 1
    return { x: cx + side * marker * 1.1, anchor: side > 0 ? ('start' as const) : ('end' as const), nameY: cy - font * 0.1, modelY: cy + font * 0.85 }
  }
  const below = speaker.position.y > room.lengthM - 4 * marker
  return below
    ? { x: cx, anchor: 'middle' as const, nameY: cy + marker * 1.6 + font * 0.2, modelY: cy + marker * 1.6 + font * 1.05 }
    : { x: cx, anchor: 'middle' as const, nameY: cy - marker * 1.3 - font * 0.85, modelY: cy - marker * 1.3 }
}

/** A step of `length` in the direction `aimDeg` (0° up the plan, 90° to the right), in SVG units (y down the screen). */
function towards(aimDeg: number, length: number): Point {
  const rad = (aimDeg * Math.PI) / 180
  return { x: Math.sin(rad) * length, y: -Math.cos(rad) * length }
}

/** The SVG path of a speaker's coverage wedge: from its centre (SVG units) out to radius r across its coverage angle. */
function wedgePath(centre: Point, aimDeg: number, coverageDeg: number, r: number): string {
  const a = towards(aimDeg - coverageDeg / 2, r)
  const b = towards(aimDeg + coverageDeg / 2, r)
  const large = coverageDeg > 180 ? 1 : 0
  return `M ${centre.x} ${centre.y} L ${centre.x + a.x} ${centre.y + a.y} A ${r} ${r} 0 ${large} 1 ${centre.x + b.x} ${centre.y + b.y} Z`
}

/** The stage outline as an SVG path, in SVG units (y flipped by svgY). */
function polygonPath(stage: Stage, svgY: (yM: number) => number): string {
  return `${stage.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${svgY(p.y)}`).join(' ')} Z`
}

function range(start: number, endExclusive: number, step: number): number[] {
  const out: number[] = []
  for (let v = start; v < endExclusive - 1e-9; v += step) out.push(v)
  return out
}
