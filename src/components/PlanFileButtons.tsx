import { useRef, type Dispatch } from 'react'
import { Download, FilePlus, FolderOpen } from 'lucide-react'
import { initialPlanState, type PlanState } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { parsePlan, serializePlan } from '../model/planFile'

interface Props {
  state: PlanState
  dispatch: Dispatch<PlanAction>
  /** Show a message to the user: what happened, and anything skipped or fixed. */
  notify: (message: string, details?: string[], isProblem?: boolean) => void
}

/** New plan, open a plan file, and save the plan as a file. */
export function PlanFileButtons({ state, dispatch, notify }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const hasWork = state.speakers.length > 0 || state.listeners.length > 0

  function newPlan() {
    if (hasWork && !window.confirm('Start a new plan? The current stadium, speakers and listeners will be cleared.')) return
    // Keep any speaker models the user imported.
    dispatch({ type: 'loadPlan', state: { ...initialPlanState, models: state.models } })
    notify('Started a new plan.')
  }

  async function open(file: File) {
    let text: string
    try {
      text = await file.text()
    } catch {
      notify(`${file.name} could not be read.`, [], true)
      return
    }
    const result = parsePlan(text)
    if (!result.state) {
      notify(`${file.name}: ${result.problem}`, [], true)
      return
    }
    if (hasWork && !window.confirm(`Replace the current plan with ${file.name}?`)) return
    dispatch({ type: 'loadPlan', state: result.state })
    notify(`Opened ${file.name}.`, result.notes)
  }

  function save() {
    const blob = new Blob([serializePlan(state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'speaker-plan.json'
    a.click()
    URL.revokeObjectURL(url)
    notify('Saved the plan as speaker-plan.json in your downloads.')
  }

  return (
    <>
      <button type="button" onClick={newPlan}>
        <FilePlus size={18} aria-hidden="true" /> New
      </button>
      <button type="button" onClick={() => fileInput.current?.click()}>
        <FolderOpen size={18} aria-hidden="true" /> Open plan
      </button>
      <button type="button" onClick={save}>
        <Download size={18} aria-hidden="true" /> Save plan
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void open(file)
          e.target.value = ''
        }}
      />
    </>
  )
}
