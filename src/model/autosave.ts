import { initialPlanState, type PlanState } from './room'
import { parsePlan, serializePlan } from './planFile'

/** Where the browser keeps the current plan between visits. */
const STORAGE_KEY = 'speaker-planner.plan'

/**
 * The plan saved in this browser, or a fresh one. Storage can be missing or
 * blocked (private windows, cleared data), so every access is guarded and a
 * failure just means starting fresh.
 */
export function loadSavedPlan(): { state: PlanState; restored: boolean; notes: string[] } {
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    if (text) {
      const result = parsePlan(text)
      if (result.state) return { state: result.state, restored: true, notes: result.notes }
    }
  } catch {
    // Storage not available: start fresh.
  }
  return { state: initialPlanState, restored: false, notes: [] }
}

/** Save the plan in this browser. Quietly does nothing if storage is unavailable. */
export function savePlanLocally(state: PlanState): void {
  try {
    localStorage.setItem(STORAGE_KEY, serializePlan(state))
  } catch {
    // Storage full or blocked: the plan still works, it just won't survive a reload.
  }
}

/** Forget the plan saved in this browser, so the next start is fresh. Quietly does nothing if storage is unavailable. */
export function clearSavedPlan(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage blocked: nothing to clear.
  }
}
