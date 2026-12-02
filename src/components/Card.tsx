import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

/** Where open and closed panels are remembered in this browser. A screen preference only, never part of the plan. */
const STORAGE_KEY = 'speakercalc.closedPanels'

function readClosed(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

function rememberOpen(panel: string, open: boolean) {
  try {
    const closed = new Set(readClosed())
    if (open) closed.delete(panel)
    else closed.add(panel)
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...closed]))
  } catch {
    // Storage blocked or full: the panel still opens and closes, it just isn't remembered.
  }
}

interface Props {
  /** A short name for this panel, used for its heading id and to remember whether it is open. */
  panel: string
  /** The heading: text, and an icon if it has one. */
  title: ReactNode
  /** Extra class names for the card. */
  className?: string
  /** Shown beside the heading while the panel is open. */
  aside?: ReactNode
  /** Extra class names for the heading row. */
  headClassName?: string
  children: ReactNode
}

/**
 * A panel whose heading opens and closes it. Closed panels keep their
 * contents (hidden, not removed), so nothing playing or half-typed is lost.
 */
export function Card({ panel, title, className = '', aside, headClassName = '', children }: Props) {
  const [open, setOpen] = useState(() => !readClosed().includes(panel))
  const headingId = `${panel}-heading`
  const bodyId = `${panel}-body`
  const toggle = () => {
    rememberOpen(panel, !open)
    setOpen(!open)
  }

  return (
    <section className={`card ${className}${open ? '' : ' closed'}`} aria-labelledby={headingId}>
      <div className={`card-head ${headClassName}`}>
        <h2 id={headingId}>
          <button type="button" className="card-toggle" aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
            {title}
            <ChevronDown className="card-chevron" size={18} aria-hidden="true" />
          </button>
        </h2>
        {open && aside}
      </div>
      <div id={bodyId} className="card-body" hidden={!open}>
        {children}
      </div>
    </section>
  )
}
