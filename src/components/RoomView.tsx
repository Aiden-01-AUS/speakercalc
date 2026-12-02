import { useRef, type Dispatch, type KeyboardEvent, type PointerEvent } from 'react'
import type { Point } from '../acoustics/geometry'
import { STAGE_CLEARANCE_M, STAGE_ID, type Listener, type PlacedSpeaker, type PlanState } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { speakerWarnings } from '../model/warnings'
import { bandIndex, type LevelMap } from '../model/levelMap'
import type { Coverage } from '../model/coverage'
import type { BestDelays } from '../model/bestDelay'

interface Props {
  state: PlanState
  dispatch: Dispatch<PlanAction>
  /** Shade the room by predicted level, if given. */
  map?: LevelMap | null
  /** Quietest and loudest spots in the audience area, marked Q and L. */
  coverage?: Coverage | null
  /** Best delay settings: the seat each is set for is marked, and any echo seat. */
  best?: BestDelays | null
  /** Told where the pointer is in the room (metres), or null when it leaves. */
  onPointerAt?: (point: Point | null) => void
}

/** What is being dragged: a speaker or listener, the whole stage, or one stage corner. */
type Drag =
  | { kind: 'item'; id: string; grabOffset: Point }
  | { kind: 'stage'; grabOffset: Point; widthM: number; depthM: number }
  | { kind: 'corner'; fixed: Point }

/** Grid spacings to choose from, in metres. */
const GRID_STEPS_M = [1, 2, 5, 10, 20, 50]

/** The finest grid that draws no more than about 25 lines along the long side. */
export function gridStepM(longestSideM: number): number {
  return GRID_STEPS_M.find((step) => longestSideM / step <= 25) ?? 50
}

/** Distance a speaker moves per arrow-key press, in metres (Shift: 1 m). */
const NUDGE_M = 0.1

/**
 * The room seen from above, drawn to scale.
 *
 * One SVG unit is one metre, so the browser does all the scaling. SVG's y
 * runs down the screen but ours runs up from the front wall, so every y is
 * drawn at (length − y). That keeps y = 0 at the bottom.
 */
