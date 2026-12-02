import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { LevelSection, SectionRow } from '../model/levelSection'
import { stageSpans, type Stage } from '../model/stage'
import { db, m } from './format'

interface Props {
  section: LevelSection
  stage: Stage
  /** Hover and arrow keys show the numbers at a spot. Off on the printed sheet. */
  interactive?: boolean
}

// Drawing size in SVG units (scaled to fit the width): plot area inside the margins.
const W = 560
const H = 240
const LEFT = 44
const RIGHT = 12
const TOP = 24
const BOTTOM = 34
const PLOT_W = W - LEFT - RIGHT
const PLOT_H = H - TOP - BOTTOM
/** How many dB the level axis spans, down from the top. */
const RANGE_DB = 50

/** Clean tick spacing along the room, in metres: about 6 to 10 ticks. */
function tickStepM(lengthM: number): number {
  return [5, 10, 20, 25, 50].find((s) => lengthM / s <= 10) ?? 100
}

/** An SVG path through the points, starting a new piece after each gap (a spot with no level). */
function linePath(points: { x: number; y: number | null }[]): string {
  let d = ''
  let drawing = false
  for (const p of points) {
    if (p.y === null) {
      drawing = false
      continue
    }
    d += `${drawing ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)} `
    drawing = true
  }
  return d.trim()
}

/**
 * Level along a line, as a graph: distance from the front wall across,
 * level in dB up. A thin line per speaker (mains solid, delays dashed) and
 * a bold line for all of them combined. The numbers all come from
 * src/model/levelSection; this only draws them.
 */
