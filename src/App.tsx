import { lazy, Suspense, useEffect, useMemo, useReducer, useState } from 'react'
import { Plus, Printer, Ruler, Speaker, User, X } from 'lucide-react'
import { rectCentre, rectSize, type Point } from './acoustics/geometry'
import { loadSavedPlan, savePlanLocally } from './model/autosave'
import { bestDelays } from './model/bestDelay'
import { coverageOf } from './model/coverage'
import { levelMap, totalLevelAt } from './model/levelMap'
import { initialPlanState, temperatureProblem } from './model/room'
import { planReducer } from './model/roomReducer'
import { DEFAULT_SNAP_STEP_M } from './model/snap'
import { STAGE_ID, stageBounds } from './model/stage'
import { ringStarts, shownSoundTimeMs, soundEndMs, soundRings } from './model/soundRings'
import { Card } from './components/Card'
import { CoveragePanel } from './components/CoveragePanel'
import { DelaySettingsPanel } from './components/DelaySettingsPanel'
import { HearItPanel } from './components/HearItPanel'
import { ItemList } from './components/ItemList'
import { ListenerPanel } from './components/ListenerPanel'
import { MapLegend } from './components/MapLegend'
import { NumberField } from './components/NumberField'
import { PlanFileButtons } from './components/PlanFileButtons'
import { ResultsPanel } from './components/ResultsPanel'
import { RoomKey } from './components/RoomKey'
import { RoomSizeInputs } from './components/RoomSizeInputs'
import { RoomView } from './components/RoomView'
import { SectionPanel } from './components/SectionPanel'
import { SnapControls } from './components/SnapControls'
import { SoundControls } from './components/SoundControls'
import { SpeakerLibraryPanel } from './components/SpeakerLibraryPanel'
import { SpeakerPanel } from './components/SpeakerPanel'
import { StagePanel } from './components/StagePanel'
import { ViewSwitch, loadStadiumView, saveStadiumView } from './components/ViewSwitch'
import { WorkedSheet } from './components/WorkedSheet'

