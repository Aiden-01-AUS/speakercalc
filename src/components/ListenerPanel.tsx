import type { Dispatch } from 'react'
import { Trash2 } from 'lucide-react'
import type { Listener } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { NameField, PositionFields } from './SpeakerPanel'

interface Props {
  listener: Listener
  dispatch: Dispatch<PlanAction>
}

/** Details of the selected listener: name, exact position, and Remove. */
export function ListenerPanel({ listener, dispatch }: Props) {
  const { id, position } = listener
  return (
    <section className="card" aria-labelledby="selected-heading">
      <h2 id="selected-heading">Selected: {listener.name}</h2>
      <NameField key={`${id}:${listener.name}`} name={listener.name} onCommit={(name) => dispatch({ type: 'renameItem', id, name })} />
      <PositionFields id={id} x={position.x} y={position.y} heightM={listener.heightM} heightLabel="Ear height (m)" dispatch={dispatch} />
      <button type="button" className="danger" onClick={() => dispatch({ type: 'removeItem', id })}>
        <Trash2 size={16} aria-hidden="true" /> Remove listener
      </button>
      <p className="hint">A listener is a spot where someone stands or sits: ear height is about 1.2 m seated, 1.7 m standing. Its levels and delay times are in the Results panel.</p>
    </section>
  )
}
