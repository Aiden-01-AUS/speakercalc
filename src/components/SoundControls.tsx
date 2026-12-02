import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { DEFAULT_EAR_HEIGHT_M } from '../model/room'
import { SLOW_MOTION_FACTOR, type RingStart } from '../model/soundRings'
import { m, ms } from './format'

interface Props {
  /** The moment shown, in ms after the mains start, or null when the rings are hidden. */
  timeMs: number | null
  setTimeMs: Dispatch<SetStateAction<number | null>>
  /** When the last ring reaches the far corner, in ms. */
  endMs: number
  starts: RingStart[]
}

/** True if the computer is set to reduce motion: then nothing plays by itself. */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
}

/**
 * "Show sound travelling": play, pause, replay and a time slider for the
 * rings drawn on the stadium. Only keeps time; the rings come from
 * src/model/soundRings.
 */
export function SoundControls({ timeMs, setTimeMs, endMs, starts }: Props) {
  const [playing, setPlaying] = useState(false)
  const [reducedMotion] = useState(prefersReducedMotion)
  const shown = timeMs !== null
  const time = Math.min(timeMs ?? 0, endMs)

  // Advance the clock once per frame, slowed down, and stop at the end.
  const timeRef = useRef(time)
  timeRef.current = time
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const next = Math.min(timeRef.current + (now - last) / SLOW_MOTION_FACTOR, endMs)
      last = now
      setTimeMs(next)
      if (next >= endMs) setPlaying(false)
      else frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, endMs, setTimeMs])

  const play = () => {
    if (time >= endMs) setTimeMs(0)
    setPlaying(true)
  }
  const replay = () => {
    setTimeMs(0)
    if (!reducedMotion) setPlaying(true)
  }
  const show = (on: boolean) => {
    setPlaying(false)
    setTimeMs(on ? 0 : null)
  }
  const lateStarters = starts.filter((s) => s.noBestDelay).map((s) => s.speaker.name)

  return (
    <div className="sound-controls">
      <label className="map-toggle">
        <input type="checkbox" checked={shown} onChange={(e) => show(e.target.checked)} /> Show sound travelling
      </label>
      {shown && (
        <>
          <div className="sound-row">
            {playing ? (
              <button type="button" onClick={() => setPlaying(false)}>
                <Pause size={16} aria-hidden="true" /> Pause
              </button>
            ) : (
              <button type="button" onClick={play} disabled={reducedMotion}>
                <Play size={16} aria-hidden="true" /> Play
              </button>
            )}
            <button type="button" onClick={replay}>
              <RotateCcw size={16} aria-hidden="true" /> {reducedMotion ? 'Back to start' : 'Replay'}
            </button>
            <input
              type="range"
              min={0}
              max={endMs}
              step={0.1}
              value={time}
              aria-label="Time after the mains start (ms)"
              onChange={(e) => {
                setPlaying(false)
                setTimeMs(Number(e.target.value))
              }}
            />
            <span className="sound-time" aria-live="off">
              t = {ms(time)} after the mains start
            </span>
          </div>
          <p className="hint">
            {SLOW_MOTION_FACTOR} times slower than real. Each ring is where that speaker's sound has reached ear height ({m(DEFAULT_EAR_HEIGHT_M)}).
            Mains start at 0 ms and each delay at its best delay. Rings show timing only, not loudness or aim.
            {reducedMotion && ' Your computer is set to reduce motion, so it does not play by itself: drag the slider to step through it.'}
          </p>
          {starts.length === 0 && <p className="hint">No speakers are on, so there is no sound to show.</p>}
          {lateStarters.length > 0 && (
            <p className="hint">
              {lateStarters.join(', ')} {lateStarters.length === 1 ? 'has' : 'have'} no best delay, so {lateStarters.length === 1 ? 'its ring starts' : 'their rings start'}{' '}
              with the mains.
            </p>
          )}
        </>
      )}
    </div>
  )
}
