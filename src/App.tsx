import { useEffect, useMemo, useReducer, useState } from 'react'
import { Plus, Printer, Ruler, Speaker, TriangleAlert, User, X } from 'lucide-react'
import { initialPlanState, STAGE_ID, temperatureProblem } from './model/room'
import { planReducer } from './model/roomReducer'
import { levelMap, totalLevelAt } from './model/levelMap'
import { coverageOf } from './model/coverage'
import { bestDelays } from './model/bestDelay'
import { DelaySettingsPanel } from './components/DelaySettingsPanel'
import { CoveragePanel } from './components/CoveragePanel'
import { StagePanel } from './components/StagePanel'
import type { Point } from './acoustics/geometry'
import { MapLegend } from './components/MapLegend'
import { HearItPanel } from './components/HearItPanel'
import { PlanFileButtons } from './components/PlanFileButtons'
import { loadSavedPlan, savePlanLocally } from './model/autosave'
import { speakerWarnings } from './model/warnings'
import { ListenerPanel } from './components/ListenerPanel'
import { NumberField } from './components/NumberField'
import { ResultsPanel } from './components/ResultsPanel'
import { RoomSizeInputs } from './components/RoomSizeInputs'
import { RoomView } from './components/RoomView'
import { SpeakerLibraryPanel } from './components/SpeakerLibraryPanel'
import { SpeakerPanel } from './components/SpeakerPanel'
import { WorkedSheet } from './components/WorkedSheet'

interface Notice {
  message: string
  details: string[]
  isProblem: boolean
}

