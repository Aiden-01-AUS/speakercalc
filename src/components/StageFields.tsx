import type { Dispatch } from 'react'
import { STAGE_CLEARANCE_M, type Rect } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { NumberField } from './NumberField'

interface Props {
  stage: Rect
  dispatch: Dispatch<PlanAction>
}

/** Where the stage is: four boxes for its edges, folded away until needed. */
export function StageFields({ stage, dispatch }: Props) {
  const set = (patch: Partial<Rect>) => dispatch({ type: 'setStage', stage: { ...stage, ...patch } })
  return (
    <details className="stage-fields">
      <summary>
        Stage: {(stage.x2 - stage.x1).toFixed(2)} m × {(stage.y2 - stage.y1).toFixed(2)} m, centre at ({((stage.x1 + stage.x2) / 2).toFixed(2)},{' '}
        {((stage.y1 + stage.y2) / 2).toFixed(2)} m)
      </summary>
      <div className="pair">
        <NumberField label="Stage from x (m)" value={stage.x1} onCommit={(x1) => set({ x1 })} />
        <NumberField label="Stage to x (m)" value={stage.x2} onCommit={(x2) => set({ x2 })} />
      </div>
      <div className="pair">
        <NumberField label="Stage from y (m)" value={stage.y1} onCommit={(y1) => set({ y1 })} />
        <NumberField label="Stage to y (m)" value={stage.y2} onCommit={(y2) => set({ y2 })} />
      </div>
      <p className="hint">
        Spots on the stage or within {STAGE_CLEARANCE_M} m of it are not seats, so coverage and best delays leave them out (dotted line in the room).
      </p>
    </details>
  )
}
