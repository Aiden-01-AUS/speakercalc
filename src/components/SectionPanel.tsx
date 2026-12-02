import { useMemo } from 'react'
import { ChartLine } from 'lucide-react'
import { levelSection, SECTION_TABLE_STEP_M, sectionTable } from '../model/levelSection'
import type { PlanState } from '../model/room'
import { Card } from './Card'
import { m } from './format'
import { LevelSectionChart } from './LevelSectionChart'
import { SectionTable } from './SectionTable'

interface Props {
  state: PlanState
}

/** "Level along a line": the graph, and its numbers under a fold. */
export function SectionPanel({ state }: Props) {
  const listener = state.listeners.find((l) => l.id === state.activeListenerId) ?? null
  const section = useMemo(() => levelSection(state, listener), [state, listener])
  const table = useMemo(() => sectionTable(state, section), [state, section])

  return (
    <Card
      panel="section"
      className="section"
      title={
        <>
          <ChartLine size={18} aria-hidden="true" /> Level along a line
        </>
      }
    >
      <p className="hint">
        From the front wall to the back wall at {m(section.xM)} across,{' '}
        {listener ? `through ${listener.name}, ears ${m(section.earHeightM)} up` : `down the middle, ears ${m(section.earHeightM)} up (add a listener to choose the line)`}.
        Point at the graph to read the levels.
      </p>
      <LevelSectionChart section={section} stage={state.stage} />
      <details className="section-numbers">
        <summary>Show the numbers (every {SECTION_TABLE_STEP_M} m)</summary>
        <SectionTable section={section} rows={table} />
      </details>
    </Card>
  )
}
