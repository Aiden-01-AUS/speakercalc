import type { Dispatch } from 'react'
import { TriangleAlert } from 'lucide-react'
import { rectCentre } from '../acoustics/geometry'
import type { PlanState } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { STAGE_ID, stageBounds } from '../model/stage'
import { warningsFor } from '../model/warnings'
import { Card } from './Card'

interface Props {
  state: PlanState
  dispatch: Dispatch<PlanAction>
}

/** "In the stadium": the stage, every speaker and every listener, with where it is. Click one to select it. */
export function ItemList({ state, dispatch }: Props) {
  const stageCentre = rectCentre(stageBounds(state.stage))
  const rows = [
    { id: STAGE_ID, name: 'Stage', swatch: 'stage', at: stageCentre, overLimit: false },
    ...state.speakers.map((s) => ({ id: s.id, name: s.name, swatch: s.role, at: s.position, overLimit: warningsFor(state.models, s).length > 0 })),
    ...state.listeners.map((l) => ({ id: l.id, name: l.name, swatch: 'listener', at: l.position, overLimit: false })),
  ]

  return (
    <Card panel="list" title={<>In the stadium ({rows.length})</>}>
      <ul className="speaker-list">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className={row.id === state.selectedId ? 'current' : ''}
              aria-pressed={row.id === state.selectedId}
              onClick={() => dispatch({ type: 'select', id: row.id })}
            >
              <span className={`swatch ${row.swatch}`} aria-hidden="true" />
              <span className="item-name">{row.name}</span>
              {row.overLimit && <TriangleAlert className="item-warning" size={15} aria-label="pushed past its limits" />}
              <span className="where">
                {row.at.x.toFixed(2)}, {row.at.y.toFixed(2)} m
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