// The 3D view (and three.js) only loads when it is first switched on.
const StadiumScene = lazy(() => import('./components/three/StadiumScene'))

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
  const [showMap, setShowMap] = useState(false)
  const [pointer, setPointer] = useState<Point | null>(null)
  // The moment the sound animation shows, in ms after the mains start; null when it is hidden.
  const [soundTimeMs, setSoundTimeMs] = useState<number | null>(null)
  const [repeatPulses, setRepeatPulses] = useState(true)
  // Snap dragged things to the grid: on, every 1 m, when the app opens. A screen setting, not saved in the plan.
  const [snapOn, setSnapOn] = useState(true)
  const [snapStepM, setSnapStepM] = useState(DEFAULT_SNAP_STEP_M)
  // Flat plan or 3D, remembered in this browser.
  const [view, setView] = useState(loadStadiumView)
  useEffect(() => saveStadiumView(view), [view])

  // Autosave every change.
  useEffect(() => savePlanLocally(state), [state])

  // The grid work is only redone when something it depends on changes, not on every render
  // (selecting or renaming things doesn't change the sound).
  const { speakers, models, room, stage, audienceArea, temperatureC, offsetMs } = state
  const map = useMemo(() => (showMap ? levelMap({ ...initialPlanState, speakers, models, room }) : null), [showMap, speakers, models, room])
  const coverage = useMemo(
    () => coverageOf({ ...initialPlanState, speakers, models, room, stage, audienceArea }),
    [speakers, models, room, stage, audienceArea],
  )
  const best = useMemo(
    () => bestDelays({ ...initialPlanState, speakers, models, room, stage, audienceArea, temperatureC, offsetMs }),
    [speakers, models, room, stage, audienceArea, temperatureC, offsetMs],
  )
  const pointerLevel = showMap && pointer ? totalLevelAt(state, pointer) : null
  // The loudness map's key and the level under the pointer: under the stadium, and over the 3D view in full screen.
  const legend = map && (
    <MapLegend
      map={map}
      pointerText={
        pointer
          ? `At ${pointer.x.toFixed(2)} m across, ${pointer.y.toFixed(2)} m along: ${pointerLevel === null ? 'no sound' : `${pointerLevel.toFixed(1)} dB`}`
          : 'Point at the stadium to read the level there.'
      }
    />
  )
  const starts = useMemo(() => ringStarts(state, best), [state, best])
  const soundEnd = useMemo(() => soundEndMs(state, best), [state, best])
  const rings = soundTimeMs === null ? null : soundRings(state, best, shownSoundTimeMs(soundTimeMs, soundEnd, repeatPulses), repeatPulses)

  const selectedSpeaker = speakers.find((s) => s.id === state.selectedId) ?? null
  const selectedListener = state.listeners.find((l) => l.id === state.selectedId) ?? null
  const stageSize = rectSize(stageBounds(stage))
  const stageCentre = rectCentre(stageBounds(stage))

  return (
    <>
      <div className="app-screen">
        <header className="toolbar">
          <h1>
            <Speaker size={24} aria-hidden="true" /> Speaker Planner
          </h1>
          <div className="toolbar-actions">
            <button type="button" className="primary" onClick={() => dispatch({ type: 'addSpeaker', role: 'main' })}>
              <Plus size={18} aria-hidden="true" /> Add main
            </button>
            <button type="button" className="primary" onClick={() => dispatch({ type: 'addSpeaker', role: 'delay' })}>
              <Plus size={18} aria-hidden="true" /> Add delay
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
                  {notice.details.map((d, i) => (
                    // Two notes can read the same (two speakers with one name), so the place in the list is the key.
                    <li key={i}>{d}</li>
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
              <StagePanel stage={stage} stageHeightM={state.stageHeightM} dispatch={dispatch} />
            ) : selectedSpeaker ? (
              <SpeakerPanel key={selectedSpeaker.id} speaker={selectedSpeaker} models={models} stageOf={state} dispatch={dispatch} />
            ) : selectedListener ? (
              <ListenerPanel key={selectedListener.id} listener={selectedListener} dispatch={dispatch} />
            ) : (
              <Card panel="selected" title="Nothing selected">
                <p className="hint">
                  Press <strong>Add main</strong>, <strong>Add delay</strong> or <strong>Add listener</strong>, then drag it into place. Click anything in the stadium to
                  change it.
                </p>
              </Card>
            )}
            <ItemList state={state} dispatch={dispatch} />
            <SpeakerLibraryPanel models={models} dispatch={dispatch} />
          </aside>

          <div className="middle">
            <Card
              panel="room"
              className="room-card"
              headClassName="room-head"
              title={
                <>
                  <Ruler size={18} aria-hidden="true" /> Stadium
                </>
              }
              aside={
                <div className="room-settings">
                  <RoomSizeInputs room={room} dispatch={dispatch} />
                  <div className="temperature">
                    <NumberField
                      label="Air temp (°C)"
                      value={temperatureC}
                      step={1}
                      decimals={1}
                      check={temperatureProblem}
                      onCommit={(t) => dispatch({ type: 'setTemperature', temperatureC: t })}
                    />
                  </div>
                </div>
              }
            >
              <button type="button" className="stage-summary" onClick={() => dispatch({ type: 'select', id: STAGE_ID })}>
                Stage: {stageSize.widthM.toFixed(2)} × {stageSize.depthM.toFixed(2)} m, centre ({stageCentre.x.toFixed(2)}, {stageCentre.y.toFixed(2)}{' '}
                m){state.stageHeightM > 0 ? `, ${state.stageHeightM.toFixed(2)} m high` : ''}. Change…
              </button>
              <ViewSwitch view={view} setView={setView} />
              <label className="map-toggle">
                <input type="checkbox" checked={showMap} onChange={(e) => setShowMap(e.target.checked)} /> Show loudness map
              </label>
              <SnapControls on={snapOn} setOn={setSnapOn} stepM={snapStepM} setStepM={setSnapStepM} />
              <SoundControls
                timeMs={soundTimeMs}
                setTimeMs={setSoundTimeMs}
                endMs={soundEnd}
                starts={starts}
                repeat={repeatPulses}
                setRepeat={setRepeatPulses}
              />
              {view === '3d' ? (
                <Suspense fallback={<p className="hint">Loading the 3D view…</p>}>
                  <StadiumScene state={state} dispatch={dispatch} map={map} coverage={coverage} rings={rings} onPointerAt={setPointer} snapStepM={snapOn ? snapStepM : null} fullScreenInfo={legend} />
                </Suspense>
              ) : (
                <RoomView state={state} dispatch={dispatch} map={map} coverage={coverage} best={best} rings={rings} snapStepM={snapOn ? snapStepM : null} onPointerAt={setPointer} />
              )}
              {legend}
              <RoomKey />
            </Card>
            <SectionPanel state={state} />
          </div>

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
