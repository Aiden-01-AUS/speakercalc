import { useId, useRef, useState } from 'react'

interface Props {
  label: string
  /** Current value, shown to `decimals` places when not being edited. */
  value: number
  /** Decimal places to show: 2 for metres (the default), 0 for watts, 1 for dB, ms and °C. */
  decimals?: number
  /** Called with the typed number when the user presses Enter or leaves the box. */
  onCommit: (value: number) => void
  /**
   * Why a typed number is not allowed, or null if it is fine (for example
   * temperatureProblem). A refused number shows the reason under the box
   * and onCommit is not called.
   */
  check?: (value: number) => string | null
  step?: number
}

/**
 * A number box that lets the user type freely and only applies the value
 * when they press Enter or move away. Anything that is not a number is
 * thrown away and the box shows the current value again.
 */
export function NumberField({ label, value, onCommit, check, step = 0.1, decimals = 2 }: Props) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const cancelled = useRef(false)
  // The text the box was filled with on focus: leaving it unchanged must not save the rounded display over the exact value.
  const shown = useRef<string | null>(null)

  function commit() {
    const wasCancelled = cancelled.current
    cancelled.current = false
    if (draft !== null && !wasCancelled && draft !== shown.current) {
      const n = Number(draft)
      if (draft.trim() !== '' && Number.isFinite(n)) {
        const why = check?.(n) ?? null
        setProblem(why)
        if (why === null) onCommit(n)
      }
    }
    setDraft(null)
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={step}
        value={draft ?? value.toFixed(decimals)}
        onFocus={() => {
          shown.current = value.toFixed(decimals)
          setDraft(shown.current)
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            cancelled.current = true
            e.currentTarget.blur()
          }
        }}
      />
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  )
}