export function RoomView({ state, dispatch, map = null, coverage = null, best = null, onPointerAt }: Props) {
  const { widthM, lengthM } = state.room
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)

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
    const { x1, y1, x2, y2 } = state.stage
    drag.current = { kind: 'stage', grabOffset: { x: (x1 + x2) / 2 - at.x, y: (y1 + y2) / 2 - at.y }, widthM: x2 - x1, depthM: y2 - y1 }
    dispatch({ type: 'select', id: STAGE_ID })
  }

  /** Drag one corner of the stage; the opposite corner stays put. */
  function startCornerDrag(e: PointerEvent<SVGRectElement>, fixed: Point) {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind: 'corner', fixed }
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
      dispatch({ type: 'moveItem', id: d.id, position: { x: at.x + d.grabOffset.x, y: at.y + d.grabOffset.y } })
    } else if (d.kind === 'stage') {
      dispatch({ type: 'placeStage', centre: { x: at.x + d.grabOffset.x, y: at.y + d.grabOffset.y }, widthM: d.widthM, depthM: d.depthM })
    } else {
      dispatch({ type: 'setStage', stage: { x1: d.fixed.x, y1: d.fixed.y, x2: at.x, y2: at.y } })
    }
  }

  function endDrag() {
    drag.current = null
  }

  function onStageKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 1 : NUDGE_M
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: step },
      ArrowDown: { x: 0, y: -step },
    }
    const move = moves[e.key]
    if (!move) return
    e.preventDefault()
    const { x1, y1, x2, y2 } = state.stage
    dispatch({ type: 'placeStage', centre: { x: (x1 + x2) / 2 + move.x, y: (y1 + y2) / 2 + move.y }, widthM: x2 - x1, depthM: y2 - y1 })
  }

  function onItemKey(e: KeyboardEvent, item: PlacedSpeaker | Listener) {
    const step = e.shiftKey ? 1 : NUDGE_M
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: step },
      ArrowDown: { x: 0, y: -step },
    }
    const move = moves[e.key]
    if (move) {
      e.preventDefault()
      const { x, y } = item.position
      dispatch({ type: 'moveItem', id: item.id, position: { x: x + move.x, y: y + move.y } })
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      dispatch({ type: 'removeItem', id: item.id })
    }
  }

  const activeListener = state.listeners.find((l) => l.id === state.activeListenerId) ?? null
  const gridXs = range(step, widthM, step)
  const gridYs = range(step, lengthM, step)
  const marker = 0.9 * unit
  const font = 0.85 * unit

  return (
    <svg
      ref={svgRef}
      className={`room${map ? ' with-map' : ''}`}
      viewBox={`${-margin} ${-margin} ${widthM + 2 * margin} ${lengthM + 2 * margin}`}
      role="group"
      aria-label={`Stadium, ${widthM.toFixed(2)} m wide and ${lengthM.toFixed(2)} m long, stage from ${formatM(state.stage.x1)} to ${formatM(state.stage.x2)} across and ${formatM(state.stage.y1)} to ${formatM(state.stage.y2)} along`}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => onPointerAt?.(null)}
      onPointerDown={() => dispatch({ type: 'select', id: null })}
    >
      <defs>
        <clipPath id="room-clip">
          <rect x={0} y={0} width={widthM} height={lengthM} />
        </clipPath>
      </defs>
      {/* Floor and grid */}
      <rect className="floor" x={0} y={0} width={widthM} height={lengthM} />
      {map && map.topDb !== null && (
        <g className="level-map" aria-hidden="true" shapeRendering="crispEdges">
          {map.levelsDb.map((level, i) => {
            if (level === null) return null
            const col = i % map.cols
            const row = Math.floor(i / map.cols)
            const x = col * map.stepM
            const y = row * map.stepM
            // Squares on the far walls are cut short so the map never spills outside the room.
            const w = Math.min(map.stepM, widthM - x)
            const h = Math.min(map.stepM, lengthM - y)
            return <rect key={i} className={`band-${bandIndex(level, map.topDb as number)}`} x={x} y={svgY(y + h)} width={w} height={h} />
          })}
        </g>
      )}
      {gridXs.map((x) => (
        <line key={`gx${x}`} className="grid" x1={x} y1={0} x2={x} y2={lengthM} />
      ))}
      {gridYs.map((y) => (
        <line key={`gy${y}`} className="grid" x1={0} y1={svgY(y)} x2={widthM} y2={svgY(y)} />
      ))}
      <rect className="walls" x={0} y={0} width={widthM} height={lengthM} />

      {/* Stage: a block on the floor plan. Drag to move; when selected, drag a corner to resize. */}
      <g
        className={`stage-item${state.selectedId === STAGE_ID ? ' selected' : ''}`}
        tabIndex={0}
        role="button"
        aria-label={`Stage, ${formatM(state.stage.x2 - state.stage.x1)} across by ${formatM(state.stage.y2 - state.stage.y1)} along. Drag or use the arrow keys to move it.`}
        aria-pressed={state.selectedId === STAGE_ID}
        onPointerDown={startStageDrag}
        onFocus={() => dispatch({ type: 'select', id: STAGE_ID })}
        onKeyDown={onStageKey}
      >
        <rect
          className="stage"
          x={state.stage.x1}
          y={svgY(state.stage.y2)}
          width={state.stage.x2 - state.stage.x1}
          height={state.stage.y2 - state.stage.y1}
        />
        <text
          className="label stage-label"
          x={(state.stage.x1 + state.stage.x2) / 2}
          y={svgY((state.stage.y1 + state.stage.y2) / 2)}
          fontSize={font}
          dominantBaseline="middle"
          textAnchor="middle"
        >
          Stage
        </text>
      </g>

      {/* Sizes along the edges */}
      <text className="label" x={widthM / 2} y={-1.2 * unit} fontSize={font} textAnchor="middle">
        {formatM(widthM)} wide
      </text>
      <text
        className="label"
        x={-1.2 * unit}
        y={lengthM / 2}
        fontSize={font}
        textAnchor="middle"
        transform={`rotate(-90 ${-1.2 * unit} ${lengthM / 2})`}
      >
        {formatM(lengthM)} long
      </text>
      <text className="label faint" x={widthM} y={lengthM + 1.3 * unit} fontSize={font * 0.8} textAnchor="end">
        Grid: {step} m
      </text>
      <text className="label faint" x={-0.3 * unit} y={lengthM + 0.3 * unit} fontSize={font * 0.7} textAnchor="end" dominantBaseline="hanging">
        (0, 0)
      </text>

      {/* Where seats start: 3 m out from the stage (shown with the audience area) */}
      {state.audienceArea && (
        <rect
          className="stage-clearance"
          aria-hidden="true"
          x={state.stage.x1 - STAGE_CLEARANCE_M}
          y={svgY(state.stage.y2 + STAGE_CLEARANCE_M)}
          width={state.stage.x2 - state.stage.x1 + 2 * STAGE_CLEARANCE_M}
          height={state.stage.y2 - state.stage.y1 + 2 * STAGE_CLEARANCE_M}
          rx={STAGE_CLEARANCE_M}
          clipPath="url(#room-clip)"
        />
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

      {/* Lines from the listener being shown to each speaker, with the distance */}
      {activeListener &&
        state.speakers.map((s) => {
          const a = { x: s.position.x, y: svgY(s.position.y) }
          const b = { x: activeListener.position.x, y: svgY(activeListener.position.y) }
          const metres = Math.hypot(b.x - a.x, b.y - a.y)
          return (
            <g key={`line-${s.id}`} className="sightline" aria-hidden="true">
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <text className="label faint" x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 0.3 * unit} fontSize={font * 0.75} textAnchor="middle">
                {formatM(metres)}
              </text>
            </g>
          )
        })}

      {/* A hint in the middle of an empty room */}
      {state.speakers.length === 0 && state.listeners.length === 0 && (
        <text className="label faint" x={widthM / 2} y={lengthM / 2} fontSize={font} textAnchor="middle">
          Press “Add speaker” to start
        </text>
      )}

      {/* The selected speaker's horizontal coverage: the area within its coverage angle */}
      {(() => {
        const s = state.speakers.find((sp) => sp.id === state.selectedId)
        const model = s && state.models.find((m) => m.id === s.modelId)
        if (!s || !model || model.coverageHorizontalDeg >= 360) return null
        const r = Math.max(widthM, lengthM) * 0.25
        const at = (deg: number) => ({
          x: s.position.x + Math.sin((deg * Math.PI) / 180) * r,
          y: svgY(s.position.y) - Math.cos((deg * Math.PI) / 180) * r,
        })
        const half = model.coverageHorizontalDeg / 2
        const a = at(s.aimDeg - half)
        const b = at(s.aimDeg + half)
        const large = model.coverageHorizontalDeg > 180 ? 1 : 0
        return (
          <path
            className="coverage-wedge"
            aria-hidden="true"
            clipPath="url(#room-clip)"
            d={`M ${s.position.x} ${svgY(s.position.y)} L ${a.x} ${a.y} A ${r} ${r} 0 ${large} 1 ${b.x} ${b.y} Z`}
          />
        )
      })()}

      {/* Speakers */}
      {state.speakers.map((s) => {
        const cx = s.position.x
        const cy = svgY(s.position.y)
        const selected = s.id === state.selectedId
        const model = state.models.find((m) => m.id === s.modelId)
        const overLimit = model ? speakerWarnings(model, s.powerW).length > 0 : false
        return (
          <g
            key={s.id}
            className={`speaker ${s.role}${selected ? ' selected' : ''}${overLimit ? ' over-limit' : ''}`}
            tabIndex={0}
            role="button"
            aria-label={`${s.name}, ${s.role} speaker${overLimit ? ', pushed past its limits' : ''}, ${formatM(s.position.x)} across, ${formatM(s.position.y)} along. Arrow keys move it, Delete removes it.`}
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
              x2={cx + Math.sin((s.aimDeg * Math.PI) / 180) * marker * 2}
              y2={cy - Math.cos((s.aimDeg * Math.PI) / 180) * marker * 2}
            />
            {s.role === 'main' ? (
              <rect className="mark" x={cx - marker / 2} y={cy - marker / 2} width={marker} height={marker} />
            ) : (
              <polygon
                className="mark"
                points={`${cx},${cy - marker * 0.65} ${cx + marker * 0.6},${cy + marker * 0.45} ${cx - marker * 0.6},${cy + marker * 0.45}`}
              />
            )}
            {(() => {
              const at = labelPlaces(s, state.room, cx, cy, marker, font)
              return (
                <>
                  <text className="label name" x={at.x} y={at.nameY} fontSize={font} textAnchor={at.anchor}>
                    {s.name}
                  </text>
                  <text className="label faint" x={at.x} y={at.modelY} fontSize={font * 0.75} textAnchor={at.anchor}>
                    {model?.model ?? '?'}, {Math.round(s.powerW)} W
                  </text>
                </>
              )
            })()}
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

      {/* Corner handles on the selected stage, above everything so they can always be grabbed */}
      {state.selectedId === STAGE_ID &&
        (() => {
          const { x1, y1, x2, y2 } = state.stage
          const h = marker * 0.7
          const corners = [
            { at: { x: x1, y: y1 }, fixed: { x: x2, y: y2 }, name: 'front left' },
            { at: { x: x2, y: y1 }, fixed: { x: x1, y: y2 }, name: 'front right' },
            { at: { x: x1, y: y2 }, fixed: { x: x2, y: y1 }, name: 'back left' },
            { at: { x: x2, y: y2 }, fixed: { x: x1, y: y1 }, name: 'back right' },
          ]
          return corners.map((c) => (
            <rect
              key={c.name}
              className="stage-handle"
              aria-label={`Resize the stage from its ${c.name} corner`}
              x={c.at.x - h / 2}
              y={svgY(c.at.y) - h / 2}
              width={h}
              height={h}
              onPointerDown={(e) => startCornerDrag(e, c.fixed)}
            />
          ))
        })()}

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
            aria-label={`${l.name}, listener, ${formatM(l.position.x)} across, ${formatM(l.position.y)} along. Arrow keys move it, Delete removes it.`}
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

function range(start: number, endExclusive: number, step: number): number[] {
  const out: number[] = []
  for (let v = start; v < endExclusive - 1e-9; v += step) out.push(v)
  return out
}

function formatM(m: number): string {
  return `${m.toFixed(2)} m`
}
