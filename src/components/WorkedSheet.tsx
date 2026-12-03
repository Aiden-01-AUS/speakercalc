import { memo } from 'react'
import { OFF_AXIS_FLOOR_DB, speedOfSound } from '../acoustics/acoustics'
import { ECHO_LIMIT_MS, type BestDelays } from '../model/bestDelay'
import { EVEN_SPREAD_DB, FAIR_SPREAD_DB, type Coverage } from '../model/coverage'
import type { LevelMap } from '../model/levelMap'
import { levelSection, SECTION_TABLE_STEP_M, sectionTable } from '../model/levelSection'
import { delaysAtListener, levelsAtListener } from '../model/results'
import { modelOf, type PlanState } from '../model/room'
import { modelLabel } from '../model/speakerLibrary'
import { warningsFor } from '../model/warnings'
import { spotText, VERDICT_TEXT } from './CoveragePanel'
import { db, deg, m, ms, term } from './format'
import { LevelSectionChart } from './LevelSectionChart'
import { MapLegend } from './MapLegend'
import { RoomView } from './RoomView'
import { SectionTable } from './SectionTable'

interface Props {
  state: PlanState
  /** The loudness map, printed with the room if it is switched on. */
  map?: LevelMap | null
  /** Coverage of the audience area, if one is marked. */
  coverage?: Coverage | null
  /** Best delay setting for each delay speaker. */
  best?: BestDelays | null
}

/** What the model leaves out, so the reader knows what the numbers do and don't include. */
const ASSUMPTIONS = [
  'Open air (free field): the stands, ground and any roof do not reflect sound, and there is no reverb or echo. Real venues are usually a little louder than this predicts, from reflections.',
  'The stadium is treated as a rectangle, the size typed in.',
  'The stage has straight edges between its corners (listed at the top). A round stage is drawn with 24 corners, within about 1% of a true circle.',
  'The stage top has a height (given at the top). Speakers on the stage stand on it, but every height is measured from the floor. The stage itself does not block, absorb or reflect sound.',
  'Coverage angles: each speaker loses −6 × [(θh ÷ (H/2))² + (θv ÷ (V/2))²] dB off axis, never more than 20 dB. That is exactly 6 dB down at the edge of its coverage angle (the spec-sheet definition); the curve in between and the 20 dB limit are our modelling choices. Aim 0° points along +y and 90° along +x; tilt is up (+) or down (−) from level.',
  'Distances are 3D: across the floor plan and up from speaker to ear height. The loudness map is worked out at a seated ear height of 1.2 m.',
  'Distances under 1 m are treated as 1 m. A speaker at 0 W makes no sound.',
  'Levels from several speakers add as powers (the sounds arrive at slightly different times), not as perfectly in-step waves.',
  'Each delay is lined up with the main speaker nearest that listener, out of the mains that are on (above 0 W). One precedence offset is used for the whole stadium.',
  'Spots on the stage or within 3 m of its edge are not seats: coverage and best delays leave them out.',
  'Coverage is scored at the centre of each grid square in the audience area that is a seat, at a seated ear height of 1.2 m. Even means a spread of 6 dB or less, Fair up to 10 dB, Uneven more than 10 dB.',
  `Best delay: for each delay speaker, the seats it covers are the grid spots (in the audience area, or the whole stadium if none is marked) where it is the loudest single speaker, at a seated ear height of 1.2 m. It is set for the covered seat that needs the most delay, so it is never heard before the main at any seat it covers. Arriving more than ${ECHO_LIMIT_MS} ms after the main is flagged as an echo risk.`,
  'Speaker figures come from the speaker library. The built-in Example Audio models are made up, not real products.',
]

/**
 * The printable worked sheet: room, speakers, and for each listener the full
 * working (formula, then numbers, then answer). Hidden on screen; the print
 * stylesheet shows it instead of the app.
 */
