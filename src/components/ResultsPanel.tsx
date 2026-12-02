import { useState, type Dispatch } from 'react'
import { Timer, TriangleAlert, User, Volume2 } from 'lucide-react'
import { offsetProblem, type PlanState } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { delaysAtListener, levelsAtListener } from '../model/results'
import { NumberField } from './NumberField'

interface Props {
  state: PlanState
  dispatch: Dispatch<PlanAction>
}

const m = (v: number) => `${v.toFixed(2)} m`
const db = (v: number) => `${v.toFixed(1)} dB`
const ms = (v: number) => `${v.toFixed(1)} ms`

/** Levels and delay times for the listener being shown, with the working. */
export function ResultsPanel({ state, dispatch }: Props) {
  const [offsetError, setOffsetError] = useState<string | null>(null)
  const listener = state.listeners.find((l) => l.id === state.activeListenerId)

  if (!listener) {
    return (
      <section className="card results" aria-labelledby="results-heading">
        <h2 id="results-heading">
          <User size={18} aria-hidden="true" /> Results
        </h2>
        <p className="hint">
          Press <strong>Add listener</strong> to see how loud it is at a spot, and the delay time for each delay speaker.
        </p>
      </section>
    )
  }

  const levels = levelsAtListener(state, listener)
  const { delays, problem } = delaysAtListener(state, listener)

  return (
    <section className="card results" aria-labelledby="results-heading">
      <h2 id="results-heading">
        <User size={18} aria-hidden="true" /> {listener.name}
      </h2>
      <p className="hint">
        {m(listener.position.x)} across, {m(listener.position.y)} from the stage, ears {m(listener.heightM)} up
      </p>

      <p className="big-label">
        <Volume2 size={16} aria-hidden="true" /> Combined level
      </p>
      <p className="big-number" aria-live="polite">
        {levels.totalDb === null ? '—' : db(levels.totalDb)}
      </p>

      {levels.rows.length === 0 ? (
        <p className="hint">No speakers yet.</p>
      ) : (
        <table className="levels">
          <thead>
            <tr>
              <th scope="col">Speaker</th>
              <th scope="col">Distance</th>
              <th scope="col">Level</th>
            </tr>
          </thead>
          <tbody>
            {levels.rows.map((r) => (
              <tr key={r.speaker.id}>
                <th scope="row">
                  {r.speaker.name}
                  <span className="muted">
                    {r.model?.model ?? 'unknown model'}, {Math.round(r.speaker.powerW)} W
                  </span>
                </th>
                <td>{m(r.distanceM)}</td>
                <td>{r.splDb === null ? 'off' : db(r.splDb)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3>
        <Timer size={18} aria-hidden="true" /> Delay times
      </h3>
      <NumberField
        label="Precedence offset (ms)"
        value={state.offsetMs}
        step={1}
        decimals={1}
        onCommit={(offsetMs) => {
          const why = offsetProblem(offsetMs)
          setOffsetError(why)
          if (why === null) dispatch({ type: 'setOffset', offsetMs })
        }}
      />
      {offsetError && (
        <p className="problem" role="alert">
          {offsetError}
        </p>
      )}

      {problem && <p className="problem">{problem}</p>}
      {!problem && delays.length === 0 && <p className="hint">No delay speakers. Set a speaker's role to Delay to see its delay time.</p>}
      {delays.map((d) => (
        <div className="delay" key={d.delaySpeaker.id}>
          <p className="delay-head">
            <span>{d.delaySpeaker.name}</span>
            <strong>{ms(d.delayMs)}</strong>
          </p>
          <p className="working-intro">Lined up with {d.mainSpeaker.name}, the nearest main speaker.</p>
          <ol className="working">
            <li>
              <span>Speed of sound</span>
              331.3 + 0.606 × {d.temperatureC.toFixed(1)} °C = {d.speedMps.toFixed(1)} m/s
            </li>
            <li>
              <span>Arrival gap</span>({m(d.mainDistanceM)} − {m(d.delayDistanceM)}) ÷ {d.speedMps.toFixed(1)} m/s × 1000 = {ms(d.arrivalGapMs)}
            </li>
            <li>
              <span>Add the offset</span>
              {ms(d.arrivalGapMs)} + {ms(d.offsetMs)} = {d.clamped ? `${ms(d.arrivalGapMs + d.offsetMs)}, raised to 0.0 ms` : ms(d.delayMs)}
            </li>
          </ol>
          {d.clamped && (
            <p className="warning">
              <TriangleAlert size={16} aria-hidden="true" />
              This delay speaker is so much further from {listener.name} than {d.mainSpeaker.name} that no delay can line it up. Move it closer to the
              listener.
            </p>
          )}
        </div>
      ))}
    </section>
  )
}
