import { useReducer } from 'react'
import { Plus, Ruler, Speaker } from 'lucide-react'
import { initialPlanState } from './model/room'
import { planReducer } from './model/roomReducer'
import { RoomSizeInputs } from './components/RoomSizeInputs'
import { RoomView } from './components/RoomView'
import { SpeakerLibraryPanel } from './components/SpeakerLibraryPanel'
import { SpeakerPanel } from './components/SpeakerPanel'

function App() {
  const [state, dispatch] = useReducer(planReducer, initialPlanState)
  const selected = state.speakers.find((s) => s.id === state.selectedId) ?? null

  return (
    <>
      <header className="toolbar">
        <h1>
          <Speaker size={24} aria-hidden="true" /> Speaker Planner
        </h1>
        <button type="button" className="primary" onClick={() => dispatch({ type: 'addSpeaker' })}>
          <Plus size={18} aria-hidden="true" /> Add speaker
        </button>
      </header>

      <main className="layout">
        <aside className="side">
          {selected ? (
            <SpeakerPanel speaker={selected} models={state.models} dispatch={dispatch} />
          ) : (
            <section className="card" aria-labelledby="selected-heading">
              <h2 id="selected-heading">Nothing selected</h2>
              <p className="hint">
                Press <strong>Add speaker</strong>, then drag it into place. Click a speaker to change it.
              </p>
            </section>
          )}
          {state.speakers.length > 0 && (
            <section className="card" aria-labelledby="list-heading">
              <h2 id="list-heading">Speakers ({state.speakers.length})</h2>
              <ul className="speaker-list">
                {state.speakers.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={s.id === state.selectedId ? 'current' : ''}
                      aria-pressed={s.id === state.selectedId}
                      onClick={() => dispatch({ type: 'select', id: s.id })}
                    >
                      <span className={`swatch ${s.role}`} aria-hidden="true" />
                      {s.name}
                      <span className="where">
                        {s.position.x.toFixed(2)}, {s.position.y.toFixed(2)} m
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
            <RoomSizeInputs room={state.room} dispatch={dispatch} />
          </div>
          <RoomView state={state} dispatch={dispatch} />
          <ul className="legend">
            <li>
              <span className="swatch main" aria-hidden="true" /> Main speaker (square)
            </li>
            <li>
              <span className="swatch delay" aria-hidden="true" /> Delay speaker (triangle)
            </li>
            <li>Drag a speaker to move it. It stops at the walls.</li>
          </ul>
        </section>
      </main>
    </>
  )
}

export default App
