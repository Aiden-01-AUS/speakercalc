import { useEffect, useId, useRef, useState } from 'react'
import { Headphones, Play, Square } from 'lucide-react'
import { PrecedenceDemo, type DemoParams } from '../audio/precedenceDemo'
import type { PlanState } from '../model/room'
import { demoSettingsAt } from '../model/results'

interface Props {
  state: PlanState
}

const START: DemoParams = { delayArrivesLaterByMs: 0, delayLouderByDb: 0, volume: 0.3 }

/**
 * "Hear it": the precedence effect on headphones. Main speaker in the left
 * ear, delay speaker in the right; sliders for when it arrives and how loud.
 */
export function HearItPanel({ state }: Props) {
  const demo = useRef<PrecedenceDemo | null>(null)
  const [playing, setPlaying] = useState(false)
  const [params, setParams] = useState<DemoParams>(START)
  const [fromPlan, setFromPlan] = useState<string | null>(null)

  useEffect(() => () => demo.current?.close(), [])
  useEffect(() => demo.current?.update(params), [params])

  const listener = state.listeners.find((l) => l.id === state.activeListenerId)
  const planSettings = listener ? demoSettingsAt(state, listener) : null

  function toggle() {
    demo.current ??= new PrecedenceDemo()
    if (demo.current.playing) {
      demo.current.stop()
      setPlaying(false)
    } else {
      demo.current.start(params)
      setPlaying(true)
    }
  }

  function change(patch: Partial<DemoParams>) {
    setFromPlan(null)
    setParams((p) => ({ ...p, ...patch }))
  }

  return (
    <section className="card hear-it" aria-labelledby="hear-heading">
      <h2 id="hear-heading">
        <Headphones size={18} aria-hidden="true" /> Hear it
      </h2>
      <p className="hint">
        Put on headphones and start quietly. The <strong>main speaker</strong> plays in your <strong>left</strong> ear, the{' '}
        <strong>delay speaker</strong> in your <strong>right</strong>.
      </p>

      <button type="button" className={playing ? '' : 'primary'} onClick={toggle} aria-pressed={playing}>
        {playing ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        {playing ? 'Stop' : 'Play'}
      </button>

      <Slider
        label="Delay speaker arrives later by"
        unit="ms"
        min={-20}
        max={60}
        step={0.5}
        value={params.delayArrivesLaterByMs}
        onChange={(v) => change({ delayArrivesLaterByMs: v })}
        note="Below 0: the delay speaker arrives first."
      />
      <Slider
        label="Delay speaker louder by"
        unit="dB"
        min={-20}
        max={10}
        step={0.5}
        value={params.delayLouderByDb}
        onChange={(v) => change({ delayLouderByDb: v })}
        note="Below 0: quieter than the main speaker."
      />
      <Slider label="Volume" unit="%" min={0} max={100} step={1} value={Math.round(params.volume * 100)} onChange={(v) => change({ volume: v / 100 })} />

      <div className="from-plan">
        <button
          type="button"
          disabled={!planSettings}
          onClick={() => {
            if (!planSettings || !listener) return
            setParams((p) => ({
              ...p,
              delayArrivesLaterByMs: Math.round(planSettings.delayArrivesLaterByMs * 2) / 2,
              delayLouderByDb: Math.min(Math.max(Math.round(planSettings.delayLouderByDb * 2) / 2, -20), 10),
            }))
            setFromPlan(
              `${listener.name}: ${planSettings.delaySpeakerName} arrives ${planSettings.delayArrivesLaterByMs.toFixed(1)} ms after ${planSettings.mainSpeakerName} and is ${Math.abs(planSettings.delayLouderByDb).toFixed(1)} dB ${planSettings.delayLouderByDb >= 0 ? 'louder' : 'quieter'}.`,
            )
          }}
        >
          Use {listener ? listener.name : 'the listener'}’s numbers
        </button>
        {!planSettings && <p className="hint">Add a listener, a main speaker and a delay speaker to load real numbers from the plan.</p>}
        {fromPlan && (
          <p className="hint" role="status">
            {fromPlan}
          </p>
        )}
      </div>

      <details className="listen-for">
        <summary>What to listen for</summary>
        <p>Try it before reading this. Slowly sweep the top slider from −20 to 60 ms and notice where the sound seems to come from.</p>
        <ul>
          <li>
            <strong>Below 0 ms:</strong> the delay speaker arrives first, so the sound seems to come from the right.
          </li>
          <li>
            <strong>Around 0 ms:</strong> both arrive together and the sound sits in the middle of your head.
          </li>
          <li>
            <strong>About 1 to 30 ms:</strong> you hear one sound, from the <em>left</em>, even if the right is louder. This is the precedence
            effect, and why we add a 10 to 20 ms offset.
          </li>
          <li>
            <strong>Beyond about 30 ms:</strong> it splits into two sounds, an echo. Where exactly varies from person to person and with the
            sound.
          </li>
        </ul>
      </details>
    </section>
  )
}

interface SliderProps {
  label: string
  unit: string
  min: number
  max: number
  step: number
  value: number
  onChange: (value: number) => void
  note?: string
}

function Slider({ label, unit, min, max, step, value, onChange, note }: SliderProps) {
  const id = useId()
  return (
    <div className="slider">
      <label htmlFor={id}>
        {label}: <output htmlFor={id}>{unit === '%' ? `${value}%` : `${value.toFixed(1)} ${unit}`}</output>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {note && <p className="hint">{note}</p>}
    </div>
  )
}