function App() {
  // Start from the plan saved in this browser, if there is one.
  const [saved] = useState(loadSavedPlan)
  const [state, dispatch] = useReducer(planReducer, saved.state)
  const [notice, setNotice] = useState<Notice | null>(
    saved.restored ? { message: 'Welcome back: your last plan was restored.', details: saved.notes, isProblem: false } : null,
  )
  const notify = (message: string, details: string[] = [], isProblem = false) => setNotice({ message, details, isProblem })

  // Autosave every change.
  useEffect(() => savePlanLocally(state), [state])
  const [temperatureError, setTemperatureError] = useState<string | null>(null)
  const [showMap, setShowMap] = useState(false)
  const [pointer, setPointer] = useState<Point | null>(null)
  // Only recomputed when speakers, models or the room change, not on every render.
  const { speakers, models, room } = state
  const map = useMemo(() => (showMap ? levelMap({ ...initialPlanState, speakers, models, room }) : null), [showMap, speakers, models, room])
  const { audienceArea, stage } = state
  const coverage = useMemo(
    () => coverageOf({ ...initialPlanState, speakers, models, room, stage, audienceArea }),
    [speakers, models, room, stage, audienceArea],
  )
  const { temperatureC, offsetMs } = state
  const best = useMemo(
    () => bestDelays({ ...initialPlanState, speakers, models, room, stage, audienceArea, temperatureC, offsetMs }),
    [speakers, models, room, stage, audienceArea, temperatureC, offsetMs],
  )
  const pointerLevel = showMap && pointer ? totalLevelAt(state, pointer) : null
  const selectedSpeaker = state.speakers.find((s) => s.id === state.selectedId) ?? null
  const selectedListener = state.listeners.find((l) => l.id === state.selectedId) ?? null
  const items = [...state.speakers, ...state.listeners]
  const overLimit = (id: string) => {
    const s = state.speakers.find((sp) => sp.id === id)
    const model = s && state.models.find((m) => m.id === s.modelId)
    return s && model ? speakerWarnings(model, s.powerW).length > 0 : false
  }

  return (
    <>
      <div className="app-screen">
      <header className="toolbar">
        <h1>
          <Speaker size={24} aria-hidden="true" /> Speaker Planner
        </h1>
        <div className="toolbar-actions">
          <button type="button" className="primary" onClick={() => dispatch({ type: 'addSpeaker' })}>
            <Plus size={18} aria-hidden="true" /> Add speaker
          </button>
          <button type="button" onClick={() => dispatch({ type: 'addListener' })}>
            <User size={18} aria-hidden="true" /> Add listener
          </button>
          <button type="button" onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" /> Print worked sheet
          </button>
          <span className="toolbar-divider" aria-hidden="true" />
          <PlanFileButtons state={state} dispatch={dispatch} notify={notify} />
        </div>
      </header>
      {notice && (
        <div className={`notice${notice.isProblem ? ' is-problem' : ''}`} role="status">
          <div>
            <p>{notice.message}</p>
            {notice.details.length > 0 && (
              <ul>
                {notice.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className="icon-button" aria-label="Dismiss message" onClick={() => setNotice(null)}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <main className="layout">
        <aside className="side">
          {state.selectedId === STAGE_ID ? (
            <StagePanel stage={state.stage} dispatch={dispatch} />
          ) : selectedSpeaker ? (
            <SpeakerPanel key={selectedSpeaker.id} speaker={selectedSpeaker} models={state.models} dispatch={dispatch} />
          ) : selectedListener ? (
            <ListenerPanel key={selectedListener.id} listener={selectedListener} dispatch={dispatch} />
          ) : (
            <section className="card" aria-labelledby="selected-heading">
              <h2 id="selected-heading">Nothing selected</h2>
              <p className="hint">
                Press <strong>Add speaker</strong> or <strong>Add listener</strong>, then drag it into place. Click anything in the stadium to
                change it.
              </p>
            </section>
          )}
          <section className="card" aria-labelledby="list-heading">
            <h2 id="list-heading">In the stadium ({items.length + 1})</h2>
            <ul className="speaker-list">
              <li>
                <button
                  type="button"
                  className={state.selectedId === STAGE_ID ? 'current' : ''}
                  aria-pressed={state.selectedId === STAGE_ID}
                  onClick={() => dispatch({ type: 'select', id: STAGE_ID })}
                >
                  <span className="swatch stage" aria-hidden="true" />
                  <span className="item-name">Stage</span>
                  <span className="where">
                    {((state.stage.x1 + state.stage.x2) / 2).toFixed(2)}, {((state.stage.y1 + state.stage.y2) / 2).toFixed(2)} m
                  </span>
                </button>
              </li>
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={item.id === state.selectedId ? 'current' : ''}
                    aria-pressed={item.id === state.selectedId}
                    onClick={() => dispatch({ type: 'select', id: item.id })}
                  >
                    <span className={`swatch ${'role' in item ? item.role : 'listener'}`} aria-hidden="true" />
                    <span className="item-name">{item.name}</span>
                    {overLimit(item.id) && <TriangleAlert className="item-warning" size={15} aria-label="pushed past its limits" />}
                    <span className="where">
                      {item.position.x.toFixed(2)}, {item.position.y.toFixed(2)} m
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <SpeakerLibraryPanel models={state.models} dispatch={dispatch} />
        </aside>

        <section className="card room-card" aria-labelledby="room-heading">
          <div className="room-head">
            <h2 id="room-heading">
              <Ruler size={18} aria-hidden="true" /> Stadium
            </h2>
            <div className="room-settings">
              <RoomSizeInputs room={state.room} dispatch={dispatch} />
              <div className="temperature">
                <NumberField
                  label="Air temp (°C)"
                  value={state.temperatureC}
                  step={1}
                  decimals={1}
                  onCommit={(temperatureC) => {
                    const why = temperatureProblem(temperatureC)
                    setTemperatureError(why)
                    if (why === null) dispatch({ type: 'setTemperature', temperatureC })
                  }}
                />
              </div>
              {temperatureError && (
                <p className="problem" role="alert">
                  {temperatureError}
                </p>
              )}
            </div>
          </div>
          <button type="button" className="stage-summary" onClick={() => dispatch({ type: 'select', id: STAGE_ID })}>
            Stage: {(state.stage.x2 - state.stage.x1).toFixed(2)} × {(state.stage.y2 - state.stage.y1).toFixed(2)} m, centre (
            {((state.stage.x1 + state.stage.x2) / 2).toFixed(2)}, {((state.stage.y1 + state.stage.y2) / 2).toFixed(2)} m). Change…
          </button>
          <label className="map-toggle">
            <input type="checkbox" checked={showMap} onChange={(e) => setShowMap(e.target.checked)} /> Show loudness map
          </label>
          <RoomView state={state} dispatch={dispatch} map={map} coverage={coverage} best={best} onPointerAt={setPointer} />
          {map && (
            <MapLegend
              map={map}
              pointerText={
                pointer
                  ? `At ${pointer.x.toFixed(2)} m across, ${pointer.y.toFixed(2)} m along: ${pointerLevel === null ? 'no sound' : `${pointerLevel.toFixed(1)} dB`}`
                  : 'Point at the stadium to read the level there.'
              }
            />
          )}
          <ul className="legend">
            <li>
              <span className="swatch main" aria-hidden="true" /> Main speaker (square)
            </li>
            <li>
              <span className="swatch delay" aria-hidden="true" /> Delay speaker (triangle)
            </li>
            <li>
              <span className="swatch listener" aria-hidden="true" /> Listener (circle)
            </li>
            <li>Drag to move. Things stop at the edge of the stadium.</li>
          </ul>
        </section>

        <div className="right">
          <ResultsPanel state={state} />
          <DelaySettingsPanel state={state} best={best} dispatch={dispatch} />
          <CoveragePanel state={state} coverage={coverage} dispatch={dispatch} />
          <HearItPanel state={state} />
        </div>
      </main>
      </div>
      <WorkedSheet state={state} map={map} coverage={coverage} best={best} />
    </>
  )
}

export default App
