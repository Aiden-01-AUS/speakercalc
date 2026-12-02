import { useId, useState } from 'react'

interface Props {
  label: string
  /** Current value, shown to 2 decimal places when not being edited. */
  value: number
  /** Called with the typed number when the user presses Enter or leaves the box. */
  onCommit: (value: number) => void
  step?: number
}

/**
 * A number box that lets the user type freely and only applies the value
 * when they press Enter or move away. Anything that is not a number is
 * thrown away and the box shows the current value again.
 */
export function NumberField({ label, value, onCommit, step = 0.1 }: Props) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    if (draft !== null) {
      const n = Number(draft)
      if (draft.trim() !== '' && Number.isFinite(n)) onCommit(n)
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
        value={draft ?? value.toFixed(2)}
        onFocus={() => setDraft(value.toFixed(2))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            setDraft(null)
            e.currentTarget.blur()
          }
        }}
      />
    </div>
  )
}
