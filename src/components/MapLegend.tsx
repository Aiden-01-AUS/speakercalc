import { BAND_COUNT, BAND_DB, type LevelMap } from '../model/levelMap'

interface Props {
  map: LevelMap
  /** What the pointer is over, e.g. "At 4.00 m across, …: 92.3 dB". */
  pointerText: string
}

/** The key for the loudness map: which colour is which 3 dB band, and the grid size. */
export function MapLegend({ map, pointerText }: Props) {
  if (map.maxDb === null || map.topDb === null) {
    return <p className="hint">The loudness map appears once a speaker is playing.</p>
  }
  const top = map.topDb
  const bands = Array.from({ length: BAND_COUNT }, (_, i) => {
    const high = top - i * BAND_DB
    const low = high - BAND_DB
    const label = i === 0 ? `${low} dB and louder` : i === BAND_COUNT - 1 ? `below ${high} dB` : `${low}–${high} dB`
    return { i, label }
  })

  return (
    <div className="map-legend">
      <p className="map-legend-title">
        Predicted level (open air), {map.stepM} m squares, 3 dB bands. Loudest spot (beside a speaker): {map.maxDb.toFixed(1)} dB.
      </p>
      <ul>
        {bands.map((b) => (
          <li key={b.i}>
            <svg width="16" height="16" aria-hidden="true">
              <rect className={`band-${b.i}`} width="16" height="16" rx="3" />
            </svg>
            {b.label}
          </li>
        ))}
      </ul>
      <p className="map-readout" aria-live="polite">
        {pointerText}
      </p>
    </div>
  )
}
