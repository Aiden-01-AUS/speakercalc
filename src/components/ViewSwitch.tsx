import { Box, Grid2x2 } from 'lucide-react'

/** How the stadium is shown: the flat plan from above, or the 3D view. */
export type StadiumView = 'plan' | '3d'

const STORAGE_KEY = 'speakercalc.view'

/** The view picked last time in this browser; the flat plan if none (or storage is blocked). */
export function loadStadiumView(): StadiumView {
  try {
    return localStorage.getItem(STORAGE_KEY) === '3d' ? '3d' : 'plan'
  } catch {
    return 'plan'
  }
}

/** Remember the view for next time. Quietly does nothing if storage is blocked. */
export function saveStadiumView(view: StadiumView): void {
  try {
    localStorage.setItem(STORAGE_KEY, view)
  } catch {
    // Storage blocked: the app just opens on the plan next time.
  }
}

/** Two buttons, Plan and 3D, to switch how the stadium is shown. */
export function ViewSwitch({ view, setView }: { view: StadiumView; setView: (view: StadiumView) => void }) {
  return (
    <div className="view-switch" role="group" aria-label="Show the stadium as">
      <button type="button" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>
        <Grid2x2 size={16} aria-hidden="true" /> Plan
      </button>
      <button type="button" aria-pressed={view === '3d'} onClick={() => setView('3d')}>
        <Box size={16} aria-hidden="true" /> 3D
      </button>
    </div>
  )
}
