import { useId, useState, type Dispatch } from 'react'
import { Trash2 } from 'lucide-react'
import type { PlacedSpeaker, SpeakerRole } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { NumberField } from './NumberField'

interface Props {
  speaker: PlacedSpeaker | null
  dispatch: Dispatch<PlanAction>
}

/** Details of the selected speaker: name, role, exact position, and Remove. */
export function SpeakerPanel({ speaker, dispatch }: Props) {
  if (!speaker) {
    return (
      <section className="card" aria-labelledby="selected-heading">
        <h2 id="selected-heading">No speaker selected</h2>
        <p className="hint">
          Press <strong>Add speaker</strong>, then drag it into place. Click a speaker to change it.
        </p>
      </section>
    )
  }

  const { id, position } = speaker
  return (
    <section className="card" aria-labelledby="selected-heading">
      <h2 id="selected-heading">Selected: {speaker.name}</h2>
      {/* key resets the box when another speaker is selected or the name changes elsewhere */}
      <NameField key={`${id}:${speaker.name}`}name={speaker.name} onCommit={(name) => dispatch({ type: 'renameSpeaker', id, name })} />
      <RoleField role={speaker.role} onChange={(role) => dispatch({ type: 'setRole', id, role })} />
      <div className="pair">
        <NumberField label="Across, x (m)" value={position.x} onCommit={(x) => dispatch({ type: 'moveSpeaker', id, position: { ...position, x } })} />
        <NumberField label="From stage, y (m)" value={position.y} onCommit={(y) => dispatch({ type: 'moveSpeaker', id, position: { ...position, y } })} />
      </div>
      <button type="button" className="danger" onClick={() => dispatch({ type: 'removeSpeaker', id })}>
        <Trash2 size={16} aria-hidden="true" /> Remove speaker
      </button>
      <p className="hint">Tip: arrow keys move the selected speaker 0.1 m (1 m with Shift).</p>
    </section>
  )
}

function NameField({ name, onCommit }: { name: string; onCommit: (name: string) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(name)
  return (
    <div className="field">
      <label htmlFor={id}>Name</label>
      <input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft.trim() === '') setDraft(name)
          else onCommit(draft)
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </div>
  )
}

function RoleField({ role, onChange }: { role: SpeakerRole; onChange: (role: SpeakerRole) => void }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>Role</label>
      <select id={id} value={role} onChange={(e) => onChange(e.target.value as SpeakerRole)}>
        <option value="main">Main (by the stage)</option>
        <option value="delay">Delay (down the room)</option>
      </select>
    </div>
  )
}
