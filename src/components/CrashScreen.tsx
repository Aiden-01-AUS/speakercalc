import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'
import { clearSavedPlan } from '../model/autosave'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/**
 * If anything goes wrong while drawing the app, show what happened and a
 * way out, instead of a blank white page. "Start a new plan" forgets the
 * plan saved in this browser, in case that plan is what is causing it.
 */
export class CrashScreen extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Speaker Planner stopped:', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <main className="crash-screen" role="alert">
        <h1>
          <TriangleAlert size={22} aria-hidden="true" /> Something went wrong
        </h1>
        <p>The planner hit a problem and stopped drawing. Your plan is still saved in this browser.</p>
        <p className="crash-detail">{error.message}</p>
        <div className="crash-actions">
          <button type="button" className="primary" onClick={() => this.setState({ error: null })}>
            <RotateCcw size={16} aria-hidden="true" /> Try again
          </button>
          <button
            type="button"
            onClick={() => {
              if (!window.confirm('Start a new plan? The plan saved in this browser will be cleared. Save it as a file first if you need it.')) return
              clearSavedPlan()
              window.location.reload()
            }}
          >
            Start a new plan
          </button>
        </div>
      </main>
    )
  }
}
