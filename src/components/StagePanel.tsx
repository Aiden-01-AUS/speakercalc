import type { Dispatch } from 'react'
import { rectCentre, rectSize } from '../acoustics/geometry'
import type { PlanAction } from '../model/roomReducer'
import { STAGE_CLEARANCE_M, STAGE_SHAPES, stageBounds, type Stage } from '../model/stage'
import { Card } from './Card'
import { at } from './format'
import { NumberField } from './NumberField'

interface Props {
  stage: Stage
  dispatch: Dispatch<PlanAction>
}

/** The selected stage: a starting shape, its size and where its centre is, in metres, and its corners. */
export function StagePanel({ stage, dispatch }: Props) {
  const bounds = stageBounds(stage)
  const { widthM, depthM } = rectSize(bounds)
  const centre = rectCentre(bounds)
  const place = (patch: Partial<{ x: number; y: number; widthM: number; depthM: number }>) => {
    const next = { x: centre.x, y: centre.y, widthM, depthM, ...patch }
    dispatch({ type: 'placeStage', centre: { x: next.x, y: next.y }, widthM: next.widthM, depthM: next.depthM })
  }

  return (
    <Card panel="selected" title={<>Selected: Stage</>}>
      <p className="field-label">Start from a shape</p>
      <div className="shape-buttons" role="group" aria-label="Start from a shape">
        {STAGE_SHAPES.map(({ shape, label }) => (
          <button key={shape} type="button" onClick={() => dispatch({ type: 'setStageShape', shape })}>
            {label}
          </button>
        ))}
      </div>
      <p className="hint">A shape fills the stage's current width and depth. Then drag its corners to make it your own.</p>
      <div className="pair">
        <NumberField label="Width, across (m)" value={widthM} step={1} onCommit={(w) => place({ widthM: w })} />
        <NumberField label="Depth, along (m)" value={depthM} step={1} onCommit={(d) => place({ depthM: d })} />
      </div>
      <div className="pair">
        <NumberField label="Centre x (m)" value={centre.x} step={1} onCommit={(x) => place({ x })} />
        <NumberField label="Centre y (m)" value={centre.y} step={1} onCommit={(y) => place({ y })} />
      </div>
      <p className="hint">
        Width, depth and centre are of the rectangle round the stage: x {bounds.x1.toFixed(2)} to {bounds.x2.toFixed(2)} m, y {bounds.y1.toFixed(2)} to{' '}
        {bounds.y2.toFixed(2)} m. Changing them stretches or moves the whole shape.
      </p>
      <details className="stage-corners">
        <summary>{stage.points.length} corners</summary>
        <ol>
          {stage.points.map((p, i) => (
            <li key={i}>{at(p)}</li>
          ))}
        </ol>
      </details>
      <p className="hint">
        In the stadium, drag the stage to move it. Drag a corner square to reshape it, or press a + on an edge to add a corner there; select a corner
        and press Delete to remove it. Edges cannot cross. Arrow keys move the stage or a corner 0.1 m (1 m with Shift, or one grid square with
        snapping on). Speakers on the stage or its edge move with it. Spots on the stage or within {STAGE_CLEARANCE_M} m of it are not seats (shaded
        band).
      </p>
    </Card>
  )
}