export function LevelSectionChart({ section, stage, interactive = true }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  // Each chart needs its own clip id: the screen and the printed sheet both draw one.
  const clipId = `section-plot-${useId().replace(/:/g, '')}`
  const { rows, speakers } = section
  const lengthM = rows.at(-1)?.yM ?? 0
  const totals = rows.map((r) => r.totalDb).filter((v): v is number => v !== null)
  if (totals.length === 0 || lengthM <= 0) return <p className="hint">No speakers are making sound, so there is nothing to draw.</p>

  const topDb = Math.ceil((Math.max(...totals) + 1) / 10) * 10
  const bottomDb = topDb - RANGE_DB
  const sx = (yM: number) => LEFT + (yM / lengthM) * PLOT_W
  const sy = (levelDb: number) => TOP + ((topDb - levelDb) / RANGE_DB) * PLOT_H
  const at = (pick: (r: SectionRow) => number | null) => rows.map((r) => ({ x: sx(r.yM), y: pick(r) === null ? null : sy(pick(r) as number) }))

  const stepM = tickStepM(lengthM)
  const xTicks: number[] = []
  for (let v = 0; v <= lengthM + 1e-9; v += stepM) xTicks.push(v)
  const yTicks: number[] = []
  for (let v = bottomDb; v <= topDb; v += 10) yTicks.push(v)
  // Where the line runs over the stage: one or more stretches, for a shaped stage.
  const stageStretches = stageSpans(stage, 'y', section.xM)
  const listenerY = section.listener?.position.y ?? null

  const row = hover === null ? null : rows[hover]
  const nearest = (yM: number) => rows.reduce((best, r, i) => (Math.abs(r.yM - yM) < Math.abs(rows[best].yM - yM) ? i : best), 0)
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setHover(nearest(((e.clientX - box.left) / box.width) * lengthM))
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const start = hover ?? (listenerY === null ? 0 : nearest(listenerY))
    setHover(Math.min(Math.max(start + (e.key === 'ArrowRight' ? 1 : -1), 0), rows.length - 1))
  }

  return (
    <div className="section-chart">
      <ul className="chart-legend" aria-label="Key">
        <li>
          <span className="line-key total" aria-hidden="true" /> All speakers combined
        </li>
        <li>
          <span className="line-key main" aria-hidden="true" /> Each main speaker
        </li>
        <li>
          <span className="line-key delay" aria-hidden="true" /> Each delay speaker
        </li>
      </ul>
      <div
        className="chart-frame"
        tabIndex={interactive ? 0 : undefined}
        onKeyDown={interactive ? onKey : undefined}
        onBlur={() => setHover(null)}
        aria-label={interactive ? 'Level along the line. Left and right arrow keys step along it.' : undefined}
      >
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Level from the front wall to the back wall at ${m(section.xM)} across`}>
          <defs>
            <clipPath id={clipId}>
              <rect x={LEFT} y={TOP} width={PLOT_W} height={PLOT_H} />
            </clipPath>
          </defs>
          {stageStretches.map(([y1, y2]) => (
            <g key={y1} className="chart-stage">
              <rect x={sx(y1)} y={TOP} width={sx(y2) - sx(y1)} height={PLOT_H} />
              {sx(y2) - sx(y1) > 34 && (
                <text x={(sx(y1) + sx(y2)) / 2} y={TOP + 12} textAnchor="middle">
                  Stage
                </text>
              )}
            </g>
          ))}
          {yTicks.map((v) => (
            <g key={`y${v}`} className="chart-tick">
              <line x1={LEFT} x2={W - RIGHT} y1={sy(v)} y2={sy(v)} />
              <text x={LEFT - 6} y={sy(v)} textAnchor="end" dominantBaseline="middle">
                {v}
              </text>
            </g>
          ))}
          {xTicks.map((v) => (
            <text key={`x${v}`} className="chart-axis-text" x={sx(v)} y={H - BOTTOM + 14} textAnchor="middle">
              {v}
            </text>
          ))}
          <text className="chart-axis-text" x={LEFT + PLOT_W / 2} y={H - 4} textAnchor="middle">
            Along, y (m), from the front wall
          </text>
          <text className="chart-axis-text" x={LEFT - 6} y={TOP - 12} textAnchor="end">
            dB
          </text>
          <line className="chart-baseline" x1={LEFT} x2={W - RIGHT} y1={TOP + PLOT_H} y2={TOP + PLOT_H} />

          {listenerY !== null && (
            <g className="chart-listener">
              <line x1={sx(listenerY)} x2={sx(listenerY)} y1={TOP} y2={TOP + PLOT_H} />
              <text
                x={sx(listenerY) > LEFT + PLOT_W * 0.8 ? sx(listenerY) - 4 : sx(listenerY) + 4}
                y={TOP + PLOT_H - 6}
                textAnchor={sx(listenerY) > LEFT + PLOT_W * 0.8 ? 'end' : 'start'}
              >
                {section.listener!.name}
              </text>
            </g>
          )}

          <g clipPath={`url(#${clipId})`}>
            {speakers.map((s, i) => (
              <path key={s.id} className={`section-line ${s.role}`} d={linePath(at((r) => r.speakerLevelsDb[i]))} />
            ))}
            <path className="section-line total" d={linePath(at((r) => r.totalDb))} />
          </g>

          {row && (
            <g className="chart-hover" aria-hidden="true">
              <line x1={sx(row.yM)} x2={sx(row.yM)} y1={TOP} y2={TOP + PLOT_H} />
              {row.totalDb !== null && row.totalDb >= bottomDb && <circle cx={sx(row.yM)} cy={sy(row.totalDb)} r={4.5} />}
            </g>
          )}
          {interactive && (
            <rect
              className="chart-hit"
              x={LEFT}
              y={TOP}
              width={PLOT_W}
              height={PLOT_H}
              onPointerMove={onMove}
              onPointerDown={onMove}
              onPointerLeave={() => setHover(null)}
            />
          )}
        </svg>
        {row && (
          <div
            className={`chart-tooltip${sx(row.yM) > W * 0.6 ? ' left' : ''}`}
            style={{ left: `${(sx(row.yM) / W) * 100}%` }}
            role="status"
          >
            <strong>{m(row.yM)} along</strong>
            <span>
              <span className="line-key total" aria-hidden="true" /> Combined {row.totalDb === null ? 'no sound' : db(row.totalDb)}
            </span>
            {speakers.map((s, i) => (
              <span key={s.id}>
                <span className={`line-key ${s.role}`} aria-hidden="true" /> {s.name} {row.speakerLevelsDb[i] === null ? 'off' : db(row.speakerLevelsDb[i] as number)}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
