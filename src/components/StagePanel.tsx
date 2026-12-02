import type { Dispatch } from 'react'
import { STAGE_CLEARANCE_M, type Rect } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { NumberField } from './NumberField'

interface Props {
  stage: Rect
  dispatch: Dispatch<PlanAction>
}

/** The selected stage: its size and where its centre is, in metres. */
export function StagePanel({ stage, dispatch }: Props) {
  const widthM = stage.x2 - stage.x1
  const depthM = stage.y2 - stage.y1
  const centre = { x: (stage.x1 + stage.x2) / 2, y: (stage.y1 + stage.y2) / 2 }
  const place = (patch: Partial<{ x: number; y: number; widthM: number; depthM: number }>) => {
    const next = { x: centre.x, y: centre.y, widthM, depthM, ...patch }
    dispatch({ type: 'placeStage', centre: { x: next.x, y: next.y }, widthM: next.widthM, depthM: next.depthM })
  }

  return (
    <section className="card" aria-labelledby="selected-heading">
      <h2 id="selected-heading">Selected: Stage</h2>
      <div className="pair">
        <NumberField label="Width, across (m)" value={widthM} step={1} onCommit={(w) => place({ widthM: w })} />
        <NumberField label="Depth, along (m)" value={depthM} step={1} onCommit={(d) => place({ depthM: d })} />
      </div>
      <div className="pair">
        <NumberField label="Centre x (m)" value={centre.x} step={1} onCommit={(x) => place({ x })} />
        <NumberField label="Centre y (m)" value={centre.y} step={1} onCommit={(y) => place({ y })} />
      </div>
      <p className="hint">
        Edges: x {stage.x1.toFixed(2)} to {stage.x2.toFixed(2)} m, y {stage.y1.toFixed(2)} to {stage.y2.toFixed(2)} m.
      </p>
      <p className="hint">
        In the stadium, drag the stage to move it and drag a corner to resize it. Arrow keys move it 0.1 m (1 m with Shift). Speakers on the stage
        or its edge move with it. Spots on the stage or
        within {STAGE_CLEARANCE_M} m of it are not seats (dotted line).
      </p>
    </section>
  )
}
