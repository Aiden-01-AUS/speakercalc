import { useReducer, useState } from 'react'
import { Plus, Printer, Ruler, Speaker, TriangleAlert, User } from 'lucide-react'
import { initialPlanState, temperatureProblem } from './model/room'
import { planReducer } from './model/roomReducer'
import { speakerWarnings } from './model/warnings'
import { ListenerPanel } from './components/ListenerPanel'
import { NumberField } from './components/NumberField'
import { ResultsPanel } from './components/ResultsPanel'
import { RoomSizeInputs } from './components/RoomSizeInputs'
import { RoomView } from './components/RoomView'
import { SpeakerLibraryPanel } from './components/SpeakerLibraryPanel'
import { SpeakerPanel } from './components/SpeakerPanel'
import { WorkedSheet } from './components/WorkedSheet'

function App() {
  const [state, dispatch] = useReducer(planReducer, initialPlanState)
  const [temperatureError, setTemperatureError] = useState<string | null>(null)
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
        </div>
      </header>

      <main className="layout">
        <aside className="side">
          {selectedSpeaker ? (
            <SpeakerPanel speaker={selectedSpeaker} models={state.models} dispatch={dispatch} />
          ) : selectedListener ? (
            <ListenerPanel listener={selectedListener} dispatch={dispatch} />
          ) : (
            <section className="card" aria-labelledby="selected-heading">
              <h2 id="selected-heading">Nothing selected</h2>
              <p className="hint">
                Press <strong>Add speaker</strong> or <strong>Add listener</strong>, then drag it into place. Click anything in the room to
                change it.
              </p>
            </section>
          )}
          {items.length > 0 && (
            <section className="card" aria-labelledby="list-heading">
              <h2 id="list-heading">In the room ({items.length})</h2>
              <ul className="speaker-list">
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
          )}
          <SpeakerLibraryPanel models={state.models} dispatch={dispatch} />
        </aside>

        <section className="card room-card" aria-labelledby="room-heading">
          <div className="room-head">
            <h2 id="room-heading">
              <Ruler size={18} aria-hidden="true" /> Room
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
          <RoomView state={state} dispatch={dispatch} />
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
            <li>Drag to move. Things stop at the walls.</li>
          </ul>
        </section>

        <ResultsPanel state={state} dispatch={dispatch} />
      </main>
      </div>
      <WorkedSheet state={state} />
    </>
  )
}

export default App