function Sheet({ state, map = null, coverage = null, best = null }: Props) {
  const c = speedOfSound(state.temperatureC)
  const today = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <article className="worked-sheet" aria-label="Worked sheet for printing">
      <header>
        <h1>Speaker plan: worked sheet</h1>
        <p>
          Printed {today}. Stadium {m(state.room.widthM)} wide × {m(state.room.lengthM)} long. Stage corners (x, y in m):{' '}
          {state.stage.points.map((p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`).join(', ')}; stage top {m(state.stageHeightM)} above the floor. Air
          temperature{' '}
          {state.temperatureC.toFixed(1)} °C. Precedence offset {ms(state.offsetMs)}.
        </p>
      </header>

      <section>
        <h2>Formulas used</h2>
        <ul className="formulas">
          <li>Distance: √(floor distance² + height difference²), from speaker to ear.</li>
          <li>Speed of sound: c = 331.3 + 0.606 × T. At {state.temperatureC.toFixed(1)} °C, c = {c.toFixed(2)} m/s.</li>
          <li>Level from one speaker: SPL = sensitivity + 10 × log10(power) − 20 × log10(distance).</li>
          <li>Combining speakers: total = 10 × log10(10^(L1/10) + 10^(L2/10) + …).</li>
          <li>Delay time: delay = (distance from main − distance from delay speaker) ÷ c × 1000 + offset, never below 0 ms.</li>
        </ul>
      </section>

      <section className="sheet-room">
        <h2>Stadium</h2>
        <RoomView state={{ ...state, selectedId: null }} dispatch={() => {}} map={map} coverage={coverage} best={best} />
        {map && <MapLegend map={map} pointerText="" />}
      </section>

      <section>
        <h2>Speakers</h2>
        {state.speakers.length === 0 ? (
          <p>No speakers placed.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Model</th>
                <th>Sensitivity</th>
                <th>Power</th>
                <th>Rated</th>
                <th>Position (x, y)</th>
                <th>Height</th>
                <th>Aim, tilt</th>
                <th>Coverage (H × V)</th>
              </tr>
            </thead>
            <tbody>
              {state.speakers.map((s) => {
                const model = modelOf(state.models, s)
                const warnings = warningsFor(state.models, s)
                return (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.role === 'main' ? 'Main' : 'Delay'}</td>
                    <td>{model ? modelLabel(model) : 'unknown'}</td>
                    <td>{model ? db(model.sensitivityDb) : '—'}</td>
                    <td>
                      {Math.round(s.powerW)} W{warnings.length > 0 && <strong> (over limits: {warnings.join(' ')})</strong>}
                    </td>
                    <td>{model ? `${Math.round(model.powerContinuousW)} W` : '—'}</td>
                    <td>
                      {m(s.position.x)}, {m(s.position.y)}
                    </td>
                    <td>{m(s.heightM)}</td>
                    <td>
                      {deg(s.aimDeg)}, {deg(s.tiltDeg)}
                    </td>
                    <td>{model ? `${deg(model.coverageHorizontalDeg)} × ${deg(model.coverageVerticalDeg)}` : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>

      {state.listeners.length === 0 && (
        <section>
          <h2>Listeners</h2>
          <p>No listener positions placed, so there are no levels or delay times to show.</p>
        </section>
      )}

      {state.listeners.map((listener) => {
        const levels = levelsAtListener(state, listener)
        const { delays, problem } = delaysAtListener(state, listener)
        const playing = levels.rows.filter((r) => r.splDb !== null)
        return (
          <section key={listener.id} className="sheet-listener">
            <h2>
              {listener.name}, at {m(listener.position.x)} across, {m(listener.position.y)} along, ears {m(listener.heightM)} up
            </h2>

            <h3>Level from each speaker</h3>
            <ol className="steps">
              {levels.rows.map((r) => (
                <li key={r.speaker.id}>
                  <strong>{r.speaker.name}</strong> ({r.model?.model ?? 'unknown model'}, {Math.round(r.speaker.powerW)} W, {m(r.speaker.heightM)} high):
                  <br />
                  distance = √({term(r.floorDistanceM)}² + {term(Math.abs(r.heightDiffM))}²) = {m(r.distanceM)}
                  {r.usedDistanceM !== r.distanceM && `, treated as ${m(r.usedDistanceM)}`}
                  {r.model && (
                    <>
                      <br />
                      off axis {term(r.horizontalOffDeg)}° across (H {deg(r.model.coverageHorizontalDeg)}), {term(r.verticalOffDeg)}° up or down (V{' '}
                      {deg(r.model.coverageVerticalDeg)}): −6 × (({term(r.horizontalOffDeg)} ÷ {term(r.model.coverageHorizontalDeg / 2)})² + (
                      {term(r.verticalOffDeg)} ÷ {term(r.model.coverageVerticalDeg / 2)})²) ={' '}
                      {r.offAxisDb === OFF_AXIS_FLOOR_DB ? `below the floor, so ${term(OFF_AXIS_FLOOR_DB)} dB` : `${term(r.offAxisDb)} dB`}
                    </>
                  )}
                  <br />
                  {r.splDb === null || r.powerGainDb === null || !r.model ? (
                    <>No sound (the speaker is off or its model is missing).</>
                  ) : (
                    <>
                      {db(r.model.sensitivityDb)} + 10 × log10({Math.round(r.speaker.powerW)}) − 20 × log10({r.usedDistanceM.toFixed(2)}) + off axis ={' '}
                      {term(r.model.sensitivityDb)} + {term(r.powerGainDb)} − {term(r.distanceLossDb)} + ({term(r.offAxisDb)}) ={' '}
                      <strong>{db(r.splDb)}</strong>
                    </>
                  )}
                </li>
              ))}
            </ol>

            <h3>Combined level</h3>
            {levels.totalDb === null ? (
              <p>No speakers are making sound.</p>
            ) : (
              <p>
                10 × log10({playing.map((r) => `10^(${(r.splDb as number).toFixed(1)}/10)`).join(' + ')}) = <strong>{db(levels.totalDb)}</strong>
              </p>
            )}

            <h3>Delay times</h3>
            {problem && <p>{problem}</p>}
            {!problem && delays.length === 0 && <p>No delay speakers.</p>}
            {delays.length > 0 && (
              <ol className="steps">
                {delays.map((d) => (
                  <li key={d.delaySpeaker.id}>
                    <strong>{d.delaySpeaker.name}</strong>, lined up with {d.mainSpeaker.name} (the nearest main):
                    <br />({m(d.mainDistanceM)} − {m(d.delayDistanceM)}) ÷ {d.speedMps.toFixed(2)} m/s × 1000 = {term(d.arrivalGapMs)} ms
                    <br />
                    {term(d.arrivalGapMs)} ms + {ms(d.offsetMs)} offset ={' '}
                    {d.clamped ? (
                      <>
                        {term(d.arrivalGapMs + d.offsetMs)} ms, below zero, so <strong>0.0 ms</strong>. This delay speaker is too far from the listener
                        to line up.
                      </>
                    ) : (
                      <strong>{ms(d.delayMs)}</strong>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )
      })}

      {state.speakers.length > 0 && <SheetSection state={state} />}

      {best && (best.problem || best.delays.length > 0) && (
        <section>
          <h2>Best delay for each delay speaker</h2>
          <p>
            One setting per delay speaker, worked out over {state.audienceArea ? 'the audience area' : 'the whole stadium'} at every {best.stepM} m, ear
            height 1.2 m. Speed of sound {speedOfSound(state.temperatureC).toFixed(2)} m/s, offset {ms(state.offsetMs)}.
          </p>
          {best.problem && <p>{best.problem}</p>}
          <ol className="steps">
            {best.delays.map((d) => (
              <li key={d.delaySpeaker.id}>
                <strong>{d.delaySpeaker.name}</strong>:{' '}
                {d.setFor ? (
                  <>
                    loudest speaker at {d.seats} spots. The one needing the most delay is at ({m(d.setFor.seat.x)}, {m(d.setFor.seat.y)}), lined up
                    with {d.setFor.mainSpeaker.name}.
                    <br />({m(d.setFor.mainDistanceM)} − {m(d.setFor.delayDistanceM)}) ÷ {d.setFor.speedMps.toFixed(2)} m/s × 1000 ={' '}
                    {term(d.setFor.arrivalGapMs)} ms
                    <br />
                    {term(d.setFor.arrivalGapMs)} ms + {ms(d.setFor.offsetMs)} offset ={' '}
                    {d.clamped ? <>below zero, so <strong>0.0 ms</strong></> : <strong>{ms(d.delayMs)}</strong>}
                    {d.latest && (
                      <>
                        <br />
                        Latest after the main: {ms(d.latest.laterByMs)} at ({m(d.latest.seat.x)}, {m(d.latest.seat.y)}).{' '}
                        {d.echoRisk ? <strong>Over {ECHO_LIMIT_MS} ms: echo risk.</strong> : `Within ${ECHO_LIMIT_MS} ms.`}
                      </>
                    )}
                  </>
                ) : (
                  'not the loudest speaker anywhere, so it has no seats to line up for.'
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {state.audienceArea && (
        <section>
          <h2>Coverage of the audience area</h2>
          <p>
            Area: x {m(state.audienceArea.x1)} to {m(state.audienceArea.x2)}, y {m(state.audienceArea.y1)} to {m(state.audienceArea.y2)}.
            {coverage && ` Checked at the centre of every ${coverage.stepM} m square (${coverage.samples} seats), ear height 1.2 m. Spots on or within 3 m of the stage are not seats.`}
          </p>
          {coverage ? (
            <ol className="steps">
              <li>Quietest spot (Q): {spotText(coverage, 'quietest')}.</li>
              <li>Loudest spot (L): {spotText(coverage, 'loudest')}.</li>
              <li>
                Spread = L − Q = {term(coverage.loudest.levelDb)} − {term(coverage.quietest.levelDb)} = <strong>{db(coverage.spreadDb)}</strong>
              </li>
              <li>
                Verdict: <strong>{VERDICT_TEXT[coverage.verdict]}</strong> (Even ≤ {EVEN_SPREAD_DB} dB, Fair ≤ {FAIR_SPREAD_DB} dB, Uneven above).
              </li>
            </ol>
          ) : (
            <p>No speaker is playing, so there is nothing to score.</p>
          )}
        </section>
      )}

      <section>
        <h2>Assumptions</h2>
        <ul>
          {ASSUMPTIONS.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <p className="sheet-note">Numbers are rounded for display: metres to 2 decimal places, dB and ms to 1. Working terms are shown to 2.</p>
      </section>
    </article>
  )
}

/** Level along a line: the graph, then its numbers, so the graph can be checked. */
function SheetSection({ state }: { state: PlanState }) {
  const listener = state.listeners.find((l) => l.id === state.activeListenerId) ?? null
  const section = levelSection(state, listener)
  return (
    <section className="sheet-section">
      <h2>Level along a line</h2>
      <p>
        From the front wall to the back wall at {m(section.xM)} across,{' '}
        {listener ? `through ${listener.name}` : 'down the middle of the stadium'}, ears {m(section.earHeightM)} up. Each speaker's level is worked
        out as in the Speakers section (inverse square law plus off-axis loss); the combined level is 10 × log10(Σ 10^(L/10)). Graph every{' '}
        {m(section.stepM)}; numbers every {SECTION_TABLE_STEP_M} m{listener ? ` and at ${listener.name}` : ''}.
      </p>
      <LevelSectionChart section={section} stage={state.stage} interactive={false} />
      <SectionTable section={section} rows={sectionTable(state, section)} />
    </section>
  )
}

/** Memoised, so it is only rebuilt when the plan or its results change (not on every frame of the sound animation). */
export const WorkedSheet = memo(Sheet)
