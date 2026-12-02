import type { Dispatch } from 'react'
import { TriangleAlert } from 'lucide-react'
import { rectCentre, STAGE_ID, type PlanState } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { speakerWarnings } from '../model/warnings'

interface Props {
  state: PlanState
  dispatch: Dispatch<PlanAction>
}

/** "In the stadium": the stage, every speaker and every listener, with where it is. Click one to select it. */
export function ItemList({ state, dispatch }: Props) {
  const stageCentre = rectCentre(state.stage)
  const rows = [
    { id: STAGE_ID, name: 'Stage', swatch: 'stage', at: stageCentre, overLimit: false },
    ...state.speakers.map((s) => {
      const model = state.models.find((m) => m.id === s.modelId)
      return { id: s.id, name: s.name, swatch: s.role, at: s.position, overLimit: model ? speakerWarnings(model, s.powerW).length > 0 : false }
    }),
    ...state.listeners.map((l) => ({ id: l.id, name: l.name, swatch: 'listener', at: l.position, overLimit: false })),
  ]

  return (
    <section className="card" aria-labelledby="list-heading">
      <h2 id="list-heading">In the stadium ({rows.length})</h2>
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
    </section>
  )
}
