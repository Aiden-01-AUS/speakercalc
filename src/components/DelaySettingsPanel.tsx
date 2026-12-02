import { useState, type Dispatch } from 'react'
import { Timer, TriangleAlert } from 'lucide-react'
import { ECHO_LIMIT_MS, type BestDelays } from '../model/bestDelay'
import { offsetProblem, type PlanState } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { NumberField } from './NumberField'

interface Props {
  state: PlanState
  best: BestDelays
  dispatch: Dispatch<PlanAction>
}

const m = (v: number) => `${v.toFixed(2)} m`
const ms = (v: number) => `${v.toFixed(1)} ms`
/** Working terms to 2 decimal places, so the reader's sum lands on the 1 dp answer. */
const term = (v: number) => `${v.toFixed(2)} ms`
const at = (p: { x: number; y: number }) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)} m)`

/** The precedence offset, and the one delay to dial into each delay speaker. */
export function DelaySettingsPanel({ state, best, dispatch }: Props) {
  const [offsetError, setOffsetError] = useState<string | null>(null)
  const where = state.audienceArea ? 'the audience area' : 'the stadium'

  return (
    <section className="card delay-settings" aria-labelledby="delay-settings-heading">
      <h2 id="delay-settings-heading">
        <Timer size={18} aria-hidden="true" /> Delay settings
      </h2>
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

      {best.problem && <p className="problem">{best.problem}</p>}
      {!best.problem && best.delays.length === 0 && <p className="hint">No delay speakers. Set a speaker's role to Delay to get its best delay.</p>}
      {best.delays.map((d) => (
        <div className="delay" key={d.delaySpeaker.id}>
          <p className="delay-head">
            <span>{d.delaySpeaker.name}: best delay</span>
            <strong>{d.setFor ? ms(d.delayMs) : '—'}</strong>
          </p>
          {d.setFor ? (
            <>
              <p className="working-intro">
                Set for the seat that needs the most, at {at(d.setFor.seat)}, out of the {d.seats} spots in {where} where {d.delaySpeaker.name} is the
                loudest speaker. Lined up with {d.setFor.mainSpeaker.name}.
              </p>
              <ol className="working">
                <li>
                  <span>Arrival gap</span>({m(d.setFor.mainDistanceM)} − {m(d.setFor.delayDistanceM)}) ÷ {d.setFor.speedMps.toFixed(2)} m/s × 1000 ={' '}
                  {term(d.setFor.arrivalGapMs)}
                </li>
                <li>
                  <span>Add the offset</span>
                  {term(d.setFor.arrivalGapMs)} + {ms(d.setFor.offsetMs)} = {d.clamped ? 'below 0, raised to 0.0 ms' : ms(d.delayMs)}
                </li>
              </ol>
              {d.latest && (
                <p className={d.echoRisk ? 'warning' : 'hint'} role={d.echoRisk ? 'alert' : undefined}>
                  {d.echoRisk && <TriangleAlert size={16} aria-hidden="true" />}
                  <span>
                    At most {ms(d.latest.laterByMs)} after {d.latest.mainSpeaker.name}, at {at(d.latest.seat)}.
                    {d.echoRisk
                      ? ` That is over ${ECHO_LIMIT_MS} ms, so people there may hear an echo. Move ${d.delaySpeaker.name} or turn it down so it covers fewer seats in front of it.`
                      : ` Within ${ECHO_LIMIT_MS} ms everywhere it covers, so no echo.`}
                  </span>
                </p>
              )}
            </>
          ) : (
            <p className="hint">
              {d.delaySpeaker.name} is not the loudest speaker anywhere in {where}, so it has no seats to line up for. Turn it up or move it.
            </p>
          )}
        </div>
      ))}
    </section>
  )
}
