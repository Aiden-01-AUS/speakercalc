import { SNAP_STEPS_M } from '../model/snap'

interface Props {
  on: boolean
  setOn: (on: boolean) => void
  /** Snap spacing, in metres. */
  stepM: number
  setStepM: (stepM: number) => void
}

/** "Snap to grid": a tickbox and how far apart the snap points are. */
export function SnapControls({ on, setOn, stepM, setStepM }: Props) {
  return (
    <div className="snap-controls">
      <label className="map-toggle">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Snap to grid
      </label>
      <label className="snap-step">
        every{' '}
        <select value={stepM} disabled={!on} onChange={(e) => setStepM(Number(e.target.value))}>
          {SNAP_STEPS_M.map((s) => (
            <option key={s} value={s}>
              {s} m
            </option>
          ))}
        </select>
      </label>
      {on && <span className="hint">Speakers and listeners land on the grid, a stage edge or a wall. Hold Alt while dragging to place freely.</span>}
    </div>
  )
}
