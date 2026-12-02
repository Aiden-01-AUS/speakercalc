import type { Dispatch } from 'react'
import { Gauge } from 'lucide-react'
import { EVEN_SPREAD_DB, FAIR_SPREAD_DB, type Coverage, type CoverageVerdict } from '../model/coverage'
import { defaultAudienceArea, STAGE_CLEARANCE_M, type AudienceArea, type PlanState } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { NumberField } from './NumberField'

interface Props {
  state: PlanState
  coverage: Coverage | null
  dispatch: Dispatch<PlanAction>
}

export const VERDICT_TEXT: Record<CoverageVerdict, string> = {
  even: 'Even',
  fair: 'Fair',
  uneven: 'Uneven',
}

/** Where a spot is, in words: "92.9 dB at 12.50 m across, 39.75 m along". */
export function spotText(coverage: Coverage, which: 'quietest' | 'loudest'): string {
  const { point, levelDb } = coverage[which]
  return `${levelDb.toFixed(1)} dB at ${point.x.toFixed(2)} m across, ${point.y.toFixed(2)} m along`
}

/** The audience area (where people stand or sit) and how evenly it is covered. */
export function CoveragePanel({ state, coverage, dispatch }: Props) {
  const area = state.audienceArea
  const set = (patch: Partial<AudienceArea>) => area && dispatch({ type: 'setAudienceArea', area: { ...area, ...patch } })

  return (
    <section className="card coverage" aria-labelledby="coverage-heading">
      <h2 id="coverage-heading">
        <Gauge size={18} aria-hidden="true" /> Coverage
      </h2>
      <label className="map-toggle">
        <input
          type="checkbox"
          checked={area !== null}
          onChange={(e) => dispatch({ type: 'setAudienceArea', area: e.target.checked ? defaultAudienceArea(state.room) : null })}
        />{' '}
        Score the audience area
      </label>
      {!area && <p className="hint">Mark where the audience is, and see the quietest and loudest spots in it and how far apart they are.</p>}
      {area && (
        <>
          <div className="pair">
            <NumberField label="From x (m)" value={area.x1} onCommit={(x1) => set({ x1 })} />
            <NumberField label="To x (m)" value={area.x2} onCommit={(x2) => set({ x2 })} />
          </div>
          <div className="pair">
            <NumberField label="From y (m)" value={area.y1} onCommit={(y1) => set({ y1 })} />
            <NumberField label="To y (m)" value={area.y2} onCommit={(y2) => set({ y2 })} />
          </div>
          {coverage ? (
            <>
              <dl className="coverage-numbers">
                <dt>Quietest (Q)</dt>
                <dd>{spotText(coverage, 'quietest')}</dd>
                <dt>Loudest (L)</dt>
                <dd>{spotText(coverage, 'loudest')}</dd>
                <dt>Spread</dt>
                <dd>
                  {coverage.loudest.levelDb.toFixed(2)} − {coverage.quietest.levelDb.toFixed(2)} = <strong>{coverage.spreadDb.toFixed(1)} dB</strong>
                </dd>
              </dl>
              <p className={`verdict ${coverage.verdict}`} role="status">
                <strong>{VERDICT_TEXT[coverage.verdict]}</strong>
              </p>
              <p className="hint">
                Even: {EVEN_SPREAD_DB} dB or less. Fair: up to {FAIR_SPREAD_DB} dB. Uneven: more. Checked at {coverage.samples} seats, every{' '}
                {coverage.stepM} m at a seated ear height of 1.2 m. Spots on or within {STAGE_CLEARANCE_M} m of the stage are not seats.
              </p>
            </>
          ) : (
            <p className="hint">Add a speaker (not at 0 W), and make sure the area has seats away from the stage, to score it.</p>
          )}
        </>
      )}
    </section>
  )
}
