import { useId, useState, type Dispatch } from 'react'
import { TriangleAlert, Trash2 } from 'lucide-react'
import { heightProblem, modelOf, speakerHeightProblem, surfaceUnderM, tiltProblem, type PlacedSpeaker, type PlanState, type SpeakerRole } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { modelLabel, type SpeakerModel } from '../model/speakerLibrary'
import { warningsFor } from '../model/warnings'
import { Card } from './Card'
import { NumberField } from './NumberField'

interface Props {
  speaker: PlacedSpeaker
  models: SpeakerModel[]
  /** The stage and its height, to check a speaker on it isn't put below its top. */
  stageOf: Pick<PlanState, 'stage' | 'stageHeightM'>
  dispatch: Dispatch<PlanAction>
}

/** Details of the selected speaker: name, role, model, power, position, and Remove. */
export function SpeakerPanel({ speaker, models, stageOf, dispatch }: Props) {
  const { id, position } = speaker
  const model = modelOf(models, speaker)
  const warnings = warningsFor(models, speaker)

  return (
    <Card panel="selected" title={<>Selected: {speaker.name}</>}>
      {/* key resets the box when another speaker is selected or the name changes elsewhere */}
      <NameField key={`${id}:${speaker.name}`} name={speaker.name} onCommit={(name) => dispatch({ type: 'renameItem', id, name })} />
      <RoleField role={speaker.role} onChange={(role) => dispatch({ type: 'setRole', id, role })} />
      <ModelField models={models} modelId={speaker.modelId} onChange={(modelId) => dispatch({ type: 'setModel', id, modelId })} />
      <NumberField label="Power (W)" value={speaker.powerW} step={1} decimals={0} onCommit={(powerW) => dispatch({ type: 'setPower', id, powerW })} />
      {model && (
        <p className="hint">
          Rated {Math.round(model.powerContinuousW)} W continuous, max {model.maxSplDb.toFixed(1)} dB.
          {speaker.powerW === 0 && ' At 0 W this speaker is off.'}
        </p>
      )}
      {warnings.length > 0 && (
        <div className="warning" role="alert">
          <TriangleAlert size={16} aria-hidden="true" />
          <div>
            {warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
        </div>
      )}
      <PositionFields
        id={id}
        x={position.x}
        y={position.y}
        heightM={speaker.heightM}
        heightLabel="Height above the floor (m)"
        heightCheck={(h) => speakerHeightProblem(stageOf, speaker, h)}
        dispatch={dispatch}
      />
      {surfaceUnderM(stageOf, position) > 0 && (
        <p className="hint">
          On the stage: {(speaker.heightM - surfaceUnderM(stageOf, position)).toFixed(2)} m above the stage top.
        </p>
      )}
      <AimFields speaker={speaker} coverage={model ? `${model.coverageHorizontalDeg}° × ${model.coverageVerticalDeg}°` : null} dispatch={dispatch} />
      <button type="button" className="danger" onClick={() => dispatch({ type: 'removeItem', id })}>
        <Trash2 size={16} aria-hidden="true" /> Remove speaker
      </button>
      <p className="hint">Tip: arrow keys move the selected speaker 0.1 m (1 m with Shift).</p>
    </Card>
  )
}

interface PositionProps {
  id: string
  x: number
  y: number
  heightM: number
  /** "Height above the floor (m)" for a speaker, "Ear height (m)" for a listener. */
  heightLabel: string
  /** Why a typed height isn't allowed, or null; the plain 0 to 20 m limits if not given. */
  heightCheck?: (heightM: number) => string | null
  dispatch: Dispatch<PlanAction>
}

/** Exact position boxes for a speaker or listener, in metres: across, along, and height. */
export function PositionFields({ id, x, y, heightM, heightLabel, heightCheck = heightProblem, dispatch }: PositionProps) {
  return (
    <>
      <div className="pair">
        <NumberField label="Across, x (m)" value={x} onCommit={(nx) => dispatch({ type: 'moveItem', id, position: { x: nx, y } })} />
        <NumberField label="Along, y (m)" value={y} onCommit={(ny) => dispatch({ type: 'moveItem', id, position: { x, y: ny } })} />
      </div>
      <NumberField label={heightLabel} value={heightM} check={heightCheck} onCommit={(h) => dispatch({ type: 'setHeight', id, heightM: h })} />
    </>
  )
}

/** Which way the speaker points: aim across the floor plan and tilt up or down, in degrees. */
function AimFields({ speaker, coverage, dispatch }: { speaker: PlacedSpeaker; coverage: string | null; dispatch: Dispatch<PlanAction> }) {
  const { id } = speaker
  return (
    <>
      <div className="pair">
        <NumberField label="Aim (°)" value={speaker.aimDeg} step={5} decimals={1} onCommit={(aimDeg) => dispatch({ type: 'setAim', id, aimDeg })} />
        <NumberField
          label="Tilt (°)"
          value={speaker.tiltDeg}
          step={1}
          decimals={1}
          check={tiltProblem}
          onCommit={(tiltDeg) => dispatch({ type: 'setTilt', id, tiltDeg })}
        />
      </div>
      <p className="hint">
        Aim 0° points along the stadium (+y), 90° across (+x). Tilt below 0 points down.
        {coverage && ` Coverage ${coverage}: 6 dB quieter at the edges, shown in the stadium when selected.`}
      </p>
    </>
  )
}

export function NameField({ name, onCommit }: { name: string; onCommit: (name: string) => void }) {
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
        <option value="main">Main (at the stage)</option>
        <option value="delay">Delay (out in the audience)</option>
      </select>
    </div>
  )
}

function ModelField({ models, modelId, onChange }: { models: SpeakerModel[]; modelId: string; onChange: (id: string) => void }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>Model</label>
      <select id={id} value={modelId} onChange={(e) => onChange(e.target.value)}>
        {models.map((m) => (
          <option key={m.id} value={m.id}>
            {modelLabel(m)}
          </option>
        ))}
      </select>
    </div>
  )
}
